import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState } from '../../gameState.js';
import { soulPreparation } from './powerRules.js';
import { spiritualLoad } from './charge.js';

function start(id = 'blood.vital-trace') {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', { signatureId: id });
  applyGlobalAction(state, 'skip-tutorial');
  return state;
}

function command(state: ReturnType<typeof start>, payload: Record<string, unknown>) {
  const version = state.dungeon.version;
  return applyGlobalAction(state, 'soul-action', { commandId: `prep-${version}`, version, ...payload });
}

describe('limites de préparation des pouvoirs', () => {
  it('borne la préparation des pièges à la limite globale du contexte trap', () => {
    const state = start();
    applyGlobalAction(state, 'open-sanctuary');
    const soul = state.player.soul;
    soul.trapPrepared = ['blood.blood-fracture', 'shadows.veil-strike', 'void.conceptual-rupture'];
    const full = soulPreparation(state, 'blood.crimson-mark', 'trap');
    expect(full.reason).toMatch(/emplacements/);
    soul.trapPrepared = ['blood.blood-fracture', 'shadows.veil-strike'];
    expect(soulPreparation(state, 'blood.crimson-mark', 'trap').reason).toBeUndefined();
  });

  it('interdit la préparation hors Sanctuaire', () => {
    const state = start();
    const refused = soulPreparation(state, 'blood.crimson-mark', 'trap');
    expect(refused.reason).toMatch(/Sanctuaire/);
    expect(() => command(state, { mode: 'prepare', id: 'blood.crimson-mark', context: 'trap' })).toThrow(/Sanctuaire/);
  });

  it('bascule la préparation sans dupliquer un pouvoir dans la même liste', () => {
    const state = start();
    applyGlobalAction(state, 'open-sanctuary');
    const initiallyPrepared = state.player.soul.prepared.includes('blood.crimson-mark');
    command(state, { mode: 'prepare', id: 'blood.crimson-mark' });
    expect(state.player.soul.prepared.includes('blood.crimson-mark')).toBe(!initiallyPrepared);
    command(state, { mode: 'prepare', id: 'blood.crimson-mark' });
    expect(state.player.soul.prepared.includes('blood.crimson-mark')).toBe(initiallyPrepared);
    expect(state.player.soul.prepared.filter((id) => id === 'blood.crimson-mark')).toHaveLength(1);
  });

  it('documente prepared et trapPrepared : deux bascules indépendantes pour un même pouvoir', () => {
    const state = start();
    applyGlobalAction(state, 'open-sanctuary');
    const soul = state.player.soul;
    // Au Premier Éveil, le sort de rang I est préparé dans les deux contextes.
    expect(soul.prepared).toContain('blood.crimson-mark');
    expect(soul.trapPrepared).toContain('blood.crimson-mark');
    // Retrait du contexte piège uniquement.
    command(state, { mode: 'prepare', id: 'blood.crimson-mark', context: 'trap' });
    expect(soul.trapPrepared).not.toContain('blood.crimson-mark');
    expect(soul.prepared).toContain('blood.crimson-mark');
    // Réarmement du piège, puis retrait du contexte combat : les deux listes restent indépendantes.
    command(state, { mode: 'prepare', id: 'blood.crimson-mark', context: 'trap' });
    command(state, { mode: 'prepare', id: 'blood.crimson-mark' });
    expect(soul.trapPrepared).toContain('blood.crimson-mark');
    expect(soul.prepared).not.toContain('blood.crimson-mark');
  });

  it('documente les catégories de charge implémentées : seules les signatures sont facturées', () => {
    const state = start('beasts.frost-trace');
    state.player.soul.assimilated.push('shadows.umbral-trace');
    state.player.soul.active = ['beasts.frost-trace', 'shadows.umbral-trace'];
    const load = spiritualLoad(state);
    expect(load.categories).toEqual({ signature: load.used, skill: 0, spell: 0, pact: 0 });
  });
});
