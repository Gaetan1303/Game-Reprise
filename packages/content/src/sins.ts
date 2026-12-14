// Catalogue des sept Péchés — Royaume Déchu.
// Source : Sin.md (V2/TUNING). Les valeurs non simulées sont TUNING.
// Les nœuds dont le handler manque sont catalogués mais verrouillés par feature flag.

export type SinId = 'lust' | 'gluttony' | 'greed' | 'pride' | 'envy' | 'wrath' | 'sloth';

export type SinTier = 1 | 2 | 3 | 4;

/** 'trunk' et 'crown' sont réservés ; les autres valeurs sont des branches déclarées. */
export type SinBranchId = string;

/** P passif, A actif, X réaction, K connaissance, R rituel — jamais U. */
export type SinTalentKind = 'passive' | 'active' | 'reaction' | 'knowledge' | 'ritual';

export type SinTalentContext = 'C' | 'P' | 'V' | 'A' | 'D' | 'S';

export interface SinEffectAxis {
  axis: string;
  /** Valeurs totales N1 / N2 / N3, non cumulatives. */
  values: readonly [number, number, number];
}

export interface SinTalentDef {
  /** Trois segments `péché.branche.nœud` — ne jamais déduire d'un libellé. */
  id: string;
  title: string;
  description: string;
  sinId: SinId;
  branchId: SinBranchId;
  sinTier: SinTier;
  kind: SinTalentKind;
  contexts: readonly SinTalentContext[];
  maxRank: 1 | 2 | 3;
  effects: readonly SinEffectAxis[];
  taintRequired: number;
  /** Système de jeu non câblé : talent catalogué, refusé à l'achat tant que le flag est posé. */
  featureFlag?: string;
}

export interface SinCrossoverDef {
  id: string;
  title: string;
  effect: string;
  sinIds: readonly [SinId, SinId];
  featureFlag: string;
}

export interface FleshMold {
  id: string;
  sourceRaiderId: string;
  archetypeId: string;
  quality: number;
}

export interface OnaholeItem {
  id: string;
  moldId: string;
  uses: number;
}

export interface LeaseContract {
  id: string;
  raiderId: string;
  endsAtDay: number;
  dailyGold: number;
}

/** État persistant du registre des Péchés, porté par le joueur. */
export interface SinState {
  taint: Record<SinId, number>;
  /** Plus haut palier de Souillure jamais franchi — mémorisé même après Pardon. */
  palierReached: Record<SinId, 0 | 1 | 2 | 3 | 4>;
  /** Source de vérité unique des talents appris, indexée par ID `péché.branche.nœud`. */
  learned: Record<string, number>;
  crossovers: string[];
  molds: FleshMold[];
  onaholes: OnaholeItem[];
  leases: LeaseContract[];
  /** Journal interne : jour courant, Souillure gagnée aujourd'hui, actes déjà récompensés. */
  day: number;
  taintToday: number;
  grantedActs: string[];
  lastManualDay: number;
}

/** État initial du registre des Péchés. */
export function defaultSinState(day = 1): SinState {
  const taint = {} as Record<SinId, number>;
  const palierReached = {} as Record<SinId, 0 | 1 | 2 | 3 | 4>;
  for (const id of SIN_IDS) {
    taint[id] = 0;
    palierReached[id] = 0;
  }
  return {
    taint,
    palierReached,
    learned: {},
    crossovers: [],
    molds: [],
    onaholes: [],
    leases: [],
    day,
    taintToday: 0,
    grantedActs: [],
    lastManualDay: day,
  };
}

export const SIN_IDS: readonly SinId[] = [
  'lust',
  'gluttony',
  'greed',
  'pride',
  'envy',
  'wrath',
  'sloth',
];

export const SIN_LABELS: Record<SinId, string> = {
  lust: 'Luxure',
  gluttony: 'Gourmandise',
  greed: 'Avarice',
  pride: 'Orgueil',
  envy: 'Envie',
  wrath: 'Colère',
  sloth: 'Paresse',
};

/** Souillure requise par palier. */
export const SIN_TIER_TAINT: Record<SinTier, number> = { 1: 10, 2: 25, 3: 45, 4: 70 };

/** Niveau You minimal par palier. */
export const SIN_TIER_LEVEL: Record<SinTier, number> = { 1: 2, 2: 6, 3: 10, 4: 16 };

/** Plafond quotidien de Souillure, toutes sources confondues. */
export const SIN_DAILY_TAINT_CAP = 12;

/** Gains de Souillure par acte (attribution unique, pas de farm). */
export const SIN_TAINT_GAINS = {
  scene: 2,
  captureService: 3,
  trap: 1,
  onaholeCraft: 5,
  hypnosis: 4,
  correction: 2,
  traite: 2,
  leaseOrAuction: 3,
  copiedTrait: 2,
  idleDay: 1,
} as const;

/** Coûts d'achat en PG — N2 est gratuit, N3 coûte 1 PG supplémentaire. */
export const SIN_RANK_PG_COST = { first: 1, second: 0, third: 1, crown: 2, crossover: 2 } as const;

/** Récompenses PG de franchissement, une seule fois par identifiant. */
export const SIN_TIER_PG_REWARDS: Record<1 | 2 | 3, number> = { 1: 2, 2: 2, 3: 2 };
export const SIN_QUEST_IV_PG_REWARD = 4;
export const SIN_CROWN_PG_REWARD = 3;
export const SIN_CROSSOVER_PG_REWARD = 1;

/** Les quêtes de Péché de palier IV ne sont pas écrites : les couronnements restent verrouillés. */
export const SIN_QUEST_IV_FLAG = 'sin-quest-iv';

export const SIN_FEATURE_LABELS: Record<string, string> = {
  [SIN_QUEST_IV_FLAG]: 'quête de Péché de palier IV',
  'sin-combat': 'effets de combat des Péchés',
  'sin-production': 'services et production des Péchés',
  'sin-market': 'baux et marchés de captives',
  'sin-social': 'scènes publiques et hypnose',
  'sin-hypnosis': 'hypnose',
  'sin-mimicry': 'copie de traits',
  'sin-punishment': 'correction et bris',
  'sin-flesh': 'dévorations et plafonds de lust',
  'sin-crossover': 'croisements de Péchés',
};

/** Tags de scène → Péché (scène consentie résolue : +2). */
export const SIN_SCENE_TAGS: Readonly<Record<string, SinId>> = {
  teasing: 'lust',
  playful: 'lust',
  praise: 'lust',
  discipline: 'wrath',
  control: 'wrath',
  performance: 'pride',
  stage: 'pride',
};

/** Péché d'un piège : les pièges à effet lust nourrissent la Luxure (+1). */
export function sinOfTrapEffect(effect: string): SinId | null {
  return effect === 'lust' ? 'lust' : null;
}

/** Péché d'une scène consentie résolue : premier tag reconnu, Luxure prioritaire. */
export function sinOfSceneTags(tags: readonly string[]): SinId | null {
  for (const tag of tags) {
    const sinId = SIN_SCENE_TAGS[tag];
    if (sinId !== undefined) return sinId;
  }
  return null;
}

export const sinTalents: readonly SinTalentDef[] = [
  // --- Luxure (lust) — racine du registre, entièrement câblée ---
  {
    id: 'lust.trunk.appetite',
    title: 'Appétit sans fond',
    description: 'Lust générée par You augmentée de 10/15/20 %.',
    sinId: 'lust',
    branchId: 'trunk',
    sinTier: 1,
    kind: 'passive',
    contexts: ['C', 'S'],
    maxRank: 3,
    effects: [{ axis: 'lustMagnitudePercent', values: [10, 15, 20] }],
    taintRequired: SIN_TIER_TAINT[1],
  },
  {
    id: 'lust.hands.fingers',
    title: 'Doigts experts',
    description: 'Action de You : +12/16/20 lust sur la cible. Coûte 2 de cohérence.',
    sinId: 'lust',
    branchId: 'hands',
    sinTier: 2,
    kind: 'active',
    contexts: ['C', 'P'],
    maxRank: 3,
    effects: [{ axis: 'lustDamage', values: [12, 16, 20] }],
    taintRequired: SIN_TIER_TAINT[2],
  },
  {
    id: 'lust.hands.edge',
    title: 'Bord',
    description: "Bloque l'orgasme : reporte 8/12/16 lust de la cible au tour suivant. Coûte 2 de cohérence.",
    sinId: 'lust',
    branchId: 'hands',
    sinTier: 3,
    kind: 'active',
    contexts: ['C'],
    maxRank: 3,
    effects: [{ axis: 'lustDefer', values: [8, 12, 16] }],
    taintRequired: SIN_TIER_TAINT[3],
  },
  {
    id: 'lust.mold.flesh-mold',
    title: 'Moule charnel',
    description: 'Débloque le moulage d’une raider captive ; qualité du moule +5/+10/15 pp.',
    sinId: 'lust',
    branchId: 'mold',
    sinTier: 2,
    kind: 'knowledge',
    contexts: ['S'],
    maxRank: 3,
    effects: [{ axis: 'moldQualityBonus', values: [5, 10, 15] }],
    taintRequired: SIN_TIER_TAINT[2],
  },
  {
    id: 'lust.mold.living-onahole',
    title: 'Onahole vivante',
    description: 'Fabrique l’objet depuis un moule ; durée 3/6/9 utilisations.',
    sinId: 'lust',
    branchId: 'mold',
    sinTier: 3,
    kind: 'ritual',
    contexts: ['S'],
    maxRank: 3,
    effects: [{ axis: 'onaholeUses', values: [3, 6, 9] }],
    taintRequired: SIN_TIER_TAINT[3],
  },
  {
    id: 'lust.crown.flesh-crown',
    title: 'Époux de la Chair',
    description: 'Onahole utilisable en domaine : génère lust et or passif, 2 emplacements.',
    sinId: 'lust',
    branchId: 'crown',
    sinTier: 4,
    kind: 'passive',
    contexts: ['D', 'S'],
    maxRank: 1,
    effects: [{ axis: 'onaholeSlots', values: [2, 2, 2] }],
    taintRequired: SIN_TIER_TAINT[4],
    featureFlag: SIN_QUEST_IV_FLAG,
  },

  // --- Gourmandise (gluttony) ---
  {
    id: 'gluttony.trunk.throat',
    title: 'Gorge profonde',
    description: 'Dégâts de gorge +10/15/20 %, gorge profonde tenue un tour de plus.',
    sinId: 'gluttony',
    branchId: 'trunk',
    sinTier: 1,
    kind: 'passive',
    contexts: ['C'],
    maxRank: 3,
    effects: [{ axis: 'throatDamagePercent', values: [10, 15, 20] }],
    taintRequired: SIN_TIER_TAINT[1],
    featureFlag: 'sin-combat',
  },
  {
    id: 'gluttony.milk.lactation',
    title: 'Lactation',
    description: 'Débloque la traite ; rendement 2/3/4 MAT-lait par traite.',
    sinId: 'gluttony',
    branchId: 'milk',
    sinTier: 2,
    kind: 'knowledge',
    contexts: ['D', 'S'],
    maxRank: 3,
    effects: [{ axis: 'milkYield', values: [2, 3, 4] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-production',
  },
  {
    id: 'gluttony.milk.fountain',
    title: 'Fontaine',
    description: "Rendement de traite +15/25/35 %, buff d'endurance allié +1T.",
    sinId: 'gluttony',
    branchId: 'milk',
    sinTier: 3,
    kind: 'passive',
    contexts: ['S'],
    maxRank: 3,
    effects: [{ axis: 'milkYieldPercent', values: [15, 25, 35] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-production',
  },
  {
    id: 'gluttony.absorb.devour',
    title: 'Dévoration',
    description: 'Absorbe 10/14/18 lust de la cible, soigne un allié de la moitié.',
    sinId: 'gluttony',
    branchId: 'absorb',
    sinTier: 2,
    kind: 'active',
    contexts: ['C'],
    maxRank: 3,
    effects: [{ axis: 'lustDrain', values: [10, 14, 18] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-flesh',
  },
  {
    id: 'gluttony.absorb.bottomless',
    title: 'Estomac sans fond',
    description: 'Plafond de lust de la cible +10/15/20 (le seuil de capture reste 100).',
    sinId: 'gluttony',
    branchId: 'absorb',
    sinTier: 3,
    kind: 'passive',
    contexts: ['C'],
    maxRank: 3,
    effects: [{ axis: 'lustCapBonus', values: [10, 15, 20] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-flesh',
  },
  {
    id: 'gluttony.crown.mother',
    title: 'Mère nourricière',
    description: 'La traite tourne seule chaque jour, +2 MAT-lait.',
    sinId: 'gluttony',
    branchId: 'crown',
    sinTier: 4,
    kind: 'passive',
    contexts: ['D'],
    maxRank: 1,
    effects: [{ axis: 'dailyMilk', values: [2, 2, 2] }],
    taintRequired: SIN_TIER_TAINT[4],
    featureFlag: SIN_QUEST_IV_FLAG,
  },

  // --- Avarice (greed) ---
  {
    id: 'greed.trunk.price',
    title: 'Prix du corps',
    description: 'Or des scènes +10/15/20 %.',
    sinId: 'greed',
    branchId: 'trunk',
    sinTier: 1,
    kind: 'passive',
    contexts: ['V', 'D'],
    maxRank: 3,
    effects: [{ axis: 'sceneGoldPercent', values: [10, 15, 20] }],
    taintRequired: SIN_TIER_TAINT[1],
    featureFlag: 'sin-social',
  },
  {
    id: 'greed.lease.lease',
    title: 'Bail',
    description: 'Débloque la mise en bail d’une captive pour 3 jours, revenu fixe.',
    sinId: 'greed',
    branchId: 'lease',
    sinTier: 2,
    kind: 'knowledge',
    contexts: ['V'],
    maxRank: 3,
    effects: [{ axis: 'leaseDays', values: [3, 3, 3] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-market',
  },
  {
    id: 'greed.lease.usury',
    title: 'Usure',
    description: 'Les captives en bail rapportent même au repos, +5/8/10 %.',
    sinId: 'greed',
    branchId: 'lease',
    sinTier: 3,
    kind: 'passive',
    contexts: ['D'],
    maxRank: 3,
    effects: [{ axis: 'leaseBonusPercent', values: [5, 8, 10] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-market',
  },
  {
    id: 'greed.market.trophy',
    title: 'Trophée',
    description: 'Collection : chaque pièce donne +1 à une stat de domaine, plafond 5.',
    sinId: 'greed',
    branchId: 'market',
    sinTier: 2,
    kind: 'knowledge',
    contexts: ['D'],
    maxRank: 3,
    effects: [{ axis: 'trophySlots', values: [5, 5, 5] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-market',
  },
  {
    id: 'greed.market.auction',
    title: 'Enchère',
    description: 'Vend une captive ; prix +10/20/30 % au-delà du barème.',
    sinId: 'greed',
    branchId: 'market',
    sinTier: 3,
    kind: 'active',
    contexts: ['V'],
    maxRank: 3,
    effects: [{ axis: 'auctionPremiumPercent', values: [10, 20, 30] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-market',
  },
  {
    id: 'greed.crown.banker',
    title: 'Banquier de chair',
    description: 'Un bail et une enchère peuvent tourner simultanément, sans action de You.',
    sinId: 'greed',
    branchId: 'crown',
    sinTier: 4,
    kind: 'passive',
    contexts: ['V', 'D'],
    maxRank: 1,
    effects: [{ axis: 'concurrentContracts', values: [1, 1, 1] }],
    taintRequired: SIN_TIER_TAINT[4],
    featureFlag: SIN_QUEST_IV_FLAG,
  },

  // --- Orgueil (pride) ---
  {
    id: 'pride.trunk.carriage',
    title: 'Port de reine',
    description: 'Présence et réputation +5/8/12 points.',
    sinId: 'pride',
    branchId: 'trunk',
    sinTier: 1,
    kind: 'passive',
    contexts: ['V', 'A'],
    maxRank: 3,
    effects: [{ axis: 'presenceReputationPoints', values: [5, 8, 12] }],
    taintRequired: SIN_TIER_TAINT[1],
    featureFlag: 'sin-social',
  },
  {
    id: 'pride.stage.stage',
    title: 'Scène',
    description: 'Exhibition publique : réputation +4/6/8 points, lust +10 sur les témoins.',
    sinId: 'pride',
    branchId: 'stage',
    sinTier: 2,
    kind: 'active',
    contexts: ['V'],
    maxRank: 3,
    effects: [{ axis: 'reputationGain', values: [4, 6, 8] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-social',
  },
  {
    id: 'pride.stage.audience',
    title: 'Public',
    description: 'Bonus de scène +10/15/20 % par témoin, plafond 3 témoins (plafond +60 %).',
    sinId: 'pride',
    branchId: 'stage',
    sinTier: 3,
    kind: 'passive',
    contexts: ['V'],
    maxRank: 3,
    effects: [{ axis: 'witnessBonusPercent', values: [10, 15, 20] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-social',
  },
  {
    id: 'pride.voice.voice',
    title: 'Voix',
    description: 'Hypnose simple, 1 cible, chance 55/65/75 % avant MENT.',
    sinId: 'pride',
    branchId: 'voice',
    sinTier: 2,
    kind: 'active',
    contexts: ['V', 'A'],
    maxRank: 3,
    effects: [{ axis: 'hypnosisChance', values: [55, 65, 75] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-hypnosis',
  },
  {
    id: 'pride.voice.choir',
    title: 'Chœur',
    description: 'Hypnose de groupe, 2/2/3 cibles, chance −10 pp par cible au-delà de la première.',
    sinId: 'pride',
    branchId: 'voice',
    sinTier: 3,
    kind: 'active',
    contexts: ['V', 'A'],
    maxRank: 3,
    effects: [{ axis: 'hypnosisTargets', values: [2, 2, 3] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-hypnosis',
  },
  {
    id: 'pride.crown.idol',
    title: 'Idole du Trône',
    description: 'Chœur utilisable en combat, 3 cibles, une seule action.',
    sinId: 'pride',
    branchId: 'crown',
    sinTier: 4,
    kind: 'passive',
    contexts: ['V', 'C'],
    maxRank: 1,
    effects: [{ axis: 'choirTargets', values: [3, 3, 3] }],
    taintRequired: SIN_TIER_TAINT[4],
    featureFlag: SIN_QUEST_IV_FLAG,
  },

  // --- Envie (envy) ---
  {
    id: 'envy.trunk.gaze',
    title: 'Regard jaloux',
    description: 'Révèle 1/2/3 traits de la cible, dont un exploitable.',
    sinId: 'envy',
    branchId: 'trunk',
    sinTier: 1,
    kind: 'knowledge',
    contexts: ['V', 'A'],
    maxRank: 3,
    effects: [{ axis: 'revealedTraits', values: [1, 2, 3] }],
    taintRequired: SIN_TIER_TAINT[1],
    featureFlag: 'sin-mimicry',
  },
  {
    id: 'envy.copy.copy',
    title: 'Copie',
    description: 'Copie un passif de la cible pour 2T, palier 1/2/3.',
    sinId: 'envy',
    branchId: 'copy',
    sinTier: 2,
    kind: 'active',
    contexts: ['C'],
    maxRank: 3,
    effects: [{ axis: 'copyTier', values: [1, 2, 3] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-mimicry',
  },
  {
    id: 'envy.copy.voracious',
    title: 'Vorace',
    description: 'Deux copies simultanées de sources distinctes, une seule action.',
    sinId: 'envy',
    branchId: 'copy',
    sinTier: 3,
    kind: 'passive',
    contexts: ['C'],
    maxRank: 3,
    effects: [{ axis: 'concurrentCopies', values: [2, 2, 2] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-mimicry',
  },
  {
    id: 'envy.mirror.borrow',
    title: 'Emprunt',
    description: 'Fixe une copie pour 1 jour, hors combat.',
    sinId: 'envy',
    branchId: 'mirror',
    sinTier: 2,
    kind: 'ritual',
    contexts: ['S'],
    maxRank: 3,
    effects: [{ axis: 'fixedCopyDays', values: [1, 1, 1] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-mimicry',
  },
  {
    id: 'envy.mirror.infiltration',
    title: 'Infiltration',
    description: 'Retourne un PNJ séduit contre sa ville : discrétion des actions d’infiltration +10/+15/+20 % (bonus, jamais un déblocage).',
    sinId: 'envy',
    branchId: 'mirror',
    sinTier: 3,
    kind: 'ritual',
    contexts: ['S'],
    maxRank: 3,
    effects: [{ axis: 'infiltrationDiscount', values: [10, 15, 20] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-mimicry',
  },
  {
    id: 'envy.crown.usurper',
    title: 'Usurpateur',
    description: 'Le Geass : vol définitif d’un PNJ (allegiance « geass », réversible sous 3 jours par purification de l’Église) ; une copie peut atteindre le palier 3 et survivre à la rencontre.',
    sinId: 'envy',
    branchId: 'crown',
    sinTier: 4,
    kind: 'passive',
    contexts: ['C', 'S'],
    maxRank: 1,
    effects: [{ axis: 'npcGeass', values: [1, 1, 1] }],
    taintRequired: SIN_TIER_TAINT[4],
    featureFlag: SIN_QUEST_IV_FLAG,
  },

  // --- Colère (wrath) ---
  {
    id: 'wrath.trunk.heavy-hand',
    title: 'Main lourde',
    description: 'Dégâts sur cible entravée ou charmée +8/12/16 %.',
    sinId: 'wrath',
    branchId: 'trunk',
    sinTier: 1,
    kind: 'passive',
    contexts: ['C'],
    maxRank: 3,
    effects: [{ axis: 'restrainedDamagePercent', values: [8, 12, 16] }],
    taintRequired: SIN_TIER_TAINT[1],
    featureFlag: 'sin-punishment',
  },
  {
    id: 'wrath.correct.correction',
    title: 'Correction',
    description: '10/14/18 dégâts, −8 pp de résistance CTRL pendant 2T.',
    sinId: 'wrath',
    branchId: 'correct',
    sinTier: 2,
    kind: 'active',
    contexts: ['C', 'P'],
    maxRank: 3,
    effects: [{ axis: 'correctionDamage', values: [10, 14, 18] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-punishment',
  },
  {
    id: 'wrath.correct.mark',
    title: 'Marque',
    description: 'Statut marquée 2T : −5 pp de résistance, +5 % de dégâts subis.',
    sinId: 'wrath',
    branchId: 'correct',
    sinTier: 3,
    kind: 'passive',
    contexts: ['C'],
    maxRank: 3,
    effects: [{ axis: 'markPenalty', values: [5, 5, 5] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-punishment',
  },
  {
    id: 'wrath.break.break',
    title: 'Bris',
    description: 'Réduit une barrière ou une résistance de 10/15/20 pp pendant 2T.',
    sinId: 'wrath',
    branchId: 'break',
    sinTier: 2,
    kind: 'active',
    contexts: ['C'],
    maxRank: 3,
    effects: [{ axis: 'resistanceBreak', values: [10, 15, 20] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-punishment',
  },
  {
    id: 'wrath.break.carnal-rage',
    title: 'Rage charnelle',
    description: 'Dégâts +5 % par 25 lust de la cible, plafond +20 %.',
    sinId: 'wrath',
    branchId: 'break',
    sinTier: 3,
    kind: 'passive',
    contexts: ['C'],
    maxRank: 3,
    effects: [{ axis: 'lustRagePercent', values: [5, 5, 5] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-punishment',
  },
  {
    id: 'wrath.crown.executioner',
    title: 'Bourreau',
    description: 'Correction frappe 2 cibles et applique la marque sans surcoût.',
    sinId: 'wrath',
    branchId: 'crown',
    sinTier: 4,
    kind: 'passive',
    contexts: ['C'],
    maxRank: 1,
    effects: [{ axis: 'correctionTargets', values: [2, 2, 2] }],
    taintRequired: SIN_TIER_TAINT[4],
    featureFlag: SIN_QUEST_IV_FLAG,
  },

  // --- Paresse (sloth) ---
  {
    id: 'sloth.trunk.abandon',
    title: 'Abandon',
    description: 'Récupération de cohérence au repos +2/3/4.',
    sinId: 'sloth',
    branchId: 'trunk',
    sinTier: 1,
    kind: 'passive',
    contexts: ['S'],
    maxRank: 3,
    effects: [{ axis: 'coherenceRecovery', values: [2, 3, 4] }],
    taintRequired: SIN_TIER_TAINT[1],
  },
  {
    id: 'sloth.delegate.delegate',
    title: 'Délégation',
    description: 'Assigne une captive à un service automatique, 1 emplacement.',
    sinId: 'sloth',
    branchId: 'delegate',
    sinTier: 2,
    kind: 'knowledge',
    contexts: ['D'],
    maxRank: 3,
    effects: [{ axis: 'delegateSlots', values: [1, 1, 1] }],
    taintRequired: SIN_TIER_TAINT[2],
    featureFlag: 'sin-production',
  },
  {
    id: 'sloth.delegate.routine',
    title: 'Routine',
    description: 'Les services délégués tournent sans supervision, +1/2/3 rendement.',
    sinId: 'sloth',
    branchId: 'delegate',
    sinTier: 3,
    kind: 'passive',
    contexts: ['D'],
    maxRank: 3,
    effects: [{ axis: 'delegateYield', values: [1, 2, 3] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-production',
  },
  {
    id: 'sloth.rest.nap',
    title: 'Sieste',
    description: 'Rend 8/12/16 cohérence, coûte 60 min du monde. Utilisable à 0 de cohérence.',
    sinId: 'sloth',
    branchId: 'rest',
    sinTier: 2,
    kind: 'active',
    contexts: ['S'],
    maxRank: 3,
    effects: [{ axis: 'coherenceRestored', values: [8, 12, 16] }],
    taintRequired: SIN_TIER_TAINT[2],
  },
  {
    id: 'sloth.rest.automatism',
    title: 'Automatisme',
    description: 'Coût des actions de service −10/15/20 % (plancher 1 par unité).',
    sinId: 'sloth',
    branchId: 'rest',
    sinTier: 3,
    kind: 'passive',
    contexts: ['D'],
    maxRank: 3,
    effects: [{ axis: 'serviceCostReduction', values: [10, 15, 20] }],
    taintRequired: SIN_TIER_TAINT[3],
    featureFlag: 'sin-production',
  },
  {
    id: 'sloth.crown.silk',
    title: 'Couche de soie',
    description: 'Le domaine tourne seul un jour entier, sans action de You.',
    sinId: 'sloth',
    branchId: 'crown',
    sinTier: 4,
    kind: 'passive',
    contexts: ['D'],
    maxRank: 1,
    effects: [{ axis: 'autonomousDays', values: [1, 1, 1] }],
    taintRequired: SIN_TIER_TAINT[4],
    featureFlag: SIN_QUEST_IV_FLAG,
  },
];

export const sinCrossovers: readonly SinCrossoverDef[] = [
  {
    id: 'cross.flesh-and-voice',
    title: 'Chair et Voix',
    effect: 'Une cible charmée compte comme moule valide pour un onahole.',
    sinIds: ['lust', 'pride'],
    featureFlag: 'sin-crossover',
  },
  {
    id: 'cross.milk-and-price',
    title: 'Traite et Prix',
    effect: 'Le lait d’une captive en bail se vend au prix d’une scène.',
    sinIds: ['gluttony', 'greed'],
    featureFlag: 'sin-crossover',
  },
  {
    id: 'cross.copy-and-whip',
    title: 'Copie et Fouet',
    effect: 'Une copie de trait survit à la fin de rencontre si la cible est marquée.',
    sinIds: ['envy', 'wrath'],
    featureFlag: 'sin-crossover',
  },
  {
    id: 'cross.rest-and-crown',
    title: 'Repos et Couronne',
    effect: 'Sieste peut être déléguée à une captive charmée.',
    sinIds: ['sloth', 'pride'],
    featureFlag: 'sin-crossover',
  },
];

const talentsById = new Map(sinTalents.map((talent) => [talent.id, talent]));

export function sinTalentById(id: string): SinTalentDef | undefined {
  return talentsById.get(id);
}

const crossoversById = new Map(sinCrossovers.map((crossover) => [crossover.id, crossover]));

export function sinCrossoverById(id: string): SinCrossoverDef | undefined {
  return crossoversById.get(id);
}

export function sinTalentsOfSin(sinId: SinId): readonly SinTalentDef[] {
  return sinTalents.filter((talent) => talent.sinId === sinId);
}

export function sinTrunkOf(sinId: SinId): SinTalentDef {
  const trunk = sinTalents.find((talent) => talent.sinId === sinId && talent.branchId === 'trunk');
  if (trunk === undefined) {
    throw new Error(`Sin "${sinId}" has no trunk node.`);
  }
  return trunk;
}

export function sinBranchNodesOf(sinId: SinId, branchId: string): readonly SinTalentDef[] {
  return sinTalents
    .filter((talent) => talent.sinId === sinId && talent.branchId === branchId)
    .sort((a, b) => a.sinTier - b.sinTier);
}

export function sinBranchIdsOf(sinId: SinId): readonly string[] {
  return [...new Set(
    sinTalents
      .filter((talent) => talent.sinId === sinId && talent.branchId !== 'trunk' && talent.branchId !== 'crown')
      .map((talent) => talent.branchId),
  )];
}

/** Coût PG d'un rang : N1 = 1 (2 pour couronnement et croisement), N2 = 0, N3 = 1. */
export function sinTalentPgCost(talent: SinTalentDef, rank: number): number {
  if (rank === 1) return talent.branchId === 'crown' ? SIN_RANK_PG_COST.crown : SIN_RANK_PG_COST.first;
  if (rank === 2) return SIN_RANK_PG_COST.second;
  if (rank === 3) return SIN_RANK_PG_COST.third;
  throw new Error(`Talent "${talent.id}" has no rank ${rank}.`);
}

export function sinEffectValueAt(talent: SinTalentDef, axis: string, rank: number): number {
  const effect = talent.effects.find((entry) => entry.axis === axis);
  if (effect === undefined) {
    throw new Error(`Talent "${talent.id}" has no effect axis "${axis}".`);
  }
  return effect.values[Math.min(3, Math.max(1, rank)) - 1];
}

/** Palier de Souillure atteint par la jauge et le niveau courants (hors quête IV). */
export function sinTierOf(taint: number, playerLevel: number): 0 | 1 | 2 | 3 {
  let tier: 0 | 1 | 2 | 3 = 0;
  for (const candidate of [1, 2, 3] as const) {
    if (taint >= SIN_TIER_TAINT[candidate] && playerLevel >= SIN_TIER_LEVEL[candidate]) {
      tier = candidate;
    }
  }
  return tier;
}
