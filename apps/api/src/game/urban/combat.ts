import { createBattle, BattleSim, MAX_BATTLE_ROUNDS, type BattleState } from '../../../../../packages/sim/src/battleSim.js';
import { SeededRandom } from '../../../../../packages/sim/src/rng/seeded.js';
import { World, type WorldSnapshot } from '../../../../../packages/sim/src/world.js';
import { raidSpellbook } from '../soul/spellbook.js';
import { npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import { heroClassArtwork } from '../../../../../packages/content/src/portraits.js';
import { slaveAlly } from '../systems/allies.js';
import { shadowStrikeDamage } from '../systems/hero.js';
import { SHADOW_STRIKE_ENERGY_COST } from '../state/definitions.js';
import { MANA_PHIAL_ID, PLAYER_MANA_CAP } from '../state/definitions.js';
import { useConsumableCommand } from '../commands/market.js';
import { npcAccessReason, openCurrentPlace } from '../world/navigation.js';
import { npcPortrait } from '../npc/assets.js';
import { contextForLocation, SOCIAL_CONTEXTS } from '../relations/context.js';
import { pushCityLog } from '../city/state.js';
import { runInTransaction } from '../state/rollback.js';
import { isCharacterOnMission } from '../missions/runtime.js';
import type { GameState } from '../state/types.js';

export type UrbanCause = 'attack' | 'hostile-dialogue' | 'suspicion' | 'theft' | 'infiltration' | 'quest' | 'duel';
export interface UrbanBattle {
  id: string;
  npcId: string;
  companionId: string;
  cause: UrbanCause;
  locationId: string;
  witnesses: number;
  battle: BattleState;
  world: WorldSnapshot;
  rng: number[];
  lastSpellAt: Record<string, number>;
  result: 'victory' | 'defeat' | 'fled' | 'stalemate' | null;
  consequencesApplied: boolean;
  log: string[];
}

function availableCompanion(state: GameState, id: string) {
  const slave = state.dungeon.slaves.get(id);
  const ally = slave ? slaveAlly(slave) : null;
  return slave && ally && ally.hp > 0 && slave.job === 'idle' &&
    !isCharacterOnMission(state, slave.characterId ?? slave.id) ? { slave, ally } : null;
}

export function urbanCompanions(state: GameState) {
  return [...state.dungeon.slaves.values()].map(slave => ({
    id: slave.id, name: slave.name,
    available: availableCompanion(state, slave.id) !== null,
    selected: state.urbanCompanionId === slave.id,
  }));
}

export function urbanCompanionReady(state: GameState): boolean {
  return typeof state.urbanCompanionId === 'string' && availableCompanion(state, state.urbanCompanionId) !== null;
}

export function selectUrbanCompanion(state: GameState, rawId: unknown): void {
  if (state.surface.position !== 'helliyard' || state.surface.travel !== null || state.urbanBattle) throw new Error('Choisissez votre accompagnateur à Helliyard.');
  if (rawId === null) { state.urbanCompanionId = null; return; }
  if (typeof rawId !== 'string' || availableCompanion(state, rawId) === null) throw new Error('Cet esclave est indisponible.');
  state.urbanCompanionId = rawId;
}

/**
 * Raison pour laquelle un combat urbain contre `npcId` est impossible maintenant, ou `null`.
 * Source unique : le bouton du DTO, la commande `urban-start`, le dialogue hostile et les
 * déclencheurs d'incident l'utilisent tous, pour qu'un bouton affiché corresponde toujours
 * à une commande acceptée.
 */
export function urbanBattleBlockReason(state: GameState, npcId: string): string | null {
  if (!state.setupComplete || state.activeRaid || state.urbanBattle || state.surface.travel || state.city?.pendingEvent) {
    return 'Un autre événement est en cours.';
  }
  if (state.surface.position === 'helliyard') return 'Le combat urbain se déroule en ville ou au village.';
  if (!npcDefinitionById(npcId)) return 'PNJ inconnu.';
  const access = npcAccessReason(state, npcId);
  if (access) return access;
  if (!urbanCompanionReady(state)) return 'Choisissez un esclave accompagnateur disponible à Helliyard.';
  return null;
}

export function startUrbanBattle(state: GameState, rawNpcId: unknown, cause: UrbanCause = 'attack'): UrbanBattle {
  const npcId = typeof rawNpcId === 'string' ? rawNpcId : '';
  const blocked = urbanBattleBlockReason(state, npcId);
  if (blocked) throw new Error(blocked);
  const npc = npcDefinitionById(npcId)!;
  const companionId = state.urbanCompanionId!;
  const selected = availableCompanion(state, companionId)!;
  const locationId = state.surface.service ?? state.surface.district ?? state.surface.position;
  const witnesses = state.dialogue?.targetNpcId === npcId
    ? SOCIAL_CONTEXTS[state.dialogue.contextType].witnesses
    : contextForLocation(locationId).witnesses;
  const world = new World({ next: () => state.nextId() });
  const rng = new SeededRandom(state.idSequence() + state.day * 137 + state.clockTick());
  const id = state.nextId();
  const battle = createBattle(id, locationId, [
    {
      id: selected.slave.id, name: selected.slave.name, kind: 'ally', side: 'dungeon', ...(selected.ally.image ? { image: selected.ally.image } : {}),
      hp: selected.ally.hp, maxHp: selected.ally.maxHp, attack: selected.ally.damage,
      combatStyle: 'physical', lustAttack: 0, resistances: selected.ally.resistances,
      statuses: selected.ally.statuses, tags: selected.ally.traits,
      initiative: selected.slave.stats.agility ?? undefined,
    },
    {
      id: `npc-${npcId}`, name: npc.name, kind: 'raider', side: 'invader',
      ...(npcPortrait(npcId, 'calm') ? { image: npcPortrait(npcId, 'calm')! } : {}),
      hp: 30 + 10 * npc.rank + 3 * npc.ment, maxHp: 30 + 10 * npc.rank + 3 * npc.ment,
      attack: 4 + 2 * npc.rank + npc.cha, combatStyle: npc.ment > npc.cha ? 'arcane' : 'physical',
      lustAttack: 0, resistances: { damage: 0, lust: 0, control: 0 },
      initiative: npc.rank + Math.floor(npc.cha / 2),
    },
  ], rng, { id: 'lord', name: state.player.name });
  const npcActor = battle.actors.find(actor => actor.id === `npc-${npcId}`)!;
  npcActor.mana = npc.ment;
  npcActor.maxMana = npc.ment;
  const sim = new BattleSim(world, rng);
  sim.begin(battle);
  const urban: UrbanBattle = { id, npcId, companionId, cause, locationId, witnesses, battle,
    world: world.snapshot(), rng: rng.snapshot(), lastSpellAt: {}, result: null, consequencesApplied: false,
    log: [`${state.player.name} et ${selected.slave.name} affrontent ${npc.name}.`] };
  state.urbanBattle = urban;
  state.dialogue = null;
  state.activeView = 'urban-combat';
  finishUrbanBattle(state, urban);
  return urban;
}

function finishUrbanBattle(state: GameState, urban: UrbanBattle): void {
  const ally = urban.battle.actors.find(actor => actor.id === urban.companionId);
  const slave = state.dungeon.slaves.get(urban.companionId);
  if (ally && slave) { slave.raidHp = ally.hp; slave.raidMaxHp = ally.maxHp; }
  if (urban.result === null && urban.battle.outcome) {
    urban.result = urban.battle.outcome.type === 'raider-down' || urban.battle.outcome.type === 'raider-captured'
      ? 'victory' : urban.battle.outcome.type === 'room-cleared' ? 'defeat' : 'stalemate';
  }
  if (urban.result === null || urban.consequencesApplied) return;
  urban.consequencesApplied = true;
  const label = urban.result === 'victory' ? 'victoire' : urban.result === 'fled' ? 'fuite' : 'défaite';
  urban.log.push(`Combat terminé : ${label}.`);
  if (state.surface.position === 'city' && urban.witnesses > 0 && urban.cause !== 'duel') {
    state.searchHeat = Math.min(4, state.searchHeat + 1);
  }
  pushCityLog(state.city, state.day, 'urban-combat', `${urban.locationId} · ${urban.cause} contre ${urban.npcId} : ${label}.`, () => state.nextId());
}

export function urbanBattleAction(state: GameState, payload: Readonly<Record<string, unknown>>): void {
  runInTransaction(state, () => {
    const urban = state.urbanBattle;
    if (!urban || urban.result !== null || payload.battleId !== urban.id || payload.round !== urban.battle.round || payload.turnIndex !== urban.battle.turnIndex) throw new Error('Combat obsolète ou terminé.');
    if (urban.battle.activeActorId !== urban.battle.lord.id) throw new Error('Attendez le tour du héros.');
    const world = World.restore({ next: () => state.nextId() }, urban.world);
    const rng = SeededRandom.restore(urban.rng);
    const sim = new BattleSim(world, rng);
    const before = world.events.length;
    const action = payload.action;
    if (action === 'attack') {
      if (state.player.energy < SHADOW_STRIKE_ENERGY_COST) throw new Error('Énergie insuffisante.');
      sim.shadowStrike(urban.battle, shadowStrikeDamage(state));
      state.player.energy -= SHADOW_STRIKE_ENERGY_COST;
    } else if (action === 'spell') {
      const spell = raidSpellbook(state).find(item => item.id === payload.spellId && item.soulEffect !== 'summon' && item.soulEffect !== 'linked');
      if (!spell) throw new Error('Sort urbain indisponible.');
      if (state.player.mana < spell.manaCost) throw new Error('Mana insuffisant.');
      if (world.tick - (urban.lastSpellAt[spell.id] ?? -spell.cooldownTicks) < spell.cooldownTicks) throw new Error('Sort en recharge.');
      sim.castSpell(urban.battle, spell);
      state.player.mana -= spell.manaCost;
      if (spell.manaSteal) {
        const npc = urban.battle.actors.find(item => item.id === `npc-${urban.npcId}`)!;
        const drained = Math.min(spell.manaSteal, npc.mana ?? 0, PLAYER_MANA_CAP - state.player.mana);
        npc.mana = (npc.mana ?? 0) - drained;
        state.player.mana += drained;
      }
      urban.lastSpellAt[spell.id] = world.tick;
    } else if (action === 'item') {
      if (urban.battle.playerActionUsed) throw new Error('Action déjà utilisée.');
      useConsumableCommand(state, { itemId: MANA_PHIAL_ID });
      urban.battle.playerActionUsed = true;
    } else if (action === 'command') {
      if (urban.battle.playerActionUsed) throw new Error('Action déjà utilisée.');
      sim.command(urban.battle, urban.companionId, `npc-${urban.npcId}`);
      urban.battle.playerActionUsed = true;
    } else if (action === 'flee') {
      if (urban.battle.playerActionUsed) throw new Error('Action déjà utilisée.');
      urban.result = 'fled';
    } else if (action === 'end-turn') {
      sim.endTurn(urban.battle);
    } else throw new Error('Action urbaine inconnue.');
    urban.log.push(...world.events.slice(before).map(event => event.type.replaceAll('_', ' ').toLowerCase()));
    urban.log = urban.log.slice(-24);
    urban.world = world.snapshot();
    urban.rng = rng.snapshot();
    if (urban.battle.round > MAX_BATTLE_ROUNDS) urban.result = 'stalemate';
    finishUrbanBattle(state, urban);
  });
}

export function leaveUrbanBattle(state: GameState): void {
  if (!state.urbanBattle?.result) throw new Error('Terminez le combat avant de partir.');
  state.urbanBattle = null;
  openCurrentPlace(state);
}

export function normalizeUrbanBattle(raw: unknown, state: GameState): UrbanBattle | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Combat urbain invalide.');
  const battle = raw as Partial<UrbanBattle>;
  if (typeof battle.id !== 'string' || typeof battle.npcId !== 'string' || typeof battle.companionId !== 'string' ||
    !state.dungeon.slaves.has(battle.companionId) || !npcDefinitionById(battle.npcId) ||
    !battle.battle || !Array.isArray(battle.battle.actors) || !Array.isArray(battle.battle.turnOrder) ||
    !battle.world || !Array.isArray(battle.world.events) || !Array.isArray(battle.rng) ||
    !Array.isArray(battle.log) || battle.log.some(line => typeof line !== 'string') ||
    typeof battle.consequencesApplied !== 'boolean' || !battle.lastSpellAt || typeof battle.lastSpellAt !== 'object' ||
    typeof battle.locationId !== 'string' || typeof battle.witnesses !== 'number' || !Number.isSafeInteger(battle.witnesses) || battle.witnesses < 0 ||
    !['attack', 'hostile-dialogue', 'suspicion', 'theft', 'infiltration', 'quest', 'duel'].includes(battle.cause ?? '') ||
    ![null, 'victory', 'defeat', 'fled', 'stalemate'].includes(battle.result ?? null) ||
    (battle.result === null) === battle.consequencesApplied ||
    !Number.isSafeInteger(battle.battle.round) || battle.battle.round < 1 ||
    !Number.isSafeInteger(battle.battle.turnIndex) || battle.battle.turnIndex < 0 ||
    battle.battle.turnIndex >= battle.battle.turnOrder.length ||
    !battle.battle.actors.some(actor => actor.id === battle.companionId && actor.side === 'dungeon') ||
    !battle.battle.actors.some(actor => actor.id === `npc-${battle.npcId}` && actor.side === 'invader') ||
    !battle.battle.turnOrder.includes(battle.companionId) || !battle.battle.turnOrder.includes(`npc-${battle.npcId}`) ||
    !battle.battle.turnOrder.includes(battle.battle.lord?.id ?? '') ||
    battle.battle.actors.some(actor => !Number.isFinite(actor.hp) || !Number.isFinite(actor.maxHp) || actor.hp < 0 || actor.hp > actor.maxHp || actor.maxHp <= 0)) throw new TypeError('Combat urbain invalide.');
  SeededRandom.restore(battle.rng);
  World.restore({ next: () => state.nextId() }, battle.world);
  return battle as UrbanBattle;
}

export function urbanBattleDto(state: GameState) {
  const urban = state.urbanBattle;
  if (!urban) return null;
  const active = urban.result === null && urban.battle.activeActorId === urban.battle.lord.id && !urban.battle.playerActionUsed;
  const ally = urban.battle.actors.find(item => item.id === urban.companionId)!;
  const availableSpells = raidSpellbook(state).filter(item => item.soulEffect !== 'summon' && item.soulEffect !== 'linked' &&
    (item.effect !== 'heal' || ally.hp < ally.maxHp) && state.player.mana >= item.manaCost &&
    urban.world.tick - (urban.lastSpellAt[item.id] ?? -item.cooldownTicks) >= item.cooldownTicks);
  const payload = { battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex };
  return { id: urban.id, npcId: urban.npcId, companionId: urban.companionId, locationId: urban.locationId,
    witnesses: urban.witnesses, battle: urban.battle, result: urban.result, log: urban.log,
    hero: { name: state.player.name, energy: state.player.energy, mana: state.player.mana, portrait: state.player.customPortraitUrl ?? heroClassArtwork(state.player.originId ?? 'dimensional-architect') },
    actions: urban.result ? [{ id: 'urban-leave', label: 'Retour au lieu', enabled: true }] : [
      { id: 'urban-action', label: 'Attaquer', enabled: active && state.player.energy >= SHADOW_STRIKE_ENERGY_COST, payload: { ...payload, action: 'attack' } },
      ...availableSpells.map(spell => ({ id: 'urban-action', label: `${spell.tags.includes('soul') ? 'Héritage' : spell.effect === 'lust' ? 'LUST' : 'Magie'} · ${spell.title}`, enabled: active, payload: { ...payload, action: 'spell', spellId: spell.id } })),
      ...((state.itemStock[MANA_PHIAL_ID] ?? 0) > 0 ? [{ id: 'urban-action', label: 'Objet · Fiole de mana', enabled: active && state.player.mana < PLAYER_MANA_CAP, payload: { ...payload, action: 'item' } }] : []),
      { id: 'urban-action', label: 'Commander l’esclave', enabled: active, payload: { ...payload, action: 'command' } },
      { id: 'urban-action', label: 'Fuir', enabled: active, payload: { ...payload, action: 'flee' } },
      { id: 'urban-action', label: 'Terminer le tour', enabled: urban.result === null && urban.battle.activeActorId === urban.battle.lord.id, payload: { ...payload, action: 'end-turn' } },
    ] };
}
