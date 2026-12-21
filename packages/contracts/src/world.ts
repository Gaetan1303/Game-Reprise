import type { DungeonAction } from './rooms.js';

export interface WorldActionDto extends DungeonAction {
  minutes?: number;
  description?: string;
  cost?: string;
}

export interface WorldPlaceDto {
  id: string;
  name: string;
  kind: string;
  description: string;
  image?: string;
  x: number;
  y: number;
  status: 'unknown' | 'discovered' | 'accessible' | 'locked' | 'visited' | 'temporary';
  danger: number;
  objective?: string;
  action?: WorldActionDto;
}

export interface QuestEntryDto {
  id: string;
  type: 'Principale' | 'Secondaire' | 'Contrat' | 'Enquête' | 'Découverte';
  title: string;
  status: string;
  done: boolean;
  objectives: { text: string; done: boolean }[];
  reward?: string;
  /** Commanditaire du contrat (nom du PNJ). */
  giver?: string;
  /** Conseil du journal de quêtes. */
  hint?: string;
}

export interface WorldDto {
  position: string;
  location: string;
  hour: string;
  phase: string;
  district: string | null;
  revision: number;
  places: WorldPlaceDto[];
  routes: { from: string; to: string }[];
  actions: WorldActionDto[];
  exitAction?: WorldActionDto;
  guild: {
    status: string;
    rank: string;
    renown: number;
    /** Prochain rang et renommée requise ; `null` au rang maximal. */
    nextRank: { title: string; renown: number } | null;
    counter?: {
      contractId: string;
      title: string;
      lines: { speaker: string; text: string }[];
      actions: WorldActionDto[];
    };
    counterReply?: string;
    pendingTurnIn: boolean;
    receptionistAbsent: boolean;
    actions: WorldActionDto[];
  };
  journal: QuestEntryDto[];
  travel: { title: string; text: string; choices: WorldActionDto[] } | null;
}
