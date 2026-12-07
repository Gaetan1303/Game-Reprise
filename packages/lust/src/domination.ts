import { Lust, type ViolationBeat } from './stages.js';

/** Issues de combat qui autorisent une scène de domination. */
export type DominanceOutcome = 'raider-down' | 'raider-captured';

export function isVictory(outcome: string): outcome is DominanceOutcome {
  return outcome === 'raider-down' || outcome === 'raider-captured';
}

/** Actes possibles. Le tag sert de clé d'asset. */
export type DominationTag =
  | 'anal'
  | 'vaginal'
  | 'oral'
  | 'breast'
  | 'tentacle'
  | 'bondage'
  | 'cum';

export const ACT_LABELS: Readonly<Record<DominationTag, string>> = {
  anal: 'Anal',
  vaginal: 'Vaginal',
  oral: 'Oral',
  breast: 'Seins',
  tentacle: 'Tentacules',
  bondage: 'Ligotage',
  cum: 'Éjaculation',
};

/**
 * Structure de la raider vaincue. `assets` permet d'épingler des fichiers
 * explicites ; sinon on retombe sur la convention de chemin.
 */
export interface Raider {
  readonly id: string;
  readonly name: string;
  readonly classId: string;
  readonly lust: number;
  readonly maxLust: number;
  readonly assets?: Partial<Record<DominationTag, readonly string[]>>;
}

export type Dominator =
  | { readonly kind: 'master'; readonly name: string }
  | { readonly kind: 'monster'; readonly monsterId: string; readonly name: string };

export interface DominationResult {
  readonly sceneId: string;
  readonly raiderId: string;
  readonly dominator: Dominator;
  /** Tag principal : c'est lui qui pilote l'asset. */
  readonly tag: DominationTag;
  /** Tags complets, principal en tête. */
  readonly tags: readonly DominationTag[];
  readonly asset: string;
  readonly assetSource: 'authored' | 'convention';
  readonly intensity: number;
  readonly beat: ViolationBeat | null;
}

/** Nombre de variantes attendues par la convention de chemin. */
export const CONVENTION_VARIANTS = 6;

/** Tags supplémentaires selon l'intensité de l'état de lust. */
const EXTRA_BY_INTENSITY: Readonly<Record<0 | 1 | 2 | 3, readonly DominationTag[]>> = {
  0: [],
  1: ['breast'],
  2: ['breast', 'bondage'],
  3: ['breast', 'bondage', 'cum'],
};

const DEFAULT_ACT: Readonly<Record<Dominator['kind'], DominationTag>> = {
  master: 'anal',
  monster: 'tentacle',
};

export interface OpenOptions {
  readonly dominator: Dominator;
  readonly outcome: DominanceOutcome;
  readonly act?: DominationTag;
  readonly roll?: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Scène de domination d'une raider vaincue. Une instance par raider.
 * Le maître du donjon ou un monstre agit ; les tags produits résolvent
 * l'asset de la raider.
 */
export class Domination {
  constructor(readonly raider: Raider) {}

  static forRaider(raider: Raider): Domination {
    return new Domination(raider);
  }

  static canOpen(outcome: string): boolean {
    return isVictory(outcome);
  }

  get state(): Lust {
    return Lust.of(this.raider.lust, this.raider.maxLust);
  }

  open(options: OpenOptions): DominationResult {
    if (!isVictory(options.outcome)) {
      throw new Error(
        `La scène de domination exige une victoire de combat (reçu « ${options.outcome} »).`,
      );
    }
    const roll = clamp01(options.roll ?? 0);
    const tag = options.act ?? DEFAULT_ACT[options.dominator.kind];
    const tags: readonly DominationTag[] = [tag, ...EXTRA_BY_INTENSITY[this.state.intensity]];
    const resolved = this.assetFor(tag, roll);
    return {
      sceneId: `${this.raider.id}:${options.dominator.kind}:${tag}`,
      raiderId: this.raider.id,
      dominator: options.dominator,
      tag,
      tags,
      asset: resolved.url,
      assetSource: resolved.source,
      intensity: this.state.intensity,
      beat: this.state.violate({ raider: this.raider.name, roll }),
    };
  }

  private assetFor(
    tag: DominationTag,
    roll: number,
  ): { url: string; source: 'authored' | 'convention' } {
    const authored = this.raider.assets?.[tag];
    if (authored !== undefined && authored.length > 0) {
      const index = Math.min(authored.length - 1, Math.floor(roll * authored.length));
      return { url: authored[index]!, source: 'authored' };
    }
    const index = Math.min(CONVENTION_VARIANTS - 1, Math.floor(roll * CONVENTION_VARIANTS));
    return {
      url: `/images/raiders/${this.raider.id}/${tag}/${index}.webp`,
      source: 'convention',
    };
  }
}