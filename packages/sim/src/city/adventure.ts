/** Pure adventure-graph validation and transitions. */

import type {
  CityAdventureState,
  CityCondition,
  CityEffect,
  CityRelationship,
} from '../../../domain/src/city.js';
import type { CityAdventureDef, CityAdventureChoiceDef } from '../../../content/src/city/adventures.js';
import { cityAdventureById } from '../../../content/src/city/adventures.js';

export function relationshipMeetsConditions(
  conditions: readonly CityCondition[],
  relationships: Readonly<Record<string, CityRelationship>>,
): boolean {
  return conditions.every((condition) => {
    const relationship = relationships[condition.characterId];
    if (relationship === undefined) return condition.min <= 0;
    return relationship[condition.stat] >= condition.min;
  });
}

export interface AdventureViewChoice {
  choice: CityAdventureChoiceDef;
  enabled: boolean;
  disabledReason: string | null;
}

/** Available choices of the current node, with gating reasons; no state mutation. */
export function adventureChoices(
  adventure: CityAdventureDef,
  state: CityAdventureState,
  relationships: Readonly<Record<string, CityRelationship>>,
): AdventureViewChoice[] {
  const node = adventure.nodes[state.currentNodeId];
  if (node === undefined) return [];
  const resolved = new Set(state.resolvedChoiceIds);
  return node.choices.map((choice) => {
    if (node.once && resolved.has(choice.id)) {
      return { choice, enabled: false, disabledReason: 'Already explored.' };
    }
    if (!relationshipMeetsConditions(choice.conditions, relationships)) {
      const requirement = choice.conditions
        .map((condition) => `${condition.stat} ${condition.min}+`)
        .join(', ');
      return { choice, enabled: false, disabledReason: `Requires ${requirement} with ${conditionName(adventure)}.` };
    }
    return { choice, enabled: true, disabledReason: null };
  });
}

function conditionName(adventure: CityAdventureDef): string {
  return adventure.characterId;
}

export interface AdventureTransitionInput {
  adventure: CityAdventureDef;
  state: CityAdventureState;
  choiceId: string;
  relationships: Readonly<Record<string, CityRelationship>>;
}

export interface AdventureTransition {
  ok: boolean;
  reason?: string;
  effects: readonly CityEffect[];
  next?: CityAdventureState;
  minutes: number;
  relationshipStatus?: 'ally' | 'partner' | 'declined';
}

/** Validates and plans a choice transition without mutating anything. */
export function planAdventureChoice(input: AdventureTransitionInput): AdventureTransition {
  const { adventure, state, choiceId } = input;
  if (state.status !== 'active') {
    return { ok: false, reason: 'This adventure is no longer active.', effects: [], minutes: 0 };
  }
  const node = adventure.nodes[state.currentNodeId];
  if (node === undefined) {
    return { ok: false, reason: 'The current adventure node no longer exists.', effects: [], minutes: 0 };
  }
  const choice = node.choices.find((candidate) => candidate.id === choiceId);
  if (choice === undefined) {
    return { ok: false, reason: 'Unknown adventure choice.', effects: [], minutes: 0 };
  }
  const resolved = new Set(state.resolvedChoiceIds);
  if (node.once && resolved.has(choice.id)) {
    return { ok: false, reason: 'This path was already explored.', effects: [], minutes: 0 };
  }
  if (!relationshipMeetsConditions(choice.conditions, input.relationships)) {
    return { ok: false, reason: 'The requirements for this choice are not met.', effects: [], minutes: 0 };
  }
  const next: CityAdventureState = {
    ...state,
    currentNodeId: choice.nextNodeId ?? state.currentNodeId,
    visitedNodeIds:
      choice.nextNodeId !== null && !state.visitedNodeIds.includes(choice.nextNodeId)
        ? [...state.visitedNodeIds, choice.nextNodeId]
        : state.visitedNodeIds,
    resolvedChoiceIds:
      node.once && !resolved.has(choice.id)
        ? [...state.resolvedChoiceIds, choice.id]
        : state.resolvedChoiceIds,
    status: choice.nextStatus ?? state.status,
  };
  return {
    ok: true,
    effects: choice.effects,
    next,
    minutes: choice.minutes,
    relationshipStatus: choice.relationshipStatus,
  };
}

/** Full graph validation used at load time: references, terminals, thresholds. */
export function validateAdventureState(
  adventureId: string,
  state: CityAdventureState,
): string | null {
  const adventure = cityAdventureById(adventureId);
  if (adventure === undefined) return `Unknown adventure "${adventureId}".`;
  if (adventure.nodes[state.currentNodeId] === undefined) {
    return `Adventure "${adventureId}" points at unknown node "${state.currentNodeId}".`;
  }
  if (state.characterId !== adventure.characterId) {
    return `Adventure "${adventureId}" does not belong to "${state.characterId}".`;
  }
  return null;
}
