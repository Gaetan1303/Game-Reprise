/**
 * Catalogue des actions sociales d'un dialogue (extensible).
 * Coûts, durées et impacts sont côté serveur uniquement ; le frontend affiche.
 */

export interface SocialActionDef {
  id: string;
  label: string;
  category: 'social' | 'romantic' | 'psychic' | 'exchange' | 'information' | 'context' | 'system';
  /** Durée consommée sur l'horloge de ville existante (minutes). */
  minutes: number;
  /** Coût fixe affiché (l'or est débité par les commandes métier déléguées). */
  costLabel: string;
  /** Visibilité publique de l'action : multiplicateur appliqué au gain de suspicion publique. */
  publicSuspicion: number;
  /** L'action est-elle proposée dès l'ouverture ? */
  alwaysOffered: boolean;
  /** L'action délègue à une commande métier existante (aucune règle dupliquée). */
  delegate: 'none' | 'npc-seduce' | 'npc-seduce-gift' | 'npc-seduce-tete' | 'npc-hypnotize' | 'npc-lust-act' | 'npc-service-quest' | 'npc-service-rumor' | 'npc-service-info';
  /** Acte LUST transmis au moteur PNJ, uniquement pour les actions dédiées. */
  act?: string;
  requiresConfirmation: boolean;
}

export const SOCIAL_ACTIONS: readonly SocialActionDef[] = [
  { id: 'greet', label: 'Saluer', category: 'social', minutes: 5, costLabel: '5 min', publicSuspicion: 0, alwaysOffered: true, delegate: 'none', requiresConfirmation: false },
  { id: 'discuss', label: 'Discuter', category: 'social', minutes: 30, costLabel: '30 min', publicSuspicion: 0, alwaysOffered: true, delegate: 'none', requiresConfirmation: false },
  { id: 'seduce', label: 'Séduire', category: 'romantic', minutes: 0, costLabel: '1 action', publicSuspicion: 6, alwaysOffered: true, delegate: 'npc-seduce', requiresConfirmation: true },
  { id: 'gift', label: 'Offrir un cadeau (10 or)', category: 'exchange', minutes: 0, costLabel: '10 or', publicSuspicion: 2, alwaysOffered: true, delegate: 'npc-seduce-gift', requiresConfirmation: false },
  { id: 'private-meeting', label: 'Proposer un tête-à-tête', category: 'context', minutes: 15, costLabel: '15 min', publicSuspicion: 4, alwaysOffered: true, delegate: 'npc-seduce-tete', requiresConfirmation: true },
  { id: 'hypnotize', label: 'Hypnotiser', category: 'psychic', minutes: 0, costLabel: '3 COH', publicSuspicion: 10, alwaysOffered: true, delegate: 'npc-hypnotize', requiresConfirmation: true },
  { id: 'lust-tease', label: 'LUST · Aguicher', category: 'romantic', minutes: 10, costLabel: '10 min', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-lust-act', act: 'tease', requiresConfirmation: true },
  { id: 'lust-kiss', label: 'LUST · Embrasser', category: 'romantic', minutes: 10, costLabel: '10 min', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-lust-act', act: 'kiss', requiresConfirmation: true },
  { id: 'lust-spank', label: 'LUST · Fesser', category: 'romantic', minutes: 10, costLabel: '10 min', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-lust-act', act: 'spank', requiresConfirmation: true },
  { id: 'lust-undress', label: 'LUST · Déshabiller', category: 'romantic', minutes: 10, costLabel: '10 min', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-lust-act', act: 'undress', requiresConfirmation: true },
  { id: 'lust-armor-break', label: "LUST · Briser l'armure", category: 'romantic', minutes: 10, costLabel: '10 min', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-lust-act', act: 'armor-break', requiresConfirmation: true },
  { id: 'lust-magic-touch', label: 'LUST · Toucher magique', category: 'romantic', minutes: 10, costLabel: '10 min + 1 mana', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-lust-act', act: 'magic-touch', requiresConfirmation: true },
  { id: 'lust-toy', label: 'LUST · Jouet', category: 'romantic', minutes: 10, costLabel: '10 min', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-lust-act', act: 'toy', requiresConfirmation: true },
  { id: 'lust-oral', label: 'LUST · Oral', category: 'romantic', minutes: 10, costLabel: '10 min', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-lust-act', act: 'oral', requiresConfirmation: true },
  { id: 'lust-breast', label: 'LUST · Poitrine', category: 'romantic', minutes: 10, costLabel: '10 min', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-lust-act', act: 'breast', requiresConfirmation: true },
  { id: 'lust-vaginal', label: 'LUST · Pénétration', category: 'romantic', minutes: 15, costLabel: '15 min', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-lust-act', act: 'vaginal', requiresConfirmation: true },
  { id: 'ask-quest', label: 'Demander une quête', category: 'information', minutes: 30, costLabel: '30 min', publicSuspicion: 0, alwaysOffered: true, delegate: 'npc-service-quest', requiresConfirmation: false },
  { id: 'rumor', label: 'Écouter les rumeurs', category: 'information', minutes: 30, costLabel: '30 min', publicSuspicion: 0, alwaysOffered: true, delegate: 'npc-service-rumor', requiresConfirmation: false },
  { id: 'information', label: 'Acheter un renseignement', category: 'information', minutes: 30, costLabel: '30 min + or', publicSuspicion: 0, alwaysOffered: false, delegate: 'npc-service-info', requiresConfirmation: false },
  { id: 'apologize', label: 'S’excuser', category: 'social', minutes: 10, costLabel: '10 min', publicSuspicion: 0, alwaysOffered: false, requiresConfirmation: false, delegate: 'none' },
  { id: 'end', label: 'Terminer la conversation', category: 'system', minutes: 0, costLabel: '', publicSuspicion: 0, alwaysOffered: true, delegate: 'none', requiresConfirmation: false },
];

export function socialActionById(id: string): SocialActionDef | undefined {
  return SOCIAL_ACTIONS.find((action) => action.id === id);
}

/** Sujets de conversation factuels, issus des définitions de PNJ existantes. */
export const DISCUSSION_TOPICS: readonly { id: string; label: string }[] = [
  { id: 'local-news', label: 'Les nouvelles du quartier' },
  { id: 'their-work', label: 'Son travail et ses journées' },
  { id: 'the-city', label: 'La ville et ses factions' },
  { id: 'rumors', label: 'Ce qu’on raconte sur vous' },
];
