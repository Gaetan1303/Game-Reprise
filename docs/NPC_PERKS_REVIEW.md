# NPC_PERKS_REVIEW — Revue d'audit de la tranche « CITY, NPC PERKS & GAMELOOP HARDENING »

Commit audité : `52df4a95134fb789b8ff6e6457ef19046a831227` (HEAD de `main` au démarrage).
Branche : `vibe/city-npc-hardening-b4b3fb` (jamais fusionnée automatiquement dans `main`).

## Anomalies confirmées et corrections

### (a) Instantanés de transaction incomplets — corrigé
**Constat** : `withNpcTransaction` (`npc/commands/npc.ts`), la transaction urbaine (`city/commands.ts`) et `snapshotMutation` (`city/lifecycle.ts`, troisième implémentation) ne sauvegardaient **ni** `player` (XP, niveau, points, ressources, cohérence), **ni** `relations`, `day`, `slaveRooms`, `domainInventory`, `craftingHistory`, `dialogue`, `encyclopedia`. Or `runPerkService` accorde de l'XP (`addPlayerExperience`) et des matériaux : une exception après la récompense laissait la récompense en place alors que le reste était restauré.
**Correction** : nouveau module partagé `apps/api/src/game/state/rollback.ts` (`captureRollback` / `restoreRollback` / `runInTransaction`) couvrant donjon, héros, ville, PNJ, relations, dialogue, jour, salles d'esclaves, inventaire de domaine, historique de fabrication, encyclopédie, drapeaux, indices, heat de recherche, surface, vue active, position urbaine, compteurs (idSequence, clockTick). Les trois sites de transaction ont été refactorés dessus ; `dungeon`/`player`/`city` sont restaurés par `Object.assign` (identité des références préservée). `withNpcTransaction` est réduite à un passage vers `runInTransaction`.
**Tests** : `state/rollback.test.ts` (3 tests) — exception déclenchée **après** l'attribution d'une récompense (XP +120, écriture au ledger, cohérence, mana, heat, drapeau, graine, minute, tick, séquence, version) → tout restauré ; relations/NTR annulées ; `applyCityEffects` avec échec en milieu de liste (or dépensé puis matériaux manquants) → or et journal restaurés.

### (b) Rollback de fin de journée sans drapeaux narratifs — corrigé
**Constat** : le rollback de `endDay.ts` ne couvrait pas `storyFlags`, alors que `resolveNpcPerksDay` et `resolveNpcPsycheDay` en mutent (mariage de l'aubergiste, propagation du clergé). Un échec technique en fin de résolution laissait des drapeaux posés par une journée annulée.
**Correction** : `resolveEndDay` utilise `captureRollback` + un instantané des champs propres à la journée (`knownSpellIds`, `preparedSpellIds`, `raidEvents`, `activeRaid`, `dayEvent`, `missions`) ; le `catch` restaure tout + les compteurs.

### (c) Directive de gouvernance contournant `applyChaosDelta` — corrigé
**Constat** : `cityGovernCommand` (`city/commands.ts`) écrivait `city.chaosBp` en direct : un palier du `CITY_STAGE_LADDER` pouvait être franchi sans être enregistré dans `reachedStages` ni resynchroniser `city.mode`.
**Correction** : la directive passe par `applyChaosDelta(state, city, directive.chaosBpDelta)` comme tout le reste (événements, messe noire, contrebande, avantages).
**Tests** : `city.test.ts` — directive `tighten-magic-control` (+500 BP) depuis 1 900 franchit « whispers » (2 000) : `reachedStages` contient le palier et le journal le note.

### (d) PNJ capturée encore joignable en ville — corrigé
**Constat** : `npcAccessReason` (`world/navigation.ts`) centralisait mission/découverte/décès/lieu/horaire mais pas le statut de capture : une PNJ `captured`/`detained`/`enslaved` dans `dungeon.characters` restait joignable pour ses services.
**Correction** : garde sur le statut du personnage avant la vérification de découverte.
**Tests** : `npc.test.ts` — capturée → message « donjon » ; décédée connue → message « décédée ». Le statut de capture n'est pas déduit du seul `NpcMood`.

### (e) Duplication libellés / durées / coûts frontend — corrigé
**Constat** : `apps/web/src/pages/world-pages.js` embarquait `NPC_SERVICE_LABELS` en dur (libellés, « 10 or », durées de purification 60/30 dupliquées trois fois).
**Correction** : registre typé unique `NPC_SERVICE_REGISTRY` (`packages/content/src/npcServices.ts`, 19 services ; durées des perks tirées de `NPC_PERK_TUNING`, coût `sell-information` = 10 or) ; le DTO des actions de service fournit `label` + `minutes` (`dto/dungeon.ts`) ; le temps consommé vient du registre (`npcServiceMinutes`) ; le frontend affiche `payload.label ?? service` et `payload.minutes ?? 30` sans constante propre. Services historiques préservés (mêmes identifiants, mêmes durées effectives).
**Tests** : `npcServices.test.ts` (3 tests) — couverture du catalogue (tous les ids de l'union `NpcServiceId`), durées historiques + libellés uniques, coût du renseignement.

### (f) `resolveDaily` ré-entrant — corrigé
**Constat** : aucun garde d'idempotence au niveau de la résolution journalière : un double appel (double clic, relance réseau) doublait revenus, propagations et récompenses avant le raid.
**Correction** : garde en tête de `resolveDaily` sur `city.lastResolvedDay === state.day` (refus explicite en français). Sûr : le seul incrément de jour du jeu est post-raid (`raiders.ts`) et `resolveCityDay` n'est appelée que par `resolveDaily`.
**Tests** : `systems/gameloop.test.ts` (2 tests) — (a) second `resolveDaily`/`resolveEndDay` refusés pendant le raid, journal inchangé ; (b) interruption = sauvegarde entre deux cycles, reprise, journée suivante résolue une fois, second appel refusé.

## Validations réellement exécutées (tranche lots 1-5)

- `npx vitest run` : **697/697 tests verts** (687 à l'ouverture de la tranche + 10 nouveaux : rollback 3, registre 3, gameloop 2, accès PNJ capturée 2).
- `pnpm run typecheck` (tsc ×2) : OK.
- `npx eslint --no-error-on-unmatched-pattern apps packages` : OK.
- `pnpm build` : OK (tsc + staging, manifeste 4 025 fichiers SHA-256).
- Smoke HTTP de la distribution (`scripts/smoke-http.mjs build`) : OK (/**health** 200, Host étranger rejeté).
- Playwright (4 tests) : **4/4 verts** — dialogue Visual Novel, progression héros, 2 tests de prologue V0.4. Les échecs E2E onboarding observés précédemment en CI (run `main` 50019818858) ne se reproduisent plus après les correctifs intégrés sur `main`.

## Lots non traités dans cette tranche

- **LOT 6 (équilibrage)** : analyse seule demandée, aucune valeur modifiée. Points relevés pour arbitrage futur : prix des monstres vs revenus de guilde, plafonds journaliers par PNJ/service/faction, remboursement des monstres si le prix évolue (à vérifier lors d'une tranche dédiée).
- **LOT 7 (E2E infiltration/événements), LOT 8 (character core), LOT 9 (sanctuaire : compteur unique `soul.prepared`/`trapPrepared`), LOT 10 (assets/production)** : non commencés.

## Arbitrages et décisions

- L'échec métier (ressource manquante, condition non remplie) reste un refus normal sans rollback global ; seul l'échec technique restaure l'état complet — conformément à la consigne.
- `docs/ASSET_SYSTEM.md`, `docs/CHARACTER_CONTRACTS.md` et `docs/PRODUCTION.md` n'ont pas été touchés : aucun changement de cette tranche ne les concerne (pas d'assets, pas de contrats de personnages modifiés, pas de chaîne de production modifiée).
- Le registre de services vit dans `packages/content` (et non dans l'API) pour rester consommable par le DTO et le frontend sans dépendance croisée.
- Aucune règle de conquête urbaine, aucun lore et aucune valeur d'équilibrage modifiés.
