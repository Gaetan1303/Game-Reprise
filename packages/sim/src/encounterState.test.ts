import { describe, expect, it } from 'vitest';
import type { BattleState } from './battleSim.js';
import {
  ENCOUNTER_TRANSITIONS,
  EncounterController,
  canTransitionEncounter,
  encounterStateOf,
  type EncounterHost,
} from './encounterState.js';

function host(overrides: Partial<EncounterHost> = {}): EncounterHost {
  return {
    complete: false,
    battle: null,
    trapEncounter: null,
    inCorridor: false,
    ...overrides,
  };
}

const battleStub = { id: 'battle-1' } as BattleState;

describe('encounter state machine', () => {
  it('projects the state with the precedence complete > battle > trap > corridor > idle', () => {
    expect(encounterStateOf(host())).toBe('idle');
    expect(encounterStateOf(host({ inCorridor: true }))).toBe('corridor');
    expect(encounterStateOf(host({ inCorridor: true, trapEncounter: 'room-1' }))).toBe('trap');
    expect(
      encounterStateOf(host({ inCorridor: true, trapEncounter: 'room-1', battle: battleStub })),
    ).toBe('battle');
    expect(
      encounterStateOf(host({ inCorridor: true, trapEncounter: 'room-1', complete: true })),
    ).toBe('complete');
  });

  it('walks the full invasion loop through declared transitions', () => {
    const raid = host();
    const encounter = new EncounterController(raid);

    expect(encounter.state).toBe('idle');

    encounter.enterBattle(battleStub);
    expect(encounter.state).toBe('battle');
    expect(raid.battle).toBe(battleStub);
    expect(raid.inCorridor).toBe(false);

    encounter.clearBattle();
    expect(encounter.state).toBe('idle');
    expect(raid.battle).toBeNull();

    encounter.enterTrap('room-1');
    expect(encounter.state).toBe('trap');
    expect(raid.trapEncounter).toBe('room-1');

    encounter.enterCorridor();
    expect(encounter.state).toBe('corridor');
    expect(raid.inCorridor).toBe(true);
    expect(raid.trapEncounter).toBeNull();

    encounter.backToRoom();
    expect(encounter.state).toBe('idle');
    expect(raid.inCorridor).toBe(false);

    encounter.completeInvasion();
    expect(encounter.state).toBe('complete');
    expect(raid.complete).toBe(true);
  });

  it('lets a resolved trap flow into the room monster battle', () => {
    const trapRaid = host({ trapEncounter: 'room-1' });
    const encounter = new EncounterController(trapRaid);

    expect(canTransitionEncounter('trap', 'battle')).toBe(true);
    encounter.enterBattle(battleStub);
    expect(encounter.state).toBe('battle');
    expect(trapRaid.trapEncounter).toBeNull();
    expect(trapRaid.battle).toBe(battleStub);
  });

  it('refuses transitions outside the declared table', () => {
    const doneRaid = host({ complete: true });
    expect(() => new EncounterController(doneRaid).enterTrap('room-1')).toThrow(
      'Invalid encounter transition complete -> trap.',
    );
  });

  it('lets a battle end directly into the invasion completion', () => {
    const raid = host({ battle: battleStub });
    const encounter = new EncounterController(raid);

    expect(canTransitionEncounter('battle', 'complete')).toBe(true);
    encounter.completeInvasion();

    expect(encounter.state).toBe('complete');
    expect(raid.complete).toBe(true);
  });

  it('keeps the transition table closed over every state', () => {
    for (const [from, targets] of Object.entries(ENCOUNTER_TRANSITIONS)) {
      expect(Object.keys(ENCOUNTER_TRANSITIONS)).toContain(from);
      for (const to of targets) {
        expect(Object.keys(ENCOUNTER_TRANSITIONS)).toContain(to);
      }
    }
  });
});
