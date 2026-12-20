import { CORRUPTION_TAINT, SIN_TAINT_GAINS, sinOfLustAct } from '../../../../../packages/content/src/index.js';
import { grantCorruptionTaint } from '../sins/corruption.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import type { GameState } from '../state/types.js';
import { dungeonDto } from '../dto/dungeon.js';
import { getAvailableSlaveRoom } from '../state/rooms.js';
import { effectiveSocialPresence, grantTaint, sinSpendCoherence } from '../sins/engine.js';
import { NTR_TUNING } from '../../../../../packages/lust/src/bond.js';
import type { ActTag } from '../../../../../packages/lust/src/domination.js';
import { NTR_DISABLED_FLAG, buildNpcChain, commitNpcChain, ensureNpcSnapshot, SEDUCE_COHERENCE_COST, SEDUCE_TETE_A_TETE_EXTRA, GIFT_GOLD_COST, HYPNOTIZE_COHERENCE_COST, INFILTRATE_COHERENCE_COST, BREAK_COHERENCE_COST } from '../npc/chain.js';
import { npcDefinitionById, npcServiceMinutes } from '../../../../../packages/content/src/index.js';
import type { NpcServiceId } from '../../../../../packages/content/src/index.js';
import { SeededRandom } from '../../../../../packages/sim/src/index.js';
import { ensureCityState, consumeDayMinutes, pushCityLog } from '../city/state.js';
import { fullPardon } from '../sins/engine.js';
import { npcActImage } from '../npc/assets.js';
import { isPerkService, perkServiceMinutes, runPerkService } from '../npc/perks.js';
import { npcAccessReason } from '../world/navigation.js';
import { NPC_INFORMATION_COST } from '../state/definitions.js';
import { runInTransaction } from '../state/rollback.js';

type NpcPayload = Readonly<Record<string, unknown>>;

/** Tirage déterministe : jour + horloge + séquence, avancé après chaque action. */
export function npcRoll(state: GameState): number {
  const rng = new SeededRandom(
    0x6e7472 + Math.imul(state.day, 7919) + Math.imul(state.clockTick(), 104_729) + Math.imul(state.idSequence(), 7919),
  );
  const value = rng.next();
  state.advanceClock();
  return value;
}

function requireNpcId(payload: NpcPayload): string {
  const npcId = payload.npcId;
  if (typeof npcId !== 'string' || npcId === '') {
    throw new Error('Un identifiant de PNJ est requis.');
  }
  if (npcDefinitionById(npcId) === undefined) {
    throw new Error(`PNJ inconnu « ${npcId} ».`);
  }
  return npcId;
}

function requireOutcome(payload: NpcPayload): 'denounce' | 'sabotage' | 'kill' {
  const outcome = payload.outcome;
  if (outcome !== 'denounce' && outcome !== 'sabotage' && outcome !== 'kill') {
    throw new Error('Choisis une issue de break : dénoncer, saboter ou tuer.');
  }
  return outcome;
}

function requireInfiltrationAction(payload: NpcPayload): 'trap' | 'charm-guard' | 'open-gate' | 'delay-patrol' {
  const action = payload.action;
  if (action !== 'trap' && action !== 'charm-guard' && action !== 'open-gate' && action !== 'delay-patrol') {
    throw new Error('Choisis une action d\u2019infiltration connue.');
  }
  return action;
}

function requireLustAct(payload: NpcPayload): ActTag {
  const act = payload.act;
  if (typeof act !== 'string') throw new Error('Un acte LUST est requis.');
  // The typed registry in the chain validates unknown string ids.
  return act as ActTag;
}

const NPC_SERVICE_LINES: Readonly<Record<NpcServiceId, string>> = Object.freeze({
  'guard-duty': 'Kaede, cheffe de la garde, indique les rondes et les règles de la porte.',
  'arcane-consultation': 'Olga, sorcière du marché noir, examine les signes magiques et partage ses hypothèses.',
  'black-market-spells': 'Olga ouvre son catalogue clandestin de sorts.',
  'sell-information': 'Ino vend un renseignement vérifiable sur les réseaux du Bas Quartier.',
  espionage: 'Ino mobilise son réseau d’espionnage et détourne l’attention des autorités.',
  'knight-briefing': 'Olivier, cheffe des chevaliers, partage les consignes et les mouvements de patrouille.',
  pray: 'La prière apaise les cendres et ouvre un moment de recueillement.',
  purify: 'La Prêtresse accomplit le rite de purification de l’Église.',
  quest: 'La Réceptionniste inscrit le héros sur le tableau des quêtes.',
  rumor: 'La Réceptionniste partage une rumeur récente des Marches.',
  serve: 'La Tavernière sert le comptoir et accueille les voyageurs.',
  manage: 'La Tavernière explique les charges et les décisions de la taverne.',
  'debt-quest': 'Tsunade révèle l’ampleur de sa dette : la suite de quête est ouverte.',
  chat: 'La Villageoise raconte ce qu’elle a vu pendant sa promenade.',
  'sleep-over': 'Vous passez la nuit sur place.',
  'guard-training': 'La garde vous entraîne.',
  'alter-reports': 'Les rapports de ronde sont réécrits.',
  'influence-surroundings': 'Les patrouilles s’écartent de votre influence.',
  'private-office': 'Le bureau privé s’ouvre devant vous.',
});

function requireService(payload: NpcPayload): NpcServiceId {
  const service = payload.service;
  if (typeof service !== 'string' || !(service in NPC_SERVICE_LINES)) {
    throw new Error('Service de PNJ inconnu.');
  }
  return service as NpcServiceId;
}

function npcServiceLine(npcId: string, service: NpcServiceId): string {
  if (service === 'espionage' && npcId === 'maitreespion') {
    return 'Maître Espion mobilise le réseau de la Guilde des voleurs et détourne l’attention des autorités.';
  }
  if (service === 'chat' && npcId === 'forgeronne') return 'La Forgeronne vous parle de son travail et des équipements de la ville.';
  if (service === 'chat' && npcId === 'darknight') return 'Darknight vous jauge et veille sur les accès des Bas-Fonds.';
  if (service === 'chat' && npcId === 'villageoise') return 'La Villageoise raconte ce qu’elle a vu dans le village où vous vous trouvez.';
  return NPC_SERVICE_LINES[service];
}

function npcServiceCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const service = requireService(payload);
  const definition = npcDefinitionById(npcId);
  if (!definition?.services?.includes(service)) {
    throw new Error(`Le PNJ ${npcId} ne propose pas ce service.`);
  }

  ensureCityState(state);
  if (isPerkService(service)) {
    const blocked = npcAccessReason(state, npcId, perkServiceMinutes(service));
    if (blocked) throw new Error(blocked);
    const line = runPerkService(state, npcId, service);
    return { dungeon: dungeonDto(state), line, npcId, service };
  }
  if (service === 'sell-information') {
    const price = NPC_INFORMATION_COST;
    if (state.dungeon.gold < price) throw new Error(`Un renseignement coûte ${price} or.`);
    state.services.ledger.apply(state.dungeon, -price, `ino:intel:${state.day}:${state.clockTick()}`);
    state.storyClues += 1;
  } else if (service === 'espionage') {
    state.searchHeat = Math.max(0, state.searchHeat - 1);
  }
  if (service === 'purify') {
    fullPardon(state);
  } else {
    consumeDayMinutes(state, npcServiceMinutes(service));
  }
  const flag = `NPC_SERVICE_${npcId.toUpperCase()}_${service.toUpperCase().replaceAll('-', '_')}`;
  state.storyFlags[flag] = true;
  const line = npcServiceLine(npcId, service);
  pushCityLog(state.city, state.day, 'npc-service', line, () => state.nextId());
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line, npcId, service };
}

/** Crée l'esclave issue du geass : classe conservée, standing de faction perdu. */
function createGeassedSlave(state: GameState, npcId: string, name: string): Slave {
  const slave: Slave = {
    id: state.nextId(),
    dungeonId: state.dungeon.id,
    roomId: null,
    name,
    charm: 55,
    obedience: 70,
    corruption: 40,
    fatigue: 0,
    job: 'idle',
    assignedAt: null,
    stats: {},
    charmed: true,
    originNpcId: npcId,
    bond: 'geass',
    level: 1,
    experience: 0,
    physicalTraits: [],
    kinks: [],
    turnOffs: [],
    skills: {},
  };
  state.dungeon.slaves.set(slave.id, slave);
  const room = getAvailableSlaveRoom(state);
  if (room !== undefined) {
    state.services.assignment.assign(state.dungeon, slave.id, room.roomId);
  }
  return slave;
}

/** Coûts COH des beats : séduction 2, hypnose 3, infiltration 2, break 4. */

function npcSeduceCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const gift = payload.gift === true;
  const teteATete = payload.teteATete === true;
  const chain = buildNpcChain(state);
  const result = chain.seduce(npcId, {
    heroCha: effectiveSocialPresence(state),
    gift,
    teteATete,
    roll: npcRoll(state),
  });
  if (gift) {
    if (state.dungeon.gold < GIFT_GOLD_COST) {
      throw new Error(`Un cadeau coûte ${GIFT_GOLD_COST} or.`);
    }
    state.services.ledger.apply(state.dungeon, -GIFT_GOLD_COST, 'npc-gift');
  }
  sinSpendCoherence(state, SEDUCE_COHERENCE_COST + (teteATete ? SEDUCE_TETE_A_TETE_EXTRA : 0));
  commitNpcChain(state, chain);
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line: result.line, success: result.success };
}

function npcHypnotizeCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const chain = buildNpcChain(state);
  const result = chain.hypnotize(npcId, {
    heroMent: state.player.stats.magic,
    tick: state.clockTick(),
    roll: npcRoll(state),
  });
  sinSpendCoherence(state, HYPNOTIZE_COHERENCE_COST);
  commitNpcChain(state, chain);
  state.dungeon.version += 1;
  return {
    dungeon: dungeonDto(state),
    line: result.line,
    success: result.success,
    ...(result.success
      ? { actionScene: { image: '/images/spells/geass.webp', label: 'Geass — emprise mentale', animation: 'geass' as const } }
      : {}),
  };
}

function npcLustActCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const act = requireLustAct(payload);
  const accessReason = npcAccessReason(state, npcId);
  if (accessReason) throw new Error(accessReason);
  const chain = buildNpcChain(state);
  const result = chain.lustAct(npcId, { act, tick: state.clockTick(), roll: npcRoll(state) });
  commitNpcChain(state, chain);
  const sinId = sinOfLustAct(act);
  if (sinId !== null) {
    grantTaint(state, sinId, SIN_TAINT_GAINS.lustAct, `npc-lust-act:${npcId}:${act}:${state.day}`);
  }
  state.dungeon.version += 1;
  const image = npcActImage(npcId, act);
  return {
    dungeon: dungeonDto(state),
    line: result.line,
    convoitise: result.convoitise,
    undressed: result.undressed,
    armorBroken: result.armorBroken,
    lustApplied: result.lustApplied,
    lustAfter: result.lustAfter,
    actionScene: { image, label: `LUST · ${act}`, animation: 'lust' as const },
  };
}

function npcInfiltrateCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const action = requireInfiltrationAction(payload);
  const chain = buildNpcChain(state);
  const result = chain.infiltrate(npcId, { action, roll: npcRoll(state) });
  sinSpendCoherence(state, INFILTRATE_COHERENCE_COST);
  commitNpcChain(state, chain);
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line: result.line, lines: [...result.lines], infiltrated: result.infiltrated, blown: result.blown };
}

function npcGeassCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const characterId = `npc-${npcId}`;
  const character = state.dungeon.characters.get(characterId);
  if (!character) throw new Error(`NPC ${npcId} has no registered Character identity.`);
  const chain = buildNpcChain(state);
  const npc = chain.entity(npcId);
  const result = chain.geass(npcId, { roll: npcRoll(state) });
  commitNpcChain(state, chain);
  const slave = createGeassedSlave(state, npc.id, npc.name);
  slave.characterId = characterId;
  character.status = 'enslaved';
  character.history.push({
    id: `capture-${characterId}`,
    day: state.day,
    type: 'capture',
    description: 'Bound by Geass and retained by the dungeon.',
  });
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line: result.line, slaveId: slave.id };
}

function npcPurifyCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const chain = buildNpcChain(state);
  const npc = chain.entity(npcId);
  const result = chain.purify(npcId);
  commitNpcChain(state, chain);
  for (const [slaveId, slave] of state.dungeon.slaves) {
    if (slave.originNpcId !== npcId) {
      continue;
    }
    if (slave.roomId !== null) {
      const room = state.dungeon.rooms.get(slave.roomId);
      if (room !== undefined) {
        room.occupants = room.occupants.filter(
          (occupant) => occupant.kind !== 'slave' || occupant.slaveId !== slaveId,
        );
      }
    }
    state.dungeon.slaves.delete(slaveId);
  }
  const character = state.dungeon.characters.get(`npc-${npcId}`);
  if (character !== undefined) {
    character.status = 'free';
    character.history.push({
      id: `release-npc-${npcId}`,
      day: state.day,
      type: 'release',
      description: 'Geass purified within the authorized window.',
    });
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), purified: true, allegiance: result.allegiance, line: `« ${npc.name} » est libérée du geass par la purification de l’Église.` };
}

function npcBreakCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const outcome = requireOutcome(payload);
  const chain = buildNpcChain(state);
  const result = chain.break(npcId, { outcome, roll: npcRoll(state) });
  sinSpendCoherence(state, BREAK_COHERENCE_COST);
  commitNpcChain(state, chain);
  if (result.holderKilled !== undefined) {
    state.dungeon.reputation = Math.max(0, state.dungeon.reputation - NTR_TUNING.break.killReputationPenalty);
    const character = state.dungeon.characters.get(`npc-${result.holderKilled}`);
    if (character !== undefined) {
      character.status = 'dead';
      character.history.push({
        id: `death-npc-${result.holderKilled}`,
        day: state.day,
        type: 'death',
        description: 'Killed by the mortal outcome of a yandere break.',
      });
    }
  }
  if (result.success) {
    const character = state.dungeon.characters.get(`npc-${npcId}`);
    if (character !== undefined) {
      character.history.push({
        id: `break-npc-${npcId}-${outcome}`,
        day: state.day,
        type: 'betrayal',
        description: `Affected by the yandere break outcome: ${outcome}.`,
      });
    }
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line: result.line, success: result.success, outcome: result.outcome, holderKilled: result.holderKilled ?? null };
}

function npcSatisfyCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const chain = buildNpcChain(state);
  const result = chain.satisfy(npcId, { roll: npcRoll(state) });
  if (result.success) {
    state.player.soul.coherence = Math.min(100, state.player.soul.coherence + result.coherenceGain);
    const character = state.dungeon.characters.get(`npc-${npcId}`);
    if (character !== undefined) {
      character.history.push({
        id: `satisfy-npc-${npcId}-${result.count}`,
        day: state.day,
        type: 'betrayal',
        description: `Soumission NTR accomplie sur la voie ${result.route}.`,
      });
    }
  }
  commitNpcChain(state, chain);
  state.dungeon.version += 1;
  return {
    dungeon: dungeonDto(state),
    line: result.line,
    success: result.success,
    route: result.route,
    devotion: result.devotion,
    devotionGain: result.devotionGain,
    coherenceGain: result.coherenceGain,
  };
}

function npcRecruitDetteCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const chain = buildNpcChain(state);
  const npc = chain.entity(npcId);
  const result = chain.recruitByDette(npcId);
  commitNpcChain(state, chain);
  const character = state.dungeon.characters.get(`npc-${npcId}`);
  if (character !== undefined) {
    character.status = 'recruited';
    character.history.push({
      id: `recruit-npc-${npcId}`,
      day: state.day,
      type: 'recruit',
      description: 'Recruited through debt while NTR is disabled.',
    });
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), recruited: result.npcId, line: `« ${npc.name} » rejoint votre domaine en règlement de sa dette.` };
}

/** Réglage « Vol de PNJ (NTR) » : coupe la chaîne, la remplace par la dette. */
function npcSettingCommandUnsafe(state: GameState, payload: NpcPayload) {
  const ntr = payload.ntr;
  if (typeof ntr !== 'boolean') {
    throw new Error('Le réglage NTR attend un booléen.');
  }
  if (ntr) {
    delete state.storyFlags[NTR_DISABLED_FLAG];
  } else {
    state.storyFlags[NTR_DISABLED_FLAG] = true;
  }
  ensureNpcSnapshot(state);
  state.dungeon.version += 1;
  return {
    dungeon: dungeonDto(state),
    line: ntr
      ? 'Vol de PNJ (NTR) activé : séduction, hypnose, infiltration, geass, break.'
      : 'Vol de PNJ (NTR) désactivé : le recrutement passe par la dette.',
  };
}


/**
 * Local transaction boundary for the NPC layer. NPC resolution may roll,
 * allocate ids, spend resources and update the bond snapshot before a domain
 * guard fails; all of those mutations are restored together on rejection.
 */
/**
 * Transaction des commandes PNJ : toute exception (métier ou technique) restaure
 * l'état complet via l'instantané partagé (héros, donjon, ville, NTR, relations,
 * temps, RNG, identifiants). Exportée pour les tests de non-régression.
 */
export function withNpcTransaction<T>(state: GameState, operation: () => T): T {
  return runInTransaction(state, operation);
}

export function npcSeduceCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcSeduceCommandUnsafe(state, payload));
}

export function npcHypnotizeCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcHypnotizeCommandUnsafe(state, payload));
}

export function npcLustActCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcLustActCommandUnsafe(state, payload));
}

export function npcInfiltrateCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcInfiltrateCommandUnsafe(state, payload));
}

export function npcGeassCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcGeassCommandUnsafe(state, payload));
}

function npcCorruptCommandUnsafe(state: GameState, payload: NpcPayload) {
  const npcId = requireNpcId(payload);
  const chain = buildNpcChain(state);
  const npc = chain.entity(npcId);
  const result = chain.corrupt(npcId, { roll: npcRoll(state) });
  commitNpcChain(state, chain);
  if (result.success) {
    const city = ensureCityState(state);
    pushCityLog(city, state.day, 'npc-corruption', `« ${npc.name} » (clergé) bascule dans la corruption : la messe noire commence.`, state.nextId);
    grantCorruptionTaint(state, CORRUPTION_TAINT.corruptClergy.sinId, CORRUPTION_TAINT.corruptClergy.amount, `clergy:${npcId}:${state.day}`, `corruption de ${npc.name}`);
    const character = state.dungeon.characters.get(`npc-${npcId}`);
    if (character !== undefined) {
      character.history.push({
        id: `corruption-npc-${npcId}`,
        day: state.day,
        type: 'betrayal',
        description: 'Corrupted after her psyche broke; she will hold the black mass.',
      });
    }
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line: result.line, corrupted: result.corrupted };
}

export function npcCorruptCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcCorruptCommandUnsafe(state, payload));
}

export function npcPurifyCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcPurifyCommandUnsafe(state, payload));
}

export function npcBreakCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcBreakCommandUnsafe(state, payload));
}

export function npcSatisfyCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcSatisfyCommandUnsafe(state, payload));
}

export function npcRecruitDetteCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcRecruitDetteCommandUnsafe(state, payload));
}

export function npcSettingCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcSettingCommandUnsafe(state, payload));
}

export function npcServiceCommand(state: GameState, payload: NpcPayload) {
  return withNpcTransaction(state, () => npcServiceCommandUnsafe(state, payload));
}
