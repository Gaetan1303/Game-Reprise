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

describe('reçus d’idempotence frontend', () => {
  it('envoie un commandId stable pour les rejeux du même objet action', async () => {
    const requests = [];
    const previousFetch = globalThis.fetch;
    globalThis.fetch = async (_url, options) => {
      requests.push(JSON.parse(options.body));
      return { ok: true, status: 200, text: async () => '{}' };
    };

    try {
      const api = createGameApi({
        getStartGamePayload: () => ({}),
        getCharacterCommitPayload: () => ({}),
        setSelectedDungeonRoomId: () => {},
      });
      const action = { id: 'unlock-skill', payload: { skillId: 'general.management.iron-logistics', version: 4 } };
      await api.postDungeonAction(action);
      await api.postDungeonAction(action);
    } finally {
      globalThis.fetch = previousFetch;
    }

    expect(requests).toHaveLength(2);
    expect(requests[0].commandId).toBeTypeOf('string');
    expect(requests[0].commandId.length).toBeGreaterThan(0);
    expect(requests[1].commandId).toBe(requests[0].commandId);
  });
});

it('envoie un commandId stable pour ownerless-blade-start', async () => {
  const requests = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return { ok: true, status: 200, text: async () => '{}' };
  };
  try {
    const action = { id: 'ownerless-blade-start', payload: {} };
    await dungeonActionHandlers['ownerless-blade-start'](action);
    await dungeonActionHandlers['ownerless-blade-start'](action);
  } finally {
    globalThis.fetch = previousFetch;
  }
  expect(requests).toHaveLength(2);
  expect(requests[0].commandId).toBeTypeOf('string');
  expect(requests[1].commandId).toBe(requests[0].commandId);
});

it('conserve le reçu de potion après deux pertes puis le renouvelle après confirmation', async () => {
  const ids = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options) => {
    ids.push(JSON.parse(options.body).commandId);
    if (ids.length <= 2) throw new TypeError('réseau');
    return { ok: true, text: async () => '{}' };
  };
  try {
    const drink = () => dungeonActionHandlers['use-domain-consumable']({
      id: 'use-domain-consumable', payload: { itemId: 'mana-tincture' },
    });
    await expect(drink()).rejects.toThrow('réseau');
    await drink();
    await drink();
    expect(ids[0]).toBeTruthy();
    expect(ids.slice(0, 3)).toEqual([ids[0], ids[0], ids[0]]);
    expect(ids[3]).not.toBe(ids[0]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
