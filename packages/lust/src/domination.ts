import { Lust, type LustStage } from './stages.js';

export interface Dominator {
  readonly id: string;
  readonly name: string;
  readonly tags: readonly string[];
}

export interface DominatedRaider {
  readonly id: string;
  readonly name: string;
  readonly lust: number;
  readonly maxLust: number;
  readonly tags: readonly string[];
}

export interface DominationAct {
  readonly tag: string;
  readonly text: string;
}

export interface DominationRecord {
  readonly dominatorId: string;
  readonly dominatorName: string;
  readonly raiderId: string;
  readonly raiderName: string;
  readonly stage: LustStage;
  readonly acts: readonly DominationAct[];
}

export const DOMINATION_LINES: Readonly<Record<string, readonly string[]>> = Object.freeze({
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

function lineFor(tag: string, dominatorName: string, raiderName: string, roll: number): string {
  const pool = DOMINATION_LINES[tag] ?? DEFAULT_DOMINATION_LINES;
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(roll * pool.length)));
  return pool[index]!
    .replaceAll('{monster}', dominatorName)
    .replaceAll('{raider}', raiderName);
}

/**
 * Une raider vaincue par la LUST est dominée par le monstre qui l’a brisée :
 * celui-ci réalise chacun de ses tags contre elle. Si d’autres raiders
 * combattent encore, la dominée quitte le combat.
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

  isDominated(raiderId: string): boolean {
    return this.#dominatedIds.has(raiderId);
  }

  dominate(
    dominator: Dominator,
    raider: DominatedRaider,
    roll = 0,
  ): DominationRecord | null {
    if (this.#dominatedIds.has(raider.id)) {
      return null;
    }
    if (raider.lust < raider.maxLust) {
      return null;
    }
    this.#dominatedIds.add(raider.id);
    const stage = Lust.of(raider.lust, raider.maxLust).stage;
    const acts: DominationAct[] = dominator.tags.map((tag) => ({
      tag,
      text: lineFor(tag, dominator.name, raider.name, roll),
    }));
    const record: DominationRecord = {
      dominatorId: dominator.id,
      dominatorName: dominator.name,
      raiderId: raider.id,
      raiderName: raider.name,
      stage,
      acts,
    };
    this.#records = [...this.#records, record];
    return record;
  }
}
