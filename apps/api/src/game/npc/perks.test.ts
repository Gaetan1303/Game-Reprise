import { describe, expect, it } from 'vitest';
import { normalizeNpcChainSnapshot } from '../../../../../packages/lust/src/index.js';
import { NPC_PERK_TUNING } from '../../../../../packages/content/src/index.js';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { buildNpcChain } from './chain.js';
import { npcPortrait } from './assets.js';
import {
  guardsFriendly,
  monsterCreationCost,
  monsterDiscountPercent,
  npcMoodOf,
  perkServiceStatus,
  resolveNpcPerksDay,
  runPerkService,
  seeksMarriage,
  sleepQuote,
} from './perks.js';

type State = ReturnType<typeof createGameState>;

function readyState(): State {
  const state = createGameState();
  state.setupComplete = true;
  ensureCityState(state);
  state.dungeon.gold = 1_000n;
  return state;
}

function stageNpc(state: State, npcId: string, patch: Record<string, unknown>): void {
  const base = normalizeNpcChainSnapshot(state.npcs, state.day);
  const states = base.states.filter((entry) => entry.npcId !== npcId);
  states.push({
    npcId,
    attachment: 0,
    convoitise: 0,
    allegiance: 'holder',
    holderId: null,
    hypnoUntilTick: 0,
    infiltrated: false,
    discretion: 100,
    suspicion: 0,
    geassed: false,
    brokenAtDay: null,
    geassAtDay: null,
    ...patch,
  });
  state.npcs = { ...base, states };
}

const love = { attachment: 80 };
const broken = { attachment: 100, brokenAtDay: 1 };

describe('npcMoodOf', () => {
  it('is normal by default, love at the in_love stage, broken once broken', () => {
    const state = readyState();
    stageNpc(state, 'taverniere', love);
    stageNpc(state, 'ysolt', broken);
    stageNpc(state, 'kaede', { psyche: 100, psycheBrokenAtDay: 2 });
    const chain = buildNpcChain(state);
    expect(npcMoodOf(chain.dto('olivier'))).toBe('normal');
    expect(npcMoodOf(chain.dto('taverniere'))).toBe('love');
    expect(npcMoodOf(chain.dto('ysolt'))).toBe('broken');
    expect(npcMoodOf(chain.dto('kaede'))).toBe('broken');
  });
});

describe('taverne : dormir sur place', () => {
  it('discounts the night more for a lover and most for a broken keeper', () => {
    expect(sleepQuote('normal').price).toBe(20n);
    expect(sleepQuote('love').price).toBe(10n);
    expect(sleepQuote('broken').price).toBe(4n);
  });

  it('charges the discounted price, restores coherence and refuses when too poor', () => {
    const state = readyState();
    stageNpc(state, 'taverniere', love);
    state.player.soul.coherence = 40;
    const before = state.dungeon.gold;
    runPerkService(state, 'taverniere', 'sleep-over');
    expect(before - state.dungeon.gold).toBe(10n);
    expect(state.player.soul.coherence).toBeGreaterThanOrEqual(60);

    const poor = readyState();
    poor.dungeon.gold = 3n;
    expect(() => runPerkService(poor, 'taverniere', 'sleep-over')).toThrow(/coûte/);
  });

  it('slips in sometimes: more often when broken than when in love, never when normal', () => {
    function slipRate(patch: Record<string, unknown>): number {
      let slips = 0;
      const nights = 200;
      const state = readyState();
      for (let night = 1; night <= nights; night += 1) {
        state.day = night;
        state.city.minuteOfDay = 600;
        state.city.rngCounter = 0;
        state.dungeon.gold = 1_000n;
        state.player.soul.coherence = 10;
        stageNpc(state, 'ysolt', patch);
        const line = runPerkService(state, 'ysolt', 'sleep-over');
        if (/se glisse/.test(line)) slips += 1;
      }
      return slips / nights;
    }
    expect(slipRate({})).toBe(0);
    const lover = slipRate(love);
    const brokenRate = slipRate(broken);
    expect(lover).toBeGreaterThan(0.1);
    expect(lover).toBeLessThan(0.4);
    expect(brokenRate).toBeGreaterThan(0.35);
    expect(brokenRate).toBeGreaterThan(lover);
  });

  it('a broken keeper wants to marry the hero instead of her husband, announced once', () => {
    const state = readyState();
    stageNpc(state, 'ysolt', { ...broken, holderId: 'joran' });
    const city = ensureCityState(state);
    for (let day = 1; day <= 3; day += 1) {
      state.day = day;
      const chain = buildNpcChain(state);
      resolveNpcPerksDay(state, chain);
    }
    expect(seeksMarriage(state, 'ysolt')).toBe(true);
    const notes = city.history.filter((entry) => /veut désormais vous épouser/.test(entry.message));
    expect(notes).toHaveLength(1);
    expect(notes[0]?.message).toMatch(/Joran/);

    const lover = readyState();
    stageNpc(lover, 'ysolt', { ...love, holderId: 'joran' });
    resolveNpcPerksDay(lover, buildNpcChain(lover));
    expect(seeksMarriage(lover, 'ysolt')).toBe(false);
  });
});

describe('compatibilité avec les breaks (kill = le partenaire meurt)', () => {
  it('a keeper whose husband was killed by the break is free, not leaving him', () => {
    const state = readyState();
    stageNpc(state, 'ysolt', { ...broken, holderId: 'joran', betrayalOutcome: 'kill', holderKilledAtDay: 1 });
    state.npcs = { ...normalizeNpcChainSnapshot(state.npcs, state.day), deadIds: ['joran'] };
    const chain = buildNpcChain(state);
    // La PNJ elle-même reste vivante et brisée : ses avantages restent actifs.
    expect(npcMoodOf(chain.dto('ysolt'))).toBe('broken');
    resolveNpcPerksDay(state, chain);
    const note = ensureCityState(state).history.find((entry) => /vous épouser/.test(entry.message));
    expect(note?.message).toMatch(/libre depuis la mort de Joran/);
    expect(note?.message).not.toMatch(/plutôt que de rester/);
  });

  it('keeps a broken NPC broken after her attachment decays below the love stage', () => {
    const state = readyState();
    stageNpc(state, 'taverniere', { attachment: 10, brokenAtDay: 3, betrayalOutcome: 'denounce' });
    expect(npcMoodOf(buildNpcChain(state).dto('taverniere'))).toBe('broken');
  });
});

describe('garde et chevalier de l’ordre', () => {
  it('leave the hero alone in the street once one of them is won over', () => {
    const state = readyState();
    expect(guardsFriendly(state)).toBe(false);
    stageNpc(state, 'olivier', love);
    expect(guardsFriendly(state)).toBe(true);
  });

  it('offer training, report forgery and influence only once conquered, once a day', () => {
    const state = readyState();
    expect(perkServiceStatus(state, 'kaede', 'guard-training').visible).toBe(false);
    expect(() => runPerkService(state, 'kaede', 'guard-training')).toThrow();

    stageNpc(state, 'kaede', love);
    const xpBefore = state.player.experience;
    runPerkService(state, 'kaede', 'guard-training');
    const gain = NPC_PERK_TUNING.guards.trainingBaseXp.love + NPC_PERK_TUNING.guards.trainingXpPerLevel.love * state.player.level;
    expect(state.player.experience - xpBefore).toBe(gain);
    expect(() => runPerkService(state, 'kaede', 'guard-training')).toThrow(/Déjà fait/);
    state.day += 1;
    expect(perkServiceStatus(state, 'kaede', 'guard-training').reason).toBe('');
  });

  it('lets the hero rewrite reports and shape the surroundings of the city', () => {
    const state = readyState();
    stageNpc(state, 'olivier', broken);
    const city = ensureCityState(state);
    state.searchHeat = 5;
    city.infamy = 20;
    runPerkService(state, 'olivier', 'alter-reports');
    expect(state.searchHeat).toBe(5 - NPC_PERK_TUNING.guards.reportsHeatCut);
    expect(city.infamy).toBe(20 - NPC_PERK_TUNING.guards.reportsInfamyCut);

    const defense = city.defense;
    runPerkService(state, 'olivier', 'influence-surroundings');
    expect(city.defense).toBe(defense - NPC_PERK_TUNING.guards.influenceDefenseCut);
    expect(city.chaosBp).toBe(NPC_PERK_TUNING.guards.influenceChaosBp);
  });
});

describe('guilde des aventuriers', () => {
  it('gives monster materials from the private office, more when broken', () => {
    const lover = readyState();
    stageNpc(lover, 'receptionist', love);
    const base = lover.dungeon.materials;
    runPerkService(lover, 'receptionist', 'private-office');
    expect(lover.dungeon.materials - base).toBe(NPC_PERK_TUNING.guild.officeMaterials.love);

    const wreck = readyState();
    stageNpc(wreck, 'receptionist', broken);
    const baseBroken = wreck.dungeon.materials;
    runPerkService(wreck, 'receptionist', 'private-office');
    expect(wreck.dungeon.materials - baseBroken).toBe(NPC_PERK_TUNING.guild.officeMaterials.broken);
    expect(() => runPerkService(wreck, 'receptionist', 'private-office')).toThrow(/Déjà fait/);
  });

  it('discounts monster creation: 15 % in love, 40 % broken, rounded up', () => {
    const state = readyState();
    expect(monsterCreationCost(state, 'goblin-guard')).toBe(250n);
    stageNpc(state, 'receptionist', love);
    expect(monsterCreationCost(state, 'goblin-guard')).toBe(213n);
    stageNpc(state, 'receptionist', broken);
    expect(monsterCreationCost(state, 'goblin-guard')).toBe(150n);
  });

  it('a broken receptionist smuggles monsters into the city for profit', () => {
    const state = readyState();
    stageNpc(state, 'receptionist', broken);
    const city = ensureCityState(state);
    const gold = state.dungeon.gold;
    resolveNpcPerksDay(state, buildNpcChain(state));
    expect(city.chaosBp).toBe(NPC_PERK_TUNING.guild.smugglingChaosBp);
    expect(state.dungeon.gold - gold).toBe(NPC_PERK_TUNING.guild.smugglingGold);
    expect(city.history.some((entry) => /commerce parallèle/.test(entry.message))).toBe(true);

    const calm = readyState();
    stageNpc(calm, 'receptionist', love);
    resolveNpcPerksDay(calm, buildNpcChain(calm));
    expect(ensureCityState(calm).chaosBp).toBe(0);
  });
});

describe('disponibilité des avantages après décès ou changement de rôle', () => {
  it('une PNJ décédée repasse à normal : plus de ristourne, plus de service, plus de rue paisible', () => {
    const state = readyState();
    stageNpc(state, 'receptionist', love);
    expect(monsterDiscountPercent(state)).toBe(NPC_PERK_TUNING.guild.monsterDiscountPercent.love);
    expect(perkServiceStatus(state, 'receptionist', 'private-office').visible).toBe(true);
    // Décès : l'avantage permanent disparaît avec la personne (deadIds du snapshot).
    const deadReceptionist = normalizeNpcChainSnapshot(state.npcs, state.day);
    state.npcs = { ...deadReceptionist, deadIds: ['receptionist'] };
    expect(monsterDiscountPercent(state)).toBe(NPC_PERK_TUNING.guild.monsterDiscountPercent.normal);
    expect(perkServiceStatus(state, 'receptionist', 'private-office').visible).toBe(false);
    // La garde conquise puis décédée ne protège plus la rue.
    stageNpc(state, 'kaede', love);
    expect(guardsFriendly(state)).toBe(true);
    const deadKaede = normalizeNpcChainSnapshot(state.npcs, state.day);
    state.npcs = { ...deadKaede, deadIds: ['kaede'] };
    expect(guardsFriendly(state)).toBe(false);
  });

  it('une absence temporaire (mission, déplacement) ne retire pas un avantage permanent', () => {
    const state = readyState();
    stageNpc(state, 'receptionist', broken);
    // La PNJ est ailleurs : le lien (et donc l'avantage) reste en place.
    state.surface.knownNpcs.receptionist = 'en-mission';
    expect(monsterDiscountPercent(state)).toBe(NPC_PERK_TUNING.guild.monsterDiscountPercent.broken);
  });
});

describe('portrait de profil', () => {
  it('switches to the broken image for broken NPCs and keeps the calm one otherwise', () => {
    for (const npcId of ['taverniere', 'kaede', 'receptionist', 'olivier']) {
      const calm = npcPortrait(npcId, 'calm');
      const wrecked = npcPortrait(npcId, 'broken');
      expect(calm, npcId).toMatch(/\/calm\//);
      expect(wrecked, npcId).toMatch(/\/broken\//);
      expect(npcPortrait(npcId)).toBe(calm);
    }
  });
});
