# Rapport de livraison Skills et Talents

## A. Résumé exécutif

Les onglets Skills et Talents sont intégrés dans la fiche Héros. Le parcours de production a été exécuté dans un navigateur sur le build local. L’API valide les investissements et renvoie la progression actualisée. Les sauvegardes utilisent toujours leur format existant.

## B. Fonctionnalités livrées

- Skills affiche cinq familles, les origines, la préparation, les effets constatés, la recherche, les filtres et les actions autorisées. Les sorts classiques suivent les conditions de la boutique et des quartiers. Le lancement d’un sort reste dans la rencontre.
- Talents affiche les arbres généraux, les voies spirituelles, les hybridations et les Péchés, avec graphe, liste et prérequis. Les voies sans prérequis individuels fournissent une liste et des conditions de voie. La navigation offre un passage direct de la fiche Skills vers le talent.
- Les acquisitions et améliorations passent par les commandes historiques. L’équipement et les préparations sont persistants. Les rangs réellement actifs, les effets de catalogue partiels et les verrous de fonctionnalités sont affichés.
- Les statistiques du héros montrent la valeur effective et les sources disponibles. Essence, Esprit et Transfuge apparaissent dans la section Affinités.

## C. Modifications techniques

| Package ou dossier | Changements |
|---|---|
| `packages/contracts` | `hero-progression.ts`, export public, ajout optionnel à `rooms.ts`, déclaration de `soul-action`. |
| `apps/api` | `dto/heroProgression.ts` et projection de fiche. Prérequis structurés partagés avec les règles des talents généraux, des voies et des Péchés. Contrôle de version des mutations depuis la projection. |
| `apps/web` | `pages/hero.js`, onglets stables, `ui/hero-progression.js`, `ui/talent-graph.js`, styles, reprise du focus et commandes communes. Les panneaux spirituels redondants cèdent la place aux vues Skills et Talents. |
| Production | Compilation dans `apps/api/tsconfig.build.json`, assemblage dans `apps/api/stage-production.mjs`, serveur statique dans `apps/web/serve.mjs`, extension de `.github/workflows/ci.yml`. |
| Tests | `heroProgression.test.ts`, `talent-graph.test.js`, parcours Playwright avec lancement de processus isolés et sauvegarde synthétique. |

Commandes intégrées et contrat détaillés dans [SKILLS-TALENTS.md](SKILLS-TALENTS.md).

## D. Traçabilité métier

L’inventaire contient **175 identifiants**. **54** ont des effets raccordés, **13** ont des effets partiels et **108** sont déclarés uniquement. Les 175 entrées sont présentables dans les vues selon la découverte des offres au noir. **135** identifiants sont sans mention littérale dans un test. Ce nombre ne mesure pas la couverture des tests génériques par système. Les matrices par identifiant, les consommateurs et les limites sont dans [AUDIT-SKILLS-TALENTS.md](AUDIT-SKILLS-TALENTS.md).

## E. Tests

| Commande | Résultat |
|---|---|
| `pnpm run typecheck` | Réussi. |
| `pnpm run lint` | Réussi, frontières de packages comprises. |
| `pnpm test --reporter=dot` | 528 tests réussis après le raccordement des nouveaux portraits. Les deux assertions qui dépendaient des médias locaux ont été adaptées. Le test Spank fixe la variante utilisée et celui de la Villageoise vérifie le portrait après restauration. |
| `pnpm test --root build/verify-tracked apps/api/src/gameState.test.ts apps/api/src/game/world/world.test.ts -t 'returns stolen raider mana\|découvre une habitante'` | 2 réussites dans une copie isolée avec les dossiers d’images suivis par Git. Les 101 autres cas de ces deux fichiers étaient filtrés. |
| `GAME_REPRISE_BROWSER=chrome pnpm test:e2e` | 2 réussites. Achat, préparation, persistance, version obsolète, clavier, filtres, graphe et absence de débordement à 430 px. Aucun échec des requêtes API du parcours, hors refus HTTP 400 attendu. Aucune exception JavaScript de page. |

La vérification E2E couvre l’entrée dans l’onboarding et un parcours Héros sur un état créé dans un processus isolé. Elle ne constitue pas un test navigateur exhaustif de chacun des 175 effets. Les captures Skills, Talents et Talents mobile sont produites dans `test-results/`.

## F. Production

Le build et l’installation de production ont préparé la version jouable locale. Playwright démarre l’API compilée et l’interface via le même processus depuis `build/`. Le lanceur Windows `Jouer.cmd` ouvre ce serveur dans le navigateur. L’assemblage local a signalé 23 médias suivis absents du dossier de travail. Le workflow exige leur présence sur un checkout CI et publie le dossier jouable après les validations. L’exécution distante du workflow GitHub reste à vérifier. La procédure de lancement est dans [README](../README.md#installer-et-lancer-le-jeu).

## G. Compatibilité CHANTIER-HEROS

L’ajout de contrat est limité à la projection des vues et au champ de version facultatif pour les actions historiques concernées. Le graphe représente les liens du moteur. Les cardinalités des signatures et des pactes, les affinités, le bouton Commande en combat, l’équipement et la sauvegarde restent régis par les systèmes en place.

Les règles exécutables pour les réinitialisations de talents et de voies sont absentes du HEAD. Les nouvelles règles de Signal, les réglages d’héritage, les budgets d’équipement et les propositions de l’arbre spirituel étendu nécessitent leur chantier de conception. Les documents CHANTIER-HEROS de référence sont absents de la copie inspectée.

## H. Limites et prochaines étapes

Les effets incomplets sont recensés pour arbitrage dans l’audit. Certains pouvoirs spirituels utilisent un effet de combat générique ou un résultat en ville plus simple que leur libellé de conception. Les talents bloqués et les croisements des Péchés exigent leurs systèmes consommateurs pour devenir achetables. Les ports locaux de l’API et de l’interface doivent être libres pour la recette Playwright.
