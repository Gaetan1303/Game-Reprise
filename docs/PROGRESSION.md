# PROGRESSION — registre PG / PS (PROG-01)

Livrable de **PROG-01** du STORYBOARD (§4, CORE-04). Il décrit ce que le code accorde **réellement**
aujourd'hui en points généraux (PG) et en points de spécialisation (PS). Il ne propose aucune
nouvelle récompense : PROG-02 (service commun de récompenses et reçus) doit précéder toute nouvelle
attribution.

Les chiffres sont ancrés par `apps/api/src/game/soul/progressionBudget.test.ts` : si un budget change,
ce test échoue et ce registre doit être mis à jour.

Base : `main` au commit `243bbca` (corruption, PNJ conquis et Souillure de corruption inclus). Périmètre : code serveur
(`apps/api`, `packages/content`). Les repères historiques du STORYBOARD (339/365, 36/36, 24/12,
248/556) **ne sont pas retrouvés dans le code** et restent à réconcilier avec GAMELOOP/SOVEREIGNTY.

## 1. Définitions

| Point | Champ | Rôle |
|---|---|---|
| PG | `player.skillPoints` | Talents généraux, rangs de pouvoirs de voie, talents de péché, croisements |
| PS | `player.soul.specialization[voie]` | Rangs de pouvoirs de la voie concernée (un solde par voie) |
| Points de caractéristiques | `player.statPoints` | Hors périmètre PG/PS (2 par niveau) |

## 2. Sources de PG accordées aujourd'hui

| Source | Montant | Garde anti-doublon | Plafond |
|---|---|---|---|
| Montée de niveau (`addPlayerExperience`) | 2 PG par niveau | le niveau ne redescend pas | niveau 20 / 30 / 40 / 50 selon le chapitre 1 à 4 (`10 + 10 × chapitre`) : **98 PG** de 1 à 50 |
| Paliers de Souillure I–III (`grantTaint`) | 2 PG par palier | `palierReached` par péché | 7 péchés × 6 = **42 PG** |
| Remboursements (Sanctuaire, migration) | rend le prix payé | — | neutre (pas une source nette) |

**Total atteignable aujourd'hui : 98 + 42 = 140 PG.**

### Corruption → Souillure (n'ajoute aucun PG)

Les actes de corruption du héros alimentent la Souillure des péchés (`CORRUPTION_TAINT`,
`packages/content/src/corruptionSins.ts`) : graine de chaos (Orgueil +3), corruption du clergé
(Luxure +4), nuit partagée avec l'aubergiste (Luxure +2), influence sur la garde (Orgueil +2) et
les choix d'events qui nourrissent la corruption (+2, péché selon l'acte). Ils passent par
`grantTaint` : attribution unique par acte, plafond de 12 par jour tous péchés confondus, PG de palier
versés une seule fois. Le plafond de 42 PG de péchés n'est donc pas dépassé, quel que soit le nombre
d'actes (vérifié par `sins/corruption.test.ts`). L'autonomie des PNJ (messe noire, contrebande) ne
donne jamais de Souillure.
Point initial du héros : `skillPoints: 0` à la création.

### Récompenses déclarées mais jamais accordées (53 PG)

`packages/content/src/sins.ts` déclare, et aucun code serveur n'accorde :

| Constante | Valeur | Occurrences | Total déclaré |
|---|---|---|---|
| `SIN_QUEST_IV_PG_REWARD` | 4 | 7 péchés | 28 |
| `SIN_CROWN_PG_REWARD` | 3 | 7 péchés | 21 |
| `SIN_CROSSOVER_PG_REWARD` | 1 | 4 croisements | 4 |

Ce contenu est encore verrouillé par feature flag (croisements : tous « Coming soon » ; talents de
couronne : tous derrière un flag). Ce n'est donc pas une perte de points mais un budget futur. Le test
`sins.test.ts` attend un total conceptuel de 95 PG (42 + 53) : ne pas le confondre avec les 42 PG réels.

## 3. Sources de PS accordées aujourd'hui

**Une seule source : la maîtrise de voie** (`gainMastery`, `soul/architecture.ts`).

| Seuil de maîtrise | 100 | 200 | 300 | 450 | 700 | 950 | 1200 | 1500 | 2000 | 2500 |
|---|---|---|---|---|---|---|---|---|---|---|
| PS accordés | 2 | 1 | 3 | 2 | 4 | 2 | 2 | 5 | 2 | 2 |

- **25 PS par voie**, 8 voies : **200 PS** au maximum, chaque seuil une seule fois (`before < seuil <= after`).
- Maîtrise gagnée par les contextes de jeu (`soul/context.ts` : infiltration, résonance, etc.), 5 à 20 par action.
- **Aucun « PS de chapitre » n'existe dans le code** (le STORYBOARD cite 36/36 : à arbitrer).
- Les PS ne sont dépensables que dans leur voie ; un remboursement de Sanctuaire rend PG + PS exacts.

## 4. Capacité de dépense

| Puits | PG | PS | Remarque |
|---|---|---|---|
| Talents généraux (66) | 234 | — | rangs selon `TIER_RANK_COSTS` |
| Pouvoirs de voie rangs II à V (36 pouvoirs) | 60 | 76 | rang II 1/1, III 2/2, IV 2/3, V 3/5 |
| Talents de péché (42) | 84 | — | dont **16 PG seulement ouverts** (8 talents), le reste est derrière un flag |
| Croisements de péché (4) | 8 | — | 2 PG chacun, tous verrouillés |
| **Total théorique** | **386** | **76** | |

Lecture : 140 PG obtenables pour 386 PG dépensables ; 200 PS obtenables pour 76 PS dépensables. Les PS
sont donc abondants, les PG rares : les choix de PG sont la vraie contrainte du build.

## 5. Progression répétable distincte (hors PG/PS)

| Source | Effet | Garde-fous |
|---|---|---|
| Capture de raiders (`commands/capture.ts`) | XP du héros | plafond de niveau du chapitre |
| Entraînement avec la garde (`npc/perks.ts`, `guard-training`) | XP du héros (20 + 4 × niveau en amour, 30 + 6 × niveau si brisée) | une fois par jour et par PNJ, nécessite la PNJ conquise, plafond de niveau |

L'XP excédentaire ne produit pas de PG au-delà du plafond de niveau (vérifié par test). Aucune des
nouvelles fonctions corruption/PNJ n'accorde de PG ni de PS directement.

## 6. Constats et suite

1. **Pas de reçu de récompense.** Les PG de palier et de niveau sont idempotents par état (`palierReached`,
   niveau), mais sans provenance ni historique : impossible d'afficher « points acquis, dépensés, réservés
   et pourquoi » (PROG-06). `soul.receipts` ne stocke que les empreintes de commandes (64 max).
2. **Budget futur non relié.** 53 PG déclarés pour du contenu verrouillé : à rattacher à des jalons avec
   identifiant stable lors de PROG-02, ou à retirer du budget conceptuel.
3. **Aucun jalon PG/PS sur les boucles non combattantes.** Seuls le niveau (XP de captures et
   d'entraînement), la Souillure et la maîtrise de voie alimentent les points : rien n'est rattaché à
   l'économie, au craft ni à la diplomatie. La campagne sans combat (PROG-05) n'est pas soutenue par le
   budget actuel.
4. **Ne pas additionner** les repères du STORYBOARD avec ce registre avant réconciliation de périmètre.

Prochaines étapes : PROG-02 (service commun + reçus persistants, migration sans gain rétroactif), puis
raccords PROG-03 à 05 avec les jalons de missions, infiltration, économie et diplomatie.
