# Rapport — Production Hardening & Global Fix

Branche : `fix/production-hardening` (jamais fusionnée dans `main` automatiquement).

## Commit initial

- **Commit audité dans la demande** : `02f8e51` (« Les huit onglets, le catalogue Skills et le grimoire… »).
- **HEAD réel au démarrage de la branche** : `7c94419` (fusion PR #31 `feature/relations-dialogue-vn`). `02f8e51` est un ancêtre du HEAD : la mission a été exécutée sur le HEAD courant, comme exigé (« Vérifier le HEAD actuel avant toute modification »).
- En cours de mission, la branche `vibe/fix-pnj-assets-b4b3fb` (assets PNJ gitignés, trop volumineux) a été fusionnée ; les conflits sur `apps/api/src/game/npc/assets.ts`, `npc.test.ts` et `world.test.ts` ont été résolus en conservant la version avec **fallbacks de portraits de classe** (sur-ensemble du scan tolérant).

## Anomalies confirmées

| # | Anomalie | Lot | Gravité |
|---|----------|-----|---------|
| 1 | `http-server.mjs` servait `Access-Control-Allow-Origin: *` et n'exigeait ni Host ni Origin de confiance : DNS rebinding possible depuis un navigateur distant | 1 | critique |
| 2 | Aucune validation de Content-Type ni de taille de corps ; erreurs internes (code système, non-Error) renvoyées telles quelles au joueur | 1 | majeure |
| 3 | `commit-character` appliquait `updateHero` **avant** de valider l'apparence et le portrait : un échec laissait un état partiellement muté | 2 | majeure |
| 4 | Aucune sérialisation des mutations concurrentes : deux POST simultanés pouvaient entrelacer leurs écritures d'état | 2 | majeure |
| 5 | `amenityDetailDto` (GET) accordait le sort `spank` en mutant l'état : un simple survol de l'aménité persistait une donnée de jeu | 3 | majeure |
| 6 | Les GET `/dungeons/demo` et `/dungeons/demo/encyclopedia` appelaient `syncEncyclopediaKnowledge` : lecture avec effet de bord persistant | 3 | majeure |
| 7 | `assets.ts` exécutait `readdirSync` sur `PNJ/` au chargement de module : crash ENOENT quand le dossier est absent (CI) | fusion | bloquante CI |
| 8 | La distribution ne contenait pas `sharp` : `node build/... --play` échouait en `ERR_MODULE_NOT_FOUND` | 7 | bloquante |
| 9 | Le fork E2E héritait du `PORT` de l'environnement : le serveur de jeu démarrait sur un port autre que celui attendu par Playwright | 5/7 | bloquante E2E |
| 10 | `stage-production.mjs` copiait les WebP de `PNJ/` depuis le disque même dé-trackés : ressources personnelles dans la distribution | 7 | majeure |
| 11 | CI : aucun smoke HTTP, aucun job Windows, aucune validation de l'archive ; l'artifact référençait `build/PNJ`/`build/slaves` désormais absents | 8 | mineure |

## Corrections réalisées

- **Lot 1 — Sécurité HTTP** (`apps/api/src/http-server.mjs` réécrit) : fabrique `createHttpServer` + `startHttpServer` testables, `HttpError` typé, garde `assertTrustedRequest` **avant tout service** (Host réduit au loopback, Origin acceptée seulement si loopback/port lié ou allow-list `GR_ALLOWED_ORIGINS`), CORS wildcard supprimé, `readJson` (415 sans JSON, 413 corps > 1 Mo, 400 JSON invalide), mapping d'erreurs : `HttpError` → son statut, plain `Error` (refus de gameplay) → 400 avec message, `TypeError`/`RangeError` → 400, erreurs système/non-Error → 500 générique + `console.error` (jamais exposées). Port/hôte externalisés (`PORT`/`HOST`, défauts 3001/127.0.0.1).
- **Lot 2 — Atomicité** : `commit-character` valide apparence (`APPEARANCE_PRESETS`) et portrait (`portraitById`) **avant** `updateHero` ; verrou de mutation (chaîne de promesses `withMutationLock`) autour des 5 routes de mutation HTTP ; `return await` pour que le catch attrape réellement les rejets.
- **Lot 3 — DTO et persistance** : mutation `knownSpellIds.add('spank')` retirée de `amenityDetailDto` (le sort est déjà accordé à l'initialisation `factory.ts`/`save.ts`, et `raid/start.ts` couvre les sessions résidentes) ; `syncEncyclopediaKnowledge` retiré des GET (conservé après mutation et à la restauration) ; test de pureté par comparaison d'`exportSave` avant/après DTO.
- **Lot 4 — Héros et Sanctuaire** : audit `powerRules/charge/access/sanctuary` — codes sains (reset-talent rembourse exactement PG/PS, learn valide avant mutation, receipts anti-replay, configure revalidé à l'échéance du pacte). Tests : limite des pièges (`slotLimits.trap` = 3), refus hors Sanctuaire, bascules `prepared`/`trapPrepared` **indépendantes** (documenté par test), catégories de charge réellement implémentées (seule `signature` est facturée ; `skill`/`spell`/`pact` à 0). Aucun coût inventé.
- **Lot 5 — Interactions globales** : matrice `docs/ACTION_MATRIX.md` (115 actions donjon + 19 room actions, toutes CONNECTED sauf `open-faction-war`/`open-sewer` NOT_IMPLEMENTED, vues inatteignables) ; gardes existants (`commands-registry.test.ts`, `apps/web/src/game-api.test.js`) ; **validation en navigateur réel** : 3 specs Playwright vertes (onboarding, progression héros/Skills-Talents, dialogue Visual Novel avec boutons Parler/Saluer sans rechargement).
- **Lot 6 — Character Core** : contrat commun `packages/domain/src/characterCore.ts` (identité id/nom/adult, faction, assets portrait, stats en dictionnaire) + adaptateurs de lecture purs `characterCoreOf`/`slaveCoreOf`/`npcCoreOf`. Les résolveurs métier (raid, chaîne NTR, domesticité) restent spécialisés ; les identifiants (`characterId`, `originNpcId`, `originRaiderId`) sont préservés. Test dédié : **You ne possède aucun champ HP** (`hp`/`maxHp`/`raidHp`) et n'est pas inscrit au registre des personnages.
- **Lot 7 — Production** : `stage-production.mjs` installe les dépendances de production (`sharp`) dans la distribution (exécutable telle quelle) ; **manifeste SHA-256** `build/manifest.json` (2 504 fichiers) ; **garde anti-fuite** (échec si `PNJ/`, `slaves/`, `data/portraits`, `.env`, sauvegardes `*.save|bak|sqlite3` dans la distribution) ; `Jouer.cmd` privilégie un `runtime/node.exe` embarqué avant le Node système ; doc `PRODUCTION.md` mise à jour (exclusion PNJ/slaves, manifeste, runtime embarqué, procédure sauvegardes :8000 déjà documentée et conservée).
- **Lot 8 — GitHub Actions** : `ci.yml` enrichi (smoke HTTP de la distribution, job Windows typecheck+vitest, job packaging : zip + `sha256sum` + extraction + validation du manifeste + smoke depuis l'archive extraite) ; nouveau `release.yml` **en brouillon** (`workflow_dispatch`) : build, runtime Node 24 win-x64 embarqué, smoke, zip + SHA-256, validation d'archive, **GitHub release en draft** — aucune publication réelle.

## Fichiers modifiés (hors fusion PNJ et retraits de fichiers dé-trackés)

`.github/workflows/ci.yml`, `.github/workflows/release.yml` (nouveau), `.gitignore`, `apps/api/Jouer.cmd`, `apps/api/src/http-server.mjs`, `apps/api/src/server.mjs`, `apps/api/src/game/commands/global.ts`, `apps/api/src/game/dto/amenities.ts`, `apps/api/stage-production.mjs`, `docs/PRODUCTION.md`, `e2e/fixtures.mjs`, `packages/domain/src/index.ts`, `scripts/smoke-http.mjs` (nouveau), `scripts/verify-artifact.mjs` (nouveau), `packages/domain/src/characterCore.ts` (nouveau).

## Tests ajoutés

| Fichier | Tests | Objet |
|---|---|---|
| `apps/api/src/http-server.test.mjs` | 18 | Sécurité HTTP : CORS, Host/Origin 403, 415/413/400/404, 500 générique, sérialisation des mutations concourantes, round-trip save |
| `apps/api/src/game/commands/atomicity.test.ts` | 3 | `commit-character` : apparence/portrait invalides n'appliquent rien |
| `apps/api/src/game/dto/purity.test.ts` | 3 | DTO purs (aucune mutation de `exportSave`) |
| `apps/api/src/game/soul/preparation.test.ts` | 5 | Limites de pièges, accès Sanctuaire, bascules prepared/trapPrepared, catégories de charge |
| `packages/domain/src/characterCore.test.ts` | 4 | Contrat commun Raider/PNJ/Esclave, copie défensive des stats, assets null assumés |
| `apps/api/src/game/characterCore.test.ts` | 3 | You sans HP et hors registre, projection des 3 familles dans le contrat |
| E2E Playwright (existants, revalidés) | 3 | Onboarding, progression héros, dialogue VN en navigateur réel |

Aucun test historique supprimé ; les attentes PNJ conditionnelles (dossier `PNJ/` présent ou absent) proviennent de la fusion `vibe/fix-pnj-assets-b4b3fb` et acceptent les deux chemins (assets réels ou fallbacks de classe).

## Résultats réels des validations (exécutées sur cette branche)

| Validation | Résultat |
|---|---|
| `pnpm run typecheck` (tsc ×2) | ✅ 0 erreur |
| `pnpm run lint` (ESLint + boundaries) | ✅ 0 erreur |
| `npx vitest run` | ✅ **587 tests, 59 fichiers** (commit audité : 530 → +57, aucune suppression) |
| `pnpm run build` | ✅ distribution `build/` + `manifest.json` (2 504 fichiers) |
| `node scripts/smoke-http.mjs build` | ✅ /health 200, Host étranger rejeté (403) |
| `node scripts/verify-artifact.mjs build` | ✅ 2 504 fichiers conformes ; détection vérifiée sur archive corrompue volontairement |
| `npx playwright test` | ✅ 3 specs passées (19,5 s), serveur de production buildé |

## Interactions encore cassées

- `open-faction-war` et `open-sewer` : commandes NOT_IMPLEMENTED, vues inatteignables (cartes « à connecter ») — **décision de game design requise**, non contourné par de faux résultats.
- `learn`/`title`/`reset-talent` n'exigent pas d'être sur la vue Sanctuaire (contrairement à `prepare`) : harmonisation à arbitrer.

## Contrats mutualisés

`packages/domain/src/characterCore.ts` : `CharacterIdentity`, `CharacterAssets`, `CharacterCore`, `NpcLike` + adaptateurs purs (`characterCoreOf`, `slaveCoreOf`, `npcCoreOf`). Communs couverts : identité, faction, assets, statistiques. Restent par famille : statuts (CharacterStatus / allégeance NTR / job esclave), acts (lustActs PNJ), relations (`CharacterRelationship` / holder NTR / `origin*Id`), capacités (skills esclaves, services PNJ) — non fusionnés volontairement.

## Limitations de la distribution

- Le runtime Windows x64 embarqué (`runtime/node.exe`) est **assemblé par le workflow de release en brouillon** ; la distribution `build/` locale suppose Node 24 + pnpm disponibles (le lanceur retombe sur le Node système).
- Les ressources personnelles `PNJ/` et `slaves/` (gitignées, volumineuses) sont absentes de toute distribution : l'interface sert les portraits de classe de remplacement ; une future option de pack d'assets séparé reste à décider.
- La validation Windows native (double-clic `Jouer.cmd`, runtime embarqué) reste à exécuter sur une machine Windows réelle ; le job CI `windows` couvre typecheck + tests mais pas le lancement graphique.
- Les sauvegardes étant liées à l'origine du navigateur, l'import des parties `127.0.0.1:8000` passe par l'export/import JSON de sauvegarde ou le lancement à deux terminaux (documenté dans `docs/PRODUCTION.md`).

## Décisions de game design restantes

1. Faction war et égouts : connecter les cartes ou retirer les points d'entrée.
2. Vol des PNJ « essentiels » : conditionné à `questActive`, quêtes à écrire.
3. « Saboter −25 % » : aucune stat de défense de ville côté données (valeurs retournées).
4. Harmonisation vue active pour `learn`/`title`/`reset-talent`.
5. Catégories de charge `skill`/`spell`/`pact` non facturées : prévu pour les futurs contenus, coûts à ne pas inventer avant leurs consommateurs.
6. Un pack optionnel d'assets personnels (PNJ/slaves) pour les joueurs qui le souhaitent.
