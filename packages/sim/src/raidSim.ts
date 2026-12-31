import { spellClock } from '../../content/src/spells.js';
import { scaledSpellMagnitude, type SpellDef } from '../../content/src/spells.js';
import { monsters, type MonsterCommandAct } from '../../content/src/monsters.js';
import type { DomainEvent } from './world.js';
import {
  lustAdjusted,
  resistanceAdjusted,
  effectiveControlResistance,
  effectiveResistance,
  type ResistanceAxis,
  wrathMarkBonus,
  applyWrathCorrection,
  isWrathStatus,
  type Dungeon,
  type Occupant,
  type RaidActor,
  type Room,
} from '../../domain/src/models.js';
import type { Rng } from '../../domain/src/ports.js';
import { OccupantPolicyRegistry } from '../../domain/src/occupants.js';
import type { SceneRule } from '../../content/src/scenes.js';
import { tryTrigger, type TriggerState } from './sceneTrigger.js';
import type { World } from './world.js';
import {
  BattleSim,
  LORD_ID,
  createBattle,
  type BattleModifiers,
  type BattleSeedActor,
  type BattleState,
} from './battleSim.js';
import { EncounterController } from './encounterState.js';

export const MAX_RAID_STEPS = 256;

export interface DemonAlly {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  attack: number;
  lustAttack: number;
  roomIndex: number;
}

const ROOM_TAGS: Record<Room['kind'], readonly string[]> = {
  standard: ['interior'],
  trap_room: ['guarded'],
  monster_den: ['guarded'],
  slave_room: ['service'],
};

export interface RaidState {
  roomIds: string[];
  roomIndex: number;
  steps: number;
  round: number;
  roundWinner: 'monster' | 'raider' | null;
  violation: { monsterId: string; style: string; amount: number; text: string } | null;
  captureCause: 'lust' | 'health' | null;
  lordAway?: boolean;
  military?: boolean;
  reinforcements?: RaidActor[];
  trapMultiplier?: number;
  incubation?: boolean;
  playerActionUsed: boolean;
  raider: RaidActor;
  maxRaiderHp: number;
  spells: readonly SpellDef[];
  lordTurn: number;
  lastSpellAt: Map<string, number>;
  captured: boolean;
  reachedVault: boolean;
  complete: boolean;
  enteredRoomId: string | null;
  roomEnteredAtTick: number;
  evaluatedEntry: boolean;
  triggerState: TriggerState;
  demonAlly: DemonAlly | null;
  battle: BattleState | null;
  trapEncounter: string | null;
  trapPhase?: 'selection' | 'trap' | 'hero' | 'result';
  selectedTrapId?: string | null;
  inCorridor: boolean;
  allies: RaidActor[];
  lordName: string;
}

export function createRaidState(
  roomIds: readonly string[],
  hp = 100,
  lordName = 'Dungeon Lord',
): RaidState {
  if (roomIds.length > MAX_RAID_STEPS) {
    throw new RangeError(`A raid cannot exceed ${MAX_RAID_STEPS} rooms`);
  }
  return {
    roomIds: [...roomIds],
    roomIndex: 0,
    steps: 0,
    round: 0,
    roundWinner: null,
    violation: null,
    captureCause: null,
    playerActionUsed: false,
    raider: {
      id: 'raider-1',
      name: 'Raider 1',
      hp,
      maxHp: hp,
      damage: 8,
      mana: 3,
      maxMana: 3,
      lust: 0,
      maxLust: 100,
      traits: [],
      resistances: { damage: 0, lust: 0, control: 0 },
      statuses: [],
      exp: 0,
      gold: 0n,
    },
    maxRaiderHp: hp,
    spells: [],
    lordTurn: 0,
    lastSpellAt: new Map(),
    captured: false,
    reachedVault: false,
    complete: false,
    enteredRoomId: null,
    roomEnteredAtTick: 0,
    evaluatedEntry: false,
    triggerState: { once: new Set(), cooldownUntil: new Map() },
    demonAlly: null,
    battle: null,
    trapEncounter: null,
    trapPhase: undefined,
    selectedTrapId: null,
    inCorridor: false,
    allies: [],
    lordName,
  };
}

export class RaidSim {
  private readonly battles: BattleSim;

  constructor(
    private readonly world: World,
    private readonly policies: OccupantPolicyRegistry,
    private readonly rng: Rng,
    private readonly sceneRules: readonly SceneRule[],
    modifiers: BattleModifiers = {},
  ) {
    this.battles = new BattleSim(world, rng, modifiers);
  }

  step(dungeon: Dungeon, raid: RaidState): void {
    if (raid.complete || this.world.blocked !== null) {
      return;
    }
    if (this.encounter(raid).isActive()) {
      return;
    }
    if (raid.steps >= MAX_RAID_STEPS) {
      this.encounter(raid).completeInvasion();
      this.emit('RAID_ABORTED', { reason: 'step-limit' }, raid.raider);
      return;
    }

    if (this.encounter(raid).state === 'corridor') {
      this.advanceRoom(raid);
      if (raid.complete) {
        return;
      }
    }

    const roomId = raid.roomIds[raid.roomIndex];
    if (roomId === undefined) {
      raid.reachedVault = true;
      raid.complete = true;
      this.emit(raid.captured ? 'RAID_CAPTURED' : 'RAID_COMPLETE', {
        roomCount: raid.roomIndex,
      }, raid.raider);
      return;
    }
    const room = dungeon.rooms.get(roomId);
    if (room === undefined) {
      throw new Error(`Raid references unknown room ${roomId}`);
    }

    const enteringRoom = raid.enteredRoomId !== room.id;
    this.world.dispatch({ type: 'ADVANCE', ticks: 1 });
    raid.steps += 1;
    raid.round = enteringRoom ? 1 : raid.round + 1;
    raid.playerActionUsed = false;
    if (enteringRoom) {
      raid.enteredRoomId = room.id;
      raid.roomEnteredAtTick = this.world.tick;
      raid.evaluatedEntry = false;
      this.emit('ROOM_ENTERED', { roomId: room.id, title: room.title }, raid.raider);
    }

    if (!raid.evaluatedEntry) {
      raid.evaluatedEntry = true;
      tryTrigger(
        this.world,
        this.triggerContext(raid, room, 'room_enter'),
        this.rng,
        this.sceneRules,
      );
      if (this.world.blocked !== null) {
        return;
      }
    }

    raid.raider.statuses = raid.raider.statuses.filter((status) => status.endsAt > this.world.tick);

    const demon = raid.demonAlly;
    if (
      demon !== null &&
      demon.roomIndex === raid.roomIndex &&
      raid.raider.hp > 0 &&
      raid.raider.lust < raid.raider.maxLust
    ) {
      for (let exchange = 0; exchange < 32; exchange += 1) {
        const lust = lustAdjusted(demon.lustAttack, raid.raider, this.world.tick);
        raid.raider.lust = Math.min(raid.raider.maxLust, raid.raider.lust + lust);
        this.emit('DEMON_VIOLATES', {
          roomId: room.id,
          demonId: demon.id,
          lust,
        }, raid.raider);
        if (raid.raider.lust >= raid.raider.maxLust) {
          this.checkCapture(room, raid);
          return;
        }
        const retaliation = Math.min(demon.hp, raid.raider.damage);
        demon.hp -= retaliation;
        this.emit('RAIDER_ATTACKED_DEMON', {
          roomId: room.id,
          demonId: demon.id,
          damage: retaliation,
        }, raid.raider);
        if (demon.hp <= 0) {
          raid.demonAlly = null;
          this.emit('DEMON_DEFEATED', { roomId: room.id, demonId: demon.id }, raid.raider);
          break;
        }
      }
      if (raid.demonAlly !== null) {
        return;
      }
    }

    const occupants = [...room.occupants].sort((left, right) => {
      const priority = (kind: typeof left.kind): number => kind === 'trap' ? 0 : kind === 'monster' ? 1 : 2;
      return priority(left.kind) - priority(right.kind) || left.id.localeCompare(right.id);
    });

    const trap = occupants.find(
      (occupant): occupant is Extract<Occupant, { kind: 'trap' }> =>
        occupant.kind === 'trap' && occupant.armed && occupant.cooldownUntilTick <= this.world.tick &&
        occupant.lastTriggeredRaiderId !== raid.raider.id,
    );

    this.checkCapture(room, raid);
    if (raid.complete) return;
    if (trap !== undefined) {
      if (!raid.lordAway) {
        raid.lordTurn++;
        raid.raider.statuses = raid.raider.statuses.filter(status => {
          if (!isWrathStatus(status)) return true;
          status.remainingLordTurns = (status.remainingLordTurns ?? 0) - 1;
          return status.remainingLordTurns > 0;
        });
      }
      this.encounter(raid).enterTrap(room.id);
      raid.trapPhase = 'selection';
      raid.selectedTrapId = null;
      if (raid.lordAway) this.triggerTrap(dungeon, raid, trap.id);
      return;
    }

    const monsterOccupants = occupants.filter(
      (occupant): occupant is Extract<Occupant, { kind: 'monster' }> =>
        occupant.kind === 'monster' && occupant.hp > 0,
    );
    if (monsterOccupants.length > 0) {
      this.startBattle(dungeon, room, raid, monsterOccupants);
      return;
    }

    this.checkCapture(room, raid);
    if (raid.complete) {
      return;
    }
    if (this.hasStatus(raid.raider, 'stun')) {
      return;
    }
    const slowed = this.hasStatus(raid.raider, 'slow');
    if (slowed && this.world.tick % 2 === 0) {
      return;
    }

    if (room.kind === 'slave_room') {
      this.encounter(raid).completeInvasion();
      this.emit('RAID_CAPTURED', { roomId: room.id, capture: 'room' }, raid.raider);
      tryTrigger(
        this.world,
        this.triggerContext(raid, room, 'slave_capture'),
        this.rng,
        this.sceneRules,
      );
      return;
    }

    this.advanceRoom(raid);
  }

  run(dungeon: Dungeon, raid: RaidState): readonly DomainEvent[] {
    for (let step = 0; step < MAX_RAID_STEPS && !raid.complete; step += 1) {
      if (this.world.blocked !== null || this.encounter(raid).isActive()) {
        break;
      }
      this.step(dungeon, raid);
    }
    if (this.world.blocked === null) {
      this.finishAtStepLimit(raid);
    }
    return this.world.events;
  }

  finishAtStepLimit(raid: RaidState): void {
    if (!raid.complete && raid.steps >= MAX_RAID_STEPS) {
      this.encounter(raid).completeInvasion();
      this.emit('RAID_ABORTED', { reason: 'step-limit' }, raid.raider);
    }
  }

  endTurn(dungeon: Dungeon, raid: RaidState, targetId?: string): void {
    if (raid.complete && !(raid.trapEncounter !== null && raid.trapPhase === 'result')) {
      throw new Error('The invasion is already over.');
    }
    if (this.world.blocked !== null) {
      throw new Error('Continue the paused raid before ending the turn.');
    }
    if (raid.trapEncounter !== null) {
      if (raid.trapPhase === 'trap') {
        throw new Error('Continue the trap turn before ending the battle turn.');
      }
      if (raid.trapPhase === 'selection' || raid.trapPhase === undefined) {
        throw new Error('Choisissez et déclenchez un piège avant de terminer le tour.');
      }
      if (raid.trapPhase === 'hero') {
        raid.trapPhase = 'result';
        return;
      }
      const roomId = raid.trapEncounter;
      raid.trapEncounter = null;
      raid.trapPhase = undefined;
      raid.playerActionUsed = false;
      const room = dungeon.rooms.get(roomId);
      this.emit('TRAP_ENCOUNTER_RESOLVED', { roomId }, raid.raider);
      if (raid.complete) return;
      const monsterOccupants = (room?.occupants ?? []).filter(
        (occupant): occupant is Extract<Occupant, { kind: 'monster' }> =>
          occupant.kind === 'monster' && occupant.hp > 0,
      );
      if (room !== undefined && monsterOccupants.length > 0) {
        this.startBattle(dungeon, room, raid, monsterOccupants);
        return;
      }
      this.enterCorridor(raid);
      return;
    }
    if (raid.battle === null) {
      throw new Error('No encounter is awaiting a turn.');
    }
    if (raid.military && raid.lordAway) this.battles.advanceInvader(raid.battle, targetId);
    else this.battles.endTurn(raid.battle);
    if (!raid.battle.outcome && !raid.lordAway) raid.lordTurn++;
    this.syncRaider(raid);
    raid.playerActionUsed = raid.battle.playerActionUsed;
    if (raid.battle.outcome !== null) {
      this.applyOutcome(dungeon, raid);
    }
  }

  triggerTrap(dungeon: Dungeon, raid: RaidState, trapInstanceId: string): void {
    if (raid.trapEncounter === null || raid.trapPhase !== 'selection') {
      throw new Error('La sélection des pièges est terminée.');
    }
    const room = dungeon.rooms.get(raid.trapEncounter);
    const trap = room?.occupants.find(o => o.kind === 'trap' && o.id === trapInstanceId);
    if (!room || trap?.kind !== 'trap' || !trap.armed) {
      throw new Error('Ce piège n’est pas installé et prêt dans cette salle.');
    }
    if (trap.cooldownUntilTick > this.world.tick || trap.lastTriggeredRaiderId === raid.raider.id) {
      throw new Error('Ce piège doit être réarmé avant utilisation.');
    }
    raid.selectedTrapId = trap.id;
    this.fireTrap(room, { ...raid, roomEnteredAtTick: this.world.tick - trap.delayTicks }, trap, trap.trigger);
    tryTrigger(this.world, this.triggerContext(raid, room, 'trap_trigger'), this.rng, this.sceneRules);
    this.checkCapture(room, raid);
    raid.trapPhase = raid.complete || raid.lordAway ? 'result' : 'trap';
  }

  continueTrapTurn(raid: RaidState): void {
    if (raid.trapEncounter === null || raid.trapPhase !== 'trap') throw new Error('Le tour du piège est déjà terminé.');
    raid.trapPhase = 'hero';
  }

  command(dungeon: Dungeon, raid: RaidState, actorId: string, targetId: string): void {
    if (raid.battle === null) {
      throw new Error('Commands require an active battle.');
    }
    this.battles.command(raid.battle, actorId, targetId);
  }

  commandAct(
    dungeon: Dungeon,
    raid: RaidState,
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
    if (raid.complete) {
      throw new Error('The invasion is already over.');
    }
    if (this.world.blocked !== null) {
      throw new Error('The raid is paused by a scene.');
    }
    if (raid.battle === null) {
      throw new Error('Commands require an active battle.');
    }
    this.battles.commandAct(raid.battle, actorId, targetId, act, options);
    this.syncRaider(raid);
    this.syncMonstersToRoom(dungeon.rooms.get(raid.battle.roomId)!, raid.battle);
    raid.playerActionUsed = raid.battle.playerActionUsed;
    if (raid.battle.outcome !== null) {
      this.applyOutcome(dungeon, raid);
    }
  }

  /** Actes de Péché en combat : 'fingers' ajoute du lust, 'edge' le reporte au tour suivant. */
  sinAct(
    dungeon: Dungeon,
    raid: RaidState,
    act: 'fingers' | 'edge',
    magnitude: number,
  ): void {
    if (raid.complete) {
      throw new Error('The invasion is already over.');
    }
    if (this.world.blocked !== null) {
      throw new Error('The raid is paused by a scene.');
    }
    if (raid.battle === null) {
      throw new Error('Sin acts require an active battle.');
    }
    const battle = raid.battle;
    if (battle.activeActorId !== battle.lord.id) {
      throw new Error('The Dungeon Lord is not the active combatant.');
    }
    if (battle.playerActionUsed) {
      throw new Error('You have already taken a bonus action this round.');
    }
    if (!Number.isFinite(magnitude) || magnitude <= 0) {
      throw new RangeError('Sin act magnitude must be positive.');
    }
    const target = battle.actors.find((actor) => actor.kind === 'raider' && actor.hp > 0);
    if (target === undefined) {
      throw new Error('No valid target remains for a sin act.');
    }
    if (act === 'fingers') {
      if (target.lust >= target.maxLust) {
        throw new Error('The target is already saturated with lust.');
      }
      target.lust = Math.min(
        target.maxLust,
        target.lust + Math.round(resistanceAdjusted(magnitude, effectiveResistance(target, 'lust', this.world.tick))),
      );
    } else {
      const deferred = Math.min(target.lust, magnitude);
      if (deferred <= 0) {
        throw new Error('The target has no lust to defer.');
      }
      target.lust -= deferred;
      target.statuses.push({ id: 'edge-deferred', magnitude: deferred, endsAt: Number.MAX_SAFE_INTEGER });
    }
    battle.playerActionUsed = true;
    this.battles.evaluate(battle);
    this.syncRaider(raid);
    this.syncMonstersToRoom(dungeon.rooms.get(battle.roomId)!, battle);
    raid.playerActionUsed = true;
    if (battle.outcome !== null) {
      this.applyOutcome(dungeon, raid);
    }
  }

  castSpell(
    dungeon: Dungeon,
    raid: RaidState,
    spellId: string,
    options: Readonly<{
      magnitudeBonusPercent?: number;
      manaStealLimit?: number;
      summonAttackBonusPercent?: number;
    }> = {},
  ): void {
    if (raid.complete) {
      throw new Error('The invasion is already over.');
    }
    if (this.world.blocked !== null) {
      throw new Error('The raid is paused by a scene.');
    }
    const spell = raid.spells.find((item) => item.id === spellId);
    if (spell === undefined) {
      throw new Error(`Unknown raid spell "${spellId}".`);
    }
    const clock = spellClock(spell,this.world.tick,raid.lordTurn);
    const lastCastAt = raid.lastSpellAt.get(spell.id) ?? -spell.cooldownTicks;
    if (clock - lastCastAt < spell.cooldownTicks) {
      throw new Error(`${spell.title} is still on cooldown.`);
    }

    if (raid.battle !== null) {
      const target = raid.battle.actors.find(a=>a.kind==='raider');
      if (target && spell.soulEffect === 'dispel') target.mana = raid.raider.mana ?? 0;
      this.battles.castSpell(raid.battle, spell, {
        magnitudeBonusPercent: options.magnitudeBonusPercent,
        summonAttackBonusPercent: options.summonAttackBonusPercent,
      });
      this.syncRaider(raid);
      if (target && spell.soulEffect === 'dispel') raid.raider.mana = target.mana ?? 0;
      this.stealMana(raid, spell, options.manaStealLimit);
      raid.playerActionUsed = raid.battle.playerActionUsed;
      raid.lastSpellAt.set(spell.id, clock);
      if (raid.battle.outcome !== null) {
        this.applyOutcome(dungeon, raid);
      }
      return;
    }

    if (raid.trapEncounter !== null) {
      if (raid.trapPhase !== 'hero') throw new Error('You ne peut intervenir qu’après le piège.');
      if (raid.playerActionUsed) {
        throw new Error('You have already taken an action this turn.');
      }
      if (spell.soulEffect === 'dispel' || spell.soulEffect === 'mirage') throw new Error('Ce pouvoir exige un combat de monstres.');
      if (spell.effect === 'heal' || spell.effect === 'buff') {
        throw new Error(`${spell.title} requires a living defender in the encounter.`);
      }
      const room = dungeon.rooms.get(raid.trapEncounter);
      if (room === undefined) {
        throw new Error(`Raid references unknown room ${raid.trapEncounter}`);
      }
      raid.playerActionUsed = true;
      raid.lastSpellAt.set(spell.id, clock);
      const magnitude = scaledSpellMagnitude(spell, options.magnitudeBonusPercent);
      this.applySpellToRaider(spell, magnitude, raid);
      this.stealMana(raid, spell, options.manaStealLimit);
      this.checkCapture(room, raid);
      return;
    }

    throw new Error('Advance the raiders into a room before casting a spell.');
  }

  shadowStrike(
    dungeon: Dungeon,
    raid: RaidState,
    magnitude: number,
    correction?: { marked: boolean },
  ): void {
    if (raid.complete) {
      throw new Error('The invasion is already over.');
    }
    if (this.world.blocked !== null) {
      throw new Error('The raid is paused by a scene.');
    }
    if (!Number.isFinite(magnitude) || magnitude <= 0) {
      throw new RangeError('Shadow strike damage must be positive.');
    }
    if (raid.battle !== null) {
      this.battles.shadowStrike(raid.battle, magnitude, correction);
      this.syncRaider(raid);
      raid.playerActionUsed = raid.battle.playerActionUsed;
      if (raid.battle.outcome !== null) {
        this.applyOutcome(dungeon, raid);
      }
      return;
    }
    if (raid.trapEncounter !== null) {
      if (raid.trapPhase !== 'hero') throw new Error('You ne peut intervenir qu’après le piège.');
      if (raid.playerActionUsed) {
        throw new Error('You have already taken an action this turn.');
      }
      const room = dungeon.rooms.get(raid.trapEncounter);
      if (room === undefined) {
        throw new Error(`Raid references unknown room ${raid.trapEncounter}`);
      }
      raid.playerActionUsed = true;
      const damage = Math.floor(resistanceAdjusted(magnitude, effectiveResistance(raid.raider, 'damage', this.world.tick)) * (1 + wrathMarkBonus(raid.raider, this.world.tick)));
      raid.raider.hp = Math.max(0, raid.raider.hp - damage);
      if (correction) applyWrathCorrection(raid.raider, correction.marked);
      this.emit(correction ? 'SIN_CORRECTION' : 'SHADOW_STRIKE', {
        roomId: room.id,
        damage,
      }, raid.raider);
      this.checkCapture(room, raid);
      return;
    }
    throw new Error('A shadow strike requires an active room encounter.');
  }

  /**
   * Attaque simple universelle de You : gratuite, consomme exactement l'action de
   * You. Même résolution que la Frappe de l'ombre, sans correction ni coût.
   */
  simpleStrike(
    dungeon: Dungeon,
    raid: RaidState,
    magnitude: number,
  ): void {
    if (raid.complete) {
      throw new Error('The invasion is already over.');
    }
    if (this.world.blocked !== null) {
      throw new Error('The raid is paused by a scene.');
    }
    if (!Number.isFinite(magnitude) || magnitude <= 0) {
      throw new RangeError('Simple strike power must be positive.');
    }
    if (raid.battle !== null) {
      this.battles.simpleStrike(raid.battle, magnitude);
      this.syncRaider(raid);
      raid.playerActionUsed = raid.battle.playerActionUsed;
      if (raid.battle.outcome !== null) {
        this.applyOutcome(dungeon, raid);
      }
      return;
    }
    if (raid.trapEncounter !== null) {
      if (raid.trapPhase !== 'hero') throw new Error('You ne peut intervenir qu’après le piège.');
      if (raid.playerActionUsed) {
        throw new Error('You have already taken an action this turn.');
      }
      const room = dungeon.rooms.get(raid.trapEncounter);
      if (room === undefined) {
        throw new Error(`Raid references unknown room ${raid.trapEncounter}`);
      }
      raid.playerActionUsed = true;
      const damage = Math.floor(resistanceAdjusted(magnitude, effectiveResistance(raid.raider, 'damage', this.world.tick)) * (1 + wrathMarkBonus(raid.raider, this.world.tick)));
      raid.raider.hp = Math.max(0, raid.raider.hp - damage);
      this.emit('SIMPLE_STRIKE', {
        roomId: room.id,
        damage,
      }, raid.raider);
      this.checkCapture(room, raid);
      return;
    }
    throw new Error('A simple strike requires an active room encounter.');
  }

  /**
   * Impulsion LUST universelle de You : gratuite, consomme exactement l'action de
   * You. Résolution LUST canonique (lustAdjusted) : résistance à la Luxure et
   * modificateur horny. Aucune hypnose ni contrôle natif ; la capture éventuelle
   * suit exclusivement les règles normales du moteur (checkCapture).
   */
  lustImpulse(
    dungeon: Dungeon,
    raid: RaidState,
    magnitude: number,
  ): void {
    if (raid.complete) {
      throw new Error('The invasion is already over.');
    }
    if (this.world.blocked !== null) {
      throw new Error('The raid is paused by a scene.');
    }
    if (!Number.isFinite(magnitude) || magnitude <= 0) {
      throw new RangeError('LUST impulse power must be positive.');
    }
    if (raid.battle !== null) {
      this.battles.lustImpulse(raid.battle, magnitude);
      this.syncRaider(raid);
      raid.playerActionUsed = raid.battle.playerActionUsed;
      if (raid.battle.outcome !== null) {
        this.applyOutcome(dungeon, raid);
      }
      return;
    }
    if (raid.trapEncounter !== null) {
      if (raid.trapPhase !== 'hero') throw new Error('You ne peut intervenir qu’après le piège.');
      if (raid.playerActionUsed) {
        throw new Error('You have already taken an action this turn.');
      }
      const room = dungeon.rooms.get(raid.trapEncounter);
      if (room === undefined) {
        throw new Error(`Raid references unknown room ${raid.trapEncounter}`);
      }
      raid.playerActionUsed = true;
      const previousLust = raid.raider.lust;
      const lust = lustAdjusted(magnitude, raid.raider, this.world.tick);
      raid.raider.lust = Math.min(raid.raider.maxLust, previousLust + lust);
      this.emit('LUST_IMPULSE', {
        roomId: room.id,
        lust: raid.raider.lust - previousLust,
      }, raid.raider);
      this.checkCapture(room, raid);
      return;
    }
    throw new Error('A LUST impulse requires an active room encounter.');
  }

  breakResistance(dungeon: Dungeon, raid: RaidState, axis: ResistanceAxis, magnitude: number): void {
    if (raid.complete || this.world.blocked !== null || raid.battle === null) throw new Error('Bris exige un combat actif.');
    this.battles.breakResistance(raid.battle, axis, magnitude);
    this.syncRaider(raid);
    this.syncMonstersToRoom(dungeon.rooms.get(raid.battle.roomId)!, raid.battle);
    raid.playerActionUsed = raid.battle.playerActionUsed;
  }
  private fireTrap(
    room: Room,
    raid: RaidState,
    trap: Extract<Occupant, { kind: 'trap' }>,
    phase: 'room_entry' | 'enemy_action',
  ): boolean {
    const previousTriggerTick = trap.cooldownUntilTick;
    this.policies.get('trap').onRaidTick(trap, {
      trapMultiplier: (raid.trapMultiplier ?? 1) * (1 + (raid.raider.statuses.find(s=>s.id==='marked' && s.endsAt>this.world.tick)?.magnitude ?? 0)),
      room,
      tick: this.world.tick,
      roomEnteredAtTick: raid.roomEnteredAtTick,
      phase,
      raider: raid.raider,
      emit: (type, payload) => this.emit(type, payload, raid.raider),
    });
    const updatedTrap = room.occupants.find((item) => item.id === trap.id);
    return (
      updatedTrap?.kind === 'trap' && updatedTrap.cooldownUntilTick !== previousTriggerTick
    );
  }

  private syncMonstersToRoom(room: Room, battle: BattleState): void {
    for (const actor of battle.actors) {
      if (actor.kind !== 'monster') {
        continue;
      }
      const index = room.occupants.findIndex(
        (occupant) => occupant.kind === 'monster' && occupant.id === actor.id,
      );
      const occupant = room.occupants[index];
      if (occupant === undefined || occupant.kind !== 'monster') {
        continue;
      }
      room.occupants[index] = {
        ...occupant,
        hp: actor.hp,
        effects: actor.statuses.filter((status) => status.remainingLordTurns === undefined && status.endsAt > this.world.tick),
      };
    }
  }

  private startBattle(
    dungeon: Dungeon,
    room: Room,
    raid: RaidState,
    monsterOccupants: readonly Extract<Occupant, { kind: 'monster' }>[],
  ): void {
    const raiderSeeds: BattleSeedActor[] = [raid.raider, ...raid.reinforcements ?? []]
      .filter(actor => actor.hp > 0)
      .map(actor => ({
        id: actor.id ?? 'raider',
        name: actor.name ?? 'Raider',
        kind: 'raider',
        side: 'invader',
        ...(actor.image === undefined ? {} : { image: actor.image }),
        hp: actor.hp,
        maxHp: actor.maxHp,
        attack: actor.damage,
        combatStyle: 'physical',
        lustAttack: 0,
        lust: actor.lust,
        maxLust: actor.maxLust,
        resistances: { ...actor.resistances },
        statuses: [...actor.statuses],
      }));
    const monsterSeeds: BattleSeedActor[] = monsterOccupants.map((occupant) => {
      const definition = monsters.find((item) => item.id === occupant.monsterId);
      if (definition === undefined) {
        throw new Error(`Unknown monster "${occupant.monsterId}".`);
      }
      return {
        id: occupant.id,
        name: definition.title,
        kind: 'monster',
        side: 'dungeon',
        image: definition.image,
        hp: occupant.hp,
        maxHp: occupant.maxHp ?? definition.hp,
        attack: occupant.attack + (raid.incubation ? 3 : 0),
        attackInterval: definition.attackTicks,
        defense: definition.power.defense,
        initiative: definition.initiative,
        combatStyle: occupant.combatStyle ?? definition.combatStyle,
        lustAttack: occupant.lustAttack ?? definition.lustAttack,
        resistances: definition.power.resistances,
        statuses: [...occupant.effects],
        violationLines: definition.violationLines,
        tags: definition.tags,
      };
    });
    const allySeeds: BattleSeedActor[] = raid.allies
      .filter((ally) => ally.hp > 0)
      .map((ally) => ({
        id: ally.id ?? `ally-${ally.name ?? 'raider'}`,
        name: ally.name ?? 'Ally Raider',
        kind: 'ally',
        side: 'dungeon',
        ...(ally.image === undefined ? {} : { image: ally.image }),
        hp: ally.hp,
        maxHp: ally.maxHp,
        attack: ally.damage,
        combatStyle: 'physical',
        lustAttack: 0,
      }));
    const battle = createBattle(
      `${raid.raider.id ?? 'raider'}-battle-${room.id}`,
      room.id,
      [...raiderSeeds, ...monsterSeeds, ...allySeeds],
      this.rng,
      { id: LORD_ID, name: raid.lordName },
    );
    if (raid.lordAway) {
      battle.turnOrder = battle.turnOrder.filter(id=>id!==battle.lord.id);
      battle.activeActorId=battle.turnOrder[0] ?? null;
    }
    this.encounter(raid).enterBattle(battle);
    this.battles.begin(battle, raid.military === true && raid.lordAway === true);
    if (!battle.outcome && !raid.lordAway) raid.lordTurn++;
    this.syncRaider(raid);
    raid.playerActionUsed = battle.playerActionUsed;
    this.emit('BATTLE_STARTED', {
      roomId: room.id,
      battleId: battle.id,
      turnOrder: battle.turnOrder.join(','),
      activeActorId: battle.activeActorId ?? '',
    }, raid.raider);
    if (battle.outcome !== null) {
      this.applyOutcome(dungeon, raid);
    }
  }

  private applyOutcome(dungeon: Dungeon, raid: RaidState): void {
    const battle = raid.battle;
    if (battle === null || battle.outcome === null) {
      return;
    }
    const outcome = battle.outcome;
    const room = dungeon.rooms.get(battle.roomId);
    if (room !== undefined) {
      this.syncMonstersToRoom(room, battle);
    }
    if (outcome.type === 'room-cleared') {
      this.emit('BATTLE_WON', { roomId: battle.roomId }, raid.raider);
      this.syncAllies(dungeon, raid);
      this.encounter(raid).clearBattle();
      raid.violation = null;
      if (room !== undefined) {
        tryTrigger(
          this.world,
          this.triggerContext(raid, room, 'monster_defeated'),
          this.rng,
          this.sceneRules,
        );
        if (this.world.blocked !== null) {
          return;
        }
      }
      this.enterCorridor(raid);
      return;
    }
    if (outcome.type === 'stalemate') {
      this.syncAllies(dungeon, raid);
      this.encounter(raid).clearBattle();
      this.encounter(raid).completeInvasion();
      this.emit('RAID_ABORTED', { roomId: battle.roomId, reason: 'stalemate' }, raid.raider);
      return;
    }
    this.syncAllies(dungeon, raid);
    if (outcome.type === 'raider-captured') {
      raid.violation = battle.violation === null ? null : { ...battle.violation, monsterId: battle.violation.actorId };
    }
    this.checkCapture(room ?? dungeon.rooms.values().next().value!, raid);
  }

  private syncRaider(raid: RaidState): void {
    const battle = raid.battle;
    if (battle === null) {
      return;
    }
    for (const unit of [raid.raider, ...raid.reinforcements ?? []]) {
      const actor = raid.reinforcements
        ? battle.actors.find(a => a.kind === 'raider' && a.id === unit.id)
        : this.battles.raider(battle);
      if (!actor) continue;
      unit.hp = actor.hp;
      unit.lust = actor.lust;
      unit.statuses = actor.statuses.filter(status =>
        (status.remainingLordTurns === undefined || isWrathStatus(status)) && status.endsAt > this.world.tick);
    }
    this.rotateFront(raid);
  }

  private rotateFront(raid: RaidState) {
    if (raid.raider.hp > 0 || !raid.reinforcements) return;
    const index = raid.reinforcements.findIndex(actor => actor.hp > 0);
    if (index < 0) return;
    const next = raid.reinforcements[index]!;
    raid.reinforcements[index] = raid.raider;
    raid.raider = next;
    raid.maxRaiderHp = next.maxHp;
    this.emit('RAIDER_REPLACED', { actorId: next.id ?? next.name ?? 'raider' }, next);
  }

  private syncAllies(dungeon: Dungeon, raid: RaidState): void {
    const battle = raid.battle;
    if (battle === null) {
      return;
    }
    for (const actor of battle.actors) {
      if (actor.kind !== 'ally') {
        continue;
      }
      const ally = raid.allies.find((candidate) => (candidate.id ?? '') === actor.id);
      if (ally !== undefined) {
        ally.hp = actor.hp;
        ally.statuses = actor.statuses.filter((status) => status.remainingLordTurns === undefined && status.endsAt > this.world.tick);
      }
      const slave = dungeon.slaves.get(actor.id);
      if (slave !== undefined) {
        slave.raidHp = actor.hp;
        slave.raidMaxHp = actor.maxHp;
      }
    }
    raid.allies = raid.allies.filter((ally) => ally.hp > 0);
  }

  private applySpellToRaider(spell: SpellDef, magnitude: number, raid: RaidState): void {
    if (spell.effect === 'damage') {
      const previousHp = raid.raider.hp;
      const base = spell.id==='void.conceptual-rupture' ? Math.floor(magnitude) : resistanceAdjusted(magnitude, effectiveResistance(raid.raider, 'damage', this.world.tick));
      const damage = Math.floor(base * (1 + wrathMarkBonus(raid.raider, this.world.tick)));
      raid.raider.hp = Math.max(0, previousHp - damage);
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: 'raider',
        damage: previousHp - raid.raider.hp,
      }, raid.raider);
      return;
    }
    if (spell.effect === 'lust') {
      const previousLust = raid.raider.lust;
      const lust = resistanceAdjusted(magnitude, effectiveResistance(raid.raider, 'lust', this.world.tick));
      raid.raider.lust = Math.min(raid.raider.maxLust, previousLust + lust);
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: 'raider',
        lust: raid.raider.lust - previousLust,
      }, raid.raider);
      return;
    }
    if (spell.effect === 'control') {
      const control = magnitude * (100 - effectiveControlResistance(raid.raider, this.world.tick)) / 100;
      if (control > 0) {
        raid.raider.statuses.push({
          id: spell.soulEffect === 'slow' ? 'slow' : 'stun',
          magnitude: control,
          endsAt: this.world.tick + spell.durationTicks,
        });
      }
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: 'raider',
        status: control > 0 ? 'stun' : 'resisted',
      }, raid.raider);
      return;
    }
    const debuff = magnitude * (100 - effectiveControlResistance(raid.raider, this.world.tick)) / 100;
    if (debuff > 0) {
      raid.raider.statuses.push({
        id: spell.soulEffect === 'marked' ? 'marked' : 'debuff',
        magnitude: debuff,
        endsAt: this.world.tick + spell.durationTicks,
      });
    }
    this.emit('SPELL_CAST', {
      spellId: spell.id,
      effect: spell.effect,
      target: 'raider',
      status: debuff > 0 ? 'debuff' : 'resisted',
    }, raid.raider);
  }

  private stealMana(raid: RaidState, spell: SpellDef, limit?: number): number {
    if (spell.effect !== 'lust' || spell.manaSteal === undefined) {
      return 0;
    }
    const stealLimit = limit ?? spell.manaSteal;
    if (!Number.isFinite(stealLimit) || stealLimit < 0) {
      throw new RangeError('Mana steal limit must be a non-negative number.');
    }
    const manaBefore = Math.max(0, raid.raider.mana ?? 0);
    const amount = Math.min(
      manaBefore,
      resistanceAdjusted(spell.manaSteal, effectiveResistance(raid.raider, 'lust', this.world.tick)),
      stealLimit,
    );
    if (amount <= 0) {
      return 0;
    }
    raid.raider.mana = manaBefore - amount;
    this.emit('MANA_STOLEN', {
      spellId: spell.id,
      amount,
      remainingMana: raid.raider.mana,
    }, raid.raider);
    return amount;
  }

  private checkCapture(room: Room, raid: RaidState): void {
    this.rotateFront(raid);
    if (raid.raider.hp <= 0) {
      this.encounter(raid).completeInvasion();
      raid.captured = true;
      raid.captureCause = 'health';
      this.emit('RAID_DEFEATED', { roomId: room.id, capture: 'health' }, raid.raider);
      return;
    }
    if (raid.raider.lust >= raid.raider.maxLust) {
      this.encounter(raid).completeInvasion();
      raid.captured = true;
      raid.captureCause = 'lust';
      this.emit('RAID_CAPTURED', { roomId: room.id, capture: 'lust' }, raid.raider);
      tryTrigger(
        this.world,
        this.triggerContext(raid, room, 'lust_capture'),
        this.rng,
        this.sceneRules,
      );
    }
  }

  private enterCorridor(raid: RaidState): void {
    this.encounter(raid).enterCorridor();
    raid.roundWinner = null;
    raid.violation = null;
    this.emit('CORRIDOR_ENTERED', { roomId: raid.enteredRoomId ?? 'unknown' }, raid.raider);
  }

  private advanceRoom(raid: RaidState): void {
    const encounter = this.encounter(raid);
    encounter.backToRoom();
    raid.roomIndex += 1;
    raid.enteredRoomId = null;
    raid.roundWinner = null;
    if (raid.roomIndex === raid.roomIds.length) {
      raid.reachedVault = true;
      encounter.completeInvasion();
      this.emit('RAID_COMPLETE', { roomCount: raid.roomIndex }, raid.raider);
    }
  }

  private encounter(raid: RaidState): EncounterController {
    return new EncounterController(raid);
  }

  private hasStatus(raider: RaidActor, statusId: RaidActor['statuses'][number]['id']): boolean {
    return raider.statuses.some((status) => status.id === statusId && status.endsAt > this.world.tick);
  }

  private triggerContext(
    raid: RaidState,
    room: Room,
    hook: SceneRule['hook'],
  ) {
    return {
      hook,
      subjectId: 'raider',
      subjectImage: raid.raider.image,
      subjectTags: ['raider'],
      roomId: room.id,
      roomTags: [
        ...ROOM_TAGS[room.kind],
        ...room.occupants.map((occupant) => occupant.kind === 'trap' ? 'trap' : occupant.kind),
      ],
      tick: this.world.tick,
      state: raid.triggerState,
    };
  }

  private emit(
    type: string,
    payload: Readonly<Record<string, string | number | boolean>>,
    raider: RaidActor,
  ): void {
    const identity = {
      ...(raider.id === undefined ? {} : { raiderId: raider.id }),
      ...(raider.name === undefined ? {} : { raiderName: raider.name }),
      ...(raider.image === undefined ? {} : { raiderImage: raider.image }),
    };
    this.world.dispatch({
      type: 'EMIT_EVENT',
      eventType: type,
      payload: { ...payload, ...identity },
    });
  }
}
