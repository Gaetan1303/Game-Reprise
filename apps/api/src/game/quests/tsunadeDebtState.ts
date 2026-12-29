export type TsunadeQuestStatus = 'discovered' | 'active' | 'waiting' | 'resolution' | 'completed';
export type TsunadeQuestRoute = 'love' | 'neutral' | 'betrayal' | 'domination';

export interface TsunadeCasinoRound {
  game: 'blackjack' | 'dice';
  seed: number;
  deck: number[];
  playerCards: number[];
  dealerCards: number[];
  turn: 'player' | 'dealer' | 'finished' | 'abandoned';
  wager: number;
  tokensBefore: number;
  result: 'win' | 'loss' | 'push' | null;
}

export interface TsunadeDebtState {
  version: 1;
  status: TsunadeQuestStatus;
  chapter: 1 | 2 | 3 | 4 | 5 | 6;
  nodeId: string;
  history: string[];
  clues: string[];
  decisions: Record<string, string | boolean>;
  tokens: number;
  casinoRound: TsunadeCasinoRound | null;
  checkpoint: { chapter: number; nodeId: string };
  route: TsunadeQuestRoute | null;
  neutralOutcome: 'takeover' | 'dismantle' | 'marraine-absent' | null;
  migratedFromPr57: boolean;
}

export function newTsunadeDebtState(): TsunadeDebtState {
  return {
    version: 1, status: 'active', chapter: 1, nodeId: 'ch1.tavern', history: [], clues: [],
    decisions: {}, tokens: 10, casinoRound: null,
    checkpoint: { chapter: 1, nodeId: 'ch1.tavern' }, route: null, neutralOutcome: null,
    migratedFromPr57: false,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRoute(value: unknown): value is TsunadeQuestRoute {
  return value === 'love' || value === 'neutral' || value === 'betrayal' || value === 'domination';
}

function normalizedRound(value: unknown): TsunadeCasinoRound | null {
  if (!isRecord(value) || (value.game !== 'blackjack' && value.game !== 'dice') ||
      !Number.isInteger(value.seed) || Number(value.seed) < 0 || Number(value.seed) > 0xffff_ffff ||
      !Array.isArray(value.deck) || !Array.isArray(value.playerCards) || !Array.isArray(value.dealerCards) ||
      ![...value.deck, ...value.playerCards, ...value.dealerCards].every(card => Number.isInteger(card) && Number(card) >= 1 && Number(card) <= 13) ||
      value.deck.length > 52 || value.playerCards.length > 52 || value.dealerCards.length > 52 ||
      (value.turn !== 'player' && value.turn !== 'dealer' && value.turn !== 'finished' && value.turn !== 'abandoned') ||
      value.wager !== 2 || !Number.isInteger(value.tokensBefore) || Number(value.tokensBefore) < 2 || Number(value.tokensBefore) > 99 ||
      (value.result !== null && value.result !== 'win' && value.result !== 'loss' && value.result !== 'push')) return null;
  return {
    game: value.game,
    seed: Number(value.seed),
    deck: value.deck.map(Number),
    playerCards: value.playerCards.map(Number),
    dealerCards: value.dealerCards.map(Number),
    turn: value.turn,
    wager: 2,
    tokensBefore: Number(value.tokensBefore),
    result: value.result,
  };
}

/** Restore a current state, or migrate PR57 flags without fabricating play history. */
export function normalizeTsunadeDebtState(value: unknown, flags: Readonly<Record<string, boolean>>): TsunadeDebtState | null {
  if (isRecord(value) && value.version === 1 && typeof value.nodeId === 'string' && Array.isArray(value.history) &&
      Array.isArray(value.clues) && isRecord(value.decisions) && isRecord(value.checkpoint) &&
      typeof value.chapter === 'number' && Number.isInteger(value.chapter) && value.chapter >= 1 && value.chapter <= 6 && typeof value.tokens === 'number') {
    const round = value.casinoRound === null ? null : normalizedRound(value.casinoRound);
    // PR59 could persist an abandoned table while leaving the player on the
    // blackjack/dice action node. Move only that stranded chapter-3 state to
    // its result screen; the wager, tokens, and recorded history stay intact.
    const strandedAfterAbandon = value.chapter === 3 &&
      ['ch3.blackjack', 'ch3.dice', 'ch3.casino'].includes(value.nodeId) &&
      (round?.turn === 'abandoned' || value.decisions.casinoResult === 'abandoned');
    const nodeId = strandedAfterAbandon ? 'ch3.casino-result' : value.nodeId;
    return {
      ...value,
      status: value.status === 'completed' || value.status === 'resolution' || value.status === 'waiting' || value.status === 'discovered' ? value.status : 'active',
      chapter: value.chapter as TsunadeDebtState['chapter'],
      nodeId,
      history: value.history.filter((item): item is string => typeof item === 'string').slice(-100),
      clues: [...new Set(value.clues.filter((item): item is string => typeof item === 'string'))],
      decisions: Object.fromEntries(Object.entries(value.decisions).filter(([, item]) => typeof item === 'string' || typeof item === 'boolean')),
      tokens: Math.max(0, Math.min(99, Math.trunc(value.tokens))),
      casinoRound: round,
      checkpoint: strandedAfterAbandon
        ? { chapter: 3, nodeId }
        : { chapter: Math.max(1, Math.min(6, Number(value.checkpoint.chapter) || 1)), nodeId: typeof value.checkpoint.nodeId === 'string' ? value.checkpoint.nodeId : 'ch1.tavern' },
      route: isRoute(value.route) ? value.route : null,
      neutralOutcome: value.neutralOutcome === 'takeover' || value.neutralOutcome === 'dismantle' || value.neutralOutcome === 'marraine-absent' ? value.neutralOutcome : null,
      migratedFromPr57: value.migratedFromPr57 === true,
    } as TsunadeDebtState;
  }
  const route = flags.TSUNADE_ROUTE_LOVE ? 'love'
    : flags.TSUNADE_ROUTE_NEUTRAL ? 'neutral'
      : flags.TSUNADE_ROUTE_BETRAYAL ? 'betrayal'
        : flags.TSUNADE_ROUTE_DOMINATION ? 'domination' : null;
  if (!route && !flags.TSUNADE_QUEST_STARTED) return null;
  const state = newTsunadeDebtState();
  state.migratedFromPr57 = true;
  state.status = route ? 'completed' : 'active';
  state.chapter = route ? 6 : flags.TSUNADE_DEBT_COLLECTED ? 3 : 2;
  state.nodeId = route ? 'ch6.epilogue' : flags.TSUNADE_DEBT_COLLECTED ? 'ch3.lead' : 'ch2.inquiry';
  state.checkpoint = { chapter: state.chapter, nodeId: state.nodeId };
  state.route = route;
  state.decisions.legacyFlags = true;
  if (flags.TSUNADE_DEBT_COLLECTED) state.decisions.debtPaid = true;
  return state;
}
