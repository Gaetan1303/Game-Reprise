# Validation Héros Ultimate V0.4

| Vérification locale | Résultat |
|---|---|
| Vitest avant modification | 528 tests sur 53 fichiers |
| Vitest après intégration | 530 tests sur 53 fichiers, tous réussis |
| TypeScript racine et projet API | Réussis |
| ESLint | Réussi sur `src`, `apps` et `packages` |
| Compilation et staging de production | Réussis |
| Playwright sur Chrome avec le serveur de production | 2 scénarios réussis |

## Scénarios vérifiés

| Périmètre | Couverture |
|---|---|
| HERO-01 · Charge | Capacité au plafond exact, déduplication, refus au-delà du plafond, surcharge temporaire, indépendance de la Cohérence, devis sans mutation, nouvelle charge après commande. |
| HERO-02 · Canvas | Aperçu au survol et au focus clavier, aperçu rouge en cas de dépassement, dimension du Canvas, changement de configuration, restauration après rechargement, mouvement réduit et arrêt de la boucle au démontage. |
| HERO-03/04 · Skills, magie et talents | Acquisition distincte de l’équipement, prérequis, préparation classique et spirituelle réservée au Sanctuaire, éligibilité des hybrides et retrait des pouvoirs incompatibles, dépenses et remboursement PG/PS, retrait des rangs dépendants et conservation de la maîtrise. |
| HERO-08 · Sanctuaire et sauvegardes | Prévisualisation, refus sans mutation partielle, durée suivant la modification, rejet si la surcharge expire avant la fin. Les tests existants de sauvegarde, reprise d’opération et compatibilité restent exécutés. |
| HERO-09 · Navigation | Huit onglets, recherche et filtres, graphe des talents, actions réelles, erreur métier sur une version périmée, rechargement et largeur de 430 px. Aucun événement `pageerror` pendant le scénario. |
| HERO-10 · Production | Lancement de l’API compilée avec `--play`, réponse de santé, contrôle du type WebP du portrait servi, accès par Chrome et passage du menu à l’identité pendant l’onboarding. |

## Régressions corrigées pendant le chantier

Les anciens scénarios de préparation depuis la fiche Héros et les quartiers ont été mis à jour pour vérifier le refus et effectuer ensuite la même action au Sanctuaire. La prévisualisation d’une signature inactive transmettait un élément sans catégorie à l’infobulle du Canvas. L’ajout de la catégorie a corrigé l’exception détectée par Playwright.

## Couverture restante

Les tests d’ultimes communs, d’héritages, de pactes et de teintes, de Signal composite et de duos dépendent des catalogues et règles listés dans [HERO-DECISIONS.md](HERO-DECISIONS.md). La validation navigateur a utilisé Chrome. L’exécution GitHub Actions et la publication de l’artefact restent à vérifier à distance.

## Pactes et Résonance

Exécuter `pnpm test resonance.test soul-sheet.test`. Les définitions locales aux tests vérifient les transactions, le coût PNJ réduit, les trois degrés, la rupture, les talents, le rechargement et l’émission de la commande depuis la fiche. Ces tests ne certifient aucun des six pactes ni la couverture R01–R24.
