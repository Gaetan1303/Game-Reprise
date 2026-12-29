import { isDeepStrictEqual } from 'node:util';
import type { GameState } from '../state/types.js';
import type { NarrativeInstance, ScenarioDefinition } from '../narrative/types.js';
import { registerScenario, scenarioExists } from '../narrative/registry.js';
import * as narrativeState from '../narrative/state.js';
import { currentNarrativeMinute, withNarrativeRuntime } from '../narrative/runtime.js';

export const TAVERNIERE_NARRATIVE_SCENARIO_ID = 'taverniere-quest';

const ROUTES = [
  { id: 'love', label: 'Proposer à Joran de rejoindre la chevalerie', minutes: 120 },
  { id: 'neutral', label: 'Lui demander de quitter Joran', minutes: 120 },
  { id: 'yandere', label: 'Exiger une preuve de son dévouement', minutes: 120 },
  { id: 'espionage', label: 'Envoyer une résidente approcher Joran', minutes: 180 },
] as const;

export function taverniereNarrativeDefinition(): ScenarioDefinition {
  return {
    id: TAVERNIERE_NARRATIVE_SCENARIO_ID,
    version: 1,
    title: 'La Tavernière et Joran',
    entry: 'resolution',
    repeat: 'once',
    variables: { started: false, route: null },
    participants: {
      taverniere: { kind: 'person', id: 'npc-taverniere' },
      joran: { kind: 'person', id: 'npc-joran' },
    },
    nodes: {
      resolution: {
        id: 'resolution',
        kind: 'choice',
        transitions: [],
        presentation: 'La Tavernière attend ta décision concernant Joran.',
        choices: ROUTES.map((route) => ({
          id: route.id,
          label: route.label,
          visibility: 'explicit' as const,
          minutes: route.minutes,
          enabledWhen: {
            op: 'predicate' as const,
            id: 'taverniere-route-enabled',
            args: { route: route.id },
          },
          transition: {
            to: `ending-${route.id}`,
            effects: [{
              id: 'taverniere-route',
              key: `taverniere:${route.id}`,
              args: { route: route.id },
            }],
          },
        })),
      },
      ...Object.fromEntries(ROUTES.map((route) => [`ending-${route.id}`, {
        id: `ending-${route.id}`,
        kind: 'ending' as const,
        transitions: [],
        config: { status: 'completed', route: route.id },
      }])),
    },
  };
}

export function ensureTaverniereNarrativeRegistered(): void {
  if (!scenarioExists(TAVERNIERE_NARRATIVE_SCENARIO_ID)) {
    registerScenario(taverniereNarrativeDefinition());
  }
}

const ROUTE_FLAGS = {
  love: 'TAVERNIERE_ROUTE_LOVE',
  neutral: 'TAVERNIERE_ROUTE_NEUTRAL',
  yandere: 'TAVERNIERE_ROUTE_YANDERE',
  espionage: 'TAVERNIERE_ROUTE_ESPIONAGE',
} as const;

/** Projection idempotente dérivée des flags historiques de la quête. */
export function syncTaverniereNarrativeFromFlags(state: GameState): NarrativeInstance | null {
  if (state.storyFlags.TAVERNIERE_QUEST_STARTED !== true) return null;
  const route = (Object.keys(ROUTE_FLAGS) as Array<keyof typeof ROUTE_FLAGS>)
    .find((candidate) => state.storyFlags[ROUTE_FLAGS[candidate]] === true) ?? null;
  return withNarrativeRuntime(state, () => {
    ensureTaverniereNarrativeRegistered();
    let instance = narrativeState.listInstancesByScenario(TAVERNIERE_NARRATIVE_SCENARIO_ID)[0];
    let created = false;
    if (instance === undefined) {
      instance = narrativeState.createInstance({
        id: `${TAVERNIERE_NARRATIVE_SCENARIO_ID}:current`,
        scenarioId: TAVERNIERE_NARRATIVE_SCENARIO_ID,
        scenarioVersion: 1,
        nodeId: route === null ? 'resolution' : `ending-${route}`,
        variables: {},
        bindings: { ...taverniereNarrativeDefinition().participants },
        createdAt: currentNarrativeMinute(state),
      });
      created = true;
    }
    const nodeId = route === null ? 'resolution' : `ending-${route}`;
    const status = route === null ? 'active' : 'completed';
    const variables = { ...instance.variables, started: true, route, completed: route !== null };
    const changed = created || instance.nodeId !== nodeId || instance.status !== status ||
      !isDeepStrictEqual(instance.variables, variables) || instance.wait !== null;
    instance.nodeId = nodeId;
    instance.status = status;
    instance.variables = variables;
    instance.wait = null;
    if (changed) narrativeState.incrementRevision(instance.id);
    narrativeState.saveInstance(instance);
    return instance;
  });
}

export function getTaverniereNarrativeInstance(state: GameState): NarrativeInstance | null {
  return syncTaverniereNarrativeFromFlags(state);
}
