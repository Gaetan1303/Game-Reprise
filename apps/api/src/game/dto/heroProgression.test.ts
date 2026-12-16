import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState, dungeonDto, exportSave, restoreSave } from '../../gameState.js';
import { skills } from '../../../../../packages/content/src/skills.js';
import { soulPowers } from '../../../../../packages/content/src/soul.js';
import { sinTalents, sinCrossovers } from '../../../../../packages/content/src/sins.js';
import { gainMastery } from '../soul/architecture.js';
import { heroUpkeepDiscountPercent } from '../systems/hero.js';

const logistics = 'general.management.iron-logistics';
const bulk = 'general.management.bulk-orders';
const fracture = 'blood.blood-fracture';

function campaign() {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', { signatureId: 'blood.vital-trace' });
  applyGlobalAction(state, 'skip-tutorial');
  applyGlobalAction(state, 'open-hero');
  return state;
}

function entry(state: ReturnType<typeof campaign>, id: string) {
  return dungeonDto(state).hero.progression!.entries.find(item => item.id === id)!;
}

function action(state: ReturnType<typeof campaign>, id: string, command: string, mode?: string) {
  return entry(state, id).actions.find(candidate => candidate.id === command &&
    (mode === undefined || candidate.payload?.mode === mode))!;
}

describe('Progression du héros', () => {
  it('projette les identifiants historiques, liens déclarés et offres visibles uniquement sur la fiche', () => {
    const state = campaign();
    const { entries } = dungeonDto(state).hero.progression!;
    const ids = new Set(entries.map(item => item.id));
    expect(ids.size).toBe(entries.length);
    for (const item of [...skills, ...soulPowers, ...sinTalents, ...sinCrossovers]) expect(ids.has(item.id)).toBe(true);
    for (const item of entries) {
      expect(item.actions.some(command => command.id === 'cast-spell')).toBe(false);
      for (const requirement of item.requirements ?? []) {
        if (requirement.talentId) expect(ids.has(requirement.talentId)).toBe(true);
      }
    }
    expect(ids.has('hypnosis')).toBe(false);
    expect(entry(state, bulk)).toMatchObject({
      availability: 'declared',
      requirements: expect.arrayContaining([expect.objectContaining({ talentId: 'general.management.supply-planning', met: false })]),
    });
    applyGlobalAction(state, 'main-menu');
    expect(dungeonDto(state).hero.progression).toBeUndefined();
  });

  it('refuse sans dépenser, acquiert, améliore, active et restaure le bonus une seule fois', () => {
    const state = campaign();
    state.player.level = 2;
    expect(action(state, logistics, 'unlock-skill').enabled).toBe(false);
    expect(() => applyGlobalAction(state, 'unlock-skill', { skillId: logistics })).toThrow();
    state.player.skillPoints = 4;
    for (const name of ['unlock-skill', 'upgrade-skill', 'upgrade-skill', 'equip-skill']) {
      const command = action(state, logistics, name);
      expect(command.enabled).toBe(true);
      applyGlobalAction(state, command.id, command.payload);
    }
    expect(state.player.skillPoints).toBe(0);
    expect(heroUpkeepDiscountPercent(state)).toBe(9);
    const stale = action(state, logistics, 'unequip-skill');
    expect(() => applyGlobalAction(state, stale.id, { ...stale.payload, version: state.dungeon.version - 1 })).toThrow(/Actualisez/);
    expect(heroUpkeepDiscountPercent(state)).toBe(9);
    expect(entry(state, logistics)).toMatchObject({ rank: 3, maxRank: 3, active: true });
    expect(() => applyGlobalAction(state, 'upgrade-skill', { skillId: logistics })).toThrow(/maximum/);
    const copy = restoreSave(createGameState(), exportSave(state));
    applyGlobalAction(copy, 'open-hero');
    expect(entry(copy, logistics)).toMatchObject({ rank: 3, active: true, currentEffects: entry(state, logistics).currentEffects });
    const restoredCommand = action(copy, logistics, 'unequip-skill');
    expect(restoredCommand.payload?.version).toBe(copy.dungeon.version);
    expect(heroUpkeepDiscountPercent(copy)).toBe(9);
    expect(copy.player.skillPoints).toBe(0);
  });

  it('applique le coût déclaré de voie et conserve les deux préparations au rechargement', () => {
    const state = campaign();
    const soul = state.player.soul;
    expect(action(state, fracture, 'soul-action', 'learn').enabled).toBe(false);
    state.player.skillPoints = 3;
    gainMastery(soul, 'blood', 100);
    const learn = action(state, fracture, 'soul-action', 'learn');
    expect(learn.enabled).toBe(true);
    const payload = { ...learn.payload, commandId: 'learn-test' };
    applyGlobalAction(state, learn.id, payload);
    applyGlobalAction(state, learn.id, payload);
    expect(state.player.skillPoints).toBe(2);
    expect(soul.specialization.blood).toBe(1);
    expect(soul.learned.filter(id => id === fracture)).toHaveLength(1);
    const away = action(state, fracture, 'soul-action', 'prepare');
    expect(away.enabled).toBe(false);
    expect(() => applyGlobalAction(state, away.id, { ...away.payload, commandId: 'refused' })).toThrow(/Sanctuaire/);
    expect(soul.prepared).not.toContain(fracture);
    applyGlobalAction(state, 'open-sanctuary');
    for (const context of [undefined, 'trap']) {
      const prepare = entry(state, fracture).actions.find(candidate =>
        candidate.payload?.mode === 'prepare' && candidate.payload.context === context)!;
      expect(prepare.enabled).toBe(true);
      expect(() => applyGlobalAction(state, prepare.id, {
        ...prepare.payload, version: state.dungeon.version - 1, commandId: 'stale',
      })).toThrow(/Actualisez/);
      applyGlobalAction(state, prepare.id, { ...prepare.payload, commandId: `prep-${context}` });
    }
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.player.soul.prepared).toContain(fracture);
    expect(restored.player.soul.trapPrepared).toContain(fracture);
    expect(restored.player.skillPoints).toBe(2);
  });

  it('expose un rang gratuit des Péchés, bloque un effet déclaré et garde le pardon contextuel', () => {
    const state = campaign();
    const id = 'lust.trunk.appetite';
    state.player.skillPoints = 2;
    state.player.level = 2;
    state.player.sin!.taint.lust = 10;
    const first = action(state, id, 'sin-learn');
    expect(first.enabled).toBe(true);
    applyGlobalAction(state, first.id, first.payload);
    expect(entry(state, id)).toMatchObject({ rank: 1, cost: '0 PG', active: true });
    const second = action(state, id, 'sin-learn');
    applyGlobalAction(state, second.id, second.payload);
    expect(state.player.skillPoints).toBe(1);
    expect(entry(state, id).rank).toBe(2);
    expect(entry(state, 'envy.trunk.gaze').availability).toBe('partial');
    expect(action(state, 'envy.copy.copy', 'sin-learn').enabled).toBe(false);
    expect(() => applyGlobalAction(state, 'sin-pardon', { sinId: 'unknown' })).toThrow();
    applyGlobalAction(state, 'sin-pardon', { sinId: 'lust' });
    expect(entry(state, id)).toMatchObject({ rank: 2, active: false });
  });
});
