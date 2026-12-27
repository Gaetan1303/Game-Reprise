import { describe, expect, it } from 'vitest';
import { dayEvents } from '../../../../../packages/content/src/index.js';
import { createGameState } from '../state/factory.js';
import { slaveMaxHp } from '../systems/allies.js';
import { startNightRaid } from './start.js';
import { toggleSlaveRaidCommand } from '../commands/characterCare.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { createRaider } from './raiders.js';
import { HISTORICAL_RAIDER_CLASS_IDS } from './profileRegistry.js';

describe('startNightRaid — PV des défenseurs', () => {
  it('préserve les blessures entre la gestion quotidienne et le raid', () => {
    const state = createGameState();
    const slave = state.dungeon.slaves.get('slave-1')!;
    slave.raidEquipped = true;
    const maxHp = slaveMaxHp(slave);
    const remainingHp = Math.floor(maxHp / 2);
    slave.raidMaxHp = maxHp;
    slave.raidHp = remainingHp;
    state.dayEvent = dayEvents[0]!;

    const raid = startNightRaid(state);

    expect(slave.raidHp).toBe(remainingHp);
    expect(raid.allies.find((ally) => ally.id === slave.id)?.hp).toBe(remainingHp);
  });

  it('initialise à pleine vie un défenseur issu d’une ancienne sauvegarde sans PV', () => {
    const state = createGameState();
    const slave = state.dungeon.slaves.get('slave-1')!;
    slave.raidEquipped = true;
    delete slave.raidMaxHp;
    delete slave.raidHp;
    state.dayEvent = dayEvents[0]!;

    startNightRaid(state);

    expect(slave.raidHp).toBe(slaveMaxHp(slave));
    expect(slave.raidMaxHp).toBe(slaveMaxHp(slave));
  });

  it('conserve les PV après blessure, retrait et rééquipement jusqu’au raid', () => {
    const state = createGameState();
    const slave = state.dungeon.slaves.get('slave-1')!;
    slave.raidEquipped = true;
    slave.raidMaxHp = slaveMaxHp(slave);
    slave.raidHp = Math.floor(slave.raidMaxHp / 2);

    toggleSlaveRaidCommand(state, { slaveId: slave.id });
    expect(slave.raidEquipped).toBe(false);
    expect(slave.raidHp).toBe(Math.floor(slave.raidMaxHp! / 2));
    toggleSlaveRaidCommand(state, { slaveId: slave.id });
    expect(slave.raidHp).toBe(Math.floor(slave.raidMaxHp! / 2));

    state.dayEvent = dayEvents[0]!;
    const raid = startNightRaid(state);
    expect(raid.allies.find((ally) => ally.id === slave.id)?.hp).toBe(slave.raidHp);
  });
});

describe('persisted raider class identities', () => {
  it('migrates historic profile indexes and keeps the selected future IDs through a catalogue reorder and save restore', () => {
    const state = createGameState();
    state.dayEvent = dayEvents[0]!;
    const active = startNightRaid(state);
    const legacy = JSON.parse(exportSave(state)) as { activeRaid: Record<string, unknown> };
    const savedRaid = legacy.activeRaid;
    const originalIds = active.raiderProfileIds;
    const indexes = originalIds.map(id => HISTORICAL_RAIDER_CLASS_IDS.indexOf(id as typeof HISTORICAL_RAIDER_CLASS_IDS[number]));
    delete savedRaid.raiderProfileIds;
    savedRaid.raiderProfileIndexes = indexes;
    const migrated = restoreSave(createGameState(), JSON.stringify(legacy));
    expect(migrated.activeRaid?.raiderProfileIds).toEqual(originalIds);

    // Simulate a saved roster drawn under a different catalogue order. The
    // encounter keeps the stable IDs and never reinterprets them as indexes.
    const changedCatalogSave = JSON.parse(exportSave(migrated)) as { activeRaid: Record<string, unknown> };
    changedCatalogSave.activeRaid.raiderProfileIds = ['brawler', 'hunter'];
    changedCatalogSave.activeRaid.raiderCount = 2;
    changedCatalogSave.activeRaid.raiderIndex = 0;
    changedCatalogSave.activeRaid.raiderLevels = [0, 0];
    const resumed = restoreSave(createGameState(), JSON.stringify(changedCatalogSave));
    expect(resumed.activeRaid?.raiderProfileIds).toEqual(['brawler', 'hunter']);
    createRaider(resumed, resumed.activeRaid!);
    expect(resumed.activeRaid?.raiderProfileId).toBe('brawler');
  });

  it('continues a legacy raid whose future profiles came from the former image discovery order', () => {
    const state = createGameState();
    state.dayEvent = dayEvents[0]!;
    startNightRaid(state);
    const legacy = JSON.parse(exportSave(state)) as { activeRaid: Record<string, unknown> };
    legacy.activeRaid.raiderProfileIndexes = [12, 20];
    legacy.activeRaid.raiderCount = 2;
    legacy.activeRaid.raiderIndex = 0;
    legacy.activeRaid.raiderLevels = [0, 0];
    delete legacy.activeRaid.raiderProfileIds;

    const resumed = restoreSave(createGameState(), JSON.stringify(legacy));
    expect(resumed.activeRaid?.raiderProfileIds).toEqual(['cultivatrice', 'villageois']);
    createRaider(resumed, resumed.activeRaid!);
    expect(resumed.activeRaid?.raiderProfileId).toBe('cultivatrice');
    resumed.activeRaid!.raiderIndex = 1;
    createRaider(resumed, resumed.activeRaid!);
    expect(resumed.activeRaid?.raiderProfileId).toBe('villageois');
  });
});
