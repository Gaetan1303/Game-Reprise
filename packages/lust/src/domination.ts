import { Lust, type LustStage } from './stages.js';

/** Issues de combat qui autorisent une scène de domination. */
export type DominanceOutcome = 'raider-down' | 'raider-captured';

export function isVictory(outcome: string): outcome is DominanceOutcome {
  return outcome === 'raider-down' || outcome === 'raider-captured';
}

/**
 * Un tag identifie à la fois une ligne (pool de la créature) et un asset.
 * Deux familles disjointes : les actes du maître (ActTag) et les créatures
 * (CreatureTag). Un monstre utilise les siens, le maître utilise les actes.
 */
export type ActTag = 'anal' | 'vaginal' | 'oral' | 'breast' | 'bondage' | 'cum'
  | 'tease' | 'kiss' | 'spank' | 'undress' | 'armor-break' | 'magic-touch' | 'toy';

export type CreatureTag =
  | 'tentacle'
  | 'slime'
  | 'goblin'
  | 'construct'
  | 'arcane'
  | 'spider'
  | 'demon'
  | 'guard'
  | 'lust'
  | 'control';

export type DominationTag = ActTag | CreatureTag;

export const ACT_LABELS: Readonly<Partial<Record<DominationTag, string>>> = {
  tease: 'Aguicher',
  kiss: 'Embrasser',
  spank: 'Fesser',
  undress: 'Déshabiller',
  'armor-break': "Briser l'armure",
  'magic-touch': 'Toucher magique',
  toy: 'Jouet',
  anal: 'Anal',
  vaginal: 'Vaginal',
  oral: 'Oral',
  breast: 'Seins',
  tentacle: 'Tentacules',
  bondage: 'Ligotage',
  cum: 'Éjaculation',
};

export interface Dominator {
  readonly id: string;
  readonly name: string;
  readonly kind: 'master' | 'monster';
  /** Tags réalisés sur la raider. Vide → l'acte par défaut du type s'applique. */
  readonly tags?: readonly DominationTag[];
}

export interface Raider {
  readonly id: string;
  readonly name: string;
  readonly classId?: string;
  /** Variante de portrait dans l'arborescence classes (dossier `0`, `1`, `2`…). */
  readonly variantId?: string;
  readonly lust: number;
  readonly maxLust: number;
  readonly tags?: readonly string[];
  readonly assets?: Partial<Record<DominationTag, readonly string[]>>;
  readonly stageAssets?: Partial<Record<LustStage, readonly string[]>>;
}

export interface DominationAct {
  /**
   * Tag de l'acte joué : ActTag pour le maître, CreatureTag pour un monstre —
   * un record de créature porte ses propres tags, d'où l'union.
   */
  readonly tag: DominationTag;
  readonly text: string;
  readonly asset: string;
  readonly assetSource: 'authored' | 'convention';
}

export interface DominationRecord {
  readonly sceneId: string;
  readonly dominatorId: string;
  readonly dominatorName: string;
  readonly dominatorKind: Dominator['kind'];
  readonly raiderId: string;
  readonly raiderName: string;
  readonly stage: LustStage;
  readonly outcome: DominanceOutcome;
  readonly acts: readonly DominationAct[];
}

export const DOMINATION_LINES: Readonly<Partial<Record<DominationTag, readonly string[]>>> = Object.freeze({
  tease: Object.freeze(['{raider} suit le jeu de regards.', 'Une provocation retient {raider} un moment.']),
  kiss: Object.freeze(['{raider} se laisse embrasser.', '{raider} prolonge le baiser.']),
  spank: Object.freeze(['{raider} sursaute au contact.', '{raider} reprend son souffle apres le geste.']),
  undress: Object.freeze(['{raider} laisse tomber une couche de sa tenue.', '{raider} retire un vetement.']),
  'armor-break': Object.freeze(['Une piece de l\'armure de {raider} cede.', '{raider} regarde son armure brisee.']),
  'magic-touch': Object.freeze(['Une lueur magique parcourt {raider}.', '{raider} fremit sous le sort.']),
  toy: Object.freeze(['{raider} prend le jouet entre ses mains.', '{raider} decouvre le jouet.']),
  slime: Object.freeze([
    'Le slime étale sa masse sur {raider} et l’enrobe jusqu’aux épaules, gelée tiède qui pulse doucement autour d’elle.',
    '{raider} disparaît sous la gelée ; chaque ondulation la malaxe, patiente, jusqu’à l’abandon complet.',
  ]),
  goblin: Object.freeze([
    'Les goblins se relaient sur {raider}, mains cupides et rires aigus, sans lui laisser une seconde de répit.',
    '{raider} est plaquée au sol par le groupe ; elle gémit sous leurs assauts coordonnés et ne se débat plus.',
  ]),
  construct: Object.freeze([
    'Le construct soulève {raider} d’une main mécanique et la maintient en l’air, offerte, incapable de refermer les jambes.',
    'Les membres d’acier de la machine écartent {raider} avec une précision implacable ; elle ne peut que subir.',
  ]),
  arcane: Object.freeze([
    'Les sigilles lient {raider} en l’air ; chaque rune qui s’allume lui arrache un frisson de plus.',
    'Une aura arcanique enveloppe {raider} et commande son corps à sa place ; elle obéit, tremblante.',
  ]),
  spider: Object.freeze([
    'La soie enveloppe {raider} membre par membre ; suspendue, elle ne peut que trembler sous les soins de l’araignée.',
    'Les pattes épinglent {raider} avec patience ; le cocon se resserre à chaque sursaut qu’elle tente.',
  ]),
  tentacle: Object.freeze([
    'Les tentacules trouvent chaque prise sur {raider} et la remplissent lentement, sans lui laisser d’échappatoire.',
    '{raider} se cambre sous l’enchevêtrement ; les tentacules apprennent son corps mieux qu’elle.',
  ]),
  demon: Object.freeze([
    'Le démon étale {raider} et la marque à sa manière ; chaque poussée lui arrache un cri de plaisir brisé.',
    '{raider} s’aggrippe au démon qui la possède, ruinée, suppliante, entièrement à sa disposition.',
  ]),
  guard: Object.freeze([
    'Le gardien verrouille {raider} contre lui d’un bras inflexible ; elle n’est plus qu’un jouet entre ses mains.',
    '{raider} se débat une dernière fois contre l’étreinte du gardien, puis cède, offerte.',
  ]),
  lust: Object.freeze([
    'Chaque caresse apprend à {raider} son nouveau rôle ; son corps répond avant elle, docile, avide.',
    '{raider} supplie déjà pour plus, ruine faite, à la merci de la créature qui l’a brisée.',
  ]),
  control: Object.freeze([
    'Un dernier mot et l’esprit de {raider} s’incline ; elle obéit désormais, yeux vides et corps offert.',
    '{raider} répète les ordres de son nouveau maître d’une voix éteinte, sans plus penser à résister.',
  ]),
});

export const DEFAULT_DOMINATION_LINES: readonly string[] = Object.freeze([
  '{monster} achève sa domination : {raider} ne lui appartient plus que corps et âme.',
  '{monster} prend son temps sur {raider} brisée ; elle n’oppose plus aucune résistance.',
]);

/** Dossier d'assets par stade de lust : une raider calme affiche son profil,
 * puis ses assets du dossier correspondant à son état (horny, edging, broken).
 */
export const STAGE_FOLDERS: Readonly<Record<LustStage, string>> = Object.freeze({
  calm: 'profile',
  horny: 'horny',
  edging: 'edging',
  broken: 'broken',
});

/**
 * Asset de statut de la raider pour son état de lust courant : image épinglée
 * `raider.stageAssets[stage]` sinon convention
 * `/images/raiders/{classId|id}/profile.webm` (calm) ou
 * `/images/raiders/{classId|id}/{stage}/{n}.webp`.
 */
export function raiderStageAsset(
  raider: Raider,
  roll = 0,
): { stage: LustStage; url: string; source: 'authored' | 'convention' } {
  const stage = Lust.of(raider.lust, raider.maxLust).stage;
  const authored = raider.stageAssets?.[stage];
  if (authored !== undefined && authored.length > 0) {
    const index = Math.min(authored.length - 1, Math.max(0, Math.floor(clamp01(roll) * authored.length)));
    return { stage, url: authored[index]!, source: 'authored' };
  }
  const base = raider.classId ?? raider.id;
  const folder = STAGE_FOLDERS[stage];
  const url = stage === 'calm'
    ? `/images/raiders/${base}/profile.webm`
    : `/images/raiders/${base}/${folder}/0.webp`;
  return { stage, url, source: 'convention' };
}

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

export interface DominateOptions {
  readonly dominator: Dominator;
  readonly raider: Raider;
  readonly outcome: DominanceOutcome;
  readonly act?: ActTag;
  readonly roll?: number;
}

export interface OpenOptions {
  readonly dominator: Dominator;
  readonly outcome: DominanceOutcome;
  readonly act?: ActTag;
  readonly roll?: number;
}

export interface DominationResult {
  readonly sceneId: string;
  readonly raiderId: string;
  readonly dominator: Dominator;
  /** Tag principal : c'est lui qui pilote l'asset mis en avant. */
  readonly tag: DominationTag;
  /** Tags complets, principal en tête. */
  readonly tags: readonly DominationTag[];
  readonly asset: string;
  readonly assetSource: 'authored' | 'convention';
  readonly intensity: number;
  readonly stage: LustStage;
  readonly beat: string | null;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function lineFor(tag: DominationTag, dominatorName: string, raiderName: string, roll: number): string {
  const pool = DOMINATION_LINES[tag] ?? DEFAULT_DOMINATION_LINES;
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(roll * pool.length)));
  return pool[index]!
    .replaceAll('{monster}', dominatorName)
    .replaceAll('{raider}', raiderName);
}

/**
 * Scènes de domination d'une raider vaincue. Une instance par session de
 * combat : elle retient qui a déjà été dominée, et la liste des actes joués.
 *
 * Une raider dominée par le lust est prise par le monstre qui l'a brisée :
 * celui-ci réalise chacun de ses tags contre elle. Le maître du donjon peut
 * la dominer sur n'importe quelle victoire.
 */
export class Domination {
  #records: DominationRecord[] = [];
  #dominatedIds = new Set<string>();

  get records(): readonly DominationRecord[] {
    return this.#records;
  }

  get dominatedIds(): readonly string[] {
    return [...this.#dominatedIds];
  }

  snapshot() {
    return { raider: this.raider, records: this.#records, dominatedIds: [...this.#dominatedIds] };
  }

  static restore(snapshot: ReturnType<Domination['snapshot']>): Domination {
    const session = new Domination();
    session.raider = snapshot.raider;
    session.#records = snapshot.records;
    session.#dominatedIds = new Set(snapshot.dominatedIds);
    return session;
  }

  static forRaider(raider: Raider): Domination {
    const session = new Domination();
    session.raider = raider;
    return session;
  }

  static canOpen(outcome: string): boolean {
    return isVictory(outcome);
  }

  raider?: Raider;

  get state(): Lust | null {
    return this.raider === undefined ? null : Lust.of(this.raider.lust, this.raider.maxLust);
  }

  isDominated(raiderId: string): boolean {
    return this.#dominatedIds.has(raiderId);
  }

  dominate(options: DominateOptions): DominationRecord | null {
    const { dominator, raider, outcome } = options;
    if (!isVictory(outcome)) {
      throw new Error(
        `La scène de domination exige une victoire de combat (reçu « ${outcome} »).`,
      );
    }
    if (this.#dominatedIds.has(raider.id)) {
      return null;
    }
    // Un monstre ne prend que ce que le lust a déjà brisé.
    if (dominator.kind === 'monster' && raider.lust < raider.maxLust) {
      return null;
    }

    const state = Lust.of(raider.lust, raider.maxLust);
    const roll = clamp01(options.roll ?? 0);
    const primary = options.act ?? DEFAULT_ACT[dominator.kind];
    const declared = dominator.tags !== undefined && dominator.tags.length > 0
      ? dominator.tags
      : [primary, ...EXTRA_BY_INTENSITY[state.intensity]];

    const acts: DominationAct[] = declared.map((tag) => {
      const resolved = this.assetFor(raider, tag, roll);
      return {
        tag,
        text: lineFor(tag, dominator.name, raider.name, roll),
        asset: resolved.url,
        assetSource: resolved.source,
      };
    });

    const record: DominationRecord = {
      sceneId: `${raider.id}:${dominator.kind}:${primary}`,
      dominatorId: dominator.id,
      dominatorName: dominator.name,
      dominatorKind: dominator.kind,
      raiderId: raider.id,
      raiderName: raider.name,
      stage: state.stage,
      outcome,
      acts,
    };
    this.#dominatedIds.add(raider.id);
    this.#records = [...this.#records, record];
    return record;
  }

  /** Raccourci mono-acte : dominée par l'instance courante, un seul acte mis en avant. */
  open(options: OpenOptions): DominationResult {
    const raider = this.raider;
    if (raider === undefined) {
      throw new Error('Aucune raider associée : utilise Domination.forRaider().');
    }
    const record = this.dominate({ ...options, raider });
    if (record === null) {
      throw new Error(
        this.isDominated(raider.id)
          ? `${raider.name} est déjà dominée.`
          : `${raider.name} doit être brisée par le lust avant d’être dominée par un monstre.`,
      );
    }
    const head = record.acts[0]!;
    return {
      sceneId: record.sceneId,
      raiderId: raider.id,
      dominator: options.dominator,
      tag: head.tag,
      tags: record.acts.map((act) => act.tag),
      asset: head.asset,
      assetSource: head.assetSource,
      intensity: Lust.of(raider.lust, raider.maxLust).intensity,
      stage: record.stage,
      beat: head.text,
    };
  }

  private assetFor(
    raider: Raider,
    tag: DominationTag,
    roll: number,
  ): { url: string; source: 'authored' | 'convention' } {
    const authored = raider.assets?.[tag];
    if (authored !== undefined && authored.length > 0) {
      const index = Math.min(authored.length - 1, Math.floor(roll * authored.length));
      return { url: authored[index]!, source: 'authored' };
    }
    // Convention réelle de l'arborescence : images/classes/{classe}/{variante}/acts/{tag}/scene_00001_.webp
    const base = raider.classId ?? raider.id;
    const variant = raider.variantId ?? '0';
    return {
      url: `/images/classes/${base}/${variant}/acts/${tag}/scene_00001_.webp`,
      source: 'convention',
    };
  }
}
