import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyGlobalAction } from './game/commands/global.js';
import { createGameState } from './game/state/factory.js';

const repoRoot = new URL('../../../', import.meta.url);
const contractsSource = readFileSync(new URL('packages/contracts/src/actions.ts', repoRoot), 'utf8');

function contractActionIds(typeName: string): string[] {
  const union = contractsSource.match(new RegExp(`export type ${typeName} =([\\s\\S]*?);`));
  if (union === null) throw new Error(`Contrat ${typeName} introuvable.`);
  return [...union[1].matchAll(/'([a-z0-9-]+)'/g)].map((match) => match[1]);
}

const DUNGEON_ACTION_IDS = contractActionIds('DungeonActionId');

describe('registre des commandes serveur', () => {
  it('couvre chaque action du contrat (jamais « Unknown dungeon action »)', () => {
    expect(DUNGEON_ACTION_IDS.length).toBeGreaterThan(100);
    for (const actionId of DUNGEON_ACTION_IDS) {
      const state = createGameState();
      let unknown = false;
      try {
        applyGlobalAction(state, actionId, {});
      } catch (error) {
        unknown = error instanceof Error && error.message.startsWith('Unknown dungeon action');
      }
      expect(unknown, `Action « ${actionId} » sans handler serveur`).toBe(false);
    }
  });

  it('n’expose aucun identifiant d’action dupliqué dans le contrat', () => {
    expect(new Set(DUNGEON_ACTION_IDS).size).toBe(DUNGEON_ACTION_IDS.length);
  });
});
