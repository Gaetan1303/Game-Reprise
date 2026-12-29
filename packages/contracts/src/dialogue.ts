
/** DTO de session de dialogue Visual Novel (léger : pas de donjon entier). */

export type DialogueStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';

export type SocialContextTypeDto = 'PUBLIC' | 'SEMI_PRIVATE' | 'PRIVATE';

export interface DialoguePortraitDto {
  characterId: string;
  name: string;
  title: string;
  portrait: string | null;
  status?: { stage: string; hypnoActive: boolean; geassed: boolean; attachment: number; convoitise: number };
}

export interface DialogueRelationViewDto {
  familiarity: number;
  trust: number;
  affinity: number;
  suspicion: number;
  suspicionLabel: string;
  encounterCount: number;
  topics: string[];
}

export interface DialogueActionDto {
  id: string;
  label: string;
  category: string;
  cost: string;
  minutes: number;
  chance: number | null;
  enabled: boolean;
  disabledReason: string;
  requiresConfirmation: boolean;
}

export interface DialogueHistoryEntryDto {
  id: string;
  speaker: string;
  text: string;
  day: number;
  minute: number;
}

export interface DialoguePresentationDto {
  revision: number;
  speaker: string;
  text: string;
}

export interface DialogueDto extends DialoguePresentationDto {
  dialogueId: string;
  status: DialogueStatus;
  locationId: string;
  locationName: string;
  background?: string;
  context: { type: SocialContextTypeDto; label: string; witnesses: number };
  you: DialoguePortraitDto;
  target: DialoguePortraitDto;
  relation: DialogueRelationViewDto;
  history: DialogueHistoryEntryDto[];
  actions: DialogueActionDto[];
  line: string;
  resources?: { gold: string; coherence: number; mana: number };
  quest?: {
    id: 'tsunade-debt';
    chapter: number;
    nodeId: string;
    objective: string;
    secretQuest?: { id: 'la-voie-du-peche-avarice'; status: 'active' | 'completed'; nodeId: string } | null;
    minutesRemaining: number;
    clues: { id: string; label: string }[];
    tokens: number;
    game: 'blackjack' | 'dice' | null;
    playerCards: number[];
    dealerCards: number[] | null;
    result: 'win' | 'loss' | 'push' | null;
  };
}

export interface DialogueActionResultDto {
  dialogue: DialogueDto;
  line: string;
  actionScene?: { image: string; label: string; animation: 'geass' | 'lust' };
}
