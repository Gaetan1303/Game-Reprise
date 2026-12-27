# Livraison Héros Ultimate V0.4

## HERO-00 · Audit

Le [rapport de raccord](HERO-AUDIT.md) identifie les références utilisées et les catalogues manquants. Les [décisions ouvertes](HERO-DECISIONS.md) distinguent les règles validées des données encore nécessaires.

## HERO-01 et HERO-08 · Charge et Sanctuaire

`soul/architecture.ts` calcule le prix individuel d’une signature après maîtrise. `soul/charge.ts` expose la capacité, la ventilation, la surcharge et le devis. Le moteur et la validation de sauvegarde utilisent le même plafond autorisé. Les sorts et talents conservent leurs emplacements historiques. Aucun coût de démonstration n’est introduit.

`open-sanctuary` ouvre la vue de configuration après le prologue à Helliyard. Les commandes de préparation existantes utilisent cette présence et les gardes de rencontre. La route de consultation `GET /dungeons/demo/hero/architecture` reçoit les signatures du brouillon, calcule charges, durée, raisons et pouvoirs concernés sans changer l’état. Le serveur valide de nouveau à la confirmation et à la fin de l’opération. Le rituel, les presets, l’assimilation, les mutations, les interruptions et les sauvegardes réutilisent leurs circuits historiques.

## HERO-02 · Canvas

`ui/spiritual-wound.js` adapte le dessin du Canvas original aux données du DTO. Les cellules obliques, la fissure, les teintes et les braises conservent le rendu du prototype. Le focus d’une signature affiche son coût et peut demander un devis temporaire. La Cohérence module la fissure. Le composant s’adapte à la résolution, respecte le mouvement réduit et libère son observateur et ses boucles lorsqu’il quitte l’écran.

## HERO-03, HERO-04 et HERO-09 · Fiche du héros

Les huit sections Héros, Attaques et Signal, Magie, Héritages, LUST, Talents, Équipement et Progression sont accessibles. Skills reste disponible depuis la fiche. Le catalogue réutilise les entrées de progression, les états, leurs filtres et les cartes déroulantes. Magie partage le même grimoire. Les quartiers permettent la consultation et l’amélioration avec un accès au Sanctuaire.

Le Sanctuaire propose la réinitialisation individuelle gratuite des talents de voie achetés, avec prévisualisation de la cascade et du remboursement. Elle conserve la maîtrise, l’Éveil, les fragments et les acquis hors de la branche affectée, sans consommer de temps. La réinitialisation et le retrait des pouvoirs du grimoire s’appliquent en une commande. Les graphes généraux et les quatre hybridations existantes sont conservés.

Le volet Attaques et Signal expose la Frappe Ombre et la commande actuelle, dont les actes restent dans la rencontre. Le volet LUST affiche la Souillure, les rangs et le statut des effets connus. Le volet Héritages présente séparément les signatures et le registre des hybridations. Le registre d’héritages proprement dit, les pactes équipables, les teintes et les duos restent bloqués par les données recensées.

## HERO-10 · Stabilisation

Les sauvegardes V1 et V2 conservent leur format et les champs historiques. La pipeline existante exécute les tests enrichis et le build de production. Elle conserve désormais aussi les diagnostics Playwright si un job échoue. Les résultats, scénarios et limites de vérification figurent dans [HERO-TESTS.md](HERO-TESTS.md). Le [README](../README.md) décrit le lancement.

## Points d’entrée par lot

| Lot | Fichiers et contrats principaux |
|---|---|
| HERO-01 | `soul/architecture.ts`, `soul/charge.ts`, `dto/hero.ts`, `persistence/snapshot.ts`, `contracts/hero-architecture.ts` |
| HERO-02 | `ui/spiritual-wound.js`, `styles/profile-user.css`, `main.js` |
| HERO-03 | `commands/hero.ts`, `soul/powerRules.ts`, `dto/heroProgression.ts`, `ui/hero-progression.js`, `contracts/hero-progression.ts` |
| HERO-04 | `soul/powerRules.ts`, `soul/sanctuary.ts`, `dto/heroProgression.ts`, `contracts/actions.ts` |
| HERO-05/06/07 | `ui/hero-ultimate.js`, `commands/raid.ts`, `dto/battle.ts`, `dto/raid.ts`. Les volets réutilisent les systèmes actuels. Les dépendances des nouveaux mécanismes sont dans [HERO-DECISIONS.md](HERO-DECISIONS.md). |
| HERO-08 | `soul/access.ts`, `soul/sanctuary.ts`, `commands/global.ts`, `http-server.mjs`, `game-api.js`, `ui/soul-sheet.js`, `contracts/actions.ts` |
| HERO-09 | `pages/hero.js`, `pages/amenities.js`, `ui/hero-progression.js`, `ui/hero-ultimate.js`, `contracts/rooms.ts` |
| HERO-10 | `soul.test.ts`, `heroProgression.test.ts`, `gameState.test.ts`, `e2e/hero-progression.spec.mjs`, `.github/workflows/ci.yml` |

## Fiche spirituelle

Le serveur envoie la charge par source, les bonus, les réductions, les limites, la réserve et le devis du Sanctuaire. La fiche et le Sanctuaire partagent le rendu. L’onglet [Pactes](PACTS.md) utilise les reçus de la fiche et apparaît à la première offre. Le catalogue de production attend les deux patchs.
