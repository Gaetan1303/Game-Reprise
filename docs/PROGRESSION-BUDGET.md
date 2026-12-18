# PROGRESSION-BUDGET.md — Réconciliation des budgets de progression

*Références chiffrées vérifiées dans le code au commit `50e5932`. Les repères « historiques » viennent des
cahiers des charges (GAMELOOP V0.4, STORYBOARD, arbres) et sont externes au dépôt : ils sont réconciliés ici,
pas injectés dans le code.*

## 1. Tableau de réconciliation PG

| Ligne | Autorisé (référence) | Implémenté (code) | Réellement accessible | Écart / commentaire |
|---|---|---|---|---|
| Niveaux du héros | 98 (plafond 50, 2 PG/niv.) | 98 | 98 | OK |
| Paliers de Souillure | 42 (7×3×2) | 42 | 42 (plafond 12/jour) | OK, idempotent |
| Quêtes de péchés IV | 28 | déclaré, verrouillé | 0 | réservé — jalons à rattacher |
| Couronnes de péchés | 21 | déclaré, verrouillé | 0 | réservé |
| Croisements de péchés | 4 | 4 (feature flag) | 4 | OK |
| **Total PG** | **193** | **144 actifs + 49 réservés** | **144** | référence 339/365 **introuvable** dans le code : correspond à un ancien périmètre d'arbres non retenu |
| « 81 PG libres + 14 économie des péchés » (GAMELOOP V0.4) | 95 | — | — | **incohérent** avec l'existant (144+49) ; coïncide seulement avec le total conceptuel 95 attendu par `sins.test.ts` (42+53). À considérer comme obsolète |
| « 36/36 PS de chapitre » (STORYBOARD) | 36 | 0 | 0 | **source absente du code** — arbitrage requis (créer la source ou retirer la référence) |
| « 24/12 défis avancés » (STORYBOARD) | 24 | 0 | 0 | source absente — arbitrage requis |

## 2. Tableau de réconciliation PS

| Ligne | Autorisé | Implémenté | Accessible | Commentaire |
|---|---|---|---|---|
| Seuils de maîtrise | 25/voie × 8 | 200 | 200 (5 par palier… détail : 10 seuils → 25 PS) | OK |
| Chapitres | 36 | 0 | 0 | voir PG, ligne « 36/36 » |
| **Total PS** | **236** | **200** | **200** | source unique : maîtrise (25×8) ; le surplus au-delà du coût 76 est sans effet de dépense |

Plafond PS **utile** : 76/voie de dépense (II 1, III 2, IV 2, V 3) + condition de seuil de maîtrise ;
les 25 PS/voie couvrent donc largement le coût des pouvoirs (le surplus est normal : la maîtrise continue
au-delà du dernier seuil sans récompense).

## 3. Coût total des arbres (dépensable aujourd'hui)

| Poste | Coût | Monnaie | Notes |
|---|---|---|---|
| Talents généraux (66 ouvrables × rangs) | 234 | PG | `packages/content/src/skills.ts`, coûts `rankCostOf` (testé : 66 talents → 234 PG) |
| Pouvoirs de voie — côté PG | 60 | PG | 52 pouvoirs, 8 voies × 8 PG (rangs II–V) — testé (totals {pg:60, ps:76}) |
| Pouvoirs de voie — côté PS | 76 | PS | coût total testé {pg:60, ps:76} ; voir §2 |
| Talents de péchés | 16 | PG | 42 talents au total (84 PG) dont 8 ouverts (16 PG) — testé |
| Croisements | 4 | PG | |
| **Total dépensable** | **318 PG / 76 PS** | | |

## 4. Comparaison avec les références « maîtrise »

| Référence historique | Valeur | Lecture au prisme du code |
|---|---|---|
| 556 points pour maîtrise totale | 556 | ≈ 318 PG dépensables + 200 PS + 38 PG réservés péchés ≈ **556** : la référence reste cohérente **si** les 49–53 PG réservés sont un jour ouverts et si les talents de péchés complètent leur enveloppe |
| 248/556 progression typique | 248 | ≈ 45 % de l.arbre : atteignable avec 144 PG + 76 PS sans contenu verrouillé |
| 339/556 contenu total envisagé | 339 | nécessite l'ouverture des enveloppes réservées |
| 339/365 plafond libre | 365 | **aucun équivalent code** — ancien périmètre d'arbres abandonné ; à retirer des références |

## 5. Sources manquantes / redondantes

**Manquantes (trous)** : aucune source PG/PS pour missions, économie, craft, diplomatie, exploration, histoire
(détail : `AUDIT-PROGRESSION.md` §4) ; pas de PS de chapitre.

**Redondantes** : aucune. Toutes les sources actives sont uniques et idempotentes ; aucun doublon de système.

**Règle de gestion** : toute nouvelle source de jalon doit **remplacer une enveloppe existante**. Candidats
d'enveloppes : les 49 PG réservés de péchés (28+21) si l'arbitrage décide de re-loger une partie en jalons
non combattants — sinon, les nouvelles sources restent à coût nul (réorientation de budgets déjà comptés)
et le tableau ci-dessus est mis à jour à chaque lot.

## 6. Décisions d'arbitrage en attente (bloquantes pour PROG-07)

1. **Ouvrir ou non les 49 PG réservés** de péchés (quêtes IV + couronnes) et sous quelle forme de jalons.
2. **PS de chapitre 36/36** : créer la source, ou retirer la référence du cahier des charges.
3. **Défis avancés 24/12** : idem.
4. **Repères 339/365 et 81+14** : à considérer comme obsolètes (aucun ancrage code, contradictoires avec
   l'existant) — validation attendue avant de les retirer de la documentation de référence.
