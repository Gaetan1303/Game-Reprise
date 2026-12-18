# COMMAND_SYSTEM — Architecture des commandes

## Flux complet

```
UI (pages/, ui/)                         — présentation uniquement
  └─ action DTO émise par le moteur (id + label + enabled + disabledReason + payload)
       └─ handler de registre (apps/web/src/game-api.js : dungeonActionHandlers / roomActionHandlers)
            └─ runCommand = createCommandRunner(...)   (apps/web/src/ui/command-runner.js)
                 └─ POST /api/dungeon/action { id, payload }
                      └─ applyGlobalAction (apps/api/src/game/commands/global.ts)
                           ├─ assertSurfaceCommand (garde de surface)
                           ├─ onboarding inline (main-menu → day-one)
                           ├─ RAID_COMMANDS (raid/battle/sin-lust/domination)
                           ├─ gardes de phase
                           ├─ soul-action
                           ├─ managementCommands (88 commandes de gestion)
                           ├─ WORLD_COMMANDS (5 commandes de monde)
                           └─ commandes de ville (city)
                                └─ mutation + version++ + DTO dungeon renvoyé
```

## Responsabilités

| Couche | Fait | Ne fait pas |
| --- | --- | --- |
| DTO (`apps/api/src/game/dto`) | Expose les actions disponibles avec raison d'indisponibilité | Ne mute pas l'état |
| Handler de registre FE | Mappe un id vers l'appel HTTP + enrichit le payload (nom, signature, portrait) | Ne recalcule aucune règle métier |
| `command-runner.js` | Attente, anti double-clic, erreurs, feedback, refresh | Ne décide pas de la navigation métier |
| `applyGlobalAction` | Orchestre : garde, validation, résolveur métier, mutation, version | Ne contient pas les règles des resolveurs (déléguées aux systèmes) |
| Resolveurs métier (`systems/`, `soul/`, `raid/`, `world/`) | Règles, coûts, conséquences | Ne construisent pas le DTO |

## Domaines couverts par `managementCommands` (88)

- Navigation & vues : `edit-layout`, `set-hero`, `open-*` (12), `main-menu`, `quick-menu`, `back-to-town`, `enter-town-location`, `resume-encounter`, `save-load`, `world-open-place`.
- Héros & progression : `allocate-stat`, `unlock-skill`, `upgrade-skill`, `equip-skill`, `unequip-skill`, `equip-equipment`, `unequip-equipment`, `set-portrait`, `upgrade-spell`, `toggle-prepared-spell`, `upgrade-research`.
- Esclaves & résidents : `purchase-market-slave`, `sell-slave`, `assign-slave-job`, `assign-slave-task`, `give-slave-item`, `remove-slave-item`, `recall-slave`, `train-slave-*` (3), `toggle-slave-raid`, `hold-scene`.
- Commerce & équipement : `purchase-spell`, `purchase-treasure`, `use-consumable`, `craft-item`, `construct-building`, `upgrade-building`, `build-amenity`, `enter-amenity`, `back-to-amenities`.
- Peccaminé : `sin-learn`, `sin-pardon`, `sin-full-pardon`, `sin-nap`, `sin-craft-mold`, `sin-craft-onahole`, `sin-use-onahole`.
- PNJ : `npc-seduce`, `npc-hypnotize`, `npc-lust-act`, `npc-infiltrate`, `npc-geass`, `npc-purify`, `npc-break`, `npc-recruit-dette`, `npc-setting`, `npc-service`.
- Ville : `city-explore`, `city-resolve-event`, `city-infiltrate`, `city-adventure-choice`, `city-abandon-adventure`, `city-plant-chaos-seed`, `city-audience`, `city-conquer`, `city-govern`.

## Hors registre (résolution dédiée)

- `RAID_COMMANDS` (11) : combat, raid, capture, domination, retour au donjon.
- `WORLD_COMMANDS` (5) : voyage, investigation, guilde, repos.
- Inline onboarding / narratif / fin de journée (13) : étapes du tutoriel, choix du prologue, difficulté, `start-game`.
- Commandes de chambre : contrat `RoomActionId` (19), résolues par le moteur de donjon.
- Route dédiée `/hero` : `set-hero` (portrait en data-URL, limite 1 050 000 octets).
- Route dédiée `/day` : cycle économique complet de fin de journée (même résolution que l'action `end-day`).

## Garanties

- **Transactions unifiées** : toutes les mutations de commandes à effets multiples passent par `runInTransaction` (`apps/api/src/game/state/rollback.ts`). L'instantané couvre héros (XP, niveau, points, ressources, cohérence), relations, NTR, inventaire, temps, drapeaux narratifs, encyclopédie, RNG et compteurs d'identifiants : une erreur technique pendant une commande (y compris après l'attribution d'une récompense) restaure l'état complet. Les sites couverts : commandes PNJ (`withNpcTransaction`), commandes urbaines et effets urbains (`applyCityEffects`). Un échec métier reste un refus normal sans rollback.
- **Registre des services PNJ** : libellés, durées et coûts vivent dans `NPC_SERVICE_REGISTRY` (`packages/content/src/npcServices.ts`), seule source de vérité. Le DTO fournit `label` + `minutes` aux actions de service ; le frontend n'embarque aucune constante (affichage `payload.label ?? service`, `payload.minutes ?? 30`).

- **Idempotence partielle** : `soulMasteryForWork` enregistre une empreinte de commande dans `state.player.soul.receipts` (64 dernières) pour prévenir les doubles dépenses de maîtrise.
- **Cohérence** : `state.dungeon.version++` après chaque mutation ; la révision de ville est incrémentée si le temps urbain a avancé.
- **Compatibilité historique** : aucun identifiant renommé ; `raise-demon` (jamais consommé) est le seul retrait, documenté dans `GLOBAL_AUDIT.md`.
- **Idempotence journalière** : `resolveDaily` refuse un second appel pour le même jour (`city.lastResolvedDay`) — voir `GAMELOOP.md`.
- **Validation des registres** : `apps/api/src/commands-registry.test.ts` et `apps/web/src/game-api.test.js` font échouer la CI si un id du contrat perd son handler, si un doublon apparaît ou si un handler frontend n'a pas de contrat (hors allowlist `set-hero`).

## Règle d'extension

Ajouter une commande = 1) l'id dans l'union du contrat, 2) un resolveur métier, 3) une entrée dans le registre serveur concerné, 4) un handler dans `game-api.js`, 5) l'émission dans la DTO concernée, 6) un test. Aucune de ces étapes ne nécessite de toucher au runner ou aux pages.

## Transactions des activités du monde

`applyWorldActivity` (`apps/api/src/game/world/activities.ts`) enveloppe chaque activité (`world-guild` accept/survey/claim, `world-investigate`, `world-rest`) dans `runInTransaction` : temps consommé, or, renommée, contrats, dialogues, relations, journaux, RNG et compteurs (`idSequence`, `clockTick`) sont restaurés intégralement si une étape échoue — par exemple une exception après le versement de la récompense. Un échec métier normal (action refusée) lève avant toute mutation ; aucun coût partiel n'est possible.
