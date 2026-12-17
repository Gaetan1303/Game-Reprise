# Système social Helliyard V0.1 — Inventaire HEAD (phase 1, bloquante)

Date : 2026-12-16 · HEAD inventorié : `d8ba2fc` (« rework dialogue, CSS… ») · branche de référence : `origin/main`.

## Mise à jour post-fusion (2026-12-17, HEAD `3c1156e`)

| Validation | Résultat réel |
|---|---|
| `npx vitest run` | ✅ **602/602 verts** (les 34 échecs documentés ci-dessous sont corrigés par l'auteur du dépôt) |
| `pnpm run typecheck`, `pnpm run lint` | ✅ |
| CI GitHub (`c64df0f`, `e61d71f`, `3c1156e`) | ❌ `verify: failure` — plus sur les tests mais sur `pnpm build` : `stage-production.mjs` scannait `PNJ/` de façon inconditionnelle (ENOENT en CI, dossier gitigné) ; scan rendu tolérant |

Changements structurels à retenir pour les lots 3-8 (matrice §1 mise à jour en conséquence) :

- **Relations** : le module `apps/api/src/game/relations/` (types, engine, context, suspicion, incidents, modifiers, normalize) existe. `SocialRelation` porte les 8 dimensions bornées (`DIMENSION_BOUNDS`), `firstMetDay`, `encounterCount`, `discoveredTopics`, promesses, cadeaux, conflits, souvenirs, limites — le contrat conceptuel §5 du système social est couvert à ~90 % côté domaine.
- **Dialogue** : le module `apps/api/src/game/dialogue/` (state, engine, dto, normalize) implémente la session Visual Novel (§13) : ouverture, révision optimiste, tentative anti-farming (`attemptsToday`), effets datés, incident en attente, suspension/reprise persistée. Les actions sociales viennent de `packages/content/src/dialogue/actions.ts` (`SOCIAL_ACTIONS`, `DISCUSSION_TOPICS`).
- **Reste à brancher** : `packages/content/src/dialogue/lines.ts` (catalogue `NPC_VOICES`/`pickNpcLine`, lot 2) n'a **pas encore de consommateur métier** — l'engine produit encore des répliques template codées en dur. Le branchement (mapping npcId → voix + adaptation `LineSelectionContext` depuis `SocialRelation`) constitue le cœur du lot 3/4.
- **Packaging** : `stage-production.mjs` inclut désormais `PNJ/` (arbitrage auteur : les assets PNJ font partie du jeu) ; `slaves/`, portraits téléversés, secrets et sauvegardes restent dans la garde FORBIDDEN.

## 0. État du HEAD — résultats des tests de référence (instantané `d8ba2fc`, historique)

| Validation | Résultat réel |
|---|---|
| `npx vitest run` | ❌ **34 échecs / 587** (553 passent) — 3 fichiers : `apps/api/src/game/commands/atomicity.test.ts` (3), `apps/api/src/game/soul/soul.test.ts`, `apps/api/src/gameState.test.ts` |
| CI GitHub (`d8ba2fc`, `b38813c`, `a3ee50a`) | ❌ `verify: failure`, `windows: failure` sur les **trois derniers commits de main** |
| Cause apparente | Dérive des tests après les reworks récents : onboarding par étapes (message « La création d'identité n'est pas disponible à cette étape. » au lieu du refus d'apparence attendu), rework talents/LUST (soul), dialogue/CSS |

**Bloquant** : réparer la CI de main avant tout développement social (les tests servent de filet de non-régression pour les 8 lots).

## 1. Matrice existant / extension / nouveau / obsolète

### 1.1 Identité et personnalité

| Élément | Statut | Chemins réels |
|---|---|---|
| Registre central Character (id stable, jamais par nom) | **EXISTANT** | `apps/api/src/game/systems/characterRegistry.ts` (characterForSlave, registerCharacter, assertCharacterReference), `dungeon.characters: Map` (`packages/domain/src/models.ts`), `characterId` sur `Slave` |
| Contrat commun Raider/PNJ/Esclave | **EXISTANT** | `packages/domain/src/characterCore.ts` (identity/adult/faction/assets/stats) |
| Catalogues PNJ et personnages de ville | **EXISTANT** | `packages/content/src/npcs.ts` (NpcDefinition, `adult: true` validé), `packages/content/src/city/characters.ts` (CITY_CHARACTERS) |
| templateId / voiceId / instanceId | **NOUVEAU** | distinguer les trois (aujourd'hui `NpcDefinition.id` joue les trois rôles) |
| Profil fixe / évolutif (valeurs, tempérament, registre, limites) | **EXTENSION** | `SocialRelation.limits` existe ; profils à ajouter côté content (`packages/content/src/characters.ts`, `narrative.ts`) |
| Migration « aucun nouveau résident » | **EXISTANT** | `apps/api/src/game/persistence/migrations.ts` (migrateCharacterRegistry), `saveValidator.ts` (bloque plutôt que fusionne) |

### 1.2 Relations

| Élément | Statut | Chemins réels |
|---|---|---|
| Jauges orientées PNJ→héros, bornes validées | **EXISTANT** | `apps/api/src/game/relations/types.ts` : `SocialRelation` (subjectId→targetId) — **8 dimensions déjà présentes** : affinity, trust, respect, attraction, fear, suspicion, familiarity, hostility (l'énoncé en proposait 8 ; le domaine les possède déjà, ne pas dupliquer) |
| Métadonnées relationnelles | **EXISTANT** | firstMetDay, lastInteractionDay/Minute, encounterCount, discoveredTopics, promises, gifts, conflicts, memories, limits, questIds, events (types encounter/conversation/gift/seduction/promise/conflict/memory/power/incident/limit) |
| Moteur d'écriture | **EXISTANT** | `relations/engine.ts` (ensureRelations, applyRelationDelta, recordEncounter/Interaction/Gift) ; snapshot persisté optionnel `state.relations` (migration additive déjà gérée par absence → initialisation) |
| Statuts durables (ami, allié, rival, ennemi…) | **NOUVEAU** | dérivables des jauges existantes + événements ; incompatibilités et provenance à définir |
| Visibilité inconnu/qualitatif/exact selon connaissance | **NOUVEAU** | DTO actuel : `packages/contracts/src/dialogue.ts` (DialogueRelationViewDto) — à étendre |
| Dégressivité cadeaux, cooldowns | **PARTIEL** | `RelationGift` existe, `attemptsOf`/`countAttempt` (`dialogue/state.ts`) comptent les répétitions ; règles de dégressivité à écrire |
| ⚠️ Doublon à trancher | **ÉCART** | suspicion existe à deux endroits : `SocialRelation.suspicion` (individuelle) et `packages/domain/src/city.ts` `CityRelationshipStat.suspicion` (faction/établissement). Ne pas créer une troisième jauge. |

### 1.3 Mémoire

| Élément | Statut | Chemins réels |
|---|---|---|
| Journal structuré (id, jour, minute, type, lieu) | **EXISTANT** | `RelationEvent` (id, day, minute, type, description) ; `RelationMemory` minimal (id, day, description) |
| Souvenirs narratifs (tags, intensité, visibilité, expiration) | **EXTENSION** | enrichir `RelationMemory` |
| Rétention (20 entrées récentes, faits durables conservés) | **NOUVEAU** | politique à écrire ; précédent : `JOURNAL_KEEP = 40` dans `npc/chain.ts` |
| Historique UI distinct | **EXISTANT** | `DialogueHistoryEntry` (session) ≠ mémoire métier — séparation déjà respectée |

### 1.4 Dialogue contextuel et graphe

| Élément | Statut | Chemins réels |
|---|---|---|
| Sessions ouvrir/choisir/quitter + reprise | **EXISTANT** | `apps/api/src/game/dialogue/engine.ts` (openDialogueSession, executeDialogueAction), `state.ts` (DialogueStatus ACTIVE/SUSPENDED/CLOSED, suspendDialogue, ensureSessionAvailability, appendLine, history) ; commandes `commands/dialogue.ts` (start-dialogue, dialogue-action, dialogue-choice, end-dialogue) enregistrées dans `commands/global.ts` |
| Contrats DTO | **EXISTANT** | `packages/contracts/src/dialogue.ts` (DialogueDto, DialogueActionDto, DialogueRelationViewDto, DialogueHistoryEntryDto, DialogueActionResultDto, contexte PUBLIC/SEMI_PRIVATE/PRIVATE, portrait) |
| Actions sociales déclaratives | **EXISTANT** | `packages/content/src/dialogue/actions.ts` (SocialActionDef, SOCIAL_ACTIONS, DISCUSSION_TOPICS, socialActionById) |
| Délégation services métier | **EXISTANT** | engine.ts importe npcServiceCommand, npcSeduce/HypnotizeCommand (`commands/npc.ts`) — le dialogue appelle les commandes réelles |
| Temps de conversation | **EXISTANT** | consumeCityMinutes (`city/state.ts`), coûts dans SOCIAL_ACTIONS |
| Catalogue de lignes identifiées (id, conditions, poids, priorité, cooldown, fallback) | **NOUVEAU** | aujourd'hui les lignes sont générées dans engine.ts — à externaliser en data |
| Graphe narratif (id/version, nœuds, choix actionId, transitions, reprise) | **PARTIEL** | précédents existants : `packages/content/src/city/adventures.ts` (CityAdventureNodeDef/ChoiceDef, CITY_ADVENTURE_DEFINITIONS) et `packages/content/src/narrative.ts` (PROLOGUE_STEPS) ; moteur de graphe dans le dialogue à créer sur ce modèle |
| Validateur de graphe | **NOUVEAU** | précédent de style : `sins.test.ts` (test d'intégrité du catalogue) |
| RNG narratif séparé | **PARTIEL** | `packages/sim/src/rng/seeded.ts` (SeededRandom), `npcRoll` (déterministe jour+tick) — un RNG narratif dédié à créer |

### 1.5 Résolution et probabilités

| Élément | Statut | Chemins réels |
|---|---|---|
| Actions certaines vs incertaines | **PARTIEL** | SOCIAL_ACTIONS déclare disponibilité et coûts ; pas de distribution de résultats |
| Distribution à 6 résultats, poids = 100 %, chance affichée = exécutée | **NOUVEAU** | à créer ; précédent de reprise unique : `checkCityReceipt`/`recordCityReceipt` (`city/state.ts`, fingerprint d'idempotence) |
| Preview/exécution même distribution, requête dupliquée sans nouveau coût | **NOUVEAU** | le pattern receipts de la ville est la base à généraliser aux sessions |
| Compétences modifiant les chances | **EXTENSION** | `packages/content/src/skills.ts` (GeneralTreeId, TalentKind, SkillEffects, TalentContext) ; usage existant : sinTalentActiveRank dans npc/chain.ts |

### 1.6 Suspicion et information

| Élément | Statut | Chemins réels |
|---|---|---|
| Suspicion individuelle + paliers + décroissance | **EXISTANT** | `relations/suspicion.ts` : SUSPICION_TIERS 0/20/40/60/80/100 (Normal, Intrigué, Méfiant, Sur ses gardes, Alarmé, Incident), detectSuspicionTierCrossing (déclenche au franchissement, pas par tick), relaxSuspicion (par jours écoulés) |
| Incidents + résolution | **EXISTANT** | `relations/incidents.ts` (IncidentReaction, resolveIncident selon tempérament) |
| Portées lieu/ville/faction + transmission + déduplication | **NOUVEAU** | base : `packages/domain/src/city.ts` (CityRelationshipStat sur faction/lieu), chaosBp (`city/state.ts`) ; canal de transmission à créer |
| Infamie/chaos séparés | **PARTIEL** | chaos = chaosBp ; infamie absente |

### 1.7 Temps, autonomie, initiatives

| Élément | Statut | Chemins réels |
|---|---|---|
| Horloge en minutes + échéances | **EXISTANT** | `packages/sim/src/clock.ts` (VirtualClock, timers, bornes), `city/state.ts` (minuteOfDay, consumeCityMinutes, resetCityClock), daySystem |
| Coûts temporels par action | **EXISTANT** | world/activities.ts (minutes par activité, disabledReason), SOCIAL_ACTIONS |
| Agenda des PNJ (travail, repos, déplacement, disponibilité) | **NOUVEAU** | à créer sur VirtualClock ; npcAccessReason (`world/navigation.ts`) donne déjà des raisons d'indisponibilité |
| Interruption/reprise de conversation | **EXISTANT** | suspendDialogue/ensureSessionAvailability ; raid interrompt (à vérifier par test) |
| File d'initiatives PNJ/monde | **NOUVEAU** | dayEvents (`packages/content/src/dayEvents.ts`) + rollDay existants comme base |

### 1.8 Aventures des majeurs

| Élément | Statut | Chemins réels |
|---|---|---|
| Services pilotes | **EXISTANT** | `packages/content/src/npcs.ts` : tsunade (debt-quest), ino (sell-information, espionage), kaede (guard-duty), olga (arcane-consultation, black-market-spells), séraphine (oath church) |
| Aventures de ville (graphe choix/nœuds) | **EXISTANT** | `packages/content/src/city/adventures.ts` + exécution dans `city/commands.ts` |
| Arcs personnels persistants (branches, échéances, expiration) | **NOUVEAU** | à créer ; adosser aux services ci-dessus, aucune récompense fictive |
| Garde-fou adultes | **EXISTANT** | `requireAdult` (`packages/lust/src/bond.ts`), `adult: true` obligatoire dans npcs.ts |

### 1.9 Contrat API/UI et frontend

| Élément | Statut | Chemins réels |
|---|---|---|
| Commandes HTTP existantes (pas de nouvelle route nécessaire) | **EXISTANT** | POST rooms-actions / global via `applyGlobalAction`/`applyRoomAction` (`apps/api/src/gameState.ts` → `commands/global.ts` lignes 417-419) |
| Visual novel | **EXISTANT** | `apps/web/src/pages/dialogue.js` (overlay), `pages/world-pages.js` (bouton Parler), E2E `e2e/dialogue.spec.mjs` |
| Stale/revision/requestId, double-clic sans double débit | **PARTIEL** | cityCommandFingerprint couvre la ville ; sessions dialogue à équiper |
| Clavier/focus/responsive VN | **EXTENSION** | rework CSS récent (d8ba2fc) |

### 1.10 Persistance

| Élément | Statut | Chemins réels |
|---|---|---|
| Versionnage | **EXISTANT** | `persistence/snapshot.ts` (version 1|2), saveValidator, codec, migrations (migrateCharacterRegistry) |
| Champs sociaux optionnels (migration additive) | **EXISTANT** | `state.relations?`, `state.npcs?`, `state.dialogue?` tous optionnels dans `state/types.ts` |
| RNG persisté | **NOUVEAU** | SeededRandom recréé par jour/tick (`npcRoll`) ; persister la graine/le compteur si le social exige la reproductibilité stricte |

### 1.11 Obsolète / écarts à trancher

| Élément | Statut | Détail |
|---|---|---|
| `NPC_VOICES`, `NpcVoice`, `pickNpcLine`, `pickServiceLine` | **INEXISTANT au HEAD** | grep nul sur tout le repo. La spec les croyait existants (« conserver comme compatibilité ») : il n'y a **rien à conserver**, ils sont à créer (ou à retirer du contrat conceptuel). Ne pas restaurer d'ancienne architecture. |
| `apps/api/src/game/dialogue/engine.ts` et `../npcs.js` | **PRÉSENTS** | l'archive fournie avec la spec était obsolète ; le HEAD les possède |
| CI rouge de main | **ÉCART BLOQUANT** | 34 tests KO — dérive des tests après reworks onboarding/soul/dialogue, pas de preuve de bug production ; à confirmer et corriger avant lot 2 |
| Commit `a3ee50a` « inclure le dossier PNJ » | **ÉCART** | sans effet : `.gitignore` ligne `/PNJ` toujours active, 0 fichier PNJ tracké sur main. Si l'inclusion est voulue : retirer `/PNJ` du .gitignore puis `git add PNJ` (~66 Mo) — décision requise |
| Suspicion double (relation vs faction) | **ÉCART** | voir 1.2 — unifier la sémantique avant lot 5 |

## 2. Conclusion phase 1

- Le HEAD couvre déjà une part importante de la spec (relations 8 dimensions, sessions de dialogue, incidents/suspicion individuelle, horloge minutes, receipts idempotents, graphe d'aventures, VN frontend, migrations additives) — la matrice « extension » domine ; le « nouveau » se concentre sur : catalogue de lignes, graphes de dialogue, statuts relationnels, suspicion multi-portées, agenda PNJ, distributions de probabilités, visibilité, arcs des majeurs.
- Deux actions préalables : **réparer la CI de main** (34 tests) et **trancher PNJ** (inclusion réelle ou abandon).
- Valeurs de la section 17 de la spec : à arbitrer après correction de la CI, sur la base des jauges existantes (bornes [-100,100] proposées à confronter aux 8 dimensions actuelles déjà bornées à l'écriture).
