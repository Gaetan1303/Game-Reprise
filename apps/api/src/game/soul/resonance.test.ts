import { afterEach, beforeEach, expect, it } from 'vitest';
import { applyGlobalAction, createGameState, dungeonDto, exportSave, restoreSave } from '../../gameState.js';
import { npcHypnotizeCommand, npcSeduceCommand } from '../commands/npc.js';
import { shadowStrikeDamage } from '../systems/hero.js';
import { awaken } from './architecture.js';
import { pactCatalog, type PactDefinition, type PactDegree } from './catalog.js';
import { resolveLoad, spiritualLoad } from './charge.js';
import { heritageMaterialCost } from './heritages.js';
import { changePact, pactOffers, settlePacts } from './pacts.js';
import { quotePower, recoverResonance, usePower, type PowerCost } from './resources.js';
import { soulCommand } from './sanctuary.js';
import { combatSpellBonusPercent } from './spellbook.js';

// Catalogue isolé du fichier de test, supprimé après chaque scénario.
const degree: PactDegree = {
  spirit: { load: 5, resonanceMax: 10, modifiers: [
    { kind: 'cost', action: 'npc-hypnotize', resource: 'coherence', delta: -2 },
    { kind: 'cost', action: 'npc-gift', resource: 'mana', delta: 2 },
    { kind: 'cost', action: 'npc-gift', resource: 'resonance', delta: 3 },
    { kind: 'excludes', category: 'pact', id: 'test.other' },
  ] },
  costs: [{ resource: 'coherence', amount: 1 }], effects: 'Test', obligations: 'Test',
  bonuses: { 'hero-physical-damage': 50, 'heal-shield-power': 20, 'crafting-material-cost': -20 },
  requirement: () => undefined,
  activation: {
    label: 'Test', costs: [{ resource: 'coherence', amount: 1 }],
    reason: () => undefined, apply: state => { state.player.mana++; },
    recovery: { event: 'test.contract', amount: 2, interval: 60, allowed: () => true },
  },
  upkeep: state => { state.player.soul.coherence -= 2; },
};
const pact: PactDefinition = {
  id: 'test.contract', title: 'Test', patron: 'Test', anchor: 'heritage', discovered: () => true,
  degrees: [degree, { ...degree, spirit: { load: 10, resonanceMax: 15 } },
    { ...degree, spirit: { load: 25, capacity: 35, resonanceMax: 8 } }],
  talents: [{ id: 'test.talent', title: 'Test', degree: 1, pg: 1, ps: 1, path: 'shadows',
    spirit: { load: 0, capacity: 2 }, requirement: () => undefined, afterBreak: 'dormant' }],
  rupture: { description: 'Test', reason: () => undefined, apply: state => { state.player.soul.coherence--; } },
};
const count = pactCatalog.length;
beforeEach(() => {
  (pactCatalog as PactDefinition[]).push(pact, { ...pact, id: 'test.other', degrees: [
    { ...degree, spirit: { load: 1 } }, degree, degree,
  ] });
});
afterEach(() => { (pactCatalog as PactDefinition[]).splice(count); });

function setup() {
  const state = createGameState();
  state.setupComplete = true;
  state.storyFlags.PROLOGUE_DONE = true;
  state.activeView = 'hero';
  awaken(state.player.soul, 'shadows.umbral-trace');
  return state;
}
function signed() {
  const state = setup();
  changePact(state, pact.id, 'conclude');
  return state;
}

it('remplace les degrés, borne sans remplir et conserve le budget de progression', () => {
  const state = signed();
  const soul = state.player.soul;
  const before = structuredClone(state.progression);
  expect(spiritualLoad(state).resonanceResource).toEqual({ current: 0, maximum: 10 });
  soul.resonanceResource = 10;
  changePact(state, pact.id, 'deepen');
  expect(spiritualLoad(state)).toMatchObject({ used: 24, resonanceResource: { current: 10, maximum: 15 } });
  changePact(state, pact.id, 'deepen');
  expect(spiritualLoad(state)).toMatchObject({ used: 39, available: 36, resonanceResource: { current: 8, maximum: 8 } });
  expect(soul.contracts).toHaveLength(1);
  expect(() => changePact(state, pact.id, 'deepen')).toThrow();
  changePact(state, pact.id, 'break');
  expect(soul.resonanceResource).toBe(0);
  expect(spiritualLoad(state).used).toBe(14);
  expect(state.progression).toEqual(before);
});

it('refuse une incompatibilité ou une opération imposée sans débit', () => {
  const state = signed();
  const before = exportSave(state);
  expect(() => changePact(state, 'test.other', 'conclude')).toThrow(/incompatible/);
  expect(() => changePact(state, pact.id, 'imposed')).toThrow();
  expect(exportSave(state)).toBe(before);
});

it('agrège 7 + 7 avant paiement et restaure les effets, l’or et le temps en cas d’erreur', () => {
  const state = signed();
  state.player.soul.resonanceResource = 10;
  const unit = { resource: 'resonance', amount: 7 } as const;
  const before = exportSave(state);
  expect(quotePower(state, 'test', [unit, unit]).resonance).toBe(14);
  expect(() => usePower(state, 'test', [unit, unit], () => state.nextId())).toThrow(/Résonance/);
  const costs: PowerCost[] = [unit, { resource: 'gold', amount: 2n }, { resource: 'minutes', amount: 5 }];
  expect(() => usePower(state, 'test', costs, () => {
    state.nextId();
    state.player.soul.contracts.length = 0;
    throw new Error('test');
  })).toThrow('test');
  expect(exportSave(state)).toBe(before);
  usePower(state, 'test', costs, () => undefined);
  expect(state.player.soul.resonanceResource).toBe(3);
  expect(spiritualLoad(state).used).toBe(19);
});

it('borne la récupération à l’heure du monde et conserve les échéances au rechargement', () => {
  const state = signed();
  const rule = { event: 'test', interval: 60, amount: 7, allowed: () => true };
  expect(recoverResonance(state, rule)).toBe(7);
  settlePacts(state);
  const copy = restoreSave(createGameState(), exportSave(state));
  settlePacts(copy);
  expect(copy.player.soul.coherence).toBe(97);
  expect(recoverResonance(copy, rule)).toBe(0);
  copy.city.minuteOfDay += 60;
  expect(recoverResonance(copy, rule)).toBe(3);
  copy.day++;
  settlePacts(copy);
  expect(copy.player.soul.coherence).toBe(95);
});

it('utilise le même coût réduit pour le DTO et la commande PNJ', () => {
  const state = signed();
  state.surface.position = 'city';
  state.surface.visited.push('city');
  state.surface.district = 'city-streets';
  state.surface.knownNpcs.neela = 'city-streets';
  state.player.soul.coherence = 2;
  const npc = dungeonDto(state).npcs.npcs.find(n => n.npcId === 'neela')!;
  expect(npc.actions.find(a => a.id === 'hypnotize')).toMatchObject({ enabled: true, cost: '1 COH' });
  npcHypnotizeCommand(state, { npcId: 'neela' });
  expect(state.player.soul.coherence).toBe(1);
});

it('affiche et débite toutes les composantes ajoutées au cadeau, sans paiement partiel', () => {
  const state = signed();
  state.surface.position = 'city';
  state.surface.visited.push('city');
  state.surface.district = 'city-streets';
  state.surface.knownNpcs.neela = 'city-streets';
  const npc = () => dungeonDto(state).npcs.npcs.find(n => n.npcId === 'neela')!;
  const give = () => npcSeduceCommand(state, { npcId: 'neela', gift: true });
  state.player.soul.coherence = 2;
  state.player.soul.resonanceResource = 2;
  state.player.mana = 2;
  state.dungeon.gold = 10n;
  expect(npc()).toMatchObject({ giftAvailable: false, giftCost: '2 COH + 10 or + 3 Résonance + 2 mana' });
  const before = exportSave(state);
  expect(give).toThrow(/Résonance/);
  expect(exportSave(state)).toBe(before);
  state.player.soul.resonanceResource++;
  expect(npc().giftAvailable).toBe(true);
  give();
  expect(state.player.soul).toMatchObject({ coherence: 0, resonanceResource: 0 });
  expect(state.dungeon.gold).toBe(0n);
  expect(state.player.mana).toBe(0);
});

it('applique les passifs hors équipement, même à zéro Résonance', () => {
  const state = signed();
  state.player.soul.active = [];
  const base = createGameState();
  expect(shadowStrikeDamage(state)).toBeGreaterThan(shadowStrikeDamage(base));
  expect(heritageMaterialCost(state, 10)).toBe(8);
  for (const effect of ['heal', 'buff'] as const) {
    const spell = { id: 'test', title: '', image: '', tags: [], cooldownTicks: 1, manaCost: 1, effect, magnitude: 10, durationTicks: 1, requiredLevel: 1 };
    expect(combatSpellBonusPercent(state, spell, { lust: 0, statuses: [] }, 0)).toBeCloseTo(20);
  }
  expect(quotePower(state, 'free', []).reason).toBeUndefined();
  expect(quotePower(state, 'paid', [{ resource: 'resonance', amount: 1 }]).reason).toBeTruthy();
});

it('migre deux fois sans attribuer de contrat et garde les jalons et le rituel', () => {
  const state = setup();
  state.player.soul.active.push('beasts.frost-trace');
  state.player.soul.assimilated = [...state.player.soul.active];
  expect(spiritualLoad(state)).toMatchObject({ used: 40, capacity: 40 });
  state.player.soul.milestones.push('prologue');
  state.player.soul.ritual = { mode: 'stabilize', due: 900, ids: [], target: null, attending: false };
  const old = JSON.parse(exportSave(state));
  for (const key of ['contracts', 'resonanceResource', 'recoveryMinutes']) delete old.player.soul[key];
  const copy = restoreSave(createGameState(), JSON.stringify(old));
  const twice = restoreSave(createGameState(), exportSave(copy));
  expect(twice.player.soul).toEqual(state.player.soul);
  expect(dungeonDto(twice).hero.soul.resonance).toEqual(['prologue']);
});

it('ne rejoue pas la conclusion avec le même reçu', () => {
  const state = setup();
  const payload = { mode: 'contract', operation: 'conclude', id: pact.id, version: state.dungeon.version, commandId: 'test' };
  applyGlobalAction(state, 'soul-action', payload);
  const once = exportSave(state);
  applyGlobalAction(state, 'soul-action', payload);
  expect(exportSave(state)).toBe(once);
});

it('contrôle limites individuelles et doublons même si la capacité suffit', () => {
  const source = { category: 'pact', id: 'test', title: 'test', load: 1, rank: 2,
    modifiers: [{ kind: 'limit', category: 'pact', metric: 'rank', maximum: 1 }] } as const;
  expect(resolveLoad(1, 100, 0, 0, [source]).violations).toHaveLength(1);
  expect(() => resolveLoad(1, 100, 0, 0, [source, source])).toThrow(/double/);
});

it('débite le registre PG/PS une fois et garde le talent dormant sans rembourser', () => {
  const state = signed();
  state.player.skillPoints = 2;
  state.player.soul.specialization.shadows = 2;
  changePact(state, pact.id, 'learn', 'test.talent');
  expect(spiritualLoad(state).capacity).toBe(42);
  expect(() => changePact(state, pact.id, 'learn', 'test.talent')).toThrow();
  changePact(state, pact.id, 'break');
  expect(spiritualLoad(state).capacity).toBe(40);
  expect(state.player.skillPoints).toBe(1);
  expect(state.player.soul.specialization.shadows).toBe(1);
  expect(state.player.soul.contracts[0].talents).toEqual(['test.talent']);
});

it('lie le paiement, le pouvoir actif et la récupération à une même échéance', () => {
  const state = signed();
  state.player.mana = 1;
  changePact(state, pact.id, 'activate');
  expect(state.player.mana).toBe(2);
  expect(state.player.soul.resonanceResource).toBe(2);
  expect(() => changePact(state, pact.id, 'activate')).toThrow(/déjà/);
  expect(state.player.soul.coherence).toBe(98);
});

it('annule une rupture qui laisserait une surcharge et ne crée pas de dette', () => {
  const state = signed();
  changePact(state, pact.id, 'deepen');
  changePact(state, pact.id, 'deepen');
  const soul = state.player.soul;
  soul.active.push('blood.vital-trace', 'laws.runic-matrix');
  soul.assimilated = [...soul.active];
  expect(spiritualLoad(state).excess).toBe(0);
  expect(pactOffers(state).find(p => p.id === pact.id)?.breakReason).toContain('8 points');
  expect(() => changePact(state, pact.id, 'break')).toThrow(/Capacité/);
  expect(state.player.soul.contracts[0].status).toBe('active');
  expect(state.player.soul.debt).toBeNull();
});

it('conserve la dette explicite après perte forcée de capacité et reprise', () => {
  const state = signed();
  changePact(state, pact.id, 'deepen');
  changePact(state, pact.id, 'deepen');
  const soul = state.player.soul;
  soul.active.push('blood.vital-trace', 'laws.runic-matrix');
  soul.assimilated = [...soul.active];
  const third = pact.degrees[2];
  const upkeep = third.upkeep;
  try {
    third.upkeep = (_, c) => { c.status = 'suspended'; };
    settlePacts(state);
    expect(soul.debt).toBeTruthy();
    expect(soul.report).toContain('8 points');
    const copy = restoreSave(createGameState(), exportSave(state));
    expect(spiritualLoad(copy).excess).toBe(8);
    expect(copy.player.soul.debt).toEqual(soul.debt);
    copy.activeView = 'sanctuary';
    const stabilize = () => soulCommand(copy, { mode: 'stabilize', version: copy.dungeon.version });
    expect(stabilize).toThrow(/Ramenez/);
    soulCommand(copy, { mode: 'configure', version: copy.dungeon.version, signatures: ['shadows.umbral-trace', 'blood.vital-trace'] });
    expect(spiritualLoad(copy).excess).toBe(0);
    expect(copy.player.soul.debt).toBeTruthy();
    stabilize();
    expect(copy.player.soul.debt).toBeNull();
  } finally { third.upkeep = upkeep; }
});
