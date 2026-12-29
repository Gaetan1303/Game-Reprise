import {
  COMBAT_GUILD_CATEGORIES,
  EXTRA_GUILD_CONTRACTS,
  PLANNED_GUILD_CONTRACTS,
  type GuildContractDef,
} from './city/guildMissions.js';
export type PlaceKind = 'dungeon' | 'city' | 'village' | 'forest' | 'ruins' | 'road' | 'camp' | 'cave' | 'quest' | 'danger' | 'secret';

interface Route {
  to: string;
  minutes: number;
  danger: number;
}

interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  description: string;
  x: number;
  y: number;
  image?: string;
  locked?: string;
  requiresInvestigation?: boolean;
}

import { HOME, CITY, FERRY, STONE } from './geography.js';
export { HOME, CITY, FERRY, STONE } from './geography.js';

export const WORLD_PLACES: readonly Place[] = [
  { id: HOME, name: 'Helliyard', kind: 'dungeon', description: 'Votre domaine dissimulé dans les Marches Sauvages.', x: 15, y: 58 },
  { id: CITY, name: 'La Ville', kind: 'city', description: 'Derrière les portes du Heaume Gris, la ville abrite les marchés, la Guilde des aventuriers et l’Église.', image: '/images/town/town.webp', x: 36, y: 43 },
  { id: FERRY, name: 'Hameau des Passeurs', kind: 'village', description: 'Un village frontalier où les Transfuges échangent des informations.', x: 38, y: 73 },
  { id: STONE, name: 'Pierre-Muette', kind: 'village', description: 'Un village de la Confédération des Marches.', requiresInvestigation: true, x: 61, y: 66 },
  { id: 'comptoir-des-invoques', name: 'Comptoir des Invoqués', kind: 'village', description: 'Un relais des Invoqués dans les Marches.', x: 58, y: 24 },
  { id: 'hameau-de-la-bete', name: 'Hameau de la Bête', kind: 'village', description: 'Un hameau rattaché au Conclave.', requiresInvestigation: true, x: 83, y: 63 },
  { id: 'ruines-de-yozakura', name: 'Ruines de Yozakura', kind: 'ruins', description: 'Les ruines liées aux Tisseurs d’Ombre.', locked: 'Le trajet vers Yozakura reste à reconnaître.', x: 8, y: 22 },
  { id: 'poste-de-l-asu', name: 'Poste de l’ASU', kind: 'camp', description: 'Un avant-poste de la Surface.', locked: 'Aucun passage vers cet avant-poste n’est ouvert.', x: 25, y: 15 },
  { id: 'fief-de-lignee', name: 'Fief de lignée', kind: 'village', description: 'Une terre liée aux serments du Conclave.', locked: 'L’accès au fief nécessite une invitation.', x: 85, y: 39 },
  { id: 'camp-des-crocs-brises', name: 'Camp des Crocs Brisés', kind: 'camp', description: 'Le camp d’un clan des marges.', locked: 'Aucun laissez-passer pour le camp.', x: 65, y: 89 },
  { id: 'val-putride', name: 'Val-Putride', kind: 'village', description: 'Un foyer de contamination dans les Marches.', locked: 'Le chemin traverse une zone contaminée.', x: 87, y: 85 },
  { id: 'station-d-interference', name: 'Station d’interférence', kind: 'camp', description: 'Un camp de recherche d’Ouroboros.', locked: 'Aucun passage vers la station n’est ouvert.', x: 84, y: 15 },
];

export const WORLD_ROUTES: readonly (Route & { from: string })[] = [
  { from: HOME, to: CITY, minutes: 45, danger: 0 },
  { from: HOME, to: FERRY, minutes: 60, danger: 0 },
  { from: CITY, to: FERRY, minutes: 35, danger: 15 },
  { from: FERRY, to: STONE, minutes: 40, danger: 20 },
  { from: CITY, to: 'comptoir-des-invoques', minutes: 50, danger: 10 },
  { from: STONE, to: 'hameau-de-la-bete', minutes: 45, danger: 25 },
];

export const DISTRICTS = [
  { id: 'city-gate', name: 'Porte du Heaume Gris' },
  { id: 'city-streets', name: 'Rues basses' },
  { id: 'market', name: 'Quartier des marchés' },
  { id: 'church', name: 'Église de l’Aube Blanche' },
  { id: 'adventurers-guild', name: 'Guilde des aventuriers' },
  { id: 'tavern', name: 'Taverne' },
] as const;

export const SURFACE_BALANCE = {
  serviceWalkMinutes: 15,
  discoveryMinutes: 25,
  interviewMinutes: 30,
  observeMinutes: 30,
  confirmMinutes: 20,
  guildJoinMinutes: 30,
  evidenceFloor: 15,
  contractStanding: 1,
  scoutRenown: 1,
  researchOpen: 540,
  guildClose: 1080,
  tavernOpen: 600,
} as const;

export const CITY_SERVICE_DISTRICT: Readonly<Record<string, string>> = {
  'slave-market': 'market',
  'treasure-shop': 'market',
  'arcane-emporium': 'market',
  'dragonscale-forge': 'city-streets',
  'adventurers-guild': 'adventurers-guild',
  church: 'church',
  tavern: 'tavern',
};

export const NPC_LOCATIONS: Readonly<Record<string, string>> = {
  kaede: 'city-gate', olivier: 'city-gate', brann: 'city-gate', alderic: 'city-gate', selyne: 'city-gate',
  olga: 'arcane-emporium',
  pretresse: 'church', seraphine: 'church', liane: 'church', anselme: 'church', aldous: 'church',
  receptionist: 'adventurers-guild', harsk: 'adventurers-guild',
  taverniere: 'tavern', tsunade: 'tavern', ysolt: 'tavern', joran: 'tavern',
  villageoise: 'city-streets', ino: 'city-streets', neela: 'city-streets',
  maitreespion: 'city-streets', darknight: 'city-streets', forgeronne: 'dragonscale-forge',
  marraine: 'city-streets',
  'villagere-ferry': FERRY, 'villagere-stone': STONE,
  'villagere-comptoir': 'comptoir-des-invoques', 'villagere-bete': 'hameau-de-la-bete',
  'villagere-lignee': 'fief-de-lignee', 'villagere-val-putride': 'val-putride',
};

export const INVESTIGATION_STEPS = [
  'Découvrir la rumeur de Pierre-Muette dans les rues basses.',
  'Interroger Kaede à la porte.',
  'Observer le passage au Hameau des Passeurs.',
  'Croiser les deux témoignages dans les rues basses.',
  'Atteindre Pierre-Muette.',
] as const;

export const HISTORICAL_GUILD_CONTRACTS: readonly GuildContractDef[] = [
  { id: 'reconnaissance-des-passeurs', category: 'Reconnaissance', title: 'Reconnaissance des Passeurs',
    objective: 'Relever les marques de passage au Hameau des Passeurs.', action: 'Relever les marques des Passeurs',
    place: FERRY, minutes: 40, gold: 40n, renown: 0 },
  { id: 'relais-des-invoques', category: 'Exploration', title: 'Le relais des Invoqués',
    objective: 'Vérifier au Comptoir le prochain passage des voyageurs.', action: 'Vérifier le registre du relais',
    place: 'comptoir-des-invoques', minutes: 35, gold: 35n, renown: 0 },
  { id: 'echantillon-de-pierre-muette', category: 'Ressources', title: 'La pierre des Marches',
    objective: 'Prélever un échantillon à Pierre-Muette pour la Guilde.', action: 'Prélever un échantillon',
    place: STONE, minutes: 35, gold: 55n, renown: 1, evidence: 'Échantillon de Pierre-Muette' },
  { id: 'temoignage-du-hameau', category: 'Narrative', title: 'Le témoin du Conclave',
    objective: 'Recueillir au Hameau de la Bête le témoignage sur les passages des Marches.', action: 'Recueillir le témoignage',
    place: 'hameau-de-la-bete', minutes: 30, gold: 60n, renown: 1, evidence: 'Témoignage du Conclave' },
] as const;

/** Contrats d’origine + contrats par rang de city/guildMissions.ts. */
export const GUILD_CONTRACTS: readonly GuildContractDef[] = [
  ...HISTORICAL_GUILD_CONTRACTS,
  ...EXTRA_GUILD_CONTRACTS,
];

export const GUILD_CONTRACT_COUNTS = Object.freeze({
  historical: HISTORICAL_GUILD_CONTRACTS.length,
  additional: EXTRA_GUILD_CONTRACTS.length,
  playable: GUILD_CONTRACTS.filter((contract) =>
    !COMBAT_GUILD_CATEGORIES.includes(contract.category as (typeof COMBAT_GUILD_CATEGORIES)[number])).length,
  locked: GUILD_CONTRACTS.filter((contract) =>
    COMBAT_GUILD_CATEGORIES.includes(contract.category as (typeof COMBAT_GUILD_CATEGORIES)[number])).length,
  planned: PLANNED_GUILD_CONTRACTS.length,
});
