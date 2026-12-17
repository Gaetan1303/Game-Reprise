/**
 * Catalogue de répliques identifiées du système social (extensible).
 * Une réplique possède un id stable, une voix, des conditions déclaratives
 * validées, un poids, une priorité et une anti-répétition. La sélection est
 * pure : le tirage narratif est injecté (RNG séparé du RNG métier) — changer
 * le nombre de variantes de prose ne change jamais un jet métier.
 * Le texte ne contient aucune règle : les effets restent dans les commandes.
 */

import type { NpcServiceId } from '../npcs.js';

export type LineContextType = 'PUBLIC' | 'SEMI_PRIVATE' | 'PRIVATE';

/** Prédicats déclaratifs validés ; tout champ absent vaut « sans condition ». */
export interface LineConditions {
  /** Exige une rencontre antérieure : les ouvertures « Encore vous ? ». */
  readonly priorEncounter?: boolean;
  /** Au moins un de ces sujets doit déjà avoir été découvert. */
  readonly discoveredTopics?: readonly string[];
  /** Familiarité minimale de la relation (0-100). */
  readonly minFamiliarity?: number;
  /** Suspicion maximale tolérée (au-delà, la réplique est retirée). */
  readonly maxSuspicion?: number;
  /** Le PNJ doit proposer au moins l'un de ces services. */
  readonly services?: readonly NpcServiceId[];
  /** Contexte de conversation requis. */
  readonly contextType?: LineContextType;
  /** Plage de minute de la journée [début, fin) sur 0-1440. */
  readonly minuteRange?: readonly [number, number];
}

export interface DialogueLineDef {
  /** Identifiant stable, journalisé dans l'historique et la mémoire. */
  readonly id: string;
  /** Voix émettrice (registre de langue) — jamais rapprochée par nom. */
  readonly voiceId: string;
  readonly text: string;
  readonly narration?: string;
  /** Expression faciale du portrait (asset existant, fallback neutre). */
  readonly expression?: string;
  readonly conditions?: LineConditions;
  /** Poids dans le tirage pondéré, parmi la priorité maximale retenue. */
  readonly weight: number;
  /** Priorité : les répliques contextuelles dédiées passent avant le générique. */
  readonly priority: number;
  /** Anti-répétition : minutes avant de re-proposer cette réplique. */
  readonly cooldownMinutes?: number;
}

export interface NpcVoice {
  readonly id: string;
  readonly label: string;
  /** Registre de langue : ton et vocabulaire généraux. */
  readonly register: string;
  /** Repli non vide quand aucune ligne du catalogue ne s'applique. */
  readonly fallbacks: readonly string[];
}

export const NPC_VOICES: readonly NpcVoice[] = Object.freeze([
  {
    id: 'guild-clerk',
    label: 'Employée de guilde',
    register: 'protocolle, précise, un peu lasse',
    fallbacks: [
      'Le registre est ouvert. Que puis-je pour vous ?',
      'Dites-moi votre besoin, je verrai ce qui est possible.',
    ],
  },
  {
    id: 'guard',
    label: 'Garde',
    register: 'direct, bref, vigilant',
    fallbacks: [
      'Circulez, ou parlez — mais vite.',
      'Je surveille. Soyez bref.',
    ],
  },
  {
    id: 'healer',
    label: 'Soigneuse',
    register: 'calmé, clinique, fatigué des dettes',
    fallbacks: [
      'Parlez. Je n\'ai pas la journée entière.',
      'Un souci de santé, de dette, ou d\'autre chose ?',
    ],
  },
  {
    id: 'informant',
    label: 'Renseigneuse',
    register: 'badin, marchand, toujours au courant',
    fallbacks: [
      'Tout se vend, tout s\'achète. Que cherchez-vous ?',
      'Une question ? Voyons ce que ça vaut.',
    ],
  },
  {
    id: 'commoner',
    label: 'Habitant',
    register: 'simple, prudent, intéressé',
    fallbacks: [
      'Oh. Bonjour, je suppose ?',
      'Que me voulez-vous ?',
    ],
  },
]);

/**
 * Catalogue initial. Les ids sont définitifs (journal, mémoire, sauvegarde) ;
 * en ajouter est sûr, en renommer ne l'est pas.
 */
export const DIALOGUE_LINES: readonly DialogueLineDef[] = Object.freeze([
  // Première rencontre — jamais « Encore vous ? ».
  { id: 'guild-clerk-first-meeting', voiceId: 'guild-clerk', text: 'Une nouvelle face. Le registre des aventuriers tient sur ce comptoir — prenez connaissance des règles avant de signer.', narration: 'Elle tapote un registre épais sans lever les yeux.', expression: 'calm', weight: 10, priority: 5 },
  { id: 'guard-first-meeting', voiceId: 'guard', text: 'Pas de trouble ici. Vous cherchez un contrat, c\'est à l\'intérieur.', weight: 10, priority: 5 },
  { id: 'commoner-first-meeting', voiceId: 'commoner', text: 'Je ne vous connais pas. On se saluera quand on se sera croisés plus souvent.', weight: 10, priority: 5 },

  // Rencontre antérieure exigée — les « Encore vous ? ».
  { id: 'guild-clerk-return', voiceId: 'guild-clerk', text: 'Encore vous ? Votre dossier avance, à ce qu\'il paraît.', conditions: { priorEncounter: true }, weight: 8, priority: 6, cooldownMinutes: 60 },
  { id: 'guard-return', voiceId: 'guard', text: 'Rebonjour. Toujours dans les parages, je vois.', conditions: { priorEncounter: true }, weight: 8, priority: 6, cooldownMinutes: 60 },
  { id: 'informant-return', voiceId: 'informant', text: 'Encore vous ? Mes oreilles valent de l\'or, et vous le savez désormais.', conditions: { priorEncounter: true }, weight: 8, priority: 6, cooldownMinutes: 45 },
  { id: 'informant-return-2', voiceId: 'informant', text: 'Vous revoilà. Dites toujours — le premier renseignement est à moitié gratuit.', conditions: { priorEncounter: true }, weight: 8, priority: 6, cooldownMinutes: 45 },

  // Contexte par sujet découvert.
  { id: 'guild-clerk-topic-city', voiceId: 'guild-clerk', text: 'La ville ? Trois factions se partagent l\'ombre, et la guilde compte les cicatrices. Revenez quand vous aurez lu le registre des heures creuses.', conditions: { priorEncounter: true, discoveredTopics: ['the-city'] }, weight: 6, priority: 4 },
  { id: 'informant-topic-rumors', voiceId: 'informant', text: 'Ce qu\'on raconte sur vous ? Rien d\'achetable pour l\'instant. Ça se travaille, une réputation.', conditions: { priorEncounter: true, discoveredTopics: ['rumors'] }, weight: 6, priority: 4 },

  // Familiarité acquise.
  { id: 'commoner-friend', voiceId: 'commoner', text: 'Vous encore ! Entre voisins, on finit par se rendre service.', conditions: { priorEncounter: true, minFamiliarity: 40 }, weight: 7, priority: 7, cooldownMinutes: 120 },

  // Nuit (la guilde est fermée, la garde veille).
  { id: 'guard-night', voiceId: 'guard', text: 'Nuit profonde, rues noires. Si vous traînez, que ce soit court.', conditions: { minuteRange: [1320, 360] }, weight: 6, priority: 8, cooldownMinutes: 90 },

  // Suspicion élevée : la prudence remplace la familiarité.
  { id: 'guard-wary', voiceId: 'guard', text: 'On parle de vous. Restez tranquille et il ne se passera rien.', conditions: { minFamiliarity: 0 }, weight: 9, priority: 9 },

  // Répliques liées aux services existants (jamais un faux service).
  { id: 'healer-debt-quest', voiceId: 'healer', text: 'Ma dette ? Elle grandit plus vite que mes patientes. Vous voulez en parler, vraiment ?', conditions: { services: ['debt-quest'] }, weight: 9, priority: 8 },
  { id: 'informant-sell-information', voiceId: 'informant', text: 'Un renseignement ? Ça se paie au poids, et je pèse juste.', conditions: { services: ['sell-information'] }, weight: 9, priority: 8 },
  { id: 'guard-duty-brief', voiceId: 'guard', text: 'Ma ronde n\'attendra pas vos affaires. Dites vite ce que vous avez à dire.', conditions: { services: ['guard-duty'] }, weight: 8, priority: 7 },
]);

/** Voix de repli pour les PNJ génériques sans voix dédiée. */
export const DEFAULT_VOICE_ID = 'commoner';

export function voiceById(id: string): NpcVoice | undefined {
  return NPC_VOICES.find((voice) => voice.id === id);
}

/** Contexte de sélection : uniquement des faits connus du serveur. */
export interface LineSelectionContext {
  readonly priorEncounter: boolean;
  readonly discoveredTopics: readonly string[];
  readonly familiarity: number;
  readonly suspicion: number;
  readonly services: readonly NpcServiceId[];
  readonly contextType: LineContextType;
  /** Minute du jour (0-1439). */
  readonly minuteOfDay: number;
  /** Répliques récemment prononcées : écartées si une alternative existe. */
  readonly recentLineIds?: readonly string[];
}

function minuteInRange(minute: number, range: readonly [number, number]): boolean {
  const [start, end] = range;
  return start <= end ? minute >= start && minute < end : minute >= start || minute < end;
}

export function lineMatches(line: DialogueLineDef, context: LineSelectionContext): boolean {
  const conditions = line.conditions;
  if (conditions === undefined) return true;
  if (conditions.priorEncounter === true && !context.priorEncounter) return false;
  if (conditions.discoveredTopics !== undefined
    && !conditions.discoveredTopics.some((topic) => context.discoveredTopics.includes(topic))) return false;
  if (conditions.minFamiliarity !== undefined && context.familiarity < conditions.minFamiliarity) return false;
  if (conditions.maxSuspicion !== undefined && context.suspicion > conditions.maxSuspicion) return false;
  if (conditions.services !== undefined
    && !conditions.services.some((service) => context.services.includes(service))) return false;
  if (conditions.contextType !== undefined && conditions.contextType !== context.contextType) return false;
  if (conditions.minuteRange !== undefined && !minuteInRange(context.minuteOfDay, conditions.minuteRange)) return false;
  return true;
}

/**
 * Sélection : filtrer, parcourir les paliers de priorité du plus haut au plus
 * bas et retenir le premier palier contenant une réplique non récente (sinon
 * le palier supérieur), puis tirage pondéré déterministe via le RNG narratif
 * injecté. Repli : les fallbacks de la voix (jamais vides).
 */
export function pickNpcLine(
  voiceId: string,
  context: LineSelectionContext,
  rng: () => number,
  lines: readonly DialogueLineDef[] = DIALOGUE_LINES,
): DialogueLineDef {
  const voice = voiceById(voiceId) ?? voiceById(DEFAULT_VOICE_ID)!;
  const candidates = lines
    .filter((line) => line.voiceId === voice.id && lineMatches(line, context));
  const priorities = [...new Set(candidates.map((line) => line.priority))].sort((left, right) => right - left);
  // Paliers de priorité décroissants : on retient le premier palier possédant
  // une réplique non récente ; si tout est récent, on retombe sur le palier
  // supérieur (répétition assumée plutôt que silence).
  let pool: readonly DialogueLineDef[] | null = null;
  for (const tier of priorities) {
    const bucket = candidates.filter((line) => line.priority === tier);
    if (pool === null) pool = bucket;
    const fresh = bucket.filter((line) => !context.recentLineIds?.includes(line.id));
    if (fresh.length > 0) { pool = fresh; break; }
  }
  if (pool === null || pool.length === 0) {
    const fallbackText = voice.fallbacks[Math.floor(rng() * voice.fallbacks.length) % voice.fallbacks.length];
    return { id: `${voice.id}-fallback`, voiceId: voice.id, text: fallbackText, weight: 1, priority: 0 };
  }
  const total = pool.reduce((sum, line) => sum + line.weight, 0);
  let roll = rng() * total;
  for (const line of pool) {
    roll -= line.weight;
    if (roll < 0) return line;
  }
  return pool[pool.length - 1];
}

/**
 * Réplique de service : uniquement si le PNJ propose réellement le service
 * (conditions.services) et qu'une réplique dédiée existe — sinon undefined.
 * Ne jamais annoncer un service avec la prose d'un autre.
 */
export function pickServiceLine(
  serviceId: NpcServiceId,
  context: LineSelectionContext,
  rng: () => number,
  lines: readonly DialogueLineDef[] = DIALOGUE_LINES,
): DialogueLineDef | undefined {
  const candidates = lines.filter((line) =>
    line.conditions?.services?.includes(serviceId) === true && lineMatches(line, context));
  if (candidates.length === 0) return undefined;
  const total = candidates.reduce((sum, line) => sum + line.weight, 0);
  let roll = rng() * total;
  for (const line of candidates) {
    roll -= line.weight;
    if (roll < 0) return line;
  }
  return candidates[candidates.length - 1];
}

/**
 * Validateur de catalogue : ids uniques, textes non vides, poids et priorité
 * cohérents, voix connue, fallbacks non vides, plages de minutes valides,
 * conditions référençant des sujets et services réels.
 */
export function validateDialogueLineCatalogue(
  lines: readonly DialogueLineDef[] = DIALOGUE_LINES,
  topics: readonly { id: string }[] = [],
  services: readonly NpcServiceId[] = [],
): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const knownTopics = new Set(topics.map((topic) => topic.id));
  const knownServices = new Set(services);
  for (const line of lines) {
    if (ids.has(line.id)) errors.push(`id dupliqué : ${line.id}`);
    ids.add(line.id);
    if (line.text.trim() === '') errors.push(`texte vide : ${line.id}`);
    if (!Number.isFinite(line.weight) || line.weight < 1) errors.push(`poids invalide : ${line.id}`);
    if (!Number.isFinite(line.priority) || line.priority < 0) errors.push(`priorité invalide : ${line.id}`);
    if (voiceById(line.voiceId) === undefined) errors.push(`voix inconnue : ${line.id} (${line.voiceId})`);
    if (line.cooldownMinutes !== undefined && line.cooldownMinutes < 0) errors.push(`cooldown négatif : ${line.id}`);
    const range = line.conditions?.minuteRange;
    if (range !== undefined && (range.length !== 2 || range[0] < 0 || range[1] > 1440)) {
      errors.push(`plage de minutes invalide : ${line.id}`);
    }
    for (const topic of line.conditions?.discoveredTopics ?? []) {
      if (knownTopics.size > 0 && !knownTopics.has(topic)) errors.push(`sujet inconnu : ${line.id} (${topic})`);
    }
    for (const service of line.conditions?.services ?? []) {
      if (knownServices.size > 0 && !knownServices.has(service)) errors.push(`service inconnu : ${line.id} (${service})`);
    }
  }
  for (const voice of NPC_VOICES) {
    if (voice.fallbacks.length === 0 || voice.fallbacks.some((text) => text.trim() === '')) {
      errors.push(`fallbacks vides : ${voice.id}`);
    }
  }
  return errors;
}
