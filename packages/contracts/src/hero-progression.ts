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

/** Reçu d'une récompense de progression (moteur commun PROG-02). */
export interface ProgressionRewardDto {
  id: string;
  sourceType: string;
  sourceId?: string;
  budgetId: string;
  generalPoints: number;
  specializationPoints: number;
  statPoints?: number;
  targetPathId: string | null;
  day: number;
}

export interface HeroProgressionDto {
  entries: HeroProgressionEntry[];
  paths: Record<string, { mastery: number; specialization: number; active: boolean; description?: string }>;
  /** PG investis par famille (rangs déjà payés) ; absent des vieilles parties. */
  invested?: { general: number; sins: number; powersPg: number; powersPs: number };
  /** Registre des récompenses : totaux versés et derniers reçus (borné). */
  ledger?: {
    totalGeneral: number;
    totalSpecialization: number;
    recent: ProgressionRewardDto[];
    experience?: { id: string; sourceType: string; amount: number; day: number }[];
    spending?: {
      sourceId: string;
      category: 'talent' | 'sin' | 'power' | 'stat';
      generalPoints: number;
      specializationPoints: number;
      statPoints: number;
      targetPathId: string | null;
      day: number;
    }[];
  };
}
