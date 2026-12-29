import { isDeepStrictEqual } from 'node:util';
import type { GameState } from '../state/types.js';
import type { NarrativeInstance, NarrativeStatus, ScenarioDefinition, WaitState } from '../narrative/types.js';
import { registerScenario, scenarioExists } from '../narrative/registry.js';
import * as narrativeState from '../narrative/state.js';
import { currentNarrativeMinute, withNarrativeRuntime } from '../narrative/runtime.js';
import { TSUNADE_SCENARIO } from './tsunadeDebtScenario.js';
import type { TsunadeDebtState } from './tsunadeDebtState.js';

export const TSUNADE_NARRATIVE_SCENARIO_ID = 'tsunade-debt';

/** Traduit le graphe existant sans modifier les identifiants ni le texte. */
export function tsunadeNarrativeDefinition(): ScenarioDefinition {
  const nodes = Object.fromEntries(Object.entries(TSUNADE_SCENARIO).map(([id, source]) => {
    const ending = source.choices.length === 0;
    return [id, {
      id,
      kind: ending ? 'ending' as const : 'choice' as const,
      transitions: [],
      presentation: source.line,
      config: { chapter: source.chapter, speaker: source.speaker, objective: source.objective },
      ...(ending ? {} : {
        choices: source.choices.map((choice) => ({
          id: choice.id,
          label: choice.label,
          visibility: 'explicit' as const,
          minutes: choice.minutes,
          enabledWhen: {
            op: 'predicate' as const,
            id: 'tsunade-choice-enabled',
            args: { choiceId: choice.id },
          },
          transition: {
            to: choice.next,
            effects: [{
              id: 'tsunade-choice',
              key: `tsunade:${choice.id}`,
              args: { choiceId: choice.id },
            }],
          },
        })),
      }),
    }];
  }));
  return {
    id: TSUNADE_NARRATIVE_SCENARIO_ID,
    version: 1,
    title: 'La dette de Tsunade',
    entry: 'ch1.tavern',
    nodes,
    repeat: 'once',
    variables: { tokens: 10, chapter: 1, questStatus: 'active', route: null, neutralOutcome: null },
    participants: {
      tsunade: { kind: 'person', id: 'npc-tsunade' },
      marraine: { kind: 'person', id: 'npc-marraine' },
    },
  };
}

export function ensureTsunadeNarrativeRegistered(): void {
  if (!scenarioExists(TSUNADE_NARRATIVE_SCENARIO_ID)) {
    registerScenario(tsunadeNarrativeDefinition());
  }
}

export function tsunadeNarrativeStatus(quest: TsunadeDebtState): NarrativeStatus {
  if (quest.status === 'completed') return 'completed';
  if (quest.status === 'waiting') return 'waiting';
  return 'active';
}

export function tsunadeNarrativeVariables(quest: TsunadeDebtState): NarrativeInstance['variables'] {
  return {
    tokens: quest.tokens,
    chapter: quest.chapter,
    questStatus: quest.status,
    route: quest.route,
    neutralOutcome: quest.neutralOutcome,
    debtPaid: quest.decisions.debtPaid === true,
    casinoResult: typeof quest.decisions.casinoResult === 'string' ? quest.decisions.casinoResult : null,
    combatOutcome: typeof quest.decisions.combatOutcome === 'string' ? quest.decisions.combatOutcome : null,
  };
}

export function tsunadeNarrativeWait(state: GameState, quest: TsunadeDebtState): WaitState | null {
  const battle = state.urbanBattle;
  if (quest.status !== 'waiting' || battle?.cause !== 'quest' || battle.npcId !== 'marraine') return null;
  return { eventType: 'COMBAT_RESOLVED', correlationId: battle.id };
}

/**
 * Synchronise la projection sans incrémenter la révision si rien n’a changé,
 * afin que les migrations de sauvegarde restent idempotentes.
 */
export function syncTsunadeNarrativeFromQuest(state: GameState): NarrativeInstance | null {
  const quest = state.tsunadeDebt;
  if (!quest) return null;
  return withNarrativeRuntime(state, () => {
    ensureTsunadeNarrativeRegistered();
    let instance = narrativeState.listInstancesByScenario(TSUNADE_NARRATIVE_SCENARIO_ID)[0];
    let created = false;
    if (instance === undefined) {
      instance = narrativeState.createInstance({
        id: `${TSUNADE_NARRATIVE_SCENARIO_ID}:current`,
        scenarioId: TSUNADE_NARRATIVE_SCENARIO_ID,
        scenarioVersion: 1,
        nodeId: quest.nodeId,
        variables: {},
        bindings: { ...tsunadeNarrativeDefinition().participants },
        createdAt: currentNarrativeMinute(state),
      });
      created = true;
    }

    const nextVariables = tsunadeNarrativeVariables(quest);
    const nextWait = tsunadeNarrativeWait(state, quest);
    const changed = created ||
      instance.nodeId !== quest.nodeId ||
      instance.status !== tsunadeNarrativeStatus(quest) ||
      !isDeepStrictEqual(instance.variables, nextVariables) ||
      !isDeepStrictEqual(instance.activity ?? null, quest.casinoRound) ||
      !isDeepStrictEqual(instance.wait, nextWait);
    instance.nodeId = quest.nodeId;
    instance.status = tsunadeNarrativeStatus(quest);
    instance.variables = nextVariables;
    instance.activity = quest.casinoRound;
    instance.wait = nextWait;
    if (changed) narrativeState.incrementRevision(instance.id);
    narrativeState.saveInstance(instance);
    return instance;
  });
}

export function getTsunadeNarrativeInstance(state: GameState): NarrativeInstance | null {
  return syncTsunadeNarrativeFromQuest(state);
}
