import { guardsFriendly } from '../npc/perks.js';
import { applyWorldActivity, exploreDistrict, resolveTravel, startTravel } from '../world/activities.js';
import { audienceFactions, citySoulOutcome, explorationMinutes } from '../soul/context.js';
import { resolveSoulOperation, discoverFragment } from '../soul/sanctuary.js';
import type { GameState } from '../state/types.js';
import type { CityEffect, CityState } from '../../../../../packages/domain/src/city.js';
import { CITY_CHAOS_MAX_BP } from '../../../../../packages/domain/src/city.js';
import {
  CITY_ACTION_MINUTES,
  CITY_COST,
  CITY_DIRECTIVES,
  CITY_INFAMY_GUARD_SANCTION,
  cityEventById,
  cityEventsInCategory,
  CITY_NOTHING_EVENT,
  CITY_CHARACTERS,
  cityCharacterById,
  cityAdventureById,
} from '../../../../../packages/content/src/index.js';
import type { CityEventDef } from '../../../../../packages/content/src/city/events.js';
import {
  activeSeedCount,
  drawActionEvent,
  plantableSeedCount,
  seedsPlantedOnDay,
  cityChannelRandom,
  exploreCategoryWeights,
  drawCategory,
  drawEvent,
  isEventEligible,
  theftOutcome,
  THEFT_SUCCESS_GOLD,
  THEFT_SUCCESS_MATERIALS,
  guardOutcome,
  planAdventureChoice,
} from '../../../../../packages/sim/src/index.js';
import { clampIndicator, corruptionPhaseOf } from '../../../../../packages/domain/src/city.js';
import type { CityEventOrigin } from '../../../../../packages/domain/src/city.js';
import {
  CityError,
  checkCityReceipt,
  cityCommandFingerprint,
  consumeDayMinutes,
  ensureCityState,
  pushCityLog,
  recordCityReceipt,
} from './state.js';
import {
  applyCityEffects,
  assertCityAvailable,
  spendCityResources,
} from './lifecycle.js';

type CityPayload = Readonly<Record<string, unknown>>;

export function applyCityCommand(
  state: GameState,
  actionId: string,
  payload: CityPayload,
): void {
  const city = ensureCityState(state);
  const requestId = payload.requestId;
  if (typeof requestId !== 'string' || requestId.length === 0) {
    throw new CityError('CITY_INVALID_REQUEST', 'A requestId is required for city actions.');
  }
  const expectedRevision =
    typeof payload.expectedRevision === 'number' ? payload.expectedRevision : undefined;
  const fingerprint = cityCommandFingerprint(actionId, payload);
  const { replayed } = checkCityReceipt(city, requestId, fingerprint, expectedRevision);
  if (replayed) return;

  const snapshot = {
    city: structuredClone(city),
    world: structuredClone(state.surface),
    activeTownLocationId: state.activeTownLocationId,
    soul: structuredClone(state.player.soul),
    searchHeat: state.searchHeat, storyClues: state.storyClues,
    gold: state.dungeon.gold,
    materials: state.dungeon.materials ?? 0,
    mana: state.player.mana,
    energy: state.player.energy,
    ledgerLength: state.dungeon.ledger.length,
    activeView: state.activeView,
    storyFlags: structuredClone(state.storyFlags),
    ledger: structuredClone(state.dungeon.ledger),
    idSequence: state.idSequence(),
    clockTick: state.clockTick(),
  };
  try {
    runCityCommand(state, city, actionId, payload);
    if (actionId === 'city-resolve-event' || actionId === 'city-adventure-choice') discoverFragment(state);
    if (actionId==='city-conquer' && !state.player.soul.milestones.includes('conquest')) state.player.soul.milestones.push('conquest');
    citySoulOutcome(state,actionId);
    resolveSoulOperation(state);
    city.revision += 1;
    recordCityReceipt(city, requestId, fingerprint);
  } catch (error) {
    Object.assign(city, snapshot.city);
    state.surface = snapshot.world;
    state.activeTownLocationId = snapshot.activeTownLocationId;
    state.player.soul = snapshot.soul;
    state.searchHeat = snapshot.searchHeat; state.storyClues = snapshot.storyClues;
    state.dungeon.gold = snapshot.gold;
    state.dungeon.materials = snapshot.materials;
    state.player.mana = snapshot.mana;
    state.player.energy = snapshot.energy;
    state.dungeon.ledger.length = snapshot.ledgerLength;
    state.dungeon.ledger = snapshot.ledger;
    state.activeView = snapshot.activeView;
    state.storyFlags = snapshot.storyFlags;
    state.restoreCounters(snapshot.idSequence, snapshot.clockTick);
    throw error;
  }
}

function runCityCommand(
  state: GameState,
  city: CityState,
  actionId: string,
  payload: CityPayload,
): void {
  switch (actionId) {
    case 'city-audience': {
      assertCityAvailable(state);
      const faction = payload.faction;
      const soul = state.player.soul;
      if (typeof faction !== 'string' || !audienceFactions(state).includes(faction) || soul.lastAudienceDay === state.day || city.pendingEvent) {
        throw new CityError('CITY_INVALID_CHOICE','Audience indisponible.');
      }
      consumeDayMinutes(state,60);
      soul.lastAudienceDay = state.day;
      const previous = soul.factionStanding[faction] ?? 0;
      soul.factionStanding[faction] = Math.min(100,previous+1);
      const reward = previous === 2;
      if (reward) discoverFragment(state);
      pushCityLog(city,state.day,'event',faction+' · manifestation reconnue'+(reward?' · offre de fragment.':'.'),state.nextId);
      maybeSpawnActionEvent(state, city, 'diplomacy');
      return;
    }
    case 'world-travel':
      return startTravel(state, payload.destination);
    case 'world-resolve-travel':
      return resolveTravel(state, payload.encounterId, payload.choice);
    case 'world-investigate':
    case 'world-guild':
    case 'world-rest':
      return applyWorldActivity(state, actionId, payload);
    case 'city-explore':
      return cityExploreCommand(state, city, payload.district);
    case 'city-resolve-event':
      return cityResolveEventCommand(state, city, payload);
    case 'city-infiltrate':
      return cityInfiltrateCommand(state, city, payload);
    case 'city-adventure-choice':
      return cityAdventureChoiceCommand(state, city, payload);
    case 'city-abandon-adventure':
      return cityAbandonAdventureCommand(state, city, payload);
    case 'city-plant-chaos-seed':
      return cityPlantSeedCommand(state, city);
    case 'city-conquer':
      return cityConquerCommand(state, city);
    case 'city-govern':
      return cityGovernCommand(state, city, payload);
    default:
      throw new CityError('CITY_INVALID_REQUEST', `Unknown city action "${actionId}".`);
  }
}

// --- Exploration -----------------------------------------------------------

function cityExploreCommand(state: GameState, city: CityState, district: unknown): void {
  assertCityAvailable(state);
  consumeDayMinutes(state, explorationMinutes(state));
  if (district !== undefined) exploreDistrict(state, district);

  const discoverable = new Set(
    CITY_CHARACTERS.filter((character) => city.dossiers[character.id] === undefined).map(
      (character) => character.id,
    ),
  );
  const eligibility = {
    consumedEventIds: new Set(city.consumedEventIds),
    lastEventDay: city.lastEventDay,
    day: state.day,
    discoverableTargetIds: discoverable,
    phase: corruptionPhaseOf(city.chaosBp, city.mode),
    activeSeeds: activeSeedCount(city.seeds),
  };

  const weights = exploreCategoryWeights({
    day: state.day,
    infamy: city.infamy,
    defense: city.defense,
    chaosPoints: city.chaosBp / 100,
  });
  if (district === 'market' && city.minuteOfDay < 1020) weights.theft += 12;
  // Garde et chevaliers conquis : plus aucune patrouille ne vous arrête en rue.
  if (guardsFriendly(state)) weights.guard = 0;
  else if (district === 'city-gate') weights.guard += 15;
  if (district === 'city-streets') weights.npc += 15;
  const eligibleByCategory = new Map<string, CityEventDef[]>();
  for (const category of Object.keys(weights) as Array<keyof typeof weights>) {
    const events = cityEventsInCategory(category).filter((event) => isEventEligible(event, eligibility) &&
      (!event.districts || (typeof district === 'string' && event.districts.includes(district))) &&
      (!event.undiscovered || !city.dossiers[event.undiscovered]));
    eligibleByCategory.set(category, [...events]);
    if (events.length === 0 && category !== 'nothing') {
      weights[category] = 0;
    }
  }

  const rng = cityChannelRandom(city, 'exploration', state.day);
  const category = drawCategory(weights, rng);
  const pool = eligibleByCategory.get(category) ?? [];
  const event = category === 'nothing' ? CITY_NOTHING_EVENT : drawEvent(pool, rng);
  city.rngCounter += 1;

  if (event === undefined || event.id === CITY_NOTHING_EVENT.id) {
    pushCityLog(city, state.day, 'explore', CITY_NOTHING_EVENT.text, state.nextId);
    return;
  }
  city.pendingEvent = {
    id: state.nextId(),
    definitionId: event.id,
    day: state.day,
    minute: city.minuteOfDay,
    status: 'pending',
  };
}

/**
 * Lets a player action spawn a corruption-aware city event.
 * The event becomes `pendingEvent` and is resolved with `city-resolve-event`.
 * Does nothing when an event is already pending or the action passes quietly.
 */
export function maybeSpawnActionEvent(
  state: GameState,
  city: CityState,
  origin: Exclude<CityEventOrigin, 'explore'>,
): void {
  if (city.pendingEvent !== null) return;
  const discoverable = new Set(
    CITY_CHARACTERS.filter((character) => city.dossiers[character.id] === undefined).map(
      (character) => character.id,
    ),
  );
  const rng = cityChannelRandom(city, 'action-event', state.day);
  const event = drawActionEvent(
    origin,
    {
      consumedEventIds: new Set(city.consumedEventIds),
      lastEventDay: city.lastEventDay,
      day: state.day,
      discoverableTargetIds: discoverable,
      phase: corruptionPhaseOf(city.chaosBp, city.mode),
      activeSeeds: activeSeedCount(city.seeds),
    },
    rng,
  );
  city.rngCounter += 1;
  if (event === undefined) return;
  city.pendingEvent = {
    id: state.nextId(),
    definitionId: event.id,
    day: state.day,
    minute: city.minuteOfDay,
    status: 'pending',
  };
}

function cityResolveEventCommand(
  state: GameState,
  city: CityState,
  payload: CityPayload,
): void {
  if (!state.setupComplete) {
    throw new CityError('CITY_NOT_AVAILABLE', 'Finish the setup before exploring the town.');
  }
  if (state.activeRaid !== null) {
    throw new CityError('CITY_NOT_AVAILABLE', 'The city is unreachable during a raid.');
  }
  const pending = city.pendingEvent;
  if (pending === null) {
    throw new CityError('CITY_EVENT_PENDING', 'There is no city event to resolve.');
  }
  if (payload.eventId !== pending.id) {
    throw new CityError('CITY_INVALID_CHOICE', 'This city event is no longer current.');
  }
  const event = cityEventById(pending.definitionId);
  if (event === undefined) {
    // Définition disparue du catalogue : la rencontre s'efface proprement (le
    // DTO affiche le repli « Poursuivre »), la ville n'est plus bloquée.
    city.pendingEvent = null;
    city.rngCounter += 1;
    pushCityLog(city, state.day, 'city-event', 'Une rencontre évanouie s\'efface sans effet.', state.nextId);
    return;
  }
  const choice = event.choices.find((candidate) => candidate.id === payload.choiceId);
  if (choice === undefined) {
    throw new CityError('CITY_INVALID_CHOICE', 'Unknown choice for this city event.');
  }
  if (pending.narrowedChoices !== undefined && !pending.narrowedChoices.includes(choice.id)) {
    throw new CityError('CITY_INVALID_CHOICE', 'That option is no longer on the table.');
  }

  const effects = resolveEventEffects(state, city, event, choice.id, choice.effects);
  applyCityEffects(state, city, effects, `event:${event.id}:${choice.id}`);

  if (event.unique && (!event.undiscovered || city.dossiers[event.undiscovered])) {
    city.consumedEventIds.push(event.id);
  }
  city.lastEventDay[event.id] = state.day;
  city.pendingEvent = null;
  if (city.dossiers.villageoise && !state.surface.knownNpcs.villageoise) state.surface.knownNpcs.villageoise = state.surface.district;
  city.rngCounter += 1;
}

function resolveEventEffects(
  state: GameState,
  city: CityState,
  event: CityEventDef,
  choiceId: string,
  baseEffects: readonly CityEffect[],
): CityEffect[] {
  if (event.id === 'theft-opportunity' && choiceId === 'steal') {
    const rng = cityChannelRandom(city, 'theft', state.day);
    const outcome = theftOutcome(state.player.stats.espionage, city.defense, city.infamy, rng);
    if (outcome.success) {
      const wantGold = rng() < 0.5;
      if (wantGold) {
        const amount = BigInt(
          THEFT_SUCCESS_GOLD[0] + Math.floor(rng() * (THEFT_SUCCESS_GOLD[1] - THEFT_SUCCESS_GOLD[0] + 1)),
        );
        return [
          { type: 'gold', amount },
          { type: 'infamy', delta: outcome.infamyDelta },
          { type: 'log', message: `You lift ${amount} Gold unnoticed.` },
        ];
      }
      const amount = THEFT_SUCCESS_MATERIALS[0] + Math.floor(rng() * (THEFT_SUCCESS_MATERIALS[1] - THEFT_SUCCESS_MATERIALS[0] + 1));
      return [
        { type: 'materials', amount },
        { type: 'infamy', delta: outcome.infamyDelta },
        { type: 'log', message: `You walk off with ${amount} materials.` },
      ];
    }
    return [
      { type: 'infamy', delta: outcome.infamyDelta },
      { type: 'log', message: 'The merchant catches your wrist. Eyes will remember this.' },
      ...(city.infamy + outcome.infamyDelta >= 60
        ? [{ type: 'log' as const, message: 'Notoriety turns the theft into a scandal.' }]
        : []),
    ];
  }
  if (event.id === 'guard-check') {
    return guardEventEffects(state, city, choiceId);
  }
  return [...baseEffects];
}

function guardEventEffects(
  state: GameState,
  city: CityState,
  choiceId: string,
): CityEffect[] {
  if (choiceId === 'accept') {
    city.blockedUntilDay = state.day;
    state.activeView = 'main-menu';
    return [
      { type: 'infamy', delta: CITY_INFAMY_GUARD_SANCTION },
      { type: 'log', message: 'You accept the sanction. The streets are closed to you today.' },
    ];
  }
  if (choiceId === 'pay') {
    const fine = 20 + Math.floor(city.infamy / 5);
    return [
      { type: 'gold', amount: -BigInt(fine) },
      { type: 'log', message: `You pay the ${fine} Gold fine and walk free.` },
    ];
  }
  const rng = cityChannelRandom(city, 'guard', state.day);
  const outcome = guardOutcome(
    choiceId === 'explain' ? 'explain' : 'slip-away',
    { espionage: state.player.stats.espionage, diplomacy: state.player.stats.diplomacy },
    city.infamy,
    Number(state.dungeon.gold),
    rng,
  );
  if (outcome.released) {
    return [{ type: 'log', message: outcome.detail }];
  }
  if (city.infamy >= 60) {
    city.blockedUntilDay = state.day;
    state.activeView = 'main-menu';
    return [
      { type: 'infamy', delta: CITY_INFAMY_GUARD_SANCTION },
      { type: 'log', message: `${outcome.detail} With your notoriety, the guards impose a sanction.` },
    ];
  }
  if (city.pendingEvent !== null) {
    city.pendingEvent = { ...city.pendingEvent, narrowedChoices: ['pay', 'accept'] };
  }
  return [
    { type: 'log', message: `${outcome.detail} The guards offer a choice: pay or accept a sanction.` },
  ];
}

// --- Infiltration ----------------------------------------------------------

function cityInfiltrateCommand(
  state: GameState,
  city: CityState,
  payload: CityPayload,
): void {
  assertCityAvailable(state);
  const dossierId = payload.dossierId;
  if (dossierId !== undefined && dossierId !== null) {
    if (typeof dossierId !== 'string') {
      throw new CityError('CITY_INVALID_CHOICE', 'A dossier id must be a string.');
    }
    cityInfiltrateDossier(state, city, dossierId);
    return;
  }
  const undiscovered = CITY_CHARACTERS.filter(
    (character) => character.id !== 'villageoise' && city.dossiers[character.id] === undefined,
  ).sort((left, right) => left.id.localeCompare(right.id));
  if (undiscovered.length === 0) {
    throw new CityError('CITY_NO_ELIGIBLE_CONTENT', 'You already follow every lead worth pursuing.');
  }
  spendCityResources(state, { mana: 0, energy: 1, gold: 0n, materials: 0 });
  consumeDayMinutes(state, CITY_ACTION_MINUTES.infiltrateSearch);
  const target = undiscovered[0]!;
  city.dossiers[target.id] = {
    id: target.id,
    kind: target.kind,
    targetId: target.id,
    discoveredDay: state.day,
    source: 'infiltrate',
  };
  city.rngCounter += 1;
  pushCityLog(city, state.day, 'infiltrate', `Your informants uncover ${target.name}.`, state.nextId);
  maybeSpawnActionEvent(state, city, 'infiltration');
}

function cityInfiltrateDossier(
  state: GameState,
  city: CityState,
  dossierId: string,
): void {
  const dossier = city.dossiers[dossierId];
  if (dossier === undefined) {
    throw new CityError('CITY_INVALID_CHOICE', 'Unknown dossier.');
  }
  const character = cityCharacterById(dossier.targetId);
  if (character === undefined) {
    throw new CityError('CITY_NO_ELIGIBLE_CONTENT', 'This dossier leads nowhere.');
  }
  if (character.adventureId === null || cityAdventureById(character.adventureId) === undefined) {
    throw new CityError('CITY_NO_ELIGIBLE_CONTENT', 'This dossier has no adventure yet.');
  }
  const existing = city.adventures[character.adventureId];
  if (existing !== undefined && existing.status !== 'active') {
    throw new CityError('CITY_ALREADY_RESOLVED', 'This adventure has already ended.');
  }
  if (existing !== undefined) {
    return;
  }
  spendCityResources(state, { mana: 0, energy: 1, gold: 0n, materials: 0 });
  consumeDayMinutes(state, CITY_ACTION_MINUTES.infiltrateDossier);
  const adventure = cityAdventureById(character.adventureId)!;
  city.adventures[adventure.id] = {
    adventureId: adventure.id,
    characterId: adventure.characterId,
    currentNodeId: adventure.firstNodeId,
    status: 'active',
    visitedNodeIds: [adventure.firstNodeId],
    resolvedChoiceIds: [],
  };
  city.rngCounter += 1;
  pushCityLog(city, state.day, 'infiltrate', `You begin the adventure: ${adventure.title}.`, state.nextId);
  maybeSpawnActionEvent(state, city, 'infiltration');
}

// --- Adventures ------------------------------------------------------------

function cityAdventureChoiceCommand(
  state: GameState,
  city: CityState,
  payload: CityPayload,
): void {
  assertCityAvailable(state);
  const adventureId = payload.adventureId;
  if (typeof adventureId !== 'string') {
    throw new CityError('CITY_INVALID_CHOICE', 'An adventure id is required.');
  }
  const adventureState = city.adventures[adventureId];
  if (adventureState === undefined) {
    throw new CityError('CITY_INVALID_CHOICE', 'Unknown adventure.');
  }
  if (adventureState.status !== 'active') {
    throw new CityError('CITY_ALREADY_RESOLVED', 'This adventure has already ended.');
  }
  const adventure = cityAdventureById(adventureState.adventureId);
  if (adventure === undefined) {
    throw new CityError('CITY_NO_ELIGIBLE_CONTENT', 'This adventure no longer exists.');
  }
  if (typeof payload.nodeId === 'string' && payload.nodeId !== adventureState.currentNodeId) {
    throw new CityError('CITY_STALE_REVISION', 'This scene has already moved on.');
  }
  if (typeof payload.choiceId !== 'string') {
    throw new CityError('CITY_INVALID_CHOICE', 'A choice id is required.');
  }
  const plan = planAdventureChoice({
    adventure,
    state: adventureState,
    choiceId: payload.choiceId,
    relationships: city.relationships,
  });
  if (!plan.ok) {
    throw new CityError('CITY_INVALID_CHOICE', plan.reason ?? 'This choice is unavailable.');
  }
  consumeDayMinutes(state, plan.minutes);
  applyCityEffects(state, city, plan.effects, `adventure:${adventureId}:${payload.choiceId}`);
  city.adventures[adventureId] = plan.next!;
  if (plan.relationshipStatus !== undefined) {
    const relationship = city.relationships[adventure.characterId];
    if (relationship !== undefined) {
      relationship.status = plan.relationshipStatus;
    }
  }
  city.rngCounter += 1;
}

function cityAbandonAdventureCommand(
  state: GameState,
  city: CityState,
  payload: CityPayload,
): void {
  assertCityAvailable(state);
  const adventureId = payload.adventureId;
  if (typeof adventureId !== 'string') {
    throw new CityError('CITY_INVALID_CHOICE', 'An adventure id is required.');
  }
  const adventureState = city.adventures[adventureId];
  if (adventureState === undefined || adventureState.status !== 'active') {
    throw new CityError('CITY_INVALID_CHOICE', 'There is no active adventure to abandon.');
  }
  city.adventures[adventureId] = { ...adventureState, status: 'abandoned' };
  pushCityLog(city, state.day, 'adventure', `You set the adventure ${adventureId} aside.`, state.nextId);
}

// --- Chaos -----------------------------------------------------------------

function cityPlantSeedCommand(state: GameState, city: CityState): void {
  assertCityAvailable(state);
  if (city.mode === 'governed' || city.mode === 'contested') {
    throw new CityError('CITY_NOT_AVAILABLE', 'Sowing chaos in your own city serves no purpose.');
  }
  if (plantableSeedCount(city.seeds) >= 5) {
    throw new CityError('CITY_SEED_CAPACITY', 'You cannot sustain more seeds at once.');
  }
  if (seedsPlantedOnDay(city.seeds, state.day) >= 2) {
    throw new CityError('CITY_SEED_CAPACITY', 'You can only plant two seeds per day.');
  }
  spendCityResources(state, { ...CITY_COST.plantSeed, materials: CITY_COST.plantSeed.materials });
  consumeDayMinutes(state, CITY_ACTION_MINUTES.plantSeed);
  const id = `seed-${state.day}-${seedsPlantedOnDay(city.seeds, state.day) + 1}`;
  city.seeds.push({ id, plantedDay: state.day, status: 'dormant' });
  applyCityEffects(state, city, [
    { type: 'infamy', delta: 3 },
    { type: 'log', message: `You plant a chaos seed (${id}). It will wake tomorrow.` },
  ], 'plant-seed');
  city.rngCounter += 1;
  maybeSpawnActionEvent(state, city, 'corruption');
}

function cityConquerCommand(state: GameState, city: CityState): void {
  assertCityAvailable(state);
  if (city.chaosBp < CITY_CHAOS_MAX_BP) {
    throw new CityError('CITY_NOT_READY', 'Chaos must reach 100% before the conquest.');
  }
  if (city.mode !== 'conquest-ready') {
    throw new CityError('CITY_NOT_AVAILABLE', 'The city is not ready for conquest.');
  }
  spendCityResources(state, { ...CITY_COST.conquer, materials: 0 });
  consumeDayMinutes(state, CITY_ACTION_MINUTES.conquer);
  city.mode = 'governed';
  city.stability = 30;
  city.governance = { legitimacy: 40, resistance: 50, lastDirectiveDay: null };
  pushCityLog(city, state.day, 'conquest', 'The city bends the knee. You now govern it.', state.nextId);
}

function cityGovernCommand(
  state: GameState,
  city: CityState,
  payload: CityPayload,
): void {
  assertCityAvailable(state);
  if (city.mode !== 'governed' && city.mode !== 'contested') {
    throw new CityError('CITY_NOT_AVAILABLE', 'You do not govern this city yet.');
  }
  const directiveId = payload.directiveId;
  if (typeof directiveId !== 'string') {
    throw new CityError('CITY_INVALID_CHOICE', 'A directive id is required.');
  }
  const directive = CITY_DIRECTIVES.find((candidate) => candidate.id === directiveId);
  if (directive === undefined) {
    throw new CityError('CITY_INVALID_CHOICE', 'Unknown directive.');
  }
  if (city.governance?.lastDirectiveDay === state.day) {
    throw new CityError('CITY_ALREADY_RESOLVED', 'One directive per day.');
  }
  spendCityResources(state, { mana: directive.mana, energy: 0, gold: directive.gold, materials: 0 });
  consumeDayMinutes(state, CITY_ACTION_MINUTES.directive);
  city.governance = {
    legitimacy: Math.max(0, Math.min(100, (city.governance?.legitimacy ?? 40) + directive.legitimacyDelta)),
    resistance: Math.max(0, Math.min(100, (city.governance?.resistance ?? 50) + directive.resistanceDelta)),
    lastDirectiveDay: state.day,
  };
  city.stability = clampIndicator(city.stability + directive.stabilityDelta);
  city.chaosBp = Math.max(0, Math.min(CITY_CHAOS_MAX_BP, city.chaosBp + directive.chaosBpDelta));
  pushCityLog(city, state.day, 'governance', `Directive applied: ${directive.label}.`, state.nextId);
}
