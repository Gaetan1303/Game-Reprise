import { SeededRandom } from '../../../../../packages/sim/src/index.js';

/** État sérialisable d’une activité de casino ; les règles restent indépendantes de la quête. */
export interface CasinoActivityState {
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

export interface CasinoActionResult {
  state: CasinoActivityState;
  line: string;
  result?: 'win' | 'loss' | 'push';
  tokensDelta?: number;
  finished?: boolean;
}

function cardValue(card: number): number {
  return card === 1 ? 11 : Math.min(card, 10);
}

export function casinoHandValue(cards: readonly number[]): number {
  let total = cards.reduce((sum, card) => sum + cardValue(card), 0);
  let aces = cards.filter(card => card === 1).length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

export function startCasinoActivity(game: 'blackjack' | 'dice', seed: number, tokens: number): {
  state: CasinoActivityState;
  tokens: number;
} {
  if (tokens < 2) throw new Error('Il te faut deux jetons de la maison. Tu peux observer ou quitter la table.');
  const rng = new SeededRandom(seed);
  const deck = Array.from({ length: 52 }, (_, index) => index % 13 + 1);
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng.next() * (index + 1));
    [deck[index], deck[swap]] = [deck[swap]!, deck[index]!];
  }
  return {
    state: {
      game,
      seed,
      deck: deck.slice(game === 'blackjack' ? 4 : 0),
      playerCards: game === 'blackjack' ? [deck[0]!, deck[2]!] : [],
      dealerCards: game === 'blackjack' ? [deck[1]!, deck[3]!] : [],
      turn: 'player',
      wager: 2,
      tokensBefore: tokens,
      result: null,
    },
    tokens: tokens - 2,
  };
}

export function hitBlackjack(state: CasinoActivityState): CasinoActionResult {
  if (state.game !== 'blackjack' || state.turn !== 'player') throw new Error('Aucune main de vingt-et-un active.');
  const card = state.deck.shift();
  if (card === undefined) throw new Error('Le sabot est vide ; termine ou quitte cette manche.');
  state.playerCards.push(card);
  const total = casinoHandValue(state.playerCards);
  if (total > 21) {
    state.result = 'loss';
    state.turn = 'finished';
    return {
      state,
      line: `Tu tires ${card === 1 ? 'un as' : card}. Ta main vaut ${total}. Tu dépasses vingt-et-un ; la mise est perdue.`,
      result: 'loss',
      finished: true,
    };
  }
  return { state, line: `Tu tires ${card === 1 ? 'un as' : card}. Ta main vaut ${total}.` };
}

export function standBlackjack(state: CasinoActivityState): CasinoActionResult {
  if (state.game !== 'blackjack' || state.turn !== 'player') throw new Error('Aucune main de vingt-et-un active.');
  while (casinoHandValue(state.dealerCards) < 17 && state.deck.length > 0) {
    state.dealerCards.push(state.deck.shift()!);
  }
  const player = casinoHandValue(state.playerCards);
  const dealer = casinoHandValue(state.dealerCards);
  const result = player > 21 || dealer <= 21 && dealer > player ? 'loss'
    : dealer > 21 || player > dealer ? 'win' : 'push';
  state.result = result;
  state.turn = 'finished';
  const tokensDelta = result === 'win' ? 4 : result === 'push' ? 2 : 0;
  return {
    state,
    line: `Tu as ${player}, le croupier ${dealer}. ${result === 'win' ? 'La maison te rend quatre jetons.' : result === 'push' ? 'Égalité : ta mise revient.' : 'La mise est perdue.'}`,
    result,
    tokensDelta,
    finished: true,
  };
}

export function foldBlackjack(state: CasinoActivityState): CasinoActionResult {
  if (state.game !== 'blackjack' || state.turn !== 'player') throw new Error('Aucune main de vingt-et-un active.');
  state.turn = 'abandoned';
  state.result = 'loss';
  return { state, line: 'Tu abandonnes la manche. Les deux jetons restent à la maison ; tu peux quitter la table.', result: 'loss', finished: true };
}

export function rollDice(state: CasinoActivityState, parity: 'even' | 'odd'): CasinoActionResult {
  if (state.game !== 'dice' || state.result !== null) throw new Error('Aucun pari de dés à résoudre.');
  const rng = new SeededRandom(state.seed);
  const first = Math.floor(rng.next() * 6) + 1;
  const second = Math.floor(rng.next() * 6) + 1;
  const won = (first + second) % 2 === (parity === 'even' ? 0 : 1);
  const result = won ? 'win' : 'loss';
  state.playerCards = [first, second];
  state.result = result;
  state.turn = 'finished';
  return {
    state,
    line: `Les dés donnent ${first} et ${second}, soit ${first + second} : ${won ? 'tu gagnes quatre jetons' : 'tu perds ta mise'}.`,
    result,
    tokensDelta: won ? 4 : 0,
    finished: true,
  };
}

export function foldDice(state: CasinoActivityState): CasinoActionResult {
  if (state.game !== 'dice' || state.result !== null) throw new Error('Aucun pari à retirer.');
  state.turn = 'abandoned';
  return { state, line: 'Tu retires ta mise avant le lancer. Les deux jetons reviennent dans ta bourse.', tokensDelta: state.wager, finished: true };
}
