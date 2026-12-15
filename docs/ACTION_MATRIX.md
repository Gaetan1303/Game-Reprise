# ACTION_MATRIX — Inventaire exhaustif des interactions

Référentiel : commit `0d3e25e` (branche `feature/global-interaction-refactor`), base `origin/main` = `6c39a39`.

## Méthode

- Source de vérité des identifiants : l'union `DungeonActionId` et `RoomActionId` de `packages/contracts/src/rooms.ts` (134 identifiants au total après retrait de l'action morte `raise-demon`).
- Vérification côté serveur : registre `managementCommands` + `RAID_COMMANDS` + `WORLD_COMMANDS` + handlers inline de `apps/api/src/game/commands/global.ts` (dispatch unique `applyGlobalAction`), plus les commandes de chambre (`packages/domain`).
- Vérification côté frontend : registres `dungeonActionHandlers` (114 entrées) et `roomActionHandlers` (19 entrées) de `apps/web/src/game-api.js`, exécutés via le dispatcher commun `apps/web/src/ui/command-runner.js`.
- Garde-fous automatisés : `apps/api/src/commands-registry.test.ts` (aucun id sans handler serveur, aucun doublon, parse de l'union `rooms.ts`) et `apps/web/src/game-api.test.js` (couverture handler par handler côté frontend, allowlist `set-hero`).

## Classification

| Statut | Signification |
| --- | --- |
| CONNECTED | Handler frontend + handler serveur + résolution métier + mutation + rafraîchissement UI |
| CONNECTED (route dédiée) | CONNECTED, mais transporté par une route HTTP dédiée au lieu du dispatcher générique |
| BROKEN | Parcours interrompu (handler, payload ou résolution manquante) |
| PARTIAL | Parcours fonctionnel mais incomplet |
| UI_ONLY | Présenté à l'écran sans commande métier |
| NAVIGATION_ONLY | Change de vue sans mutation métier (volontaire) |
| NOT_IMPLEMENTED | Handler présent mais action jamais émise ; vue inatteignable |
| LOCKED | Action émise mais indisponible selon les règles métier (raison exposée) |
| DEAD_CODE | Supprimé ou sans consommateur |

## Matrice des actions de donjon (DungeonActionId, 115)

| Identifiant | Handler FE | Handler serveur | Statut | Notes |
| --- | --- | --- | --- | --- |

| `begin-onboarding` | oui | inline global.ts | CONNECTED | |
| `continue-onboarding` | oui | inline global.ts | CONNECTED | |
| `commit-character` | oui | inline global.ts | CONNECTED | |
| `commit-origin` | oui | inline global.ts | CONNECTED | |
| `commit-awakening` | oui | inline global.ts | CONNECTED | |
| `train-slave-lust` | oui | managementCommands | CONNECTED | |
| `perform-domination` | oui | RAID_COMMANDS | CONNECTED | |
| `continue-domination` | oui | RAID_COMMANDS | CONNECTED | |
| `allocate-stat` | oui | managementCommands | CONNECTED | |
| `unlock-skill` | oui | managementCommands | CONNECTED | |
| `upgrade-skill` | oui | managementCommands | CONNECTED | |
| `equip-skill` | oui | managementCommands | CONNECTED | |
| `unequip-skill` | oui | managementCommands | CONNECTED | |
| `equip-equipment` | oui | managementCommands | CONNECTED | |
| `unequip-equipment` | oui | managementCommands | CONNECTED | |
| `set-portrait` | oui | managementCommands | CONNECTED | |
| `upgrade-spell` | oui | managementCommands | CONNECTED | |
| `train-slave-skill` | oui | managementCommands | CONNECTED | |
| `train-slave-stat` | oui | managementCommands | CONNECTED | |
| `upgrade-research` | oui | managementCommands | CONNECTED | |
| `toggle-slave-raid` | oui | managementCommands | CONNECTED | |
| `recover-slave` | oui | managementCommands | CONNECTED | |
| `narrative-continue` | oui | inline global.ts | CONNECTED | |
| `narrative-choice` | oui | inline global.ts | CONNECTED | |
| `skip-tutorial` | oui | inline global.ts | CONNECTED | |
| `hold-scene` | oui | managementCommands | CONNECTED | |
| `end-battle-turn` | oui | RAID_COMMANDS | CONNECTED | |
| `battle-command` | oui | RAID_COMMANDS | CONNECTED | |
| `sin-lust-act` | oui | RAID_COMMANDS | CONNECTED | |
| `sin-learn` | oui | managementCommands | CONNECTED | |
| `sin-pardon` | oui | managementCommands | CONNECTED | |
| `sin-full-pardon` | oui | managementCommands | CONNECTED | |
| `sin-nap` | oui | managementCommands | CONNECTED | |
| `sin-craft-mold` | oui | managementCommands | CONNECTED | |
| `sin-craft-onahole` | oui | managementCommands | CONNECTED | |
| `sin-use-onahole` | oui | managementCommands | CONNECTED | |
| `npc-seduce` | oui | managementCommands | CONNECTED | |
| `npc-hypnotize` | oui | managementCommands | CONNECTED | |
| `npc-lust-act` | oui | managementCommands | CONNECTED | |
| `npc-infiltrate` | oui | managementCommands | CONNECTED | |
| `npc-geass` | oui | managementCommands | CONNECTED | |
| `npc-purify` | oui | managementCommands | CONNECTED | |
| `npc-break` | oui | managementCommands | CONNECTED | |
| `npc-recruit-dette` | oui | managementCommands | CONNECTED | |
| `npc-setting` | oui | managementCommands | CONNECTED | |
| `npc-service` | oui | managementCommands | CONNECTED | |
| `end-day` | oui | inline global.ts | CONNECTED | |
| `start-game` | oui | inline global.ts | CONNECTED | |
| `set-difficulty` | oui | inline global.ts | CONNECTED | |
| `open-raid-diary` | oui | managementCommands | CONNECTED | |
| `resolve-capture` | oui | RAID_COMMANDS | CONNECTED | |
| `advance-raid` | oui | RAID_COMMANDS | CONNECTED | |
| `cast-spell` | oui | RAID_COMMANDS | CONNECTED | |
| `shadow-strike` | oui | RAID_COMMANDS | CONNECTED | |
| `continue-raid` | oui | RAID_COMMANDS | CONNECTED | |
| `return-to-dungeon` | oui | RAID_COMMANDS | CONNECTED | |
| `open-dungeon-manager` | oui | managementCommands | CONNECTED | |
| `open-hero` | oui | managementCommands | CONNECTED | |
| `set-hero` | — | managementCommands | CONNECTED (route dédiée) | |
| `open-slave-rooms` | oui | managementCommands | CONNECTED | |
| `open-amenities` | oui | managementCommands | CONNECTED | |
| `open-town` | oui | managementCommands | CONNECTED | |
| `open-villages` | oui | managementCommands | CONNECTED | |
| `open-church` | oui | managementCommands | CONNECTED | |
| `open-merchants` | oui | managementCommands | CONNECTED | |
| `open-factions` | oui | managementCommands | CONNECTED | |
| `open-faction-war` | oui | managementCommands | NOT_IMPLEMENTED | |
| `open-npcs` | oui | managementCommands | CONNECTED | |
| `open-sewer` | oui | managementCommands | NOT_IMPLEMENTED | |
| `open-world-map` | oui | managementCommands | CONNECTED | |
| `open-guidebook` | oui | managementCommands | CONNECTED | |
| `open-encyclopedia` | oui | managementCommands | CONNECTED | |
| `open-slave-packs` | oui | managementCommands | CONNECTED | |
| `save-load` | oui | managementCommands | CONNECTED | |
| `edit-layout` | oui | managementCommands | CONNECTED | |
| `main-menu` | oui | managementCommands | CONNECTED | |
| `quick-menu` | oui | managementCommands | CONNECTED | |
| `back-to-town` | oui | managementCommands | CONNECTED | |
| `enter-town-location` | oui | managementCommands | CONNECTED | |
| `purchase-market-slave` | oui | managementCommands | CONNECTED | |
| `sell-slave` | oui | managementCommands | CONNECTED | |
| `assign-slave-job` | oui | managementCommands | CONNECTED | |
| `assign-slave-task` | oui | managementCommands | CONNECTED | |
| `give-slave-item` | oui | managementCommands | CONNECTED | |
| `remove-slave-item` | oui | managementCommands | CONNECTED | |
| `recall-slave` | oui | managementCommands | CONNECTED | |
| `purchase-spell` | oui | managementCommands | CONNECTED | |
| `purchase-treasure` | oui | managementCommands | CONNECTED | |
| `use-consumable` | oui | managementCommands | CONNECTED | |
| `toggle-prepared-spell` | oui | managementCommands | CONNECTED | |
| `build-amenity` | oui | managementCommands | CONNECTED | |
| `enter-amenity` | oui | managementCommands | CONNECTED | |
| `back-to-amenities` | oui | managementCommands | CONNECTED | |
| `open-buildings` | oui | managementCommands | CONNECTED | |
| `construct-building` | oui | managementCommands | CONNECTED | |
| `upgrade-building` | oui | managementCommands | CONNECTED | |
| `craft-item` | oui | managementCommands | CONNECTED | |
| `city-explore` | oui | managementCommands | CONNECTED | |
| `city-resolve-event` | oui | managementCommands | CONNECTED | |
| `city-infiltrate` | oui | managementCommands | CONNECTED | |
| `city-adventure-choice` | oui | managementCommands | CONNECTED | |
| `city-abandon-adventure` | oui | managementCommands | CONNECTED | |
| `city-plant-chaos-seed` | oui | managementCommands | CONNECTED | |
| `city-audience` | oui | managementCommands | CONNECTED | |
| `city-conquer` | oui | managementCommands | CONNECTED | |
| `city-govern` | oui | managementCommands | CONNECTED | |
| `resume-encounter` | oui | managementCommands | CONNECTED | |
| `world-travel` | oui | WORLD_COMMANDS | CONNECTED | |
| `world-resolve-travel` | oui | WORLD_COMMANDS | CONNECTED | |
| `world-open-place` | oui | managementCommands | CONNECTED | |
| `world-investigate` | oui | WORLD_COMMANDS | CONNECTED | |
| `world-guild` | oui | WORLD_COMMANDS | CONNECTED | |
| `world-rest` | oui | WORLD_COMMANDS | CONNECTED | |
| `open-inventory` | oui | managementCommands | CONNECTED | |
| `open-journal` | oui | managementCommands | CONNECTED | |

## Matrice des actions de chambre (RoomActionId, 19)

| Identifiant | Handler FE | Handler serveur | Statut | Notes |
| --- | --- | --- | --- | --- |

| `arm-trap` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `disarm-trap` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `remove-occupant` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `upgrade-room` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `assign-slave` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `unassign-slave` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `build-room` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `open-room` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `move-room-up` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `move-room-down` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `place-trap` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `place-monster` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `train-slave` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `train-slave-lust` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `post-slave` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `recall-slave` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `train-monster` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `evolve-monster` | oui | rooms.ts (commandes de chambre) | CONNECTED | |
| `recover-slave` | oui | rooms.ts (commandes de chambre) | CONNECTED | |

## Cas particuliers

- `set-hero` : route HTTP dédiée (`/hero` dans `apps/api/src/server.mjs`, limite de charge 1 050 000 octets pour le portrait en data-URL). Il reste dans le contrat `DungeonActionId` pour compatibilité historique ; le test frontend l'accepte via `FRONTEND_HANDLER_ALLOWLIST`.
- `open-faction-war`, `open-sewer` : handlers serveur (`openDungeonManagerCommand` via `navigation.ts`) et handlers frontend présents, mais aucune DTO n'émet `makeDungeonAction('open-faction-war')` ni `makeDungeonAction('open-sewer')` : les vues `faction-war` et `sewer` sont inatteignables. `world-pages.js` y affiche des cartes descriptives (« À connecter »). Statut NOT_IMPLEMENTED : à ne pas considérer comme fonctionnalités finies (décision de game design requise pour l'état de guerre et la conquête des égouts).
- `resume-encounter` : composition frontend uniquement (reprise d'un encounter en cours à partir du DTO), pas de commande serveur distincte. CONNECTED.
- `narrative-continue` / `narrative-choice` : résolus inline dans `global.ts` (prologue PROLOGUE_STEPS + flags FLAG_PRAGMATIC_LORD / FLAG_INVESTIGATE_SISTER). CONNECTED.
- `end-day` : résolu inline ligne 209 de `global.ts` ; la route dédiée `/day` existe également dans `server.mjs` pour le cycle économique complet. Les deux chemins convergent vers la même résolution métier.

## Interactions UI hors contrat (non exhaustif, volontairement descriptif)

Ces éléments sont purement visuels ou locaux et ne doivent pas devenir des commandes métier :

- Sélection de slides et de cartes d'onboarding (`apps/web/src/pages/starter.js`) : navigation locale entre les étapes ; seule la validation (`continue-onboarding`, `commit-character`, `commit-origin`, `commit-awakening`, `set-difficulty`) est une commande métier.
- Onglets de profil (`apps/web/src/ui/profile-tabs.js`), filtres de listes, survols : état local de présentation.
- Boutons « Retour » : `back-to-town`, `back-to-amenities`, `main-menu` — tous CONNECTED via le contrat.
- Tooltip/coût affichés sur les actions indisponibles : alimentés par `disabledReason` du DTO (`apps/api/src/game/dto/dungeon.ts`), pas de logique métier frontend.

## Règles respectées

- Aucun bouton actif sans comportement : `createDungeonAction` (`apps/web/src/ui/action-controls.js`) ne produit un bouton actif que si l'action est exposée par le DTO ; le dispatcher commun gère l'attente et les erreurs.
- Une fonctionnalité non implémentée est explicitement désactivée ou annotée (cartes « À connecter » des vues `faction-war` et `sewer`).
- Aucun toast de succès simulé : les retours viennent de `result.line` produit par la résolution métier (`command-runner.js`).
