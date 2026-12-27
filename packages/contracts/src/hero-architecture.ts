export type SpiritualLoadCategory = 'signature' | 'skill' | 'spell' | 'pact' | 'heritage' | 'talent' | 'sin' | 'entity' | 'npc' | 'temporary';

export type SpiritualModifier =
  | { kind: 'cost'; action: string; resource: 'coherence' | 'resonance' | 'mana'; delta: number }
  | { kind: 'recovery'; event: string; delta: number }
  | { kind: 'limit'; category: SpiritualLoadCategory; metric: 'count' | 'load' | 'rank'; maximum: number }
  | { kind: 'excludes'; category: SpiritualLoadCategory; id: string };

export interface SpiritualContribution {
  id: string;
  title: string;
  category: SpiritualLoadCategory;
  rank?: number;
  load: number;
  reduction?: number;
  capacity?: number;
  resonanceMax?: number;
  until?: number;
  modifiers?: readonly SpiritualModifier[];
}

export interface SpiritualLoadEntry extends SpiritualContribution {
  instanceId: string;
  cost: number;
}

export interface SpiritualLoadDto {
  baseCapacity: number;
  permanentBonus: number;
  temporaryBonus: number;
  gross: number;
  reductions: number;
  violations: string[];
  resonanceResource: { current: number; maximum: number };
  bonusCapacity: number;
  capacity: number;
  used: number;
  available: number;
  excess: number;
  warning: boolean;
  coherence: number;
  entries: SpiritualLoadEntry[];
  categories: Partial<Record<SpiritualLoadCategory, number>>;
}

export interface ArchitectureQuoteDto {
  current: SpiritualLoadDto;
  proposed: SpiritualLoadDto | null;
  minutes: number;
  gained: string[];
  lost: string[];
  risks: string[];
  reason: string | null;
}
