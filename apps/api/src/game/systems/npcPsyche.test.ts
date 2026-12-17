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
  // Tirage constant : 0,20 → sous tous les seuils de chance (graine 35 %, sermon 40 %, bascule 50 %).
  const lucky = () => 0.2;
  const unlucky = () => 0.99;

  function psycheStates(state: ReturnType<typeof createGameState>) {
    return new Map(normalizeNpcChainSnapshot(state.npcs, state.day).states.map((entry) => [entry.npcId, entry]));
  }

  it('la messe noire nourrit le chaos, affaiblit la religion et fissure le clergé encore sain', () => {
    const state = readyState();
    state.day = 3;
    stageNpc(state, 'seraphine', { psyche: 100, psycheBrokenAtDay: 1, corrupted: true, corruptedAtDay: 1 });
    const city = ensureCityState(state);

    const chain = buildNpcChain(state);
    resolveNpcPsycheDay(state, chain, lucky);
    commitNpcChain(state, chain);

    expect(city.seeds).toEqual([{ id: 'seed-npc-seraphine-3', plantedDay: 3, status: 'dormant' }]);
    // Messe noire : chaos +150, religion −5, un seul journal.
    expect(city.chaosBp).toBe(150);
    expect(city.religion).toBe(CITY_RELIGION_BASE - 5);
    expect(city.history.filter((entry) => /Messe noire célébrée par « Mère Séraphine »/.test(entry.message))).toHaveLength(1);

    // Propagation : seuls les membres du clergé (serment de l'Église) sont fissurés.
    const states = psycheStates(state);
    for (const sister of ['pretresse', 'liane', 'anselme', 'aldous', 'sylas']) {
      expect(states.get(sister)?.psyche, sister).toBe(25);
    }
    expect(states.get('selyne')?.psyche ?? 0).toBe(0);
    expect(states.get('olga')?.psyche ?? 0).toBe(0);
    expect(states.get('anselme')?.corrupted ?? false).toBe(false);
  });

  it('une PNJ contaminée dans la journée célèbre dès demain, pas le jour même', () => {
    const state = readyState();
    state.day = 3;
    stageNpc(state, 'seraphine', { psyche: 100, psycheBrokenAtDay: 1, corrupted: true, corruptedAtDay: 1 });
    stageNpc(state, 'anselme', { psyche: 75 });
    const city = ensureCityState(state);

    const chain = buildNpcChain(state);
    resolveNpcPsycheDay(state, chain, lucky);
    commitNpcChain(state, chain);

    const states = psycheStates(state);
    expect(states.get('anselme')?.psycheBrokenAtDay).toBe(3);
    expect(states.get('anselme')?.corrupted).toBe(true);
    expect(states.get('anselme')?.corruptedAtDay).toBe(3);
    // Aujourd'hui, seule Séraphine célèbre : chaos +150 et religion −5 (pas de cascade le jour même).
    expect(city.chaosBp).toBe(150);
    expect(city.religion).toBe(CITY_RELIGION_BASE - 5);
    const joined = city.history.filter((entry) => /rejoint la messe noire/.test(entry.message));
    expect(joined).toHaveLength(1);
    expect(joined[0]?.message).toMatch(/Père Anselme.*dès demain/);

    // Demain, Anselme célèbre aussi : deux célébrantes, un seul journal.
    state.day = 4;
    const nextChain = buildNpcChain(state);
    resolveNpcPsycheDay(state, nextChain, unlucky);
    commitNpcChain(state, nextChain);
    expect(city.chaosBp).toBe(150 + 300);
    expect(city.religion).toBe(CITY_RELIGION_BASE - 5 - 10);
    expect(city.history.filter((entry) => /Messe noire célébrée par/.test(entry.message) && /Anselme/.test(entry.message))).toHaveLength(1);
  });

  it("le résultat ne dépend pas de l'ordre du catalogue : une contaminée n'en contamine pas d'autres le même jour", () => {
    const state = readyState();
    state.day = 3;
    stageNpc(state, 'seraphine', { psyche: 100, psycheBrokenAtDay: 1, corrupted: true, corruptedAtDay: 1 });
    stageNpc(state, 'anselme', { psyche: 75 });
    stageNpc(state, 'aldous', { psyche: 0 });

    const chain = buildNpcChain(state);
    // Séraphine seule tire ses 40 % de sermon ; Anselme (corrompu à l'instant) ne doit rien propager.
    resolveNpcPsycheDay(state, chain, lucky);
    commitNpcChain(state, chain);
    // 1 source × 5 cibles : aldous = 25 (une seule contamination), pas 50.
    expect(psycheStates(state).get('aldous')?.psyche).toBe(25);
  });

  it('ne produit rien dans une ville déjà gouvernée', () => {
    const state = readyState();
    stageNpc(state, 'seraphine', { psyche: 100, psycheBrokenAtDay: 1, corrupted: true, corruptedAtDay: 1 });
    const city = ensureCityState(state);
    city.mode = 'governed';
    const chain = buildNpcChain(state);
    resolveNpcPsycheDay(state, chain, lucky);
    expect(city.chaosBp).toBe(0);
    expect(city.seeds).toHaveLength(0);
  });

  it('les graines purifiées ne bloquent pas les graines des PNJ, la capacité active si', () => {
    const state = readyState();
    stageNpc(state, 'seraphine', { psyche: 100, psycheBrokenAtDay: 1 });
    const city = ensureCityState(state);
    city.seeds = Array.from({ length: CITY_MAX_SEEDS }, (_, index) => ({ id: `old-${index}`, plantedDay: 1, status: 'purified' as const }));
    resolveNpcPsycheDay(state, buildNpcChain(state), lucky);
    expect(city.seeds).toHaveLength(CITY_MAX_SEEDS + 1);

    const full = readyState();
    stageNpc(full, 'seraphine', { psyche: 100, psycheBrokenAtDay: 1 });
    const fullCity = ensureCityState(full);
    fullCity.seeds = Array.from({ length: CITY_MAX_SEEDS }, (_, index) => ({ id: `act-${index}`, plantedDay: 1, status: 'active' as const }));
    resolveNpcPsycheDay(full, buildNpcChain(full), lucky);
    expect(fullCity.seeds).toHaveLength(CITY_MAX_SEEDS);
  });

  it('annonce le stage franchi par la messe noire et met le mode à jour', () => {
    const state = readyState();
    state.day = 3;
    stageNpc(state, 'seraphine', { psyche: 100, psycheBrokenAtDay: 1, corrupted: true, corruptedAtDay: 1 });
    const city = ensureCityState(state);
    city.chaosBp = 1_950;
    resolveNpcPsycheDay(state, buildNpcChain(state), unlucky);
    expect(city.chaosBp).toBe(2_100);
    expect(city.reachedStages).toContain('whispers');
    expect(city.history.some((entry) => entry.type === 'stage' && /whispers/.test(entry.message))).toBe(true);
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
