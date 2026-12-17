# Prologue V0.4 — Rapport d’implémentation

## Lot 0 — Référence

HEAD `d8ba2fc282496933bed1b3dd845f6be8da447347`, arbre propre. Références lues dans `workflow/tuto/` (PROLOGUE, TUTORIEL, DIALOGUES-TUTORIEL). Les anciennes scènes restent disponibles pour les sauvegardes historiques.

| Domaine | Code existant |
|---|---|
| Narration | `packages/content/src/narrative.ts`, `game/systems/narrative.ts`, `game/commands/global.ts` |
| Dialogue social VN | `packages/contracts/src/dialogue.ts`, `game/dialogue/{engine,dto,state}.ts`, `pages/dialogue.js` |
| Onboarding | `game/onboarding/{state,heritage}.ts`, `pages/starter.js`, `game-api.js` |
| Héros | `game/systems/hero.ts`, `game/dto/hero.ts`, `game/soul/architecture.ts`, `hero-progression.js`, `spiritual-wound.js` |
| Défenses | `game/state/{factory,rooms,definitions}.ts`, `game/commands/rooms.ts`, `game/dto/rooms.ts` |
| Raid et temps | `game/raid/{start,raiders}.ts`, `game/systems/{endDay,daySystem}.ts`, `packages/sim/src/raidSim.ts` |
| Identités et quêtes | `game/systems/characterCatalog.ts`, `game/persistence/characterRegistry.ts`, `game/world/`, `game/city/` |
| Sauvegarde | `game/persistence/{save,snapshot,migrations}.ts` |

Le DTO narratif historique est distinct du DTO social `DialogueDto`, dont les relations, témoins et actions sont requis par les consommateurs urbains. Le catalogue des huit voies est présent. La distinction origine narrative/héritage n’est pas encore modélisée séparément. Le budget existant est de 10 points, bonus +5 (2/2/1), une affinité. Les salles possèdent des états bâtis/non bâtis ; le moteur de raid modélise le vol et les captures, aucune destruction terminale du Nexus n’a été identifiée. L’initialisation historique contient deux résidentes et trois étages bâtis. Les coûts sont définis par TRAP_COSTS/MONSTER_COSTS. Les scènes historiques s’activent après le choix de voie et peuvent exposer les flags. Le skip historique n’assure pas les prérequis, et la création précède le raid.

### Vérifications initiales

- `pnpm typecheck` : réussite.
- `pnpm lint` : réussite.
- `pnpm test` : 553 réussites / 34 échecs, 58 fichiers réussis / 3 échoués (gameState, soul, atomicity).
- `pnpm build` : compilation réussie, staging interrompu par accès refusé au verrou du cache pnpm.

### Plan

1. Étendre le catalogue et ses projections, valider les transitions et conserver la lecture legacy.
2. Persister les étapes, brancher l’introduction et le réveil sur le démarrage réel.
3. Connecter les objectifs, coûts, skip et raid aux services de domaine.
4. Réutiliser la reconstruction existante et sécuriser la finalisation.
5. Vérifier la migration, les parcours, les dialogues urbains et le build. Documenter les écarts.

## Lots 1 à 3 — Scénario, transitions et présentation

Le catalogue existant comprend désormais I01–I27, A01–A12, Q01/Q02, T01–T10, R01–R13, F01–F13 et Q03/Q04. Les anciennes scènes sont conservées pour les sauvegardes legacy. `DialoguePresentationDto` est partagé avec le DTO social pour la révision, le locuteur et le texte ; les projections spécialisées restent distinctes au niveau du transport. Les choix publics comprennent uniquement id, libellé et état consulté. Le serveur contrôle nœud, révision, choix et objectif. Les flags V04 de réponses et de lecture sont filtrés dans le DTO du donjon. Les identités privées ne figurent pas dans les nouveaux nœuds publics.

La progression V04 repose sur les étapes persistées intro, awakening, learning, first-raid, report, reconstruction, identity, origin, first-awakening, destiny, confirmation et day-one. L'initialisation du serveur utilise explicitement `createGameState(true)` ; le chemin de compatibilité historique reste disponible pour les anciennes sauvegardes et simulations. Le navigateur réutilise le composant narratif et la fiche de création. Le mode cinématique utilise un fond sombre et un fondu CSS réduit lorsque l'utilisateur préfère une animation réduite. Le réveil utilise le décor existant unbuilt_room. Les dialogues contextuels laissent les contrôles métier accessibles. Aucun fichier image créé ou modifié.

## Lots 4 à 7 — Domaine, apprentissage et raid

Départ V04 : 2 450 or, 20 matériaux, 1 énergie, 3 mana et 1 LE ; deux étages utilisables, les autres non bâtis. Les cinq types de pièges et les sept créatures du catalogue initial sont sélectionnables. Les coûts restent ceux de TRAP_COSTS et MONSTER_COSTS : la réserve couvre la combinaison la plus chère (600 + 1 200) avec 650 or de marge. Le collet ancien peut être réparé ou remplacé par une autre installation. L'annulation rend le coût exact avant le raid. Le skip complète les défenses manquantes aux vrais coûts. Les sauvegardes V04 antérieures encore avant le raid bénéficient d'un ajustement unique de 1 450 or.

Les trois capacités temporaires utilisent le véritable spellbook de raid ; résonance (14 dégâts, 1 mana, recharge 2), voile (protection selon l'effet shell existant, magnitude 4, 1 mana, recharge 4, durée 2), absorption (vol de mana plafonné à 3, 1 mana, recharge 4, magnitude LUST nulle). Les identifiants tutoriels sont générés uniquement dans le spellbook du premier raid ; ils ne sont ni appris ni préparés définitivement. Le coût et les tours passent par les services de combat réels. Le profil de difficulté du premier raid est Normal. Les interventions sont déduites des événements réellement produits ; les répliques de résultat utilisent le nombre réel d'intrus arrêtés. Le rapport du moteur garde ses vrais gains et pertes. Aucune victoire simulée sur le parcours passé.

## Lots 8 à 11 — Reconstruction, sauvegardes, campagne

Le brouillon contient le héros et sa répartition. Les commandes de création existantes effectuent les validations sur le brouillon : nom, portrait, budget de 10 points, bonus +5 (2/2/1), affinité +1, voie et signature. La confirmation applique le brouillon et le choix de difficulté ; la campagne s'ouvre après F12/F13. Le Canvas existant est utilisé sur l'écran de Premier Éveil. Les portraits proposés correspondent aux huit illustrations d'héritage présentes ; l'import passe par le stockage HTTP existant. Les anciennes sauvegardes conservent le chemin de compatibilité.

La version de sauvegarde 3 porte le scénario et le brouillon. Elle ajoute l'instantané du raid actif (état métier, journal d'événements, état du RNG et éventuelle résolution de capture). Les instances World, RaidSim, SeededRandom et Domination sont restaurées avec les services existants. La sauvegarde en cours de jeu est proposée depuis les écrans du prologue. Les versions 1 et 2 restent lisibles. Les tests incluent une reprise I02, un aperçu de brouillon avant application, un instantané de raid, et l'égalité de l'état du RNG.

## Écarts et blocages restant ouverts

- Le modèle cible ne possède pas de destruction terminale du Nexus. Le secours R11/R12 n'est donc pas branché sur un événement inexistant. La défaite non terminale et le rapport suivent les résultats métier.
- Les catalogues actuels modélisent la voie d'origine et l'héritage principal ensemble. La distinction entre origine narrative autonome et héritage n'a pas été inventée. Le moteur existant offre les pouvoirs rang I de la signature choisie ; aucun cadeau de rang supplémentaire non validé n'a été ajouté.
- Le Nexus ne possède pas de fiche de structure indépendante, et les salles non bâties servent à représenter les ruines. Le bilan d'apprentissage expose les ressources existantes et l'état des défenses. Le décor de duel, la Salle du Trône et les portraits anonymisés dédiés ne sont pas disponibles sous des identifiants établis. La cinématique utilise le fond neutre prévu par les spécifications.
- R07 est actuellement remonté par le message d'erreur métier du frontend. Les aides n'ont pas toutes une file historique persistante. Le passage par un nœud de consultation est un accusé de lecture, sans preuve de lecture.
- Le journal et les entités des survivants existants sont préservés hors prologue ; les quêtes de recrutement fonctionnelles et la Sœur Sylas distincte demandent leurs conditions, contenus et identifiants canoniques. Les amorces proposées ne sont pas transformées en quêtes terminables automatiquement. Les souvenirs de campagne n'ont pas de déclencheur éditorial défini.
- Certains tests historiques utilisent toujours des portraits/classes/équipements supprimés du catalogue dans HEAD (`warden`, `arcanist`, `tactician`, `arcanist-focus`, `warden-oathblade`). Aucun mapping d'équivalence n'est validé. Ce chantier ne réintroduit pas leurs actifs et leurs règles.
- Une consolidation intégrale des sessions sociales et narratives dans un objet de session unique, les tests de toutes les phases de restauration et une revue exhaustive de la validation des sauvegardes hostiles restent à réaliser.

## Cartographie des modifications

Les fichiers ci-dessous sont listés par le diff local, sans commit ni publication.
- M	apps/api/src/game/commands/atomicity.test.ts
- M	apps/api/src/game/commands/global.ts
- M	apps/api/src/game/commands/raid.ts
- M	apps/api/src/game/commands/rooms.ts
- M	apps/api/src/game/dto/dungeon.ts
- M	apps/api/src/game/dto/hero.ts
- M	apps/api/src/game/dto/rooms.ts
- M	apps/api/src/game/onboarding/state.ts
- M	apps/api/src/game/persistence/save.ts
- M	apps/api/src/game/persistence/snapshot.ts
- M	apps/api/src/game/raid/raiders.ts
- M	apps/api/src/game/soul/spellbook.ts
- M	apps/api/src/game/state/factory.ts
- M	apps/api/src/game/state/rooms.ts
- M	apps/api/src/game/state/types.ts
- M	apps/api/src/game/systems/narrative.ts
- M	apps/api/src/gameState.test.ts
- M	apps/api/src/http-server.mjs
- M	apps/web/src/main.js
- M	apps/web/src/pages/save-load.js
- M	apps/web/src/pages/starter.js
- M	apps/web/src/styles/base.css
- M	apps/web/src/ui/action-controls.js
- M	apps/web/src/ui/narrative.js
- M	e2e/dialogue.spec.mjs
- M	e2e/fixtures.mjs
- M	e2e/hero-progression.spec.mjs
- M	e2e/onboarding.spec.mjs
- M	packages/content/src/narrative.ts
- M	packages/content/src/portraits.ts
- M	packages/contracts/src/dialogue.ts
- M	packages/lust/src/domination.ts
- M	packages/sim/src/rng/seeded.ts
- M	packages/sim/src/world.ts
- A apps/api/src/game/onboarding/prologue.test.ts
- A docs/implementation/PROLOGUE-IMPLEMENTATION.md

## Résultats finaux

| Vérification | Résultat |
|---|---|
| `pnpm typecheck` | Réussite |
| `pnpm lint` | Réussite |
| `pnpm test --reporter=dot` | 62 fichiers, 593 tests réussis, zéro échec |
| `pnpm build` | Réussite, manifeste de 5 987 fichiers |
| `pnpm test:e2e` avec GAME_REPRISE_BROWSER=chrome | 4 tests réussis (2 parcours complets, dialogue VN, progression Héros) |
| `git diff --check` | Réussite |

Le lancement classique de Playwright a d'abord échoué car le navigateur Chromium téléchargé n'est pas installé. Le canal Chrome déjà présent a permis d'exécuter la recette. Vitest et le premier build ont nécessité l'autorisation d'accès au cache et à la configuration hors bac à sable. Le test HTTP de masquage d'erreur produit volontairement des messages EACCES et « secret interne » dans stderr, et réussit.

## Revue finale et décisions

- Architecture : un catalogue narratif étendu, transport HTTP existant, services réels de placement, économie, raid et héros. Le contenu social garde sa compatibilité ; la fusion des sessions de dialogue n'est que partielle.
- Logique et états : transitions de nœud contrôlées par révision, préconditions de défense issues du domaine, skip sans raid, reconstruction obligatoire et résultat du raid réel. Les deux parcours ont été vérifiés dans Chrome. La réparation du collet emploie la commande d'armement avec coût réel ; un retrait d'une défense payée est un choix de conception réversible au coût exact.
- Persistance : sauvegarde V3 et reprise du RNG ; les valeurs historiques de classe, portrait et équipement indisponibles restent archivées dans le joueur. Pas de mapping ou de bonus de substitution. Les anciennes règles de création sont conservées pour les fixtures de compatibilité et saves legacy.
- UI : les dialogues restent lisibles au clavier, le mouvement réduit est prévu. Le Canvas du héros est réutilisé avec nettoyage à la sortie ; la charge définitive détaillée est déterminée par l'éveil serveur. Les choix narratifs sont enregistrés avec leur révision. La recette mobile et les tests exhaustifs d'accessibilité n'ont pas été exécutés.
- Sécurité : flags V04 non exposés, aucune identité privée dans le nouveau catalogue public, portrait importé via normalisation existante. Il reste du travail sur la validation exhaustive des structures de sauvegarde modifiées à la main. Aucun changement de pipeline de production.
- Les contenus de recrutement, la distinction d'origine narrative autonome, les mécanismes de destruction du Nexus et les scènes visuelles dédiées constituent les écarts documentés ci-dessus. La recette intégrée est disponible ; le cahier des charges complet ne peut être considéré comme clos tant que ces points restent ouverts.

## Cartographie des modifications
- M	apps/api/src/game/commands/atomicity.test.ts
- M	apps/api/src/game/commands/global.ts
- M	apps/api/src/game/commands/raid.ts
- M	apps/api/src/game/commands/rooms.ts
- M	apps/api/src/game/dto/dungeon.ts
- M	apps/api/src/game/dto/hero.ts
- M	apps/api/src/game/dto/rooms.ts
- M	apps/api/src/game/onboarding/state.ts
- M	apps/api/src/game/persistence/migrations.ts
- M	apps/api/src/game/persistence/save.ts
- M	apps/api/src/game/persistence/snapshot.ts
- M	apps/api/src/game/raid/raiders.ts
- M	apps/api/src/game/soul/soul.test.ts
- M	apps/api/src/game/soul/spellbook.ts
- M	apps/api/src/game/state/factory.ts
- M	apps/api/src/game/state/rooms.ts
- M	apps/api/src/game/state/types.ts
- M	apps/api/src/game/systems/narrative.ts
- M	apps/api/src/gameState.test.ts
- M	apps/api/src/http-server.mjs
- M	apps/web/src/main.js
- M	apps/web/src/pages/save-load.js
- M	apps/web/src/pages/starter.js
- M	apps/web/src/styles/base.css
- M	apps/web/src/ui/action-controls.js
- M	apps/web/src/ui/narrative.js
- M	e2e/dialogue.spec.mjs
- M	e2e/fixtures.mjs
- M	e2e/hero-progression.spec.mjs
- M	e2e/onboarding.spec.mjs
- M	packages/content/src/narrative.ts
- M	packages/content/src/portraits.ts
- M	packages/contracts/src/dialogue.ts
- M	packages/lust/src/domination.ts
- M	packages/sim/src/rng/seeded.ts
- M	packages/sim/src/world.ts
- A apps/api/src/game/onboarding/prologue.test.ts
- A docs/implementation/PROLOGUE-IMPLEMENTATION.md


## Ajustements de présentation

Le bouton Paramètres en haut à gauche ouvre les commandes de sauvegarde et de chargement dans une fenêtre modale. Le duel distingue les deux frères par des libellés anonymes. La reconstruction garde le nom et le portrait. Les dialogues PNJ réservent une colonne plus large au portrait et la boîte de texte occupe sa propre colonne, avec une disposition verticale sur petits écrans.
