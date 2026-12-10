/** Pure governance rules: directives, daily resolution and mode transitions. */

import type { CityGovernanceState, CityMode } from '../../../domain/src/city.js';
import { CITY_DIRECTIVES } from '../../../content/src/city/balance.js';

export function directiveById(id: string): (typeof CITY_DIRECTIVES)[number] | undefined {
  return CITY_DIRECTIVES.find((directive) => directive.id === id);
}

export function governanceQuote(id: string): { gold: bigint; mana: number } | undefined {
  const directive = directiveById(id);
  if (directive === undefined) return undefined;
  return { gold: directive.gold, mana: directive.mana };
}

export function applyDirectiveEffects(
  governance: CityGovernanceState,
  chaosBp: number,
  directiveId: string,
): { governance: CityGovernanceState; chaosBpDelta: number } | undefined {
  const directive = directiveById(directiveId);
  if (directive === undefined) return undefined;
  return {
    governance: {
      legitimacy: Math.max(0, Math.min(100, governance.legitimacy + directive.legitimacyDelta)),
      resistance: Math.max(0, Math.min(100, governance.resistance + directive.resistanceDelta)),
      lastDirectiveDay: governance.lastDirectiveDay,
    },
    chaosBpDelta: directive.chaosBpDelta,
  };
}

export interface GovernanceDailyInput {
  mode: CityMode;
  governance: CityGovernanceState;
  stability: number;
  chaosBp: number;
}

export interface GovernanceDailyResult {
  mode: CityMode;
  governance: CityGovernanceState;
  stability: number;
  /** Governed cities collect this income, in gold. */
  income: bigint;
}

export function governanceDailyTick(input: GovernanceDailyInput): GovernanceDailyResult {
  const governance: CityGovernanceState = { ...input.governance };
  let stability = input.stability;
  let mode: CityMode = input.mode;

  if (mode === 'governed' || mode === 'contested') {
    governance.resistance = Math.max(
      0,
      Math.min(100, governance.resistance + (governance.legitimacy < 40 ? 2 : -2)),
    );
    stability = Math.max(
      0,
      Math.min(100, stability + (governance.resistance >= 60 ? -2 : 1)),
    );
    if (stability < 20 || governance.resistance >= 80) {
      mode = 'contested';
    } else if (stability >= 40 && governance.resistance < 60) {
      mode = 'governed';
    }
  }

  const income = mode === 'governed' ? BigInt(Math.floor((20 * stability) / 100)) : 0n;
  return { mode, governance, stability, income };
}

export function cityModeAfterChaos(chaosBp: number, current: CityMode): CityMode {
  if (current === 'governed' || current === 'contested') return current;
  if (chaosBp >= 10_000) return 'conquest-ready';
  return 'independent';
}
