export function createActionControls({
  createElement,
  createArtwork,
  status,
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
      if (button.dataset.confirm && !globalThis.confirm(button.dataset.confirm)) {
        return;
      }
      button.disabled = true;
      status.classList.remove('is-visible');
      try {
        const result = await handler(action);
        if (action.id === 'end-day') {
          const unpaidUpkeep = BigInt(result.economy.upkeepShortfall);
          showToast(
            `Day ${result.day} ended · +${result.economy.income} Gold · ` +
              `${result.economy.upkeepPaid}/${result.economy.upkeep} upkeep paid · Raiders incoming` +
              (unpaidUpkeep > 0n ? ` · ${unpaidUpkeep} upkeep unpaid` : ''),
          );
        } else if (action.id === 'start-game') {
          showToast('Your character and first defenses are ready.');
        } else if (action.id === 'cast-spell') {
          showToast('Spell cast.');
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
