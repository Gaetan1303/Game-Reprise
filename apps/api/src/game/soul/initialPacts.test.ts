import { expect, it } from 'vitest';
import { applyGlobalAction, createGameState, exportSave, restoreSave } from '../../gameState.js';
import { buildNpcChain, npcActionQuote } from '../npc/chain.js';
import { sinLustMagnitudeBonusPercent } from '../sins/engine.js';
import { awaken } from './architecture.js';
import { heritageMultiplier } from './heritages.js';
import { changePact, pactOffers, settlePacts } from './pacts.js';

const desire = 'pact.lust.desir-insatiable';
const linked = 'pact.lust.convoitise-liee';
const veil = 'pact.lust.voile-de-velours';

function setup() {
  const state = createGameState();
  state.setupComplete = true;
  state.storyFlags.PROLOGUE_DONE = true;
  state.activeView = 'hero';
  state.player.level = 10;
  state.player.sin.taint.lust = 45;
  awaken(state.player.soul, 'beasts.frost-trace');
  return state;
}

it.each([
  [desire, [10,20,30], sinLustMagnitudeBonusPercent],
  [linked, [4,8,12], s => buildNpcChain(s).settings.lustDailyCapBonus],
  [veil, [2,2,1], s => npcActionQuote(s, 'hypnotize')!.coherence],
  ['pact.beasts.jormungandr', [1.08,1.12,1.16], s => heritageMultiplier(s, 'heal-shield-power')],
  ['pact.beasts.mammon', [0.90,0.85,0.80], s => heritageMultiplier(s, 'crafting-material-cost')],
  ['pact.beasts.surtur', [1.08,1.12,1.16], s => heritageMultiplier(s, 'hero-physical-damage') / 1.15],
] satisfies [string, number[], (s: ReturnType<typeof setup>) => number][])('%s · trois degrés à zéro Résonance et reçus persistants', (id, values, read) => {
  let state = setup();
  const budget = () => ({
    pg: state.player.skillPoints, ps: state.player.soul.specialization,
    registry: state.progression,
  });
  // Comme une partie historique, le registre facultatif est initialisé à la première lecture.
  state = restoreSave(createGameState(), exportSave(state));
  applyGlobalAction(state, 'open-hero', {});
  const before = structuredClone(budget());
  const base = read(state);
  for (const [i, value] of values.entries()) {
    const operation = i ? 'deepen' : 'conclude';
    const command = { mode: 'contract', operation, id, commandId: 'pact-' + i, version: state.dungeon.version };
    const soul = state.player.soul;
    soul.coherence = 5 * (i + 1) - 1;
    expect(() => changePact(state, id, operation)).toThrow(/cohérence/);
    expect(soul.coherence).toBe(5 * (i + 1) - 1);
    soul.coherence++;
    applyGlobalAction(state, 'soul-action', command);
    state = restoreSave(createGameState(), exportSave(state));
    const once = exportSave(state);
    applyGlobalAction(state, 'soul-action', command);
    expect(exportSave(state)).toBe(once);
    expect(state.player.soul.coherence).toBe(0);
    expect(state.player.soul.resonanceResource).toBe(0);
    expect(read(state)).toBeCloseTo(value);
    applyGlobalAction(state, 'open-hero', {});
  }
  changePact(state, id, 'break');
  expect(read(state)).toBeCloseTo(base);
  state.player.soul.coherence = 5;
  changePact(state, id, 'conclude');
  expect(read(state)).toBeCloseTo(values[0]!);
  expect(budget()).toEqual(before);
});

it('vérifie les ancres et les exclusions bilatérales sans débit', () => {
  const s = setup();
  s.player.soul.active = [];
  expect(() => changePact(s, 'pact.beasts.mammon', 'conclude')).toThrow(/Héritage/);
  s.player.sin.taint.lust = 9;
  expect(() => changePact(s, desire, 'conclude')).toThrow(/Souillure/);
  s.player.sin.taint.lust = 10;
  changePact(s, desire, 'conclude');
  expect(pactOffers(s).find(p => p.id === linked)?.reason).toMatch(/Incompatible/);
  expect(() => changePact(s, linked, 'conclude')).toThrow(/Incompatible/);
  expect(s.player.soul.coherence).toBe(95);
});

it('règle dans l’ordre du catalogue avant regain, y compris après reprise, sans doubler la Souillure', () => {
  const s = setup();
  changePact(s, 'pact.beasts.jormungandr', 'conclude');
  changePact(s, desire, 'conclude');
  changePact(s, desire, 'deepen');
  s.player.soul.coherence = 1;
  settlePacts(s);
  expect(s.player.soul.contracts.map(c => c.status)).toEqual(['broken','active']);
  expect(s.player.sin.taint.lust).toBe(47);
  const copy = restoreSave(createGameState(), exportSave(s));
  settlePacts(copy);
  expect(copy.player.sin.taint.lust).toBe(47);
  expect(copy.player.soul.contracts[1].degree).toBe(2);
  copy.day++;
  settlePacts(copy);
  expect(copy.player.soul.contracts[1].degree).toBe(1);
  expect(copy.player.sin.taint.lust).toBe(49);
  expect(copy.city.history.filter(e => e.type === 'sin-pact')).toHaveLength(2);
});
