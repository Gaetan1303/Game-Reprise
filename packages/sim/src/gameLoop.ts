import type { World } from './world.js';

export type GamePhase = 'setup' | 'day' | 'day-resolution' | 'night' | 'report';

export const GAME_PHASE_TRANSITIONS: Readonly<
  Record<GamePhase, readonly GamePhase[]>
> = Object.freeze({
  setup: Object.freeze<GamePhase[]>(['day']),
  day: Object.freeze<GamePhase[]>(['day-resolution']),
  'day-resolution': Object.freeze<GamePhase[]>(['night']),
  night: Object.freeze<GamePhase[]>(['report']),
  report: Object.freeze<GamePhase[]>(['day']),
});

export interface EconomySummary {
  readonly income: bigint;
  readonly upkeep: bigint;
}

export interface GameLoopHooks {
  isSetupComplete(): boolean;
  resolveEconomy(): EconomySummary;
  startNightRaid(): void;
  isRaidFinished(): boolean;
}

export function canTransitionGamePhase(from: GamePhase, to: GamePhase): boolean {
  return GAME_PHASE_TRANSITIONS[from].includes(to);
}

/**
 * Machine à états de la boucle de jeu : la boucle de gestion (setup, jour,
 * résolution économique) et la boucle RPG (invasion nocturne, rapport)
 * partagent la même phase métier, et chaque transition est gardée.
 */
export class GameLoop {
  #phase: GamePhase = 'setup';
  #day = 0;
  #economy: EconomySummary | null = null;

  constructor(
    private readonly world: World,
    private readonly hooks: GameLoopHooks,
  ) {}

  get phase(): GamePhase {
    return this.#phase;
  }

  get day(): number {
    return this.#day;
  }

  get economy(): EconomySummary | null {
    return this.#economy;
  }

  get isNightRaidActive(): boolean {
    return this.#phase === 'night';
  }

  get allowsDungeonManagement(): boolean {
    return this.#phase !== 'night';
  }

  canEndDay(): boolean {
    return this.#phase === 'day';
  }

  completeSetup(): void {
    if (!this.hooks.isSetupComplete()) {
      throw new Error('Cannot start the game before the setup is complete.');
    }
    this.transition('day');
    this.#day = 1;
    this.emit('DAY_STARTED', { day: this.#day });
  }

  endDay(): void {
    this.transition('day-resolution');
    const economy = this.hooks.resolveEconomy();
    this.#economy = economy;
    this.emit('DAY_ENDED', {
      day: this.#day,
      income: economy.income,
      upkeep: economy.upkeep,
      net: economy.income - economy.upkeep,
    });
    this.transition('night');
    this.hooks.startNightRaid();
    this.emit('NIGHT_RAID_STARTED', { day: this.#day });
  }

  finishRaid(): void {
    if (!this.hooks.isRaidFinished()) {
      throw new Error('The night raid is still in progress.');
    }
    this.transition('report');
    this.emit('RAID_REPORT_READY', { day: this.#day });
  }

  returnToDungeon(): void {
    if (this.#phase !== 'report') {
      throw new Error('Return to the dungeon is only available after the raid report.');
    }
    this.transition('day');
    this.#day += 1;
    this.emit('DAY_STARTED', { day: this.#day });
  }

  private transition(to: GamePhase): void {
    const from = this.#phase;
    if (!canTransitionGamePhase(from, to)) {
      throw new Error(`Invalid game phase transition ${from} -> ${to}.`);
    }
    this.#phase = to;
    this.emit('PHASE_CHANGED', { from, to, day: this.#day });
  }

  private emit(
    eventType: string,
    payload: Readonly<Record<string, string | number | bigint | boolean>>,
  ): void {
    this.world.dispatch({ type: 'EMIT_EVENT', eventType, payload });
  }
}
