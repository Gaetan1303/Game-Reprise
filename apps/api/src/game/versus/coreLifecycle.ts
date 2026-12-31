import type { CorePhysicalStatus, CoreSpiritualStatus, DungeonCore } from './types.js';

const PHYSICAL_TRANSITIONS: Readonly<Record<CorePhysicalStatus, readonly CorePhysicalStatus[]>> = {
  protected: ['reached'],
  exposed: [],
  reached: ['protected', 'occupied'],
  contested: [],
  occupied: ['repairing'],
  damaged: [],
  repairing: ['restored'],
  restored: [],
  destroyed: [],
};

export type CoreOutcome = 'occupy' | 'release' | 'negotiate' | 'tutelle' | 'sceller' | 'transfert' | 'destruction';

export interface CoreOutcomeContract {
  enabled: boolean;
  conditions: readonly string[];
  consequences: readonly string[];
}

export const CORE_OUTCOME_CONTRACTS: Readonly<Record<CoreOutcome, CoreOutcomeContract>> = {
  occupy: { enabled: true, conditions: ['Victoire militaire et cœur atteint'], consequences: ['Contrôle militaire transféré', 'Autorité spirituelle inchangée'] },
  release: { enabled: true, conditions: ['Victoire militaire et cœur atteint'], consequences: ['Cœur protégé', 'Contrôle inchangé'] },
  negotiate: { enabled: false, conditions: ['Arbitrage propriétaire requis'], consequences: ['Aucune mutation'] },
  tutelle: { enabled: false, conditions: ['Arbitrage propriétaire requis'], consequences: ['Aucune mutation'] },
  sceller: { enabled: false, conditions: ['Arbitrage propriétaire requis'], consequences: ['Aucune mutation'] },
  transfert: { enabled: false, conditions: ['Arbitrage propriétaire requis'], consequences: ['Aucune mutation'] },
  destruction: { enabled: false, conditions: ['Arbitrage propriétaire requis'], consequences: ['Aucune mutation'] },
};

export function assertCoreOutcome(outcome: string): asserts outcome is CoreOutcome {
  const contract = CORE_OUTCOME_CONTRACTS[outcome as CoreOutcome];
  if (!contract?.enabled) throw new Error(`Issue de cœur non arbitrée : ${outcome}.`);
}

export function transitionCorePhysical(
  core: DungeonCore,
  next: CorePhysicalStatus,
  cause: string,
  at: number,
): boolean {
  if (core.physical === next) return false;
  if (!PHYSICAL_TRANSITIONS[core.physical].includes(next)) {
    throw new Error(`Transition physique du cœur non arbitrée : ${core.physical} → ${next}.`);
  }
  (core.physicalHistory ??= []).push({ at, from: core.physical, to: next, cause });
  core.physical = next;
  return true;
}

export function completeCoreRepair(
  core: DungeonCore,
  territory: { control: string },
  home: string,
  at: number,
): void {
  transitionCorePhysical(core, 'restored', 'repair-complete', at);
  territory.control = home;
}

export function transitionCoreSpiritual(
  core: DungeonCore,
  next: CoreSpiritualStatus,
  _cause: string,
  _at: number,
): never {
  void _cause;
  void _at;
  if (core.link === next) throw new Error('Transition spirituelle déjà appliquée.');
  throw new Error(`Transition spirituelle non arbitrée : ${core.link} → ${next}.`);
}
