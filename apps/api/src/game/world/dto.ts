import type { GameState } from '../state/types.js';
import type { QuestEntryDto, WorldDto } from '../../../../../packages/contracts/src/world.js';
import { CITY, FERRY, STONE, DISTRICTS, GUILD_CONTRACTS, INVESTIGATION_STEPS, SURFACE_BALANCE, WORLD_PLACES, WORLD_ROUTES } from '../../../../../packages/content/src/worldMap.js';
import { itemFor } from '../../../../../packages/content/src/index.js';
import { GUILD_MISSION_TEXTS, guildRankTitle, nextGuildRank } from '../../../../../packages/content/src/city/guildMissions.js';
import { npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import { npcRemovedFromCity } from './navigation.js';
import { pendingTurnIn, TURN_IN_NPC_ID } from '../dialogue/turnIn.js';
import { formatCityClock } from '../../../../../packages/domain/src/city.js';
import { MANA_PHIAL_ID, MANA_PHIAL_RECOVERY, PLAYER_MANA_CAP } from '../state/definitions.js';
import { dungeonMaterials } from '../systems/materials.js';
import { gamePhaseOf } from '../lifecycle/gamePhase.js';
import { explorationMinutes } from '../soul/context.js';
import { cityAccessReason, placeUnlocked, routeBetween, surfaceBlock, timeReason, travelMinutes, travelReason } from './rules.js';
import { guildCounter, guildActions, investigationActions, restActions, worldAction } from './activities.js';
import { cityAdventureDtos, cityLogDtos } from '../city/dto.js';

export function journalDto(state: GameState): QuestEntryDto[] {
  const { guild, investigation, visited } = state.surface;
  const prologueDone = Boolean(state.storyFlags.PROLOGUE_DONE);
  const quests: QuestEntryDto[] = [
    { id: 'prologue', type: 'Principale', title: 'Le domaine caché', done: prologueDone, status: prologueDone ? 'Terminé' : 'En cours',
      objectives: [{ text: 'Préparer Helliyard et terminer le prologue.', done: prologueDone }] },
    { id: 'visit-ferry', type: 'Découverte', title: 'Les routes des Marches', done: visited.includes(FERRY),
      status: visited.includes(FERRY) ? 'Terminé' : 'À découvrir', objectives: [{ text: 'Atteindre le Hameau des Passeurs.', done: visited.includes(FERRY) }] },
  ];
  for (const campaign of state.versus?.campaigns ?? []) {
    if (![campaign.from, campaign.to].includes(state.dungeon.id)) continue;
    const done = !!campaign.result && (campaign.result !== 'victory' || !!campaign.outcome);
    quests.push({ id: campaign.id, title: 'Campagne · ' + (campaign.from === state.dungeon.id ? 'Offensive' : 'Défense'),
      type: 'Secondaire', status: done ? 'Résolue' : 'En cours', done,
      objectives: campaign.history.map(event => ({ text: event.message, done: true })) });
  }
  for (const event of state.urbanRegistry?.resolutions ?? []) {
    const person = state.dungeon.characters.get(event.personId);
    const description = person?.history.find(entry => entry.id === event.receiptId)?.description;
    if (!description) continue;
    const done = event.transfer !== 'waiting';
    quests.push({ id: event.receiptId, type: 'Secondaire', title: 'Combat · ' + person?.identity.name,
      done, status: done ? 'Résolu' : 'Transfert en attente', objectives: [{ text: description, done }] });
  }
  if (investigation.stage !== 'unknown') {
    const confirmed = investigation.stage === 'confirmed' || investigation.stage === 'resolved';
    const flags = [true, investigation.interviewed, investigation.observed, confirmed, investigation.stage === 'resolved'];
    quests.push({ id: 'pierre-muette', type: 'Enquête', title: 'Sur la piste de Pierre-Muette',
      status: investigation.stage === 'resolved' ? 'Résolue' : confirmed ? 'Piste confirmée' : investigation.stage === 'discovered' ? 'Découverte' : 'En cours',
      done: investigation.stage === 'resolved', objectives: INVESTIGATION_STEPS.map((text, index) => ({ text, done: flags[index]! })),
      reward: 'Route vers Pierre-Muette et une information sur les Marches.' });
  }
  for (const contract of GUILD_CONTRACTS) {
    const status = guild.contracts[contract.id];
    if (!status) continue;
    const text = GUILD_MISSION_TEXTS[contract.id];
    const giver = text?.giverId === TURN_IN_NPC_ID && npcRemovedFromCity(state, TURN_IN_NPC_ID)
      ? 'Comptoir de la Guilde' : text && npcDefinitionById(text.giverId)?.name;
    quests.push({ id: contract.id, type: 'Contrat', title: contract.title, done: status === 'claimed',
      ...(giver ? { giver } : {}), ...(text ? { hint: text.tip } : {}),
      status: status === 'claimed' ? 'Récompensé' : status === 'ready' ? 'Rapport à remettre' : 'En cours',
      objectives: [{ text: contract.objective, done: status !== 'active' }, { text: 'Remettre le rapport à la Guilde.', done: status === 'claimed' }],
      reward: `${contract.gold} or · ${SURFACE_BALANCE.contractStanding} renommée de guilde` });
  }
  return quests.concat(cityAdventureDtos(state, state.city).map((adventure) => ({
    id: adventure.adventureId, type: 'Secondaire', title: adventure.title, done: adventure.status !== 'active',
    status: { active: 'En cours', completed: 'Terminée', declined: 'Refusée', abandoned: 'Abandonnée' }[adventure.status],
    objectives: adventure.node ? [{ text: adventure.node.text, done: false }] : [],
  })));
}

export function inventoryDto(state: GameState) {
  return {
    materials: dungeonMaterials(state),
    consumables: (state.itemStock[MANA_PHIAL_ID] ?? 0) > 0 ? [{ title: 'Fiole de mana', quantity: state.itemStock[MANA_PHIAL_ID]!,
      action: worldAction('use-consumable', 'Boire une fiole', state.activeRaid ? 'Disponible entre deux raids.' : state.player.mana >= PLAYER_MANA_CAP ? 'Votre mana est déjà plein.' : undefined,
        { itemId: MANA_PHIAL_ID }, 0, `Récupérez ${MANA_PHIAL_RECOVERY} mana.`) }] : [],
    stock: Object.entries(state.itemStock).flatMap(([id, quantity]) => {
      const item = itemFor(id);
      return item && quantity > 0 ? [{ id, title: item.title, quantity }] : [];
    }),
    special: { fragments: state.player.soul.fragments.length },
    questItems: GUILD_CONTRACTS.flatMap((contract) => contract.evidence && state.surface.guild.contracts[contract.id] === 'ready' ? [contract.evidence] : []),
  };
}

export function worldDto(state: GameState): WorldDto & { recent: ReturnType<typeof cityLogDtos> } {
  const world = state.surface;
  const guild = world.guild;
  const minutes = explorationMinutes(state);
  const activeTravel = world.travel;
  const phase = gamePhaseOf(state);
  const nextRank = nextGuildRank(guild.renown);
  const actions = [
    ...(world.position === CITY ? DISTRICTS.map((district) => worldAction('city-explore',
      district.name, cityAccessReason(state) ?? timeReason(state, minutes), { district: district.id }, minutes)) : []),
    ...investigationActions(state).map(({ action }) => action),
    ...restActions(state).map(({ action }) => action),
  ];
  return {
    position: world.position,
    location: WORLD_PLACES.find((place) => place.id === world.position)!.name,
    hour: formatCityClock(state.city.minuteOfDay),
    phase: { setup: 'Préparatifs', management: 'Journée', raid: 'Invasion', 'raid-result': 'Aube' }[phase],
    revision: state.city.revision,
    district: world.position === CITY ? DISTRICTS.find((district) => district.id === world.district)?.name ?? null : null,
    places: WORLD_PLACES.map((place) => {
      const route = routeBetween(world.position, place.id);
      const objective = GUILD_CONTRACTS.find((contract) => contract.place === place.id && guild.contracts[contract.id] === 'active')?.objective;
      const unlocked = placeUnlocked(world, place.id);
      const reason = travelReason(state, place.id);
      const status = place.id === STONE && world.investigation.stage === 'unknown' ? 'unknown' :
        !unlocked ? 'locked' : world.visited.includes(place.id) ? 'visited' :
        route ? reason ? 'temporary' : 'accessible' : 'discovered';
      return { id: place.id, x: place.x, y: place.y, kind: place.kind, status, danger: route?.danger ?? 0,
        name: status === 'unknown' ? 'Lieu inconnu' : place.name,
        description: status === 'unknown' ? 'Un passage des Marches reste à découvrir.' : place.description,
        ...(place.image ? { image: place.image } : {}),
        ...(objective ? { objective } : {}),
        action: place.id === world.position
          ? worldAction('world-open-place', 'Revenir sur place', surfaceBlock(state))
          : worldAction('world-travel', 'Confirmer le trajet', place.locked ?? reason, { destination: place.id },
              route && unlocked ? travelMinutes(state, place.id) : undefined),
      };
    }),
    routes: WORLD_ROUTES.filter((route) => ![route.from, route.to].includes(STONE) || world.investigation.stage !== 'unknown')
      .map(({ from, to }) => ({ from, to })),
    actions,
    ...(world.position === CITY ? { exitAction: worldAction('open-world-map', 'Sortir vers la carte', surfaceBlock(state)) } : {}),
    guild: { status: guild.status, rank: guild.status !== 'member' ? 'Sans affiliation' : guildRankTitle(guild.renown), renown: guild.renown,
      nextRank: guild.status === 'member' && nextRank ? { title: nextRank.title, renown: nextRank.minRenown } : null,
      pendingTurnIn: pendingTurnIn(state),
      receptionistAbsent: !!npcRemovedFromCity(state, TURN_IN_NPC_ID),
      counter: guildCounter(state),
      counterReply: state.city.history.at(-1)?.type === 'guild-counter' ? state.city.history.at(-1)?.message : undefined,
      actions: guildActions(state).map(({ action }) => action) },
    journal: journalDto(state),
    travel: activeTravel ? {
      title: 'Un voyageur sur la route',
      text: 'À l’abri du vent, un voyageur attend le passage d’une patrouille. Il vous salue de la main.',
      choices: [
        worldAction('world-resolve-travel', 'Échanger des nouvelles', undefined, { encounterId: activeTravel.id, choice: 'speak' }, 0, 'Recevoir une information sur les passages.'),
        worldAction('world-resolve-travel', 'Poursuivre la route', undefined, { encounterId: activeTravel.id, choice: 'pass' }, 0),
      ],
    } : null,
    recent: cityLogDtos(state.city),
  };
}
