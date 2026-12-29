import type {
  ScenarioDefinition,
  Node,
  Transition,
  Condition,
  Choice,
  Effect,
  NodeKind,
} from './types.js';
import { NARRATIVE_LIMITS } from './types.js';

/**
 * Validateur de scénarios narratifs.
 * Refuse les références invalides, IDs dupliqués, cycles automatiques,
 * nœuds inconnus. Aucun nœud ne doit être ignoré silencieusement.
 * Référence : NARRATIVE.md sections 6 et 18 (test N02).
 */

const NODE_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  'dialogue',
  'narration',
  'cinematic',
  'choice',
  'condition',
  'skill-check',
  'combat',
  'minigame',
  'travel',
  'wait',
  'objective',
  'event',
  'checkpoint',
  'reward',
  'subgraph',
  'ending',
]);

/** Types de nœuds dont les transitions sont automatiques (pas d'interaction joueur). */
const AUTOMATIC_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  'condition',
  'checkpoint',
  'reward',
  'event',
  'objective',
]);

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

function isScalar(v: unknown): v is string | number | boolean | null {
  return v === null || ['string', 'number', 'boolean'].includes(typeof v);
}

function validateScalarRecord(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    issues.push({ path, message: 'Doit être un objet de scalaires.' });
    return;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (!isScalar(v)) {
      issues.push({ path: `${path}.${k}`, message: 'Valeur non scalaire (string|number|boolean|null).' });
    }
  }
}

function validateCondition(condition: Condition, path: string, issues: ValidationIssue[]): void {
  if (typeof condition !== 'object' || condition === null) {
    issues.push({ path, message: 'Condition doit être un objet.' });
    return;
  }
  if (!('op' in condition)) {
    issues.push({ path: `${path}.op`, message: 'Condition missing "op".' });
    return;
  }
  switch (condition.op) {
    case 'all':
    case 'any':
      if (!Array.isArray(condition.args) || condition.args.length === 0) {
        issues.push({ path: `${path}.args`, message: `op "${condition.op}" require un tableau non vide.` });
      } else {
        condition.args.forEach((c, i) => validateCondition(c, `${path}.args[${i}]`, issues));
      }
      break;
    case 'not':
      if (!condition.arg) {
        issues.push({ path: `${path}.arg`, message: 'op "not" require "arg".' });
      } else {
        validateCondition(condition.arg, `${path}.arg`, issues);
      }
      break;
    case 'predicate':
      if (typeof condition.id !== 'string' || condition.id.length === 0) {
        issues.push({ path: `${path}.id`, message: 'prédicat require un id non vide.' });
      }
      validateScalarRecord(condition.args, `${path}.args`, issues);
      break;
    default:
      issues.push({ path: `${path}.op`, message: 'Opérateur de condition inconnu.' });
  }
}

function validateEffect(effect: Effect, path: string, issues: ValidationIssue[]): void {
  if (typeof effect.id !== 'string' || effect.id.length === 0) {
    issues.push({ path: `${path}.id`, message: 'Effet require un id non vide.' });
  }
  if (typeof effect.key !== 'string' || effect.key.length === 0) {
    issues.push({ path: `${path}.key`, message: "Effet require une clé d'idempotence non vide." });
  }
  validateScalarRecord(effect.args, `${path}.args`, issues);
}

function validateTransition(
  transition: Transition,
  path: string,
  nodeIds: Set<string>,
  issues: ValidationIssue[],
): void {
  if (typeof transition.to !== 'string' || transition.to.length === 0) {
    issues.push({ path: `${path}.to`, message: 'Transition require une cible "to" non vide.' });
  } else if (!nodeIds.has(transition.to)) {
    issues.push({ path: `${path}.to`, message: `Cible de transition inconnue : "${transition.to}".` });
  }
  if (transition.when) validateCondition(transition.when, `${path}.when`, issues);
  if (transition.effects) {
    if (!Array.isArray(transition.effects)) {
      issues.push({ path: `${path}.effects`, message: 'effets doit être un tableau.' });
    } else {
      transition.effects.forEach((e, i) => validateEffect(e, `${path}.effects[${i}]`, issues));
    }
  }
}

function validateChoice(choice: Choice, path: string, nodeIds: Set<string>, issues: ValidationIssue[]): void {
  if (typeof choice.id !== 'string' || choice.id.length === 0) {
    issues.push({ path: `${path}.id`, message: 'Choix require un id non vide.' });
  }
  if (typeof choice.label !== 'string' || choice.label.length === 0) {
    issues.push({ path: `${path}.label`, message: 'Choix require un label non vide.' });
  }
  if (!['explicit', 'hint', 'hidden'].includes(choice.visibility)) {
    issues.push({ path: `${path}.visibility`, message: `Visibilité invalide : ${String(choice.visibility)}` });
  }
  if (choice.visibleWhen) validateCondition(choice.visibleWhen, `${path}.visibleWhen`, issues);
  if (choice.enabledWhen) validateCondition(choice.enabledWhen, `${path}.enabledWhen`, issues);
  if (choice.minutes !== undefined && (typeof choice.minutes !== 'number' || choice.minutes < 0)) {
    issues.push({ path: `${path}.minutes`, message: 'minutes doit être un nombre positif.' });
  }
  if (!choice.transition) {
    issues.push({ path, message: 'Choix require une transition.' });
  } else {
    validateTransition(choice.transition, `${path}.transition`, nodeIds, issues);
  }
}

function validateNode(
  node: Node,
  nodeId: string,
  nodeIds: Set<string>,
  issues: ValidationIssue[],
  graphIds: ReadonlySet<string>,
): void {
  const path = `nodes.${nodeId}`;
  if (node.id !== nodeId) {
    issues.push({ path: `${path}.id`, message: `ID de nœud incohérent : clé "${nodeId}" vs id "${node.id}".` });
  }
  if (!NODE_KINDS.has(node.kind)) {
    issues.push({ path: `${path}.kind`, message: `Type de nœud inconnu : "${String(node.kind)}".` });
  }
  if (!Array.isArray(node.transitions)) {
    issues.push({ path: `${path}.transitions`, message: 'transitions doit être un tableau.' });
  } else {
    node.transitions.forEach((t, i) => validateTransition(t, `${path}.transitions[${i}]`, nodeIds, issues));
  }
  if (node.choices) {
    if (!Array.isArray(node.choices)) {
      issues.push({ path: `${path}.choices`, message: 'choices doit être un tableau.' });
    } else {
      const choiceIds = new Set<string>();
      node.choices.forEach((c, i) => {
        if (choiceIds.has(c.id)) {
          issues.push({ path: `${path}.choices[${i}].id`, message: `ID de choix dupliqué : "${c.id}".` });
        }
        choiceIds.add(c.id);
        validateChoice(c, `${path}.choices[${i}]`, nodeIds, issues);
      });
    }
  }
  if (node.kind === 'choice' && (!node.choices || node.choices.length === 0)) {
    issues.push({ path: `${path}.choices`, message: 'Un nœud "choice" require au moins un choix.' });
  }
  if (node.kind === 'subgraph' && node.config === undefined) {
    issues.push({ path: `${path}.config`, message: 'Un nœud "subgraph" require une configuration.' });
  }
  if (node.config !== undefined) {
    if (typeof node.config !== 'object' || node.config === null || Array.isArray(node.config)) {
      issues.push({ path: `${path}.config`, message: 'config doit être un objet.' });
    } else if (node.kind === 'subgraph') {
      const graphId = node.config.graphId;
      if (typeof graphId !== 'string' || graphId.length === 0 || !graphIds.has(graphId)) {
        issues.push({ path: `${path}.config.graphId`, message: `Sous-graphe inconnu : "${String(graphId)}".` });
      }
      if (node.config.args !== undefined) validateScalarRecord(node.config.args, `${path}.config.args`, issues);
      if (node.transitions.length === 0) {
        issues.push({ path: `${path}.transitions`, message: 'Un nœud "subgraph" require une transition de retour.' });
      }
    }
  }
}

/**
 * Détecte les cycles automatiques : enchaînements de nœuds automatiques
 * sans interaction joueur ni attente. Interdits (section 6).
 */
function detectAutomaticCycles(
  definition: ScenarioDefinition,
  issues: ValidationIssue[],
): void {
  const nodes = definition.nodes;
  // Pour chaque nœud automatique, suit les transitions inconditionnelles
  // pour détecter un cycle purement automatique.
  for (const nodeId of Object.keys(nodes)) {
    const visited = new Set<string>();
    let current: string | undefined = nodeId;
    while (current !== undefined) {
      if (visited.has(current)) {
        issues.push({
          path: `nodes.${nodeId}`,
          message: `Cycle automatique détecté involving nœud "${current}".`,
        });
        break;
      }
      visited.add(current);
      const node: Node | undefined = nodes[current];
      if (!node) break;
      // Un nœud automatique sans condition sur ses transitions forme un cycle auto.
      if (!AUTOMATIC_KINDS.has(node.kind) && node.kind !== 'subgraph') break;
      // Suit la première transition inconditionnelle.
      const unconditional: Transition | undefined = node.transitions.find((transition: Transition) => !transition.when);
      if (!unconditional) break;
      current = unconditional.to;
    }
  }
}

export function validateScenario(definition: ScenarioDefinition): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (typeof definition.id !== 'string' || definition.id.length === 0) {
    issues.push({ path: 'id', message: 'Scénario require un id non vide.' });
  }
  if (typeof definition.version !== 'number' || definition.version < 1) {
    issues.push({ path: 'version', message: 'version doit être un entier ≥ 1.' });
  }
  if (definition.title !== undefined && (typeof definition.title !== 'string' || definition.title.length === 0)) {
    issues.push({ path: 'title', message: 'title doit être une chaîne non vide.' });
  }
  if (!['once', 'repeatable', 'cooldown'].includes(definition.repeat)) {
    issues.push({ path: 'repeat', message: `Politique de répétition invalide : ${String(definition.repeat)}` });
  }

  const nodeIds = new Set(Object.keys(definition.nodes ?? {}));
  const rawGraphs = definition.graphs;
  if (rawGraphs !== undefined && (typeof rawGraphs !== 'object' || rawGraphs === null || Array.isArray(rawGraphs))) {
    issues.push({ path: 'graphs', message: 'graphs doit être un objet.' });
  }
  const graphs = rawGraphs && typeof rawGraphs === 'object' && !Array.isArray(rawGraphs) ? rawGraphs : {};
  const graphIds = new Set(Object.keys(graphs));

  if (typeof definition.entry !== 'string' || !nodeIds.has(definition.entry)) {
    issues.push({ path: 'entry', message: `Nœud d'entrée inconnu : "${String(definition.entry)}".` });
  }

  validateScalarRecord(definition.variables, 'variables', issues);

  // Participants : références typées
  if (typeof definition.participants === 'object' && definition.participants !== null) {
    for (const [name, ref] of Object.entries(definition.participants)) {
      if (typeof ref !== 'object' || ref === null) {
        issues.push({ path: `participants.${name}`, message: 'Participant require un objet Ref.' });
        continue;
      }
      if (!['person', 'location', 'faction', 'item'].includes(ref.kind)) {
        issues.push({ path: `participants.${name}.kind`, message: `Kind de réf invalide : ${String(ref.kind)}` });
      }
      if (typeof ref.id !== 'string' || ref.id.length === 0) {
        issues.push({ path: `participants.${name}.id`, message: 'Ref require un id non vide.' });
      }
    }
  }

  for (const nodeId of Object.keys(definition.nodes ?? {})) {
    validateNode(definition.nodes[nodeId], nodeId, nodeIds, issues, graphIds);
  }
  detectAutomaticCycles(definition, issues);

  for (const [graphId, graph] of Object.entries(graphs)) {
    const path = `graphs.${graphId}`;
    if (typeof graph !== 'object' || graph === null || Array.isArray(graph) ||
      typeof graph.nodes !== 'object' || graph.nodes === null || Array.isArray(graph.nodes)) {
      issues.push({ path, message: 'Sous-graphe invalide.' });
      continue;
    }
    const graphNodeIds = new Set(Object.keys(graph.nodes));
    if (typeof graph.entry !== 'string' || !graphNodeIds.has(graph.entry)) {
      issues.push({ path: `${path}.entry`, message: `Nœud d'entrée inconnu : "${String(graph.entry)}".` });
    }
    if (graph.variables !== undefined) validateScalarRecord(graph.variables, `${path}.variables`, issues);
    for (const nodeId of Object.keys(graph.nodes)) {
      validateNode(graph.nodes[nodeId], nodeId, graphNodeIds, issues, graphIds);
    }
    detectAutomaticCycles({ ...definition, nodes: graph.nodes }, issues);
  }

  return { valid: issues.length === 0, issues };
}

export function assertValidScenario(definition: ScenarioDefinition): void {
  const result = validateScenario(definition);
  if (!result.valid) {
    const messages = result.issues.map((i) => `${i.path}: ${i.message}`).join('\n');
    throw new Error(`Scénario invalide "${definition.id}" :\n${messages}`);
  }
}

export { NARRATIVE_LIMITS };
