# Audit Héros Ultimate V0.4

## HERO-00 · base et références

HEAD inspecté `4fe5008` sur `main`. Référence locale avant changement, 528 tests Vitest réussis sur 53 fichiers. Le fichier `workflow/design/Blessure spirituelle — capacité d’équipement.html` contient l’interface Ultimate V0.4 et le Canvas original dans sa constante `CANVAS`. Les tableaux et l’état interactif extérieur sont des données de démonstration. La version sous `workflow/` n’est pas suivie par Git dans ce checkout. Les fichiers séparés `docs/prototypes/Helliyard-Heros-Ultime-V04.html`, `docs/prototypes/Blessure-spirituelle.html` et `docs/CHANTIER-HEROS.md` sont absents au HEAD.

Sources analogues inspectées dans `workflow/doc technique/` pour `voies.md`, `general_tree.md`, `hybrid.md`, `CLASSES.md` et `Sin.md`, et dans `docs/` pour les documents de livraison et d’intégration. Les noms `GAMELOOP.md`, `GESTION.md` et `ONBOARDING.md` n’ont pas d’équivalent de même nom. Le moteur fournit leurs circuits dans `packages/sim/src/gameLoop.ts`, les systèmes de jour, les commandes d’atelier, le cycle du monde et `apps/api/src/game/onboarding/`.

## Matrice de raccord

| Fonction | État au HEAD | Moteur et fichiers | Commandes et DTO | Interface et tests | Modification |
|---|---|---|---|---|---|
| Identité, statistiques et progression | Existante | `state/types.ts`, `systems/hero.ts`, `domain/stats.ts`, `soul/architecture.ts` | `set-hero`, `allocate-stat`, `heroDto` | Fiche Héros, `gameState.test.ts` | Réorganiser la fiche et afficher PG, PS et jalons. |
| Charge et Blessure | Partielle | `soul/architecture.ts`, `soul/sanctuary.ts` | `soul-action`, `heroDto.soul` | SVG et aperçu frontend, `soul.test.ts` | Partager charge, capacité et devis. Intégrer le Canvas original. |
| Talents généraux | Existante avec verrous | `content/skills.ts`, `systems/hero.ts` | `unlock-skill`, `upgrade-skill`, `equip-skill`, `unequip-skill` | Graphe, liste, `heroProgression.test.ts` | Garder les liens et codes. Aucun coût spirituel validé pour ces talents. |
| Sorts et pouvoirs | Partielle | `content/spells.ts` (11 sorts), `content/soulSpells.ts` (22 sorts d’âme), `soul/powerRules.ts`, `soul/spellbook.ts` | Boutique, rangs et préparations actuels | Catalogue, quartiers, `gameState.test.ts` et `soul.test.ts` | Centraliser les gardes de préparation au Sanctuaire et reprendre les règles d’emplacements existantes. |
| Voies, spécialisations et réinitialisation | Partielle | `content/soul.ts` (48 pouvoirs de voie et 4 hybrides), `soul/progression.ts` | Apprentissage PG/PS et maîtrise | Talents, tests des voies | Exposer la progression réelle. Les 30 spécialisations, liens et dépenses réelles requises pour les remboursements manquent. |
| Hybridations | Partielle | `soul/architecture.ts` | Titre, voies actives et maîtrise | Éligibilité de 4 hybrides, `soul.test.ts` | Préserver le calcul présent et le registre des découvertes. Les classes mères et familles filles complètes manquent. |
| Héritages | Bloquée | Aucun registre canonique identifié | Aucun contrat principal/secondaires | Aucun écran équivalent distinct des signatures | Attendre les définitions de charges, déblocages et contributions. |
| Péchés, pactes et teintes | Partielle | `content/sins.ts`, `sins/engine.ts`, `packages/lust` | Souillure, talents, pardon, services et actes existants | DTO Péchés, `sins.test.ts` | Présenter les effets existants. Un palier de Souillure ne constitue pas un degré de pacte. Le pacte de surcharge appartient à l’architecture. |
| Attaques et Signal | Partielle | `commands/raid.ts`, `dto/battle.ts`, `sim/battleSim.ts` | `shadow-strike`, `cast-spell`, `battle-command` | Interface d’invasion et tests de combat | Présenter les actions existantes et leurs conditions. Les contributions au Signal manquent. |
| Limit Break et duos | Bloquée pour les duos | `sim/battleSim.ts` et `content/monsters.ts` | Limit Break actuel avec jauge partagée par combat | `dto/battle.ts`, tests du simulateur | Les six effets de duo du prototype sont des exemples et la jauge individuelle est absente. Préserver le Limit Break actuel. |
| Sanctuaire | Partielle | `soul/sanctuary.ts`, `raid/start.ts`, `persistence/snapshot.ts` | Assimilation, configuration, presets, rituels | Fiche Héros, `soul.test.ts` | Afficher un devis serveur, conserver coûts, chronologie et interruptions existants. |
| Équipement | Existante | `content/equipment.ts`, `commands/hero.ts` | Équipement existant | Fiche Héros, `gameState.test.ts` | Réutiliser la fiche d’équipement. |
| Transport et production | Existante | `http-server.mjs`, `contracts/rooms.ts`, sauvegardes V1/V2 | HTTP et DTO dérivés | `game-api.js`, CI et Playwright | Ajouter une route de lecture pour le devis et conserver la pipeline existante. |

## Ordre retenu

1. HERO-01 et HERO-08, projection de charge, gardes, devis et confirmation depuis les règles en place.
2. HERO-02, Canvas du prototype, rendu de l’état canonique, aperçu et cycle de vie.
3. HERO-03/04/09, grimoire et navigation de la fiche. Conserver les volets existants qui disposent encore de règles exécutables.
4. HERO-10, tests métier, navigateur, compatibilité des sauvegardes et démarrage.
5. Les données bloquant HERO-05/06/07 et les parties incomplètes de HERO-04 sont recensées dans [HERO-DECISIONS.md](HERO-DECISIONS.md).
