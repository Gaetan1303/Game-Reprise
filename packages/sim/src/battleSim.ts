import type { CombatStyle, RaidActor, RaidStatus } from '../../domain/src/models.js';
import { lustAdjusted, resistanceAdjusted } from '../../domain/src/models.js';
import type { Rng } from '../../domain/src/ports.js';
import type { SpellDef } from '../../content/src/spells.js';
import type { World } from './world.js';

export const MAX_BATTLE_ROUNDS = 64;
export const LORD_ID = 'lord';
export const MAX_LUST = 100;

export type BattleSide = 'invader' | 'dungeon';
export type BattleActorKind = 'raider' | 'monster' | 'ally' | 'lord';

export interface BattleActor {
  id: string;
  name: string;
  kind: BattleActorKind;
  side: BattleSide;
  image?: string;
  hp: number;
  maxHp: number;
  attack: number;
  combatStyle: CombatStyle;
  lustAttack: number;
  lust: number;
  maxLust: number;
  resistances: { damage: number; lust: number; control: number };
  statuses: RaidStatus[];
  initiative: number;
  commandedTargetId: string | null;
  violationLines: readonly string[];
}

export type BattleOutcomeType = 'room-cleared' | 'raider-down' | 'raider-captured' | 'stalemate';

export interface BattleOutcome {
  type: BattleOutcomeType;
  raiderId: string | null;
}

export interface BattleViolation {
  actorId: string;
  style: CombatStyle;
  amount: number;
  text: string;
}

export interface BattleState {
  id: string;
  roomId: string;
  round: number;
  actors: BattleActor[];
  turnOrder: string[];
  playerActionUsed: boolean;
  violation: BattleViolation | null;
  outcome: BattleOutcome | null;
}

export interface BattleSeedActor {
  id: string;
  name: string;
  kind: BattleActorKind;
  side: BattleSide;
  image?: string;
  hp: number;
  maxHp: number;
  attack: number;
  combatStyle: CombatStyle;
  lustAttack: number;
  lust?: number;
  maxLust?: number;
  resistances?: { damage: number; lust: number; control: number };
  statuses?: RaidStatus[];
  violationLines?: readonly string[];
}

export function createBattle(
  id: string,
  roomId: string,
  seeds: readonly BattleSeedActor[],
  rng: Rng,
): BattleState {
  const actors: BattleActor[] = seeds.map((seed) => ({
    id: seed.id,
    name: seed.name,
    kind: seed.kind,
    side: seed.side,
    ...(seed.image === undefined ? {} : { image: seed.image }),
    hp: seed.hp,
    maxHp: seed.maxHp,
    attack: seed.attack,
    combatStyle: seed.combatStyle,
    lustAttack: seed.lustAttack,
    lust: seed.lust ?? 0,
    maxLust: seed.maxLust ?? MAX_LUST,
    resistances: seed.resistances ?? { damage: 0, lust: 0, control: 0 },
    statuses: [...(seed.statuses ?? [])],
    initiative:
      seed.kind === 'lord' ? 12 + Math.floor(rng.next() * 4) : Math.floor(rng.next() * 12),
    commandedTargetId: null,
    violationLines: seed.violationLines ?? [],
  }));
  const turnOrder = actors
    .map((actor, index) => ({ actor, index }))
    .sort(
      (left, right) =>
        right.actor.initiative - left.actor.initiative || left.index - right.index,
    )
    .map((entry) => entry.actor.id);
  return {
    id,
    roomId,
    round: 1,
    actors,
    turnOrder,
    playerActionUsed: false,
    violation: null,
    outcome: null,
  };
}

function lustContext(invader: BattleActor): RaidActor {
  return {
    hp: invader.hp,
    maxHp: invader.maxHp,
    damage: 0,
    lust: invader.lust,
    maxLust: invader.maxLust,
    traits: [],
    resistances: invader.resistances,
    statuses: invader.statuses,
    exp: 0,
    gold: 0n,
  };
}

export interface CombatStyleContext {
  readonly tick: number;
  readonly lustContextOf: (invader: BattleActor) => RaidActor;
  readonly violationTextOf: (defender: BattleActor, invader: BattleActor) => string;
  readonly emit: (
    type: string,
    payload: Readonly<Record<string, string | number | boolean>>,
  ) => void;
}

export interface CombatStyleStrategy {
  readonly style: CombatStyle;
  strike(
    battle: BattleState,
    defender: BattleActor,
    invader: BattleActor,
    context: CombatStyleContext,
  ): void;
}

function applyViolation(
  battle: BattleState,
  defender: BattleActor,
  invader: BattleActor,
  amount: number,
  context: CombatStyleContext,
): void {
  const text = context.violationTextOf(defender, invader);
  battle.violation = { actorId: defender.id, style: defender.combatStyle, amount, text };
  context.emit('MONSTER_VIOLATES', {
    actorId: defender.id,
    targetId: invader.id,
    style: defender.combatStyle,
    amount,
    text,
  });
}

function damageStrategy(style: CombatStyle): CombatStyleStrategy {
  return {
    style,
    strike(battle, defender, invader, context) {
      const amount = resistanceAdjusted(defender.attack, invader.resistances.damage);
      invader.hp = Math.max(0, invader.hp - amount);
      context.emit('MONSTER_ATTACKED', {
        actorId: defender.id,
        targetId: invader.id,
        style: defender.combatStyle,
        amount,
      });
    },
  };
}

const lustStrategy: CombatStyleStrategy = {
  style: 'lust',
  strike(battle, defender, invader, context) {
    const amount = lustAdjusted(defender.lustAttack, context.lustContextOf(invader));
    invader.lust = Math.min(invader.maxLust, invader.lust + amount);
    if (
      !invader.statuses.some((status) => status.id === 'horny' && status.endsAt > context.tick)
    ) {
      invader.statuses.push({ id: 'horny', magnitude: 50, endsAt: context.tick + 3 });
    }
    context.emit('MONSTER_ATTACKED', {
      actorId: defender.id,
      targetId: invader.id,
      style: defender.combatStyle,
      amount,
    });
    applyViolation(battle, defender, invader, amount, context);
  },
};

const controlStrategy: CombatStyleStrategy = {
  style: 'control',
  strike(battle, defender, invader, context) {
    lustStrategy.strike(battle, defender, invader, context);
    invader.statuses.push({ id: 'entangled', magnitude: 1, endsAt: context.tick + 2 });
  },
};

export const COMBAT_STYLE_STRATEGIES: Readonly<Record<CombatStyle, CombatStyleStrategy>> =
  Object.freeze({
    physical: damageStrategy('physical'),
    arcane: damageStrategy('arcane'),
    lust: lustStrategy,
    control: controlStrategy,
  });

export class BattleSim {
  constructor(
    private readonly world: World,
    private readonly rng: Rng,
  ) {}

  raider(battle: BattleState): BattleActor | undefined {
    return battle.actors.find((actor) => actor.kind === 'raider');
  }

  livingInvader(battle: BattleState): BattleActor | undefined {
    return battle.actors.find(
      (actor) => actor.side === 'invader' && actor.hp > 0 && actor.lust < actor.maxLust,
    );
  }

  livingDefenders(battle: BattleState): BattleActor[] {
    return battle.actors.filter(
      (actor) => actor.side === 'dungeon' && actor.kind !== 'lord' && actor.hp > 0,
    );
  }

  private hasStatus(actor: BattleActor, statusId: RaidStatus['id']): boolean {
    return actor.statuses.some(
      (status) => status.id === statusId && status.endsAt > this.world.tick,
    );
  }

  private weaknessOf(actor: BattleActor): number {
    const debuff = actor.statuses
      .filter((status) => status.id === 'debuff' && status.endsAt > this.world.tick)
      .reduce((total, status) => total + status.magnitude, 0);
    return Math.min(0.85, debuff + (this.hasStatus(actor, 'entangled') ? 0.4 : 0));
  }

  castSpell(
    battle: BattleState,
    spell: SpellDef,
    options: Readonly<{ magnitudeBonusPercent?: number }> = {},
  ): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    if (battle.playerActionUsed) {
      throw new Error('You have already taken an action this turn.');
    }
    const magnitude = spell.magnitude * (100 + (options.magnitudeBonusPercent ?? 0)) / 100;
    const target = this.raider(battle);
    if (target === undefined) {
      throw new Error('No raider is present in this battle.');
    }
    battle.playerActionUsed = true;
    if (spell.effect === 'heal' || spell.effect === 'buff') {
      const ally = this.livingDefenders(battle).find(
        (actor) => actor.kind === 'monster' || actor.kind === 'ally',
      );
      if (ally === undefined) {
        throw new Error(`${spell.title} requires a living defender in the battle.`);
      }
      if (spell.effect === 'heal') {
        const restored = Math.min(ally.maxHp - ally.hp, magnitude);
        ally.hp += restored;
        this.emit('SPELL_CAST', {
          spellId: spell.id,
          effect: spell.effect,
          target: ally.id,
          restored,
        });
      } else {
        ally.statuses.push({
          id: 'buff',
          magnitude,
          endsAt: this.world.tick + spell.durationTicks,
        });
        this.emit('SPELL_CAST', {
          spellId: spell.id,
          effect: spell.effect,
          target: ally.id,
          magnitude,
          durationTicks: spell.durationTicks,
        });
      }
      return;
    }

    if (spell.effect === 'damage') {
      const damage = resistanceAdjusted(magnitude, target.resistances.damage);
      target.hp = Math.max(0, target.hp - damage);
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: target.id,
        damage,
      });
    } else if (spell.effect === 'lust') {
      const lust = resistanceAdjusted(magnitude, target.resistances.lust);
      target.lust = Math.min(target.maxLust, target.lust + lust);
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: target.id,
        lust,
      });
    } else if (spell.effect === 'control') {
      const control = magnitude * (100 - target.resistances.control) / 100;
      if (control > 0) {
        target.statuses.push({
          id: 'stun',
          magnitude: control,
          endsAt: this.world.tick + spell.durationTicks,
        });
      }
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: target.id,
        status: control > 0 ? 'stun' : 'resisted',
      });
    } else {
      const debuff = magnitude * (100 - target.resistances.control) / 100;
      if (debuff > 0) {
        target.statuses.push({
          id: 'debuff',
          magnitude: debuff,
          endsAt: this.world.tick + spell.durationTicks,
        });
      }
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: target.id,
        status: debuff > 0 ? 'debuff' : 'resisted',
      });
    }
    this.evaluate(battle);
  }

  shadowStrike(battle: BattleState, magnitude: number): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    if (battle.playerActionUsed) {
      throw new Error('You have already taken an action this turn.');
    }
    if (!Number.isFinite(magnitude) || magnitude <= 0) {
      throw new RangeError('Shadow strike damage must be positive.');
    }
    const target = this.raider(battle);
    if (target === undefined) {
      throw new Error('No raider is present in this battle.');
    }
    const damage = resistanceAdjusted(magnitude, target.resistances.damage);
    target.hp = Math.max(0, target.hp - damage);
    battle.playerActionUsed = true;
    this.emit('SHADOW_STRIKE', { targetId: target.id, damage });
    this.evaluate(battle);
  }

  command(battle: BattleState, actorId: string, targetId: string): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    const actor = battle.actors.find((candidate) => candidate.id === actorId);
    if (actor === undefined || actor.side !== 'dungeon' || actor.kind === 'lord') {
      throw new Error('Only your dungeon troops can be commanded.');
    }
    const target = battle.actors.find((candidate) => candidate.id === targetId);
    if (target === undefined || target.side !== 'invader' || target.hp <= 0) {
      throw new Error('Commands must target a living invader.');
    }
    actor.commandedTargetId = targetId;
    this.emit('TROOP_COMMAND', { actorId, targetId });
  }

  endTurn(battle: BattleState): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    for (const actorId of battle.turnOrder) {
      if (battle.outcome !== null) {
        break;
      }
      const actor = battle.actors.find((candidate) => candidate.id === actorId);
      if (actor === undefined || actor.kind === 'lord' || actor.hp <= 0) {
        continue;
      }
      if (actor.side === 'invader') {
        this.resolveInvaderTurn(battle, actor);
      } else {
        this.resolveDefenderTurn(battle, actor);
      }
    }
    if (battle.outcome === null) {
      battle.round += 1;
      battle.playerActionUsed = false;
      for (const actor of battle.actors) {
        actor.commandedTargetId = null;
        actor.statuses = actor.statuses.filter((status) => status.endsAt > this.world.tick);
      }
      if (battle.round > MAX_BATTLE_ROUNDS) {
        battle.outcome = { type: 'stalemate', raiderId: null };
      }
    }
    this.world.dispatch({ type: 'ADVANCE', ticks: 1 });
  }

  evaluate(battle: BattleState): void {
    if (battle.outcome !== null) {
      return;
    }
    const target = this.raider(battle);
    if (target === undefined) {
      return;
    }
    if (target.hp <= 0) {
      battle.outcome = { type: 'raider-down', raiderId: target.id };
      return;
    }
    if (target.lust >= target.maxLust) {
      battle.outcome = { type: 'raider-captured', raiderId: target.id };
      return;
    }
    if (this.livingDefenders(battle).length === 0) {
      battle.outcome = { type: 'room-cleared', raiderId: target.id };
    }
  }

  private resolveInvaderTurn(battle: BattleState, invader: BattleActor): void {
    if (this.hasStatus(invader, 'stun')) {
      this.emit('ACTOR_STUNNED', { actorId: invader.id });
      return;
    }
    const target = this.livingDefenders(battle)[0];
    if (target === undefined) {
      battle.outcome = { type: 'room-cleared', raiderId: invader.id };
      return;
    }
    const damage = Math.max(1, Math.floor(invader.attack * (1 - this.weaknessOf(invader))));
    target.hp = Math.max(0, target.hp - damage);
    this.emit('RAIDER_ATTACKED', {
      actorId: invader.id,
      targetId: target.id,
      damage,
    });
    if (target.hp <= 0) {
      this.emit('DEFENDER_DOWN', { actorId: target.id });
      this.evaluate(battle);
    }
  }

  resolveDefenderTurn(battle: BattleState, defender: BattleActor): void {
    if (battle.outcome !== null) {
      return;
    }
    const target =
      defender.commandedTargetId !== null
        ? battle.actors.find(
            (candidate) =>
              candidate.id === defender.commandedTargetId &&
              candidate.side === 'invader' &&
              candidate.hp > 0,
          )
        : undefined;
    const invader = target ?? this.livingInvader(battle);
    if (invader === undefined) {
      battle.outcome = { type: 'room-cleared', raiderId: null };
      return;
    }
    COMBAT_STYLE_STRATEGIES[defender.combatStyle].strike(
      battle,
      defender,
      invader,
      this.combatStyleContext(),
    );
    this.evaluate(battle);
  }

  private combatStyleContext(): CombatStyleContext {
    return {
      tick: this.world.tick,
      lustContextOf: (invader) => lustContext(invader),
      violationTextOf: (defender, invader) => this.violationText(defender, invader),
      emit: (type, payload) => this.emit(type, payload),
    };
  }

  private violationText(defender: BattleActor, invader: BattleActor): string {
    const lines = defender.violationLines;
    if (lines.length === 0) {
      return '';
    }
    return lines[(this.world.tick + invader.lust) % lines.length]!.replaceAll(
      '{raider}',
      invader.name,
    );
  }

  private emit(
    type: string,
    payload: Readonly<Record<string, string | number | boolean>>,
  ): void {
    this.world.dispatch({ type: 'EMIT_EVENT', eventType: type, payload });
  }
}
