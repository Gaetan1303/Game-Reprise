import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { serveWeb } from '../../../src/infra/http/static-web.mjs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  actionIdFrom,
  applyGlobalAction,
  applyRoomAction,
  amenitiesDto,
  battleDto,
  amenityDetailDto,
  createGameState,
  dungeonDto,
  exportSave,
  getRaidEvents,
  getRaidReport,
  listRaidReports,
  listDungeonRoomDtos,
  listSlaveDtos,
  listSlaveRoomDtos,
  resolveEndDay,
  restoreSave,
  townDto,
  townLocationDto,
} from './gameState.ts';
import { architectureQuote } from './game/soul/charge.ts';
import { createPortraitStorage } from './portraitStorage.mjs';
import { syncEncyclopediaKnowledge, encyclopediaDto } from './gameState.ts';
import { npcAssetContentType, readNpcAsset } from './game/npc/assets.ts';

const playMode = globalThis.process.argv.includes('--play');
const playUrl = 'http://127.0.0.1:3001/';
const webPath = /^\/(?:$|index\.html$|(?:apps\/web|src|images|gifs|data|slaves)(?:\/|$))/;
let state = createGameState();
const portraitStorage = createPortraitStorage(
  fileURLToPath(new globalThis.URL('../data/portraits/', import.meta.url)),
);
const server = createServer(async (request, response) => {
  const url = new globalThis.URL(request.url ?? '/', 'http://localhost');
  if (playMode && (request.method === 'GET' || request.method === 'HEAD') && webPath.test(url.pathname)) {
    return serveWeb(request, response);
  }
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (request.method === 'OPTIONS') {
    response.writeHead(204).end();
    return;
  }

  const segments = url.pathname.split('/').filter(Boolean);

  try {
    if (request.method === 'GET' && url.pathname === '/health') {
      return sendJson(response, 200, { status: 'ok' });
    }
    if (request.method === 'GET' && segments[0] === 'pnj-assets' && (segments.length === 4 || segments.length === 5)) {
      const decoded = segments.slice(1).map(decodeURIComponent);
      const filename = decoded.at(-1);
      const section = decoded.at(-2);
      const folder = decoded.slice(0, -2).join('/');
      const path = readNpcAsset(folder, section, filename);
      if (!path) return sendJson(response, 404, { error: 'PNJ asset not found' });
      const image = await readFile(path);
      response.writeHead(200, {
        'Content-Type': npcAssetContentType(path),
        'Content-Length': image.length,
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(image);
      return;
    }
    if (
      request.method === 'GET' &&
      /^\/uploads\/portraits\/[0-9a-f-]{36}\.webp$/i.test(url.pathname)
    ) {
      const image = await portraitStorage.read(url.pathname);
      response.writeHead(200, {
        'Content-Type': 'image/webp',
        'Content-Length': image.length,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(image);
      return;
    }
    if (
      request.method === 'GET' &&
      segments[0] === 'dungeons' &&
      segments[1] === 'demo' &&
      segments[2] === 'save' &&
      segments.length === 3
    ) {
      return sendJson(response, 200, { save: exportSave(state) });
    }
    if (
      request.method === 'POST' &&
      segments[0] === 'dungeons' &&
      segments[1] === 'demo' &&
      segments[2] === 'save' &&
      segments.length === 3
    ) {
      const payload = await readJson(request);
      const previousPortraitUrl = state.player.customPortraitUrl;
      const normalizedSave = await normalizePortraitInSave(payload.save);
      let restoredState;
      try {
        restoredState = restoreSave(state, normalizedSave.save);
      } catch (error) {
        if (normalizedSave.storedPortrait !== undefined) {
          await portraitStorage.remove(normalizedSave.storedPortrait.url);
        }
        throw error;
      }
      state = restoredState;
      if (
        previousPortraitUrl !== null &&
        previousPortraitUrl !== state.player.customPortraitUrl
      ) {
        await portraitStorage.remove(previousPortraitUrl);
      }
      return sendJson(response, 200, { dungeon: dungeonDto(state) });
    }
    if (request.method === 'GET' && segments[0] === 'dungeons' && segments[1] === 'demo') {
      if (segments.length === 2) {
        syncEncyclopediaKnowledge(state);
        return sendJson(response, 200, dungeonDto(state));
      }
      if (segments.length === 4 && segments[2] === 'hero' && segments[3] === 'architecture') {
        return sendJson(response, 200, architectureQuote(state, url.searchParams.getAll('signature')));
      }
      if (segments[2] === 'encyclopedia' && segments.length === 3) {
        syncEncyclopediaKnowledge(state);
        return sendJson(response, 200, { encyclopedia: encyclopediaDto(state) });
      }
      if (segments[2] === 'rooms' && segments.length === 3) {
        return sendJson(
          response,
          200,
          url.searchParams.get('category') === 'dungeon_floor'
            ? listDungeonRoomDtos(state)
            : listSlaveRoomDtos(state),
        );
      }
      if (segments[2] === 'floors' && segments.length === 3) {
        return sendJson(response, 200, listDungeonRoomDtos(state));
      }
      if (segments[2] === 'slaves' && segments.length === 3) {
        return sendJson(response, 200, listSlaveDtos(state));
      }
      if (segments[2] === 'town' && segments.length === 3) {
        return sendJson(response, 200, townDto(state));
      }
      if (segments[2] === 'town' && segments[3] === 'location' && segments.length === 4) {
        return sendJson(response, 200, townLocationDto(state));
      }
      if (segments[2] === 'amenities' && segments.length === 3) {
        return sendJson(response, 200, amenitiesDto(state));
      }
      if (segments[2] === 'amenities' && segments[3] === 'room' && segments.length === 4) {
        return sendJson(response, 200, amenityDetailDto(state));
      }
      if (segments[2] === 'raids' && segments.length === 3) {
        return sendJson(response, 200, listRaidReports(state));
      }
      if (segments[2] === 'battle' && segments.length === 3) {
        const battle = battleDto(state);
        if (battle === null) {
          return sendJson(response, 404, { error: 'No active battle found' });
        }
        return sendJson(response, 200, battle);
      }
      if (segments[2] === 'raids' && segments[4] === 'events' && segments.length === 5) {
        response.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        for (const event of getRaidEvents(state, segments[3])) {
          response.write(`id: ${event.id}\ndata: ${JSON.stringify(event)}\n\n`);
        }
        response.write(`event: journal-complete\ndata: ${JSON.stringify({ raidId: segments[3] })}\n\n`);
        response.end();
        return;
      }
      if (segments[2] === 'raids' && segments[4] === 'report' && segments.length === 5) {
        return sendJson(response, 200, getRaidReport(state, segments[3]));
      }
    }
    if (
      request.method === 'POST' &&
      segments[0] === 'rooms' &&
      segments[2] === 'actions' &&
      segments.length === 4
    ) {
      const payload = await readJson(request);
      return sendJson(
        response,
        200,
        applyRoomAction(state, segments[1], actionIdFrom(segments[3]), payload),
      );
    }
    if (
      request.method === 'POST' &&
      segments[0] === 'dungeons' &&
      segments[1] === 'demo' &&
      segments[2] === 'actions' &&
      segments.length === 4
    ) {
      const actionId = segments[3];
      const payload = await readJson(request, actionId === 'set-hero' ? 1_050_000 : 5_000_000);
      const previousPortraitUrl = state.player.customPortraitUrl;
      let actionPayload = payload;
      let storedPortrait;
      if (actionId === 'set-hero' && Object.hasOwn(payload, 'portraitDataUrl')) {
        const { portraitDataUrl, ...otherPayload } = payload;
        if (portraitDataUrl === null) {
          actionPayload = { ...otherPayload, portraitUrl: null };
        } else {
          storedPortrait = await portraitStorage.store(portraitDataUrl);
          actionPayload = { ...otherPayload, portraitUrl: storedPortrait.url };
        }
      } else if (actionId === 'set-hero' && Object.hasOwn(payload, 'portraitUrl')) {
        throw new TypeError('Portraits must be uploaded through the normalization pipeline.');
      }
      let result;
      try {
        result = applyGlobalAction(state, actionId, actionPayload);
      } catch (error) {
        if (storedPortrait !== undefined) {
          await portraitStorage.remove(storedPortrait.url);
        }
        throw error;
      }
      syncEncyclopediaKnowledge(state);
      if (result && typeof result === 'object' && result.dungeon) {
        result.dungeon = dungeonDto(state);
      }
      if (
        previousPortraitUrl !== null &&
        previousPortraitUrl !== state.player.customPortraitUrl
      ) {
        await portraitStorage.remove(previousPortraitUrl);
      }
      return sendJson(response, 200, result);
    }
    if (
      request.method === 'POST' &&
      segments[0] === 'dungeons' &&
      segments[1] === 'demo' &&
      segments[2] === 'day' &&
      segments.length === 3
    ) {
      const result = resolveEndDay(state);
      syncEncyclopediaKnowledge(state);
      if (result && typeof result === 'object' && result.dungeon) {
        result.dungeon = dungeonDto(state);
      }
      return sendJson(response, 200, result);
    }
    if (
      request.method === 'POST' &&
      segments[0] === 'dungeons' &&
      segments[1] === 'demo' &&
      segments[2] === 'battle' &&
      segments[3] === 'actions' &&
      segments.length === 4
    ) {
      const payload = await readJson(request);
      const allowedBattleActions = new Set([
        'cast-spell',
        'shadow-strike',
        'end-battle-turn',
        'battle-command',
        'resolve-capture',
      ]);
      const actionId = typeof payload.actionId === 'string' ? payload.actionId : '';
      if (!allowedBattleActions.has(actionId)) {
        return sendJson(response, 400, { error: `Unknown battle action "${actionId}".` });
      }
      return sendJson(response, 200, applyGlobalAction(state, actionId, payload));
    }
    return sendJson(response, 404, { error: 'Route not found' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected server error';
    const status = error?.statusCode ?? (error?.code === 'ENOENT' || message.includes('not found') ? 404 : 400);
    return sendJson(response, status, { error: message });
  }
});

async function normalizePortraitInSave(serialized) {
  if (typeof serialized !== 'string') {
    return { save: serialized, storedPortrait: undefined };
  }
  const snapshot = JSON.parse(serialized);
  const player = snapshot?.player;
  if (typeof player !== 'object' || player === null || Array.isArray(player)) {
    return { save: serialized, storedPortrait: undefined };
  }
  if (
    Object.hasOwn(player, 'customPortraitDataUrl') &&
    player.customPortraitDataUrl !== null &&
    typeof player.customPortraitDataUrl !== 'string'
  ) {
    throw new TypeError('Save data contains an invalid custom hero portrait.');
  }
  const legacyPortrait = player.customPortraitUrl ?? player.customPortraitDataUrl;
  if (typeof legacyPortrait === 'string' && legacyPortrait.startsWith('data:image/')) {
    const storedPortrait = await portraitStorage.store(legacyPortrait);
    player.customPortraitUrl = storedPortrait.url;
    delete player.customPortraitDataUrl;
    return { save: JSON.stringify(snapshot), storedPortrait };
  }
  if (
    typeof player.customPortraitDataUrl === 'string' &&
    !player.customPortraitUrl?.startsWith('/uploads/portraits/')
  ) {
    throw new TypeError('Save data contains an invalid custom hero portrait.');
  }
  if (
    typeof player.customPortraitUrl === 'string' &&
    player.customPortraitUrl.startsWith('/uploads/portraits/')
  ) {
    await portraitStorage.read(player.customPortraitUrl);
  }
  delete player.customPortraitDataUrl;
  return { save: JSON.stringify(snapshot), storedPortrait: undefined };
}

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  // Every JSON endpoint must have a body. Some command handlers historically
  // returned undefined after a phase transition, which produced an empty HTTP
  // response and broke the frontend's response.json() call.
  response.end(JSON.stringify(body === undefined ? {} : body));
}

async function readJson(request, maximumBytes = 5_000_000) {
  const chunks = [];
  let receivedBytes = 0;
  let oversized = false;
  for await (const chunk of request) {
    receivedBytes += chunk.length;
    if (receivedBytes > maximumBytes) {
      oversized = true;
      chunks.length = 0;
    } else if (!oversized) {
      chunks.push(chunk);
    }
  }
  if (oversized) {
    const error = new RangeError('Request body exceeds the allowed size.');
    error.statusCode = 413;
    throw error;
  }
  const text = globalThis.Buffer.concat(chunks).toString('utf8');
  if (text.length === 0) {
    return {};
  }
  const value = JSON.parse(text);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Request body must be an object');
  }
  return value;
}

server.once('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error;
  globalThis.console.error(
    'Le port 3001 est déjà utilisé. Si le jeu est déjà lancé, ouvrez http://127.0.0.1:3001/.',
  );
  globalThis.process.exitCode = 1;
});
server.listen(3001, '127.0.0.1', () => {
  globalThis.process.send?.('ready');
  if (!playMode) return;
  globalThis.console.log(`Royaume Déchu · ${playUrl}`);
  if (globalThis.process.platform === 'win32' && globalThis.process.argv.includes('--open')) {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', playUrl], error => {
      if (error) globalThis.console.error(`Ouvrez ${playUrl} dans votre navigateur.`);
    });
  }
});
