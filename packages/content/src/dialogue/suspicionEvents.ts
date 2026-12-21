/**
 * Événements de palier de suspicion (paliers 1 à 4). Le palier 5 « Incident » reste géré par
 * `relations/incidents.ts` (réactions du PNJ : départ, garde, expulsion, refus…).
 *
 * Même vocabulaire que les événements de ville : effets déclaratifs `CityEffect`, tirage pondéré,
 * jamais de règle codée en dur. Un événement se déclenche quand une action ratée fait franchir
 * le palier (une fois par franchissement, voir `suspicionTierCrossed`).
 */

import type { CityEffect } from '../../../domain/src/city.js';

export type SuspicionEventTier = 1 | 2 | 3 | 4;

/** Dimensions modifiables par un événement : jamais `suspicion` (un événement n'alimente pas la jauge). */
export type SuspicionEventDimension = 'affinity' | 'trust' | 'respect' | 'familiarity' | 'fear' | 'hostility';

/** Effets de ville autorisés : on reste sur la réputation et le journal, jamais sur les ressources. */
export type SuspicionCityEffect = Extract<CityEffect, { type: 'infamy' | 'log' }>;

export interface SuspicionEventDef {
  id: string;
  tier: SuspicionEventTier;
  title: string;
  /** Narration affichée dans la conversation ; `{npc}` est remplacé par le nom du PNJ. */
  text: string;
  /** Poids dans le tirage du palier. */
  weight: number;
  /** `witnessed` : au moins un témoin ; `private` : aucun témoin ; `any` : toujours possible. */
  visibility: 'any' | 'witnessed' | 'private';
  /** Conséquences sur la relation avec ce PNJ. */
  relation: readonly { dimension: SuspicionEventDimension; delta: number }[];
  /** Effets de ville (réputation, journal) ; `{npc}` est remplacé dans les messages. */
  effects: readonly SuspicionCityEffect[];
}

export const SUSPICION_EVENT_DEFINITIONS: readonly SuspicionEventDef[] = Object.freeze<SuspicionEventDef[]>([
  // --- Palier 1 · Intrigué : on vous remarque, rien de grave ---------------------------------
  {
    id: 'sus-regard-appuye',
    tier: 1,
    title: 'Un regard de trop',
    text: '« {npc} » vous observe un instant de trop, puis détourne les yeux.',
    weight: 10,
    visibility: 'any',
    relation: [],
    effects: [],
  },
  {
    id: 'sus-question-anodine',
    tier: 1,
    title: 'Une question anodine',
    text: '« {npc} » vous demande, d’un ton léger, ce que vous venez faire par ici.',
    weight: 10,
    visibility: 'any',
    relation: [],
    effects: [],
  },
  // --- Palier 2 · Méfiant : la distance s’installe ---------------------------------------------
  {
    id: 'sus-distance-prudente',
    tier: 2,
    title: 'Une distance prudente',
    text: '« {npc} » recule d’un pas et garde les mains en vue.',
    weight: 10,
    visibility: 'any',
    relation: [{ dimension: 'trust', delta: -3 }],
    effects: [],
  },
  {
    id: 'sus-reponses-evasives',
    tier: 2,
    title: 'Des réponses évasives',
    text: '« {npc} » ne répond plus que par monosyllabes et surveille la porte.',
    weight: 10,
    visibility: 'any',
    relation: [
      { dimension: 'trust', delta: -2 },
      { dimension: 'familiarity', delta: -2 },
    ],
    effects: [],
  },
  // --- Palier 3 · Sur ses gardes : la méfiance se sait -----------------------------------------
  {
    id: 'sus-chuchotements',
    tier: 3,
    title: 'Des chuchotements',
    text: 'Des chuchotements courent : « {npc} » a parlé de vous à ses voisins.',
    weight: 10,
    visibility: 'witnessed',
    relation: [{ dimension: 'trust', delta: -3 }],
    effects: [
      { type: 'infamy', delta: 1 },
      { type: 'log', message: 'Des rumeurs circulent sur vos manières : « {npc} » n’est pas le seul à se méfier.' },
    ],
  },
  {
    id: 'sus-porte-verifiee',
    tier: 3,
    title: 'Une porte vérifiée',
    text: '« {npc} » s’assure que personne n’écoute avant de poursuivre, la voix plus sèche.',
    weight: 10,
    visibility: 'private',
    relation: [{ dimension: 'trust', delta: -4 }],
    effects: [],
  },
  // --- Palier 4 · Alarmé : on se prépare à réagir ----------------------------------------------
  {
    id: 'sus-alerte-aux-passants',
    tier: 4,
    title: 'Les passants sont prévenus',
    text: '« {npc} » avertit discrètement les passants : mieux vaut vous éviter.',
    weight: 10,
    visibility: 'witnessed',
    relation: [{ dimension: 'trust', delta: -5 }],
    effects: [
      { type: 'infamy', delta: 2 },
      { type: 'log', message: '« {npc} » met le quartier en garde contre vous.' },
    ],
  },
  {
    id: 'sus-garde-prevenue',
    tier: 4,
    title: 'Un garde est prévenu',
    text: '« {npc} » fait signe à un garde, qui vous jauge de loin.',
    weight: 6,
    visibility: 'witnessed',
    relation: [{ dimension: 'trust', delta: -3 }],
    effects: [
      { type: 'infamy', delta: 1 },
      { type: 'log', message: 'Un garde garde désormais un œil sur vous.' },
    ],
  },
  {
    id: 'sus-dernier-avertissement',
    tier: 4,
    title: 'Un dernier avertissement',
    text: '« {npc} » murmure : « Un mot de plus et j’appelle du monde. »',
    weight: 10,
    visibility: 'private',
    relation: [
      { dimension: 'trust', delta: -5 },
      { dimension: 'respect', delta: -2 },
    ],
    effects: [],
  },
]);

/** Événements possibles d'un palier, selon la présence de témoins. */
export function suspicionEventsFor(tier: number, witnessed: boolean): readonly SuspicionEventDef[] {
  return SUSPICION_EVENT_DEFINITIONS.filter(
    (event) => event.tier === tier && (event.visibility === 'any' || (event.visibility === 'witnessed') === witnessed),
  );
}
