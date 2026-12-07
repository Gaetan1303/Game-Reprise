import { ZONE_LABELS, type Wound, type WoundSeverity } from './wounds.js';

export type LustStage = 'calm' | 'horny' | 'edging' | 'broken';

export const MAX_LUST = 100;
export const HORNY_AT = 50;
export const EDGING_AT = 75;

export interface ViolationContext {
  readonly raider: string;
  readonly roll: number;
}

export interface ViolationBeat {
  readonly stage: LustStage;
  readonly intensity: 0 | 1 | 2 | 3;
  readonly text: string;
}

/**
 * Classe mère. Un état de lust est une stratégie : il porte ses propres
 * chiffres et son propre texte, et la machine ne fait que déléguer.
 */
export abstract class Lust {
  abstract readonly stage: LustStage;
  abstract readonly multiplier: number;
  abstract readonly intensity: 0 | 1 | 2 | 3;
  abstract readonly captured: boolean;

  protected abstract readonly violations: readonly string[];
  protected abstract readonly gore: Readonly<Record<WoundSeverity, readonly string[]>>;

  static of(value: number, max: number = MAX_LUST): Lust {
    const ratio = max > 0 ? value / max : 0;
    if (ratio >= 1) return BROKEN;
    if (ratio >= EDGING_AT / 100) return EDGING;
    if (ratio >= HORNY_AT / 100) return HORNY;
    return CALM;
  }

  adjust(magnitude: number, resistancePercent: number): number {
    const resistance = Math.min(100, Math.max(0, resistancePercent));
    return Math.floor(((magnitude * (100 - resistance)) / 100) * this.multiplier);
  }

  violate(context: ViolationContext): ViolationBeat | null {
    if (this.violations.length === 0) return null;
    const index = Math.min(
      this.violations.length - 1,
      Math.floor(clamp(context.roll) * this.violations.length),
    );
    return {
      stage: this.stage,
      intensity: this.intensity,
      text: this.violations[index]!.replaceAll('{raider}', context.raider),
    };
  }

  describeGore(wound: Wound, roll: number): string {
    const pool = this.gore[wound.severity];
    if (pool.length === 0) return `${wound.zone} · ${wound.severity}`;
    const index = Math.min(pool.length - 1, Math.floor(clamp(roll) * pool.length));
    return pool[index]!.replaceAll('{zone}', ZONE_LABELS[wound.zone]);
  }
}

function clamp(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

class Calm extends Lust {
  readonly stage = 'calm' as const;
  readonly multiplier = 1;
  readonly intensity = 0 as const;
  readonly captured = false;

  protected readonly violations = [
    '{raider} encaisse en serrant les dents et repousse le contact d’un revers de main.',
    '{raider} garde la tête froide ; la caresse glisse sans la faire céder.',
    '{raider} souffle une fois, ajuste sa garde, et refuse de regarder.',
  ];

  protected readonly gore = {
    graze: [
      'La lame ouvre une ligne rouge {zone} ; {raider} siffle et tient bon.',
      'Une entaille nette {zone}, presque propre. {raider} la sent à peine.',
    ],
    deep: [
      'Le tranchant mord {zone} et ressort rouge ; {raider} chancelle.',
      'Une plaie profonde {zone}. Le sang perle, tiède, et coule jusqu’au sol.',
    ],
    gore: [
      'L’impact ouvre {zone} comme du tissu ; {raider} hurle avant de se taire.',
      'Le coup passe {zone} et arrache plus que de la peau. {raider} tombe à genoux.',
    ],
  } as const;
}

class Horny extends Lust {
  readonly stage = 'horny' as const;
  readonly multiplier = 1.35;
  readonly intensity = 1 as const;
  readonly captured = false;

  protected readonly violations = [
    '{raider} laisse échapper un soupir mal étouffé ; ses cuisses se serrent toutes seules.',
    'La main remonte et {raider} ne repousse plus ; elle s’arc-boute, les lèvres entrouvertes.',
    '{raider} s’accroche au bras qui la tient, la respiration courte et chaude.',
    'Un frisson la traverse ; elle lâche un juron et rougit jusqu’aux oreilles.',
  ];

  protected readonly gore = {
    graze: [
      'Une estafilade {zone}. {raider} la remarque à peine, ailleurs déjà.',
      'Le sang perle {zone}, mais {raider} a l’esprit pris autre part.',
    ],
    deep: [
      'La plaie s’ouvre {zone}. {raider} gémit — et le gémissement n’est pas tout à fait de douleur.',
      'Le sang coule {zone}, glissant contre sa peau ; elle halète au lieu de crier.',
    ],
    gore: [
      'Le coup laboure {zone} ; {raider} se cambre et le cri se perd dans un râle.',
      '{zone} est ouvert. {raider} titube, la joue brûlante, le reste du corps en feu.',
    ],
  } as const;
}

class Edging extends Lust {
  readonly stage = 'edging' as const;
  readonly multiplier = 1.6;
  readonly intensity = 2 as const;
  readonly captured = false;

  protected readonly violations = [
    '{raider} ne résiste plus ; elle se laisse faire en gémissant, la bouche grande ouverte.',
    'Elle est au bord. Chaque passage la fait tressaillir et retomber, tremblante.',
    '{raider} s’agrippe, les ongles dans la pierre ; elle supplie entre deux respirations.',
    'Son corps entier répond avant elle ; {raider} hoquette et perd le fil.',
  ];

  protected readonly gore = {
    graze: [
      'Une coupure {zone} — {raider} n’a même pas un regard pour elle.',
      'Le sang perle {zone} et se mêle à la sueur sans qu’elle s’en aperçoive.',
    ],
    deep: [
      'La plaie bâille {zone}. {raider} se tord, et le gémissement tient autant du plaisir que du choc.',
      'Le tranchant entre profond {zone} ; elle encaisse en se mordant le poing.',
    ],
    gore: [
      'Le coup la déchire {zone}. {raider} hurle, longuement, et ses jambes cèdent.',
      '{zone} est ouvert jusqu’à l’os. Le sang gicle ; elle continue de gémir, plus rien à perdre.',
    ],
  } as const;
}

class Broken extends Lust {
  readonly stage = 'broken' as const;
  readonly multiplier = 1;
  readonly intensity = 3 as const;
  readonly captured = true;

  protected readonly violations = [
    '{raider} s’effondre, vidée ; elle ne résiste plus, elle tremble.',
    'Elle jouit une dernière fois et reste là, offerte, le souffle haché.',
    '{raider} lâche son arme et s’abandonne complètement, les yeux au plafond.',
  ];

  protected readonly gore = {
    graze: [
      'Une éraflure de plus {zone} ; le corps de {raider} n’est plus qu’un relevé de marques.',
      'Une coupure {zone} de plus, perdue parmi les autres.',
    ],
    deep: [
      'Une plaie profonde {zone}. {raider} saigne de partout et s’en fiche.',
      'Le sang continue de couler {zone} ; elle a cessé de le compter.',
    ],
    gore: [
      '{zone} est mutilé. La chair pend ; {raider} ne se relèvera pas seule.',
      'Le coup emporte {zone} dans un craquement. {raider} tombe, et le sol rougit sous elle.',
    ],
  } as const;
}

export const CALM: Lust = Object.freeze(new Calm()) as Lust;
export const HORNY: Lust = Object.freeze(new Horny()) as Lust;
export const EDGING: Lust = Object.freeze(new Edging()) as Lust;
export const BROKEN: Lust = Object.freeze(new Broken()) as Lust;
