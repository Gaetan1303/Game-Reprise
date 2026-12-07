# Design patterns & game patterns

Référence des patterns utilisés dans le codebase, où ils vivent, et comment étendre
le jeu sans casser les invariants. Objectif : maintenabilité et clean code.

## Design patterns

### State — machine à états de rencontre
- **Où :** `packages/sim/src/encounterState.ts`, appliqué dans `packages/sim/src/raidSim.ts`.
- **États :** `idle → battle | trap | corridor → … → complete` (table déclarée dans
  `ENCOUNTER_TRANSITIONS`).
- **Garantie :** toute écriture de `battle` / `trapEncounter` / `inCorridor` / `complete`
  passe par `EncounterController` (`enterBattle`, `enterTrap`, `enterCorridor`,
  `clearBattle`, `backToRoom`, `completeInvasion`), qui refuse toute transition hors table
  (`Invalid encounter transition …`). Il est impossible de créer une bataille pendant un
  piège ou de rejouer après la fin d'une invasion.
- **Étendre :** nouvel état de rencontre ? Ajoute-le à `EncounterState`, à la table, et à
  une méthode du contrôleur. Ne jamais muter les champs de `RaidState` directement.

### State — machine à états de phase de jeu
- **Où :** `packages/sim/src/gameLoop.ts` (`GameLoop`, `GAME_PHASE_TRANSITIONS`).
- **États :** `setup → day → day-resolution → night → report → day` (table déclarée dans
  `GAME_PHASE_TRANSITIONS`).
- **Garantie :** la boucle de gestion (setup, jour, résolution économique) et la boucle RPG
  (invasion nocturne, rapport) partagent la même phase métier. Chaque transition est gardée
  (`Invalid game phase transition …`) ; `resolveEconomy` n'est appelé qu'une fois par jour
  (un second `endDay` est refusé), `startNightRaid` une fois par nuit, et le retour à la
  gestion n'est possible qu'après le rapport. Les hooks (`isSetupComplete`,
  `resolveEconomy`, `startNightRaid`, `isRaidFinished`) permettent à l'application de
  brancher son économie et son raid sans dupliquer les gardes.
- **Étendre :** nouvelle phase ? Ajoute-la à `GamePhase`, à la table et aux méthodes
  correspondantes.

### Strategy — package lust branché au combat
- **Où :** `packages/sim/src/battleSim.ts` consomme `@game-reprise/lust`
  (`LustMachine`, paliers de `stages.ts`, blessures de `wounds.ts`).
- **Pourquoi :** chaque raider possède une `LustMachine` (une par bataille, resynchronisée
  depuis `BattleActor.lust`). Les gains de LUST passent par `machine.add`, qui applique le
  multiplicateur du palier courant (`calm` 1, `horny` 1.35, `edging` 1.6) et produit les
  beats de violation narratifs. Les paliers émettent `LUST_STAGE_CHANGED` ; les coups
  lourds (≥ 20 % des PV max) et les overkills infligent des blessures
  (`RAIDER_WOUNDED`, ligne de gore selon le palier) qui saignent à chaque round
  (`RAIDER_BLEEDING`). La capture reste déclenchée par `lust >= maxLust` (palier `broken`).
- **Étendre :** nouveau palier ou nouvelle zone de blessure ? Modifie `packages/lust` ; le
  combat suit automatiquement.

### Domination — raider vaincue par la LUST
- **Où :** `packages/lust/src/domination.ts` (`Domination.forRaider(raider)`, une
  instance par raider), appelée par `packages/sim/src/battleSim.ts` via
  `dominate({ dominator, raider, outcome, act?, roll? })` (API objet d’options,
  garde `isVictory(outcome)`).
- **Règles :** une raider portée à `lust >= maxLust` est dominée par le monstre qui l’a
  brisée (dernier strikers de LUST, sinon premier monstre vivant). La domination réalise
  chacun des tags du monstre contre elle (`DominationRecord.acts`, lignes du catalogue
  `DOMINATION_LINES`, texte par tag avec placeholders `{monster}`/`{raider}`) et émet
  `MONSTER_DOMINATES` puis un `DOMINATION_ACT` par tag. Assets : image épinglée
  `raider.assets[tag]` sinon convention `/images/raiders/{id}/{tag}/{n}.webp`
  (`CONVENTION_VARIANTS`). La dominée quitte le combat :
  plus ciblable (`command`), plus active (`ACTOR_DOMINATED`), ignorée par
  `livingInvader`.
- **Plusieurs raiders :** si d’autres raiders combattent encore, la bataille continue et
  le monstre consacre sa prochaine activation à aller la dominer (file
  `pendingDomination`) ; l’outcome final (`raider-captured`) vise la dernière raider
  vaincue.
- **Scène du maître :** la capture par LUST instancie `Domination.forRaider` côté
  `apps/api` (`finishCurrentRaider`) ; la vue `capture-resolution` expose des actions
  `perform-domination` (anal/vaginal/oral/breast). Le résultat (`DominationSceneDto`)
  fetch les assets de la raider tag par tag et alimente la galerie de la scène.
- **Assets de statut :** `raiderStageAsset` (packages/lust) résout l’image de la raider
  selon son stade de lust — calm → `profile.webm`, puis `horny/`, `edging/`, `broken/`
  (assets épinglés `stageAssets` sinon convention). `battleDto` et `raidView` la
  recalculent à chaque rendu : le portrait évolue pendant le combat.
- **Étendre :** nouveaux tags ou lignes de domination ? Modifie `packages/lust`
  (`DOMINATION_LINES`) ; le combat suit automatiquement.

### Strategy — styles de combat
- **Où :** `packages/sim/src/battleSim.ts` (`COMBAT_STYLE_STRATEGIES`).
- **Pourquoi :** `physical`, `arcane`, `lust`, `control` ont chacun leur résolution de
  frappe (dégâts vs LUST, statuts `horny`/`entangled`, lignes de violation). Le
  `Record<CombatStyle, CombatStyleStrategy>` rend l'ajout d'un style **exhaustif à la
  compilation** : oublier un style casse le typecheck, pas le combat.
- **Étendre :** nouveau style ? Ajoute la valeur à `CombatStyle` (domain), puis une
  stratégie dans la map. Aucun `if/else` à modifier dans `BattleSim`.

### Command + Registry — actions du joueur
- **Où :** `apps/api/src/gameState.ts` (`RAID_COMMANDS`).
- **Pourquoi :** chaque action d'invasion (`advance-raid`, `cast-spell`,
  `end-battle-turn`, `battle-command`, `resolve-capture`…) est une commande
  `id + payload` enregistrée dans une map, exécutée par `applyGlobalAction`.
  Ajouter une action = ajouter une entrée, sans rallonger une chaîne de `else if`.
- **Note :** le front suit le même schéma (`DUNGEON_ACTION_HANDLERS` dans
  `apps/web/src/main.js`) : une action inconnue échoue explicitement des deux côtés.

### Observer / Event Queue — journal d'événements
- **Où :** `packages/sim/src/world.ts` (`World.dispatch`, `DomainEvent`).
- **Pourquoi :** le sim ne connaît ni l'UI ni le réseau : il publie des événements
  typés (`BATTLE_STARTED`, `MONSTER_ATTACKED`, `TRAP_TRIGGERED`, `RAID_CAPTURED`…).
  L'API les persiste (`state.raidEvents`) et les diffuse en SSE
  (`GET /dungeons/demo/raids/:id/events`). Consommateurs découplés.

### Factory Method — construction des états
- **Où :** `createRaidState` (`raidSim.ts`), `createBattle` (`battleSim.ts`),
  `createDungeon` (`domain/models.ts`).
- **Pourquoi :** initialisation centralisée et déterministe (invariants dès la création :
  initiative, ordre de tour, valeurs par défaut).

### DTO + Facade — frontière API
- **Où :** `packages/contracts` (DTO) et `apps/api/src/gameState.ts` (façade).
- **Pourquoi :** le web ne voit jamais les états internes du sim ; il reçoit des DTO
  projetés (`battleDto`, `raidView`). Le sim reste embarquable et testable sans serveur.

## Game patterns (Bobb Nystrom, *Game Programming Patterns*)

| Pattern | Implémentation |
| --- | --- |
| **Game Loop** | L'invasion est une boucle de tours : `RaidSim.step` / `endTurn` (un tour = une résolution), bornée par `MAX_RAID_STEPS` et `MAX_BATTLE_ROUNDS`. |
| **Update Method** | Chaque acteur est mis à jour par **activation individuelle** : `BattleState.activeActorId` / `turnIndex` pilotent la file d'initiative ; `BattleSim.endTurn` termine l'activation du Dungeon Lord puis résout les activations IA jusqu'à son prochain tour (jamais plusieurs rounds d'un coup). |
| **State** | Voir ci-dessus — états de rencontre et états de bataille (`outcome`). |
| **Event Queue** | Voir Observer ci-dessus — `World.dispatch` met en file les `DomainEvent`, lus par l'UI (journal) et le SSE. |
| **Replay** | Le journal d'événements par raid (`state.raidEvents`, diary, SSE) rejoue l'invasion ; les seeds déterministes (`SeededRandom`) rendent une invasion rejouable à l'identique. |

## Règles de contribution

1. Les états de rencontre se mutent **uniquement** via `EncounterController`.
2. Les styles de combat se résolvent **uniquement** via `COMBAT_STYLE_STRATEGIES`.
3. Une nouvelle action joueur = une entrée dans `RAID_COMMANDS` (API) + un handler dans
   `DUNGEON_ACTION_HANDLERS` (front) + une entrée dans les actions exposées par le DTO.
4. Toute logique de combat nouveau passe d'abord par un test dans
   `packages/sim/src/*.test.ts` (déterministe, seedé).

## Règles de room et de tour (invasion)

- **Room avec piège + monstre :** séquence fixe — entrée → piège `room_entry` (rencontre à
  un seul tour : effet du piège + une action joueur) → **puis** combat du monstre, sans
  réinitialiser l'état du Raider. Un occupant n'est jamais ignoré silencieusement.
- **Phases de déclenchement des pièges :** la policy reçoit l'événement réel du moteur
  (`room_entry` à l'entrée dans la room, `enemy_action` quand le Raider agit dans la room) —
  jamais la propre configuration du piège. `armed`, `cooldownUntilTick`, `delayTicks` et
  `lastTriggeredRaiderId` sont respectés par la policy.
- **Persistance des monstres :** la room est la seule source persistée des PV/états des
  monstres ; `syncMonstersToRoom` réinjecte PV et statuts avant chaque fin de combat. Un
  monstre à 0 PV reste en place (KO) mais ne recombat pas (`hp > 0` requis).
- **Dungeon Lord :** acteur de contrôle discriminé (`BattleState.lord`), sans PV, jamais
  ciblable ni commandable ; sa mort ne peut jamais finir un combat.
- **Slaves équipées :** `raidEquipped` charge la Slave dans l'équipe de défense à l'invasion
  (identifiant stable = `slave.id`) ; PV synchronisés après chaque combat, KO conservée dans
  la collection, récupération entre deux invasions.
