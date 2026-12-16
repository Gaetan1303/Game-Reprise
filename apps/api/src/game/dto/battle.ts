import { spellClock } from '../../../../../packages/content/src/spells.js';
import { SHADOW_STRIKE_ENERGY_COST } from '../state/definitions.js';
import type { GameState } from '../state/types.js';
import type {
  BattleDto,
  BattleActorDto,
  DungeonAction,
} from '../../../../../packages/contracts/src/rooms.js';
import {
  MONSTER_COMMAND_FAMILIES,
  MONSTER_LIMIT_BREAK_MAX,
  MONSTER_MAGIC_MANA_COST,
  monsterCommandFamily,
  monsters,
} from '../../../../../packages/content/src/index.js';
import { raiderActImage, raiderStatusImage } from '../raid/images.js';
import { makeDungeonAction } from './actions.js';
import { SIN_ACT_COHERENCE_COST, sinEdgeDeferLust, sinFingersLust } from '../sins/engine.js';

export function battleDto(state: Pick<GameState, 'activeRaid' | 'dungeon' | 'player'>): BattleDto | null {
  const active = state.activeRaid;
  if (active === null || active.raid.battle === null) {
    return null;
  }
  const battle = active.raid.battle;
  const room = state.dungeon.rooms.get(battle.roomId);
  const actors: BattleActorDto[] = battle.actors.map((actor) => ({
    id: actor.id,
    name: actor.name,
    kind: actor.kind,
    side: actor.side,
    image: actor.kind === 'raider'
      ? raiderStatusImage(active, actor.lust, actor.maxLust)
      : actor.image ?? null,
    hp: actor.hp,
    maxHp: actor.maxHp,
    mana: actor.kind === 'raider' ? active.raid.raider.mana ?? 0 : actor.mana ?? 0,
    maxMana: actor.kind === 'raider'
      ? active.raid.raider.maxMana ?? active.raid.raider.mana ?? 0
      : actor.maxMana ?? actor.mana ?? 0,
    attack: actor.attack,
    combatStyle: actor.combatStyle,
    lust: actor.lust,
    maxLust: actor.maxLust,
    resistances: { ...actor.resistances },
    statuses: actor.statuses
      .filter((status) => status.endsAt > active.world.tick)
      .map((status) => ({
        id: status.id,
        magnitude: status.magnitude,
        ...(status.remainingLordTurns === undefined ? {remainingTicks:status.endsAt-active.world.tick} : {remainingLordTurns:status.remainingLordTurns}),
      })),
    initiative: actor.initiative,
  }));
  const raider = actors.find((actor) => actor.kind === 'raider');
  const actions: DungeonAction[] = [];
  if (battle.outcome === null && active.pendingCapture === null && !active.complete) {
    const lordActive = battle.activeActorId === battle.lord.id;
    const canAct = lordActive && !battle.playerActionUsed;
    const shadowEnabled = canAct && state.player.energy >= SHADOW_STRIKE_ENERGY_COST;
    actions.push(
      makeDungeonAction(
        'shadow-strike',
        'Shadow Strike · 1 Energy',
        shadowEnabled,
        !lordActive
          ? 'The Dungeon Lord is not the active combatant.'
          : !canAct
            ? 'Your action is already spent this activation.'
            : 'Not enough Energy.',
      ),
    );
    const coherence = state.player.soul.coherence;
    const sinTarget = battle.actors.find((actor) => actor.kind === 'raider' && actor.hp > 0);
    const fingersLust = sinFingersLust(state);
    const edgeDefer = sinEdgeDeferLust(state);
    const fingersEnabled = canAct && coherence >= SIN_ACT_COHERENCE_COST && fingersLust > 0 &&
      sinTarget !== undefined && sinTarget.lust < sinTarget.maxLust;
    actions.push(
      makeDungeonAction(
        'sin-lust-act',
        'Doigts experts · 2 Cohérence',
        fingersEnabled,
        fingersLust <= 0
          ? 'Talent de Luxure « lust.hands.fingers » requis.'
          : !lordActive
            ? 'The Dungeon Lord is not the active combatant.'
            : !canAct
              ? 'Your action is already spent this activation.'
              : coherence < SIN_ACT_COHERENCE_COST
                ? 'Pas assez de cohérence.'
                : 'The target is already saturated with lust.',
        { act: 'fingers' },
      ),
    );
    const edgeEnabled = canAct && coherence >= SIN_ACT_COHERENCE_COST && edgeDefer > 0 &&
      sinTarget !== undefined && sinTarget.lust > 0;
    actions.push(
      makeDungeonAction(
        'sin-lust-act',
        'Bord · 2 Cohérence',
        edgeEnabled,
        edgeDefer <= 0
          ? 'Talent de Luxure « lust.hands.edge » requis.'
          : !lordActive
            ? 'The Dungeon Lord is not the active combatant.'
            : !canAct
              ? 'Your action is already spent this activation.'
              : coherence < SIN_ACT_COHERENCE_COST
                ? 'Pas assez de cohérence.'
                : 'The target has no lust to defer.',
        { act: 'edge' },
      ),
    );
    for (const spell of active.raid.spells) {
      if (spell.tags.includes('soul') && !state.player.soul.prepared.includes(spell.id)) continue;
      const lastCastAt = active.raid.lastSpellAt.get(spell.id) ?? -spell.cooldownTicks;
      const coolingDown = spellClock(spell,active.world.tick,active.raid.lordTurn) - lastCastAt < spell.cooldownTicks;
      const defender = battle.actors.find(
        (actor) => actor.side === 'dungeon' && actor.hp > 0,
      );
      const needsDefender =
        (spell.effect === 'heal' || spell.effect === 'buff') &&
        (defender === undefined ||
          (spell.effect === 'heal' && defender.hp >= defender.maxHp));
      const needsManaToSteal =
        spell.manaSteal !== undefined && (active.raid.raider.mana ?? 0) <= 0;
      const noDispelTarget = spell.soulEffect === 'dispel' && !raider?.mana && !raider?.statuses.some(s=>s.id==='buff');
      const needsPartner=spell.soulEffect==='linked' && battle.actors.filter(a=>a.side==='dungeon' && a.hp>0).length<2;
      const enabled = !needsPartner && !noDispelTarget &&
        state.player.mana >= spell.manaCost &&
        !coolingDown &&
        canAct &&
        !needsDefender &&
        !needsManaToSteal;
      const disabledReason = needsPartner ? 'Deux alliés vivants sont nécessaires.' : noDispelTarget ? 'Aucun effet dissipable.' :
        state.player.mana < spell.manaCost
          ? 'Not enough Mana.'
          : coolingDown
            ? 'This spell is still on cooldown.'
            : !canAct
              ? 'Your action is already spent this turn.'
              : needsDefender
                ? 'This spell needs a living defender in the battle.'
                : needsManaToSteal
                  ? 'The raider has no Mana left to steal.'
                : '';
      actions.push(
        makeDungeonAction(
          'cast-spell',
          `${spell.title} · ${spell.manaCost} Mana`,
          enabled,
          disabledReason,
          { spellId: spell.id },
        ),
      );
    }
    if (raider !== undefined) {
      for (const actor of battle.actors) {
        if (actor.side !== 'dungeon' || actor.kind !== 'monster' || actor.hp <= 0) {
          continue;
        }
        const monster = monsters.find((item) => item.title === actor.name);
        const family = monster === undefined ? 'transfuge' : monsterCommandFamily(monster);
        const familyDef = MONSTER_COMMAND_FAMILIES[family];
        const targetOk =
          raider.hp > 0 && !(raider.lust >= raider.maxLust) && !battle.outcome;
        const commandable = canAct && targetOk;
        const commandActs: Array<{
          act: 'attack' | 'magic' | 'special' | 'lust' | 'limit';
          label: string;
          enabled: boolean;
          reason: string;
        }> = [
          {
            act: 'attack',
            label: `Command ${actor.name}: Attack → ${raider.name}`,
            enabled: commandable,
            reason: commandable ? '' : battle.playerActionUsed ? 'Your action is already spent this turn.' : 'The Dungeon Lord is not the active combatant.',
          },
          {
            act: 'magic',
            label: `Command ${actor.name}: Magic (${MONSTER_MAGIC_MANA_COST} Mana) → ${raider.name}`,
            enabled: commandable && state.player.mana >= MONSTER_MAGIC_MANA_COST,
            reason: !commandable
              ? battle.playerActionUsed
                ? 'Your action is already spent this turn.'
                : 'The Dungeon Lord is not the active combatant.'
              : state.player.mana < MONSTER_MAGIC_MANA_COST
                ? 'Not enough Mana.'
                : '',
          },
          {
            act: 'special',
            label: `Command ${actor.name}: ${familyDef.specialTitle} (${familyDef.specialLustCost} Lust) → ${raider.name}`,
            enabled: commandable && actor.lust >= familyDef.specialLustCost,
            reason: !commandable
              ? battle.playerActionUsed
                ? 'Your action is already spent this turn.'
                : 'The Dungeon Lord is not the active combatant.'
              : actor.lust < familyDef.specialLustCost
                ? 'Not enough Lust for the special ability.'
                : '',
          },
          {
            act: 'lust',
            label: `Command ${actor.name}: Lust Act → ${raider.name}`,
            enabled: commandable,
            reason: commandable ? '' : battle.playerActionUsed ? 'Your action is already spent this turn.' : 'The Dungeon Lord is not the active combatant.',
          },
          {
            act: 'limit',
            label: `Limit Break: ${actor.name} + ${state.player.name} → ${raider.name}`,
            enabled: commandable && battle.limitBreak >= MONSTER_LIMIT_BREAK_MAX,
            reason: !commandable
              ? battle.playerActionUsed
                ? 'Your action is already spent this turn.'
                : 'The Dungeon Lord is not the active combatant.'
              : battle.limitBreak < MONSTER_LIMIT_BREAK_MAX
                ? 'The Limit Break gauge is not full yet.'
                : '',
          },
        ];
        for (const entry of commandActs) {
          actions.push(
            makeDungeonAction(
              'battle-command',
              entry.label,
              entry.enabled,
              entry.reason,
              { actorId: actor.id, targetId: raider.id, act: entry.act },
            ),
          );
        }
      }
    }
    actions.push(makeDungeonAction('end-battle-turn', 'End Turn', true, ''));
  }
  const source = battle.actors.find(actor => actor.id === battle.violation?.actorId);
  const actByTag: Record<string, string> = {
    tentacle: 'tentacle', spider: 'restraint', arcane: 'hypnosis', demon: 'overstim',
  };
  const act = source?.tags.map(tag => actByTag[tag]).find(Boolean) ?? 'tease';
  return {
    id: battle.id,
    roomId: battle.roomId,
    roomTitle: room?.title ?? '',
    round: battle.round,
    turnOrder: [...battle.turnOrder],
    turnIndex: battle.turnIndex,
    activeActorId: battle.activeActorId,
    lord: active.raid.lordAway ? null : { id: battle.lord.id, name: battle.lord.name },
    actors,
    playerActionUsed: battle.playerActionUsed,
    limitBreak: battle.limitBreak,
    violation: battle.violation === null ? null : { ...battle.violation, image: raiderActImage(active, act) },
    outcome: battle.outcome === null ? null : { ...battle.outcome },
    actions,
  };
}
