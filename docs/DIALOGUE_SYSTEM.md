# DIALOGUE_SYSTEM — Systèmes narratifs et de dialogue

## Mécanismes existants (réutilisés, non remplacés)

### 1. Narration de prologue (`narrative-continue` / `narrative-choice`)

- Définitions : `PROLOGUE_STEPS` dans `packages/content` (`NarrativeStep` : `id`, `speaker`, `text`, `choices`, `skippable`).
- Moteur : `apps/api/src/game/systems/narrative.ts` — transitions contrôlées côté serveur (`setNarrativeStep` refuse un step inconnu, pose `SEEN_<stepId>`), reprise automatique d'un beat non vu selon l'état du raid (`prologue-trap`, `prologue-battle`, `prologue-corridor`).
- Flags : `PROLOGUE_STARTED`, `PROLOGUE_DONE`, `TUTORIAL_SKIPPED`, `SEEN_*`, choix persistés dans `storyFlags` (`FLAG_PRAGMATIC_LORD`, `FLAG_INVESTIGATE_SISTER`).
- Frontend : `renderNarrativeOverlay` (`apps/web/src/ui/narrative.js`) — superposition non bloquante, continue / choix / skip ; le frontend ne fait que présenter et renvoyer `narrative-continue` / `narrative-choice`.

### 2. Événements urbains (`city-resolve-event`)

- `city.pendingEvent` porté par l'état de ville ; résolu par la commande `city-resolve-event`, notifié par `endDay.ts` quand un événement est en attente. Équivalent « dialogue d'événement » : la DTO expose l'événement, le frontend présente le texte et renvoie le choix.

### 3. Aventures urbaines (`city-adventure-choice` / `city-abandon-adventure`)

- Séquences à choix multiples pilotées par le moteur de ville : chaque choix est une commande métier validée côté serveur.

### 4. Rencontres de voyage (`world-resolve-travel`)

- Événements de route résolus par le moteur de monde ; l'écran présente la résolution renvoyée par la DTO.

### 5. Lignes de service PNJ (`npc-service` et interactions `npc-*`)

- Chaque interaction PNJ passe par `managementCommands` ; la résolution métier renvoie `result.line`, affichée par le dispatcher commun (`command-runner.js`) comme feedback explicite de réussite ou d'échec. Les enseignes Parler/Consulter des pages monde restent descriptives (voir `GLOBAL_AUDIT.md`, travaux restants).

## Contrat couvert par ces mécanismes

| Besoin | Mécanisme existant |
| --- | --- |
| Dialogue linéaire | `narrative-continue` (steps skippables) |
| Dialogue à choix | `narrative-choice` (`NarrativeChoiceDto` : id, label, flag) |
| Dialogue conditionnel | flags `SEEN_*` + `prologueNarrativeEnabled` |
| Dialogue de quête / d'événement | `city-resolve-event` |
| Dialogue de commerce | pages marchands + commandes `purchase-*` (formulaire, pas de nœud narratif — comportement historique conservé) |
| Dialogue de recrutement | `npc-recruit-dette`, `purchase-market-slave` |
| Dialogue de résolution | DTO de résultat (raid, capture, événement) rendue par les pages dédiées |

## Règles respectées

- Le moteur contrôle les transitions ; le frontend présente et transmet le choix uniquement.
- Aucune conséquence narrative nouvelle inventée dans cette tranche : les flags et textes existants sont inchangés.
- Reprise de dialogue : `narrativeStepId` et `storyFlags` sont persistés dans l'état sauvegardé ; `updatePrologueNarrativeFromRaid` rouvre le beat non vu au retour dans le donjon.
- Un dialogue peut déclencher une commande métier : les choix de prologue posent des flags consommés par l'écran de difficulté (bilan de la dernière nuit, `renderDestinySlide`).

## Travaux restants

- Formaliser Parler/Consulter/Demander une quête sur `PROLOGUE_STEPS` ou un registre de dialogues PNJ équivalent, lorsque le contenu narratif PNJ sera spécifié (décision de game design).

## Cycle de session durci (guild hardening)

- **Disponibilité avant tout** : `openDialogueSession` valide `npcAccessReason` (lieu, horaires, capture, décès, mission) **avant** de reprendre une remise en attente ; chaque action sociale (hors adieux) revalide à son tour.
- **Une seule conversation ACTIVE** : ouvrir une autre conversation alors qu'une remise est suspendue pousse celle-ci dans `state.dialogueQueue` (jamais écrasée, persistée dans les sauvegardes). `end-dialogue` / le choix de remise ferment la session courante, puis `advanceDialogue` re-promeut la première remise de la file (statut `SUSPENDED`).
- **Adieux après le choix** : `buildTurnIn` expose `farewell` séparément ; `applyTurnInChoice` joue le choix, puis les adieux, puis clôt (`CLOSED`) — un second choix est impossible (`Aucune conversation active.`).
- **Vrai nom du héros** : les répliques `you` portent `state.player.name` via `turnInSpeakerName` (jamais le marqueur interne).
- **Chargement** : une session `ACTIVE` sauvegardée repart en `SUSPENDED` (jamais réactivée au chargement) ; la file est restaurée dans l'ordre.
