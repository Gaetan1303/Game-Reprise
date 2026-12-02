import {
  resistanceAdjusted,
  type Dungeon,
  type Occupant,
  type OccupantKind,
  type RaidTickContext,
  type Room,
} from './models.js';

export interface OccupantPolicy {
  readonly kind: OccupantKind;
  canPlace(room: Room, dungeon: Dungeon): boolean;
  onRaidTick(occupant: Occupant, context: RaidTickContext): void;
  describe(occupant: Occupant): string;
}

export interface MonsterCombatBehavior {
  canAct(hp: number, tick: number): boolean;
  act(attack: number, targetHp: number): number;
}

export class OccupantPolicyRegistry {
  private readonly policies = new Map<OccupantKind, OccupantPolicy>();

  register(policy: OccupantPolicy): void {
    if (this.policies.has(policy.kind)) {
      throw new Error(`An occupant policy is already registered for ${policy.kind}`);
    }
    this.policies.set(policy.kind, policy);
  }

  get(kind: OccupantKind): OccupantPolicy {
    const policy = this.policies.get(kind);
    if (policy === undefined) {
      throw new Error(`No occupant policy is registered for ${kind}`);
    }
    return policy;
  }

  all(): readonly OccupantPolicy[] {
    return [...this.policies.values()].sort((left, right) =>
      left.kind.localeCompare(right.kind),
    );
  }
}

export function createOccupantPolicies(
  monsterBehaviors: ReadonlyMap<string, MonsterCombatBehavior> = new Map(),
): OccupantPolicyRegistry {
  const registry = new OccupantPolicyRegistry();
  registry.register({
    kind: 'trap',
    canPlace: (room, dungeon) =>
      room.dungeonId === dungeon.id &&
      room.kind !== 'slave_room' &&
      !room.occupants.some((occupant) => occupant.kind === 'trap'),
    onRaidTick: (occupant, context) => {
      if (
        occupant.kind !== 'trap' ||
        !occupant.armed ||
        occupant.trigger !== context.phase ||
        context.tick < occupant.cooldownUntilTick ||
        context.tick < context.roomEnteredAtTick + occupant.delayTicks ||
        occupant.lastTriggeredRaiderId === context.raider.id
      ) {
        return;
      }

      const resistance =
        occupant.effect === 'damage'
          ? context.raider.resistances.damage
          : occupant.effect === 'lust'
            ? context.raider.resistances.lust
            : context.raider.resistances.control;
      const magnitude = resistanceAdjusted(occupant.magnitude, resistance);
      if (occupant.effect === 'damage') {
        context.raider.hp = Math.max(0, context.raider.hp - magnitude);
      } else if (occupant.effect === 'lust') {
        context.raider.lust = Math.min(context.raider.maxLust, context.raider.lust + magnitude);
      } else if (magnitude > 0) {
        context.raider.statuses.push({
          id: occupant.effect,
          magnitude,
          endsAt: context.tick + occupant.durationTicks,
        });
      }

      const index = context.room.occupants.findIndex((item) => item.id === occupant.id);
      if (index >= 0) {
        context.room.occupants[index] = {
          ...occupant,
          cooldownUntilTick: context.tick + occupant.cooldownTicks,
          lastTriggeredRaiderId: context.raider.id ?? null,
        };
      }
      context.emit('TRAP_TRIGGERED', {
        roomId: context.room.id,
        trapId: occupant.trapId,
        effect: occupant.effect,
        magnitude,
      });
    },
    describe: (occupant) =>
      occupant.kind === 'trap' ? `${occupant.trapId}${occupant.armed ? ' (armed)' : ''}` : '',
  });
  registry.register({
    kind: 'monster',
    canPlace: (room, dungeon) =>
      room.dungeonId === dungeon.id &&
      room.kind !== 'slave_room' &&
      !room.occupants.some((occupant) => occupant.kind === 'monster'),
    onRaidTick: (occupant, context) => {
      if (occupant.kind !== 'monster' || occupant.hp <= 0 || context.raider.hp <= 0) {
        return;
      }

      const behavior = monsterBehaviors.get(occupant.monsterId);
      if (behavior === undefined) {
        throw new Error(`No combat behavior is registered for monster ${occupant.monsterId}`);
      }
      if (!behavior.canAct(occupant.hp, context.tick)) {
        return;
      }
      const attackBonus = occupant.effects.reduce(
        (bonus, effect) =>
          effect.id === 'buff' && effect.endsAt > context.tick ? bonus + effect.magnitude : bonus,
        0,
      );
      const previousHp = context.raider.hp;
      const damage = resistanceAdjusted(
        previousHp - behavior.act(occupant.attack + attackBonus, previousHp),
        context.raider.resistances.damage,
      );
      context.raider.hp = Math.max(0, previousHp - damage);
      context.emit('MONSTER_ATTACKED', {
        roomId: context.room.id,
        monsterId: occupant.monsterId,
        damage,
      });
    },
    describe: (occupant) =>
      occupant.kind === 'monster' ? `${occupant.monsterId} (${occupant.hp} hp)` : '',
  });
  registry.register({
    kind: 'slave',
    canPlace: (room, dungeon) =>
      room.dungeonId === dungeon.id && room.kind === 'slave_room' && room.occupants.length === 0,
    onRaidTick: () => undefined,
    describe: (occupant) => (occupant.kind === 'slave' ? occupant.slaveId : ''),
  });
  return registry;
}
