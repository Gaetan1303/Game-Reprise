import type { RoomActionId, RoomAction, DungeonAction } from '../../../../../packages/contracts/src/rooms.js';

export function makeAction(
  id: RoomActionId,
  label: string,
  enabled: boolean,
  disabledReason: string,
  payload?: Readonly<Record<string, string | number | boolean>>,
  confirm?: string,
): RoomAction {
  return {
    id,
    label,
    enabled,
    ...(enabled ? {} : { disabledReason }),
    ...(payload === undefined ? {} : { payload }),
    ...(confirm === undefined ? {} : { confirm }),
  };
}

export function makeDungeonAction(
  id: DungeonAction['id'],
  label: string,
  enabled: boolean,
  disabledReason: string,
  payload?: Readonly<Record<string, string | number | boolean>>,
): DungeonAction {
  return {
    id,
    label,
    enabled,
    ...(enabled ? {} : { disabledReason }),
    ...(payload === undefined ? {} : { payload }),
  };
}
