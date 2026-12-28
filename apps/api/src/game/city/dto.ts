import { returnMinutes, timeReason, cityAccessReason } from '../world/rules.js';
import { DISTRICTS } from '../../../../../packages/content/src/worldMap.js';
import { audienceFactions, explorationMinutes } from '../soul/context.js';
import type { GameState } from '../state/types.js';
import type {
  CityActionControlDto,
  CityAdventureChoiceDto,
  CityAdventureDto,
  CityDto,
  CityDossierDto,
  CityEventChoiceDto,
  CityEventDto,
  CityGovernanceDto,
  CityLogDto,
} from '../../../../../packages/contracts/src/city.js';
import type { DungeonAction } from '../../../../../packages/contracts/src/rooms.js';
import type { CityState } from '../../../../../packages/domain/src/city.js';
import {
  CITY_CLOCK_CLOSE_MINUTE,
  CITY_MAX_SEEDS,
  formatCityClock,
  formatCityDuration,
  cityStageOf,
} from '../../../../../packages/domain/src/city.js';
import {
  CITY_ACTION_MINUTES,
  CITY_COST,
  CITY_DIRECTIVES,
  cityCharacterById,
  cityEventById,
} from '../../../../../packages/content/src/index.js';
import {
  activeSeedCount,
  chaosForecast,
  plantableSeedCount,
  seedsPlantedOnDay,
  cityModeAfterChaos,
} from '../../../../../packages/sim/src/index.js';
import { adventureChoices } from '../../../../../packages/sim/src/city/adventure.js';
import { cityAdventureById } from '../../../../../packages/content/src/city/adventures.js';
import { cityBlocked } from '../../../../../packages/domain/src/city.js';
import { dungeonMaterials } from '../systems/materials.js';

function action(
  id: DungeonAction['id'],
  label: string,
  enabled: boolean,
  disabledReason?: string,
  payload?: Readonly<Record<string, string | number | boolean>>,
  cost?: string,
): CityActionControlDto {
  return {
    id,
    label,
    enabled,
    ...(disabledReason === undefined ? {} : { disabledReason }),
    ...(payload === undefined ? {} : { payload }),
    ...(cost === undefined ? {} : { cost }),
  };
}

function cityResourceSummary(state: GameState): { mana: number; energy: number; gold: bigint; materials: number } {
  return {
    mana: state.player.mana,
    energy: state.player.energy,
    gold: state.dungeon.gold,
    materials: dungeonMaterials(state),
  };
}

export function cityExploreAction(state: GameState, city: CityState) {
  const minutes = explorationMinutes(state);
  const timeOk = city.minuteOfDay + minutes <= CITY_CLOCK_CLOSE_MINUTE - returnMinutes(state.surface) - returnMinutes(state.surface) - returnMinutes(state.surface) - returnMinutes(state.surface) - returnMinutes(state.surface) - returnMinutes(state.surface);
  const reasons: string[] = [];
  if (cityBlocked(city, state.day)) reasons.push('The guards closed the streets to you today.');
  if (city.pendingEvent !== null) reasons.push('Resolve the current event first.');
  if (!timeOk) reasons.push('The town has closed for the day.');
  return action(
    'city-explore',
    `Explore · ${formatCityDuration(minutes)}`,
    reasons.length === 0,
    reasons[0],
    undefined,
    formatCityDuration(minutes),
  );
}

export function cityInfiltrateActions(state: GameState, city: CityState) {
  const searchMinutes = CITY_ACTION_MINUTES.infiltrateSearch;
  const resources = cityResourceSummary(state);
  const undiscovered = cityUndiscoveredCount(city);
  const pendingReason = city.pendingEvent !== null ? 'Resolve the current event first.' : undefined;
  const blockedReason = cityBlocked(city, state.day)
    ? 'The guards closed the streets to you today.'
    : undefined;
  const timeOk = city.minuteOfDay + searchMinutes <= CITY_CLOCK_CLOSE_MINUTE;
  const search = action(
    'city-infiltrate',
    `Infiltrate · Search (${formatCityDuration(searchMinutes)})`,
    pendingReason === undefined && blockedReason === undefined && timeOk && undiscovered > 0 && resources.energy >= 1,
    pendingReason ??
      blockedReason ??
      (!timeOk
        ? 'The town has closed for the day.'
        : undiscovered === 0
          ? 'Every lead is already in your dossiers.'
          : resources.energy < 1
            ? 'Not enough Energy.'
            : undefined),
    undefined,
    `${formatCityDuration(searchMinutes)} · 1 Energy`,
  );
  return [search];
}

function cityUndiscoveredCount(city: CityState): number {
  const known = new Set(Object.keys(city.dossiers));
  let count = 0;
  for (const id of ['isolde', 'enemy-veiled-hand']) {
    if (!known.has(id)) count += 1;
  }
  return count;
}

export function cityPlantSeedAction(state: GameState, city: CityState) {
  const minutes = CITY_ACTION_MINUTES.plantSeed;
  const resources = cityResourceSummary(state);
  const cost = CITY_COST.plantSeed;
  const capacityOk = plantableSeedCount(city.seeds) < CITY_MAX_SEEDS;
  const dailyOk = seedsPlantedOnDay(city.seeds, state.day) < 2;
  const timeOk = city.minuteOfDay + minutes <= CITY_CLOCK_CLOSE_MINUTE;
  const reasons: string[] = [];
  if (city.mode === 'governed' || city.mode === 'contested') {
    reasons.push('The city is already yours.');
  }
  if (cityBlocked(city, state.day)) reasons.push('The guards closed the streets to you today.');
  if (city.pendingEvent !== null) reasons.push('Resolve the current event first.');
  if (!capacityOk) reasons.push('You cannot sustain more seeds.');
  if (!dailyOk) reasons.push('Two seeds per day at most.');
  if (!timeOk) reasons.push('The town has closed for the day.');
  if (resources.mana < cost.mana) reasons.push('Not enough Mana.');
  if (resources.energy < cost.energy) reasons.push('Not enough Energy.');
  if (resources.gold < cost.gold) reasons.push('Not enough Gold.');
  if (resources.materials < cost.materials) reasons.push('Not enough Materials.');
  return action(
    'city-plant-chaos-seed',
    'Sow Chaos · Plant a seed',
    reasons.length === 0,
    reasons[0],
    undefined,
    `${formatCityDuration(minutes)} · ${cost.mana} Mana · ${cost.energy} Energy · ${cost.gold} Gold · ${cost.materials} Materials`,
  );
}

export function cityConquerAction(state: GameState, city: CityState) {
  const minutes = CITY_ACTION_MINUTES.conquer;
  const resources = cityResourceSummary(state);
  const cost = CITY_COST.conquer;
  const ready = city.mode === 'conquest-ready';
  const timeOk = city.minuteOfDay + minutes <= CITY_CLOCK_CLOSE_MINUTE;
  const reasons: string[] = [];
  if (!ready) reasons.push('Chaos must reach 100%.');
  if (cityBlocked(city, state.day)) reasons.push('The guards closed the streets to you today.');
  if (city.pendingEvent !== null) reasons.push('Resolve the current event first.');
  if (!timeOk) reasons.push('The town has closed for the day.');
  if (resources.mana < cost.mana) reasons.push('Not enough Mana.');
  if (resources.energy < cost.energy) reasons.push('Not enough Energy.');
  if (resources.gold < cost.gold) reasons.push('Not enough Gold.');
  return action(
    'city-conquer',
    'Seize the City',
    reasons.length === 0,
    reasons[0],
    undefined,
    `${formatCityDuration(minutes)} · ${cost.mana} Mana · ${cost.energy} Energy · ${cost.gold} Gold`,
  );
}

export function cityGovernanceDto(state: GameState, city: CityState): CityGovernanceDto | null {
  if (city.governance === null) return null;
  const resources = cityResourceSummary(state);
  const directiveUsedToday = city.governance.lastDirectiveDay === state.day;
  const directives = CITY_DIRECTIVES.map((directive) => {
    const reasons: string[] = [];
    if (cityBlocked(city, state.day)) reasons.push('The guards closed the streets to you today.');
    if (city.pendingEvent !== null) reasons.push('Resolve the current event first.');
    if (directiveUsedToday) reasons.push('One directive per day.');
    if (city.minuteOfDay + CITY_ACTION_MINUTES.directive > CITY_CLOCK_CLOSE_MINUTE) {
      reasons.push('The town has closed for the day.');
    }
    if (resources.mana < directive.mana) reasons.push('Not enough Mana.');
    if (resources.gold < directive.gold) reasons.push('Not enough Gold.');
    return action(
      'city-govern',
      directive.label,
      reasons.length === 0,
      reasons[0],
      { directiveId: directive.id },
      `${directive.gold > 0n ? `${directive.gold} Gold` : `${directive.mana} Mana`}`,
    );
  });
  return {
    legitimacy: city.governance.legitimacy,
    resistance: city.governance.resistance,
    stability: city.stability,
    directives,
  };
}

function eventChoiceDto(
  state: GameState,
  city: CityState,
  choice: { id: string; label: string },
  enabled: boolean,
  disabledReason: string | undefined,
): CityEventChoiceDto {
  return {
    id: choice.id,
    label: choice.label,
    enabled,
    ...(disabledReason === undefined ? {} : { disabledReason }),
    action: action(
      'city-resolve-event',
      choice.label,
      enabled,
      disabledReason,
      { eventId: city.pendingEvent?.id ?? '', choiceId: choice.id },
    ),
  };
}

export function cityPendingEventDto(state: GameState, city: CityState): CityEventDto | null {
  if (city.pendingEvent === null) return null;
  const event = cityEventById(city.pendingEvent.definitionId);
  if (event === undefined) {
    // Définition disparue du catalogue (dérive de contenu) : sans ce repli, la
    // ville reste bloquée sans overlay — toutes les actions refusent
    // « Résolvez d'abord la rencontre » alors que rien n'est affiché.
    return {
      id: city.pendingEvent.id,
      eventId: city.pendingEvent.id,
      title: 'Rencontre évanouie',
      text: 'Le souvenir de la rencontre s\'efface — elle n\'a plus d\'effet.',
      portrait: null,
      choices: [{
        id: 'dismiss',
        label: 'Poursuivre',
        enabled: true,
        action: action('city-resolve-event', 'Poursuivre', true, undefined, {
          eventId: city.pendingEvent.id,
          choiceId: '__dismiss__',
        }),
        outcome: 'Le moment passe.',
      }],
    };
  }
  const narrowed = city.pendingEvent.narrowedChoices;
  const choices = event.choices
    .filter((choice) => narrowed === undefined || narrowed.includes(choice.id))
    .map((choice) => ({ ...eventChoiceDto(state, city, choice, true, undefined), outcome: choice.outcome }));
  return {
    id: city.pendingEvent.id,
    eventId: city.pendingEvent.id,
    title: event.title,
    text: event.text,
    portrait: event.portrait ?? null,
    choices,
  };
}

export function cityDossierDtos(state: GameState, city: CityState): CityDossierDto[] {
  return Object.values(city.dossiers)
    .sort((left, right) => left.targetId.localeCompare(right.targetId))
    .map((dossier) => {
      const character = cityCharacterById(dossier.targetId);
      const adventureDef =
        character?.adventureId !== null && character?.adventureId !== undefined
          ? cityAdventureById(character.adventureId)
          : undefined;
      const adventure =
        character?.adventureId !== null && character?.adventureId !== undefined
          ? city.adventures[character.adventureId] ?? null
          : null;
      let dossierAction: DungeonAction | undefined;
      if (adventureDef !== undefined && adventure === null) {
        const timeOk = city.minuteOfDay + CITY_ACTION_MINUTES.infiltrateDossier <= CITY_CLOCK_CLOSE_MINUTE;
        const enabled =
          timeOk &&
          city.pendingEvent === null &&
          !cityBlocked(city, state.day) &&
          state.player.energy >= 1 &&
          state.activeRaid === null;
        dossierAction = {
          id: 'city-infiltrate',
          label: `Infiltrate · ${formatCityDuration(CITY_ACTION_MINUTES.infiltrateDossier)}`,
          enabled,
          ...(enabled
            ? {}
            : {
                disabledReason: !timeOk
                  ? 'The town has closed for the day.'
                  : state.player.energy < 1
                    ? 'Not enough Energy.'
                    : city.pendingEvent !== null
                      ? 'Resolve the current event first.'
                      : 'Unavailable.',
              }),
          payload: { dossierId: dossier.id },
        };
      }
      return {
        id: dossier.id,
        kind: dossier.kind,
        targetId: dossier.targetId,
        name: character?.name ?? dossier.targetId,
        title: character?.title ?? 'Unknown',
        description: character?.description ?? '',
        discoveredDay: dossier.discoveredDay,
        relationship: city.relationships[dossier.targetId] ?? null,
        lastLocation: DISTRICTS.find((district) => district.id === state.surface.knownNpcs[dossier.targetId])?.name ?? (dossier.targetId === 'isolde' ? 'Rues basses' : null),
        adventureStatus: adventure?.status ?? null,
        ...(dossierAction === undefined ? {} : { action: dossierAction }),
      };
    });
}

export function cityAdventureDtos(state: GameState, city: CityState): CityAdventureDto[] {
  return Object.values(city.adventures)
    .sort((left, right) => left.adventureId.localeCompare(right.adventureId))
    .map((adventureState): CityAdventureDto => {
      const adventure = cityAdventureById(adventureState.adventureId);
      const character = cityCharacterById(adventureState.characterId);
      const node = adventure?.nodes[adventureState.currentNodeId];
      let choices: CityAdventureChoiceDto[] = [];
      if (adventure !== undefined && node !== undefined && adventureState.status === 'active') {
        const gated = adventureChoices(adventure, adventureState, city.relationships);
        const minutesById = new Map(node.choices.map((choice) => [choice.id, choice.minutes] as const));
        choices = gated.map((entry) => {
          const reason = entry.disabledReason ?? cityAccessReason(state) ?? timeReason(state, entry.choice.minutes);
          const enabled = entry.enabled && reason === undefined;
          return {
            id: entry.choice.id,
            label: entry.choice.label,
            enabled,
            ...(reason === undefined ? {} : { disabledReason: reason }),
            action: action(
              'city-adventure-choice',
              entry.choice.label,
              enabled,
              reason,
              {
                adventureId: adventureState.adventureId,
                nodeId: adventureState.currentNodeId,
                choiceId: entry.choice.id,
              },
            ),
            ...(minutesById.get(entry.choice.id)
              ? { cost: formatCityDuration(minutesById.get(entry.choice.id)!) }
              : {}),
          };
        });
      }
      return {
        adventureId: adventureState.adventureId,
        characterId: adventureState.characterId,
        name: character?.name ?? adventureState.characterId,
        title: adventure?.title ?? adventureState.adventureId,
        status: adventureState.status,
        node:
          node === undefined || adventureState.status !== 'active'
            ? null
            : {
                id: node.id,
                text: node.text,
                choices,
              },
      };
    });
}

export function cityLogDtos(city: CityState): CityLogDto[] {
  return city.history
    .slice(-20)
    .reverse()
    .map((entry) => ({
      id: entry.id,
      day: entry.day,
      minute: formatCityClock(entry.minute),
      message: entry.message,
    }));
}

export function cityDto(state: GameState): CityDto {
  const city = state.city;
  const chaosPoints = city.chaosBp / 100;
  const forecast = chaosForecast(city.seeds, city.defense, city.religion, city.infamy);
  const governance = cityGovernanceDto(state, city);
  const actions = [
    cityExploreAction(state, city),
    ...cityInfiltrateActions(state, city),
    ...audienceFactions(state).map(faction=>{
      const reason = city.pendingEvent ? 'Terminez la rencontre.' : state.player.soul.lastAudienceDay === state.day ?
        'Revenez demain.' : city.minuteOfDay+60>CITY_CLOCK_CLOSE_MINUTE - returnMinutes(state.surface) ? 'La ville ferme avant la fin de l’audience.' : undefined;
      const standing = state.player.soul.factionStanding[faction] ?? 0;
      return action('city-audience',faction+' · manifester son Essence · réputation '+standing+'/100'+(standing===2?' · offre de fragment':''),!reason,reason,{faction},'1 h');
    }),
    ...(governance === null
      ? [cityPlantSeedAction(state, city), cityConquerAction(state, city)]
      : governance.directives),
  ];
  return {
    revision: city.revision,
    day: state.day,
    clock: {
      minute: formatCityClock(city.minuteOfDay),
      remaining: formatCityDuration(Math.max(0, CITY_CLOCK_CLOSE_MINUTE - city.minuteOfDay)),
      closed: city.minuteOfDay >= CITY_CLOCK_CLOSE_MINUTE,
    },
    indicators: {
      chaos: Math.round(chaosPoints * 100) / 100,
      defense: city.defense,
      religion: city.religion,
      infamy: city.infamy,
      stability: city.stability,
    },
    stage: cityStageOf(city.chaosBp),
    mode: cityModeAfterChaos(city.chaosBp, city.mode),
    seeds: {
      active: activeSeedCount(city.seeds),
      dormant: city.seeds.filter((seed) => seed.status === 'dormant').length,
      capacity: CITY_MAX_SEEDS,
      plantedToday: seedsPlantedOnDay(city.seeds, state.day),
    },
    actions,
    dossiers: cityDossierDtos(state, city),
    pendingEvent: cityPendingEventDto(state, city),
    adventures: cityAdventureDtos(state, city),
    governance,
    dailyForecast: forecast,
    recentEvents: cityLogDtos(city),
  };
}
