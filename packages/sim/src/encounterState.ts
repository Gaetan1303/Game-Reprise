import type { BattleState } from './battleSim.js';

export type EncounterState = 'idle' | 'battle' | 'trap' | 'corridor' | 'complete';

export const ENCOUNTER_TRANSITIONS: Readonly<
  Record<EncounterState, readonly EncounterState[]>
> = Object.freeze<Record<EncounterState, readonly EncounterState[]>>({
  idle: Object.freeze(['idle', 'battle', 'trap', 'corridor', 'complete']),
  battle: Object.freeze(['idle', 'corridor', 'complete']),
  trap: Object.freeze(['corridor', 'battle', 'complete']),
  corridor: Object.freeze(['idle', 'battle', 'trap', 'complete']),
  complete: Object.freeze([]),
});

export interface EncounterHost {
  complete: boolean;
  battle: BattleState | null;
  trapEncounter: string | null;
  inCorridor: boolean;
}

export function encounterStateOf(host: EncounterHost): EncounterState {
  if (host.complete) {
    return 'complete';
  }
  if (host.battle !== null) {
    return 'battle';
  }
  if (host.trapEncounter !== null) {
    return 'trap';
  }
  if (host.inCorridor) {
    return 'corridor';
  }
  return 'idle';
}

export function canTransitionEncounter(from: EncounterState, to: EncounterState): boolean {
  return from === to || ENCOUNTER_TRANSITIONS[from].includes(to);
}

export class EncounterController {
  constructor(private readonly host: EncounterHost) {}

  get state(): EncounterState {
    return encounterStateOf(this.host);
  }

  get battle(): BattleState | null {
    return this.host.battle;
  }

  get trapEncounter(): string | null {
    return this.host.trapEncounter;
  }

  isActive(): boolean {
    const state = this.state;
    return state === 'battle' || state === 'trap';
  }

  enterBattle(battle: BattleState): void {
    this.transition('battle');
    this.host.inCorridor = false;
    this.host.trapEncounter = null;
    this.host.battle = battle;
  }

  enterTrap(roomId: string): void {
    this.transition('trap');
    this.host.inCorridor = false;
    this.host.battle = null;
    this.host.trapEncounter = roomId;
  }

  enterCorridor(): void {
    this.transition('corridor');
    this.host.battle = null;
    this.host.trapEncounter = null;
    this.host.inCorridor = true;
  }

  clearBattle(): void {
    this.transition('idle');
    this.host.battle = null;
  }

  backToRoom(): void {
    this.transition('idle');
    this.host.battle = null;
    this.host.trapEncounter = null;
    this.host.inCorridor = false;
  }

  completeInvasion(): void {
    this.transition('complete');
    this.host.complete = true;
  }

  private transition(to: EncounterState): void {
    const from = this.state;
    if (!canTransitionEncounter(from, to)) {
      throw new Error(`Invalid encounter transition ${from} -> ${to}.`);
    }
  }
}

export function createEncounterController(host: EncounterHost): EncounterController {
  return new EncounterController(host);
}
