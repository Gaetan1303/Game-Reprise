# POINTS.md — Économie de points du héros

*Référence du chantier progression. Chiffres vérifiés dans le code et le registre de tests au commit `50e5932`
(`apps/api/src/game/soul/progressionBudget.test.ts` fait foi sur les totaux).*

## 1. Définitions

| Point | Stocké dans | Usage | Convertible ? |
|---|---|---|---|
| **PG** (points généraux) | `player.skillPoints` | talents des 3 arbres généraux, pouvoirs de voie (rangs II–V, côté PG), talents des 7 péchés, croisements de péchés | **non** |
| **PS** (points de spécialisation, propres à une voie) | `soul.specialization[pathId]` | pouvoirs de la voie (rangs II–V, côté PS), avec le seuil de maîtrise correspondant | **non**, et **non transférable d'une voie à l'autre** |
| Points de caractéristiques | `player.statPoints` | vigueur/arcane/social | hors périmètre du chantier |
| Souillure | `sins.taint` | paliers de péché (coût de progression, pas une monnaie de dépense) | non |
| Cohérence | `player.coherence` | pactes LUST, actes coûteux | non |

L'expérience de voie (maîtrise) n'est **pas** une monnaie : c'est la jauge qui, en franchissant 10 seuils,
verse 25 PS dans la voie concernée (seuils en ligne dans `soul/architecture.ts` `gainMastery`, architecture.ts:93).

## 2. Sources réelles en vigueur

### PG

| Source | Montant | Condition | Ancrage |
|---|---|---|---|
| Montée de niveau | 2 PG/niveau, jusqu'au plafond `10 + 10 × chapitre` | XP héros (captures, entraînement de garde) | `systems/hero.ts:225` |
| Paliers de Souillure (I, II, III) | 2 PG par palier et par péché, soit **42 PG** au total (7 péchés × 3 × 2) | palier franchi, **une seule fois** (`palierReached`), plafond **12 points de Souillure/jour** | `sins/engine.ts:140` |

**Total PG en vigueur : 140** (98 des niveaux 1→50 + 42 des paliers).

### PS

| Source | Montant | Condition | Ancrage |
|---|---|---|---|
| Seuils de maîtrise de la voie | 10 seuils (100…2500) versant 2+1+3+2+4+2+2+5+2+2 = **25 PS** dans la voie | contextes de jeu (5–20 maîtrise/action) | `soul/architecture.ts:93` |

**Total PS en vigueur : 25 par voie × 8 voies = 200.**

### Sources déclarées, non actives (budget futur)

`packages/content/src/sins.ts` : `SIN_QUEST_IV_PG_REWARD` ×7 = 28, `SIN_CROWN_PG_REWARD` ×7 = 21,
`SIN_CROSSOVER_PG_REWARD` ×4 = 4 — **53 PG** derrière des feature flags, non reliés à des jalons jouables.
Ces enveloppes restent **réservées au contenu de péchés** tant qu'aucun arbitrage ne les re-loge.

## 3. Dépenses possibles

| Dépense | Monnaie | Détail |
|---|---|---|
| Talents généraux (achat + rangs) | PG | 66 talents ouvrables sur 123 (testé), `rankCostOf` via `TIER_RANK_COSTS`, plafond 3 rangs — coût total **234 PG** |
| Pouvoirs de voie, côté PG | PG | rangs II–V : II 1, III 2, IV 2, V 3 → **8 PG × 8 voies = 60 PG** (testé, + seuils de maîtrise 100/300/700/1500) |
| Pouvoirs de voie, côté PS | PS de la voie | rangs II–V par pouvoir : **76 PS au total** (testé : totals {pg:60, ps:76} sur 52 pouvoirs) |
| Talents de péchés | PG | talents `sin-learn` (rang unique), enveloppe ouverte courante **16 PG** |
| Croisements de péchés | PG | 4 croisements → 4 PG (feature flag) |

Détail complet et chiffrage par arbre : `PROGRESSION-BUDGET.md`.

## 4. Règles d'intégrité (déjà en vigueur)

1. Un palier de péché ne verse ses PG qu'**une fois** ; recharger ou revisiter ne redonne rien.
2. Les bonus d'héritage sont accordés **une seule fois** ; re-choisir une origine rembourse l'ancien bonus
   avant d'appliquer le nouveau (`global.ts:396-410`).
3. Le Sanctuaire rembourse **exactement** le prix payé (PG + PS) ; un reset ne crée jamais de points.
4. Les PS sont **verrouillés à la voie** ; aucun échange PG↔PS ni entre voies.
5. Le plafond de niveau borne les PG de niveaux ; l'XP excédentaire est conservée sans PG additionnels.
6. Tout achat refusé ne mute rien (validation avant transaction).

## 5. Ce que le chantier ajoute (PROG-02+)

Un **moteur commun d'attribution** (`ProgressionReward` : `generalPoints`, `specializationPoints`,
`targetPathId`, `budgetId`) avec **registre persistant des attributions** (reçus idempotents par `id` stable,
horodatage monde, état de validation) remplacera les crédits directs dispersés. Les sources existantes
(niveau, paliers) seront amorcées dans le registre de façon déterministe ; les nouvelles sources de jalons
(missions, économie, craft, diplomatie, exploration) passeront par lui et **remplaceront des enveloppes
existantes** — aucune création de budget net.


## Mise à jour P0 — registre commun

Les gains de niveau, les paliers de Souillure et les seuils de maîtrise passent maintenant par le moteur de récompenses. Les points de caractéristiques issus d'un niveau figurent aussi sur son reçu. Le registre de dépenses conserve la catégorie, le coût, la voie et le jour, y compris les remboursements.

Les budgets de création restent de 10 points de statistiques à répartir, avec un plafond de 18 avant les bonus d'héritage. Chaque héritage ajoute cinq points permanents et une affinité selon heritageBonuses. Le héros commence au niveau 1, avec zéro PG et zéro PS. La règle du pouvoir supplémentaire au Premier Éveil doit être conciliée avec les deux pouvoirs de rang I déjà accessibles automatiquement.

Voir PROGRESSION_AUDIT.md, PROGRESSION_V1.md et PROGRESSION_ECONOMY.md pour le chantier actuel.
