import { initialPacts } from './initialPacts.js';
import type { SpiritualContribution } from '../../../../../packages/contracts/src/hero-architecture.js';
import type { GameState } from '../state/types.js';
import type { HeritageEffectKey } from './heritages.js';
import type { PowerCost, RecoveryRule } from './resources.js';

export interface Contract {
  id: string;
  degree: 1 | 2 | 3;
  status: 'active' | 'difficulty' | 'suspended' | 'broken';
  lastUpkeep: number;
  talents: string[];
}

export type Terms = Omit<SpiritualContribution, 'category' | 'id' | 'title' | 'rank'>;
export interface PactDegree {
  spirit: Terms;
  costs: readonly PowerCost[];
  effects: string;
  obligations: string;
  social?: Partial<Record<'raid' | 'dailyCap' | 'discount', number>>;
  bonuses?: Partial<Record<HeritageEffectKey, number>>;
  requirement: (state: GameState) => string | undefined;
  activation?: {
    label: string;
    costs: readonly PowerCost[];
    reason: (state: GameState) => string | undefined;
    apply: (state: GameState) => void;
    recovery?: RecoveryRule;
  };
  upkeep?: (state: GameState, contract: Contract) => void;
}

export interface PactTalent {
  id: string;
  title: string;
  degree: Contract['degree'];
  pg: number;
  ps: number;
  path: string | null;
  spirit: Terms;
  requirement: (state: GameState) => string | undefined;
  afterBreak: 'permanent' | 'dormant' | 'removed' | ((state: GameState) => boolean);
}

export function talentActive(state: GameState, contract: Contract, talent: PactTalent) {
  if (!contract.talents.includes(talent.id)) return false;
  if (contract.status !== 'broken') return Boolean(activeDegree(contract)) && contract.degree >= talent.degree;
  return typeof talent.afterBreak === 'function' ? talent.afterBreak(state) : talent.afterBreak === 'permanent';
}

export interface PactDefinition {
  renewable?: boolean;
  talents?: readonly PactTalent[];
  id: string;
  title: string;
  patron: string;
  anchor: 'sin' | 'heritage' | 'entity' | 'npc';
  discovered: (state: GameState) => boolean;
  degrees: readonly [PactDegree, PactDegree, PactDegree];
  rupture?: {
    description: string;
    reason: (state: GameState) => string | undefined;
    apply: (state: GameState) => void;
  };
}

// Aucune valeur de démonstration dans les catalogues de production.
export const pactCatalog: readonly PactDefinition[] = initialPacts;

export function pactSocialBonus(state: Pick<GameState, 'player'>, key: keyof NonNullable<PactDegree['social']>) {
  return state.player.soul.contracts.reduce((sum, c) => sum + (activeDegree(c)?.social?.[key] ?? 0), 0);
}
export const spiritualRules: readonly {
  category: Exclude<SpiritualContribution['category'], 'signature' | 'pact'>;
  id: string;
  title: string;
  terms: (state: GameState, rank: number) => Terms | undefined;
}[] = [];

export function pactById(id: string) {
  return pactCatalog.find(pact => pact.id === id);
}

export function activeDegree(contract: Contract) {
  if (contract.status === 'broken' || contract.status === 'suspended') return;
  return pactById(contract.id)?.degrees[contract.degree - 1];
}

export function validContracts(value: unknown): value is Contract[] {
  return Array.isArray(value) && value.every(c => c && pactById(c.id) && [1, 2, 3].includes(c.degree) &&
    ['active', 'difficulty', 'suspended', 'broken'].includes(c.status) &&
    Array.isArray(c.talents) && new Set(c.talents).size === c.talents.length &&
    c.talents.every((id: unknown) => pactById(c.id)?.talents?.some(t => t.id === id)) &&
    Number.isSafeInteger(c.lastUpkeep) && c.lastUpkeep >= 0) && new Set(value.map(c => c.id)).size === value.length;
}
