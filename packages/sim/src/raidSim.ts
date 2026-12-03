import type { MonsterDef } from '../../content/src/monsters.js';
import type { SpellDef } from '../../content/src/spells.js';
import { monsters } from '../../content/src/monsters.js';
import type { DomainEvent } from './world.js';
import {
  lustAdjusted,
  resistanceAdjusted,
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
  playerActionUsed: boolean;
  raider: RaidActor;
  maxRaiderHp: number;
  spells: readonly SpellDef[];
  lastSpellAt: Map<string, number>;
  captured: boolean;
  reachedVault: boolean;
  complete: boolean;
  enteredRoomId: string | null;
  roomEnteredAtTick: number;
  evaluatedEntry: boolean;
  triggerState: TriggerState;
  demonAlly: DemonAlly | null;
}

export function createRaidState(roomIds: readonly string[], hp = 100): RaidState {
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
    lastSpellAt: new Map(),
    captured: false,
    reachedVault: false,
    complete: false,
    enteredRoomId: null,
    roomEnteredAtTick: 0,
    evaluatedEntry: false,
    triggerState: { once: new Set(), cooldownUntil: new Map() },
    demonAlly: null,
  };
}

export class RaidSim {
  constructor(
    private readonly world: World,
    private readonly policies: OccupantPolicyRegistry,
    private readonly rng: Rng,
    private readonly sceneRules: readonly SceneRule[],
  ) {}

  step(dungeon: Dungeon, raid: RaidState): void {
    if (raid.complete || this.world.blocked !== null) {
      return;
    }
    if (raid.steps >= MAX_RAID_STEPS) {
      raid.complete = true;
      this.emit('RAID_ABORTED', { reason: 'step-limit' }, raid.raider);
      return;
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
        const lust = lustAdjusted(demon.lustAttack, raid.raider);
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
    for (const occupant of occupants) {
      if (occupant.kind === 'trap') {
        const previousTriggerTick = occupant.cooldownUntilTick;
        this.policies.get('trap').onRaidTick(occupant, {
          room,
          tick: this.world.tick,
          roomEnteredAtTick: raid.roomEnteredAtTick,
          phase: 'room_entry',
          raider: raid.raider,
          emit: (type, payload) => this.emit(type, payload, raid.raider),
        });
        const updatedTrap = room.occupants.find((item) => item.id === occupant.id);
        if (updatedTrap?.kind === 'trap' && updatedTrap.cooldownUntilTick !== previousTriggerTick) {
          tryTrigger(
            this.world,
            this.triggerContext(raid, room, 'trap_trigger'),
            this.rng,
            this.sceneRules,
          );
          if (this.world.blocked !== null) {
            return;
          }
        }
      } else if (occupant.kind === 'monster') {
        if (raid.raider.hp <= 0 || raid.raider.lust >= raid.raider.maxLust) {
          continue;
        }
        const definition = monsters.find((item) => item.id === occupant.monsterId);
        if (definition === undefined) {
          throw new Error(`Unknown monster "${occupant.monsterId}".`);
        }
        const outcome = this.resolveRound(room, raid, occupant, definition);
        if (outcome === 'blocked') {
          this.checkCapture(room, raid);
          if (raid.complete) {
            return;
          }
          continue;
        }
        this.advanceRoom(raid);
        return;
      }
    }

    if (
      room.occupants.some(
        (occupant) =>
          occupant.kind === 'trap' &&
          occupant.armed &&
          occupant.trigger === 'room_entry' &&
          occupant.lastTriggeredRaiderId !== raid.raider.id &&
          this.world.tick < raid.roomEnteredAtTick + occupant.delayTicks,
      )
    ) {
      return;
    }

    for (const occupant of occupants) {
      if (occupant.kind !== 'trap') {
        continue;
      }
      const previousTriggerTick = occupant.cooldownUntilTick;
      this.policies.get('trap').onRaidTick(occupant, {
        room,
        tick: this.world.tick,
        roomEnteredAtTick: raid.roomEnteredAtTick,
        phase: 'enemy_action',
        raider: raid.raider,
        emit: (type, payload) => this.emit(type, payload, raid.raider),
      });
      const updatedTrap = room.occupants.find((item) => item.id === occupant.id);
      if (updatedTrap?.kind === 'trap' && updatedTrap.cooldownUntilTick !== previousTriggerTick) {
        tryTrigger(
          this.world,
          this.triggerContext(raid, room, 'trap_trigger'),
          this.rng,
          this.sceneRules,
        );
        if (this.world.blocked !== null) {
          return;
        }
      }
    }

    this.checkCapture(room, raid);
    if (raid.complete) {
      return;
    }

    if (raid.roundWinner === 'monster') {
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
      raid.complete = true;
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
      if (this.world.blocked !== null) {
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
      raid.complete = true;
      this.emit('RAID_ABORTED', { reason: 'step-limit' }, raid.raider);
    }
  }

  castSpell(
    dungeon: Dungeon,
    raid: RaidState,
    spellId: string,
    options: Readonly<{ magnitudeBonusPercent?: number }> = {},
  ): void {
    if (raid.complete || this.world.blocked !== null) {
      throw new Error('The raid is not accepting spells right now.');
    }
    if (raid.playerActionUsed) {
      throw new Error('You have already taken a bonus action this round.');
    }
    const spell = raid.spells.find((item) => item.id === spellId);
    if (spell === undefined) {
      throw new Error(`Unknown raid spell "${spellId}".`);
    }
    if (raid.enteredRoomId === null) {
      throw new Error('Advance the raiders into a room before casting a spell.');
    }
    const lastCastAt = raid.lastSpellAt.get(spell.id) ?? -spell.cooldownTicks;
    if (this.world.tick - lastCastAt < spell.cooldownTicks) {
      throw new Error(`${spell.title} is still on cooldown.`);
    }
    const room = dungeon.rooms.get(raid.enteredRoomId);
    if (room === undefined) {
      throw new Error(`Raid references unknown room ${raid.enteredRoomId}`);
    }
    const magnitude = spell.magnitude * (100 + (options.magnitudeBonusPercent ?? 0)) / 100;
    const monster = room.occupants.find((occupant) => occupant.kind === 'monster');
    if (spell.effect === 'heal' || spell.effect === 'buff') {
      if (monster?.kind !== 'monster' || monster.hp <= 0) {
        throw new Error('Mending Light requires a living monster in the current room.');
      }
      const definition = monsters.find((item) => item.id === monster.monsterId);
      if (definition === undefined) {
        throw new Error(`Unknown monster "${monster.monsterId}".`);
      }
      if (spell.effect === 'heal' && monster.hp >= definition.hp) {
        throw new Error('The monster in the current room does not need healing.');
      }
      if (spell.effect === 'buff') {
        monster.effects.push({
          id: 'buff',
          magnitude,
          endsAt: this.world.tick + spell.durationTicks,
        });
      }
    }

    raid.playerActionUsed = true;
    raid.lastSpellAt.set(spell.id, this.world.tick);
    if (spell.effect === 'heal') {
      const target = monster!;
      const definition = monsters.find((item) => item.id === target.monsterId)!;
      const previousHp = target.hp;
      target.hp = Math.min(definition.hp, previousHp + magnitude);
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: target.monsterId,
        restored: target.hp - previousHp,
      }, raid.raider);
      return;
    }

    if (spell.effect === 'damage') {
      const previousHp = raid.raider.hp;
      const damage = resistanceAdjusted(magnitude, raid.raider.resistances.damage);
      raid.raider.hp = Math.max(0, previousHp - damage);
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: 'raider',
        damage: previousHp - raid.raider.hp,
      }, raid.raider);
    } else if (spell.effect === 'lust') {
      const previousLust = raid.raider.lust;
      const lust = resistanceAdjusted(magnitude, raid.raider.resistances.lust);
      raid.raider.lust = Math.min(raid.raider.maxLust, previousLust + lust);
      this.emit('SPELL_CAST', {
        spellId: spell.id,
        effect: spell.effect,
        target: 'raider',
        lust: raid.raider.lust - previousLust,
      }, raid.raider);
    } else if (spell.effect === 'control') {
      const control = magnitude * (100 - raid.raider.resistances.control) / 100;
      if (control > 0) {
        raid.raider.statuses.push({
          id: 'stun',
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
    } else if (spell.effect === 'buff') {
      this.emit(
        'SPELL_CAST',
        {
          spellId: spell.id,
          effect: spell.effect,
          magnitude,
          durationTicks: spell.durationTicks,
        },
        raid.raider,
      );
    } else {
      const debuff = magnitude * (100 - raid.raider.resistances.control) / 100;
      if (debuff > 0) {
        raid.raider.statuses.push({
          id: 'debuff',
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
    this.checkCapture(room, raid);
  }

  shadowStrike(raid: RaidState, magnitude: number): void {
    if (raid.complete || this.world.blocked !== null || raid.enteredRoomId === null) {
      throw new Error('A shadow strike requires an active room encounter.');
    }
    if (raid.playerActionUsed) {
      throw new Error('You have already taken a bonus action this round.');
    }
    if (!Number.isFinite(magnitude) || magnitude <= 0) {
      throw new RangeError('Shadow strike damage must be positive.');
    }
    const damage = resistanceAdjusted(magnitude, raid.raider.resistances.damage);
    raid.raider.hp = Math.max(0, raid.raider.hp - damage);
    raid.playerActionUsed = true;
    this.emit('SHADOW_STRIKE', {
      roomId: raid.enteredRoomId,
      damage,
    }, raid.raider);
    if (raid.raider.hp === 0) {
      raid.complete = true;
      raid.captured = true;
      raid.captureCause = 'health';
      this.emit('RAID_DEFEATED', {
        roomId: raid.enteredRoomId,
        cause: 'shadow-strike',
      }, raid.raider);
    }
  }

  private resolveRound(
    room: Room,
    raid: RaidState,
    monster: Extract<Occupant, { kind: 'monster' }>,
    definition: MonsterDef,
  ): 'blocked' | 'dead' | 'advance' {
    const weakness = this.raiderWeakness(raid.raider);
    const raiderPower = Math.max(1, Math.floor(raid.raider.damage * (1 - weakness)));
    const monsterPower = Math.max(1, monster.attack);
    const stunned = this.hasStatus(raid.raider, 'stun');

    if (stunned || monsterPower + this.rng.next() * 8 > raiderPower + this.rng.next() * 8) {
      raid.roundWinner = 'monster';
      const lust = definition.combatStyle === 'lust' || definition.combatStyle === 'control';
      const raw = lust ? definition.lustAttack : monster.attack;
      const amount = lust
        ? lustAdjusted(raw, raid.raider)
        : resistanceAdjusted(raw, raid.raider.resistances.damage);
      if (lust) {
        raid.raider.lust = Math.min(raid.raider.maxLust, raid.raider.lust + amount);
        raid.raider.statuses.push({ id: 'horny', magnitude: 50, endsAt: this.world.tick + 3 });
        if (definition.combatStyle === 'control') {
          raid.raider.statuses.push({ id: 'entangled', magnitude: 1, endsAt: this.world.tick + 2 });
        }
      } else {
        raid.raider.hp = Math.max(0, raid.raider.hp - amount);
      }
      const lines = definition.violationLines;
      raid.violation = {
        monsterId: definition.id,
        style: definition.combatStyle,
        amount,
        text: lines[(this.world.tick + raid.raider.lust) % lines.length]!.replaceAll(
          '{raider}',
          raid.raider.name ?? 'the raider',
        ),
      };
      this.emit('MONSTER_ATTACKED', {
        roomId: room.id,
        monsterId: definition.id,
        style: definition.combatStyle,
        amount,
      }, raid.raider);
      this.emit('MONSTER_VIOLATES', {
        roomId: room.id,
        monsterId: definition.id,
        style: definition.combatStyle,
        amount,
      }, raid.raider);
      tryTrigger(
        this.world,
        this.triggerContext(raid, room, 'round_lost' as SceneRule['hook']),
        this.rng,
        this.sceneRules,
      );
      return 'blocked';
    }

    raid.roundWinner = 'raider';
    raid.violation = null;
    if (!definition.behavior.canAct(monster.hp, this.world.tick)) {
      return 'advance';
    }
    const damage = Math.min(monster.hp, raiderPower);
    monster.hp -= damage;
    this.emit('RAIDER_WINS_ROUND', {
      roomId: room.id,
      monsterId: definition.id,
      damage,
    }, raid.raider);
    if (monster.hp === 0) {
      this.emit('MONSTER_DEFEATED', { roomId: room.id, monsterId: definition.id }, raid.raider);
      tryTrigger(
        this.world,
        this.triggerContext(raid, room, 'monster_defeated'),
        this.rng,
        this.sceneRules,
      );
      return 'dead';
    }
    return 'advance';
  }

  private raiderWeakness(raider: RaidActor): number {
    const debuff = raider.statuses
      .filter((status) => status.id === 'debuff' && status.endsAt > this.world.tick)
      .reduce((total, status) => total + status.magnitude, 0);
    return Math.min(0.85, debuff + (this.hasStatus(raider, 'entangled') ? 0.4 : 0));
  }

  private checkCapture(room: Room, raid: RaidState): void {
    if (raid.raider.hp <= 0) {
      raid.complete = true;
      raid.captured = true;
      raid.captureCause = 'health';
      this.emit('RAID_DEFEATED', { roomId: room.id, capture: 'health' }, raid.raider);
      return;
    }
    if (raid.raider.lust >= raid.raider.maxLust) {
      raid.complete = true;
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

  private advanceRoom(raid: RaidState): void {
    raid.roomIndex += 1;
    raid.enteredRoomId = null;
    raid.roundWinner = null;
    if (raid.roomIndex === raid.roomIds.length) {
      raid.reachedVault = true;
      raid.complete = true;
      this.emit('RAID_COMPLETE', { roomCount: raid.roomIndex }, raid.raider);
    }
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
