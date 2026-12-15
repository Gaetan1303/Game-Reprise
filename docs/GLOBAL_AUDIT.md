# GLOBAL_AUDIT — Audit global de Game-Reprise

Référentiel : commit initial `d8b9d2f` (Player Core, base `origin/main` = `6c39a39`) ; travail livré sur la branche `feature/global-interaction-refactor` à partir de `0d3e25e` (phase 1).

## Périmètre inspecté

- `apps/web` (pages, ui, game-api.js, main.js, styles), `apps/api` (server.mjs, game/commands, game/dto, game/systems, soul, npc, raid, world), `packages/contracts`, `packages/domain`, `packages/content`, `packages/sim`, `packages/lust`, `docs/`, assets statiques.
- Tests existants exécutés avant modification : 514 tests / 47 fichiers, tous verts ; typecheck et lint OK (état Player Core).

## Anomalies confirmées

| # | Anomalie | Localisation | Gravité |
| --- | --- | --- | --- |
| A1 | L'écran de combat plantait quand un talent Lust (Doigts/Bord) émettait `sin-lust-act` : action dans le contrat et émise par `dto/battle.ts`, sans handler frontend | `apps/web/src/game-api.js` | Bloquante — corrigée |
| A2 | 6 commandes `sin-*` (`sin-pardon`, `sin-full-pardon`, `sin-nap`, `sin-craft-mold`, `sin-craft-onahole`, `sin-use-onahole`) sans handler frontend : toute exposition future plantait l'écran | `apps/web/src/game-api.js` | Bloquante — corrigée |
| A3 | Action morte `raise-demon` dans le contrat `DungeonActionId` : ni émise, ni gérée serveur, ni gérée frontend | `packages/contracts/src/rooms.ts` | Moyenne — corrigée (retrait) |
| A4 | `createDungeonAction` levait une exception sur un id sans handler, faisant planter l'écran entier au lieu de dégrader un seul bouton | `apps/web/src/ui/action-controls.js` | Moyenne — couverte par le dispatcher commun + tests de registre |
| A5 | Interactions PNJ (`runNpcAction`) sans retour perceptible : la résolution métier renvoyait `result.line` mais le frontend ne l'affichait pas | `apps/web/src/main.js` | Moyenne — corrigée |
| A6 | Deux mécanismes d'exécution concurrents (gestes d'attente/erreurs dupliqués entre `runDungeonAction` et `runNpcAction`) | `apps/web/src/main.js` | Moyenne — corrigée (`command-runner.js`) |
| A7 | Aucun test de registre : un id ajouté au contrat sans handler ne cassait aucun test | `apps/api/src`, `apps/web/src` | Moyenne — corrigée (2 nouveaux fichiers de test) |
| A8 | Vues `faction-war` et `sewer` inatteignables : actions `open-faction-war` / `open-sewer` jamais émises par une DTO | `apps/api/src/game/dto` | Faible — documentée, décision de game design requise |
| A9 | `refresh()` déclenche 4+ requêtes GET par action ; onglets/filtres réinitialisés à chaque rafraîchissement | `apps/web/src/main.js` | Faible — documentée, hors tranche (contrainte : pas de refactor frontend massif) |

## Points vérifiés sans anomalie

- Chaque identifiant du contrat `DungeonActionId` dispose d'un handler serveur (registres + inline) et d'un handler frontend (allowlist : `set-hero` via route portrait dédiée).
- Chaque `RoomActionId` (19) possède ses deux handlers.
- Navigation conforme à la direction UX : pas d'onglet Villages permanent, accès contextuels depuis la ville et la carte du monde.
- `LustStage` canonique `calm | horny | edging | broken` dans `packages/lust/src/stages.ts` ; aucune variante `edge` en code.
- Modèle canonique `Character` déjà présent dans `packages/domain/src/models.ts` (identité, statut, historique, relations, `originRaiderId`/`originNpcId`/`seed`, registres) — composition plutôt que duplication.
- Sauvegardes : pas de changement de format dans cette tranche ; `version` du donjon incrémentée par mutation ; identifiants historiques préservés.

## Architecture de commandes (état constaté)

- Dispatch unique serveur : `applyGlobalAction` (`apps/api/src/game/commands/global.ts`, 420 lignes) : garde de surface → onboarding inline → `RAID_COMMANDS` → gardes de phase → `soul-action` → `managementCommands` (88 entrées) → `WORLD_COMMANDS` → commandes de ville.
- Transport frontend : registre `dungeonActionHandlers` (114) + `roomActionHandlers` (19) dans `apps/web/src/game-api.js`, postant vers `POST /api/dungeon/action`.
- Exécution commune frontend : `createCommandRunner` (`apps/web/src/ui/command-runner.js`) — attente partagée, protection double-clic, toast d'erreur, feedback avant refresh.
- Aucun deuxième système de commandes créé ; les règles métier restent côté moteur.

## Écarts documentation / implémentation

- `docs/cahier.md` et notes de design décrivent des systèmes de guerre de faction et de conquête d'égouts non implémentés (vues en lecture seule).
- `trueclasse.md` (propositions design) n'est pas implémenté et ne doit pas être codé en dur.
- Les enseignes « Parler / Consulter / Demander une quête » des pages monde sont des cartes descriptives, pas des dialogues narratifs — voir `docs/DIALOGUE_SYSTEM.md`.

## Travaux restants

1. Émettre `open-faction-war` / `open-sewer` lorsque l'état de guerre persistant existera (décision de game design).
2. Réduire le coût du `refresh()` et préserver les onglets/filtres entre actions.
3. Formaliser les dialogues PNJ (Parler/Consulter) sur le moteur narratif commun.
4. E2E navigateur (voir `docs/E2E_TESTS.md`).
