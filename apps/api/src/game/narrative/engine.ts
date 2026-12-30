import type {
  ScenarioDefinition,
  NarrativeInstance,
  Condition,
  Effect,
  Transition,
  Choice,
  Node,
  Scalar,
  Ref,
  DomainEvent,
  WaitState,
  SubgraphDefinition,
} from './types.js';
import { NARRATIVE_LIMITS } from './types.js';
import { getScenario } from './registry.js';
import { assertValidScenario } from './validation.js';
import * as state from './state.js';

/**
 * Moteur narratif déterministe.
 * Exécute les graphes de scénario de manière transactionnelle,
 * avec transitions automatiques bornées et gestion des attentes.
 * Référence : NARRATIVE.md sections 6, 7 et 8.
 *
 * Le moteur ne dépend pas directement de GameState : les adaptations
 * métiers passent par des adaptateurs enregistrés (lot 2).
 */

/** Contexte d'évaluation passé aux adaptateurs de predicates/effects. */
export interface EvaluationContext {
  instance: NarrativeInstance;
  definition: ScenarioDefinition;
  minute: number;
}

export type NarrativeGraph = SubgraphDefinition & { id: string };

export function getCurrentGraph(definition: ScenarioDefinition, instance: NarrativeInstance): NarrativeGraph {
  const graphId = instance.graphId ?? definition.id;
  if (graphId === definition.id) {
    return { id: definition.id, entry: definition.entry, nodes: definition.nodes, variables: definition.variables };
  }
  const graph = definition.graphs?.[graphId];
  if (!graph) throw new Error(`Graphe narratif inconnu : "${graphId}".`);
  return { id: graphId, ...graph };
}

export function getCurrentNode(definition: ScenarioDefinition, instance: NarrativeInstance): Node {
  const graph = getCurrentGraph(definition, instance);
  const node = graph.nodes[instance.nodeId];
  if (!node) throw new Error(`Nœud narratif inconnu : "${instance.nodeId}" dans "${graph.id}".`);
  return node;
}

/** Adaptateur pour résoudre un prédicat de condition. */
export interface PredicateAdapter {
  (ctx: EvaluationContext, id: string, args: Record<string, Scalar>): boolean;
}

/** Adaptateur pour exécuter un effet. Un objet peut rediriger la transition métier. */
export interface EffectOutcome {
  nodeId?: string;
  status?: NarrativeInstance['status'];
  wait?: WaitState | null;
}

export interface EffectAdapter {
  (ctx: EvaluationContext, effect: Effect): boolean | EffectOutcome;
}

/** Adaptateur pour les nœuds à effet de bord (combat, minigame, travel, etc.). */
export interface NodeAdapter {
  (ctx: EvaluationContext, node: Node): NodeAdapterResult;
}

export type NodeAdapterResult =
  | { type: 'continue'; nodeId?: string }
  | { type: 'wait'; wait: WaitState }
  | { type: 'error'; message: string };

interface Adapters {
  predicates: Map<string, PredicateAdapter>;
  effects: Map<string, EffectAdapter>;
  nodeHandlers: Map<string, NodeAdapter>;
}

const adapters: Adapters = {
  predicates: new Map(),
  effects: new Map(),
  nodeHandlers: new Map(),
};

export function registerPredicate(id: string, adapter: PredicateAdapter): void {
  adapters.predicates.set(id, adapter);
}

export function registerEffect(id: string, adapter: EffectAdapter): void {
  adapters.effects.set(id, adapter);
}

export function registerNodeHandler(kind: string, adapter: NodeAdapter): void {
  adapters.nodeHandlers.set(kind, adapter);
}

export function clearAdapters(): void {
  adapters.predicates.clear();
  adapters.effects.clear();
  adapters.nodeHandlers.clear();
}

/** Évalue une condition de manière pure et déterministe. */
export function evaluateCondition(
  condition: Condition,
  ctx: EvaluationContext,
): boolean {
  switch (condition.op) {
    case 'all':
      return condition.args.every((c) => evaluateCondition(c, ctx));
    case 'any':
      return condition.args.some((c) => evaluateCondition(c, ctx));
    case 'not':
      return !evaluateCondition(condition.arg, ctx);
    case 'predicate': {
      const adapter = adapters.predicates.get(condition.id);
      if (!adapter) {
        throw new Error(`Prédicat non enregistré : "${condition.id}".`);
      }
      return adapter(ctx, condition.id, condition.args);
    }
  }
}

/** Détermine si une transition est disponible (condition respectée). */
export function resolveTransition(
  transitions: Transition[],
  ctx: EvaluationContext,
): Transition | undefined {
  for (const t of transitions) {
    if (!t.when) return t;
    if (evaluateCondition(t.when, ctx)) return t;
  }
  return undefined;
}

/** Filtre les choix visibles pour le joueur. */
export function visibleChoices(
  node: Node,
  ctx: EvaluationContext,
): Choice[] {
  if (!node.choices) return [];
  return node.choices.filter((c) => {
    if (c.visibility === 'hidden') return false;
    if (c.visibleWhen && !evaluateCondition(c.visibleWhen, ctx)) return false;
    return true;
  });
}

/** Vérifie si un choix est activable. */
export function isChoiceEnabled(choice: Choice, ctx: EvaluationContext): boolean {
  if (!choice.enabledWhen) return true;
  return evaluateCondition(choice.enabledWhen, ctx);
}

export class NarrativeEngineError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly instanceId?: string,
  ) {
    super(message);
    this.name = 'NarrativeEngineError';
  }
}

function buildContext(instance: NarrativeInstance, definition: ScenarioDefinition, minute: number): EvaluationContext {
  return { instance, definition, minute };
}

function applyEffects(effects: Effect[], ctx: EvaluationContext): EffectOutcome {
  const outcome: EffectOutcome = {};
  for (const effect of effects) {
    const receiptKey = effect.key.startsWith('unique:')
      ? effect.key
      : `${ctx.instance.id}:${ctx.definition.version}:${ctx.instance.nodeId}:${ctx.instance.visit}:${effect.id}`;
    if (state.hasEffectReceipt(receiptKey)) continue;
    const adapter = adapters.effects.get(effect.id);
    if (!adapter) {
      throw new NarrativeEngineError(
        `Effet non enregistré : "${effect.id}" (nœud ${ctx.instance.nodeId}).`,
        'EFFECT_NOT_REGISTERED',
        ctx.instance.id,
      );
    }
    const result = adapter(ctx, effect);
    if (result === false || result === null || result === undefined) {
      throw new NarrativeEngineError(
        `Effet "${effect.id}" a échoué (nœud ${ctx.instance.nodeId}).`,
        'EFFECT_FAILED',
        ctx.instance.id,
      );
    }
    if (typeof result === 'object') Object.assign(outcome, result);
    state.recordEffectReceipt(receiptKey);
  }
  return outcome;
}

function builtInWait(node: Node, ctx: EvaluationContext): NodeAdapterResult | null {
  if (node.kind !== 'wait') return null;
  const eventType = typeof node.config?.eventType === 'string' ? node.config.eventType : '';
  const correlationId = typeof node.config?.correlationId === 'string' ? node.config.correlationId : '';
  if (!eventType || !correlationId) return { type: 'error', message: `Attente narrative incomplète : ${node.id}.` };
  const offset = typeof node.config?.offset === 'number' ? node.config.offset : undefined;
  const configuredDeadline = typeof node.config?.deadline === 'number' ? node.config.deadline : undefined;
  const priority = typeof node.config?.priority === 'number' ? node.config.priority : undefined;
  const requestedPolicy = node.config?.onDeadline;
  const onDeadline = requestedPolicy === 'fail' || requestedPolicy === 'abandon' ? requestedPolicy : 'continue';
  const wait: WaitState = {
    eventType,
    correlationId,
    ...(offset !== undefined || configuredDeadline !== undefined
      ? { deadline: configuredDeadline ?? ctx.minute + (offset ?? 0) }
      : {}),
    ...(priority !== undefined ? { priority } : {}),
    onDeadline,
  };
  return { type: 'wait', wait };
}

function handleSpecialNode(node: Node, ctx: EvaluationContext): NodeAdapterResult | null {
  const handler = adapters.nodeHandlers.get(node.kind);
  if (handler) return handler(ctx, node);
  return builtInWait(node, ctx);
}

function enterSubgraph(instance: NarrativeInstance, definition: ScenarioDefinition, node: Node): void {
  const graphId = node.config?.graphId;
  if (typeof graphId !== 'string' || !definition.graphs?.[graphId]) {
    throw new NarrativeEngineError(`Sous-graphe inconnu : "${String(graphId)}".`, 'SUBGRAPH_NOT_FOUND', instance.id);
  }
  if (instance.stack.length >= NARRATIVE_LIMITS.maxSubgraphDepth) {
    throw new NarrativeEngineError(
      `Profondeur de sous-graphes dépassée (${NARRATIVE_LIMITS.maxSubgraphDepth}).`,
      'SUBGRAPH_DEPTH_EXCEEDED',
      instance.id,
    );
  }
  const args = node.config?.args;
  if (args !== undefined && (typeof args !== 'object' || args === null || Array.isArray(args))) {
    throw new NarrativeEngineError('Paramètres de sous-graphe invalides.', 'SUBGRAPH_ARGS_INVALID', instance.id);
  }
  const parent = getCurrentGraph(definition, instance);
  const graph = definition.graphs[graphId];
  instance.stack.push({
    graphId: parent.id,
    returnNode: node.id,
    variables: structuredClone(instance.variables),
  });
  instance.graphId = graphId;
  instance.nodeId = graph.entry;
  instance.variables = { ...(graph.variables ?? {}), ...(args as Record<string, Scalar> | undefined) };
  instance.visit += 1;
}

function returnFromSubgraph(
  instance: NarrativeInstance,
  definition: ScenarioDefinition,
  minute: number,
): EffectOutcome {
  const frame = instance.stack.pop();
  if (!frame) {
    throw new NarrativeEngineError('Retour de sous-graphe sans cadre.', 'SUBGRAPH_RETURN_MISSING', instance.id);
  }
  instance.graphId = frame.graphId;
  instance.nodeId = frame.returnNode;
  if (frame.variables) instance.variables = structuredClone(frame.variables);
  const callNode = getCurrentNode(definition, instance);
  const transition = resolveTransition(callNode.transitions, buildContext(instance, definition, minute));
  if (!transition) {
    throw new NarrativeEngineError(
      `Aucune transition de retour depuis le nœud "${callNode.id}".`,
      'NO_TRANSITION',
      instance.id,
    );
  }
  const outcome = transition.effects && transition.effects.length > 0
    ? applyEffects(transition.effects, buildContext(instance, definition, minute))
    : {};
  instance.nodeId = outcome.nodeId ?? transition.to;
  instance.visit += 1;
  return outcome;
}

/**
 * Draine les transitions automatiques bornées.
 * Retourne le nœud stabilisé ou lance une erreur si la limite est dépassée.
 */
function drainAutomaticTransitions(
  instance: NarrativeInstance,
  definition: ScenarioDefinition,
  minute: number,
): { node: Node; wait: WaitState | null } {
  const ctx = buildContext(instance, definition, minute);
  let steps = 0;
  let currentNode = getCurrentGraph(definition, instance).nodes[instance.nodeId];

  if (!currentNode) {
    throw new NarrativeEngineError(
      `Nœud inconnu : "${instance.nodeId}" dans le scénario "${definition.id}".`,
      'NODE_NOT_FOUND',
      instance.id,
    );
  }

  while (true) {
    steps += 1;
    if (steps > NARRATIVE_LIMITS.maxAutomaticTransitions) {
      throw new NarrativeEngineError(
        `Limite de transitions automatiques dépassée (${NARRATIVE_LIMITS.maxAutomaticTransitions}) dans le scénario "${definition.id}".`,
        'TOO_MANY_AUTOMATIC_TRANSITIONS',
        instance.id,
      );
    }

    if (currentNode.kind === 'subgraph') {
      enterSubgraph(instance, definition, currentNode);
      currentNode = getCurrentGraph(definition, instance).nodes[instance.nodeId];
      if (!currentNode) {
        throw new NarrativeEngineError('Nœud d’entrée de sous-graphe inconnu.', 'NODE_NOT_FOUND', instance.id);
      }
      continue;
    }

    if (currentNode.kind === 'checkpoint') {
      const receiptKey = `checkpoint:${instance.id}:${currentNode.id}:${instance.visit}`;
      if (!state.hasEffectReceipt(receiptKey)) {
        const checkpointId = state.generateCheckpointId(instance.id);
        state.saveCheckpoint({
          id: checkpointId,
          instanceId: instance.id,
          nodeId: instance.nodeId,
          graphId: instance.graphId ?? definition.id,
          visit: instance.visit,
          revision: instance.revision,
          stack: structuredClone(instance.stack),
          wait: instance.wait ? { ...instance.wait } : null,
          presentationCursor: 0,
          createdAt: ctx.minute,
          manual: false,
        });
        state.recordEffectReceipt(receiptKey);
      }
    }

    // Nœuds avec handlers spéciaux (combat, minigame, travel, wait, event...)
    const special = handleSpecialNode(currentNode, ctx);
    if (special) {
      if (special.type === 'error') {
        throw new NarrativeEngineError(special.message, 'NODE_ADAPTER_ERROR', instance.id);
      }
      if (special.type === 'wait') {
        return { node: currentNode, wait: special.wait };
      }
      if (special.type === 'continue' && special.nodeId) {
        const nextNode = getCurrentGraph(definition, instance).nodes[special.nodeId];
        if (!nextNode) {
          throw new NarrativeEngineError(
            `Nœud inconnu : "${special.nodeId}" dans le scénario "${definition.id}".`,
            'NODE_NOT_FOUND',
            instance.id,
          );
        }
        instance.nodeId = special.nodeId;
        instance.visit += 1;
        currentNode = nextNode;
        continue;
      }
      // type 'continue' : on suit les transitions
    }

    // Nœuds terminaux
    if (currentNode.kind === 'ending') {
      if ((instance.graphId ?? definition.id) !== definition.id) {
        const outcome = returnFromSubgraph(instance, definition, minute);
        currentNode = getCurrentGraph(definition, instance).nodes[instance.nodeId];
        if (!currentNode) {
          throw new NarrativeEngineError('Nœud de retour de sous-graphe inconnu.', 'NODE_NOT_FOUND', instance.id);
        }
        if (outcome.status !== undefined) instance.status = outcome.status;
        if (outcome.wait !== undefined) instance.wait = outcome.wait;
        if (instance.wait !== null) return { node: currentNode, wait: instance.wait };
        continue;
      }
      const requestedStatus = currentNode.config?.status;
      instance.status = requestedStatus === 'failed' || requestedStatus === 'abandoned'
        ? requestedStatus
        : 'completed';
      return { node: currentNode, wait: null };
    }

    // Nœuds interactifs : on s'arrête et on attend le joueur
    if (currentNode.kind === 'choice' || currentNode.kind === 'dialogue' || currentNode.kind === 'narration' || currentNode.kind === 'cinematic') {
      return { node: currentNode, wait: null };
    }

    // Transition automatique
    const transition = resolveTransition(currentNode.transitions, ctx);
    if (!transition) {
      // Pas de transition disponible : on reste sur le nœud
      return { node: currentNode, wait: null };
    }

    const outcome = transition.effects && transition.effects.length > 0
      ? applyEffects(transition.effects, ctx)
      : {};
    const nextNodeId = outcome.nodeId ?? transition.to;
    const nextNode = getCurrentGraph(definition, instance).nodes[nextNodeId];
    if (!nextNode) {
      throw new NarrativeEngineError(
        `Transition vers nœud inconnu : "${nextNodeId}".`,
        'NODE_NOT_FOUND',
        instance.id,
      );
    }

    instance.nodeId = nextNodeId;
    instance.visit += 1;
    if (outcome.status !== undefined) instance.status = outcome.status;
    if (outcome.wait !== undefined) instance.wait = outcome.wait;
    if (instance.wait !== null) return { node: nextNode, wait: instance.wait };
    currentNode = nextNode;
  }
}

export interface StartResult {
  instance: NarrativeInstance;
  node: Node;
  wait: WaitState | null;
}

/** Démarre une nouvelle instance de scénario. */
export function startScenario(params: {
  scenarioId: string;
  minute: number;
  bindings?: Record<string, Ref>;
  variables?: Record<string, Scalar>;
}): StartResult {
  state.setNarrativeMinute(params.minute);
  const definition = getScenario(params.scenarioId);
  if (!definition) {
    throw new NarrativeEngineError(
      `Scénario inconnu : "${params.scenarioId}".`,
      'SCENARIO_NOT_FOUND',
    );
  }
  assertValidScenario(definition);

  const instanceId = state.generateInstanceId(params.scenarioId);
  const instance = state.createInstance({
    id: instanceId,
    scenarioId: definition.id,
    scenarioVersion: definition.version,
    nodeId: definition.entry,
    graphId: definition.id,
    variables: { ...definition.variables, ...params.variables },
    bindings: { ...definition.participants, ...params.bindings },
    createdAt: params.minute,
  });

  const { node, wait } = drainAutomaticTransitions(instance, definition, params.minute);

  if (wait) state.setInstanceWait(instance.id, wait);
  state.incrementRevision(instance.id);
  state.saveInstance(instance);

  return { instance, node, wait };
}

export interface AdvanceResult {
  instance: NarrativeInstance;
  node: Node;
  wait: WaitState | null;
}

/** Fait avancer une instance (nœud dialogue/narration → suivant). */
export function advance(params: {
  instanceId: string;
  revision: number;
  minute: number;
}): AdvanceResult {
  state.setNarrativeMinute(params.minute);
  const instance = state.getInstanceOrThrow(params.instanceId);
  if (instance.revision !== params.revision) {
    throw new NarrativeEngineError(
      `Révision obsolète : attendue ${params.revision}, actuelle ${instance.revision}.`,
      'STALE_REVISION',
      instance.id,
    );
  }
  if (instance.status !== 'active') {
    throw new NarrativeEngineError(
      `Instance non active (statut : ${instance.status}).`,
      'INSTANCE_NOT_ACTIVE',
      instance.id,
    );
  }
  if (instance.wait) {
    throw new NarrativeEngineError(
      `Instance en attente d'événement : ${instance.wait.eventType}.`,
      'INSTANCE_WAITING',
      instance.id,
    );
  }

  const definition = getScenario(instance.scenarioId, instance.scenarioVersion);
  if (!definition) {
    throw new NarrativeEngineError(
      `Définition de scénario introuvable : ${instance.scenarioId} v${instance.scenarioVersion}.`,
      'SCENARIO_NOT_FOUND',
      instance.id,
    );
  }

  const currentNode = getCurrentGraph(definition, instance).nodes[instance.nodeId];
  if (!currentNode) {
    throw new NarrativeEngineError(
      `Nœud inconnu : "${instance.nodeId}".`,
      'NODE_NOT_FOUND',
      instance.id,
    );
  }

  // Pour les nœuds interactifs, on suit la première transition inconditionnelle
  const transition = resolveTransition(currentNode.transitions, buildContext(instance, definition, params.minute));
  if (!transition) {
    throw new NarrativeEngineError(
      `Aucune transition disponible depuis le nœud "${instance.nodeId}".`,
      'NO_TRANSITION',
      instance.id,
    );
  }

  const ctx = buildContext(instance, definition, params.minute);
  const outcome = transition.effects ? applyEffects(transition.effects, ctx) : {};

  instance.nodeId = outcome.nodeId ?? transition.to;
  instance.visit += 1;
  if (outcome.status !== undefined) instance.status = outcome.status;
  if (outcome.wait !== undefined) instance.wait = outcome.wait;
  if (instance.wait !== null) {
    state.incrementRevision(instance.id);
    state.saveInstance(instance);
    return { instance, node: getCurrentNode(definition, instance), wait: instance.wait };
  }

  const drained = drainAutomaticTransitions(instance, definition, params.minute);
  if (drained.wait) state.setInstanceWait(instance.id, drained.wait);

  state.incrementRevision(instance.id);
  state.saveInstance(instance);

  return { instance, node: drained.node, wait: drained.wait };
}

export interface ChoiceResult {
  instance: NarrativeInstance;
  node: Node;
  wait: WaitState | null;
}

/** Soumet un choix du joueur. */
export function choose(params: {
  instanceId: string;
  revision: number;
  choiceId: string;
  minute: number;
}): ChoiceResult {
  state.setNarrativeMinute(params.minute);
  const instance = state.getInstanceOrThrow(params.instanceId);
  if (instance.revision !== params.revision) {
    throw new NarrativeEngineError(
      `Révision obsolète : attendue ${params.revision}, actuelle ${instance.revision}.`,
      'STALE_REVISION',
      instance.id,
    );
  }
  if (instance.status !== 'active') {
    throw new NarrativeEngineError(
      `Instance non active (statut : ${instance.status}).`,
      'INSTANCE_NOT_ACTIVE',
      instance.id,
    );
  }

  const definition = getScenario(instance.scenarioId, instance.scenarioVersion);
  if (!definition) {
    throw new NarrativeEngineError(
      `Définition introuvable : ${instance.scenarioId} v${instance.scenarioVersion}.`,
      'SCENARIO_NOT_FOUND',
      instance.id,
    );
  }

  const currentNode = getCurrentGraph(definition, instance).nodes[instance.nodeId];
  if (!currentNode || currentNode.kind !== 'choice' || !currentNode.choices) {
    throw new NarrativeEngineError(
      `Le nœud "${instance.nodeId}" n'est pas un nœud de choix.`,
      'NOT_A_CHOICE_NODE',
      instance.id,
    );
  }

  const choice = currentNode.choices.find((c) => c.id === params.choiceId);
  if (!choice) {
    throw new NarrativeEngineError(
      `Choix inconnu : "${params.choiceId}".',`,
      'CHOICE_NOT_FOUND',
      instance.id,
    );
  }

  const ctx = buildContext(instance, definition, params.minute);

  // Vérifie la visibilité
  if (choice.visibility === 'hidden') {
    throw new NarrativeEngineError('Choix masqué.', 'CHOICE_HIDDEN', instance.id);
  }
  if (choice.visibleWhen && !evaluateCondition(choice.visibleWhen, ctx)) {
    throw new NarrativeEngineError('Choix non visible dans ce contexte.', 'CHOICE_NOT_VISIBLE', instance.id);
  }
  if (!isChoiceEnabled(choice, ctx)) {
    throw new NarrativeEngineError('Choix non activable.', 'CHOICE_DISABLED', instance.id);
  }

  // Applique les effets de la transition du choix (une seule fois)
  const outcome = choice.transition.effects ? applyEffects(choice.transition.effects, ctx) : {};

  instance.nodeId = outcome.nodeId ?? choice.transition.to;
  instance.visit += 1;
  if (outcome.status !== undefined) instance.status = outcome.status;
  if (outcome.wait !== undefined) instance.wait = outcome.wait;
  if (instance.wait !== null) {
    state.incrementRevision(instance.id);
    state.saveInstance(instance);
    return { instance, node: getCurrentNode(definition, instance), wait: instance.wait };
  }

  const drained = drainAutomaticTransitions(instance, definition, params.minute);
  if (drained.wait) state.setInstanceWait(instance.id, drained.wait);

  state.incrementRevision(instance.id);
  state.saveInstance(instance);

  return { instance, node: drained.node, wait: drained.wait };
}

export interface ResumeResult {
  instance: NarrativeInstance;
  node: Node;
}

/** Reprend une instance en attente après réception d'un événement corrélé. */
export function resumeWithEvent(params: {
  instanceId: string;
  revision: number;
  event: DomainEvent;
  minute: number;
}): ResumeResult {
  state.setNarrativeMinute(params.minute);
  const instance = state.getInstanceOrThrow(params.instanceId);
  if (instance.revision !== params.revision) {
    throw new NarrativeEngineError(
      `Révision obsolète.`,
      'STALE_REVISION',
      instance.id,
    );
  }
  if (!instance.wait) {
    throw new NarrativeEngineError(
      `Instance non en attente.`,
      'NOT_WAITING',
      instance.id,
    );
  }
  // Corrélation exacte : type ET correlationId doivent correspondre
  if (instance.wait.eventType !== params.event.type || instance.wait.correlationId !== params.event.correlationId) {
    throw new NarrativeEngineError(
      `Événement non corrélé : attendus ${instance.wait.eventType}/${instance.wait.correlationId}, reçu ${params.event.type}/${params.event.correlationId}.`,
      'EVENT_NOT_CORRELATED',
      instance.id,
    );
  }

  const definition = getScenario(instance.scenarioId, instance.scenarioVersion);
  if (!definition) {
    throw new NarrativeEngineError('Définition introuvable.', 'SCENARIO_NOT_FOUND', instance.id);
  }

  state.setInstanceWait(instance.id, null);
  instance.nodeId = getCurrentNode(definition, instance).transitions[0]?.to ?? instance.nodeId;
  instance.visit += 1;

  const drained = drainAutomaticTransitions(instance, definition, params.minute);
  if (drained.wait) state.setInstanceWait(instance.id, drained.wait);

  state.incrementRevision(instance.id);
  state.saveInstance(instance);

  return { instance, node: drained.node };
}

/** Interruption douce : passe l'instance en attente sans perdre la progression. */
export function interrupt(params: { instanceId: string; revision: number }): NarrativeInstance {
  const instance = state.getInstanceOrThrow(params.instanceId);
  if (instance.revision !== params.revision) {
    throw new NarrativeEngineError('Révision obsolète.', 'STALE_REVISION', instance.id);
  }
  if (instance.status === 'active') {
    instance.status = 'waiting';
    state.incrementRevision(instance.id);
    state.saveInstance(instance);
  }
  return instance;
}

/** Reprise après interruption. */
export function resume(params: { instanceId: string; revision: number }): NarrativeInstance {
  const instance = state.getInstanceOrThrow(params.instanceId);
  if (instance.revision !== params.revision) {
    throw new NarrativeEngineError('Révision obsolète.', 'STALE_REVISION', instance.id);
  }
  if (instance.status === 'waiting' && !instance.wait) {
    instance.status = 'active';
    state.incrementRevision(instance.id);
    state.saveInstance(instance);
  }
  return instance;
}

/** Abandon définitif d'une instance. */
export function abandon(params: { instanceId: string; revision: number }): NarrativeInstance {
  const instance = state.getInstanceOrThrow(params.instanceId);
  if (instance.revision !== params.revision) {
    throw new NarrativeEngineError('Révision obsolète.', 'STALE_REVISION', instance.id);
  }
  instance.status = 'abandoned';
  state.incrementRevision(instance.id);
  state.saveInstance(instance);
  return instance;
}

/** Crée un checkpoint manuel de l'instance. */
export function createCheckpoint(params: {
  instanceId: string;
  revision: number;
  minute: number;
  manual?: boolean;
}): { instance: NarrativeInstance; checkpointId: string } {
  state.setNarrativeMinute(params.minute);
  const instance = state.getInstanceOrThrow(params.instanceId);
  if (instance.revision !== params.revision) {
    throw new NarrativeEngineError('Révision obsolète.', 'STALE_REVISION', instance.id);
  }
  const checkpointId = state.generateCheckpointId(instance.id);
  state.saveCheckpoint({
    id: checkpointId,
    instanceId: instance.id,
    nodeId: instance.nodeId,
    graphId: instance.graphId ?? instance.scenarioId,
    visit: instance.visit,
    revision: instance.revision,
    stack: [...instance.stack],
    wait: instance.wait ? { ...instance.wait } : null,
    presentationCursor: 0,
    createdAt: params.minute,
    manual: params.manual ?? false,
  });
  state.incrementRevision(instance.id);
  state.saveInstance(instance);
  return { instance, checkpointId };
}
