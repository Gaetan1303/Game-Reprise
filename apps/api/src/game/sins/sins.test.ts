import { describe, expect, it } from 'vitest';
import {
  SIN_DAILY_TAINT_CAP,
  SIN_TAINT_GAINS,
  sinTalentById,
} from '../../../../../packages/content/src/index.js';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { applyGlobalAction, exportSave, restoreSave } from '../../gameState.js';
import { dungeonDto } from '../dto/dungeon.js';
import { heroProgressionDto } from '../dto/heroProgression.js';
import type { SinId } from '../../../../../packages/content/src/index.js';
import {
  ensureSinState,
  effectiveReputation,
  effectiveSocialPresence,
  fullPardon,
  grantTaint,
  learnSinTalent,
  normalizeSinState,
  pardonSin,
  sinCrossoverBlockers,
  sinLustMagnitudeBonusPercent,
  sinNap,
  sinTalentActiveRank,
  sinTalentPurchaseBlockers,
  sinDto,
  resolveSinDayEnd,
} from './engine.js';

function readyState(level = 6) {
  const state = createGameState();
  state.setupComplete = true;
  state.player.level = level;
  ensureCityState(state);
  return state;
}

/** Montre la Souillure d'un Péché jusqu'au seuil visé, en respectant le plafond quotidien. */
function saturate(state: ReturnType<typeof createGameState>, sinId: SinId, target: number): void {
  let key = 0;
  const sin = ensureSinState(state.player);
  while (sin.taint[sinId] < target) {
    const granted = grantTaint(state, sinId, target - sin.taint[sinId], `test:${key++}`);
    if (granted === 0) state.day += 1;
  }
}

describe('Sin taint engine', () => {
  it('Port de reine applique le rang actif à la présence et à la réputation, puis s’éteint au Pardon', () => {
    const state = readyState(6);
    state.player.skillPoints = 10;
    state.dungeon.reputation = 40;
    const basePresence = state.player.stats.diplomacy;
    saturate(state, 'pride', 10);
    for (const [rank, bonus] of [[1, 5], [2, 8], [3, 12]] as const) {
      learnSinTalent(state, 'pride.trunk.carriage', rank);
      expect(effectiveSocialPresence(state)).toBe(basePresence + bonus);
      expect(effectiveReputation(state)).toBe(40 + bonus);
      expect(dungeonDto(state).reputation).toBe(40 + bonus);
      expect(state.dungeon.reputation).toBe(40);
      expect(heroProgressionDto(state, []).entries.find(entry => entry.id === 'pride.trunk.carriage')).toMatchObject({
        availability: 'functional', active: true, currentEffects: [`Présence et réputation · ${bonus} points`],
      });
    }
    const restored = restoreSave(state, exportSave(state));
    expect(effectiveSocialPresence(restored)).toBe(basePresence + 12);
    expect(effectiveReputation(restored)).toBe(52);
    pardonSin(restored, 'pride');
    expect(effectiveSocialPresence(restored)).toBe(basePresence);
    expect(effectiveReputation(restored)).toBe(40);
  });
  it('Abandon rend uniquement le bonus du rang actif et respecte le plafond et le pardon', () => {
    for (const rank of [0, 1, 2, 3]) {
      const state = readyState(10);
      state.player.skillPoints = 10;
      saturate(state, 'sloth', 25);
      for (let learned = 1; learned <= rank; learned += 1) learnSinTalent(state, 'sloth.trunk.abandon', learned);
      state.player.soul.coherence = 90;
      resolveSinDayEnd(state);
      expect(state.player.soul.coherence).toBe(90 + [0, 2, 3, 4][rank]!);
      state.day += 1;
      state.player.soul.coherence = 99;
      resolveSinDayEnd(state);
      expect(state.player.soul.coherence).toBe(rank ? 100 : 99);
      pardonSin(state, 'sloth');
      state.player.soul.coherence = 90;
      resolveSinDayEnd(state);
      expect(state.player.soul.coherence).toBe(90);
    }
  });
  it('attributes taint once per act and refuses repeats', () => {
    const state = readyState();
    expect(grantTaint(state, 'lust', SIN_TAINT_GAINS.scene, 'scene:s1:tender:3')).toBe(2);
    expect(grantTaint(state, 'lust', SIN_TAINT_GAINS.scene, 'scene:s1:tender:3')).toBe(0);
    expect(ensureSinState(state.player).taint.lust).toBe(2);
  });

  it('caps daily taint at 12 across all sins and resets the window each day', () => {
    const state = readyState();
    for (let index = 0; index < 7; index += 1) {
      grantTaint(state, 'lust', 2, `scene:${index}`);
    }
    expect(ensureSinState(state.player).taintToday).toBe(SIN_DAILY_TAINT_CAP);
    expect(grantTaint(state, 'lust', 2, 'scene:overflow')).toBe(0);
    state.day += 1;
    expect(grantTaint(state, 'lust', 2, 'scene:new-day')).toBe(2);
    expect(ensureSinState(state.player).taintToday).toBe(2);
  });

  it('grants the tier-crossing PG reward exactly once, even after a Pardon', () => {
    const state = readyState(2);
    const before = state.player.skillPoints;
    grantTaint(state, 'lust', 10, 'capture:first');
    expect(ensureSinState(state.player).palierReached.lust).toBe(1);
    expect(state.player.skillPoints).toBe(before + 2);
    pardonSin(state, 'lust');
    expect(ensureSinState(state.player).taint.lust).toBe(0);
    expect(ensureSinState(state.player).palierReached.lust).toBe(1);
    grantTaint(state, 'lust', 10, 'capture:second');
    expect(state.player.skillPoints).toBe(before + 2);
  });

  it('never decays taint outside of a Pardon', () => {
    const state = readyState();
    grantTaint(state, 'lust', 10, 'capture:first');
    state.day += 5;
    grantTaint(state, 'lust', 2, 'scene:later');
    expect(ensureSinState(state.player).taint.lust).toBe(12);
  });

  it('resets every sin with the full Pardon while keeping tiers, talents and objects', () => {
    const state = readyState(2);
    const minuteBefore = state.city.minuteOfDay;
    grantTaint(state, 'lust', 10, 'capture:first');
    state.day += 1;
    grantTaint(state, 'sloth', 10, 'capture:second');
    ensureSinState(state.player).molds.push({ id: 'mold-1', sourceRaiderId: 'r', archetypeId: 'a', quality: 5 });
    fullPardon(state);
    const sin = ensureSinState(state.player);
    expect(sin.taint.lust).toBe(0);
    expect(sin.taint.sloth).toBe(0);
    expect(sin.palierReached.lust).toBe(1);
    expect(sin.molds).toHaveLength(1);
    expect(state.city.minuteOfDay).toBe(minuteBefore + 60);
  });
});

describe('Sin purchases', () => {
  it('gates the trunk on taint, level and PG, then buys N1 free of charge for N2', () => {
    const state = readyState(2);
    state.player.skillPoints = 3;
    expect(sinTalentPurchaseBlockers(state, 'lust.trunk.appetite')).toContain(
      'Souillure de Luxure insuffisante (0/10).',
    );
    grantTaint(state, 'lust', 10, 'capture:first');
    learnSinTalent(state, 'lust.trunk.appetite');
    expect(state.player.skillPoints).toBe(4);
    expect(sinTalentActiveRank(state, 'lust.trunk.appetite')).toBe(1);
    learnSinTalent(state, 'lust.trunk.appetite');
    expect(state.player.skillPoints).toBe(4);
    expect(sinTalentActiveRank(state, 'lust.trunk.appetite')).toBe(2);
    learnSinTalent(state, 'lust.trunk.appetite');
    expect(state.player.skillPoints).toBe(3);
  });

  it('refuses a branch node while the trunk is unlearned and chains the second node', () => {
    const state = readyState(10);
    state.player.skillPoints = 10;
    saturate(state, 'lust', 45);
    expect(ensureSinState(state.player).taint.lust).toBe(45);
    expect(sinTalentPurchaseBlockers(state, 'lust.hands.fingers')[0]).toContain('tronc');
    learnSinTalent(state, 'lust.trunk.appetite');
    expect(() => learnSinTalent(state, 'lust.hands.edge')).toThrowError(/Doigts experts/);
    learnSinTalent(state, 'lust.hands.fingers');
    learnSinTalent(state, 'lust.hands.edge');
    expect(sinTalentActiveRank(state, 'lust.hands.edge')).toBe(1);
  });

  it('keeps unrouted nodes behind their feature flag and crowns behind the tier-IV quest', () => {
    const state = readyState(20);
    state.player.skillPoints = 50;
    for (const id of ['lust.trunk.appetite']) {
      expect(sinTalentPurchaseBlockers(state, id)[0]).toMatch(/Système requis indisponible|Souillure/);
    }
    grantTaint(state, 'gluttony', 12, 'capture:first');
    state.day += 1;
    grantTaint(state, 'gluttony', 13, 'capture:second');
    expect(sinTalentPurchaseBlockers(state, 'gluttony.trunk.throat')).toEqual([]);
    expect(sinTalentPurchaseBlockers(state, 'lust.crown.flesh-crown')[0]).toMatch(/Système requis indisponible/);
  });

  it('débloque la couronne d’avarice uniquement après la quête secrète', () => {
    const state = readyState(20);
    state.player.skillPoints = 50;
    const sin = ensureSinState(state.player);
    sin.taint.greed = 70;
    sin.learned['greed.lease.lease'] = 2;
    sin.learned['greed.market.trophy'] = 2;
    expect(sinTalentPurchaseBlockers(state, 'greed.crown.banker')).toContain('La voie du péché : avarice doit être résolue.');
    state.storyFlags.SIN_QUEST_IV_GREED = true;
    expect(sinTalentPurchaseBlockers(state, 'greed.crown.banker')).toEqual([]);
    const before = heroProgressionDto(state, []).entries.find(entry => entry.id === 'greed.crown.banker');
    expect(before).toMatchObject({ owned: false, availability: 'declared', active: false });
    expect(before?.currentEffects).toBeUndefined();
    learnSinTalent(state, 'greed.crown.banker');
    expect(sinTalentActiveRank(state, 'greed.crown.banker')).toBe(1);
    expect(state.player.skillPoints).toBe(48);
    expect(sinTalentPurchaseBlockers(state, 'lust.crown.flesh-crown')[0]).toMatch(/Système requis indisponible/);
    const learned = heroProgressionDto(state, []).entries.find(entry => entry.id === 'greed.crown.banker');
    expect(learned).toMatchObject({ owned: true, availability: 'declared', active: false });
    expect(learned?.currentEffects).toBeUndefined();
    pardonSin(state, 'greed');
    const pardoned = heroProgressionDto(state, []).entries.find(entry => entry.id === 'greed.crown.banker');
    expect(sinTalentActiveRank(state, 'greed.crown.banker')).toBe(0);
    expect(pardoned).toMatchObject({ owned: true, availability: 'declared', active: false });
    expect(pardoned?.currentEffects).toBeUndefined();
    expect(state.player.skillPoints).toBe(48);
  });

  it('locks crossovers behind their feature flag until both sins reach tier III', () => {
    const state = readyState(20);
    state.player.skillPoints = 10;
    expect(sinCrossoverBlockers(state, 'cross.flesh-and-voice')[0]).toMatch(/Système requis indisponible/);
    expect(sinCrossoverBlockers(state, 'cross.unknown')).toContain('Croisement inconnu.');
  });

  it('extinguishes effects below the taint threshold but keeps the learned rank', () => {
    const state = readyState(6);
    state.player.skillPoints = 10;
    grantTaint(state, 'lust', 12, 'capture:first');
    state.day += 1;
    grantTaint(state, 'lust', 13, 'capture:second');
    learnSinTalent(state, 'lust.trunk.appetite');
    expect(sinLustMagnitudeBonusPercent(state)).toBe(10);
    pardonSin(state, 'lust');
    expect(sinLustMagnitudeBonusPercent(state)).toBe(0);
    expect(ensureSinState(state.player).learned['lust.trunk.appetite']).toBe(1);
  });
});

describe('Lust-rooted sin tools', () => {
  it('lets the Sieste restore coherence even at zero coherence', () => {
    const state = readyState(6);
    state.player.skillPoints = 10;
    saturate(state, 'sloth', 25);
    learnSinTalent(state, 'sloth.trunk.abandon');
    grantTaint(state, 'sloth', 10, 'capture:third');
    learnSinTalent(state, 'sloth.rest.nap');
    state.player.soul.coherence = 0;
    ensureCityState(state);
    expect(sinNap(state)).toBe(8);
    expect(state.player.soul.coherence).toBe(8);
    expect(sinNap(state)).toBe(8);
    expect(state.player.soul.coherence).toBe(16);
  });

  it('molds a captured raider then crafts and uses her onahole', () => {
    const state = readyState(10);
    state.player.skillPoints = 20;
    state.player.energy = 10;
    state.dungeon.materials = 50;
    grantTaint(state, 'lust', 12, 'capture:first');
    state.day += 1;
    grantTaint(state, 'lust', 13, 'capture:second');
    state.day += 1;
    grantTaint(state, 'lust', 12, 'capture:third');
    state.day += 1;
    grantTaint(state, 'lust', 10, 'capture:fourth');
    learnSinTalent(state, 'lust.trunk.appetite');
    learnSinTalent(state, 'lust.mold.flesh-mold');
    learnSinTalent(state, 'lust.mold.flesh-mold');
    learnSinTalent(state, 'lust.mold.living-onahole');
    learnSinTalent(state, 'lust.mold.living-onahole');
    const captive = {
      id: 'captive-1',
      dungeonId: state.dungeon.id,
      roomId: null,
      name: 'Captive',
      charm: 40,
      obedience: 30,
      corruption: 0,
      fatigue: 0,
      job: 'idle' as const,
      assignedAt: null,
      stats: { strength: 5, magic: 5, espionage: 5, craft: 5, diplomacy: 5, command: 5 },
      charmed: false,
      originRaiderId: 'raider-1',
      portrait: null,
      archetypeId: 'arcane',
      level: 1,
      experience: 0,
      trainingPoints: 0,
      physicalTraits: [],
      kinks: [],
      turnOffs: [],
      skills: {},
    };
    state.dungeon.slaves.set(captive.id, captive as never);

    applyGlobalAction(state, 'sin-craft-mold', { slaveId: captive.id });
    const sin = ensureSinState(state.player);
    expect(sin.molds).toHaveLength(1);
    expect(sin.molds[0].quality).toBe(10);
    expect(() => applyGlobalAction(state, 'sin-craft-mold', { slaveId: captive.id }))
      .toThrowError(/already molded/);

    applyGlobalAction(state, 'sin-craft-onahole', { moldId: sin.molds[0].id });
    expect(sin.onaholes).toHaveLength(1);
    expect(sin.onaholes[0].uses).toBe(6);
    // Façonner l'onahole souille la Luxure de +5 (unique par objet).
    expect(sin.grantedActs.some((act) => act.startsWith('onahole:'))).toBe(true);

    const goldBefore = state.dungeon.gold;
    applyGlobalAction(state, 'sin-use-onahole', { onaholeId: sin.onaholes[0].id });
    expect(state.dungeon.gold).toBe(goldBefore + 4n);
    expect(sin.onaholes[0].uses).toBe(5);
    expect(captive.lust).toBe(10);
  });

  it('invalidates neither the onahole nor the mold bookkeeping when the captive is lost', () => {
    const state = readyState(10);
    const sin = ensureSinState(state.player);
    sin.molds.push({ id: 'mold-1', sourceRaiderId: 'gone', archetypeId: 'arcane', quality: 5 });
    sin.onaholes.push({ id: 'onahole-1', moldId: 'mold-1', uses: 3 });
    const goldBefore = state.dungeon.gold;
    applyGlobalAction(state, 'sin-use-onahole', { onaholeId: 'onahole-1' });
    expect(state.dungeon.gold).toBe(goldBefore + 4n);
    expect(sin.onaholes[0].uses).toBe(2);
  });
});

describe('Sin persistence', () => {
  it('round-trips the sin register through a save and restores defaults for legacy saves', () => {
    const state = readyState(6);
    state.player.skillPoints = 10;
    saturate(state, 'lust', 25);
    learnSinTalent(state, 'lust.trunk.appetite');
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.player.sin.taint.lust).toBe(25);
    expect(restored.player.sin.learned['lust.trunk.appetite']).toBe(1);
    expect(restored.player.sin.palierReached.lust).toBe(2);

    const legacy = JSON.parse(exportSave(state));
    delete legacy.player.sin;
    const migrated = restoreSave(createGameState(), JSON.stringify(legacy));
    expect(migrated.player.sin.taint.lust).toBe(0);
    expect(sinDto(migrated).catalog).toHaveLength(42);
  });

  it('normalizes corrupted sin payloads instead of trusting them', () => {
    const sin = normalizeSinState({
      taint: { lust: 400, sloth: -5 },
      palierReached: { lust: 9 },
      learned: { 'lust.trunk.appetite': 7, 'made.up.node': 1 },
      crossovers: ['cross.unknown'],
      molds: [{ id: 'm', sourceRaiderId: 'r', archetypeId: 'a', quality: 5 }, null],
      onaholes: [{ id: 'o', moldId: 'm', uses: -2 }],
      day: -3,
    });
    expect(sin.taint.lust).toBe(100);
    expect(sin.taint.sloth).toBe(0);
    expect(sin.palierReached.lust).toBe(0);
    expect(sin.learned).toEqual({});
    expect(sin.crossovers).toEqual([]);
    expect(sin.onaholes).toEqual([]);
    expect(sin.molds).toHaveLength(1);
    expect(sin.day).toBe(1);
    expect(sinTalentById('lust.trunk.appetite')).toBeDefined();
  });
});
