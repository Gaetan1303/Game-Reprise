import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createGameApi } from './game-api.js';

const repoRoot = new globalThis.URL('../../../', import.meta.url);
const contractsSource = readFileSync(new globalThis.URL('packages/contracts/src/actions.ts', repoRoot), 'utf8');

const roomsSource = readFileSync(new globalThis.URL('packages/contracts/src/rooms.ts', repoRoot), 'utf8');

function contractActionIds(typeName) {
  const union = contractsSource.match(new RegExp(`export type ${typeName} =([\\s\\S]*?);`))
    ?? roomsSource.match(new RegExp(`export type ${typeName} =([\\s\\S]*?);`));
  if (union === null) throw new Error(`Contrat ${typeName} introuvable.`);
  return [...union[1].matchAll(/'([a-z0-9-]+)'/g)].map((match) => match[1]);

}

const DUNGEON_ACTION_IDS = contractActionIds('DungeonActionId');
const ROOM_ACTION_IDS = contractActionIds('RoomActionId');

/** Actions du contrat envoyées par des routes dédiées ou composées côté frontend. */
const FRONTEND_HANDLER_ALLOWLIST = new Set([
  'set-hero',
]);

const { dungeonActionHandlers, roomActionHandlers } = createGameApi({
  getStartGamePayload: () => ({}),
  getCharacterCommitPayload: () => ({}),
  setSelectedDungeonRoomId: () => {},
});

describe('registre des commandes frontend', () => {
  it('couvre chaque action du contrat (sauf allowlist documentée)', () => {
    for (const actionId of DUNGEON_ACTION_IDS) {
      if (FRONTEND_HANDLER_ALLOWLIST.has(actionId)) continue;
      expect(dungeonActionHandlers[actionId], `Action « ${actionId} » sans handler frontend`).toBeTypeOf('function');
    }
  });

  it('couvre chaque action de salle du contrat', () => {
    for (const actionId of ROOM_ACTION_IDS) {
      expect(roomActionHandlers[actionId], `Action de salle « ${actionId} » sans handler frontend`).toBeTypeOf('function');
    }
  });
});
