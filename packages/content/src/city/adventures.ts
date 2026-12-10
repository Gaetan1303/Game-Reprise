/** Declarative city adventure graphs: nodes, gated choices, typed effects. */

import type { CityCondition, CityEffect } from '../../../domain/src/city.js';

export interface CityAdventureChoiceDef {
  id: string;
  label: string;
  /** Extra minutes charged when the choice is resolved. */
  minutes: number;
  conditions: readonly CityCondition[];
  effects: readonly CityEffect[];
  /** Terminal transitions guarded by the business layer. */
  nextStatus?: 'completed' | 'declined';
  relationshipStatus?: 'ally' | 'partner' | 'declined';
  nextNodeId: string | null;
}

export interface CityAdventureNodeDef {
  id: string;
  text: string;
  /** Choices on a `once` node are removed after their first resolution. */
  once: boolean;
  choices: readonly CityAdventureChoiceDef[];
}

export interface CityAdventureDef {
  id: string;
  characterId: string;
  title: string;
  firstNodeId: string;
  nodes: Readonly<Record<string, CityAdventureNodeDef>>;
}

const HUB = 'hub';

export const CITY_ADVENTURE_DEFINITIONS: readonly CityAdventureDef[] = Object.freeze([
  {
    id: 'adventure-isolde',
    characterId: 'isolde',
    title: 'The Physician’s Trust',
    firstNodeId: 'introduction',
    nodes: {
      introduction: {
        id: 'introduction',
        text: 'Isolde wipes her hands and measures you without fear. “You are not from the low quarter. Speak plainly.”',
        once: true,
        choices: [
          {
            id: 'be-honest',
            label: 'Be honest about your interest',
            minutes: 0,
            conditions: [],
            effects: [
              { type: 'relationship', characterId: 'isolde', stat: 'knowledge', delta: 10 },
              { type: 'log', message: 'Isolde listens to your honest introduction.' },
            ],
            nextNodeId: HUB,
          },
        ],
      },
      [HUB]: {
        id: HUB,
        text: 'The practice smells of clean linen and bitter herbs. Isolde raises an eyebrow, waiting.',
        once: false,
        choices: [
          {
            id: 'offer-help',
            label: 'Offer your help',
            minutes: 60,
            conditions: [],
            effects: [
              { type: 'relationship', characterId: 'isolde', stat: 'trust', delta: 15 },
              { type: 'relationship', characterId: 'isolde', stat: 'affinity', delta: 5 },
              { type: 'log', message: 'You help Isolde with a difficult case.' },
            ],
            nextNodeId: HUB,
          },
          {
            id: 'long-dialogue',
            label: 'Talk about the city',
            minutes: 30,
            conditions: [],
            effects: [
              { type: 'relationship', characterId: 'isolde', stat: 'knowledge', delta: 10 },
              { type: 'relationship', characterId: 'isolde', stat: 'affinity', delta: 5 },
              { type: 'log', message: 'You and Isolde trade views on the city.' },
            ],
            nextNodeId: HUB,
          },
          {
            id: 'tend-wounded',
            label: 'Tend the wounded',
            minutes: 60,
            conditions: [],
            effects: [
              { type: 'relationship', characterId: 'isolde', stat: 'trust', delta: 10 },
              { type: 'relationship', characterId: 'isolde', stat: 'affinity', delta: 10 },
              { type: 'log', message: 'You spend the afternoon tending the wounded.' },
            ],
            nextNodeId: HUB,
          },
          {
            id: 'deliver-herbs',
            label: 'Deliver herbs to her patients',
            minutes: 60,
            conditions: [],
            effects: [
              { type: 'relationship', characterId: 'isolde', stat: 'trust', delta: 10 },
              { type: 'relationship', characterId: 'isolde', stat: 'affinity', delta: 10 },
              { type: 'log', message: 'You carry herbs through the low quarter for Isolde.' },
            ],
            nextNodeId: HUB,
          },
          {
            id: 'medical-quest',
            label: 'Undertake her medical errand',
            minutes: 120,
            conditions: [
              { kind: 'relationship', characterId: 'isolde', stat: 'trust', min: 15 },
            ],
            effects: [
              { type: 'relationship', characterId: 'isolde', stat: 'trust', delta: 20 },
              { type: 'relationship', characterId: 'isolde', stat: 'affinity', delta: 15 },
              { type: 'log', message: 'You complete Isolde’s medical errand.' },
            ],
            nextNodeId: HUB,
          },
          {
            id: 'invitation',
            label: 'Ask to see her again, away from the practice',
            minutes: 30,
            conditions: [
              { kind: 'relationship', characterId: 'isolde', stat: 'trust', min: 30 },
            ],
            effects: [],
            nextNodeId: 'invitation',
          },
          {
            id: 'leave',
            label: 'Take your leave',
            minutes: 0,
            conditions: [],
            effects: [{ type: 'log', message: 'You leave the practice.' }],
            nextNodeId: null,
          },
        ],
      },
      invitation: {
        id: 'invitation',
        text: 'A quiet table, two cups. Isolde sets one before you. “Now. What is it you truly want?”',
        once: false,
        choices: [
          {
            id: 'propose-alliance',
            label: 'Propose an alliance',
            minutes: 0,
            conditions: [
              { kind: 'relationship', characterId: 'isolde', stat: 'trust', min: 30 },
            ],
            effects: [
              { type: 'relationshipStatus', characterId: 'isolde', status: 'ally' },
              { type: 'log', message: 'Isolde agrees to an alliance.' },
            ],
            nextStatus: 'completed',
            relationshipStatus: 'ally',
            nextNodeId: null,
          },
          {
            id: 'propose-romance',
            label: 'Propose something more personal',
            minutes: 0,
            conditions: [
              { kind: 'relationship', characterId: 'isolde', stat: 'trust', min: 50 },
              { kind: 'relationship', characterId: 'isolde', stat: 'affinity', min: 40 },
            ],
            effects: [
              { type: 'relationshipStatus', characterId: 'isolde', status: 'partner' },
              { type: 'log', message: 'Isolde accepts your advances, on her own terms.' },
            ],
            nextStatus: 'completed',
            relationshipStatus: 'partner',
            nextNodeId: null,
          },
          {
            id: 'postpone',
            label: 'Ask for time',
            minutes: 0,
            conditions: [],
            effects: [{ type: 'log', message: 'You let the invitation wait.' }],
            nextNodeId: HUB,
          },
          {
            id: 'withdraw',
            label: 'Withdraw your suit',
            minutes: 0,
            conditions: [],
            effects: [
              { type: 'relationshipStatus', characterId: 'isolde', status: 'declined' },
              { type: 'log', message: 'You withdraw from Isolde’s company.' },
            ],
            nextStatus: 'declined',
            relationshipStatus: 'declined',
            nextNodeId: null,
          },
        ],
      },
    },
  },
]);

export function cityAdventureById(id: string): CityAdventureDef | undefined {
  return CITY_ADVENTURE_DEFINITIONS.find((adventure) => adventure.id === id);
}

export function cityAdventureForCharacter(characterId: string): CityAdventureDef | undefined {
  return CITY_ADVENTURE_DEFINITIONS.find((adventure) => adventure.characterId === characterId);
}

/** Content validation: unique ids, existing references, reachable terminals. */
export function validateCityAdventureDefinitions(): string[] {
  const errors: string[] = [];
  for (const adventure of CITY_ADVENTURE_DEFINITIONS) {
    const nodeIds = new Set(Object.keys(adventure.nodes));
    if (!nodeIds.has(adventure.firstNodeId)) {
      errors.push(`${adventure.id}: first node "${adventure.firstNodeId}" is missing.`);
    }
    for (const node of Object.values(adventure.nodes)) {
      if (node.choices.length === 0) {
        errors.push(`${adventure.id}/${node.id}: node has no choices.`);
      }
      for (const choice of node.choices) {
        for (const condition of choice.conditions) {
          if (condition.characterId !== adventure.characterId) {
            errors.push(
              `${adventure.id}/${node.id}/${choice.id}: condition targets "${condition.characterId}".`,
            );
          }
        }
        if (choice.nextNodeId === null) continue;
        if (!nodeIds.has(choice.nextNodeId)) {
          errors.push(`${adventure.id}/${node.id}/${choice.id}: next node "${choice.nextNodeId}" is missing.`);
        }
      }
    }
    const reachable = collectReachableNodes(adventure);
    for (const nodeId of nodeIds) {
      if (!reachable.has(nodeId)) {
        errors.push(`${adventure.id}: node "${nodeId}" is unreachable.`);
      }
    }
    if (!hasReachableTerminal(adventure, reachable)) {
      errors.push(`${adventure.id}: no terminal node is reachable.`);
    }
  }
  return errors;
}

function collectReachableNodes(adventure: CityAdventureDef): Set<string> {
  const visited = new Set<string>();
  const queue = [adventure.firstNodeId];
  while (queue.length > 0) {
    const nodeId = queue.pop()!;
    if (visited.has(nodeId)) continue;
    visited.add(nodeId);
    const node = adventure.nodes[nodeId];
    if (node === undefined) continue;
    for (const choice of node.choices) {
      if (choice.nextNodeId !== null) queue.push(choice.nextNodeId);
    }
  }
  return visited;
}

function hasReachableTerminal(adventure: CityAdventureDef, reachable: Set<string>): boolean {
  for (const nodeId of reachable) {
    const node = adventure.nodes[nodeId];
    if (node === undefined) continue;
    if (node.choices.some((choice) => choice.nextNodeId === null && choice.nextStatus !== undefined)) {
      return true;
    }
  }
  return false;
}
