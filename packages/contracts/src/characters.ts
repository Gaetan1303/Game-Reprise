/** Contrats partagés des personnages (You, esclaves, résidents) — extraits de rooms.ts pendant la migration par domaine. */

import type { DungeonAction } from './actions.js';

export interface CharacterTraitDto {
  id: string;
  label: string;
  description: string;
  effectSummary: string;
}

export interface CharacterPreferenceDto {
  id: string;
  label: string;
  description: string;
  kind: 'kink' | 'turn-off';
}

export interface CharacterSkillDto {
  id: string;
  title: string;
  description: string;
  kind: 'active' | 'passive';
  rank: number;
  maxRank: number;
  requiredLevel: number;
  effectSummary: string;
  trainAction: DungeonAction | null;
}

export interface SlaveSceneDto {
  id: string;
  title: string;
  description: string;
  tags: string[];
  image: string;
  action: DungeonAction;
}

export interface CharacterStatTrainingDto {
  id: string;
  label: string;
  description: string;
  value: number;
  max: number;
  effectSummary: string;
  trainAction: DungeonAction | null;
}

export interface SlaveEquipmentDto {
  id: string;
  title: string;
  description: string;
  rarity: 'common' | 'rare' | 'mythic' | 'legendary';
  image: string;
}

export interface LustActDto {
  id: string;
  title: string;
  /** Première scène du pack d'images de la résidente pour cet acte, si disponible. */
  image?: string | null;
  action: DungeonAction;
}

export interface CharacterSheetDto {
  archetype: string | null;
  level: number;
  experience: number;
  experienceToNextLevel: number;
  trainingPoints: number;
  stats: Record<string, number>;
  statTrainings: CharacterStatTrainingDto[];
  physicalTraits: CharacterTraitDto[];
  kinks: CharacterPreferenceDto[];
  turnOffs: CharacterPreferenceDto[];
  skills: CharacterSkillDto[];
}

export interface SlaveDto extends CharacterSheetDto {
  id: string;
  characterId: string;
  characterType: 'unique' | 'raider';
  status: 'free' | 'resident' | 'employed' | 'recruited' | 'captured' | 'detained' | 'enslaved' | 'fleeing' | 'disappeared' | 'dead';
  factionId: string | null;
  affiliations: string[];
  personality: {
    temperament: string;
    traits: string[];
    qualities: string[];
    flaws: string[];
  };
  beliefs: {
    player: string;
    freedom: string;
    values: string[];
  };
  preferences: {
    liked: string[];
    disliked: string[];
  };
  relationshipCount: number;
  historyCount: number;
  name: string;
  roomId: string | null;
  portrait: string | null;
  job: 'idle' | 'courtesan' | 'caretaker' | 'maintenance';
  charm: number;
  obedience: number;
  corruption: number;
  fatigue: number;
  lust?: number;
  lustStage?: 'calm' | 'horny' | 'edging' | 'broken';
  task?: string | null;
  equipment?: string[];
  equippedItems: SlaveEquipmentDto[];
  profileVideo?: string | null;
  raidEquipped?: boolean;
  raidHp?: number;
  raidMaxHp?: number;
  charmed?: boolean;
  originRaiderId?: string;
  originProfileId?: string;
  originVariantId?: string;
  originLevel?: number;
  scenes: SlaveSceneDto[];
  lustActs: LustActDto[];
  actions: DungeonAction[];
}
