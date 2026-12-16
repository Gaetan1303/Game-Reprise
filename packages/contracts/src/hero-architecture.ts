export type SpiritualLoadCategory = 'signature' | 'skill' | 'spell' | 'pact';

export interface SpiritualLoadEntry {
  id: string;
  title: string;
  category: SpiritualLoadCategory;
  cost: number;
}

export interface SpiritualLoadDto {
  baseCapacity: number;
  bonusCapacity: number;
  capacity: number;
  used: number;
  available: number;
  excess: number;
  warning: boolean;
  coherence: number;
  entries: SpiritualLoadEntry[];
  categories: Record<SpiritualLoadCategory, number>;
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
