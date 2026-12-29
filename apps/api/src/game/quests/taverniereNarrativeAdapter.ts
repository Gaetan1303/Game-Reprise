import type { GameState } from '../state/types.js';
import { registerEffect, registerPredicate } from '../narrative/engine.js';
import { currentGameState } from '../narrative/runtime.js';

export type TaverniereRoute = 'love' | 'neutral' | 'yandere' | 'espionage';

export interface TaverniereRouteResult {
  line: string;
  route: TaverniereRoute;
  success?: boolean;
  slaveId?: string;
  clues?: number;
  contact?: string;
}

export interface TaverniereNarrativeBusiness {
  blockReason(state: GameState, route: TaverniereRoute): string | null;
  applyRoute(state: GameState, payload: Readonly<Record<string, unknown>>): TaverniereRouteResult & { dungeon?: unknown };
}

/** Pont génériques entre les routes déclaratives et les règles existantes. */
export function registerTaverniereNarrativeAdapter(business: TaverniereNarrativeBusiness): void {
  registerPredicate('taverniere-route-enabled', (_context, _id, args) => {
    const state = currentGameState();
    if (state === undefined) return false;
    return business.blockReason(state, args.route as TaverniereRoute) === null;
  });

  registerEffect('taverniere-route', (context, effect) => {
    const state = currentGameState();
    if (state === undefined) return false;
    const requestedSlaveId = typeof context.instance.variables.requestedSlaveId === 'string'
      ? context.instance.variables.requestedSlaveId
      : undefined;
    const result = business.applyRoute(state, {
      route: effect.args.route,
      ...(requestedSlaveId === undefined ? {} : { slaveId: requestedSlaveId }),
    });
    const payload = { ...result };
    delete payload.dungeon;
    context.instance.variables.lastResult = JSON.stringify(payload);
    delete context.instance.variables.requestedSlaveId;
    const failed = result.route === 'yandere' && result.success === false;
    return {
      nodeId: failed ? 'resolution' : `ending-${result.route}`,
      status: failed ? 'active' as const : 'completed' as const,
      wait: null,
    };
  });
}
