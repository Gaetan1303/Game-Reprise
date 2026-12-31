const API_BASE = globalThis.location?.port === '3001' ? '' : 'http://127.0.0.1:3001';

// Actions dont le serveur conserve un reçu d'idempotence.
const forgeActions = new Set(['craft-domain-item', 'use-domain-consumable']);
const workforceActions = ['workforce-enable', 'workforce-wait', 'workforce-policy', 'workforce-order',
  'workforce-craft', 'workforce-schedule', 'workforce-point'];
const versusActions = ['start', 'wait', 'scout', 'treaty', 'send', 'invade', 'step', 'auto', 'withdraw', 'core', 'admin', 'rebuild']
  .map(id => 'versus-' + id);
const RECEIPTED_ACTION_IDS = new Set([
  ...versusActions,
  ...workforceActions, 'construct-building', 'upgrade-building', 'build-amenity',
  ...forgeActions,
  'unlock-skill',
  'upgrade-skill',
  'purchase-spell',
  'purchase-trap',
  'upgrade-spell',
  'sin-learn',
  'allocate-stat',
  'soul-action',
  'sin-pardon', 'sin-full-pardon', 'sin-nap',
  'battle-command', 'cast-spell', 'end-battle-turn', 'trigger-trap', 'continue-trap',
  'shadow-strike', 'urban-action', 'urban-resolve', 'urban-contract',
  'urban-pact-start', 'urban-pact-contract', 'urban-pact-scene', 'urban-pact-conclude', 'urban-pact-cancel',
  'resolve-capture', 'advance-raid', 'continue-raid',
  'train-slave-lust', 'hold-scene', 'perform-domination', 'continue-domination',
  'sin-lust-act', 'sin-craft-mold', 'sin-craft-onahole', 'sin-use-onahole',
  'npc-seduce', 'npc-hypnotize', 'npc-lust-act', 'npc-infiltrate', 'npc-geass',
  'npc-purify', 'npc-break', 'npc-satisfy', 'npc-corrupt', 'npc-recruit-dette', 'npc-setting', 'npc-service',
  'ownerless-blade-start',
]);

export const DUNGEON_ID = 'demo';

export function resolveApiAssetUrl(url) {
  return url.startsWith('/uploads/portraits/') || url.startsWith('/pnj-assets/') ? `${API_BASE}${url}` : url;
}

export function createGameApi({ getStartGamePayload, getCharacterCommitPayload, setSelectedDungeonRoomId }) {
  async function request(path, options = {}) {
    const response = await globalThis.fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers },
    });
    const raw = await response.text();
    const result = raw.trim() === '' ? {} : JSON.parse(raw);
    if (!response.ok) {
      throw Object.assign(new Error(result.error ?? `Request failed with ${response.status}`), { status: response.status });
    }
    return result;
  }

  function post(path, body) {
    return request(path, {
      method: 'POST',
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  // Un même objet d'action garde le même identifiant lors d'un rejeu réseau.
  const commandIds = new WeakMap();

  function withCommandReceipt(action) {
    if (!RECEIPTED_ACTION_IDS.has(action.id) || typeof action.payload?.commandId === 'string') {
      return action;
    }
    let commandId = commandIds.get(action);
    if (commandId === undefined) {
      commandId = globalThis.crypto.randomUUID();
      commandIds.set(action, commandId);
    }
    return { ...action, payload: { ...(action.payload ?? {}), commandId } };
  }

  // Un nouveau clic après une coupure peut recréer l'objet action du lot.
  const unconfirmed = new Map();
  async function postForgeAction(action) {
    const key = JSON.stringify([action.id, action.payload]);
    const command = unconfirmed.get(key) ?? withCommandReceipt(action);
    unconfirmed.set(key, command);
    const send = () => post(`/dungeons/${DUNGEON_ID}/actions/${command.id}`, command.payload);
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await send();
        unconfirmed.delete(key);
        return result;
      } catch (error) {
        if (error.status >= 400 && error.status < 500) {
          unconfirmed.delete(key);
          throw error;
        }
        if (attempt > 0) throw error;
      }
    }
  }

  function postDungeonAction(action) {
    if (forgeActions.has(action.id)) return postForgeAction(action);
    const command = withCommandReceipt(action);
    return post(
      `/dungeons/${DUNGEON_ID}/actions/${command.id}`,
      command.payload,
    );
  }

  const roomActionHandlers = Object.freeze({
    'arm-trap': (roomId, action) => post(`/rooms/${roomId}/actions/arm-trap`, action.payload),
    'disarm-trap': (roomId, action) => post(`/rooms/${roomId}/actions/disarm-trap`, action.payload),
    'remove-occupant': (roomId) => post(`/rooms/${roomId}/actions/remove-occupant`),
    'upgrade-room': (roomId) => post(`/rooms/${roomId}/actions/upgrade-room`),
    'assign-slave': (roomId, action) =>
      post(`/rooms/${roomId}/actions/assign-slave`, action.payload),
    'unassign-slave': (roomId) => post(`/rooms/${roomId}/actions/unassign-slave`),
    'build-room': async (roomId) => {
      const result = await post(`/rooms/${roomId}/actions/build-room`);
      if (roomId.startsWith('floor-') && !result.dungeon?.workforce?.enabled) {
        setSelectedDungeonRoomId(roomId);
      }
      return result;
    },
    'open-room': (roomId) => {
      if (roomId.startsWith('floor-')) {
        setSelectedDungeonRoomId(roomId);
      }
      return post(`/rooms/${roomId}/actions/open-room`);
    },
    'move-room-up': (roomId) => post(`/rooms/${roomId}/actions/move-room-up`),
    'move-room-down': (roomId) => post(`/rooms/${roomId}/actions/move-room-down`),
    'place-trap': (roomId, action) =>
      post(`/rooms/${roomId}/actions/place-trap`, action.payload),
    'buy-trap': (roomId, action) => post(`/rooms/${roomId}/actions/buy-trap`, action.payload),
    'remove-trap': (roomId, action) => post(`/rooms/${roomId}/actions/remove-trap`, action.payload),
    'replace-trap': (roomId, action) => post(`/rooms/${roomId}/actions/replace-trap`, action.payload),
    'place-monster': (roomId, action) =>
      post(`/rooms/${roomId}/actions/place-monster`, action.payload),
    'train-slave': (roomId, action) =>
      post(`/rooms/${roomId}/actions/train-slave`, action.payload),
    'train-slave-lust': (roomId, action) =>
      post(`/rooms/${roomId}/actions/train-slave-lust`, withCommandReceipt(action).payload),
    'post-slave': (roomId, action) =>
      post(`/rooms/${roomId}/actions/post-slave`, action.payload),
    'recall-slave': (roomId, action) =>
      post(`/rooms/${roomId}/actions/recall-slave`, action.payload),
    'train-monster': (roomId) => post(`/rooms/${roomId}/actions/train-monster`),
    'recover-slave': (roomId, action) =>
      post(`/rooms/${roomId}/actions/recover-slave`, action.payload),
    'evolve-monster': (roomId, action) =>
      post(`/rooms/${roomId}/actions/evolve-monster`, action.payload),
  });

  const dungeonActionHandlers = Object.freeze({
    ...Object.fromEntries(versusActions.map(id => [id, postDungeonAction])),
    ...Object.fromEntries(workforceActions.map(id => [id, postDungeonAction])),
    'urban-select-companion': (action) => postDungeonAction(action),
    'urban-start': (action) => postDungeonAction(action),
    'urban-action': (action) => postDungeonAction(action),
    'urban-resolve': (action) => postDungeonAction(action),
    'urban-pact-start': (action) => postDungeonAction(action),
    'urban-pact-contract': (action) => postDungeonAction(action),
    'urban-pact-scene': (action) => postDungeonAction(action),
    'urban-pact-conclude': (action) => postDungeonAction(action),
    'urban-pact-cancel': (action) => postDungeonAction(action),
    'urban-contract': (action) => postDungeonAction(action),
    'urban-capture': (action) => postDungeonAction(action),
    'urban-leave': (action) => postDungeonAction(action),
    'end-day': (action) => postDungeonAction(action),
    'begin-onboarding': (action) => postDungeonAction(action),
    'continue-onboarding': (action) => postDungeonAction(action),
    'back-onboarding': (action) => postDungeonAction(action),
    'start-game': (action) =>
      postDungeonAction({ ...action, payload: getStartGamePayload() }),
    'commit-character': (action) =>
      postDungeonAction({ ...action, payload: getCharacterCommitPayload() }),
    'commit-origin': (action) =>
      postDungeonAction({ ...action, payload: {
        name: globalThis.document.querySelector('#hero-name')?.value || undefined,
        originId: globalThis.document.querySelector('#hero-origin')?.value,
        allocation: Object.fromEntries([...globalThis.document.querySelectorAll('[data-creation-stat]')].map(input => [input.dataset.creationStat, Number(input.value)])),
      } }),
    'commit-awakening': (action) =>
      postDungeonAction({ ...action, payload: { signatureId: globalThis.document.querySelector('#hero-signature')?.value } }),
    'set-difficulty': (action) => postDungeonAction(action),
    'advance-raid': (action) => postDungeonAction(action),
    'resolve-capture': (action) => postDungeonAction(action),
    'continue-domination': (action) => postDungeonAction(action),
    'perform-domination': (action) => postDungeonAction(action),
    'cast-spell': (action) => postDungeonAction(action),
    'shadow-strike': (action) => postDungeonAction(action),
    'simple-strike': (action) => postDungeonAction(action),
    'lust-impulse': (action) => postDungeonAction(action),
    'end-battle-turn': (action) => postDungeonAction(action),
    'trigger-trap': (action) => postDungeonAction(action),
    'continue-trap': (action) => postDungeonAction(action),
    'purchase-trap': (action) => postDungeonAction(action),
    'battle-command': (action) => postDungeonAction(action),
    'continue-raid': (action) => postDungeonAction(action),
    'return-to-dungeon': (action) => postDungeonAction(action),
    'toggle-slave-raid': (action) => postDungeonAction(action),
    'recover-slave': (action) => postDungeonAction(action),
    'narrative-continue': (action) => postDungeonAction(action),
    'narrative-choice': (action) => postDungeonAction(action),
    'narrative-start': (action) => postDungeonAction(action),
    'ownerless-blade-start': (action) => postDungeonAction(action),
    'narrative-advance': (action) => postDungeonAction(action),
    'narrative-interrupt': (action) => postDungeonAction(action),
    'narrative-resume': (action) => postDungeonAction(action),
    'narrative-checkpoint': (action) => postDungeonAction(action),
    'narrative-abandon': (action) => postDungeonAction(action),
    'skip-tutorial': (action) => postDungeonAction(action),
    'open-dungeon-manager': (action) => postDungeonAction(action),
    'open-hero': (action) => postDungeonAction(action),
    'open-sanctuary': (action) => postDungeonAction(action),
    'open-slave-rooms': (action) => postDungeonAction(action),
    'open-amenities': (action) => postDungeonAction(action),
    'open-buildings': (action) => postDungeonAction(action),
    'construct-building': (action) => postDungeonAction(action),
    'upgrade-building': (action) => postDungeonAction(action),
    'craft-item': (action) => postDungeonAction(action),
    'craft-domain-item': (action) => postDungeonAction(action),
    'use-domain-consumable': (action) => postDungeonAction(action),
    'open-town': (action) => postDungeonAction(action),
    'open-villages': (action) => postDungeonAction(action),
    'open-church': (action) => postDungeonAction(action),
    'open-merchants': (action) => postDungeonAction(action),
    'open-factions': (action) => postDungeonAction(action),
    'open-faction-war': (action) => postDungeonAction(action),
    'open-npcs': (action) => postDungeonAction(action),
    'open-sewer': (action) => postDungeonAction(action),
    'open-world-map': (action) => postDungeonAction(action),
    'open-inventory': postDungeonAction,
    'open-journal': postDungeonAction,
    'world-open-place': postDungeonAction,
    'resume-encounter': postDungeonAction,
    'world-travel': postDungeonAction,
    'world-resolve-travel': postDungeonAction,
    'world-investigate': postDungeonAction,
    'world-guild': postDungeonAction,
    'world-rest': postDungeonAction,
    'open-guidebook': (action) => postDungeonAction(action),
    'open-encyclopedia': (action) => postDungeonAction(action),
    'open-slave-packs': (action) => postDungeonAction(action),
    'save-load': (action) => postDungeonAction(action),
    'edit-layout': (action) => postDungeonAction(action),
    'main-menu': (action) => postDungeonAction(action),
    'quick-menu': (action) => postDungeonAction(action),
    'back-to-town': (action) => postDungeonAction(action),
    'enter-town-location': (action) => postDungeonAction(action),
    'purchase-market-slave': (action) => postDungeonAction(action),
    'sell-slave': (action) => postDungeonAction(action),
    'assign-slave-job': (action) => postDungeonAction(action),
    'assign-slave-task': (action) => postDungeonAction(action),
    'give-slave-item': (action) => postDungeonAction(action),
    'remove-slave-item': (action) => postDungeonAction(action),
    'train-slave-lust': (action) => postDungeonAction(action),
    'recall-slave': (action) => postDungeonAction(action),
    'train-slave-stat': postDungeonAction,
    'upgrade-research': postDungeonAction,
    'train-slave-skill': (action) => postDungeonAction(action),
    'hold-scene': (action) => postDungeonAction(action),
    'purchase-spell': (action) => postDungeonAction(action),
    'upgrade-spell': (action) => postDungeonAction(action),
    'allocate-stat': (action) => postDungeonAction(action),
    'unlock-skill': (action) => postDungeonAction(action),
    'upgrade-skill': (action) => postDungeonAction(action),
    'equip-skill': (action) => postDungeonAction(action),
    'unequip-skill': (action) => postDungeonAction(action),
    'equip-equipment': (action) => postDungeonAction(action),
    'unequip-equipment': (action) => postDungeonAction(action),
    'create-equipment-loadout': (action) => postDungeonAction(action),
    'rename-equipment-loadout': (action) => postDungeonAction(action),
    'activate-equipment-loadout': (action) => postDungeonAction(action),
    'delete-equipment-loadout': (action) => postDungeonAction(action),
    'set-portrait': (action) => postDungeonAction(action),
    'purchase-treasure': (action) => postDungeonAction(action),
    'use-consumable': postDungeonAction,
    'toggle-prepared-spell': (action) => postDungeonAction(action),
    'build-amenity': (action) => postDungeonAction(action),
    'enter-amenity': (action) => postDungeonAction(action),
    'back-to-amenities': (action) => postDungeonAction(action),
    'open-raid-diary': (action) => postDungeonAction(action),
    'city-explore': (action) => postDungeonAction(action),
    'city-resolve-event': (action) => postDungeonAction(action),
    'city-infiltrate': (action) => postDungeonAction(action),
    'city-adventure-choice': (action) => postDungeonAction(action),
    'city-abandon-adventure': (action) => postDungeonAction(action),
    'city-plant-chaos-seed': (action) => postDungeonAction(action),
    'city-audience': (action) => postDungeonAction(action),
    'city-conquer': (action) => postDungeonAction(action),
    'city-govern': (action) => postDungeonAction(action),
    'sin-learn': (action) => postDungeonAction(action),
    'soul-action': (action) => postDungeonAction(action),
    'sin-pardon': (action) => postDungeonAction(action),
    'sin-full-pardon': (action) => postDungeonAction(action),
    'sin-nap': (action) => postDungeonAction(action),
    'sin-craft-mold': (action) => postDungeonAction(action),
    'sin-craft-onahole': (action) => postDungeonAction(action),
    'sin-use-onahole': (action) => postDungeonAction(action),
    'sin-lust-act': (action) => postDungeonAction(action),
    'npc-seduce': (action) => postDungeonAction(action),
    'npc-hypnotize': (action) => postDungeonAction(action),
    'npc-lust-act': (action) => postDungeonAction(action),
    'npc-infiltrate': (action) => postDungeonAction(action),
    'npc-geass': (action) => postDungeonAction(action),
    'npc-purify': (action) => postDungeonAction(action),
    'npc-corrupt': (action) => postDungeonAction(action),
    'npc-break': (action) => postDungeonAction(action),
    'npc-recruit-dette': (action) => postDungeonAction(action),
    'npc-setting': (action) => postDungeonAction(action),
    'npc-service': (action) => postDungeonAction(action),
  });

  return {
    request,
    post,
    postDungeonAction,
    resetForgeCommands: () => unconfirmed.clear(),
    roomActionHandlers,
    dungeonActionHandlers,
  };
}
