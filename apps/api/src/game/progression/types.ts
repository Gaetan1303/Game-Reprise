/**
 * PROG-02 — Types du moteur commun d'attribution des récompenses de progression.
 * Voir docs/POINTS.md et docs/PROGRESSION-BUDGET.md : aucune création de budget net,
 * chaque attribution s'inscrit dans une enveloppe existante et laisse un reçu persistant.
 */

/** Demande d'attribution émise par une gameloop (combat, gestion, missions, quêtes…). */
export interface ProgressionReward {
  /** Identifiant stable et unique de l'attribution (base de l'idempotence). */
  id: string;
  /** Identifiant du jalon ou de la source dans la gameloop émettrice. */
  sourceId: string;
  /** Catégorie de gameplay émettrice (combat, gestion, missions, quêtes, diplomatie…). */
  sourceType: string;
  /** Enveloppe budgétaire débitée (voir budgets.ts). */
  budgetId: string;
  /** Points généraux (PG) versés au héros. */
  generalPoints: number;
  /** Points de spécialisation (PS) versés, propres à targetPathId. */
  specializationPoints: number;
  statPoints?: number;
  /** Voie de destination des PS, obligatoire dès que specializationPoints > 0. */
  targetPathId?: string;
}

/** Reçu persistant d'une attribution validée. */
export interface RewardRecord {
  id: string;
  sourceId: string;
  sourceType: string;
  budgetId: string;
  generalPoints: number;
  specializationPoints: number;
  statPoints?: number;
  targetPathId: string | null;
  /** Jour du monde au moment de l'attribution. */
  day: number;
}

export interface ProgressionSpend {
  sourceId: string;
  category: 'talent' | 'sin' | 'power' | 'stat';
  generalPoints: number;
  specializationPoints: number;
  statPoints: number;
  targetPathId: string | null;
  day: number;
}

export interface ExperienceRecord {
  id: string;
  sourceType: string;
  amount: number;
  day: number;
}

/**
 * Registre persistant des attributions, stocké dans GameState.progression.
 * `granted` porte l'idempotence (id → jour) sur l'intégralité de l'historique ;
 * `recent` est un journal borné destiné à l'affichage (page Progression, PROG-09).
 */
export interface ProgressionLedger {
  granted: Record<string, number>;
  recent: RewardRecord[];
  /** Historique disponible complet depuis l'introduction de ce champ. */
  records?: RewardRecord[];
  totalGeneral: number;
  totalSpecialization: number;
  /**
   * Total versé par enveloppe ; clé = identifiant d'enveloppe, ou
   * `enveloppe#voie` pour une enveloppe par voie. Source de vérité des plafonds.
   */
  budgetSpent: Record<string, number>;
  /** Dépenses nettes par acquisition ; un montant négatif représente un remboursement. */
  spending?: ProgressionSpend[];
  experience?: ExperienceRecord[];
}

/** Résultat d'une demande d'attribution ; un refus ne mute jamais l'état. */
export interface GrantOutcome {
  granted: boolean;
  /** Motif de refus lisible (idempotence, budget inconnu, plafond dépassé…). */
  reason: string | null;
  record: RewardRecord | null;
}
