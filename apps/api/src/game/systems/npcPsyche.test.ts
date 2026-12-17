import { describe, expect, it } from 'vitest';
import { CITY_MAX_SEEDS, CITY_RELIGION_BASE } from '../../../../../packages/domain/src/city.js';
import { normalizeNpcChainSnapshot } from '../../../../../packages/lust/src/index.js';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { buildNpcChain, commitNpcChain, npcsDto } from '../npc/chain.js';
import { npcCorruptCommand } from '../commands/npc.js';
import { resolveNpcPsycheDay } from './npcPsyche.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  ensureCityState(state);
  return state;
}

/** Pose l'état NTR persistant d'un PNJ (comme après des hypnoses réussies). */
function stageNpc(state: ReturnType<typeof createGameState>, npcId: string, patch: Record<string, unknown>): void {
  const base = normalizeNpcChainSnapshot(state.npcs, state.day);
  const states = base.states.filter((entry) => entry.npcId !== npcId);
  states.push({
    npcId,
    attachment: 0,
    convoitise: 0,
    allegiance: 'contested',
    holderId: null,
    hypnoUntilTick: 0,
    infiltrated: false,
    discretion: 100,
    suspicion: 0,
    geassed: false,
    brokenAtDay: null,
    stolenAtDay: null,
    ...patch,
  });
  state.npcs = { ...base, states };
}

describe('résolution journalière de la psyché et du clergé corrompu', () => {
  it('la messe noire nourrit le chaos, affaiblit la religion et fissure les autres membres du clergé', () => {
    const state = readyState();
    state.day = 3;
    // Mère Séraphine : psyché brisée puis corrompue (via npc-corrupt). Clergé au complet : pretresse, liane, anselme, aldous, selyne.
    stageNpc(state, 'seraphine', { psyche: 100, psycheBrokenAtDay: 1, corrupted: true, corruptedAtDay: 1 });
    const city = ensureCityState(state);
    expect(city.seeds.length).toBeLessThan(CITY_MAX_SEEDS);

    const chain = buildNpcChain(state);
    resolveNpcPsycheDay(state, chain);
    commitNpcChain(state, chain);

    // Graine de corruption produite par la brisée (tirage journalier 23,65 < 35 %).
    expect(city.seeds).toEqual([{ id: 'seed-npc-seraphine-3', plantedDay: 3, status: 'dormant' }]);
    // Messe noire : chaos +150, religion −5.
    expect(city.chaosBp).toBe(150);
    expect(city.religion).toBe(CITY_RELIGION_BASE - 5);
    const massLogs = city.history.filter((entry) => /Messe noire célébrée par « Mère Séraphine »/.test(entry.message));
    expect(massLogs).toHaveLength(1);

    // Propagation (sermons) : anselme 12,98 < 40 %, aldous 24,30 < 40 %, selyne 51,24 ≥ 40 %.
    const states = new Map(normalizeNpcChainSnapshot(state.npcs, state.day).states.map((entry) => [entry.npcId, entry]));
    expect(states.get('anselme')?.psyche).toBe(25);
    expect(states.get('aldous')?.psyche).toBe(25);
    expect(states.get('selyne')?.psyche).toBe(0);
    expect(states.get('pretresse')?.psyche).toBe(0);
    expect(states.get('liane')?.psyche).toBe(0);
    // Personne ne bascule dans ce tirage : psyché sous le seuil de rupture.
    expect(states.get('anselme')?.corrupted ?? false).toBe(false);
    expect(city.history.some((entry) => /rejoint la messe noire/.test(entry.message))).toBe(false);
  });

  it('un clergé fissuré par les sermons bascule à son tour (messe noire en cascade)', () => {
    const state = readyState();
    state.day = 3;
    stageNpc(state, 'seraphine', { psyche: 100, psycheBrokenAtDay: 1, corrupted: true, corruptedAtDay: 1 });
    // Père Anselme déjà fragilisé : 75 + 25 (sermon, tirage 12,98 < 40 %) = rupture.
    stageNpc(state, 'anselme', { psyche: 75 });

    const chain = buildNpcChain(state);
    resolveNpcPsycheDay(state, chain);
    commitNpcChain(state, chain);

    const states = new Map(normalizeNpcChainSnapshot(state.npcs, state.day).states.map((entry) => [entry.npcId, entry]));
    // Anselme : rupture + bascule automatique (tirage de corruption 32,83 < 50 %).
    expect(states.get('anselme')?.psycheBrokenAtDay).toBe(3);
    expect(states.get('anselme')?.corrupted).toBe(true);
    expect(states.get('anselme')?.corruptedAtDay).toBe(3);
    // Deux messes noires le même jour (Séraphine puis Anselme) : chaos +300, religion −10.
    const city = ensureCityState(state);
    expect(city.chaosBp).toBe(300);
    expect(city.religion).toBe(CITY_RELIGION_BASE - 10);
    const joined = city.history.filter((entry) => /rejoint la messe noire/.test(entry.message));
    expect(joined).toHaveLength(1);
    expect(joined[0]?.message).toMatch(/Père Anselme/);
  });

  it('npc-corrupt refuse non-clergé et psyché intacte, puis corrompt une brisée et journalise la bascule', () => {
    // Refus : Olga n'appartient pas au clergé.
    const refused = readyState();
    expect(() => npcCorruptCommand(refused, { npcId: 'olga' })).toThrow(/clergé/i);
    // Refus : Mère Séraphine est du clergé mais sa psyché est intacte.
    expect(() => npcCorruptCommand(refused, { npcId: 'seraphine' })).toThrow(/brisée/i);

    // Succès : psyché brisée, tirage du jour 19,69 < 70 % (40 de base + 30 de bonus « brisée »).
    const state = readyState();
    stageNpc(state, 'seraphine', { psyche: 100, psycheBrokenAtDay: 1 });
    const result = npcCorruptCommand(state, { npcId: 'seraphine' });
    expect(result.corrupted).toBe(true);
    expect(result.line).toMatch(/messe noire/i);
    const city = ensureCityState(state);
    expect(city.history.some((entry) => entry.type === 'npc-corruption' && /Mère Séraphine/.test(entry.message))).toBe(true);
    const dtoNpc = npcsDto(state).npcs.find((npc) => npc.npcId === 'seraphine');
    expect(dtoNpc?.corrupted).toBe(true);
    expect(dtoNpc?.corruptible).toBe(false);
  });
});
