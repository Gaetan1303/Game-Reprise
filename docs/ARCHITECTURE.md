# ARCHITECTURE — Vue d'ensemble du monorepo

## Packages

| Package | Rôle | Dépend de |
| --- | --- | --- |
| `packages/contracts` | DTO et unions d'actions partagés API↔frontend (`rooms.ts` + `actions.ts` + `characters.ts` extraits, `city.ts`, `world.ts`) | — |
| `packages/domain` | Modèles persistés (`models.ts` : `Character`, `Slave`, `Dungeon`, `LedgerEntry`, statuts) | — |
| `packages/content` | Contenu : étapes narratives `PROLOGUE_STEPS`, talents, sorts, recettes | domain |
| `packages/sim` | Simulation de raid (`raidDriver`, `effects`, horloge `clock`) | domain |
| `packages/lust` | Système lust : `LustStage`, statuts de combat, résistances | domain |
| `apps/api` | Moteur de jeu + serveur HTTP (`server.mjs`) | contracts, domain, content, sim, lust |
| `apps/web` | SPA vanilla (`main.js`, `pages/`, `ui/`, `game-api.js`) | consomme les DTO via HTTP |

## Flux de données

1. **État** : `GameState` unique persisté (`apps/api/src/game/state/`), versionné (`dungeon.version`, `city.revision`).
2. **Lecture** : DTO projetées par `apps/api/src/game/dto/*` — le frontend ne reconstruit aucune règle métier.
3. **Écriture** : unique point d'entrée `POST /api/dungeon/action` → `applyGlobalAction` (voir `COMMAND_SYSTEM.md`) → mutations + `version++` → DTO renvoyée.
4. **Rafraîchissement** : après traitement du résultat (`result.line` affiché d'abord), le dispatcher commun relance les GET de la vue (`refresh()`).

## Principes SOLID appliqués (état et décisions)

- **Single Responsibility** : DTO = projection ; registres FE = transport ; `command-runner` = exécution ; resolveurs = règles. Le dispatcher `applyGlobalAction` orchestre et délègue.
- **Open/Closed** : ajout d'une commande via registres (`managementCommands`, handlers FE) sans modifier le runner ni les pages (règle d'extension de `COMMAND_SYSTEM.md`).
- **Liskov / composition** : identité canonique `Character` composée d'objets spécialisés ; `Slave` étend par composition avec `originRaiderId`/`originNpcId` ; pas de hiérarchie imposée.
- **Interface Segregation** : les systèmes PNJ consomment les DTO narrow (`dungeon.npcs`, `town.npcs`) plutôt que `GameState` ; le service d'assets reçoit un id, pas l'état entier.
- **Dependency Inversion** : le moteur dépend de `packages/*` (contrats stables) ; l'accès FS est confiné au service d'assets et à la persistance ; pas de dépendance circulaire (les tests de lint boundaries l'imposent — un import api↔web est refusé par ESLint, d'où des fichiers de test séparés par application).

## Décisions de cette tranche

- Scission de `rooms.ts` amorcée : `actions.ts` (contrat d'action) et `characters.ts` (contrats de personnage) extraits, re-exportés par `rooms.ts` — exports publics inchangés.
- Ne pas dupliquer le modèle `Character` : documenté et réutilisé (`CHARACTER_CONTRACTS.md`).
- Tests de registre séparés par application (`apps/api/src/commands-registry.test.ts`, `apps/web/src/game-api.test.js`) : la règle ESLint boundaries interdit les imports croisés api↔web.

## Interdits respectés

Pas de deuxième moteur métier, pas de système de commandes concurrent, pas de règles métier dans le frontend, pas de dépendance ajoutée.
