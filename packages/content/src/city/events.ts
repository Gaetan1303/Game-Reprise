/** Declarative city events: weighted exploration tables and scripted resolutions. */

import type { CityEffect, CityEventOrigin, CorruptionPhase } from '../../../domain/src/city.js';
import { ACTION_EVENT_DEFINITIONS } from './actionEvents.js';

export type CityEventCategory =
  | 'nothing'
  | 'npc'
  | 'theft'
  | 'enemy-lead'
  | 'guard'
  | 'rare'
  /** Spawned by a player action (see `origin`), never by the exploration draw. */
  | 'action';

export interface CityEventChoiceDef {
  id: string;
  label: string;
  outcome: string;
  effects: readonly CityEffect[];
}

export interface CityEventDef {
  id: string;
  category: CityEventCategory;
  title: string;
  text: string;
  /** Base weight inside its category. */
  weight: number;
  portrait?: string;
  districts?: readonly string[];
  undiscovered?: string;
  /** Player action that can spawn this event. Defaults to `explore`. */
  origin?: CityEventOrigin;
  /** Corruption phases (0..3) in which the event can occur. Omitted = any phase. */
  phases?: readonly CorruptionPhase[];
  /** Minimum number of active chaos seeds. */
  minActiveSeeds?: number;
  /** Unique events are consumed at their terminal resolution. */
  unique: boolean;
  choices: readonly CityEventChoiceDef[];
}

const baseWeights: Record<Exclude<CityEventCategory, 'nothing'>, number> = {
  action: 0,
  npc: 25,
  theft: 15,
  'enemy-lead': 10,
  guard: 10,
  rare: 5,
};

export const CITY_NOTHING_EVENT: CityEventDef = Object.freeze<CityEventDef>({
  id: 'walk-nothing',
  category: 'nothing',
  title: 'An uneventful stroll',
  text: 'You wander through the streets unnoticed. The town hums around you, oblivious.',
  weight: 35,
  unique: false,
  choices: [
    {
      id: 'move-on',
      label: 'Move on',
      outcome: 'The afternoon slips away quietly.',
      effects: [{ type: 'log', message: 'Your walk draws no attention.' }],
    },
  ],
});

export const CITY_EVENT_DEFINITIONS: readonly CityEventDef[] = Object.freeze<CityEventDef[]>([
  {
    id: 'random-taimanin-patrol',
    category: 'npc',
    title: 'Une patrouille Taimanin de passage',
    text: 'Quelques combattantes Taimanin traversent le Bas Quartier. Leurs visages et leurs noms changent selon les patrouilles ; elles ne forment pas un dossier de personnage unique.',
    weight: 8,
    portrait: '/pnj-assets/Taimanin/Random0/calm/0_00001_.webp',
    districts: ['city-streets', 'market'],
    unique: false,
    choices: [
      {
        id: 'observe-patrol',
        label: 'Observer leur entraînement',
        outcome: 'Vous repartez avec quelques gestes tactiques à étudier.',
        effects: [{ type: 'log', message: 'Une patrouille Taimanin vous laisse observer son entraînement.' }],
      },
      {
        id: 'leave-patrol',
        label: 'Les laisser passer',
        outcome: 'La patrouille disparaît dans les rues.',
        effects: [{ type: 'log', message: 'Vous laissez passer une patrouille Taimanin.' }],
      },
    ],
  },
  {
    id: 'npc-villageoise',
    category: 'npc',
    title: 'Une habitante des Marches',
    text: 'Une habitante s’arrête devant une borne et salue les passants. Elle semble connaître les chemins qui sortent de la ville.',
    weight: 15,
    unique: true,
    districts: ['city-streets', 'market'],
    undiscovered: 'villageoise',
    choices: [
      {
        id: 'introduce',
        label: 'Faire connaissance',
        outcome: 'Vous faites connaissance avec la Villageoise.',
        effects: [
          { type: 'discover', targetId: 'villageoise', kind: 'character' },
          { type: 'relationship', characterId: 'villageoise', stat: 'trust', delta: 1 },
          { type: 'log', message: 'La Villageoise vous reconnaîtra lors de votre prochaine visite.' },
        ],
      },
      {
        id: 'pass',
        label: 'Poursuivre votre promenade',
        outcome: 'Vous poursuivez votre chemin.',
        effects: [{ type: 'log', message: 'Vous laissez l’habitante à ses occupations.' }],
      },
    ],
  },
  {
    id: 'npc-rumor-monger',
    category: 'npc',
    title: 'A whispering rumor-monger',
    text: 'A hooded figure beckons you near the fountain and offers to trade a rumor for a coin.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'listen',
        label: 'Listen (5 Gold)',
        outcome: 'The figure leans in and names a name.',
        effects: [
          { type: 'gold', amount: -5n },
          { type: 'discover', targetId: 'enemy-veiled-hand', kind: 'enemy' },
          { type: 'log', message: 'A rumor points toward the Veiled Hand.' },
        ],
      },
      {
        id: 'decline',
        label: 'Walk away',
        outcome: 'You leave the figure to its whispers.',
        effects: [{ type: 'log', message: 'You decline the rumor-monger’s price.' }],
      },
    ],
  },
  {
    id: 'npc-street-vendor',
    portrait: '/images/town/anna/face_0.webp',
    category: 'npc',
    title: 'A cheerful street vendor',
    text: 'A vendor presses a skewer of spiced meat toward you, chattering about the market.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'chat',
        label: 'Chat',
        outcome: 'Small talk, but a friendly face in the low quarter.',
        effects: [
          { type: 'relationship', characterId: 'isolde', stat: 'suspicion', delta: -2 },
          { type: 'log', message: 'The street vendor warms to you.' },
        ],
      },
      {
        id: 'buy',
        label: 'Buy a skewer (3 Gold)',
        outcome: 'The skewer is excellent.',
        effects: [
          { type: 'gold', amount: -3n },
          { type: 'log', message: 'You enjoy a skewer by the market stall.' },
        ],
      },
      {
        id: 'pass',
        label: 'Pass',
        outcome: 'You wave the vendor off.',
        effects: [{ type: 'log', message: 'You pass the stall without stopping.' }],
      },
    ],
  },
  {
    id: 'theft-opportunity',
    category: 'theft',
    title: 'An unguarded purse',
    text: 'A merchant has left her strongbox ajar, distracted by a haggling customer.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'steal',
        label: 'Attempt the theft',
        outcome: 'Your fingers decide the outcome.',
        effects: [],
      },
      {
        id: 'ignore',
        label: 'Ignore it',
        outcome: 'You melt back into the crowd.',
        effects: [{ type: 'log', message: 'You leave the strongbox alone.' }],
      },
    ],
  },
  {
    id: 'lead-veiled-hand',
    category: 'enemy-lead',
    title: 'Signs of the Veiled Hand',
    text: 'Chalk marks on a warehouse door form a sigil you have seen on stolen ledgers.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'examine',
        label: 'Examine the marks',
        outcome: 'You copy the sigil. A rival leaves traces.',
        effects: [
          { type: 'discover', targetId: 'enemy-veiled-hand', kind: 'enemy' },
          { type: 'log', message: 'You open a dossier on the Veiled Hand.' },
        ],
      },
      {
        id: 'ignore',
        label: 'Leave it',
        outcome: 'Whatever the marks mean, you leave them be.',
        effects: [{ type: 'log', message: 'You leave the chalk marks unexamined.' }],
      },
    ],
  },
  {
    id: 'lead-physician',
    category: 'enemy-lead',
    title: 'The physician of the low quarter',
    text: 'A patient mentions that a gifted physician treats the poor near the old chapel.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'note',
        label: 'Note the location',
        outcome: 'You remember the way to her practice.',
        effects: [
          { type: 'discover', targetId: 'isolde', kind: 'character' },
          { type: 'log', message: 'You open a dossier on Isolde, the physician.' },
        ],
      },
      {
        id: 'ignore',
        label: 'Forget it',
        outcome: 'Charity is not your concern.',
        effects: [{ type: 'log', message: 'You let the physician’s trail go cold.' }],
      },
    ],
  },
  {
    id: 'guard-check',
    category: 'guard',
    title: 'A guard checkpoint',
    text: 'City guards bar the alley and ask for your name and business.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'explain',
        label: 'Explain yourself',
        outcome: 'Your tongue decides the outcome.',
        effects: [],
      },
      {
        id: 'pay',
        label: 'Pay the fine',
        outcome: 'Coin smooths the encounter.',
        effects: [],
      },
      {
        id: 'slip-away',
        label: 'Slip away',
        outcome: 'The shadows decide the outcome.',
        effects: [],
      },
      {
        id: 'accept',
        label: 'Accept the sanction',
        outcome: 'You bow stiffly and return to your dungeon.',
        effects: [],
      },
    ],
  },
  {
    id: 'rare-relic-offer',
    category: 'rare',
    title: 'A relic peddler',
    text: 'A trembling peddler offers salvaged building materials from a collapsed shrine, cheap.',
    weight: 10,
    unique: true,
    choices: [
      {
        id: 'accept',
        label: 'Buy the salvage (10 Gold)',
        outcome: 'A cartload of good stone arrives at your dungeon.',
        effects: [
          { type: 'gold', amount: -10n },
          { type: 'materials', amount: 3 },
          { type: 'log', message: 'You buy the shrine salvage.' },
        ],
      },
      {
        id: 'refuse',
        label: 'Refuse',
        outcome: 'The peddler shuffles off to find another buyer.',
        effects: [{ type: 'log', message: 'You decline the relic offer.' }],
      },
    ],
  },
  {
    id: 'rare-physician-introduction',
    category: 'rare',
    title: 'A meeting at the chapel',
    text: 'You cross paths with the physician herself; she studies you with careful eyes.',
    weight: 10,
    unique: true,
    choices: [
      {
        id: 'introduce',
        label: 'Introduce yourself',
        outcome: 'She gives you her name: Isolde.',
        effects: [
          { type: 'discover', targetId: 'isolde', kind: 'character' },
          { type: 'relationship', characterId: 'isolde', stat: 'knowledge', delta: 5 },
          { type: 'log', message: 'You meet Isolde near the old chapel.' },
        ],
      },
      {
        id: 'refuse',
        label: 'Slip past',
        outcome: 'The moment passes.',
        effects: [{ type: 'log', message: 'You slip past the physician.' }],
      },
    ],
  },
  ...ACTION_EVENT_DEFINITIONS,
]);

export function cityEventById(id: string): CityEventDef | undefined {
  return id === CITY_NOTHING_EVENT.id
    ? CITY_NOTHING_EVENT
    : CITY_EVENT_DEFINITIONS.find((event) => event.id === id);
}

export function cityEventsInCategory(category: CityEventCategory): readonly CityEventDef[] {
  if (category === 'nothing') return [CITY_NOTHING_EVENT];
  return CITY_EVENT_DEFINITIONS.filter((event) => event.category === category);
}

export function cityBaseCategoryWeights(): Record<CityEventCategory, number> {
  return { nothing: 35, ...baseWeights };
}

/** Events an action can spawn, in a stable order. */
export function cityEventsForOrigin(origin: CityEventOrigin): readonly CityEventDef[] {
  return CITY_EVENT_DEFINITIONS.filter((event) => (event.origin ?? 'explore') === origin);
}
