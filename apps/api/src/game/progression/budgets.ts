/**
 * PROG-02 — Catalogue déclaratif des enveloppes budgétaires de progression.
 * Chiffres ancrés par docs/PROGRESSION-BUDGET.md et apps/api/src/game/soul/progressionBudget.test.ts.
 * Aucune nouvelle enveloppe sans arbitrage : toute source de jalon future (PROG-07) devra
 * remplacer une enveloppe existante, pas en créer une.
 */

export type BudgetCurrency = 'pg' | 'ps';

export interface BudgetEnvelope {
  id: string;
  currency: BudgetCurrency;
  /** Plafond total de l'enveloppe (par voie pour une enveloppe `perPath`). */
  cap: number;
  /** Pour une enveloppe PS : le plafond s'applique indépendamment à chaque voie. */
  perPath: boolean;
  description: string;
}

export const BUDGET_ENVELOPES: readonly BudgetEnvelope[] = [
  {
    id: 'hero.levels',
    currency: 'pg',
    cap: 98,
    perPath: false,
    description: 'PG des montées de niveau du héros (2 par niveau, plafond 50).',
  },
  {
    id: 'sins.taint-paliers',
    currency: 'pg',
    cap: 42,
    perPath: false,
    description: 'PG des paliers de Souillure (2 par palier, 7 péchés × 3 paliers).',
  },
  {
    id: 'sins.crossovers',
    currency: 'pg',
    cap: 4,
    perPath: false,
    description: 'PG des croisements de péchés (feature flag).',
  },
  {
    id: 'sins.reserved',
    currency: 'pg',
    cap: 53,
    perPath: false,
    description: 'PG réservés du contenu de péchés verrouillé (quêtes IV 28 + couronnes 21 + croisements futurs 4).',
  },
  {
    id: 'mastery',
    currency: 'ps',
    cap: 25,
    perPath: true,
    description: 'PS de maîtrise de voie : 25 PS par voie, versés aux 10 seuils (100…2500).',
  },
] as const;

const ENVELOPE_BY_ID = new Map(BUDGET_ENVELOPES.map((envelope) => [envelope.id, envelope]));

export function budgetEnvelopeById(id: string): BudgetEnvelope | null {
  return ENVELOPE_BY_ID.get(id) ?? null;
}
