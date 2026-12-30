import type { GameState } from '../state/types.js';
import type { WorldActionDto } from '../../../../../packages/contracts/src/world.js';
import { CITY, FERRY, HOME, STONE, DISTRICTS, NPC_LOCATIONS, GUILD_CONTRACTS, SURFACE_BALANCE as balance, WORLD_PLACES } from '../../../../../packages/content/src/worldMap.js';
import {
  COMBAT_GUILD_CATEGORIES,
  GUILD_MISSION_TEXTS,
  PLANNED_GUILD_CONTRACTS,
  guildRankTitle,
  nextGuildRank,
} from '../../../../../packages/content/src/city/guildMissions.js';
import { npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import { runInTransaction } from '../state/rollback.js';
import { cityChannelRandom } from '../../../../../packages/sim/src/index.js';
import { npcRemovedFromCity } from './navigation.js';
import { counterScene, finishCounterScene, openTurnInDialogue, TURN_IN_NPC_ID } from '../dialogue/turnIn.js';
import { consumeDayMinutes, pushCityLog } from '../city/state.js';
import { effectiveSocialPresence, sinNap, sinTalentActiveRank } from '../sins/engine.js';
import { cityAccessReason, placeUnlocked, returnMinutes, routeBetween, serviceReason, surfaceBlock, timeReason, travelReason, travelMinutes } from './rules.js';
import { syncDiscoveredNpcs } from '../npc/discovery.js';
import { contractBattleBlockReason, startContractBattle } from '../urban/combat.js';
import { monsters } from '../../../../../packages/content/src/monsters.js';
import { publishNarrativeEvent } from '../narrative/runtime.js';

type Activity = { action: WorldActionDto; apply: () => void };
const guildId = 'adventurers-guild';

/**
 * Catégories dont la résolution exige un véritable affrontement. Tant que le
 * moteur de combat de surface n'est pas relié aux contrats de guilde, ces
 * contrats restent affichés mais verrouillés explicitement : une mission de
 * combat ne doit jamais passer à l'état « prêt » par simple consommation de temps.
 */
const COMBAT_CATEGORIES: ReadonlySet<string> = new Set(COMBAT_GUILD_CATEGORIES);
const COMBAT_LOCK_REASON = 'Résolution par combat requise : les affrontements de surface ne sont pas encore reliés aux contrats de guilde.';

/**
 * Contrats de capture : le monstre annoncé doit être ramené vivant. Ces contrats
 * sont exemptés du verrou générique de combat — leur résolution passe par le
 * combat de surface, jamais par la consommation du temps.
 */
const captureContractMonster = (contract: (typeof GUILD_CONTRACTS)[number]): string | null =>
  typeof contract.captureMonsterId === 'string' && contract.captureMonsterId !== '' ? contract.captureMonsterId : null;

export function worldAction(id: WorldActionDto['id'], label: string, reason?: string, payload?: WorldActionDto['payload'], minutes?: number, description?: string): WorldActionDto {
  return { id, label, enabled: reason === undefined, ...(reason ? { disabledReason: reason } : {}), ...(payload ? { payload } : {}), ...(minutes !== undefined ? { minutes } : {}), ...(description ? { description } : {}) };
}

export function exploreDistrict(state: GameState, district: unknown): void {
  const found = DISTRICTS.find((item) => item.id === district);
  if (!found) throw new Error('Quartier inconnu.');
  state.surface.district = found.id;
  state.surface.service = null;
  state.activeView = 'town';
  state.activeTownLocationId = null;
  if (found.id === 'city-gate') {
    state.surface.knownNpcs.kaede = found.id;
    state.surface.knownNpcs.olivier = found.id;
    state.surface.knownNpcs.brann = found.id;
    if (state.city.mode === 'governed' || state.city.mode === 'contested') {
      state.surface.knownNpcs.alderic = found.id;
      state.surface.knownNpcs.selyne = found.id;
    }
  }
  if (found.id === 'city-streets') {
    state.surface.knownNpcs.ino = NPC_LOCATIONS.ino!;
    syncDiscoveredNpcs(state);
  }
  if (found.id === 'city-streets' && state.city.dossiers['enemy-veiled-hand']) {
    state.surface.knownNpcs.neela = NPC_LOCATIONS.neela!;
    state.surface.knownNpcs.maitreespion = NPC_LOCATIONS.maitreespion!;
    state.surface.knownNpcs.darknight = NPC_LOCATIONS.darknight!;
  }
}

function arrive(state: GameState, to: string, narrativeCorrelationId?: string) {
  const world = state.surface;
  world.travel = null;
  world.position = to;
  delete world.legacyReturn;
  if (!world.visited.includes(to)) world.visited.push(to);
  world.district = 'city-gate';
  world.service = null;
  if (to === CITY) {
    world.knownNpcs.kaede = world.district;
    world.knownNpcs.olivier = world.district;
  }
  if (WORLD_PLACES.find((place) => place.id === to)?.kind === 'village') {
    const villageNpcIds: Readonly<Record<string, string>> = {
      'hameau-des-passeurs': 'villagere-ferry',
      'pierre-muette': 'villagere-stone',
      'comptoir-des-invoques': 'villagere-comptoir',
      'hameau-de-la-bete': 'villagere-bete',
      'fief-de-lignee': 'villagere-lignee',
      'val-putride': 'villagere-val-putride',
    };
    const npcId = villageNpcIds[to];
    if (npcId) world.knownNpcs[npcId] = to;
  }
  state.activeTownLocationId = null;
  state.activeView = to === HOME ? 'main-menu' : to === CITY ? 'town' : 'settlement';
  if (to === STONE && world.investigation.stage === 'confirmed') world.investigation.stage = 'resolved';
  // Capture en transit : à l'arrivée à Helliyard, le monstre rejoint la réserve du
  // donjon (place-monster le placera sans coût d'invocation) ; le transit s'efface.
  if (to === HOME && world.capturedMonster) {
    const capture = world.capturedMonster;
    world.capturedMonster = null;
    const definition = monsters.find((monster) => monster.id === capture.monsterId);
    if (definition) {
      (state.dungeon.monsterReserve ??= []).push({
        kind: 'monster', id: state.nextId(), monsterId: definition.id,
        ...(capture.pact ? { pact: structuredClone(capture.pact) } : {}), level: 1, experience: 0,
        evolutionId: null, hp: definition.hp, maxHp: definition.hp, attack: Math.max(1, definition.attack),
        combatStyle: definition.combatStyle, lustAttack: definition.lustAttack, effects: [],
      });
      pushCityLog(state.city, state.day, 'world-guild', `${definition.title} capturé rejoint la réserve du donjon.`, state.nextId);
    }
  }
  pushCityLog(state.city, state.day, 'travel', `Arrivée à ${WORLD_PLACES.find((place) => place.id === to)!.name}.`, state.nextId);
  if (narrativeCorrelationId) {
    publishNarrativeEvent(state, {
      id: `location-entered:${narrativeCorrelationId}:${state.nextId()}`,
      type: 'LOCATION_ENTERED',
      correlationId: narrativeCorrelationId,
      payload: { location: to },
    });
  }
}

export function startTravel(state: GameState, to: unknown, options: { narrativeCorrelationId?: string } = {}) {
  if (typeof to !== 'string') throw new Error('Choisissez une destination.');
  const reason = travelReason(state, to);
  if (reason) throw new Error(reason);
  const route = routeBetween(state.surface.position, to)!;
  consumeDayMinutes(state, travelMinutes(state, to), returnMinutes(state.surface, to));
  if (route.danger > 0) {
    const rng = cityChannelRandom(state.city, 'world-travel', state.day);
    state.city.rngCounter += 1;
    if (rng() * 100 < route.danger) {
      state.surface.travel = { id: state.nextId(), to, ...(options.narrativeCorrelationId ? { narrativeCorrelationId: options.narrativeCorrelationId } : {}) };
      state.activeView = 'world-map';
      return;
    }
  }
  arrive(state, to, options.narrativeCorrelationId);
}

export function resolveTravel(state: GameState, id: unknown, choice: unknown) {
  const travel = state.surface.travel;
  if (!travel || id !== travel.id || (choice !== 'speak' && choice !== 'pass')) {
    throw new Error('Ce choix de rencontre est indisponible.');
  }
  if (choice === 'speak') state.storyClues += 1;
  pushCityLog(state.city, state.day, 'travel', choice === 'speak'
    ? 'Un voyageur vous renseigne sur les passages des Marches.'
    : 'Vous poursuivez votre route sans vous arrêter.', state.nextId);
  const narrativeCorrelationId = travel.narrativeCorrelationId;
  state.surface.travel = null;
  arrive(state, travel.to, narrativeCorrelationId);
}

export function investigationActions(state: GameState): Activity[] {
  const world = state.surface;
  const investigation = world.investigation;
  const inFerry = world.position === FERRY;
  const inCity = world.position === CITY;
  if (!inFerry && !inCity) return [];
  const actions: Activity[] = [];
  const street = world.district === 'city-streets';
  const gate = world.district === 'city-gate';
  const unavailable = inCity ? cityAccessReason(state) : surfaceBlock(state);
  const add = (step: string, label: string, minutes: number, reason: string | undefined, apply: () => void) => {
    actions.push({ action: worldAction('world-investigate', label, unavailable ?? reason ?? timeReason(state, minutes), { step }, minutes), apply });
  };
  if (inCity && investigation.stage === 'unknown') {
    add('discover', 'Vérifier la rumeur de Pierre-Muette', balance.discoveryMinutes,
      street ? undefined : 'Visitez les rues basses.', () => { investigation.stage = 'discovered'; });
  }
  if ((investigation.stage === 'discovered' || investigation.stage === 'active') && !investigation.interviewed && inCity) {
    add('interview', 'Interroger Kaede sur la borne', Math.max(balance.evidenceFloor, balance.interviewMinutes - effectiveSocialPresence(state)),
      gate ? undefined : 'Rejoignez la porte du Heaume Gris.', () => {
        investigation.interviewed = true;
        investigation.stage = 'active';
        world.knownNpcs.kaede = 'city-gate';
      });
  }
  if ((investigation.stage === 'discovered' || investigation.stage === 'active') && !investigation.observed && inFerry) {
    add('observe', 'Observer les marques du passage', Math.max(balance.evidenceFloor, balance.observeMinutes - state.player.stats.espionage),
      undefined, () => { investigation.observed = true; investigation.stage = 'active'; });
  }
  if (inCity && investigation.stage === 'active') {
    add('confirm', 'Recouper les indices', balance.confirmMinutes,
      !street ? 'Revenez dans les rues basses.' : !investigation.observed || !investigation.interviewed ? 'Il manque le témoignage ou les marques du passage.' : undefined,
      () => { investigation.stage = 'confirmed'; state.storyClues += 1; });
  }
  return actions;
}

type MissionBeat = 'briefing' | 'survey' | 'claim';

/** Écrit dans le journal de ville la réplique du donneur de mission (textes de guildMissions.ts). */
function logMission(state: GameState, contractId: string, beat: MissionBeat): void {
  const text = GUILD_MISSION_TEXTS[contractId];
  const line = beat === 'briefing' ? text?.briefing[0] : beat === 'claim' ? text?.onClaim[0] : text?.onSurvey;
  if (!text || !line) return;
  const giver = text.giverId === TURN_IN_NPC_ID && npcRemovedFromCity(state, text.giverId)
    ? 'Comptoir' : npcDefinitionById(text.giverId)?.name ?? text.giverId;
  pushCityLog(state.city, state.day, 'world-guild', beat === 'survey' ? line : `${giver} : ${line}`, state.nextId);
}

/** Remise du rapport : conversation avec la Réceptionniste (en pause jusqu'à ce qu'on lui parle). */
function openContractTurnIn(state: GameState, contract: (typeof GUILD_CONTRACTS)[number], handedIn: number, renownBefore: number): void {
  const roll = ((state.day * 53 + state.clockTick() * 29 + handedIn * 17) % 997) / 997;
  openTurnInDialogue(state, contract.id, {
    handedIn,
    renownBefore,
    renownAfter: state.surface.guild.renown,
    nearClosing: state.city.minuteOfDay >= balance.guildClose - 30,
    gold: contract.gold,
    title: contract.title,
    ...(contract.evidence ? { evidence: contract.evidence } : {}),
  }, state.surface.knownNpcs.receptionist ?? guildId, roll);
  logMission(state, contract.id, 'claim');
}

export function guildCounter(state: GameState) {
  const scene = counterScene(state);
  if (!scene || state.surface.position !== CITY || state.surface.service !== guildId ||
      state.surface.guild.status !== 'member' || state.surface.guild.contracts[scene.contractId] !== 'claimed') return;
  const reason = serviceReason(state, guildId) ?? timeReason(state, 0) ??
    (state.urbanBattle || state.dialogue?.status === 'ACTIVE' ? 'Terminez la scène en cours.' : undefined);
  return {
    contractId: scene.contractId,
    title: GUILD_CONTRACTS.find(c => c.id === scene.contractId)!.title,
    lines: scene.lines,
    actions: scene.choices.map(choice => worldAction('world-guild', choice.label, reason, {
      step: 'counter', contractId: scene.contractId, dialogueId: scene.dialogueId, choiceId: choice.id,
    }, 0)),
  };
}

export function guildActions(state: GameState): Activity[] {
  const world = state.surface;
  const guild = world.guild;
  const inGuild = world.position === CITY && world.service === guildId;
  const actions: Activity[] = [];
  const add = (step: string, label: string, minutes: number, apply: () => void, description?: string, contractId?: string, blocked?: string) => {
    const reason = (inGuild ? serviceReason(state, guildId, minutes) : surfaceBlock(state)) ?? timeReason(state, minutes) ?? blocked;
    const payload: WorldActionDto['payload'] = contractId ? { step, contractId } : { step };
    actions.push({ action: worldAction('world-guild', label, reason, payload, minutes, description), apply });
  };
  if (inGuild && guild.status === 'introduced') {
    add('join', 'S’inscrire à la Guilde', balance.guildJoinMinutes, () => { guild.status = 'member'; },
      'Maître Harsk et la réceptionniste vous inscrivent au rang d’Aspirant. Inscription gratuite.');
  }
  if (guild.status !== 'member') return actions;
  // On montre les contrats du rang actuel et ceux du prochain rang (grisés) : pas les 19 d'un coup.
  const horizon = nextGuildRank(guild.renown)?.minRenown ?? Infinity;
  for (const contract of GUILD_CONTRACTS) {
    const status = guild.contracts[contract.id];
    if (!status && contract.renown > horizon) continue;
    if (inGuild && !status) {
      const locked = guild.renown < contract.renown ? `Rang ${guildRankTitle(contract.renown)} requis.` :
        !placeUnlocked(world, contract.place) ? 'Reconnaissez la route avant d’accepter ce contrat.' :
        COMBAT_CATEGORIES.has(contract.category) && captureContractMonster(contract) === null ? COMBAT_LOCK_REASON : undefined;
      add('accept', `Accepter · ${contract.title}`, 0, () => {
        guild.contracts[contract.id] = 'active';
        logMission(state, contract.id, 'briefing');
      }, `${contract.category} · ${contract.objective}`, contract.id, locked);
    } else if (world.position === contract.place && status === 'active' && (!contract.district || world.district === contract.district)) {
      // Sauvegarde ancienne : un contrat de combat déjà accepté ne peut plus passer
      // à « prêt » par le temps ; l'action reste visible, explicitement refusée.
      const captureMonsterId = captureContractMonster(contract);
      add('survey', contract.action, contract.minutes, () => {
        if (captureMonsterId !== null) {
          // Contrat de capture : la rencontre se joue en combat de surface ; le
          // passage à « prêt » n'arrivera qu'à la confirmation de capture.
          startContractBattle(state, contract.id);
          return;
        }
        guild.contracts[contract.id] = 'ready';
        logMission(state, contract.id, 'survey');
      }, contract.district ? contract.objective : undefined, contract.id,
      captureMonsterId !== null ? contractBattleBlockReason(state, contract.id) ?? undefined :
        COMBAT_CATEGORIES.has(contract.category) ? COMBAT_LOCK_REASON : undefined);
    } else if (inGuild && status === 'ready') {
      const claimCaptureMonsterId = captureContractMonster(contract);
      // Ancienne sauvegarde ou refus : un contrat de capture sans capture enregistrée
      // (guild.captures) ne paie pas — seul le monstre vivant valide la remise.
      const captureMissing = claimCaptureMonsterId !== null && guild.captures?.[contract.id] !== claimCaptureMonsterId
        ? 'Capture requise : ce contrat exige le monstre vivant, pas un simple rapport.' : undefined;
      add('claim', `Remettre le rapport · ${contract.title}`, 0, () => {
        const handedIn = Object.values(guild.contracts).filter((entry) => entry === 'claimed').length;
        const renownBefore = guild.renown;
        state.services.ledger.apply(state.dungeon, contract.gold, `guild:${contract.id}`);
        guild.renown += balance.contractStanding;
        guild.contracts[contract.id] = 'claimed';
        openContractTurnIn(state, contract, handedIn, renownBefore);
      }, `${contract.gold} or et ${balance.contractStanding} renommée de guilde.`, contract.id,
      captureMissing ?? (COMBAT_CATEGORIES.has(contract.category) && claimCaptureMonsterId === null ? COMBAT_LOCK_REASON : undefined));
    }
  }
  if (inGuild) {
    // Contrats prévus : visibles mais jamais acceptables tant que leur lieu est verrouillé.
    for (const planned of PLANNED_GUILD_CONTRACTS) {
      if (planned.renown > horizon) continue;
      const reason = guild.renown < planned.renown ? `Rang ${guildRankTitle(planned.renown)} requis.` :
        WORLD_PLACES.find((place) => place.id === planned.place)?.locked ?? 'Ce contrat n’est pas encore ouvert.';
      add('preview', `À venir · ${planned.title}`, 0, () => undefined, `${planned.category} · ${planned.objective}`, planned.id, reason);
    }
  }
  return actions;
}

export function restActions(state: GameState): Activity[] {
  if (state.surface.position !== CITY || state.surface.service !== 'tavern') return [];
  const minutes = 60;
  const reason = serviceReason(state, 'tavern', minutes) ?? timeReason(state, minutes) ??
    (sinTalentActiveRank(state, 'sloth.rest.nap') === 0 ? 'Requiert le talent Sieste.' :
      state.player.soul.coherence >= 100 ? 'Votre cohérence est déjà pleine.' : undefined);
  return [{ action: worldAction('world-rest', 'Se reposer', reason, undefined, minutes, 'Récupérez de la cohérence selon le rang du talent Sieste.'), apply: () => { sinNap(state); } }];
}

export function applyWorldActivity(state: GameState, id: string, payload: Readonly<Record<string, unknown>>) {
  if (id === 'world-guild' && payload.step === 'counter') {
    const action = guildCounter(state)?.actions.find(({ payload: offered }) =>
      offered?.contractId === payload.contractId && offered?.dialogueId === payload.dialogueId &&
      offered?.choiceId === payload.choiceId);
    if (!action?.enabled || typeof payload.dialogueId !== 'string' || typeof payload.choiceId !== 'string')
      throw new Error(action?.disabledReason ?? 'Ce rapport n’est plus disponible.');
    const reply = finishCounterScene(state, payload.dialogueId, payload.choiceId);
    pushCityLog(state.city, state.day, 'guild-counter', reply, state.nextId);
    return;
  }
  const candidates = id === 'world-investigate' ? investigationActions(state) : id === 'world-guild' ? guildActions(state) : restActions(state);
  const selected = candidates.find(({ action }) => action.payload?.step === payload.step &&
    action.payload?.contractId === payload.contractId);
  if (!selected || !selected.action.enabled) throw new Error(selected?.action.disabledReason ?? 'Cette activité est indisponible.');
  // Transaction globale : temps, or, renommée, journaux, dialogues et relations
  // sont restaurés si une étape échoue (par exemple une exception après le versement).
  runInTransaction(state, () => {
    if (id !== 'world-rest') consumeDayMinutes(state, selected.action.minutes ?? 0, returnMinutes(state.surface));
    selected.apply();
    pushCityLog(state.city, state.day, id, selected.action.label, state.nextId);
  });
}
