import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { serveWeb } from '../../../src/infra/http/static-web.mjs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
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
import { npcAssetContentType, readNpcAsset, watchNpcAssets, npcAssetsChanged } from './game/npc/assets.ts';
import { CityError } from './game/city/state.ts';
import { syncDiscoveredNpcs } from './game/npc/discovery.ts';
import { dialogueDto } from './game/dialogue/dto.ts';
import { registerOwnerlessBladeNarrative } from './game/quests/ownerlessBladeNarrative.ts';

const DEFAULT_PORT = 3001;
const DEFAULT_HOST = '127.0.0.1';
const webPath = /^\/(?:$|index\.html$|(?:apps\/web|src|images|gifs|data|slaves)(?:\/|$))/;

/** HTTP error with an explicit status code, safe to expose to the client. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

function readPort(value) {
  const port = Number(value);
  return Number.isInteger(port) && port > 0 && port < 65536 ? port : undefined;
}

function configuredPort() {
  return readPort(globalThis.process.env.PORT) ?? DEFAULT_PORT;
}

function configuredHost() {
  const host = globalThis.process.env.HOST?.trim();
  return host === undefined || host === '' ? DEFAULT_HOST : host;
}

const LOOPBACK_NAMES = new Set(['127.0.0.1', 'localhost', '[::1]']);

function extraAllowedOrigins() {
  const origins = new Set();
  for (const extra of (globalThis.process.env.GR_ALLOWED_ORIGINS ?? '').split(',')) {
    const trimmed = extra.trim().replace(/\/$/, '');
    if (trimmed !== '') origins.add(trimmed);
  }
  return origins;
}

/** Rejects foreign Host headers (DNS rebinding) and foreign Origins (CSRF). */
function assertTrustedRequest(request, server, port) {
  const host = (request.headers.host ?? '').toLowerCase().replace(/:\d+$/, '');
  if (!LOOPBACK_NAMES.has(host)) {
    throw new HttpError(403, 'Hôte non autorisé.');
  }
  const origin = request.headers.origin;
  if (origin === undefined) return;
  let originUrl;
  try {
    originUrl = new globalThis.URL(origin);
  } catch {
    throw new HttpError(403, 'Origine non autorisée.');
  }
  if (extraAllowedOrigins().has(origin.replace(/\/$/, ''))) return;
  if (!LOOPBACK_NAMES.has(originUrl.hostname.toLowerCase())) {
    throw new HttpError(403, 'Origine non autorisée.');
  }
  const boundPort = server?.address()?.port ?? port;
  if (originUrl.port !== '' && Number(originUrl.port) !== boundPort && Number(originUrl.port) !== port) {
    throw new HttpError(403, 'Origine non autorisée.');
  }
}

/** Serializes mutations: command handlers are synchronous, but body parsing
 *  and portrait storage await, so interleaved requests must be queued. */
function createMutationLock() {
  let tail = Promise.resolve();
  return function runExclusive(task) {
    const result = tail.then(task);
    tail = result.then(() => {}, () => {});
    return result;
  };
}

export function createHttpServer({
  initialState = createGameState(true),
  portraitDir = fileURLToPath(new globalThis.URL('../data/portraits/', import.meta.url)),
  playMode = false,
} = {}) {
  registerOwnerlessBladeNarrative();
  let state = initialState;
  const portraitStorage = createPortraitStorage(portraitDir);
  const withMutationLock = createMutationLock();

  const handle = async (request, response) => {
    try {
      assertTrustedRequest(request, server, configuredPort());

      const url = new globalThis.URL(request.url ?? '/', 'http://localhost');
      if (playMode && (request.method === 'GET' || request.method === 'HEAD') && webPath.test(url.pathname)) {
        return serveWeb(request, response);
      }

      if (request.method === 'OPTIONS') {
        response.writeHead(204).end();
        return;
      }

      const segments = url.pathname.split('/').filter(Boolean);

      if (request.method === 'GET' && url.pathname === '/health') {
        return sendJson(response, 200, { status: 'ok' });
      }
      if (npcAssetsChanged()) syncDiscoveredNpcs(state);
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
        return await withMutationLock(async () => {
        const payload = await readJson(request);
        const previousPortraitUrl = state.player.customPortraitUrl;
        const normalizedSave = await normalizePortraitInSave(payload.save, portraitStorage);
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
        registerOwnerlessBladeNarrative();
        syncDiscoveredNpcs(state);
        if (
          previousPortraitUrl !== null &&
          previousPortraitUrl !== state.player.customPortraitUrl
        ) {
          await portraitStorage.remove(previousPortraitUrl);
        }
        return sendJson(response, 200, { dungeon: dungeonDto(state) });
        });
      }
      if (request.method === 'GET' && segments[0] === 'dungeons' && segments[1] === 'demo') {
        if (segments.length === 2) {
          return sendJson(response, 200, dungeonDto(state));
        }
        if (segments.length === 4 && segments[2] === 'hero' && segments[3] === 'architecture') {
          return sendJson(response, 200, architectureQuote(state, url.searchParams.getAll('signature')));
        }
        if (segments[2] === 'encyclopedia' && segments.length === 3) {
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
        if (segments[2] === 'dialogue' && segments.length === 3) {
          const session = state.dialogue;
          const active = session && session.status === 'ACTIVE' ? session : null;
          return sendJson(response, 200, { dialogue: active === null ? null : dialogueDto(state, active) });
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
        return await withMutationLock(async () => {
          const payload = await readJson(request);
          return sendJson(
            response,
            200,
            applyRoomAction(state, segments[1], actionIdFrom(segments[3]), payload),
          );
        });
      }
      if (
        request.method === 'POST' &&
        segments[0] === 'dungeons' &&
        segments[1] === 'demo' &&
        segments[2] === 'actions' &&
        segments.length === 4
      ) {
        return await withMutationLock(async () => {
        const actionId = segments[3];
        const payload = await readJson(request, ['set-hero', 'commit-character'].includes(actionId) ? 1_050_000 : 5_000_000);
        const previousPortraitUrl = actionId === 'commit-character' ? state.reconstructionDraft?.customPortraitUrl ?? null : state.player.customPortraitUrl;
        let actionPayload = payload;
        let storedPortrait;
        if (['set-hero', 'commit-character'].includes(actionId) && Object.hasOwn(payload, 'portraitDataUrl')) {
          const { portraitDataUrl, ...otherPayload } = payload;
          if (portraitDataUrl === null) {
            actionPayload = { ...otherPayload, portraitUrl: null };
          } else {
            storedPortrait = await portraitStorage.store(portraitDataUrl);
            actionPayload = { ...otherPayload, portraitUrl: storedPortrait.url };
          }
        } else if (['set-hero', 'commit-character'].includes(actionId) && Object.hasOwn(payload, 'portraitUrl')) {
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
          previousPortraitUrl !== (actionId === 'commit-character' ? state.reconstructionDraft?.customPortraitUrl : state.player.customPortraitUrl)
        ) {
          await portraitStorage.remove(previousPortraitUrl);
        }
        return sendJson(response, 200, result);
        });
      }
      if (
        request.method === 'POST' &&
        segments[0] === 'dungeons' &&
        segments[1] === 'demo' &&
        segments[2] === 'day' &&
        segments.length === 3
      ) {
        return await withMutationLock(async () => {
        await readJson(request);
        const result = resolveEndDay(state);
        syncEncyclopediaKnowledge(state);
        if (result && typeof result === 'object' && result.dungeon) {
          result.dungeon = dungeonDto(state);
        }
        return sendJson(response, 200, result);
        });
      }
      if (
        request.method === 'POST' &&
        segments[0] === 'dungeons' &&
        segments[1] === 'demo' &&
        segments[2] === 'battle' &&
        segments[3] === 'actions' &&
        segments.length === 4
      ) {
        return await withMutationLock(async () => {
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
        });
      }
      return sendJson(response, 404, { error: 'Route not found' });
    } catch (error) {
      return handleServerError(error, response);
    }
  };

  const server = createServer(handle);
  server.once('close', watchNpcAssets());
  return server;
}

export function handleServerError(error, response) {
  if (error instanceof HttpError) {
    return sendJson(response, error.status, { error: error.message });
  }
  if (typeof error?.statusCode === 'number') {
    return sendJson(response, error.statusCode, { error: error.message });
  }
  if (error instanceof SyntaxError) {
    return sendJson(response, 400, { error: 'Corps de requête JSON invalide.' });
  }
  if (error?.code === 'ENOENT') {
    return sendJson(response, 404, { error: 'Ressource introuvable.' });
  }
  // Client-input validation errors (saves, portraits, payloads) and gameplay
  // refusals (plain Error with a player-facing message) are safe to expose.
  if (error instanceof CityError || error instanceof TypeError || error instanceof RangeError) {
    return sendJson(response, 400, { error: error.message });
  }
  // Internal failures (filesystem errors, non-Error throws) must not leak.
  if (!(error instanceof Error) || (typeof error.code === 'string' && error.code !== 'ENOENT')) {
    globalThis.console.error('Unhandled server error:', error);
    return sendJson(response, 500, { error: 'Erreur interne du serveur.' });
  }
  return sendJson(response, 400, { error: error.message });
}

async function normalizePortraitInSave(serialized, portraitStorage) {
  if (typeof serialized !== 'string') {
    return { save: serialized, storedPortrait: undefined };
  }
  const snapshot = JSON.parse(serialized);
  const player = snapshot?.player;
  const draftPortrait = snapshot?.reconstructionDraft?.customPortraitUrl;
  if (typeof draftPortrait === 'string') await portraitStorage.read(draftPortrait);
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
  const contentType = String(request.headers['content-type'] ?? '');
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
  if (receivedBytes > 0 && !contentType.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Content-Type non supporté : application/json attendu.');
  }
  if (oversized) {
    throw new HttpError(413, 'Request body exceeds the allowed size.');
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

export function startHttpServer(options = {}) {
  const port = configuredPort();
  const host = configuredHost();
  const server = createHttpServer(options);
  server.on('error', (error) => {
    if (error.code !== 'EADDRINUSE') throw error;
    globalThis.console.error(
      `Le port ${port} est déjà utilisé. Si le jeu est déjà lancé, ouvrez http://127.0.0.1:${port}/.`,
    );
    globalThis.process.exitCode = 1;
  });
  server.listen(port, host, () => {
    globalThis.process.send?.('ready');
    if (!options.playMode) return;
    globalThis.console.log(`Royaume Déchu · http://127.0.0.1:${port}/`);
    if (globalThis.process.platform === 'win32' && globalThis.process.argv.includes('--open')) {
      execFile('rundll32.exe', ['url.dll,FileProtocolHandler', `http://127.0.0.1:${port}/`], (error) => {
        if (error) globalThis.console.error(`Ouvrez http://127.0.0.1:${port}/ dans votre navigateur.`);
      });
    }
  });
  return server;
}

const invokedDirectly =
  globalThis.process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(globalThis.process.argv[1]).href;

if (invokedDirectly) {
  startHttpServer({ playMode: globalThis.process.argv.includes('--play') });
}
