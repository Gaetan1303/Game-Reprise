import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState, dungeonDto, exportSave, restoreSave } from '../../gameState.js';
import { CITY, HOME } from '../../../../../packages/content/src/worldMap.js';
import { cityEventById } from '../../../../../packages/content/src/index.js';
import { selectUrbanCompanion, startUrbanBattle, urbanBattleDto } from './combat.js';
import { startMission } from '../missions/engine.js';

type State = ReturnType<typeof createGameState>;

const CONTRACT = 'cave-de-la-taverne';
const ENEMY_ID = 'monster-slime';

function command(state: State, id: string, payload: Record<string, unknown> = {}) {
  applyGlobalAction(state, id, { ...payload, requestId: `${id}-${state.city.revision}`, expectedRevision: state.city.revision });
}

function journey(state: State, destination: string) {
  applyGlobalAction(state, 'open-world-map');
  command(state, 'world-travel', { destination });
  if (state.surface.travel) {
    command(state, 'world-resolve-travel', { encounterId: state.surface.travel.id, choice: 'pass' });
  }
}

function visit(state: State, district: string) {
  command(state, 'city-explore', { district });
  const pending = state.city.pendingEvent;
  if (pending) {
    const event = cityEventById(pending.definitionId)!;
    const choiceId = pending.definitionId === 'guard-check' ? 'pay' : event.choices.at(-1)!.id;
    command(state, 'city-resolve-event', { eventId: pending.id, choiceId });
  }
}

function campaign() {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game');
  applyGlobalAction(state, 'skip-tutorial');
  return state;
}

/** Boucle commune : inscription à la Guilde, acceptation du contrat, position à la taverne. */
function atTavernWithActiveContract() {
  const state = campaign();
  state.player.level = 10;
  const slave = state.dungeon.slaves.get('slave-1')!;
  slave.job = 'idle';
  selectUrbanCompanion(state, slave.id);
  journey(state, CITY);
  applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
  command(state, 'world-guild', { step: 'join' });
  command(state, 'world-guild', { step: 'accept', contractId: CONTRACT });
  expect(state.surface.guild.contracts[CONTRACT]).toBe('active');
  applyGlobalAction(state, 'back-to-town');
  visit(state, 'tavern');
  return state;
}

function enemyOf(state: State) {
  return state.urbanBattle!.battle.actors.find((actor) => actor.id === ENEMY_ID)!;
}

function castSirenCall(state: State, targetId: string, commandId: string) {
  state.knownSpellIds.add('siren-call');
  state.preparedSpellIds.add('siren-call');
  state.player.spellRanks['siren-call'] = 1;
  return applyGlobalAction(state, 'urban-action', {
    battleId: state.urbanBattle!.id, round: state.urbanBattle!.battle.round,
    turnIndex: state.urbanBattle!.battle.turnIndex, action: 'spell', spellId: 'siren-call',
    targetId, commandId,
  });
}

const surveyAction = (state: State) => dungeonDto(state).world.guild.actions.find((action) =>
  action.payload?.step === 'survey' && action.payload?.contractId === CONTRACT);

describe('contrat de capture « Gelée dans la cave »', () => {
  it('boucle complète : acceptation, taverne, combat, sauvegarde/reprise, capture, retour, placement avec piège, remise', () => {
    const state = atTavernWithActiveContract();
    const minuteBeforeBattle = state.city.minuteOfDay;

    // « Descendre dans la cave » lance la rencontre : même écran de combat urbain,
    // adversaire issu du catalogue, contrat toujours actif pendant le combat.
    command(state, 'world-guild', { step: 'survey', contractId: CONTRACT });
    expect(state.urbanBattle).toMatchObject({ monsterId: 'slime', contractId: CONTRACT, npcId: null, cause: 'quest', result: null });
    expect(state.activeView).toBe('urban-combat');
    expect(state.city.minuteOfDay - minuteBeforeBattle).toBe(40);
    expect(state.surface.guild.contracts[CONTRACT]).toBe('active');
    expect(state.searchHeat).toBe(0);

    // Sauvegarde / reprise en plein combat : contractId et monstre persistés.
    const resumed = restoreSave(createGameState(), exportSave(state));
    expect(resumed.urbanBattle).toMatchObject({ monsterId: 'slime', contractId: CONTRACT });
    expect(resumed.activeView).toBe('urban-combat');

    // Capture non létale : la règle existante du BattleSim (raider vivant à lust ≥ maxLust).
    const enemy = enemyOf(resumed);
    enemy.resistances.lust = 0;
    enemy.lust = enemy.maxLust - 1;
    expect(castSirenCall(resumed, enemy.id, 'cast-1')).toMatchObject({ combatResult: { lustGained: expect.any(Number) } });
    expect(resumed.urbanBattle!.battle.outcome).toMatchObject({ type: 'raider-captured', raiderId: ENEMY_ID });
    expect(resumed.urbanBattle!.result).toBe('victory');
    expect(enemy.hp).toBeGreaterThan(0);

    // L'action « Capturer » apparaît et valide le contrat dans la même transaction.
    expect(urbanBattleDto(resumed).actions.find((action) => action.id === 'urban-capture')).toMatchObject({ enabled: true });
    applyGlobalAction(resumed, 'urban-capture', { battleId: resumed.urbanBattle!.id, commandId: 'capture-1' });
    expect(resumed.surface.guild.contracts[CONTRACT]).toBe('ready');
    expect(resumed.surface.capturedMonster).toMatchObject({
      monsterId: 'slime', contractId: CONTRACT, method: 'pact',
      pact: { kind: 'binding', patronId: 'hero', targetId: 'slime', degree: 1, status: 'active', source: 'lust-defeat' },
    });
    expect(resumed.surface.guild.captures).toEqual({ [CONTRACT]: 'slime' });

    // Rejeu du même commandId : aucun effet supplémentaire ; autre identifiant : refus.
    const afterCapture = exportSave(resumed);
    applyGlobalAction(resumed, 'urban-capture', { battleId: resumed.urbanBattle!.id, commandId: 'capture-1' });
    expect(exportSave(resumed)).toBe(afterCapture);
    expect(() => applyGlobalAction(resumed, 'urban-capture', { battleId: resumed.urbanBattle!.id, commandId: 'capture-2' }))
      .toThrow(/n’attend plus de capture/);

    // « Retour au lieu » ramène à la taverne, pas à l'accueil général.
    command(resumed, 'urban-leave');
    expect(resumed.urbanBattle).toBeNull();
    expect(resumed.surface.service).toBe('tavern');
    expect(resumed.activeView).toBe('town-location');

    // La capture reste en transit dans la sauvegarde jusqu'au retour à Helliyard.
    const transit = restoreSave(createGameState(), exportSave(resumed));
    expect(transit.surface.capturedMonster?.pact).toMatchObject({ kind: 'binding', patronId: 'hero', targetId: 'slime', status: 'active' });

    // Retour à Helliyard : le monstre rejoint la réserve du donjon.
    journey(transit, HOME);
    expect(transit.surface.capturedMonster).toBeNull();
    const reserve = transit.dungeon.monsterReserve ?? [];
    expect(reserve).toHaveLength(1);
    expect(reserve[0]).toMatchObject({ kind: 'monster', monsterId: 'slime', hp: 45, maxHp: 45 });
    expect(reserve[0]?.pact).toMatchObject({ kind: 'binding', patronId: 'hero', targetId: 'slime', degree: 1, status: 'active' });

    // Placement dans une salle qui contient déjà un piège : sans coût d'invocation,
    // sans supprimer le piège, sans installation automatique.
    applyRoomAction(transit, 'floor-3', 'place-trap', { occupantId: 'snare' });
    const goldBeforePlacement = transit.dungeon.gold;
    applyRoomAction(transit, 'floor-3', 'place-monster', { occupantId: 'slime' });
    const room = transit.dungeon.rooms.get('floor-3')!;
    expect(room.occupants.some((occupant) => occupant.kind === 'trap')).toBe(true);
    expect(room.occupants.some((occupant) => occupant.kind === 'monster' && occupant.monsterId === 'slime')).toBe(true);
    expect(transit.dungeon.gold).toBe(goldBeforePlacement);
    expect(transit.dungeon.monsterReserve ?? []).toHaveLength(0);

    // Remise à la Guilde : 30 or et +1 renommée, une seule fois.
    journey(transit, CITY);
    applyGlobalAction(transit, 'enter-town-location', { locationId: 'adventurers-guild' });
    const goldBeforeClaim = transit.dungeon.gold;
    const renownBeforeClaim = transit.surface.guild.renown;
    command(transit, 'world-guild', { step: 'claim', contractId: CONTRACT });
    expect(transit.dungeon.gold - goldBeforeClaim).toBe(30n);
    expect(transit.surface.guild.renown - renownBeforeClaim).toBe(1);
    expect(transit.surface.guild.contracts[CONTRACT]).toBe('claimed');
    expect(transit.dialogue).not.toBeNull();
    expect(() => command(transit, 'world-guild', { step: 'claim', contractId: CONTRACT })).toThrow(/indisponible/);
    expect(transit.dungeon.gold).toBe(goldBeforeClaim + 30n);
  });

  it('fuir ne donne ni monstre ni validation, et laisse une nouvelle tentative', () => {
    const state = atTavernWithActiveContract();
    command(state, 'world-guild', { step: 'survey', contractId: CONTRACT });
    applyGlobalAction(state, 'urban-action', {
      battleId: state.urbanBattle!.id, round: state.urbanBattle!.battle.round,
      turnIndex: state.urbanBattle!.battle.turnIndex, action: 'flee', commandId: 'flee-1',
    });
    expect(state.urbanBattle!.result).toBe('fled');
    expect(urbanBattleDto(state).actions.some((action) => action.id === 'urban-capture')).toBe(false);
    expect(state.surface.guild.contracts[CONTRACT]).toBe('active');
    expect(state.surface.capturedMonster ?? null).toBeNull();
    command(state, 'urban-leave');
    expect(surveyAction(state)).toMatchObject({ enabled: true });
    command(state, 'world-guild', { step: 'survey', contractId: CONTRACT });
    expect(state.urbanBattle?.monsterId).toBe('slime');
  });

  it('capture physiquement la gelée vaincue à 0 PV', () => {
    const state = atTavernWithActiveContract();
    command(state, 'world-guild', { step: 'survey', contractId: CONTRACT });
    const enemy = enemyOf(state);
    enemy.hp = 1;
    applyGlobalAction(state, 'urban-action', {
      battleId: state.urbanBattle!.id, round: state.urbanBattle!.battle.round,
      turnIndex: state.urbanBattle!.battle.turnIndex, action: 'attack', commandId: 'hit-1',
    });
    expect(state.urbanBattle!.battle.outcome).toMatchObject({ type: 'raider-down' });
    expect(state.urbanBattle!.result).toBe('victory');
    expect(urbanBattleDto(state).actions.find((action) => action.id === 'urban-capture'))
      .toMatchObject({ enabled: true, label: expect.stringContaining('Capturer') });
    applyGlobalAction(state, 'urban-capture', { battleId: state.urbanBattle!.id, commandId: 'cap-x' });
    expect(state.surface.guild.contracts[CONTRACT]).toBe('ready');
    expect(state.surface.capturedMonster).toEqual({ monsterId: 'slime', contractId: CONTRACT, method: 'capture' });
  });

  it('refuse la descente hors de la taverne, sans débiter une minute', () => {
    const state = campaign();
    state.player.level = 10;
    const slave = state.dungeon.slaves.get('slave-1')!;
    slave.job = 'idle';
    selectUrbanCompanion(state, slave.id);
    journey(state, CITY);
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    command(state, 'world-guild', { step: 'join' });
    command(state, 'world-guild', { step: 'accept', contractId: CONTRACT });
    // On reste à la guilde : pas dans le quartier de la taverne.
    expect(surveyAction(state)).toBeUndefined();
    const minuteBefore = state.city.minuteOfDay;
    expect(() => command(state, 'world-guild', { step: 'survey', contractId: CONTRACT })).toThrow();
    expect(state.city.minuteOfDay).toBe(minuteBefore);
    expect(state.urbanBattle).toBeNull();
  });

  it('refuse la descente quand l’accompagnateur est parti en mission, sans débiter de temps', () => {
    const state = atTavernWithActiveContract();
    const slave = state.dungeon.slaves.get('slave-1')!;
    const agentId = slave.characterId ?? slave.id;
    const registry = { missions: [] as ReturnType<typeof startMission>[] };
    startMission(registry, { id: 'm-slave-1', kind: 'gather', agentId, now: state.day, seed: 'mission' }, new Set([agentId]), 1);
    state.missions = registry;
    expect(surveyAction(state)).toMatchObject({ enabled: false, disabledReason: expect.stringMatching(/accompagnateur/) });
    const minuteBefore = state.city.minuteOfDay;
    expect(() => command(state, 'world-guild', { step: 'survey', contractId: CONTRACT })).toThrow(/accompagnateur/);
    expect(state.city.minuteOfDay).toBe(minuteBefore);
    expect(state.urbanBattle).toBeNull();
  });

  it('un combat urbain ordinaire contre un PNJ ne valide pas le contrat de capture', () => {
    const state = atTavernWithActiveContract();
    applyGlobalAction(state, 'back-to-town');
    visit(state, 'city-streets');
    state.surface.knownNpcs.villageoise = 'city-streets';
    startUrbanBattle(state, 'villageoise');
    expect(state.urbanBattle!.monsterId).toBeNull();
    expect(state.urbanBattle!.contractId).toBeNull();
    const npc = state.urbanBattle!.battle.actors.find((actor) => actor.id === 'npc-villageoise')!;
    npc.resistances.lust = 0;
    npc.lust = npc.maxLust - 1;
    castSirenCall(state, npc.id, 'cast-npc');
    expect(state.urbanBattle!.result).toBe('victory');
    expect(state.surface.guild.contracts[CONTRACT]).toBe('active');
    expect(state.surface.capturedMonster ?? null).toBeNull();
    expect(() => applyGlobalAction(state, 'urban-capture', { battleId: state.urbanBattle!.id, commandId: 'cap-npc' })).toThrow();
    expect(() => command(state, 'urban-leave')).toThrow();
    applyGlobalAction(state, 'urban-resolve', { battleId: state.urbanBattle!.id, revision: 1, choice: 'decline' });
    command(state, 'urban-leave');
    expect(state.surface.guild.contracts[CONTRACT]).toBe('active');
  });
});
