/**
 * Types fondamentaux du moteur narratif générique.
 * Référence : NARRATIVE.md section 5.
 */

export type NarrativeStatus = 'active' | 'waiting' | 'completed' | 'failed' | 'abandoned';

export type Scalar = string | number | boolean | null;

export type RefKind = 'person' | 'location' | 'faction' | 'item';

export interface Ref {
  kind: RefKind;
  id: string;
}

export type Condition =
  | { op: 'all' | 'any'; args: Condition[] }
  | { op: 'not'; arg: Condition }
  | { op: 'predicate'; id: string; args: Record<string, Scalar> };

export interface Effect {
  id: string;
  args: Record<string, Scalar>;
  key: string;
}

export interface Transition {
  to: string;
  when?: Condition;
  effects?: Effect[];
}

export type ChoiceVisibility = 'explicit' | 'hint' | 'hidden';

export interface Choice {
  id: string;
  label: string;
  visibleWhen?: Condition;
  enabledWhen?: Condition;
  visibility: ChoiceVisibility;
  transition: Transition;
  minutes?: number;
}

export type NodeKind =
  | 'dialogue'
  | 'narration'
  | 'cinematic'
  | 'choice'
  | 'condition'
  | 'skill-check'
  | 'combat'
  | 'minigame'
  | 'travel'
  | 'wait'
  | 'objective'
  | 'event'
  | 'checkpoint'
  | 'reward'
  | 'subgraph'
  | 'ending';

export interface Node {
  id: string;
  kind: NodeKind;
  transitions: Transition[];
  choices?: Choice[];
  presentation?: string;
  config?: Record<string, unknown>;
}

export type RepeatPolicy = 'once' | 'repeatable' | 'cooldown';

export interface ScenarioDefinition {
  id: string;
  version: number;
  /** Titre public utilisé par le journal ; l’ID reste le repli. */
  title?: string;
  entry: string;
  nodes: Record<string, Node>;
  graphs?: Record<string, SubgraphDefinition>;
  repeat: RepeatPolicy;
  variables: Record<string, Scalar>;
  participants: Record<string, Ref>;
}

export type DeadlinePolicy = 'continue' | 'fail' | 'abandon';

export interface WaitState {
  eventType: string;
  correlationId: string;
  deadline?: number;
  priority?: number;
  onDeadline?: DeadlinePolicy;
}

export interface StackFrame {
  graphId: string;
  returnNode: string;
  variables?: Record<string, Scalar>;
}

export interface SubgraphDefinition {
  entry: string;
  nodes: Record<string, Node>;
  variables?: Record<string, Scalar>;
}

export interface NarrativeInstance {
  id: string;
  scenarioId: string;
  scenarioVersion: number;
  graphId?: string;
  revision: number;
  status: NarrativeStatus;
  nodeId: string;
  visit: number;
  variables: Record<string, Scalar>;
  bindings: Record<string, Ref>;
  stack: StackFrame[];
  wait: WaitState | null;
  checkpointId: string | null;
  /** Activité métier corrélée (casino, combat...) ; jamais exposée dans le DTO joueur. */
  activity?: unknown;
  createdAt: number;
  updatedAt: number;
}

export interface NarrativeCheckpoint {
  id: string;
  instanceId: string;
  nodeId: string;
  graphId?: string;
  visit: number;
  revision: number;
  stack: StackFrame[];
  wait: WaitState | null;
  presentationCursor: number;
  createdAt: number;
  manual: boolean;
}

/** Événement de domaine pour le bus narratif (section 8). */
export interface DomainEvent<T = unknown> {
  id: string;
  type: string;
  schemaVersion: number;
  minute: number;
  sequence: number;
  correlationId: string;
  causationId?: string;
  payload: T;
}

export interface NarrativeCommandReceipt {
  requestId: string;
  fingerprint: string;
  instanceId: string;
}

export type NarrativeMemoryVisibility = 'public' | 'player' | 'private';

export interface NarrativeMemoryFact {
  key: string;
  value: Scalar;
  confirmed: boolean;
}

export interface NarrativeMemoryEntry {
  id: string;
  type: string;
  subject: string;
  participants: string[];
  source: { eventId?: string; instanceId?: string };
  minute: number;
  importance: number;
  visibility: NarrativeMemoryVisibility;
  facts: NarrativeMemoryFact[];
}

export interface NarrativeAutonomousReceipt {
  templateId: string;
  lastEventId: string;
  lastMinute: number;
  count: number;
}

export type AutonomousCondition =
  | { op: 'all' | 'any'; args: AutonomousCondition[] }
  | { op: 'not'; arg: AutonomousCondition }
  | { op: 'event'; types: string[] }
  | { op: 'memory'; type?: string; subject?: string; confirmed?: boolean }
  | { op: 'minute'; gte?: number; lt?: number };

export type AutonomousBinding =
  | { op: 'literal'; value: Scalar }
  | { op: 'minute' }
  | { op: 'event'; path: string }
  | { op: 'memory'; type: string; subject: string; fact: string; confirmed?: boolean };

export interface AutonomousEventTemplate {
  id: string;
  version: number;
  eventType: string;
  correlationId: string;
  priority?: number;
  enabled?: boolean;
  when?: AutonomousCondition;
  bindings?: Record<string, AutonomousBinding>;
  cooldownMinutes?: number;
  maxRepeats?: number;
}

/** Bloc narratif autonome, versionné dans la sauvegarde du jeu. */
export interface NarrativeRuntimeState {
  version: 1;
  instances: NarrativeInstance[];
  checkpoints: NarrativeCheckpoint[];
  events: DomainEvent[];
  effectReceipts: string[];
  eventReceipts: string[];
  commandReceipts: NarrativeCommandReceipt[];
  memory: NarrativeMemoryEntry[];
  memorySequence: number;
  autonomousReceipts: NarrativeAutonomousReceipt[];
  instanceCounter: number;
  checkpointCounter: number;
  eventSequence: number;
  lastMinute: number;
}

/** Types d'événements du catalogue initial (section 8). */
export const DOMAIN_EVENT_TYPES = [
  'COMBAT_STARTED',
  'COMBAT_FINISHED',
  'COMBAT_RESOLVED',
  'PERSON_DIED',
  'PERSON_STATUS_CHANGED',
  'PERSON_RECRUITED',
  'PACT_CONCLUDED',
  'PACT_BROKEN',
  'LOCATION_ENTERED',
  'ITEM_ACQUIRED',
  'TIME_ADVANCED',
  'MISSION_COMPLETED',
  'RELATION_CHANGED',
  'HERO_LEVEL_CHANGED',
  'DUNGEON_ATTACKED',
  'ACTIVITY_RESOLVED',
  'NARRATIVE_RUMOR_SPREAD',
  'NARRATIVE_APPOINTMENT',
  'NARRATIVE_REVELATION',
] as const;

export type DomainEventType = (typeof DOMAIN_EVENT_TYPES)[number];

/** Limites de sécurité (section 6). */
export const NARRATIVE_LIMITS = {
  maxAutomaticTransitions: 128,
  maxSubgraphDepth: 16,
  maxEventCascade: 64,
  maxEventHistory: 512,
  maxEffectReceipts: 2048,
  maxCommandReceipts: 256,
  maxMemoryEntries: 512,
  maxCheckpoints: 256,
} as const;
