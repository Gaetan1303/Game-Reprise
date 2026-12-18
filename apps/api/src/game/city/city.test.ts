import { describe, expect, it } from 'vitest';
import {
  applyGlobalAction,
  applyRoomAction,
  createGameState,
  exportSave,
  restoreSave,
  resolveEndDay,
  townDto,
  type GameState,
} from '../../gameState.js';
import { applyCityCommand } from './commands.js';
import { resolveCityDay } from './lifecycle.js';
import { CITY_COST } from '../../../../../packages/content/src/index.js';

function startReadyGame(state: GameState): void {
  applyGlobalAction(state, 'set-difficulty', { difficulty: 'normal' });
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', {signatureId:'blood.vital-trace'});
}

function readyState(): GameState {
  const state = createGameState();
  startReadyGame(state);
  return state;
}

function request(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { requestId: overrides.requestId ?? 'req-1', ...overrides };
}

function resolveEncounterTurn(state: GameState): void {
  const active = state.activeRaid!;
  if (active.raid.trapEncounter !== null) {
    if (active.raid.trapPhase === 'selection') {
      const trap = state.dungeon.rooms.get(active.raid.trapEncounter)?.occupants.find(item => item.kind === 'trap' && item.armed);
      if (!trap) throw new Error('Missing prepared trap.');
      applyGlobalAction(state, 'trigger-trap', { trapId: trap.id });
    } else if (active.raid.trapPhase === 'trap') applyGlobalAction(state, 'continue-trap');
    else applyGlobalAction(state, 'end-battle-turn');
  } else applyGlobalAction(state, 'end-battle-turn');
}

function finishActiveRaid(state: GameState): void {
  for (let command = 0; command < 1_024; command += 1) {
    const active = state.activeRaid;
    if (active?.complete) {
      return;
    }
    if (active?.pendingCapture !== null && active?.pendingCapture !== undefined) {
      applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    } else if (active?.raid.battle !== null || active?.raid.trapEncounter !== null) {
      resolveEncounterTurn(state);
    } else {
      applyGlobalAction(state, active?.world.blocked === null ? 'advance-raid' : 'continue-raid');
    }
  }
  throw new Error('Raid did not finish within the test command bound.');
}

describe('city clock', () => {
  it('explore consumes exactly one hour from 08:00', () => {
    const state = readyState();
    applyCityCommand(state, 'city-explore', request());
    expect(state.city.minuteOfDay).toBe(540);
  });

  it('refuses an action that would end after closing time, without mutation', () => {
    const state = readyState();
    state.city.minuteOfDay = 1_150;
    const before = structuredClone(state.city);
    expect(() => applyCityCommand(state, 'city-explore', request())).toThrowError(/closing/i);
    expect(state.city).toEqual(before);
  });

  it('accepts an action ending exactly at 20:00 then blocks the next one', () => {
    const state = readyState();
    state.city.minuteOfDay = 1_140;
    applyCityCommand(state, 'city-explore', request({ requestId: 'r1' }));
    expect(state.city.minuteOfDay).toBe(1_200);
    state.city.pendingEvent = null;
    const before = structuredClone(state.city);
    expect(() => applyCityCommand(state, 'city-explore', request({ requestId: 'r2' }))).toThrowError(/closing/i);
    expect(state.city).toEqual(before);
  });

  it('GET projections never consume time or rng', () => {
    const state = readyState();
    const before = structuredClone(state.city);
    townDto(state);
    expect(state.city).toEqual(before);
  });
});

describe('city receipts', () => {
  it('replays the same requestId with the same payload without a second cost', () => {
    const state = readyState();
    state.player.mana = 10;
    state.player.energy = 10;
    state.dungeon.gold = 1_000n;
    const payload = request({ requestId: 'plant-1' });
    applyCityCommand(state, 'city-plant-chaos-seed', payload);
    const seeds = state.city.seeds.length;
    const gold = state.dungeon.gold;
    applyCityCommand(state, 'city-plant-chaos-seed', payload);
    expect(state.city.seeds.length).toBe(seeds);
    expect(state.dungeon.gold).toBe(gold);
  });

  it('replays an identical request even when its original revision is now old', () => {
    const state = readyState();
    state.player.mana = 10;
    state.player.energy = 10;
    state.dungeon.gold = 1_000n;
    const payload = request({ requestId: 'old-revision', expectedRevision: state.city.revision });
    applyCityCommand(state, 'city-plant-chaos-seed', payload);
    const after = structuredClone(state.city);
    applyCityCommand(state, 'city-plant-chaos-seed', payload);
    expect(state.city).toEqual(after);
  });

  it('refuses the same requestId with a different payload', () => {
    const state = readyState();
    applyCityCommand(state, 'city-explore', request({ requestId: 'dup' }));
    expect(() => applyCityCommand(state, 'city-plant-chaos-seed', request({ requestId: 'dup' }))).toThrowError(
      /different payload/i,
    );
  });

  it('refuses a stale expectedRevision without mutation', () => {
    const state = readyState();
    const revision = state.city.revision;
    expect(() =>
      applyCityCommand(state, 'city-explore', request({ requestId: 'stale', expectedRevision: revision + 5 })),
    ).toThrowError(/refresh/i);
    expect(state.city.revision).toBe(revision);
  });
});

describe('pending city events', () => {
  it('blocks end-day and other city actions while an event is pending', () => {
    const state = readyState();
    state.city.pendingEvent = {
      id: 'evt-1',
      definitionId: 'npc-street-vendor',
      day: state.day,
      minute: 600,
      status: 'pending',
    };
    expect(() => resolveEndDay(state)).toThrowError(/city event/i);
    expect(() => applyCityCommand(state, 'city-explore', request())).toThrowError(/event/i);
  });

  it('resolves the pending event and frees the city', () => {
    const state = readyState();
    state.dungeon.gold = 100n;
    state.city.pendingEvent = {
      id: 'evt-1',
      definitionId: 'npc-street-vendor',
      day: state.day,
      minute: 600,
      status: 'pending',
    };
    applyCityCommand(state, 'city-resolve-event', request({ eventId: 'evt-1', choiceId: 'chat' }));
    expect(state.city.pendingEvent).toBeNull();
    expect(state.city.lastEventDay['npc-street-vendor']).toBe(state.day);
  });

  it('a guard sanction without resources closes the city for the day', () => {
    const state = readyState();
    state.dungeon.gold = 0n;
    state.city.pendingEvent = {
      id: 'evt-guard',
      definitionId: 'guard-check',
      day: state.day,
      minute: 600,
      status: 'pending',
    };
    applyCityCommand(state, 'city-resolve-event', request({ eventId: 'evt-guard', choiceId: 'accept' }));
    expect(state.city.blockedUntilDay).toBe(state.day);
    expect(state.city.infamy).toBe(5);
    expect(() =>
      applyCityCommand(state, 'city-explore', request({ requestId: 'after-guard' })),
    ).toThrowError(/guards closed/i);
  });

  it('a failed guard roll with low infamy narrows the choices to pay or accept', () => {
    const state = readyState();
    state.dungeon.gold = 0n;
    state.city.pendingEvent = {
      id: 'evt-guard',
      definitionId: 'guard-check',
      day: state.day,
      minute: 600,
      status: 'pending',
      narrowedChoices: ['pay', 'accept'],
    };
    expect(() =>
      applyCityCommand(state, 'city-resolve-event', request({ eventId: 'evt-guard', choiceId: 'explain' })),
    ).toThrowError(/no longer on the table/i);
    applyCityCommand(state, 'city-resolve-event', request({ eventId: 'evt-guard', choiceId: 'accept' }));
    expect(state.city.pendingEvent).toBeNull();
  });
});

describe('infiltration and dossiers', () => {
  it('searching discovers exactly one dossier and never duplicates it', () => {
    const state = readyState();
    state.player.energy = 10;
    applyCityCommand(state, 'city-infiltrate', request({ requestId: 'inf-1' }));
    const discovered = Object.keys(state.city.dossiers);
    expect(discovered).toHaveLength(1);
    applyCityCommand(state, 'city-infiltrate', request({ requestId: 'inf-2' }));
    expect(Object.keys(state.city.dossiers)).toHaveLength(2);
  });

  it('searching with no lead left is refused without cost', () => {
    const state = readyState();
    state.city.dossiers = {
      isolde: { id: 'isolde', kind: 'character', targetId: 'isolde', discoveredDay: 1, source: 'explore' },
      'enemy-veiled-hand': {
        id: 'enemy-veiled-hand',
        kind: 'enemy',
        targetId: 'enemy-veiled-hand',
        discoveredDay: 1,
        source: 'explore',
      },
    };
    const before = structuredClone(state.city);
    const energy = state.player.energy;
    expect(() => applyCityCommand(state, 'city-infiltrate', request())).toThrowError(/lead/i);
    expect(state.city).toEqual(before);
    expect(state.player.energy).toBe(energy);
  });

  it('starting the Isolde adventure costs 90 minutes and 1 energy, resuming is free', () => {
    const state = readyState();
    state.player.energy = 10;
    state.city.dossiers = {
      isolde: { id: 'isolde', kind: 'character', targetId: 'isolde', discoveredDay: 1, source: 'explore' },
    };
    applyCityCommand(state, 'city-infiltrate', request({ requestId: 'adv-1', dossierId: 'isolde' }));
    expect(state.city.minuteOfDay).toBe(480 + 90);
    expect(state.city.adventures['adventure-isolde'].currentNodeId).toBe('introduction');
    const minute = state.city.minuteOfDay;
    const energy = state.player.energy;
    const adventures = structuredClone(state.city.adventures);
    applyCityCommand(state, 'city-infiltrate', request({ requestId: 'adv-2', dossierId: 'isolde' }));
    expect(state.city.minuteOfDay).toBe(minute);
    expect(state.player.energy).toBe(energy);
    expect(state.city.adventures).toEqual(adventures);
  });
});

describe('chaos seeds and daily tick', () => {
  it('plants with exact costs, a dormant seed and +3 infamy', () => {
    const state = readyState();
    state.player.mana = 10;
    state.player.energy = 10;
    state.dungeon.gold = 1_000n;
    state.dungeon.materials = 20;
    const cost = CITY_COST.plantSeed;
    applyCityCommand(state, 'city-plant-chaos-seed', request());
    expect(state.player.mana).toBe(10 - cost.mana);
    expect(state.player.energy).toBe(10 - cost.energy);
    expect(state.dungeon.gold).toBe(1_000n - cost.gold);
    expect(state.dungeon.materials).toBe(20 - cost.materials);
    expect(state.city.seeds).toEqual([{ id: `seed-${state.day}-1`, plantedDay: state.day, status: 'dormant' }]);
    expect(state.city.infamy).toBe(3);
    expect(state.city.infamyIncidentToday).toBe(true);
  });

  it('refuses planting without resources and deducts nothing', () => {
    const state = readyState();
    state.player.mana = 1;
    const before = structuredClone(state.city);
    const gold = state.dungeon.gold;
    const materials = state.dungeon.materials;
    expect(() => applyCityCommand(state, 'city-plant-chaos-seed', request())).toThrowError(/resources/i);
    expect(state.city).toEqual(before);
    expect(state.dungeon.gold).toBe(gold);
    expect(state.dungeon.materials).toBe(materials);
  });

  it('caps active and dormant seeds at five', () => {
    const state = readyState();
    state.player.mana = 10;
    state.player.energy = 10;
    state.dungeon.gold = 1_000n;
    state.dungeon.materials = 100;
    for (let index = 0; index < 5; index += 1) {
      state.city.seeds.push({ id: `seed-x-${index}`, plantedDay: 1, status: 'active' });
    }
    expect(() => applyCityCommand(state, 'city-plant-chaos-seed', request())).toThrowError(/sustain/i);
  });

  it('caps plantings at two per day', () => {
    const state = readyState();
    state.player.mana = 10;
    state.player.energy = 10;
    state.dungeon.gold = 1_000n;
    state.dungeon.materials = 100;
    applyCityCommand(state, 'city-plant-chaos-seed', request({ requestId: 'p1' }));
    applyCityCommand(state, 'city-plant-chaos-seed', request({ requestId: 'p2' }));
    expect(() => applyCityCommand(state, 'city-plant-chaos-seed', request({ requestId: 'p3' }))).toThrowError(
      /per day/i,
    );
  });

  it('the end-of-day tick applies once per day even if called twice', () => {
    const state = readyState();
    state.city.seeds.push({ id: 'seed-a', plantedDay: state.day - 1, status: 'dormant' });
    state.city.lastResolvedDay = null;
    resolveCityDay(state);
    const after = structuredClone(state.city);
    resolveCityDay(state);
    expect(state.city).toEqual(after);
    expect(state.city.seeds[0]!.status).toBe('active');
  });
});

describe('conquest and governance', () => {
  it('refuses conquest before 100% chaos', () => {
    const state = readyState();
    state.city.chaosBp = 9_000;
    state.city.mode = 'independent';
    expect(() => applyCityCommand(state, 'city-conquer', request())).toThrowError(/100%/i);
    expect(state.city.mode).toBe('independent');
  });

  it('conquers at 100% and initializes governance', () => {
    const state = readyState();
    state.player.mana = 10;
    state.player.energy = 10;
    state.dungeon.gold = 1_000n;
    state.city.chaosBp = 10_000;
    state.city.mode = 'conquest-ready';
    applyCityCommand(state, 'city-conquer', request());
    expect(state.city.mode).toBe('governed');
    expect(state.city.governance).toEqual({ legitimacy: 40, resistance: 50, lastDirectiveDay: null });
    expect(state.city.stability).toBe(30);
  });

  it('applies the directive stability delta to the city', () => {
    const state = readyState();
    state.dungeon.gold = 1_000n;
    state.city.mode = 'governed';
    state.city.governance = { legitimacy: 40, resistance: 50, lastDirectiveDay: null };
    state.city.stability = 50;
    applyCityCommand(state, 'city-govern', request({ requestId: 'd1', directiveId: 'invest-services' }));
    expect(state.city.stability).toBe(58);
  });

  it('records stages crossed by a directive through applyChaosDelta', () => {
    const state = readyState();
    state.player.mana = 10;
    state.city.mode = 'governed';
    state.city.governance = { legitimacy: 40, resistance: 50, lastDirectiveDay: null };
    state.city.chaosBp = 1_900;
    applyCityCommand(state, 'city-govern', request({ requestId: 'd1', directiveId: 'tighten-magic-control' }));
    // 1 900 + 500 = 2 400 BP : le palier « whispers » est franchi et journalisé.
    expect(state.city.chaosBp).toBe(2_400);
    expect(state.city.reachedStages).toContain('whispers');
    expect(state.city.history.some((entry) => entry.type === 'stage' && /whispers/.test(entry.message))).toBe(true);
  });

  it('keeps the ledger clean when a city command fails mid-transaction', () => {
    const state = readyState();
    state.player.mana = 10;
    state.player.energy = 10;
    state.dungeon.gold = 1_000n;
    state.city.chaosBp = 10_000;
    state.city.mode = 'conquest-ready';
    const ledgerLength = state.dungeon.ledger.length;
    state.dungeon.gold = 10n;
    expect(() => applyCityCommand(state, 'city-conquer', request())).toThrowError(/resources/i);
    expect(state.dungeon.ledger.length).toBe(ledgerLength);
    expect(state.city.mode).toBe('conquest-ready');
    expect(state.city.receipts).toHaveLength(0);
  });

  it('allows one directive per day and refuses the second without cost', () => {
    const state = readyState();
    state.dungeon.gold = 1_000n;
    state.city.mode = 'governed';
    state.city.governance = { legitimacy: 40, resistance: 50, lastDirectiveDay: null };
    applyCityCommand(state, 'city-govern', request({ requestId: 'd1', directiveId: 'invest-services' }));
    expect(state.city.governance.legitimacy).toBe(45);
    const gold = state.dungeon.gold;
    expect(() =>
      applyCityCommand(state, 'city-govern', request({ requestId: 'd2', directiveId: 'invest-services' })),
    ).toThrowError(/per day/i);
    expect(state.dungeon.gold).toBe(gold);
  });
});

describe('blocked city projections', () => {
  it('disables infiltrate, sow, conquer and directive actions while the guards block the city', () => {
    const state = readyState();
    state.dungeon.gold = 1_000n;
    state.city.blockedUntilDay = state.day;
    const city = townDto(state).city;
    const byId = new Map(city.actions.map((entry) => [entry.id, entry]));
    expect(byId.get('city-infiltrate')?.enabled).toBe(false);
    expect(byId.get('city-infiltrate')?.disabledReason).toMatch(/guards/i);
    expect(byId.get('city-plant-chaos-seed')?.enabled).toBe(false);
    expect(byId.get('city-plant-chaos-seed')?.disabledReason).toMatch(/guards/i);
    expect(byId.get('city-conquer')?.enabled).toBe(false);
  });
});

describe('raid interplay', () => {
  it('blocks every city mutation while a raid is active or unresolved', () => {
    const state = readyState();
    resolveEndDay(state);
    expect(state.activeRaid).not.toBeNull();
    expect(() => applyCityCommand(state, 'city-explore', request())).toThrowError(/raid/i);
  });

  it('raises the dungeon search heat on the first city infamy incident of the day', () => {
    const state = readyState();
    state.player.mana = 10;
    state.player.energy = 10;
    state.dungeon.gold = 1_000n;
    state.dungeon.materials = 50;
    expect(state.searchHeat).toBe(0);

    applyCityCommand(state, 'city-plant-chaos-seed', request({ requestId: 'seed-heat-1' }));
    expect(state.city.infamy).toBe(3);
    expect(state.searchHeat).toBe(1);

    applyCityCommand(state, 'city-plant-chaos-seed', request({ requestId: 'seed-heat-2' }));
    expect(state.city.infamy).toBe(6);
    expect(state.searchHeat).toBe(1);
  });

  it('keeps the search heat untouched when a city command fails after an infamy effect', () => {
    const state = readyState();
    state.player.mana = 10;
    state.player.energy = 10;
    state.dungeon.gold = 1_000n;
    applyCityCommand(state, 'city-plant-chaos-seed', request({ requestId: 'seed-ok' }));
    expect(state.searchHeat).toBe(1);

    const before = structuredClone(state.city);
    state.player.mana = 0;
    expect(() =>
      applyCityCommand(state, 'city-plant-chaos-seed', request({ requestId: 'seed-fail' })),
    ).toThrowError(/resources/i);
    expect(state.searchHeat).toBe(1);
    expect(state.city).toEqual(before);
  });

  it('moves city infamy with the raid outcome at the end of the night', () => {
    const state = readyState();
    resolveEndDay(state);
    const infamyBefore = state.city.infamy;
    finishActiveRaid(state);

    const active = state.activeRaid!;
    const escapedRaiders = Math.max(0, active.raiderCount - active.defeated - active.captured);
    if (escapedRaiders > 0) {
      expect(state.city.infamy).toBe(Math.min(100, infamyBefore + 2));
      expect(state.searchHeat).toBeGreaterThan(0);
    } else {
      expect(state.city.infamy).toBe(Math.max(0, infamyBefore - 2));
    }
  });

  it('resets the city clock exactly once when the day increments after the raid', () => {
    const state = readyState();
    state.city.minuteOfDay = 900;
    resolveEndDay(state);
    const raid = state.activeRaid!;
    for (let command = 0; command < 1_024 && !raid.complete; command += 1) {
      if (raid.pendingCapture !== null) {
        applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
      } else if (raid.raid.battle !== null || raid.raid.trapEncounter !== null) {
        resolveEncounterTurn(state);
      } else {
        applyGlobalAction(state, raid.world.blocked === null ? 'advance-raid' : 'continue-raid');
      }
    }
    expect(raid.complete).toBe(true);
    expect(state.day).toBe(2);
    expect(state.city.minuteOfDay).toBe(480);
    expect(state.city.lastResolvedDay).toBe(1);
  });
});

describe('save and load', () => {
  it('migrates an old save without a city field', () => {
    const state = readyState();
    const legacyJson = exportSave(state);
    const legacy = JSON.parse(legacyJson) as Record<string, unknown>;
    delete legacy.city;
    const restored = restoreSave(createGameState(), JSON.stringify(legacy));
    expect(restored.city).toBeDefined();
    expect(restored.city.minuteOfDay).toBe(480);
    expect(restored.city.lastResolvedDay).toBe(restored.day - 1);
    expect(restored.day).toBe(state.day);
    expect(restored.dungeon.gold).toBe(state.dungeon.gold);
  });

  it('restores a save with an open city event identically', () => {
    const state = readyState();
    applyGlobalAction(state, 'skip-tutorial');
    applyGlobalAction(state, 'world-travel', { destination: 'city', requestId: 'save-city' });
    state.city.pendingEvent = {
      id: 'evt-open',
      definitionId: 'npc-street-vendor',
      day: state.day,
      minute: 700,
      status: 'pending',
    };
    state.city.rngCounter = 7;
    const saved = exportSave(state);
    const restored = restoreSave(createGameState(), saved);
    expect(restored.city.pendingEvent).toEqual(state.city.pendingEvent);
    expect(restored.city.rngCounter).toBe(7);
  });

  it('refuses a corrupted city payload without replacing the state', () => {
    const state = readyState();
    const saved = JSON.parse(exportSave(state)) as Record<string, unknown>;
    saved.city = { ...saved.city, schemaVersion: 99 };
    expect(() => restoreSave(createGameState(), JSON.stringify(saved))).toThrowError(/city state/i);
  });
});

it('records a witnessed manifestation once and awards the third audience offer',()=>{
  const state=readyState();
  applyGlobalAction(state, 'skip-tutorial');
  applyGlobalAction(state, 'world-travel', { destination: 'city', requestId: 'audience-city' });
  const soul=state.player.soul;
  expect(soul.factionStanding).toEqual({});
  for(let day=1;day<=3;day++){
    state.day=day;
    const payload=request({requestId:'voss-'+day,faction:'Voss'});
    applyGlobalAction(state,'city-audience',payload);
    applyGlobalAction(state,'city-audience',payload);
    expect(soul.factionStanding.Voss).toBe(day);
  }
  expect(soul.fragments).toHaveLength(1);
  expect(()=>applyGlobalAction(state,'city-audience',request({faction:'Voss'}))).toThrow();
  const restored=restoreSave(createGameState(),exportSave(state));
  expect(restored.player.soul.factionStanding).toEqual({Voss:3});
});
