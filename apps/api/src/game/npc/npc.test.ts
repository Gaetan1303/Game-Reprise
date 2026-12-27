import { describe, expect, it } from 'vitest';
import { normalizeNpcChainSnapshot } from '../../../../../packages/lust/src/index.js';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { ensureSinState, grantTaint, learnSinTalent, pardonSin } from '../sins/engine.js';
import {
  npcBreakCommand,
  npcGeassCommand,
  npcInfiltrateCommand,
  npcLustActCommand,
  npcPurifyCommand,
  npcRecruitDetteCommand,
  npcSeduceCommand,
  npcServiceCommand,
  npcSettingCommand,
} from '../commands/npc.js';
import { buildNpcChain, npcsDto } from './chain.js';
import { guardsFriendly, monsterDiscountPercent } from './perks.js';
import { npcAccessReason } from '../world/navigation.js';
import { dungeonDto } from '../dto/dungeon.js';
import { startMission } from '../missions/engine.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  state.player.level = 6;
  state.player.skillPoints = 10;
  ensureCityState(state);
  return state;
}

function meetNeela(state: ReturnType<typeof createGameState>): void {
  state.surface.position = 'city';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  state.surface.district = 'city-streets';
  state.surface.service = null;
  state.surface.knownNpcs.neela = 'city-streets';
}

/** Ouvre le Geass : Souillure d'Envie au-dessus du palier I, talent appris et actif. */
function unlockGaze(state: ReturnType<typeof createGameState>): void {
  grantTaint(state, 'envy', 12, 'test:gaze-1');
  state.day += 1;
  grantTaint(state, 'envy', 12, 'test:gaze-2');
  learnSinTalent(state, 'envy.trunk.gaze');
}

/** Pose l'état NTR persistant d'un PNJ (attachement, convoitise, emprise active). */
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
    geassAtDay: null,
    ...patch,
  });
  state.npcs = { ...base, states, everHypnotized: ['neela'] };
}

describe('pont NTR api', () => {
  it.each([false, true])('facture le cadeau avec Voile et tête-à-tête %s au prix du DTO', teteATete => {
    const state = readyState();
    meetNeela(state);
    state.player.soul.contracts.push({ id: 'pact.lust.voile-de-velours', degree: 1, status: 'active', lastUpkeep: 0, talents: [] });
    const price = teteATete ? 2 : 1;
    const npc = () => dungeonDto(state).npcs.npcs.find(n => n.npcId === 'neela')!;
    const available = () => teteATete ? npc().privateMeetingGiftAvailable : npc().giftAvailable;
    const pay = () => npcSeduceCommand(state, { npcId: 'neela', gift: true, teteATete });
    state.player.soul.coherence = price;
    state.dungeon.gold = 9n;
    expect(teteATete ? npc().privateMeetingGiftCost : npc().giftCost).toBe(price + ' COH + 10 or');
    expect(available()).toBe(false);
    const before = exportSave(state);
    expect(pay).toThrow(/Or/);
    expect(exportSave(state)).toBe(before);
    state.dungeon.gold = 10n;
    state.player.soul.coherence--;
    expect(available()).toBe(false);
    expect(pay).toThrow(/cohérence/);
    state.player.soul.coherence++;
    expect(available()).toBe(true);
    pay();
    expect(state.player.soul.coherence).toBe(0);
    expect(state.dungeon.gold).toBe(0n);
  });

  it('conserve le tarif historique du Geass, vérifie le mana et débite exactement une fois', () => {
    const state = readyState();
    meetNeela(state);
    unlockGaze(state);
    stageNpc(state, 'neela', { convoitise: 100 });
    state.player.soul.contracts.push({ id: 'pact.lust.voile-de-velours', degree: 3, status: 'active', lastUpkeep: 0, talents: [] });
    const geass = () => dungeonDto(state).npcs.npcs.find(n => n.npcId === 'neela')!.actions.find(a => a.id === 'geass');
    state.player.soul.coherence = 6;
    state.player.mana = 1;
    expect(geass()).toMatchObject({ enabled: false, cost: '6 COH + 2 mana' });
    const before = exportSave(state);
    expect(() => npcGeassCommand(state, { npcId: 'neela' })).toThrow(/Mana/);
    expect(exportSave(state)).toBe(before);
    state.player.mana++;
    expect(geass()?.enabled).toBe(true);
    npcGeassCommand(state, { npcId: 'neela' });
    expect(state.player.mana).toBe(0);
    expect(state.player.soul.coherence).toBe(0);
  });

  it('applique le plafond de Convoitise au DTO et au gain réel du dernier acte', () => {
    const state = readyState();
    meetNeela(state);
    stageNpc(state, 'neela', { attachment: 80, hypnoUntilTick: Number.MAX_SAFE_INTEGER });
    state.player.soul.contracts.push({ id: 'pact.lust.convoitise-liee', degree: 1, status: 'active', lastUpkeep: 0, talents: [] });
    state.npcs = { ...normalizeNpcChainSnapshot(state.npcs, state.day), dailyConvoitise: { neela: 15 } };
    const act = () => npcLustActCommand(state, { npcId: 'neela', act: 'oral' });
    act();
    expect(state.npcs.dailyConvoitise.neela).toBe(16);
    expect(buildNpcChain(state).dto('neela').acts.every(a => !a.enabled)).toBe(true);
    expect(act).toThrow(/plafond/);
  });

  it('Gorge profonde amplifie la LUST orale selon le rang actif sans modifier les autres actes', () => {
    for (const [rank, expected] of [[0, 18], [1, 20], [2, 21], [3, 22]] as const) {
      const state = readyState();
      meetNeela(state);
      stageNpc(state, 'neela', { attachment: 80, hypnoUntilTick: Number.MAX_SAFE_INTEGER });
      grantTaint(state, 'gluttony', 10, `test:throat:${rank}`);
      for (let next = 1; next <= rank; next += 1) learnSinTalent(state, 'gluttony.trunk.throat', next);
      expect(buildNpcChain(state).settings.oralLustBonusPercent).toBe([0, 10, 15, 20][rank]);
      expect(npcLustActCommand(state, { npcId: 'neela', act: 'oral' }).lustApplied).toBe(expected);
      const restored = restoreSave(state, exportSave(state));
      expect(buildNpcChain(restored).settings.oralLustBonusPercent).toBe([0, 10, 15, 20][rank]);
      pardonSin(restored, 'gluttony');
      expect(buildNpcChain(restored).settings.oralLustBonusPercent).toBe(0);
    }
  });
  it('fait progresser Gourmandise avec oral et finition, une fois par acte et par PNJ chaque jour', () => {
    const state = readyState();
    meetNeela(state);
    stageNpc(state, 'neela', { attachment: 80, hypnoUntilTick: Number.MAX_SAFE_INTEGER });
    const taint = () => ensureSinState(state.player).taint.gluttony;

    npcLustActCommand(state, { npcId: 'neela', act: 'oral' });
    expect(taint()).toBe(2);
    npcLustActCommand(state, { npcId: 'neela', act: 'oral' });
    expect(taint()).toBe(2);
    npcLustActCommand(state, { npcId: 'neela', act: 'cum' });
    expect(taint()).toBe(4);
    npcLustActCommand(state, { npcId: 'neela', act: 'kiss' });
    expect(taint()).toBe(4);
    expect(() => npcLustActCommand(state, { npcId: 'neela', act: 'invalid' })).toThrow();
    expect(taint()).toBe(4);

    const restored = restoreSave(state, exportSave(state));
    expect(ensureSinState(restored.player).taint.gluttony).toBe(4);
  });
  it('conserve une issue historique valide sans inventer celle des anciennes sauvegardes', () => {
    const snapshot = normalizeNpcChainSnapshot({ states: [
      { npcId: 'old', brokenAtDay: 2 },
      { npcId: 'new', brokenAtDay: 3, betrayalOutcome: 'kill', holderKilledAtDay: 3 },
      { npcId: 'invalid', brokenAtDay: null, betrayalOutcome: 'kill', holderKilledAtDay: 3 },
    ] }, 4);
    expect(snapshot.states[0]?.betrayalOutcome).toBeNull();
    expect(snapshot.states[1]?.betrayalOutcome).toBe('kill');
    expect(snapshot.states[1]?.holderKilledAtDay).toBe(3);
    expect(snapshot.states[2]?.betrayalOutcome).toBeNull();
    expect(snapshot.states[2]?.holderKilledAtDay).toBeNull();
  });
  it('expose les nouveaux PNJ et branche les services de ville', () => {
    const state = readyState();
    const dto = npcsDto(state);
    const kaede = dto.npcs.find((npc) => npc.npcId === 'kaede');
    expect(kaede?.role).toBe('Garde de la ville, connue pour sa brutalité');
    expect(kaede?.locationId).toBe('city-gate');
    expect(kaede?.services).toEqual(expect.arrayContaining([
      'guard-duty', 'guard-training', 'alter-reports', 'influence-surroundings',
    ]));
    expect(dto.npcs.find((npc) => npc.npcId === 'olga')?.services).toEqual(expect.arrayContaining(['arcane-consultation', 'black-market-spells']));
    expect(dto.npcs.find((npc) => npc.npcId === 'tsunade')?.services).toContain('debt-quest');

    const minute = state.city.minuteOfDay;
    const result = npcServiceCommand(state, { npcId: 'receptionist', service: 'rumor' });
    expect(result.line).toMatch(/rumeur/i);
    expect(state.city.minuteOfDay).toBe(minute + 30);
    expect(state.storyFlags.NPC_SERVICE_RECEPTIONIST_RUMOR).toBe(true);
  });

  it('refuse un service qui appartient Ã  un autre PNJ sans mutation', () => {
    const state = readyState();
    const minute = state.city.minuteOfDay;
    expect(() => npcServiceCommand(state, { npcId: 'kaede', service: 'purify' })).toThrow(/ne propose pas/);
    expect(state.city.minuteOfDay).toBe(minute);
    expect(state.storyFlags.NPC_SERVICE_KAEDE_PURIFY).toBeUndefined();
  });

  it('facture or, temps et indice des renseignements, et reste répétable', () => {
    const state = readyState();
    state.dungeon.gold = 100n;
    const minute = state.city.minuteOfDay;
    npcServiceCommand(state, { npcId: 'ino', service: 'sell-information' });
    expect(state.dungeon.gold).toBe(90n);
    expect(state.storyClues).toBe(1);
    expect(state.city.minuteOfDay).toBe(minute + 30);
    npcServiceCommand(state, { npcId: 'ino', service: 'sell-information' });
    expect(state.dungeon.gold).toBe(80n);
    expect(state.storyClues).toBe(2);
    expect(state.city.minuteOfDay).toBe(minute + 60);
  });

  it('la purification consomme le créneau de 60 minutes annoncé', () => {
    const state = readyState();
    const minute = state.city.minuteOfDay;
    npcServiceCommand(state, { npcId: 'pretresse', service: 'purify' });
    expect(state.city.minuteOfDay).toBe(minute + 60);
  });

  it('restaure l horloge et la sequence si une depense est refusee', () => {
    const state = readyState();
    state.player.soul.coherence = 0;
    state.dungeon.gold = 100n;
    const clock = state.clockTick();
    const sequence = state.idSequence();
    const gold = state.dungeon.gold;
    expect(() => npcSeduceCommand(state, { npcId: 'neela', gift: true, teteATete: true })).toThrow();
    expect(state.clockTick()).toBe(clock);
    expect(state.idSequence()).toBe(sequence);
    expect(state.dungeon.gold).toBe(gold);
  });

  it('refuse le geass sans envy.trunk.gaze et l\u2019autorise avec le talent actif', () => {
    const state = readyState();
    grantTaint(state, 'envy', 12, 'test:gaze-a');
    state.day += 1;
    grantTaint(state, 'envy', 12, 'test:gaze-b');
    stageNpc(state, 'neela', { convoitise: 100 });
    expect(() => npcGeassCommand(state, { npcId: 'neela' })).toThrow(/envy.trunk.gaze/);

    unlockGaze(state);
    expect(buildNpcChain(state).settings.envyGazeOwned).toBe(true);
    state.player.mana = 5;
    const geassed = npcGeassCommand(state, { npcId: 'neela' });
    expect(geassed.slaveId).toBeTruthy();
    expect(buildNpcChain(state).state('neela').allegiance).toBe('geass');
  });

  it('joue la chaîne complète : séduction, acte, infiltration, geass, esclave créée', () => {
    const state = readyState();
    unlockGaze(state);
    const seduced = npcSeduceCommand(state, { npcId: 'neela', teteATete: true });
    expect(typeof seduced.success).toBe('boolean');
    expect(state.player.soul.coherence).toBeLessThan(100);

    stageNpc(state, 'neela', { attachment: 80, convoitise: 9, hypnoUntilTick: Number.MAX_SAFE_INTEGER });
    meetNeela(state);
    const act = npcLustActCommand(state, { npcId: 'neela', act: 'oral' });
    expect(act.convoitise).toBeGreaterThan(0);
    expect(act.lustApplied).toBeGreaterThan(0);
    expect(act.lustAfter).toBe(act.lustApplied);
    expect(act.actionScene.image).toBeTruthy();
    expect(act.undressed).toBe(0);
    expect(act.armorBroken).toBe(false);
    expect(npcLustActCommand(state, { npcId: 'neela', act: 'spank' }).actionScene.image).toMatch(/\/acts\/.*spank/i);

    const infiltrated = npcInfiltrateCommand(state, { npcId: 'neela', action: 'trap' });
    expect(infiltrated.infiltrated).toBe(true);
    expect(infiltrated.blown).toBe(false);
    expect(infiltrated.lines).toHaveLength(3);
    expect(infiltrated.line).toBe(infiltrated.lines.join(' '));
    expect(buildNpcChain(state).dto('neela').suspicion).toBeGreaterThan(0);

    state.player.mana = 5;
    const geassed = npcGeassCommand(state, { npcId: 'neela' });
    expect(geassed.slaveId).toBeTruthy();
    const slave = state.dungeon.slaves.get(geassed.slaveId);
    expect(slave?.originNpcId).toBe('neela');
    expect(slave?.bond).toBe('geass');
    expect(slave?.characterId).toBe('npc-neela');
    expect(state.dungeon.characters.get('npc-neela')).toMatchObject({
      type: 'unique',
      essential: false,
      adult: true,
      status: 'enslaved',
    });
    expect(buildNpcChain(state).dto('neela').geassed).toBe(true);
  });

  it('refuse un acte inconnu atomiquement et reprend la jauge après sauvegarde', () => {
    const state = readyState();
    stageNpc(state, 'neela', { attachment: 80 });
    meetNeela(state);
    const before = exportSave(state);
    expect(() => npcLustActCommand(state, { npcId: 'neela', act: 'strip' })).toThrow(/neela|Neela/);
    expect(exportSave(state)).toEqual(before);
    const result = npcLustActCommand(state, { npcId: 'neela', act: 'undress' });
    expect(result.undressed).toBe(1);
    const restored = restoreSave(state, exportSave(state));
    expect(buildNpcChain(restored).dto('neela').lust).toBe(result.lustAfter);
    expect(buildNpcChain(restored).dto('neela').undressed).toBe(1);
  });

  it('affiche et applique le cout de mana du toucher magique', () => {
    const state = readyState();
    stageNpc(state, 'neela', { attachment: 30 });
    meetNeela(state);
    state.player.mana = 0;
    expect(buildNpcChain(state).dto('neela').acts.find(act => act.id === 'magic-touch')?.why).toMatch(/mana/);
    expect(() => npcLustActCommand(state, { npcId: 'neela', act: 'magic-touch' })).toThrow(/Neela.*mana/i);
    state.player.mana = 2;
    const result = npcLustActCommand(state, { npcId: 'neela', act: 'magic-touch' });
    expect(result.lustAfter).toBeGreaterThan(0);
    expect(state.player.mana).toBe(1);
  });

  it('garde les actes de Neela selon sa présence, le quartier puis sa mission', () => {
    const state = readyState();
    stageNpc(state, 'neela', { attachment: 80 });
    meetNeela(state);
    const acts = () => dungeonDto(state).npcs.npcs.find(npc => npc.npcId === 'neela')?.acts ?? [];

    expect(npcAccessReason(state, 'neela')).toBeUndefined();
    expect(acts().find(act => act.id === 'tease')).toMatchObject({ enabled: true, why: '' });
    const result = npcLustActCommand(state, { npcId: 'neela', act: 'tease' });
    expect(result.lustAfter).toBeGreaterThan(0);

    state.surface.district = 'city-gate';
    const otherDistrictReason = npcAccessReason(state, 'neela');
    expect(otherDistrictReason).toMatch(/quartier|service/);
    expect(acts().every(act => !act.enabled && act.why === otherDistrictReason)).toBe(true);
    const beforeDistrictRefusal = exportSave(state);
    expect(() => npcLustActCommand(state, { npcId: 'neela', act: 'tease' })).toThrow(otherDistrictReason);
    expect(exportSave(state)).toBe(beforeDistrictRefusal);

    state.surface.district = 'city-streets';
    const registry = { missions: [] as ReturnType<typeof startMission>[] };
    startMission(registry, { id: 'neela-mission', kind: 'gather', agentId: 'npc-neela', now: 0, seed: 'neela' },
      new Set(['npc-neela']), 1);
    state.missions = registry;
    const missionReason = npcAccessReason(state, 'neela');
    expect(missionReason).toMatch(/mission/);
    expect(acts().every(act => !act.enabled && act.why === missionReason)).toBe(true);
    const beforeMissionRefusal = exportSave(state);
    expect(() => npcLustActCommand(state, { npcId: 'neela', act: 'tease' })).toThrow(missionReason);
    expect(exportSave(state)).toBe(beforeMissionRefusal);
    expect(dungeonDto(state).npcs.npcs.find(npc => npc.npcId === 'neela')?.lust).toBe(result.lustAfter);
  });

  it('projette la disponibilité selon la cohérence, l’or et la discrétion du moment', () => {
    const state = readyState();
    meetNeela(state);
    const npc = () => dungeonDto(state).npcs.npcs.find(entry => entry.npcId === 'neela')!;
    state.player.soul.coherence = 0;
    expect(npc().actions.find(entry => entry.id === 'seduce')?.enabled).toBe(false);
    expect(npc().actions.find(entry => entry.id === 'hypnotize')?.enabled).toBe(false);
    expect(npc().giftAvailable).toBe(false);
    state.player.soul.coherence = 2;
    state.dungeon.gold = 9n;
    expect(npc().actions.find(entry => entry.id === 'seduce')?.enabled).toBe(true);
    expect(npc().giftAvailable).toBe(false);
    expect(npc().privateMeetingAvailable).toBe(false);
    state.player.soul.coherence = 3;
    state.dungeon.gold = 10n;
    expect(npc().giftAvailable).toBe(true);
    expect(npc().privateMeetingAvailable).toBe(true);
    expect(npc().actions.find(entry => entry.id === 'hypnotize')?.enabled).toBe(true);
    stageNpc(state, 'neela', { discretion: 12 });
    expect(npc().infiltrationOptions).toEqual(['trap']);
  });

  it('la chance d’hypnose de la fiche suit l’héritage d’origine, pas les pouvoirs équipés', () => {
    const state = readyState();
    meetNeela(state);
    const chance = () => dungeonDto(state).npcs.npcs.find(entry => entry.npcId === 'neela')!.actions
      .find(entry => entry.id === 'hypnotize')!.chance;
    state.player.heritageBonusOrigin = 'mind';
    const mindChance = chance();
    expect(mindChance).toBeGreaterThan(0);
    state.player.heritageBonusOrigin = 'blood';
    const bloodChance = chance();
    expect(bloodChance).toBe(mindChance - 20);
    // Équiper un pouvoir Marionnettiste ne confère pas l’avantage d’hypnose.
    state.player.soul.active = ['mind.psychic-resonance'];
    expect(chance()).toBe(bloodChance);
    state.player.soul.active = [];
    state.player.heritageBonusOrigin = 'mind';
    expect(chance()).toBe(mindChance);
  });

  it('une commande LUST refusée par le plafond quotidien ne consomme pas de mana', () => {
    const state = readyState();
    stageNpc(state, 'neela', { attachment: 30 });
    meetNeela(state);
    state.player.mana = 5;
    npcLustActCommand(state, { npcId: 'neela', act: 'magic-touch' });
    expect(state.player.mana).toBe(4);
    for (let i = 0; i < 6; i += 1) {
      try { npcLustActCommand(state, { npcId: 'neela', act: 'magic-touch' }); } catch { break; }
    }
    const manaAtCap = state.player.mana;
    expect(() => npcLustActCommand(state, { npcId: 'neela', act: 'magic-touch' })).toThrow(/plafond quotidien/);
    expect(state.player.mana).toBe(manaAtCap);
  });

  it('réglage NTR coupé : la chaîne refuse et le DTO l\u2019expose', () => {
    const state = readyState();
    npcSettingCommand(state, { ntr: false });
    expect(state.storyFlags['ntr-disabled']).toBe(true);
    expect(npcsDto(state).ntrEnabled).toBe(false);
    expect(() => npcSeduceCommand(state, { npcId: 'neela' })).toThrow(/désactivé/);
  });

  it('chaque interaction PNJ renvoie un retour perceptible (ligne de résolution)', () => {
    const setting = npcSettingCommand(readyState(), { ntr: false });
    expect(typeof setting.line).toBe('string');
    expect(setting.line).toMatch(/désactivé/);

    const detteState = readyState();
    npcSettingCommand(detteState, { ntr: false });
    const recruited = npcRecruitDetteCommand(detteState, { npcId: 'neela' });
    expect(recruited.recruited).toBe('neela');
    expect(typeof recruited.line).toBe('string');
    expect(recruited.line).toMatch(/dette/);

    const state = readyState();
    unlockGaze(state);
    stageNpc(state, 'neela', { attachment: 80, convoitise: 100 });
    state.player.mana = 5;
    npcGeassCommand(state, { npcId: 'neela' });
    const purified = npcPurifyCommand(state, { npcId: 'neela' });
    expect(purified.purified).toBe(true);
    expect(typeof purified.line).toBe('string');
    expect(purified.line).toMatch(/geass/);
  });

  it('purifie un geass et rend au PNJ son identité libre', () => {
    const state = readyState();
    unlockGaze(state);
    stageNpc(state, 'neela', { attachment: 80, convoitise: 100 });
    state.player.mana = 5;
    const geassed = npcGeassCommand(state, { npcId: 'neela' });

    const purified = npcPurifyCommand(state, { npcId: 'neela' });

    expect(purified.purified).toBe(true);
    expect(state.dungeon.slaves.has(geassed.slaveId)).toBe(false);
    expect(state.dungeon.characters.get('npc-neela')).toMatchObject({
      id: 'npc-neela',
      type: 'unique',
      status: 'free',
    });
  });

  it('round-trip de sauvegarde : les liens NTR survivent', () => {
    const state = readyState();
    unlockGaze(state);
    stageNpc(state, 'neela', { attachment: 42, convoitise: 100 });
    state.player.mana = 5;
    const geassed = npcGeassCommand(state, { npcId: 'neela' });
    const restored = restoreSave(state, exportSave(state));
    expect(restored.npcs?.states.find((entry) => entry.npcId === 'neela')?.attachment).toBe(42);
    expect(buildNpcChain(restored).dto('neela').attachment).toBe(42);
    expect(restored.dungeon.characters.get('npc-neela')?.status).toBe('enslaved');
    expect(restored.dungeon.slaves.get(geassed.slaveId)?.characterId).toBe('npc-neela');
  });

  it('break yandere : refus sous 100/100, issue unique au seuil', () => {
    const state = readyState();
    expect(() => npcBreakCommand(state, { npcId: 'neela', outcome: 'kill' })).toThrow();
    stageNpc(state, 'neela', { attachment: 100, convoitise: 100 });
    const broken = npcBreakCommand(state, { npcId: 'neela', outcome: 'sabotage' });
    expect(broken.line).toBeTruthy();
    expect(buildNpcChain(state).state('neela').brokenAtDay).toBe(state.day);
    expect(() => npcBreakCommand(state, { npcId: 'neela', outcome: 'kill' })).toThrow(/break/i);
  });

  it('affiche le portrait broken quand la psyché du PNJ est brisée', () => {
    const state = readyState();
    state.surface.knownNpcs.pretresse = 'helliyard';
    stageNpc(state, 'pretresse', { psyche: 100, psycheBrokenAtDay: state.day });

    const npc = dungeonDto(state).npcs.npcs.find((entry) => entry.npcId === 'pretresse');
    // Dossier PNJ/ local (ignoré par git) ou image de classe de repli : dans les deux cas, la version « broken ».
    expect(npc?.profileImage).toMatch(/\/broken\/0_00001_\.webp$/);
    expect(npc?.profileImage).not.toMatch(/\/calm\//);
  });

  it('refuse kill sans partenaire identifié', () => {
    const state = readyState();
    stageNpc(state, 'neela', { attachment: 100, convoitise: 100, holderId: null });
    expect(() => npcBreakCommand(state, { npcId: 'neela', outcome: 'kill' })).toThrow(/partenaire/);
    expect(buildNpcChain(state).state('neela').brokenAtDay).toBeNull();
  });

  it('bloque les services d’une PNJ capturée ou décédée (disponibilité centralisée)', () => {
    // Capturée : retenue dans le donjon, plus aucun service ni dialogue en ville.
    const captured = readyState();
    captured.dungeon.characters.set('npc-taverniere', { status: 'enslaved' } as never);
    expect(npcAccessReason(captured, 'taverniere')).toMatch(/donjon/);

    // Décédée : bloquée même déjà découverte.
    const dead = readyState();
    dead.surface.knownNpcs['taverniere'] = 'tavern';
    dead.npcs = { ...normalizeNpcChainSnapshot(dead.npcs, dead.day), deadIds: ['taverniere'] };
    expect(npcAccessReason(dead, 'taverniere')).toMatch(/décédé/);
  });

  it('l’avantage professionnel suit l’humeur, pas la présence immédiate', () => {
    // Réceptionniste conquise (aimante) : ristourne de 15 %.
    const loved = readyState();
    stageNpc(loved, 'receptionist', { attachment: 80 });
    expect(monsterDiscountPercent(loved)).toBe(15);
    // Capturée : l’avantage permanent reste (le lien n’a pas disparu) ; seuls les
    // services et dialogues sont bloqués (testé ci-dessus).
    const captured = readyState();
    stageNpc(captured, 'receptionist', { attachment: 80 });
    captured.dungeon.characters.set('npc-receptionist', { status: 'enslaved' } as never);
    expect(monsterDiscountPercent(captured)).toBe(15);
    // Décédée : une morte n’accorde plus rien.
    const dead = readyState();
    stageNpc(dead, 'receptionist', { attachment: 80 });
    dead.npcs = { ...normalizeNpcChainSnapshot(dead.npcs, dead.day), deadIds: ['receptionist'] };
    expect(monsterDiscountPercent(dead)).toBe(0);
  });

  it('un garde décédé ne protège plus la rue (humeur morte = normal)', () => {
    const state = readyState();
    stageNpc(state, 'kaede', { attachment: 80 });
    expect(guardsFriendly(state)).toBe(true);
    state.npcs = { ...normalizeNpcChainSnapshot(state.npcs, state.day), deadIds: ['kaede'] };
    expect(guardsFriendly(state)).toBe(false);
  });
});
