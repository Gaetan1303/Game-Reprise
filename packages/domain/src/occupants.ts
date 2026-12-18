import {
  type Dungeon,
  type Occupant,
  type OccupantKind,
  type RaidTickContext,
  type Room,
} from './models.js';
import { trapOf } from './traps.js';

export interface OccupantPolicy {
  readonly kind: OccupantKind;
  canPlace(room: Room, dungeon: Dungeon): boolean;
  onRaidTick(occupant: Occupant, context: RaidTickContext): void;
  describe(occupant: Occupant): string;
}

export interface MonsterCombatBehavior {
  readonly style: 'physical' | 'lust' | 'arcane' | 'control';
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
      room.occupants.filter((occupant) => occupant.kind === 'trap').length < room.tier,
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

      const { magnitude, resistance } = trapOf({ id: occupant.trapId, family: occupant.family ?? 'physical',
        tags: [], visualTags: [], effect: occupant.effect, magnitude: occupant.magnitude,
        durationTicks: occupant.durationTicks }).resolve(context.raider, context.tick, context.trapMultiplier ?? 1);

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
        resistance,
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
      if (occupant.kind !== 'monster') {
        return;
      }
      if (!monsterBehaviors.has(occupant.monsterId)) {
        throw new Error(`No combat behavior is registered for monster ${occupant.monsterId}`);
      }
      occupant.effects = occupant.effects.filter((effect) => effect.endsAt > context.tick);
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
