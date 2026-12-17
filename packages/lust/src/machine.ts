import { Lust, MAX_LUST, type ViolationBeat } from './stages.js';
import { MAX_WOUNDS, totalBleed, woundFor, type Wound } from './wounds.js';

export interface LustChange {
  readonly applied: number;
  readonly from: Lust;
  readonly to: Lust;
  readonly beat: ViolationBeat | null;
}

export class LustMachine {
  #value = 0;
  #max: number;
  #wounds: Wound[] = [];

  constructor(
    private readonly raider: string,
    max: number = MAX_LUST,
  ) {
    if (!Number.isFinite(max) || max <= 0) {
      throw new RangeError('Lust maximum must be a positive number');
    }
    this.#max = max;
  }

  get value(): number {
    return this.#value;
  }

  get max(): number {
    return this.#max;
  }

  get state(): Lust {
    return Lust.of(this.#value, this.#max);
  }

  get captured(): boolean {
    return this.#value >= this.#max;
  }

  get wounds(): readonly Wound[] {
    return this.#wounds;
  }

  get bleeding(): number {
    return totalBleed(this.#wounds);
  }

  /**
   * Réaligne la valeur sur l'état du combat (resync) : les blessures et les
   * beats ne sont pas touchés — contrairement à add(), qui les incrémente.
   */
  resync(value: number): void {
    this.#value = Number.isFinite(value) ? Math.max(0, Math.min(this.#max, value)) : 0;
  }

  /**
   * Applique un gain de lust brut : la résistance est pré-appliquée par
   * l'appelant (resistanceAdjusted), la machine ne la connait pas.
   */
  add(magnitude: number, roll = 0): LustChange {
    const from = this.state;
    const applied = from.adjust(Math.max(0, magnitude), 0);
    this.#value = Math.min(this.#max, this.#value + applied);
    const to = this.state;
    return {
      applied,
      from,
      to,
      beat: from.violate({ raider: this.raider, roll }),
    };
  }

  inflict(overkill: number, maxHp: number, roll = 0): Wound | null {
    if (this.#wounds.length >= MAX_WOUNDS) return null;
    const wound = woundFor(overkill, maxHp, roll);
    this.#wounds = [...this.#wounds, wound];
    return wound;
  }

  goreLine(wound: Wound, roll = 0): string {
    return this.state.describeGore(wound, roll);
  }

  bleedTick(): number {
    return this.bleeding;
  }

  reset(): void {
    this.#value = 0;
    this.#wounds = [];
  }
}
