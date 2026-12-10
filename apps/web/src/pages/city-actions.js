/** Shared city command plumbing: receipt stamping and action buttons. */
export function createCityActions({ createActionButton, DUNGEON_ACTION_HANDLERS }) {
  function runCityAction(action) {
    return DUNGEON_ACTION_HANDLERS[action.id](action);
  }

  function withReceipt(city, action) {
    const requestId =
      globalThis.crypto !== undefined && typeof globalThis.crypto.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : `city-${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    return {
      ...action,
      payload: { ...(action.payload ?? {}), requestId, expectedRevision: city.revision },
    };
  }

  function cityButton(city, action) {
    if (action === undefined || action === null) {
      return null;
    }
    return createActionButton(withReceipt(city, action), runCityAction, 'action-button');
  }

  return { runCityAction, withReceipt, cityButton };
}
