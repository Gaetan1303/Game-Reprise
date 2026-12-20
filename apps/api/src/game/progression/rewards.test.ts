import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { ensureNpcSnapshot } from '../npc/chain.js';
import {
  grantProgressionReward,
  hasReward,
  progressionLedgerOf,
  budgetSpentOf,
  rewardHistory,
} from './rewards.js';
import { BUDGET_ENVELOPES, budgetEnvelopeById } from './budgets.js';
import { normalizeProgressionLedger } from './normalize.js';
import { grantTaint } from '../sins/engine.js';
import { addPlayerExperience } from '../systems/hero.js';
import { gainMastery } from '../soul/architecture.js';

function baseReward(overrides: Partial<Parameters<typeof grantProgressionReward>[1]> = {}) {
  return {
    id: 'jalon-test-1',
    sourceId: 'raid-boss-1',
    sourceType: 'combat',
    budgetId: 'hero.levels',
    generalPoints: 2,
    specializationPoints: 0,
    ...overrides,
  };
}

describe('registre permanent', () => {
  it('enregistre les gains de niveaux et de maîtrise via le registre commun', () => {
    const state = createGameState();
    addPlayerExperience(state, 300, { id: 'encounter-1', sourceType: 'combat' });
    gainMastery(state, 'blood', 200);
    expect(state.player.level).toBe(3);
    expect(state.player.skillPoints).toBe(4);
    expect(state.player.soul.specialization.blood).toBe(3);
    expect(budgetSpentOf(state, 'hero.levels')).toBe(4);
    expect(budgetSpentOf(state, 'mastery', 'blood')).toBe(3);
    const restored = restoreSave(createGameState(), exportSave(state));
    addPlayerExperience(restored, 300, { id: 'encounter-1', sourceType: 'combat' });
    addPlayerExperience(restored, 0);
    gainMastery(restored, 'blood', 0);
    expect(restored.player.skillPoints).toBe(4);
    expect(restored.player.level).toBe(3);
    expect(restored.player.soul.specialization.blood).toBe(3);
    expect(restored.progression?.experience).toEqual([
      { id: 'encounter-1', sourceType: 'combat', amount: 300, day: state.day },
    ]);
  });

  it('verse tous les paliers précédemment bloqués par le niveau une seule fois', () => {
    const state = createGameState();
    state.player.level = 1;
    for (let day = 1; day <= 4; day += 1) {
      state.day = day;
      grantTaint(state, 'pride', 12, `act-${day}`);
    }
    expect(state.player.skillPoints).toBe(0);
    state.player.level = 10;
    state.day += 1;
    grantTaint(state, 'pride', 1, 'eligible');
    expect(state.player.skillPoints).toBe(6);
    expect([1, 2, 3].every(tier => hasReward(state, `sin-palier-pride-${tier}`))).toBe(true);
    const restored = restoreSave(createGameState(), exportSave(state));
    restored.day += 1;
    grantTaint(restored, 'pride', 1, 'later');
    expect(restored.player.skillPoints).toBe(6);
  });
  it('conserve les identifiants anciens au-delà de 2000 entrées après restauration', () => {
    const state = createGameState();
    const ledger = progressionLedgerOf(state);
    for (let i = 0; i < 2001; i += 1) ledger.granted[`historique-${i}`] = 0;
    expect(grantProgressionReward(state, baseReward()).granted).toBe(true);
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(Object.keys(progressionLedgerOf(restored).granted)).toHaveLength(2002);
    expect(hasReward(restored, 'historique-0')).toBe(true);
    const balance = restored.player.skillPoints;
    expect(grantProgressionReward(restored, baseReward({ id: 'historique-0' })).granted).toBe(false);
    expect(restored.player.skillPoints).toBe(balance);
  });

  it('préserve les compteurs permanents lorsque le journal récent manque', () => {
    expect(normalizeProgressionLedger({
      granted: { ancien: 0 }, totalGeneral: 51, totalSpecialization: 2,
      budgetSpent: { 'hero.levels': 51, 'mastery#blood': 2 },
    })).toEqual({
      granted: { ancien: 0 }, recent: [], totalGeneral: 51, totalSpecialization: 2,
      budgetSpent: { 'hero.levels': 51, 'mastery#blood': 2 },
    });
  });
});

describe('moteur de récompenses de progression (PROG-02)', () => {
  it('verse des PG dans l\'enveloppe et enregistre un reçu daté du jour du monde', () => {
    const state = createGameState();
    state.day = 12;
    const before = state.player.skillPoints;
    const outcome = grantProgressionReward(state, baseReward());
    expect(outcome).toMatchObject({ granted: true, reason: null });
    expect(state.player.skillPoints).toBe(before + 2);
    expect(outcome.record).toMatchObject({ id: 'jalon-test-1', day: 12, budgetId: 'hero.levels', targetPathId: null });
    expect(hasReward(state, 'jalon-test-1')).toBe(true);
    expect(budgetSpentOf(state, 'hero.levels')).toBe(2);
  });

  it('refuse la double attribution du même identifiant sans rien muter', () => {
    const state = createGameState();
    grantProgressionReward(state, baseReward());
    const before = exportSave(state);
    const outcome = grantProgressionReward(state, baseReward());
    expect(outcome.granted).toBe(false);
    expect(outcome.reason).toMatch(/déjà attribuée/);
    expect(exportSave(state)).toBe(before);
  });

  it('verse des PS dans la voie de destination, uniquement via l\'enveloppe de maîtrise', () => {
    const state = createGameState();
    const before = state.player.soul.specialization.blood ?? 0;
    const outcome = grantProgressionReward(state, baseReward({
      id: 'jalon-ps-1', sourceType: 'histoire', budgetId: 'mastery',
      generalPoints: 0, specializationPoints: 2, targetPathId: 'blood',
    }));
    expect(outcome.granted).toBe(true);
    expect(state.player.soul.specialization.blood).toBe(before + 2);
    expect(budgetSpentOf(state, 'mastery', 'blood')).toBe(2);
    expect(budgetSpentOf(state, 'mastery', 'shadows')).toBe(0);
  });

  it('exige une voie valide pour une enveloppe de PS et refuse un mélange PG+PS', () => {
    const state = createGameState();
    const before = exportSave(state);
    expect(grantProgressionReward(state, baseReward({
      id: 'jalon-ps-2', budgetId: 'mastery', generalPoints: 0, specializationPoints: 1,
    })).reason).toMatch(/voie de destination/);
    expect(grantProgressionReward(state, baseReward({
      id: 'jalon-ps-3', budgetId: 'mastery', generalPoints: 1, specializationPoints: 1, targetPathId: 'blood',
    })).reason).toMatch(/ne verse pas de PG/);
    expect(grantProgressionReward(state, baseReward({
      id: 'jalon-pg-2', budgetId: 'hero.levels', generalPoints: 1, specializationPoints: 1,
    })).reason).toMatch(/ne verse pas de PS/);
    expect(exportSave(state)).toBe(before);
  });

  it('refuse de dépasser le plafond d\'une enveloppe et suit la dépense cumulée', () => {
    const state = createGameState();
    expect(grantProgressionReward(state, baseReward({ id: 'palier-1', budgetId: 'sins.taint-paliers', generalPoints: 2 })).granted).toBe(true);
    expect(grantProgressionReward(state, baseReward({ id: 'palier-2', budgetId: 'sins.taint-paliers', generalPoints: 3 })).granted).toBe(true);
    expect(budgetSpentOf(state, 'sins.taint-paliers')).toBe(5);
    const before = state.player.skillPoints;
    const outcome = grantProgressionReward(state, baseReward({ id: 'palier-3', budgetId: 'sins.taint-paliers', generalPoints: 38 }));
    expect(outcome.granted).toBe(false);
    expect(outcome.reason).toMatch(/Plafond/);
    expect(state.player.skillPoints).toBe(before);
  });

  it('refuse enveloppe inconnue, montants invalides et identifiant vide', () => {
    const state = createGameState();
    const before = exportSave(state);
    expect(grantProgressionReward(state, baseReward({ id: 'x1', budgetId: 'budget-fantome' })).reason).toMatch(/inconnue/);
    expect(grantProgressionReward(state, baseReward({ id: 'x2', generalPoints: 0, specializationPoints: 0 })).reason).toMatch(/invalides/);
    expect(grantProgressionReward(state, baseReward({ id: 'x3', generalPoints: 1.5 })).reason).toMatch(/invalides/);
    expect(grantProgressionReward(state, baseReward({ id: '' })).reason).toMatch(/manquant/);
    expect(exportSave(state)).toBe(before);
  });

  it('borne le journal récent sans perdre l\'idempotence ni la comptabilité', () => {
    const state = createGameState();
    for (let i = 0; i < 55; i += 1) {
      const outcome = grantProgressionReward(state, baseReward({ id: `niveau-${i}`, generalPoints: 1 }));
      expect(outcome.granted).toBe(true);
    }
    const ledger = progressionLedgerOf(state);
    expect(ledger.recent).toHaveLength(50);
    expect(ledger.recent[0].id).toBe('niveau-54');
    expect(Object.keys(ledger.granted)).toHaveLength(55);
    expect(ledger.totalGeneral).toBe(55);
    expect(budgetSpentOf(state, 'hero.levels')).toBe(55);
    expect(hasReward(state, 'niveau-0')).toBe(true);
  });

  it('conserve les totaux cumulés après 51 attributions et un aller-retour de sauvegarde', () => {
    const state = createGameState();
    const skillPointsBefore = state.player.skillPoints;
    for (let i = 0; i < 51; i += 1) {
      expect(grantProgressionReward(state, baseReward({ id: `cumul-${i}`, generalPoints: 1 })).granted).toBe(true);
    }

    const before = progressionLedgerOf(state);
    expect(before.recent).toHaveLength(50);
    expect(before.totalGeneral).toBe(51);
    expect(before.totalSpecialization).toBe(0);
    expect(before.budgetSpent['hero.levels']).toBe(51);

    const restored = restoreSave(createGameState(), exportSave(state));
    const after = progressionLedgerOf(restored);
    expect(restored.player.skillPoints).toBe(skillPointsBefore + 51);
    expect(after.totalGeneral).toBe(51);
    expect(after.totalSpecialization).toBe(0);
    expect(after.budgetSpent['hero.levels']).toBe(51);
    expect(after.recent).toHaveLength(50);
    expect(rewardHistory(restored)).toHaveLength(51);
    expect(rewardHistory(restored).at(-1)?.id).toBe('cumul-0');
    expect(Object.keys(after.granted)).toHaveLength(51);
  });

  it('persiste le registre dans la sauvegarde et le restaure à l\'identique', () => {
    const state = createGameState();
    state.day = 7;
    state.npcs = ensureNpcSnapshot(state);
    grantProgressionReward(state, baseReward());
    grantProgressionReward(state, baseReward({
      id: 'jalon-ps-1', budgetId: 'mastery', generalPoints: 0, specializationPoints: 3, targetPathId: 'shadows',
    }));
    const saved = exportSave(state);
    const restored = restoreSave(createGameState(), saved);
    expect(restored.progression).toEqual(state.progression);
    expect(exportSave(restored)).toBe(saved);
    expect(hasReward(restored, 'jalon-test-1')).toBe(true);
    expect(budgetSpentOf(restored, 'mastery', 'shadows')).toBe(3);
  });

  it('démarre avec un registre vide sur une vieille sauvegarde sans réattribuer rétroactivement', () => {
    const state = createGameState();
    state.player.skillPoints = 40;
    state.player.soul.specialization.blood = 12;
    const legacy = JSON.parse(exportSave(state));
    delete legacy.progression;
    const restored = restoreSave(createGameState(), JSON.stringify(legacy));
    expect(restored.player.skillPoints).toBe(40);
    expect(restored.player.soul.specialization.blood).toBe(12);
    expect(restored.progression).toEqual({ granted: {}, recent: [], totalGeneral: 0, totalSpecialization: 0, budgetSpent: {} });
    expect(hasReward(restored, 'jalon-test-1')).toBe(false);
  });

  it('normalise un registre corrompu : entrées invalides filtrées, compteurs recalculés', () => {
    const ledger = normalizeProgressionLedger({
      recent: [
        { id: 'ok-1', budgetId: 'hero.levels', generalPoints: 2, specializationPoints: 0, day: 5, sourceId: 'a', sourceType: 'combat' },
        { id: 'ok-1', budgetId: 'hero.levels', generalPoints: 2, specializationPoints: 0, day: 5 },
        { id: '', budgetId: 'hero.levels', generalPoints: 1 },
        { id: 'bad-1', budgetId: 'hero.levels', generalPoints: -3 },
        'junk',
        null,
        { id: 'ok-2', budgetId: 'mastery', generalPoints: 0, specializationPoints: 4, targetPathId: 'laws', day: 9 },
      ],
    });
    expect(ledger.recent.map((record) => record.id)).toEqual(['ok-2', 'ok-1']);
    expect(ledger.granted).toEqual({ 'ok-1': 5, 'ok-2': 9 });
    expect(ledger.totalGeneral).toBe(2);
    expect(ledger.totalSpecialization).toBe(4);
    expect(ledger.budgetSpent).toEqual({ 'hero.levels': 2, 'mastery#laws': 4 });
    expect(normalizeProgressionLedger(null)).toEqual({
      granted: {}, recent: [], totalGeneral: 0, totalSpecialization: 0, budgetSpent: {},
    });
  });

  it('expose les enveloppes du registre budgétaire conformes à POINTS.md', () => {
    expect(BUDGET_ENVELOPES.map((envelope) => envelope.id)).toEqual([
      'hero.levels', 'sins.taint-paliers', 'sins.crossovers', 'sins.reserved', 'mastery',
    ]);
    expect(budgetEnvelopeById('hero.levels')).toMatchObject({ currency: 'pg', cap: 98, perPath: false });
    expect(budgetEnvelopeById('mastery')).toMatchObject({ currency: 'ps', cap: 25, perPath: true });
    expect(budgetEnvelopeById('inconnu')).toBeNull();
  });

  it('l\'historique renvoie les reçus du plus récent au plus ancien', () => {
    const state = createGameState();
    grantProgressionReward(state, baseReward({ id: 'a' }));
    grantProgressionReward(state, baseReward({ id: 'b' }));
    expect(rewardHistory(state).map((record) => record.id)).toEqual(['b', 'a']);
    expect(rewardHistory(createGameState())).toEqual([]);
  });

  it('raccord gameloop : les paliers de Souillure laissent des reçus dans l\'enveloppe dédiée (PROG-07)', () => {
    const state = createGameState();
    state.player.level = 10;
    const before = state.player.skillPoints;
    grantTaint(state, 'lust', 40, 'acte-palier-1');
    expect(state.player.skillPoints).toBe(before + 2);
    expect(hasReward(state, 'sin-palier-lust-1')).toBe(true);
    expect(budgetSpentOf(state, 'sins.taint-paliers')).toBe(2);
    expect(rewardHistory(state)[0]).toMatchObject({ sourceType: 'souveraineté', budgetId: 'sins.taint-paliers', generalPoints: 2 });
    grantTaint(state, 'lust', 40, 'acte-replay');
    expect(budgetSpentOf(state, 'sins.taint-paliers')).toBe(2);
  });
});
