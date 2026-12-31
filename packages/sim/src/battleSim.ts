import { spellExpiry, advanceSoulDurations, applySoulEffect } from './soulCombat.js';
import type { CombatStyle, RaidActor, RaidStatus } from '../../domain/src/models.js';
import { lustAdjusted, resistanceAdjusted, effectiveControlResistance, effectiveResistance, wrathMarkBonus, applyWrathCorrection, applyWrathBreak, type ResistanceAxis } from '../../domain/src/models.js';
import type { Rng } from '../../domain/src/ports.js';
import { scaledSpellMagnitude, type SpellDef } from '../../content/src/spells.js';
import {
  MONSTER_LIMIT_BREAK_ACT_GAINS,
  MONSTER_LIMIT_BREAK_MAX,
  MONSTER_LUST_ACT_MAGNITUDE,
  MONSTER_LUST_ACT_REGEN,
  MONSTER_SPECIAL_LUST_COST,
  type MonsterCommandAct,
} from '../../content/src/monsters.js';
import { LustMachine } from '../../lust/src/machine.js';
import {
  Domination,
  type DominationRecord,
  type DominationTag,
} from '../../lust/src/domination.js';
import type { LustStage, ViolationBeat } from '../../lust/src/stages.js';
import { severityFor } from '../../lust/src/wounds.js';
import type { World } from './world.js';

export const MAX_BATTLE_ROUNDS = 64;
export const LORD_ID = 'lord';
export const MAX_LUST = 100;

export type BattleSide = 'invader' | 'dungeon';
export type BattleActorKind = 'raider' | 'monster' | 'ally';

export interface BattleLord {
  id: string;
  name: string;
}

export interface BattleActor {
  mana?: number;
  maxMana?: number;
  id: string;
  name: string;
  kind: BattleActorKind;
  side: BattleSide;
  image?: string;
  hp: number;
  maxHp: number;
  attack: number;
  attackInterval: number;
  defense: number;
  combatStyle: CombatStyle;
  lustAttack: number;
  lust: number;
  maxLust: number;
  resistances: { damage: number; lust: number; control: number };
  statuses: RaidStatus[];
  tags: readonly string[];
  dominated: boolean;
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
  urbanNpc?: boolean;
  id: string;
  roomId: string;
  round: number;
  actors: BattleActor[];
  lord: BattleLord;
  turnOrder: string[];
  turnIndex: number;
  activeActorId: string | null;
  playerActionUsed: boolean;
  limitBreak: number;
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
  attackInterval?: number;
  defense?: number;
  initiative?: number;
  combatStyle: CombatStyle;
  lustAttack: number;
  lust?: number;
  maxLust?: number;
  tags?: readonly string[];
  resistances?: { damage: number; lust: number; control: number };
  statuses?: RaidStatus[];
  violationLines?: readonly string[];
}

export function createBattle(
  id: string,
  roomId: string,
  seeds: readonly BattleSeedActor[],
  rng: Rng,
  lord: BattleLord = { id: LORD_ID, name: 'Dungeon Lord' },
): BattleState {
  const actors: BattleActor[] = seeds.map((seed) => {
    const rolledInitiative = Math.floor(rng.next() * 12);
    return {
      id: seed.id,
      name: seed.name,
      kind: seed.kind,
      side: seed.side,
      ...(seed.image === undefined ? {} : { image: seed.image }),
      hp: seed.hp,
      maxHp: seed.maxHp,
      attack: seed.attack,
      attackInterval: Math.max(1, Math.floor(seed.attackInterval ?? 1)),
      defense: Math.max(0, Math.floor(seed.defense ?? 0)),
      combatStyle: seed.combatStyle,
      lustAttack: seed.lustAttack,
      lust: seed.lust ?? 0,
      maxLust: seed.maxLust ?? MAX_LUST,
      tags: seed.tags ?? [],
      dominated: false,
      resistances: seed.resistances ?? { damage: 0, lust: 0, control: 0 },
      statuses: [...(seed.statuses ?? [])],
      initiative: seed.initiative ?? rolledInitiative,
      commandedTargetId: null,
      violationLines: seed.violationLines ?? [],
    };
  });
  const lordInitiative = 12 + Math.floor(rng.next() * 4);
  const turnOrder = [
    ...actors.map((actor, index) => ({ actor, index })),
    { actor: { id: lord.id, initiative: lordInitiative }, index: actors.length },
  ]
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
    lord,
    turnOrder,
    turnIndex: 0,
    activeActorId: null,
    playerActionUsed: false,
    limitBreak: 0,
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

export interface LustApplication {
  readonly applied: number;
  readonly value: number;
  readonly stage: LustStage;
  readonly stageChanged: boolean;
  readonly beat: ViolationBeat | null;
}

export interface CombatStyleContext {
  readonly tick: number;
  readonly lustContextOf: (invader: BattleActor) => RaidActor;
  readonly applyLust: (
    battle: BattleState,
    defender: BattleActor | null,
    invader: BattleActor,
    magnitude: number,
  ) => LustApplication;
  readonly damageInvader: (battle: BattleState, invader: BattleActor, amount: number) => void;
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
  text: string,
  context: CombatStyleContext,
): void {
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
      const amount = resistanceAdjusted(defender.attack, effectiveResistance(invader, 'damage', context.tick));
      context.damageInvader(battle, invader, amount);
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
    const magnitude = lustAdjusted(defender.lustAttack, context.lustContextOf(invader), context.tick);
    const application = context.applyLust(battle, defender, invader, magnitude);
    const amount = application.applied;
    if (
      amount > 0 &&
      !invader.statuses.some((status) => status.id === 'horny' && status.endsAt > context.tick)
    ) {
      invader.statuses.push({ id: 'horny', magnitude: 50, endsAt: context.tick + 3 });
    }
    if (defender.kind === 'monster') {
      const healed = Math.min(defender.maxHp - defender.hp, amount);
      if (healed > 0) {
        defender.hp += healed;
        context.emit('MONSTER_HEALED', {
          actorId: defender.id,
          targetId: invader.id,
          amount: healed,
        });
      }
    }
    context.emit('MONSTER_ATTACKED', {
      actorId: defender.id,
      targetId: invader.id,
      style: defender.combatStyle,
      amount,
    });
    const text =
      defender.violationLines.length > 0
        ? context.violationTextOf(defender, invader)
        : application.beat?.text ?? '';
    applyViolation(battle, defender, invader, amount, text, context);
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

/**
 * Modificateurs de dégâts défensifs, injectés par la couche jeu (héritages).
 * - `commandedMonsterDamageMultiplier` : dégâts d'une attaque physique/arcane
 *   d'un monstre du donjon ayant reçu un ordre ce tour-ci.
 * Les invocations spectrales ne passent PAS ici : leur bonus (Nécromancien)
 * est appliqué une seule fois, à la création de l'acteur.
 */
export interface BattleModifiers {
  commandedMonsterDamageMultiplier?: number;
}

export class BattleSim {
  readonly #lustMachines = new WeakMap<BattleState, Map<string, LustMachine>>();
  readonly #dominations = new WeakMap<BattleState, Domination>();
  readonly #lastLustStriker = new WeakMap<BattleState, Map<string, string>>();
  readonly #pendingDomination = new WeakMap<BattleState, string[]>();

  constructor(
    private readonly world: World,
    private readonly rng: Rng,
    private readonly modifiers: BattleModifiers = {},
  ) {}

  raider(battle: BattleState): BattleActor | undefined {
    return (
      battle.actors.find(
        (actor) => actor.kind === 'raider' && actor.hp > 0 && actor.lust < actor.maxLust,
      ) ?? battle.actors.find((actor) => actor.kind === 'raider')
    );
  }

  livingInvader(battle: BattleState): BattleActor | undefined {
    return battle.actors.find(
      (actor) => actor.side === 'invader' && actor.hp > 0 && actor.lust < actor.maxLust,
    );
  }

  livingDefenders(battle: BattleState): BattleActor[] {
    return battle.actors.filter((actor) => actor.side === 'dungeon' && actor.hp > 0);
  }

  begin(battle: BattleState, pauseForInvader = false): void {
    if (battle.outcome !== null) {
      return;
    }
    if (battle.activeActorId === null) {
      battle.activeActorId = battle.turnOrder[battle.turnIndex] ?? battle.lord.id;
    }
    this.runUntilPlayerActivation(battle, pauseForInvader);
  }

  private lustMachineOf(battle: BattleState, invader: BattleActor): LustMachine {
    let machines = this.#lustMachines.get(battle);
    if (machines === undefined) {
      machines = new Map();
      this.#lustMachines.set(battle, machines);
    }
    let machine = machines.get(invader.id);
    if (machine === undefined) {
      machine = new LustMachine(invader.name, invader.maxLust);
      machines.set(invader.id, machine);
    }
    if (machine.value !== invader.lust) {
      machine.resync(invader.lust);
    }
    return machine;
  }

  private applyLust(
    battle: BattleState,
    defender: BattleActor | null,
    invader: BattleActor,
    magnitude: number,
  ): LustApplication {
    const machine = this.lustMachineOf(battle, invader);
    const change = machine.add(Math.max(0, magnitude), this.rng.next());
    invader.lust = machine.value;
    if (defender !== null && change.applied > 0) {
      const strikers = this.#lastLustStriker.get(battle) ?? new Map<string, string>();
      strikers.set(invader.id, defender.id);
      this.#lastLustStriker.set(battle, strikers);
    }
    const stageChanged = change.from.stage !== change.to.stage;
    if (stageChanged) {
      this.emit('LUST_STAGE_CHANGED', {
        actorId: invader.id,
        stage: change.to.stage,
        intensity: change.to.intensity,
        value: machine.value,
      });
    }
    return {
      applied: change.applied,
      value: machine.value,
      stage: change.to.stage,
      stageChanged,
      beat: change.beat,
    };
  }

  private damageInvader(battle: BattleState, invader: BattleActor, amount: number): void {
    const previousHp = invader.hp;
    const mark = invader.statuses.find(s => s.id === 'marked' && s.endsAt > this.world.tick);
    invader.hp = Math.max(0, previousHp - Math.floor(amount * (1 + (mark?.magnitude ?? 0) + wrathMarkBonus(invader, this.world.tick))));
    this.woundInvaderFromHit(battle, invader, amount, previousHp);
  }

  private woundInvaderFromHit(
    battle: BattleState,
    invader: BattleActor,
    amount: number,
    previousHp: number,
  ): void {
    if (amount <= 0) {
      return;
    }
    const killed = invader.hp === 0 && amount > previousHp;
    const trauma = killed ? amount - previousHp : amount;
    if (!killed && severityFor(trauma, invader.maxHp) === 'graze') {
      return;
    }
    const machine = this.lustMachineOf(battle, invader);
    const wound = machine.inflict(trauma, invader.maxHp, this.rng.next());
    if (wound === null) {
      return;
    }
    this.emit('RAIDER_WOUNDED', {
      actorId: invader.id,
      zone: wound.zone,
      severity: wound.severity,
      bleedPerTick: wound.bleedPerTick,
      gore: machine.goreLine(wound, this.rng.next()),
    });
  }

  private applyBleeding(battle: BattleState): void {
    for (const actor of battle.actors) {
      if (actor.side !== 'invader' || actor.hp <= 0) {
        continue;
      }
      const bleed = this.lustMachineOf(battle, actor).bleedTick();
      if (bleed <= 0) {
        continue;
      }
      actor.hp = Math.max(0, actor.hp - bleed);
      this.emit('RAIDER_BLEEDING', { actorId: actor.id, damage: bleed });
      if (actor.hp <= 0) {
        this.evaluate(battle);
      }
    }
  }

  private dominationOf(battle: BattleState): Domination {
    let domination = this.#dominations.get(battle);
    if (domination === undefined) {
      domination = new Domination();
      this.#dominations.set(battle, domination);
    }
    return domination;
  }

  dominationRecordOf(battle: BattleState, raiderId: string): DominationRecord | undefined {
    return this.dominationOf(battle).records.find((record) => record.raiderId === raiderId);
  }

  private dominatorFor(battle: BattleState, raider: BattleActor): BattleActor | undefined {
    const lastId = this.#lastLustStriker.get(battle)?.get(raider.id);
    const last =
      lastId === undefined
        ? undefined
        : battle.actors.find(
            (candidate) =>
              candidate.id === lastId && candidate.side === 'dungeon' && candidate.hp > 0,
          );
    return (
      last ??
      battle.actors.find(
        (candidate) =>
          candidate.side === 'dungeon' && candidate.kind === 'monster' && candidate.hp > 0,
      ) ??
      battle.actors.find((candidate) => candidate.side === 'dungeon' && candidate.hp > 0)
    );
  }

  private performDomination(
    battle: BattleState,
    raider: BattleActor,
    dominator: Pick<BattleActor, 'id' | 'name' | 'tags'>,
  ): void {
    if (battle.urbanNpc || raider.dominated || raider.lust < raider.maxLust) {
      return;
    }
    raider.dominated = true;
    // La variante de portrait pilote la convention d'assets
    // /images/classes/{classe}/{variante}/acts/{tag}/scene_00001_.webp.
    const portrait = /^\/images\/classes\/([^/]+)\/([^/]+)\//.exec(raider.image ?? '');
    const record = this.dominationOf(battle).dominate({
      dominator: {
        id: dominator.id,
        name: dominator.name,
        kind: 'monster',
        tags: dominator.tags as readonly DominationTag[],
      },
      raider: {
        id: raider.id,
        name: raider.name,
        ...(portrait === null ? {} : { classId: portrait[1], variantId: portrait[2] }),
        lust: raider.lust,
        maxLust: raider.maxLust,
        tags: raider.tags,
      },
      outcome: 'raider-captured',
      roll: this.rng.next(),
    });
    if (record === null) {
      return;
    }
    this.emit('MONSTER_DOMINATES', {
      monsterId: dominator.id,
      raiderId: raider.id,
      tags: record.acts.map((act) => act.tag).join(','),
      stage: record.stage,
    });
    for (const act of record.acts) {
      this.emit('DOMINATION_ACT', {
        monsterId: dominator.id,
        raiderId: raider.id,
        tag: act.tag,
        text: act.text,
      });
    }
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
    options: Readonly<{ magnitudeBonusPercent?: number; summonAttackBonusPercent?: number }> = {},
  ): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    if (battle.activeActorId !== battle.lord.id) {
      throw new Error('Wait for the Dungeon Lord activation to act.');
    }
    if (battle.playerActionUsed) {
      throw new Error('You have already taken an action this turn.');
    }
    const magnitude = scaledSpellMagnitude(spell, options.magnitudeBonusPercent);
    const target = this.raider(battle);
    if (target === undefined) {
      throw new Error('No raider is present in this battle.');
    }
    if (applySoulEffect(battle, target, { ...spell, magnitude }, this.world.tick, {
      summonAttackBonusPercent: options.summonAttackBonusPercent,
    })) {
      battle.playerActionUsed = true;
      this.emit('SPELL_CAST', {spellId: spell.id, effect: spell.soulEffect!, target: target.id});
      return;
    }
    if (spell.effect === 'heal' || spell.effect === 'buff') {
      const ally = this.livingDefenders(battle).find(
        (actor) => actor.kind === 'monster' || actor.kind === 'ally',
      );
      if (ally === undefined) {
        throw new Error(`${spell.title} requires a living defender in the battle.`);
      }
      if (spell.effect === 'heal' && ally.hp >= ally.maxHp) throw new Error('The defender is already at full health.');
      battle.playerActionUsed = true;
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
          ...spellExpiry(spell,this.world.tick),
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

    battle.playerActionUsed = true;
    if (spell.effect === 'damage') {
      const damage = spell.id==='void.conceptual-rupture' ? Math.floor(magnitude) : resistanceAdjusted(magnitude, effectiveResistance(target, 'damage', this.world.tick));
      const previousHp = target.hp;
      this.damageInvader(battle, target, damage);
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: target.id,
        damage: previousHp - target.hp,
      });
    } else if (spell.effect === 'lust') {
      const lust = resistanceAdjusted(magnitude, effectiveResistance(target, 'lust', this.world.tick));
      const application = this.applyLust(battle, null, target, lust);
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: target.id,
        lust: application.applied,
      });
    } else if (spell.effect === 'control') {
      const control = magnitude * (100 - effectiveControlResistance(target, this.world.tick)) / 100;
      if (control > 0) {
        target.statuses.push({
          id: 'stun',
          magnitude: control,
          ...spellExpiry(spell,this.world.tick),
        });
      }
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: target.id,
        status: control > 0 ? 'stun' : 'resisted',
      });
    } else {
      const debuff = magnitude * (100 - effectiveControlResistance(target, this.world.tick)) / 100;
      if (debuff > 0) {
        target.statuses.push({
          id: 'debuff',
          magnitude: debuff,
          ...spellExpiry(spell,this.world.tick),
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

  shadowStrike(battle: BattleState, magnitude: number, correction?: { marked: boolean }): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    if (battle.activeActorId !== battle.lord.id) {
      throw new Error('Wait for the Dungeon Lord activation to act.');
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
    const damage = resistanceAdjusted(magnitude, effectiveResistance(target, 'damage', this.world.tick));
    const previousHp = target.hp;
    this.damageInvader(battle, target, damage);
    battle.playerActionUsed = true;
    if (correction) applyWrathCorrection(target, correction.marked);
    this.emit(correction ? 'SIN_CORRECTION' : 'SHADOW_STRIKE', { targetId: target.id, damage: previousHp - target.hp });
    this.evaluate(battle);
  }

  /**
   * Attaque simple universelle de You : gratuite (0 mana, 0 énergie, 0 cohérence),
   * consomme exactement l'action de You et applique la résistance de dégâts de la cible.
   * La puissance est calculée côté serveur (max(Force, Magie) et héritage applicables)
   * avant l'appel : le moteur n'applique aucun multiplicateur supplémentaire.
   */
  simpleStrike(battle: BattleState, magnitude: number, style: 'physical' | 'arcane' = 'physical'): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    if (battle.activeActorId !== battle.lord.id) {
      throw new Error('Wait for the Dungeon Lord activation to act.');
    }
    if (battle.playerActionUsed) {
      throw new Error('You have already taken an action this turn.');
    }
    if (!Number.isFinite(magnitude) || magnitude <= 0) {
      throw new RangeError('Simple strike power must be positive.');
    }
    const target = this.raider(battle);
    if (target === undefined) {
      throw new Error('No raider is present in this battle.');
    }
    const damage = resistanceAdjusted(magnitude, effectiveResistance(target, 'damage', this.world.tick));
    const previousHp = target.hp;
    this.damageInvader(battle, target, damage);
    battle.playerActionUsed = true;
    this.emit('SIMPLE_STRIKE', { style, targetId: target.id, damage: previousHp - target.hp });
    this.evaluate(battle);
  }

  /**
   * Impulsion LUST universelle de You : gratuite (0 mana, 0 énergie, 0 cohérence),
   * consomme exactement l'action de You et suit la résolution canonique du moteur
   * LUST (lustAdjusted : résistance à la Luxure, modificateur horny ×1,5).
   * Aucune hypnose, capture ou contrôle natif : seuls les effets normaux du moteur
   * LUST (jauge de luxure de la cible) s'appliquent.
   */
  lustImpulse(battle: BattleState, magnitude: number): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    if (battle.activeActorId !== battle.lord.id) {
      throw new Error('Wait for the Dungeon Lord activation to act.');
    }
    if (battle.playerActionUsed) {
      throw new Error('You have already taken an action this turn.');
    }
    if (!Number.isFinite(magnitude) || magnitude <= 0) {
      throw new RangeError('LUST impulse power must be positive.');
    }
    const target = this.raider(battle);
    if (target === undefined) {
      throw new Error('No raider is present in this battle.');
    }
    const lust = lustAdjusted(magnitude, target, this.world.tick);
    const application = this.applyLust(battle, null, target, lust);
    battle.playerActionUsed = true;
    this.emit('LUST_IMPULSE', { targetId: target.id, lust: application.applied });
    this.evaluate(battle);
  }

  breakResistance(battle: BattleState, axis: ResistanceAxis, magnitude: number): void {
    if (battle.outcome !== null || battle.activeActorId !== battle.lord.id || battle.playerActionUsed) {
      throw new Error('Action de combat indisponible.');
    }
    const target = this.raider(battle);
    if (!target || target.hp <= 0 || target.resistances[axis] <= 0) throw new Error('La cible ne possède pas cette résistance.');
    if (!Number.isFinite(magnitude) || magnitude <= 0) throw new RangeError('Magnitude de Bris invalide.');
    applyWrathBreak(target, axis, magnitude);
    battle.playerActionUsed = true;
    this.emit('SIN_BREAK', { targetId: target.id, resistance: axis, magnitude });
  }

  command(battle: BattleState, actorId: string, targetId: string): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    if (actorId === battle.lord.id) {
      throw new Error('The Dungeon Lord cannot be commanded.');
    }
    const actor = battle.actors.find(
      (candidate) => candidate.id === actorId && candidate.side === 'dungeon',
    );
    if (actor === undefined) {
      throw new Error('Only your dungeon troops can be commanded.');
    }
    if (actor.hp <= 0) {
      throw new Error('A defeated defender cannot be commanded.');
    }
    if (targetId === battle.lord.id) {
      throw new Error('The Dungeon Lord can never be a target.');
    }
    const target = this.commandTarget(battle, targetId, true);
    if (target === undefined) {
      throw new Error('Commands must target a living invader.');
    }
    actor.commandedTargetId = targetId;
    this.emit('TROOP_COMMAND', { actorId, targetId });
  }

  commandAct(
    battle: BattleState,
    actorId: string,
    targetId: string,
    act: MonsterCommandAct,
    options: Readonly<{
      specialEffect?: 'drain' | 'debuff' | 'stun';
      specialLustCost?: number;
      lustRegen?: number;
      lustMagnitude?: number;
      magicMagnitude?: number;
      durationTicks?: number;
      limitDamage?: number;
    }> = {},
  ): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    if (battle.activeActorId !== battle.lord.id) {
      throw new Error('Wait for the Dungeon Lord activation to command.');
    }
    if (battle.playerActionUsed) {
      throw new Error('You have already taken an action this turn.');
    }
    const actor = battle.actors.find(
      (candidate) => candidate.id === actorId && candidate.side === 'dungeon' && candidate.kind === 'monster',
    );
    if (actor === undefined) {
      throw new Error('Only your monsters can perform commanded acts.');
    }
    if (actor.hp <= 0) {
      throw new Error('A defeated monster cannot act.');
    }
    const target = this.commandTarget(battle, targetId);
    if (target === undefined) {
      throw new Error('Commanded acts must target a living invader.');
    }    if (act !== 'attack' && act !== 'magic' && act !== 'special' && act !== 'lust' && act !== 'limit') {
      throw new TypeError('Unknown commanded act.');
    }
    if (act === 'limit' && battle.limitBreak < MONSTER_LIMIT_BREAK_MAX) {
      throw new Error('The Limit Break is not ready.');
    }
    if (act === 'special') {
      const cost = options.specialLustCost ?? MONSTER_SPECIAL_LUST_COST;
      if (actor.lust < cost) {
        throw new Error('Not enough Lust for the special ability.');
      }
    }
    if (act === 'lust' && target.lust >= target.maxLust) {
      throw new Error('The target can no longer receive Lust.');
    }
    battle.playerActionUsed = true;
    actor.commandedTargetId = targetId;
    if (act === 'attack') {
      const damage = resistanceAdjusted(actor.attack, effectiveResistance(target, 'damage', this.world.tick));
      this.damageInvader(battle, target, damage);
      this.emit('MONSTER_COMMAND', {
        actorId,
        targetId,
        act,
        damage,
      });
    } else if (act === 'magic') {
      const damage = resistanceAdjusted(
        Math.max(actor.attack, options.magicMagnitude ?? 0),
        effectiveResistance(target, 'damage', this.world.tick),
      );
      const previousHp = target.hp;
      this.damageInvader(battle, target, damage);
      const manaDrained = Math.min(target.mana ?? 0, damage);
      if (manaDrained > 0) {
        target.mana = (target.mana ?? 0) - manaDrained;
      }
      this.emit('MONSTER_COMMAND', {
        actorId,
        targetId,
        act,
        damage: previousHp - target.hp,
        manaDrained,
      });
    } else if (act === 'special') {
      const cost = options.specialLustCost ?? MONSTER_SPECIAL_LUST_COST;
      actor.lust = Math.max(0, actor.lust - cost);
      const effect = options.specialEffect ?? 'debuff';
      if (effect === 'stun') {
        const control = Math.max(0, 100 - effectiveControlResistance(target, this.world.tick));
        if (control > 0) {
          target.statuses.push({
            id: 'stun',
            magnitude: control,
            endsAt: this.world.tick + (options.durationTicks ?? 2),
          });
        }
        this.emit('MONSTER_COMMAND', {
          actorId,
          targetId,
          act,
          status: control > 0 ? 'stun' : 'resisted',
          lustSpent: cost,
        });
      } else {
        const damage = resistanceAdjusted(actor.attack, effectiveResistance(target, 'damage', this.world.tick));
        const previousHp = target.hp;
        this.damageInvader(battle, target, damage);
        if (effect === 'debuff') {
          target.statuses.push({
            id: 'debuff',
            magnitude: damage,
            endsAt: this.world.tick + (options.durationTicks ?? 3),
          });
        }
        const manaDrained = effect === 'drain' ? Math.min(target.mana ?? 0, damage) : 0;
        if (manaDrained > 0) {
          target.mana = (target.mana ?? 0) - manaDrained;
        }
        this.emit('MONSTER_COMMAND', {
          actorId,
          targetId,
          act,
          effect,
          damage: previousHp - target.hp,
          manaDrained,
          lustSpent: cost,
        });
      }
    } else if (act === 'limit') {
      const lordDamage = Math.max(0, options.limitDamage ?? 0);
      const magnitude = resistanceAdjusted(actor.attack + lordDamage, effectiveResistance(target, 'damage', this.world.tick));
      const previousHp = target.hp;
      this.damageInvader(battle, target, magnitude);
      this.emit('MONSTER_COMMAND', {
        actorId,
        targetId,
        act,
        damage: previousHp - target.hp,
        lordDamage,
      });
    } else {
      const magnitude = options.lustMagnitude ?? MONSTER_LUST_ACT_MAGNITUDE;
      const application = this.applyLust(battle, actor, target, magnitude);
      const regen = options.lustRegen ?? MONSTER_LUST_ACT_REGEN;
      actor.lust = Math.min(actor.maxLust, actor.lust + regen);
      this.emit('MONSTER_COMMAND', {
        actorId,
        targetId,
        act,
        lust: application.applied,
        lustRegained: regen,
      });
    }
    if (act === 'limit') {
      battle.limitBreak = 0;
    } else {
      battle.limitBreak = Math.min(
        MONSTER_LIMIT_BREAK_MAX,
        battle.limitBreak + MONSTER_LIMIT_BREAK_ACT_GAINS[act],
      );
    }
    this.evaluate(battle);
  }

  endTurn(battle: BattleState): void {
    if (battle.outcome !== null) {
      throw new Error('The battle is already over.');
    }
    if (battle.activeActorId !== battle.lord.id) {
      throw new Error('Wait for the Dungeon Lord activation to end the turn.');
    }
    battle.activeActorId = null;
    this.nextActivation(battle);
    this.runUntilPlayerActivation(battle);
  }

  advanceInvader(battle: BattleState, targetId?: string): void {
    const invader = battle.actors.find(actor => actor.id === battle.activeActorId);
    if (battle.outcome || !invader || invader.side !== 'invader' || invader.hp <= 0 ||
        battle.turnOrder[battle.turnIndex] !== invader.id) {
      throw new Error('Tour de l’attaquant indisponible.');
    }
    const defenders = this.livingDefenders(battle);
    const target = targetId === undefined ? defenders[0] : defenders.find(actor => actor.id === targetId);
    if (!target) throw new Error('Cible indisponible.');
    this.resolveInvaderTurn(battle, invader, target);
    if (battle.outcome) return;
    this.nextActivation(battle);
    this.runUntilPlayerActivation(battle, true);
  }

  private runUntilPlayerActivation(battle: BattleState, pauseForInvader = false): void {
    const guard = (MAX_BATTLE_ROUNDS + 2) * (battle.turnOrder.length + 1);
    for (let step = 0; step < guard && battle.outcome === null; step += 1) {
      const actorId = battle.turnOrder[battle.turnIndex] ?? battle.lord.id;
      if (actorId === battle.lord.id) {
        advanceSoulDurations(battle);
        battle.activeActorId = battle.lord.id;
        battle.playerActionUsed = false;
        return;
      }
      battle.activeActorId = actorId;
      const actor = battle.actors.find((candidate) => candidate.id === actorId);
      if (actor !== undefined && actor.hp > 0) {
        if (actor.side === 'invader') {
          if (pauseForInvader) return;
          this.resolveInvaderTurn(battle, actor);
        } else {
          this.resolveDefenderTurn(battle, actor);
        }
      }
      if (battle.outcome !== null) {
        return;
      }
      this.nextActivation(battle);
    }
  }

  private nextActivation(battle: BattleState): void {
    battle.turnIndex += 1;
    if (battle.turnIndex < battle.turnOrder.length) {
      this.world.dispatch({ type: 'ADVANCE', ticks: 1 });
      return;
    }
    battle.turnIndex = 0;
    battle.round += 1;
    for (const actor of battle.actors) {
      if (actor.statuses.some(s=>s.id === 'summoned' && s.endsAt<=this.world.tick)) actor.hp=0;
      const deferred = actor.statuses.find((status) => status.id === 'edge-deferred');
      if (deferred !== undefined && actor.hp > 0) {
        // Bord : le lust reporté revient au tour suivant.
        actor.lust = Math.min(actor.maxLust, actor.lust + deferred.magnitude);
      }
      actor.commandedTargetId = null;
      actor.statuses = actor.statuses.filter((status) => status.endsAt > this.world.tick && status.id !== 'edge-deferred');
    }
    this.applyBleeding(battle);
    if (battle.round > MAX_BATTLE_ROUNDS && battle.outcome === null) {
      battle.outcome = { type: 'stalemate', raiderId: null };
    }
    this.world.dispatch({ type: 'ADVANCE', ticks: 1 });
  }

  evaluate(battle: BattleState): void {
    if (battle.outcome !== null) {
      return;
    }
    const raiders = battle.actors.filter((actor) => actor.kind === 'raider');
    if (raiders.length === 0) {
      return;
    }
    const captured = raiders.filter((raider) => raider.lust >= raider.maxLust);
    const active = raiders.filter((raider) => raider.hp > 0 && raider.lust < raider.maxLust);
    if (active.length === 0) {
      const newlyCaptured = captured.find((raider) => !raider.dominated);
      for (const raider of captured) {
        if (raider.dominated) {
          continue;
        }
        // Fallback explicite vers le Lord : une capture sans DominationRecord
        // n'existe pas, même quand tous les défenseurs sont à terre.
        const dominator = this.dominatorFor(battle, raider) ?? {
          id: battle.lord.id,
          name: battle.lord.name,
          kind: 'monster' as const,
          tags: [] as readonly string[],
        };
        this.performDomination(battle, raider, dominator);
      }
      this.#pendingDomination.set(battle, []);
      const defeated =
        newlyCaptured ?? captured[0] ?? raiders.find((raider) => raider.hp <= 0) ?? raiders[0]!;
      battle.outcome = {
        type: captured.length > 0 ? 'raider-captured' : 'raider-down',
        raiderId: defeated.id,
      };
      return;
    }
    for (const raider of captured) {
      if (raider.dominated || raider.hp <= 0) {
        continue;
      }
      const pending = this.#pendingDomination.get(battle) ?? [];
      pending.push(raider.id);
      this.#pendingDomination.set(battle, pending);
    }
    if (this.livingDefenders(battle).length === 0) {
      battle.outcome = { type: 'room-cleared', raiderId: active[0]!.id };
    }
  }

  private resolveInvaderTurn(battle: BattleState, invader: BattleActor, target = this.livingDefenders(battle)[0]): void {
    if (this.hasStatus(invader, 'stun')) {
      this.emit('ACTOR_STUNNED', { actorId: invader.id });
      return;
    }
    if (invader.lust >= invader.maxLust || invader.dominated) {
      this.emit('ACTOR_DOMINATED', { actorId: invader.id });
      return;
    }
    if (target === undefined) {
      battle.outcome = { type: 'room-cleared', raiderId: invader.id };
      return;
    }
    const mirage = invader.statuses.find(s => s.id === 'mirage' && s.endsAt > this.world.tick);
    if (mirage && this.rng.next() < mirage.magnitude) { this.emit('RAIDER_MISSED',{actorId:invader.id}); return; }
    if (this.hasStatus(invader, 'slow') && battle.round % 2 === 0) return;
    const shell = target.statuses.find(s => s.id === 'shell' && s.endsAt > this.world.tick);
    const weakenedDamage = Math.floor(invader.attack * (1 - this.weaknessOf(invader)));
    const damageAfterResistance = resistanceAdjusted(
      weakenedDamage,
      effectiveResistance(target, 'damage', this.world.tick),
    );
    const damage = Math.max(1, damageAfterResistance - target.defense - (shell?.magnitude ?? 0));
    const bond = target.statuses.find(s=>s.id==='linked');
    const partner = bond && this.livingDefenders(battle).find(actor=>actor!==target && actor.statuses.some(s=>s.id==='linked'));
    const shared = partner && bond ? Math.min(partner.hp-1,Math.floor(damage*bond.magnitude)) : 0;
    if (partner) partner.hp -= shared;
    target.hp = Math.max(0, target.hp - (damage-shared));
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
    if (defender.statuses.some(s => s.id === 'summoned' && s.endsAt <= this.world.tick)) { defender.hp = 0; this.evaluate(battle); return; }
    const roar = defender.statuses.find(s => s.id === 'roar' && s.endsAt > this.world.tick);
    if (roar) defender = {...defender, attack: Math.floor(defender.attack * (1 + roar.magnitude))};
    if (battle.outcome !== null) {
      return;
    }
    if (
      defender.kind === 'monster' &&
      (battle.round - 1) % defender.attackInterval !== 0
    ) {
      return;
    }
    const pending = this.#pendingDomination.get(battle);
    if (pending !== undefined) {
      // Purge des orphelins : une raider morte ou déjà dominée ne consomme pas
      // le tour du monstre.
      for (let index = pending.length - 1; index >= 0; index -= 1) {
        const waiting = battle.actors.find(
          (candidate) => candidate.id === pending[index] && candidate.kind === 'raider',
        );
        if (waiting === undefined || waiting.hp <= 0 || waiting.dominated) {
          pending.splice(index, 1);
        }
      }
    }
    if (
      pending !== undefined &&
      pending.length > 0 &&
      defender.kind === 'monster' &&
      defender.hp > 0
    ) {
      const raiderId = pending.shift()!;
      const raider = battle.actors.find(
        (candidate) => candidate.id === raiderId && candidate.kind === 'raider',
      );
      if (raider !== undefined) {
        this.performDomination(battle, raider, defender);
      }
      this.evaluate(battle);
      return;
    }
    const target = defender.commandedTargetId !== null
      ? this.commandTarget(battle, defender.commandedTargetId, true)
      : undefined;
    const invader = target ?? this.livingInvader(battle);
    if (invader === undefined) {
      battle.outcome = { type: 'room-cleared', raiderId: null };
      return;
    }
    // Héritages : dégâts des attaques ordonnées aux monstres (Dominateur
    // draconique +10 %, Tisseur du Voile −10 %). Le bonus des invocations
    // spectrales (Nécromancien +15 %) est appliqué à leur création.
    const damageMultiplier =
      defender.commandedTargetId !== null && defender.kind === 'monster'
        ? (this.modifiers.commandedMonsterDamageMultiplier ?? 1)
        : 1;
    COMBAT_STYLE_STRATEGIES[defender.combatStyle].strike(
      battle,
      defender,
      invader,
      this.combatStyleContext(damageMultiplier),
    );
    this.evaluate(battle);
  }

  private commandTarget(
    battle: BattleState,
    targetId: string,
    requireAvailableForLust = false,
  ): BattleActor | undefined {
    const target = battle.actors.find((candidate) => candidate.id === targetId);
    if (
      target === undefined ||
      target.side !== 'invader' ||
      target.hp <= 0 ||
      target.dominated ||
      (requireAvailableForLust && target.lust >= target.maxLust)
    ) {
      return undefined;
    }
    return target;
  }

  private combatStyleContext(damageMultiplier = 1): CombatStyleContext {
    return {
      tick: this.world.tick,
      lustContextOf: (invader) => lustContext(invader),
      applyLust: (battle, defender, invader, magnitude) =>
        this.applyLust(battle, defender, invader, magnitude),
      damageInvader: (battle, invader, amount) =>
        this.damageInvader(
          battle,
          invader,
          damageMultiplier === 1 ? amount : Math.max(1, Math.round(amount * damageMultiplier)),
        ),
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
