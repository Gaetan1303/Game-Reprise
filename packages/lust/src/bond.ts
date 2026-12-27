/**
 * Chaîne de vol de PNJ (NTR) : cinq paliers d'attachement, de la séduction
 * au break yandere. Les stades sont gelés, comme les paliers de Lust ;
 * le seul état mutable est le `NpcBondState` porté par la machine (npc/index.ts).
 * Tous les seuils sont regroupés dans `NTR_TUNING` (tuning).
 */

import type { ActTag } from './domination.js';

export type BetrayalOutcome = 'denounce' | 'sabotage' | 'kill';
export type SatisfyRoute = 'love' | 'yandere';

export type BondStageId = 'neutral' | 'curious' | 'attracted' | 'in_love' | 'yandere';
export type Allegiance = 'holder' | 'contested' | 'hero' | 'geass';
export type InfiltrationAction = 'trap' | 'charm-guard' | 'open-gate' | 'delay-patrol';

/** Entité PNJ présentée par l'appelant (ville, marché, quête). */
export interface NpcEntity {
  readonly id: string;
  readonly name: string;
  /** Garde-fou : aucune chaîne NTR sur une entité qui n'est pas explicitement adulte. */
  readonly adult: boolean;
  readonly cha: number;
  readonly ment: number;
  readonly rank: number;
  /** Serment Église ou Couronne : pénalise fortement la séduction. */
  readonly oath: 'church' | 'crown' | null;
  readonly factionId: string | null;
  /** Détenteur du lien initial (amant, mari) et sa présence en ville. */
  readonly holderId: string | null;
  readonly holderPresent: boolean;
  /** PNJ de quête : volable seulement si une quête l'autorise explicitement. */
  readonly essential: boolean;
  readonly questActive: boolean;
  readonly outfitLayers?: number;
  readonly hasArmor?: boolean;
  readonly lustResistance?: number;
}

/** État mutable d'un lien, porté par la machine et persisté par l'appelant. */
export interface NpcBondState {
  npcId: string;
  attachment: number;
  convoitise: number;
  undressed: number;
  armorBroken: boolean;
  allegiance: Allegiance;
  holderId: string | null;
  hypnoUntilTick: number;
  hypnosisSuccesses?: number;
  infiltrated: boolean;
  discretion: number;
  suspicion: number;
  geassed: boolean;
  /** Le choc psychique du geass n'est infligé qu'au premier geass du PNJ. */
  geassEverApplied?: boolean;
  brokenAtDay: number | null;
  /** Issue historique, inconnue pour les anciennes sauvegardes. */
  betrayalOutcome?: BetrayalOutcome | null;
  holderKilledAtDay?: number | null;
  /** Dévotion gagnée par les scènes de soumission après le break (affichage seul : aucun gate ne la lit). */
  devotion?: number;
  /** Nombre de soumissions (affichage seul : aucun gate ne le lit). */
  satisfyCount?: number;
  /** Jour du geass (anciennement `stolenAtDay`) : seule la chaîne geass écrit ce champ. */
  geassAtDay: number | null;
  /** Jauge de rupture psychique [0,100] : hypnose, actes et geass l'accumulent. */
  psyche?: number;
  /** Jour où la psyché a cédé (100) : graines plus faciles, corruption cléricale ouverte. */
  psycheBrokenAtDay?: number | null;
  /** Clergé corrompu (messe noire quotidienne, propagation aux autres membres). */
  corrupted?: boolean;
  corruptedAtDay?: number | null;
}

/** Journal du domaine : chaque événement porte le quadruplet imposé. */
export type NpcEventType =
  | 'NPC_SEDUCED'
  | 'NPC_HYPNOISED'
  | 'NPC_INFILTRATED'
  | 'NPC_BLOWN'
  | 'NPC_GEASSED'
  | 'NPC_BROKEN'
  | 'NPC_PSYCHE_BROKEN'
  | 'NPC_CORRUPTED'
  | 'CLERGY_PROPAGATED'
  | 'HOLDER_BECOMES_RIVAL'
  | 'NPC_KILLED'
  | 'NPC_SATISFIED'
  | 'NPC_LUST_BROKEN';

export interface NpcDomainEvent {
  readonly type: NpcEventType;
  readonly npcId: string;
  readonly holderId: string | null;
  readonly day: number;
  readonly delta: number;
}

export interface NpcRivalry {
  readonly holderId: string;
  readonly npcId: string;
  readonly sinceDay: number;
}

/** Réglages et bonus de nœuds injectés par l'appelant (jamais devinés ici). */
export interface NtrSettings {
  /** Réglage « Vol de PNJ (NTR) » : coupe la chaîne, la remplace par la dette. */
  ntrEnabled: boolean;
  /** Nœud tronc palier I `envy.trunk.gaze` possédé : c'est lui qui ouvre le Geass. */
  envyGazeOwned: boolean;
  /** Rang de `envy.mirror.infiltration` : bonus de discrétion (jamais un déblocage). */
  envyInfiltrationRank: number;
  /** Bonus de pression LUST des actes oraux accordé par Gorge profonde. */
  lustDailyCapBonus: number;
  oralLustBonusPercent: number;
}

/** Contexte partagé par les actions : la machine le possède, les modules le remplissent. */
export interface NpcChainContext {
  day: number;
  tick: number;
  readonly settings: NtrSettings;
  readonly journal: NpcDomainEvent[];
  readonly metIds: Set<string>;
  readonly everHypnotized: Set<string>;
  readonly deadIds: Set<string>;
  readonly rivalries: NpcRivalry[];
  readonly dailyAttachment: Map<string, number>;
  readonly dailyConvoitise: Map<string, number>;
  readonly visitedToday: Set<string>;
  /**
   * Débit des ressources de You, fourni par l'appelant : les callbacks jettent
   * eux-mêmes en cas d'insuffisance. Sans callback, le coût est contrôlé sur
   * les options de l'action mais n'est pas débité ici (l'appelant reste
   * responsable du débit).
   */
  readonly spendCoherence?: (amount: number) => void;
  readonly spendMana?: (amount: number) => void;
}

/**
 * Tous les seuils de la chaîne, en un seul objet de tuning.
 * Chance de séduction clampée 15–90, hypnose 15–95.
 */
export const NTR_TUNING = Object.freeze({
  seduce: Object.freeze({
    baseChance: 55,
    chaWeight: 3,
    minChance: 15,
    maxChance: 90,
    giftBonus: 10,
    teteATeteBonus: 10,
    holderPresentPenalty: 15,
    highRankThreshold: 4,
    highRankPenalty: 10,
    oathPenalty: 20,
    stageBonusPerStage: 5,
    successGainBase: 8,
    successGainChaDivisor: 4,
    dailyCap: 12,
    failLoss: 2,
    curiousFloor: 25,
    decayPerDay: 1,
    humiliationLoss: 5,
  }),
  hypnosis: Object.freeze({
    baseChance: 55,
    mentWeight: 3,
    minChance: 0,
    maxChance: 100,
    highAttachmentAt: 75,
    highAttachmentBonus: 15,
    activeHypnosisBonus: 15,
    successBonus: 10,
    durationTicks: 2,
  }),
  lustAct: Object.freeze({
    dailyCap: 12,
  }),
  /**
   * Convoitise gagnée par acte LUST joué sous emprise (clés = tags d'acte).
   * Échelle volontairement basse (2–6) : l'acte LUST est un cycle lent de
   * palier, à comparer aux 18–28 de convoitise des sorts de combat, qui
   * consomment une vraie ressource de raid.
   */
  convoitisePerAct: Object.freeze({
    tease: 2,
    kiss: 2,
    spank: 3,
    undress: 3,
    'armor-break': 4,
    'magic-touch': 3,
    toy: 4,
    oral: 2,
    breast: 3,
    vaginal: 4,
    anal: 5,
    bondage: 5,
    cum: 6,
  }) as Readonly<Record<ActTag, number>>,
  infiltration: Object.freeze({
    attachmentMin: 75,
    discretionCost: {
      trap: 10,
      'charm-guard': 15,
      'delay-patrol': 20,
      'open-gate': 25,
    } as Readonly<Record<InfiltrationAction, number>>,
    suspicionGain: 15,
    suspicionGainWithHolder: 25,
    blownAt: 100,
    blownConvoitiseLoss: 20,
    envyDiscountPerRank: [0, 10, 15, 20] as readonly number[],
  }),
  geass: Object.freeze({
    /** Seuil de convoitise (Envie) du geass : arbitré à 10. */
    convoitiseMin: 10,
    coherenceCost: 6,
    manaCost: 2,
    /** Coût en cohérence du rite de purification de l'Église. */
    purifyCoherenceCost: 3,
    /**
     * Fenêtre de purification en jours, borne inclusive : le vol au jour D
     * reste purifiable jusqu'au jour D + purificationWindowDays compris.
     */
    purificationWindowDays: 3,
  }),
  break: Object.freeze({
    baseChance: 60,
    activeHypnosisBonus: 25,
    minChance: 15,
    maxChance: 100,
    attachmentRequired: 100,
    convoitiseRequired: 100,
    sabotageDefenseCutPercent: 25,
    killReputationPenalty: 2,
    yandereDamageBonusPercent: 15,
  }),
  satisfy: Object.freeze({
    /** La voie love reste incertaine. */
    loveChance: 85,
    /**
     * La voie yandere est plus fiable que la love (la soumission obsédonne est
     * la plus docile) mais jamais certaine : 92, pas 100.
     */
    yandereChance: 92,
    devotionGain: 10,
    coherenceGain: 2,
  }),
  /** Rupture psychique : actions qui altèrent la psyché, corruption cléricale, messe noire. */
  psyche: Object.freeze({
    hypnosisHit: 25,
    lustActHit: 5,
    geassHit: 40,
    brokenAt: 100,
    corruptBaseChance: 40,
    corruptBrokenBonus: 30,
    corruptMinChance: 15,
    corruptMaxChance: 90,
    corruptSuspicionGain: 15,
    propagateChance: 40,
    propagateHit: 25,
    propagateCorruptChance: 50,
    blackMassChaosBp: 150,
    blackMassReligionLoss: 5,
    seedChancePerDay: 35,
  }),
});

/**
 * Classe mère des stades de lien, même contrat que Lust : chaque stade porte
 * ses propres chiffres, la machine ne fait que déléguer.
 */
export abstract class Bond {
  abstract readonly id: BondStageId;
  abstract readonly attachmentMin: number;
  /** Seule la branche amoureuse (attracted et au-delà) autorise les actes LUST. */
  abstract readonly allowsLust: boolean;
  abstract readonly allowsInfiltration: boolean;
  abstract readonly allowsGeass: boolean;
  abstract readonly yandere: boolean;
  /** Pools de lignes remplis par le catalogue (le code ne contient pas de prose). */
  public lines: string[] = [];
}

class Neutral extends Bond {
  readonly id = 'neutral' as const;
  readonly attachmentMin = 0;
  readonly allowsLust = false;
  readonly allowsInfiltration = false;
  readonly allowsGeass = false;
  readonly yandere = false;
}

class Curious extends Bond {
  readonly id = 'curious' as const;
  readonly attachmentMin = 25;
  readonly allowsLust = false;
  readonly allowsInfiltration = false;
  readonly allowsGeass = false;
  readonly yandere = false;
}

class Attracted extends Bond {
  readonly id = 'attracted' as const;
  readonly attachmentMin = 50;
  readonly allowsLust = true;
  readonly allowsInfiltration = false;
  readonly allowsGeass = false;
  readonly yandere = false;
}

class InLove extends Bond {
  readonly id = 'in_love' as const;
  readonly attachmentMin = 75;
  readonly allowsLust = true;
  readonly allowsInfiltration = true;
  readonly allowsGeass = false;
  readonly yandere = false;
}

class Yandere extends Bond {
  readonly id = 'yandere' as const;
  readonly attachmentMin = 100;
  readonly allowsLust = true;
  readonly allowsInfiltration = true;
  readonly allowsGeass = true;
  readonly yandere = true;
}

export const BOND_STAGES = Object.freeze([
  Object.freeze(new Neutral()),
  Object.freeze(new Curious()),
  Object.freeze(new Attracted()),
  Object.freeze(new InLove()),
  Object.freeze(new Yandere()),
] as const);

export function stageFor(attachment: number): Bond {
  const value = Number.isFinite(attachment) ? Math.max(0, attachment) : 0;
  const stage = BOND_STAGES.filter((entry) => value >= entry.attachmentMin).at(-1);
  return stage!;
}

export function stageIndexFor(attachment: number): number {
  const stage = stageFor(attachment);
  return (BOND_STAGES as readonly Bond[]).indexOf(stage);
}

export function clampChance(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/** Garde-fou adulte : toute action refuse explicitement une entité non marquée. */
export function requireAdult(npc: NpcEntity): void {
  if (npc.adult !== true) {
    throw new Error(`« ${npc.name} » n'est pas marquée adulte : aucune scène ni tag NTR.`);
  }
}

/** PNJ essential volable seulement si une quête l'autorise (hors quête : jamais). */
export function canSteal(npc: NpcEntity): boolean {
  return !npc.essential || npc.questActive;
}

/**
 * Seule écriture d'allégeance : porte l'invariant de la chaîne. Un geass actif
 * verrouille l'allégeance ; toute transition interdite lève explicitement.
 */
export function setAllegiance(state: NpcBondState, next: Allegiance): void {
  if (state.allegiance === next) return;
  if (state.geassed && next !== 'geass') {
    throw new Error(
      `Allégeance « ${next} » refusée : « ${state.npcId} » porte un geass actif.`,
    );
  }
  state.allegiance = next;
}

/** Refus explicite quand un champ requis manque ou est invalide. */
export function requireField(value: unknown, npc: NpcEntity, field: string): void {
  if (value === undefined || value === null || value === '') {
    throw new Error(`« ${npc.name} » : champ requis manquant « ${field} ».`);
  }
}

export function emitNpcEvent(
  ctx: NpcChainContext,
  type: NpcEventType,
  npcId: string,
  holderId: string | null,
  delta: number,
): void {
  ctx.journal.push({ type, npcId, holderId, day: ctx.day, delta });
}

/** Plafond quotidien partagé : ce qui reste consommable aujourd'hui. */
export function dailyRemaining(counter: Map<string, number>, npcId: string, cap: number): number {
  return Math.max(0, cap - (counter.get(npcId) ?? 0));
}

export function dailyAdd(counter: Map<string, number>, npcId: string, applied: number): void {
  counter.set(npcId, (counter.get(npcId) ?? 0) + applied);
}

export function defaultNpcBondState(npc: NpcEntity): NpcBondState {
  return {
    npcId: npc.id,
    attachment: 0,
    convoitise: 0,
    undressed: 0,
    armorBroken: false,
    allegiance: npc.holderId === null ? 'contested' : 'holder',
    holderId: npc.holderId,
    hypnoUntilTick: 0,
    hypnosisSuccesses: 0,
    infiltrated: false,
    discretion: 100,
    suspicion: 0,
    geassed: false,
    geassEverApplied: false,
    brokenAtDay: null,
    betrayalOutcome: null,
    holderKilledAtDay: null,
    devotion: 0,
    satisfyCount: 0,
    geassAtDay: null,
    psyche: 0,
    psycheBrokenAtDay: null,
    corrupted: false,
    corruptedAtDay: null,
  };
}

/**
 * Frappe psychique : accumulate la jauge et marque la rupture au franchissement
 * du seuil (une seule fois). Retourne true si la psyché vient de céder.
 */
export function applyPsycheHit(
  ctx: NpcChainContext,
  npc: NpcEntity,
  state: NpcBondState,
  hit: number,
): boolean {
  const tuning = NTR_TUNING.psyche;
  state.psyche = Math.min(tuning.brokenAt, (state.psyche ?? 0) + hit);
  if (state.psyche >= tuning.brokenAt && (state.psycheBrokenAtDay ?? null) === null) {
    state.psycheBrokenAtDay = ctx.day;
    emitNpcEvent(ctx, 'NPC_PSYCHE_BROKEN', npc.id, state.holderId, hit);
    return true;
  }
  return false;
}
