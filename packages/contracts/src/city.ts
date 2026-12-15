/** City DTOs: serializable projections with no hidden state. */

import type { DungeonAction } from './rooms.js';

export type CityModeDto = 'independent' | 'conquest-ready' | 'governed' | 'contested';

export type CityStageDto =
  | 'healthy'
  | 'whispers'
  | 'influence'
  | 'unstable'
  | 'collapse'
  | 'ready';

export type CityRelationshipStatusDto =
  | 'unknown'
  | 'acquaintance'
  | 'ally'
  | 'partner'
  | 'hostile'
  | 'declined';

export interface CityActionControlDto extends DungeonAction {
  cost?: string;
}

export interface CityEventChoiceDto {
  id: string;
  label: string;
  enabled: boolean;
  disabledReason?: string;
  cost?: string;
  action: DungeonAction;
  outcome?: string;
}

export interface CityEventDto {
  id: string;
  eventId: string;
  title: string;
  text: string;
  outcome?: string;
  portrait?: string | null;
  choices: CityEventChoiceDto[];
}

export interface CityDossierDto {
  id: string;
  kind: 'character' | 'enemy';
  targetId: string;
  name: string;
  title: string;
  description: string;
  discoveredDay: number;
  relationship?: { trust: number; affinity: number; suspicion: number } | null;
  lastLocation?: string | null;
  adventureStatus: 'active' | 'completed' | 'declined' | 'abandoned' | null;
  action?: DungeonAction;
}

export interface CityAdventureChoiceDto {
  id: string;
  label: string;
  enabled: boolean;
  disabledReason?: string;
  cost?: string;
  action: DungeonAction;
}

export interface CityAdventureDto {
  adventureId: string;
  characterId: string;
  name: string;
  title: string;
  status: 'active' | 'completed' | 'declined' | 'abandoned';
  node: {
    id: string;
    text: string;
    choices: CityAdventureChoiceDto[];
  } | null;
}

export interface CityGovernanceDto {
  legitimacy: number;
  resistance: number;
  stability: number;
  directives: CityActionControlDto[];
}

export interface CityLogDto {
  id: string;
  day: number;
  minute: string;
  message: string;
}

export interface CityDto {
  revision: number;
  day: number;
  clock: {
    minute: string;
    remaining: string;
    closed: boolean;
  };
  indicators: {
    chaos: number;
    defense: number;
    religion: number;
    infamy: number;
    stability: number;
  };
  stage: CityStageDto;
  mode: CityModeDto;
  seeds: {
    active: number;
    dormant: number;
    capacity: number;
    plantedToday: number;
  };
  actions: CityActionControlDto[];
  dossiers: CityDossierDto[];
  pendingEvent: CityEventDto | null;
  adventures: CityAdventureDto[];
  governance: CityGovernanceDto | null;
  dailyForecast: {
    production: number;
    resistance: number;
    net: number;
  };
  recentEvents: CityLogDto[];
}
