import { describe, expect, it } from 'vitest';
import { dayEvents } from '../../../../../packages/content/src/index.js';
import { createGameState } from '../state/factory.js';
import { slaveMaxHp } from '../systems/allies.js';
import { startNightRaid } from './start.js';
import { toggleSlaveRaidCommand } from '../commands/characterCare.js';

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
