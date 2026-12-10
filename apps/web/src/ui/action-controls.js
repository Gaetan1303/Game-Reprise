const ROOM_ACTION_TOASTS = {
  'build-room': () => 'Room built — a new floor joins the dungeon.',
  'place-monster': (action) =>
    `${describeOccupant(action)} now guards this room.`,
  'place-trap': (action) =>
    `${describeOccupant(action)} set in this room.`,
  'arm-trap': () => 'Trap armed.',
  'disarm-trap': () => 'Trap disarmed.',
  'remove-occupant': () => 'Room cleared.',
  'upgrade-room': () => 'Room upgraded.',
  'assign-slave': () => 'Slave assigned to this room.',
  'unassign-slave': () => 'Slave sent back to the quarters.',
  'train-slave': () => 'Charm training session complete.',
  'recover-slave': () => 'Your slave is recovering.',
  'train-monster': () => 'Monster trained — it grows stronger.',
  'evolve-monster': () => 'Monster evolved.',
  'move-room-up': () => 'Room moved up.',
  'move-room-down': () => 'Room moved down.',
};

function describeOccupant(action) {
  return action.label
    .replace(/^Free\s*·\s*/, '')
    .replace(/\s*·\s*\d+\s+Gold$/, '');
}

function manaRecoveredFrom(result) {
  const events = result?.dungeon?.raid?.events;
  if (!Array.isArray(events)) {
    return 0;
  }
  const event = [...events].reverse().find((item) => item.type === 'MANA_STOLEN');
  const amount = event?.payload?.amount;
  return typeof amount === 'number' ? amount : 0;
}

function startSpankAudio() {
  const AudioContext = globalThis.AudioContext;
  try {
    return typeof AudioContext === 'function' ? new AudioContext() : null;
  } catch {
    return null;
  }
}

function playSpankAudio(context) {
  if (context === null) {
    return;
  }
  void context.resume().then(() => {
    const now = context.currentTime;
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.12), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = Math.random() * 2 - 1;
    }

    const noise = context.createBufferSource();
    noise.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1_800, now);
    const noiseGain = context.createGain();
    noiseGain.gain.setValueAtTime(0.42, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(filter).connect(noiseGain).connect(context.destination);
    noise.start(now);
    noise.stop(now + 0.12);

    const thump = context.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(115, now);
    thump.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    const thumpGain = context.createGain();
    thumpGain.gain.setValueAtTime(0.34, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    thump.connect(thumpGain).connect(context.destination);
    thump.onended = () => {
      void context.close();
    };
    thump.start(now);
    thump.stop(now + 0.09);
  }).catch((error) => {
    globalThis.console.warn('Could not play the Spank sound effect.', error);
    void context.close();
  });
}

function showActionScene(scene, createElement) {
  const dialog = createElement('dialog', 'action-scene');
  dialog.setAttribute('aria-label', scene.label);
  const image = createElement('img');
  image.src = scene.image;
  image.alt = scene.label;
  const close = createElement('button', 'action-button', 'Continue');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.append(image, createElement('strong', undefined, scene.label), close);
  globalThis.document.body.append(dialog);
  dialog.showModal();
}

export function createActionControls({
  createElement,
  createArtwork,
  confirmAction,
  showToast,
  refresh,
  roomDialog,
  showRoomDialog,
  getSelectedDungeonRoomId,
  dungeonActionHandlers,
  roomActionHandlers,
}) {
  function createActionButton(action, handler, className = 'action-button') {
    const wrapper = createElement('div', 'action-wrap');
    const button = createElement('button', className, action.label);
    button.disabled = !action.enabled;
    if (action.confirm !== undefined) {
      button.dataset.confirm = action.confirm;
    }
    button.addEventListener('click', async () => {
      if (button.dataset.confirm !== undefined && (await confirmAction(button.dataset.confirm)) !== true) {
        return;
      }
      const isSpank = action.id === 'cast-spell' && action.payload?.spellId === 'spank';
      const spankAudio = isSpank ? startSpankAudio() : null;
      button.disabled = true;
      try {
        const result = await handler(action);
        if (result?.actionScene) showActionScene(result.actionScene, createElement);
        const roomToast = ROOM_ACTION_TOASTS[action.id];
        if (roomToast !== undefined) {
          showToast(roomToast(action));
        } else if (action.id === 'end-day') {
          const unpaidUpkeep = BigInt(result.economy.upkeepShortfall);
          showToast(
            `Day ${result.day} ended · +${result.economy.income} Gold · ` +
              `${result.economy.upkeepPaid}/${result.economy.upkeep} upkeep paid · Raiders incoming` +
              (unpaidUpkeep > 0n ? ` · ${unpaidUpkeep} upkeep unpaid` : ''),
          );
        } else if (action.id === 'start-game') {
          showToast('Your character and first defenses are ready.');
        } else if (action.id === 'cast-spell') {
          if (isSpank) {
            playSpankAudio(spankAudio);
            const recovered = manaRecoveredFrom(result);
            showToast(
              recovered > 0
                ? `Spank cast — recovered ${recovered} Mana.`
                : 'Spank cast.',
            );
          } else {
            showToast('Spell cast.');
          }
        } else if (action.id === 'shadow-strike') {
          showToast('Shadow Strike dealt damage.');
        } else if (action.id === 'advance-raid') {
          showToast('The raiders advance.');
        } else if (action.id === 'end-battle-turn') {
          showToast('The turn resolves.');
        } else if (action.id === 'battle-command') {
          showToast('Your troop received its orders.');
        } else if (action.id === 'return-to-dungeon') {
          showToast('Raid report recorded.');
        } else if (action.id === 'resolve-capture') {
          showToast('Capture resolution recorded.');
        } else if (action.id === 'perform-domination') {
          showToast('She submits to your domination.');
        } else if (action.id === 'enter-town-location') {
          showToast('Entering town location…');
        } else if (action.id === 'enter-amenity') {
          showToast('Opening room…');
        } else if (action.id === 'build-amenity') {
          showToast('Amenity built.');
        }
        if (
          action.id === 'open-room' &&
          result.room !== undefined &&
          getSelectedDungeonRoomId() === null
        ) {
          showRoomDialog(result.room);
        } else if (
          roomDialog.open &&
          result.room !== undefined &&
          getSelectedDungeonRoomId() === null
        ) {
          showRoomDialog(result.room);
        }
        await refresh();
      } catch (error) {
        if (spankAudio !== null) {
          void spankAudio.close();
        }
        showToast(error instanceof Error ? error.message : 'Action failed.', 'error');
        await refresh();
      }
    });
    wrapper.append(button);
    if (!action.enabled) {
      wrapper.append(createElement('span', 'disabled-reason', action.disabledReason));
    }
    return wrapper;
  }

  function createDungeonAction(action) {
    const handler = dungeonActionHandlers[action.id];
    if (handler === undefined) {
      throw new Error(`No frontend handler is registered for action "${action.id}".`);
    }
    const style = action.id === 'end-day'
      ? 'primary-button'
      : action.id === 'end-battle-turn'
        ? 'turn-end-button'
        : 'action-button';
    return createActionButton(action, handler, style);
  }

  function createRoomAction(action, roomId) {
    const handler = roomActionHandlers[action.id];
    if (handler === undefined) {
      throw new Error(`No frontend handler is registered for action "${action.id}".`);
    }
    const control = createActionButton(action, () => handler(roomId, action));
    if (typeof action.payload?.image !== 'string') {
      return control;
    }
    const imageFallback = action.id === 'place-trap'
      ? '/images/icons/trap_icon.webp'
      : '/images/icons/creature_icon.webp';
    const card = createElement('div', 'room-action-card');
    card.append(createArtwork(action.payload.image, action.label, 'occupant-art', imageFallback));
    card.append(control);
    return card;
  }

  return { createActionButton, createDungeonAction, createRoomAction };
}
