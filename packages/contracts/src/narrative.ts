/** DTO publics du moteur narratif ; aucun état interne ou secret n’est exposé. */

export type NarrativeInstanceStatusDto = 'active' | 'waiting' | 'completed' | 'failed' | 'abandoned';

export interface NarrativeChoiceViewDto {
  id: string;
  label: string;
  minutes: number;
  enabled: boolean;
}

export interface NarrativeWaitViewDto {
  eventType: string;
  deadline: number | null;
}

export interface NarrativeInstanceDto {
  instanceId: string;
  revision: number;
  status: NarrativeInstanceStatusDto;
  mode: string;
  presentation: string | null;
  choices: NarrativeChoiceViewDto[];
  waiting: NarrativeWaitViewDto | null;
  canAdvance: boolean;
  canChoose: boolean;
  canInterrupt: boolean;
  canResume: boolean;
  checkpointId: string | null;
}
