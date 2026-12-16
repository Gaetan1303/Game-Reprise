import type { DungeonAction } from './actions.js';

export interface HeroProgressionRequirement {
  label: string;
  met: boolean;
  talentId?: string;
}

export interface HeroProgressionEntry {
  id: string;
  title: string;
  description?: string;
  image?: string;
  family: 'general' | 'essence' | 'spirit' | 'transfuge' | 'lust';
  group: string;
  branch?: string;
  kind?: string;
  tier?: string;
  magic?: boolean;
  contexts?: string[];
  rank?: number;
  maxRank?: number;
  owned: boolean;
  availability: 'functional' | 'partial' | 'declared';
  active?: boolean;
  preparation?: string;
  prepared?: boolean;
  restrictions?: string[];
  requirements?: HeroProgressionRequirement[];
  currentEffects?: string[];
  nextEffects?: string[];
  cost?: string;
  actions: DungeonAction[];
  talent: boolean;
}

export interface HeroProgressionDto {
  entries: HeroProgressionEntry[];
  paths: Record<string, { mastery: number; specialization: number; active: boolean; description?: string }>;
}
