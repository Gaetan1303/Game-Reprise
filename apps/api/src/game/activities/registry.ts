import type { Scalar } from '../narrative/types.js';
import {
  foldBlackjack,
  foldDice,
  hitBlackjack,
  rollDice,
  startCasinoActivity,
  standBlackjack,
  type CasinoActionResult,
  type CasinoActivityState,
} from './casino.js';

export interface ActivityActionResult<State = unknown> {
  state: State;
  line: string;
  result?: string;
  tokensDelta?: number;
  finished?: boolean;
}

export interface ActivityStartResult<State = unknown> {
  state: State;
  tokens?: number;
}

/** Contrat commun des activités indépendantes ; l’état reste la propriété de l’activité. */
export interface ActivityAdapter<State = unknown> {
  start(input: Record<string, Scalar>): ActivityStartResult<State>;
  inspect(state: State): unknown;
  action(state: State, action: string, args?: Record<string, Scalar>): ActivityActionResult<State>;
  interrupt(state: State): State;
  resume(state: State): State;
  resolve(state: State): unknown;
}

const activities = new Map<string, ActivityAdapter<unknown>>();

export function registerActivity(id: string, adapter: ActivityAdapter<unknown>): void {
  activities.set(id, adapter);
}

export function getActivity(id: string): ActivityAdapter<unknown> | undefined {
  return activities.get(id);
}

export function listActivities(): string[] {
  return [...activities.keys()].sort();
}

export function clearActivities(): void {
  activities.clear();
}

function stateOf(value: unknown): CasinoActivityState {
  if (typeof value !== 'object' || value === null) throw new TypeError('État de casino invalide.');
  return value as CasinoActivityState;
}

function numberArg(input: Record<string, Scalar>, key: string): number {
  const value = input[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${key} doit être numérique.`);
  return value;
}

function publicCasinoState(state: CasinoActivityState): unknown {
  return {
    game: state.game,
    turn: state.turn,
    playerCards: [...state.playerCards],
    dealerCards: [...state.dealerCards],
    result: state.result,
    wager: state.wager,
    tokensBefore: state.tokensBefore,
  };
}

function casinoAction(result: CasinoActionResult): ActivityActionResult<unknown> {
  return {
    state: result.state,
    line: result.line,
    ...(result.result === undefined ? {} : { result: result.result }),
    ...(result.tokensDelta === undefined ? {} : { tokensDelta: result.tokensDelta }),
    ...(result.finished === undefined ? {} : { finished: result.finished }),
  };
}

function resolveCasino(state: unknown): unknown {
  const current = stateOf(state);
  if (current.turn !== 'finished' && current.turn !== 'abandoned') {
    throw new Error('L’activité de casino n’est pas résolue.');
  }
  return publicCasinoState(current);
}

const blackjack: ActivityAdapter<unknown> = {
  start(input) {
    const result = startCasinoActivity('blackjack', numberArg(input, 'seed'), numberArg(input, 'tokens'));
    return { state: result.state, tokens: result.tokens };
  },
  inspect(state) {
    return publicCasinoState(stateOf(state));
  },
  action(state, action) {
    const current = stateOf(state);
    if (action === 'hit') return casinoAction(hitBlackjack(current));
    if (action === 'stand') return casinoAction(standBlackjack(current));
    if (action === 'fold') return casinoAction(foldBlackjack(current));
    throw new Error(`Action de blackjack inconnue : ${action}.`);
  },
  interrupt(state) { return state; },
  resume(state) { return state; },
  resolve: resolveCasino,
};

const dice: ActivityAdapter<unknown> = {
  start(input) {
    const result = startCasinoActivity('dice', numberArg(input, 'seed'), numberArg(input, 'tokens'));
    return { state: result.state, tokens: result.tokens };
  },
  inspect(state) {
    return publicCasinoState(stateOf(state));
  },
  action(state, action, args) {
    const current = stateOf(state);
    if (action === 'roll') {
      const parity = args?.parity;
      if (parity !== 'even' && parity !== 'odd') throw new TypeError('Parité de dés invalide.');
      return casinoAction(rollDice(current, parity));
    }
    if (action === 'fold') return casinoAction(foldDice(current));
    throw new Error(`Action de dés inconnue : ${action}.`);
  },
  interrupt(state) { return state; },
  resume(state) { return state; },
  resolve: resolveCasino,
};

export function registerCasinoActivities(): void {
  registerActivity('blackjack', blackjack);
  registerActivity('dice', dice);
}

registerCasinoActivities();
