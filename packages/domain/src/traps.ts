import { resistanceAdjusted, effectiveResistance, wrathMarkBonus, type RaidActor } from './models.js';

export type TrapFamily = 'mechanical' | 'alchemy' | 'monster' | 'physical' | 'magic' | 'lust';
export type TrapEffect = 'damage' | 'slow' | 'stun' | 'lust';

export interface TrapCost { gold?: bigint; materials?: number; mana?: number; }
export interface TrapDefinition {
  id: string;
  family: TrapFamily;
  tags: readonly string[];
  visualTags: readonly string[];
  effect: TrapEffect;
  magnitude: number;
  durationTicks: number;
  cost?: TrapCost;
  maxCharges?: number;
  maxDurability?: number;
}
export interface TrapInstance {
  id: string;
  definitionId: string;
  charges?: number;
  durability?: number;
  armed: boolean;
}
export interface TrapResolution {
  effect: TrapEffect;
  magnitude: number;
  resistance: number;
}

/** Shared deterministic rule set; family variants describe the installation, not another combat engine. */
export abstract class Trap {
  abstract readonly family: TrapFamily;
  constructor(readonly definition: TrapDefinition) {}

  resolve(raider: RaidActor, tick: number, multiplier = 1): TrapResolution {
    const { effect, durationTicks } = this.definition;
    const resistance = effectiveResistance(raider, effect === 'damage' || effect === 'lust' ? effect : 'control', tick);
    const adjusted = resistanceAdjusted(this.definition.magnitude * multiplier, resistance);
    const magnitude = effect === 'damage' ? Math.floor(adjusted * (1 + wrathMarkBonus(raider, tick))) : adjusted;
    if (effect === 'damage') raider.hp = Math.max(0, raider.hp - magnitude);
    else if (effect === 'lust') raider.lust = Math.min(raider.maxLust, raider.lust + magnitude);
    else if (magnitude > 0) raider.statuses.push({ id: effect, magnitude, endsAt: tick + durationTicks });
    return { effect, magnitude, resistance };
  }
}

export class MechanicalTrap extends Trap { readonly family = 'mechanical'; }
export class AlchemyTrap extends Trap { readonly family = 'alchemy'; }
export class MonsterTrap extends Trap { readonly family = 'monster'; }
export class PhysicalTrap extends Trap { readonly family = 'physical'; }
export class MagicTrap extends Trap { readonly family = 'magic'; }
export class LustTrap extends Trap { readonly family = 'lust'; }

const classes = { mechanical: MechanicalTrap, alchemy: AlchemyTrap, monster: MonsterTrap,
  physical: PhysicalTrap, magic: MagicTrap, lust: LustTrap } as const;

export function trapOf(definition: TrapDefinition): Trap {
  return new classes[definition.family](definition);
}
