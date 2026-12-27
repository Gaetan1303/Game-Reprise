import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState, listSlaveDtos } from '../gameState.js';
import { trainSlaveLustCommand } from './commands/characterCare.js';
import { residentSceneCatalog } from './raid/images.js';
import { slaveSceneLabel } from './assets/actTags.js';
import type { GameState } from './state/types.js';

/** Mira (slave-1) porte le pack dancer/0 : 20 dossiers acts/<tag>. */
const DANCER_PACK_TAGS = [
  'anal', 'bondage', 'breast', 'cum', 'deepthroat', 'display', 'double', 'group', 'hand',
  'hypnosis', 'kiss', 'milk', 'oral', 'overstim', 'restraint', 'rimming', 'spank', 'tease',
  'tentacle', 'vaginal',
];

function readyState(): GameState {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', { signatureId: 'blood.vital-trace' });
  return state;
}

describe('catalogue des scènes LUST des esclaves', () => {
  it('expose toutes les scènes du pack de la résidente dans lustActs, avec vignette', () => {
    const state = readyState();
    const mira = listSlaveDtos(state).find((slave) => slave.id === 'slave-1');
    expect(mira).toBeDefined();
    const acts = mira!.lustActs;
    const ids = acts.map((act) => act.id);
    for (const tag of DANCER_PACK_TAGS) {
      expect(ids).toContain(tag);
    }
    // Les actes du maître sans dossier d'images restent proposés (portrait de repli).
    for (const tag of ['undress', 'armor-break', 'magic-touch', 'toy']) {
      expect(ids).toContain(tag);
    }
    const hand = acts.find((act) => act.id === 'hand');
    expect(hand?.title).toBe(slaveSceneLabel('hand'));
    expect(hand?.image).toContain('/images/classes/dancer/0/acts/hand/');
    expect(hand?.action.id).toBe('train-slave-lust');
    expect(hand?.action.payload).toMatchObject({ slaveId: 'slave-1', act: 'hand' });
    const tease = acts.find((act) => act.id === 'tease');
    expect(tease?.image).toContain('/images/classes/dancer/0/acts/tease/');
    // Ordre : actes du maître d'abord, puis scènes de pack.
    expect(ids.indexOf('tease')).toBeLessThan(ids.indexOf('hand'));
  });

  it('retombe sur les actes de base sans vignette pour une résidente sans pack', () => {
    const state = readyState();
    const slave = state.dungeon.slaves.get('slave-1');
    expect(slave).toBeDefined();
    slave!.portrait = null;
    const acts = listSlaveDtos(state).find((entry) => entry.id === 'slave-1')!.lustActs;
    expect(acts.map((act) => act.id)).toEqual([
      'tease', 'kiss', 'spank', 'undress', 'armor-break', 'magic-touch', 'toy',
      'anal', 'vaginal', 'oral', 'breast', 'tentacle', 'bondage', 'cum',
    ]);
    expect(acts.every((act) => act.image === undefined)).toBe(true);
  });

  it('residentSceneCatalog liste tous les dossiers acts de la classe et variante du portrait', () => {
    const catalog = residentSceneCatalog('/images/classes/dancer/0/calm/0_00001_.webp');
    expect(catalog.map((entry) => entry.tag).sort()).toEqual([...DANCER_PACK_TAGS].sort());
    expect(catalog.every((entry) => entry.image?.startsWith('/images/classes/dancer/0/acts/') ?? false)).toBe(true);
    expect(residentSceneCatalog(null)).toEqual([]);
    expect(residentSceneCatalog('/images/scenes/scene-tease.webp')).toEqual([]);
  });

  it("l'entraînement LUST joue une scène du catalogue élargi et renvoie son image", () => {
    const state = readyState();
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });
    const coherence = state.player.soul.coherence;
    const slave = state.dungeon.slaves.get('slave-1')!;
    const lustBefore = slave.lust ?? 0;
    const result = trainSlaveLustCommand(state, { slaveId: 'slave-1', act: 'hand' });
    expect(result.actionScene?.image).toContain('/images/classes/dancer/0/acts/hand/');
    expect(result.actionScene?.label).toContain(slaveSceneLabel('hand'));
    expect(state.player.soul.coherence).toBe(coherence - 2);
    expect((slave.lust ?? 0)).toBeGreaterThan(lustBefore);
  });

  it("l'entraînement LUST reste refusé quand la résidente est submergée", () => {
    const state = readyState();
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });
    const slave = state.dungeon.slaves.get('slave-1')!;
    slave!.lust = 100;
    expect(() => trainSlaveLustCommand(state, { slaveId: 'slave-1', act: 'hand' }))
      .toThrow('overwhelmed');
  });
});
