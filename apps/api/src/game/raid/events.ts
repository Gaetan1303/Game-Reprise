import type { GameState, ActiveRaid } from '../state/types.js';

export function emitRaidEvent(
  state: Pick<GameState, 'raidEvents'>,
  active: ActiveRaid,
  eventType: string,
  payload: Readonly<Record<string, string | number | boolean>>,
): void {
  const raider = active.raid.raider;
  active.world.dispatch({
    type: 'EMIT_EVENT',
    eventType,
    payload: {
      ...payload,
      ...(raider.id === undefined ? {} : { raiderId: raider.id }),
      ...(raider.name === undefined ? {} : { raiderName: raider.name }),
      ...(raider.image === undefined ? {} : { raiderImage: raider.image }),
    },
  });
  state.raidEvents.set(active.id, [...active.world.events]);
}
