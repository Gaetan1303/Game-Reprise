import type { NpcServiceId } from './npcs.js';
import { NPC_PERK_TUNING } from './npcPerks.js';

/**
 * Registre unique des services PNJ : libellés, durées et coûts vivent ici et
 * nulle part ailleurs (l'API et le frontend lisent le DTO, jamais des constantes
 * en dur). Les services conquis (perks) tirent leur durée de NPC_PERK_TUNING ;
 * leur libellé dynamique (prix, ristourne) reste calculé par le DTO.
 */
export interface NpcServiceDef {
  readonly id: NpcServiceId;
  readonly label: string;
  /** Minutes consommées par l'exécution du service. */
  readonly minutes: number;
  /** Coût fixe en or, s'il existe. */
  readonly costGold?: number;
}

export const NPC_SERVICE_REGISTRY: Readonly<Record<NpcServiceId, NpcServiceDef>> = Object.freeze({
  'guard-duty': { id: 'guard-duty', label: 'Consulter la cheffe de la garde', minutes: 30 },
  'arcane-consultation': { id: 'arcane-consultation', label: 'Consulter Olga', minutes: 30 },
  'black-market-spells': { id: 'black-market-spells', label: 'Voir les sorts au noir', minutes: 30 },
  'sell-information': { id: 'sell-information', label: 'Acheter un renseignement', minutes: 30, costGold: 10 },
  espionage: { id: 'espionage', label: 'Lancer une opération d’espionnage', minutes: 30 },
  'knight-briefing': { id: 'knight-briefing', label: 'Briefing des chevaliers', minutes: 30 },
  pray: { id: 'pray', label: 'Prier', minutes: 30 },
  purify: { id: 'purify', label: 'Purification', minutes: 60 },
  quest: { id: 'quest', label: 'Demander une quête', minutes: 30 },
  rumor: { id: 'rumor', label: 'Écouter les rumeurs', minutes: 30 },
  serve: { id: 'serve', label: 'Servir au comptoir', minutes: 30 },
  manage: { id: 'manage', label: 'Gérer la taverne', minutes: 30 },
  'debt-quest': { id: 'debt-quest', label: 'Suivre la dette de Tsunade', minutes: 30 },
  chat: { id: 'chat', label: 'Parler à la villageoise', minutes: 30 },
  'sleep-over': {
    id: 'sleep-over',
    label: 'Dormir sur place',
    minutes: NPC_PERK_TUNING.sleep.minutes,
  },
  'guard-training': {
    id: 'guard-training',
    label: 'Entraînement avec la garde',
    minutes: NPC_PERK_TUNING.guards.trainingMinutes,
  },
  'alter-reports': {
    id: 'alter-reports',
    label: 'Modifier les rapports',
    minutes: NPC_PERK_TUNING.guards.reportsMinutes,
  },
  'influence-surroundings': {
    id: 'influence-surroundings',
    label: 'Influencer les alentours',
    minutes: NPC_PERK_TUNING.guards.influenceMinutes,
  },
  'private-office': {
    id: 'private-office',
    label: 'Entrer dans le bureau privé',
    minutes: NPC_PERK_TUNING.guild.officeMinutes,
  },
});

export function npcServiceDef(service: NpcServiceId): NpcServiceDef {
  return NPC_SERVICE_REGISTRY[service];
}

/** Durée générique d'un service (purification historique : 60 min, sinon 30). */
export function npcServiceMinutes(service: NpcServiceId): number {
  return NPC_SERVICE_REGISTRY[service]?.minutes ?? 30;
}
