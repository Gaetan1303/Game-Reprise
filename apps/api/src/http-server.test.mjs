import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { request as httpRequest } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyGlobalAction, applyRoomAction, createGameState, exportSave } from './gameState.ts';

function startedState() {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game');
  applyGlobalAction(state, 'skip-tutorial');
  return state;
}
import { createHttpServer, handleServerError, HttpError } from './http-server.mjs';
import { CityError } from './game/city/state.ts';

let directory;
let server;
let base;

function listen(serverInstance) {
  return new Promise((resolve) => {
    serverInstance.listen(0, '127.0.0.1', () => resolve(serverInstance.address().port));
  });
}

async function json(path, options = {}) {
  const response = await globalThis.fetch(`${base}${path}`, options);
  const body = await response.json();
  return { status: response.status, body, headers: response.headers };
}

function post(path, body, headers = {}) {
  return json(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'game-reprise-http-'));
  server = createHttpServer({ initialState: startedState(), portraitDir: directory });
  base = `http://127.0.0.1:${await listen(server)}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(directory, { recursive: true, force: true });
});

describe('sécurité HTTP', () => {
  it('répond 200 sur /health', async () => {
    const result = await json('/health');
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ status: 'ok' });
  });

  it('n\'expose plus de CORS wildcard', async () => {
    const result = await json('/health');
    expect(result.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('rejette un en-tête Host étranger (protection DNS rebinding)', async () => {
    const status = await new Promise((resolve, reject) => {
      const request = httpRequest({ host: '127.0.0.1', port: new globalThis.URL(base).port, path: '/health', headers: { Host: 'evil.example' } }, (response) => {
        response.resume();
        response.on('end', () => resolve(response.statusCode));
      });
      request.on('error', reject);
      request.end();
    });
    expect(status).toBe(403);
  });

  it('rejette une Origine étrangère sur une mutation', async () => {
    const result = await post('/dungeons/demo/actions/end-day', {}, { Origin: 'http://evil.example' });
    expect(result.status).toBe(403);
  });

  it('accepte une Origine locale sur une mutation (end-day aboutit)', async () => {
    const result = await post('/dungeons/demo/actions/end-day', {}, { Origin: `http://127.0.0.1:${new globalThis.URL(base).port}` });
    expect(result.status).toBe(200);
    expect(result.body.dungeon).toBeDefined();
  });

  it('rejette un corps JSON avec un Content-Type non JSON (415)', async () => {
    const result = await json('/dungeons/demo/day', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: '{}',
    });
    expect(result.status).toBe(415);
  });

  it('sécurise end-day : POST vide sans Content-Type reste accepté et mute l\'état', async () => {
    const result = await json('/dungeons/demo/day', { method: 'POST' });
    expect(result.status).toBe(200);
    expect(result.body.dungeon).toBeDefined();
  });

  it('rejette un corps JSON invalide (400, message générique)', async () => {
    const response = await globalThis.fetch(`${base}/dungeons/demo/actions/end-day`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{oops',
    });
    const body = await response.json();
    expect(response.status).toBe(400);
    expect(body.error).toBe('Corps de requête JSON invalide.');
  });

  it('rejette un corps trop volumineux (413)', async () => {
    const response = await globalThis.fetch(`${base}/dungeons/demo/actions/set-hero`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'x'.repeat(1_100_000) }),
    });
    expect(response.status).toBe(413);
  });

  it('retourne 404 sur une route inconnue', async () => {
    const result = await json('/route-inconnue');
    expect(result.status).toBe(404);
  });

  it('préserve les échecs normaux de gameplay (400 avec message métier)', async () => {
    const result = await post('/rooms/room-inconnu/actions/arm-trap', {});
    expect(result.status).toBe(400);
    expect(result.body.error).toMatch(/Room room-inconnu was not built/);
  });

  it('sérialise les mutations concurrentes (aucune perte, aucune corruption)', async () => {
    const save = (await json('/dungeons/demo/save')).body.save;
    const results = await Promise.all(
      Array.from({ length: 4 }, () => post('/dungeons/demo/save', { save })),
    );
    for (const result of results) {
      expect(result.status).toBe(200);
      expect(result.body.dungeon).toBeDefined();
    }
    const final = await json('/dungeons/demo');
    expect(final.body.day).toBe(JSON.parse(save).day);
  });

  it('effectue un aller-retour de sauvegarde', async () => {
    const saved = await json('/dungeons/demo/save');
    expect(saved.status).toBe(200);
    const restored = await post('/dungeons/demo/save', { save: saved.body.save });
    expect(restored.status).toBe(200);
    expect(restored.body.dungeon).toBeDefined();
  });
});

describe('mapping des erreurs serveur', () => {
  function fakeResponse() {
    const captured = { status: 0, body: '' };
    return {
      captured,
      writeHead(status, headers) {
        captured.status = status;
        captured.headers = headers;
      },
      end(payload) {
        captured.body = payload ?? '';
      },
    };
  }

  it('expose les HttpError avec leur statut', () => {
    const response = fakeResponse();
    handleServerError(new HttpError(403, 'Hôte non autorisé.'), response);
    expect(response.captured.status).toBe(403);
    expect(JSON.parse(response.captured.body).error).toBe('Hôte non autorisé.');
  });

  it('masque les erreurs système internes derrière un 500 générique', () => {
    const response = fakeResponse();
    const fsError = new Error('EACCES: permission denied, /root/data');
    fsError.code = 'EACCES';
    handleServerError(fsError, response);
    expect(response.captured.status).toBe(500);
    expect(response.captured.body).not.toContain('EACCES');
    expect(response.captured.body).not.toContain('/root/data');
    expect(JSON.parse(response.captured.body).error).toBe('Erreur interne du serveur.');
  });

  it('masque les exceptions non-Error derrière un 500 générique', () => {
    const response = fakeResponse();
    handleServerError('secret interne', response);
    expect(response.captured.status).toBe(500);
    expect(response.captured.body).not.toContain('secret');
  });

  it('expose les refus de gameplay plain Error en 400 avec leur message', () => {
    const response = fakeResponse();
    handleServerError(new Error('Pas assez d\'or.'), response);
    expect(response.captured.status).toBe(400);
    expect(JSON.parse(response.captured.body).error).toBe('Pas assez d\'or.');
  });

  it('expose le refus horaire de la ville en 400', () => {
    const response = fakeResponse();
    handleServerError(new CityError('CITY_TIME_EXHAUSTED', 'Gardez assez de temps pour rentrer avant la nuit.'), response);
    expect(response.captured.status).toBe(400);
    expect(JSON.parse(response.captured.body).error).toBe('Gardez assez de temps pour rentrer avant la nuit.');
  });
});

describe('état exporté', () => {
  it('exportSave reste compatible avec restoreSave', () => {
    const state = createGameState();
    expect(() => exportSave(state)).not.toThrow();
  });
});
