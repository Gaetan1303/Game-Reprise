# E2E_TESTS — Validation des commandes et tests de bout en bout

## Niveau 1 — Tests de registre (implémentés, exécutés en CI vitest)

Ces tests remplacent un E2E complet pour la garantie « chaque action a un handler » :

| Test | Fichier | Garanties |
| --- | --- | --- |
| Registre serveur | `apps/api/src/commands-registry.test.ts` | Aucun id du contrat ne renvoie « Unknown dungeon action » via `applyGlobalAction` ; aucun id dupliqué dans les registres ; l'union `rooms.ts` est parsée depuis la source pour ne pas dévier du contrat |
| Registre frontend | `apps/web/src/game-api.test.js` | Chaque id du contrat a un handler `dungeonActionHandlers`/`roomActionHandlers` (allowlist `set-hero`) ; aucun handler orphelin |

Ils détectent automatiquement : action sans handler, handler sans contrat, id dupliqué, contrat modifié sans test à jour.

## Niveau 2 — Tests d'intégration HTTP (existants)

La suite vitest de `apps/api` (518 tests, 50 fichiers) couvre les parcours métier par `applyGlobalAction` : onboarding complet, difficulté, raid, capture, PNJ, ville, sin, talents, économie de fin de journée. Mutations réelles vérifiées sur `GameState` — pas de mock de résultat.

## Niveau 3 — E2E navigateur (Playwright, en place)

Configuration minimale ajoutée au monorepo :

- `playwright.config.mjs` : deux `webServer` — API (`tsx apps/api/src/server.mjs`, santé via `/health`) et serveur statique sans dépendance (`e2e/static-server.mjs` sur `apps/web`, port 8000) ; `reuseExistingServer: false` garantit un état déterministe (le `GameState` est en mémoire, recréé à chaque run).
- Script : `pnpm run test:e2e`.
- Navigateur : Chromium headless (installer `npx playwright install chromium` et `npx playwright install-deps chromium` sur une machine vierge).

Scénario couvert (`e2e/onboarding.spec.mjs`) :

- parcours menu principal → réveil des cendres → identité, avec **double clic maîtrisé** sur chaque action (une seule résolution, écran stable, mutations réelles vérifiées via le contenu rendu : titre de l'écran, champ Nom) ;

Scénarios prioritaires restants (même gabarit) :

- tutoriel complet puis tutoriel ignoré (`skip-tutorial`) ;
- navigation principale et retour ;
- Séduire : réussite et échec métier (ligne de résolution affichée, fiche actualisée) ;
- interaction PNJ indisponible (raison affichée) ;
- achat avec ressources suffisantes / insuffisantes (coût affiché, refus explicite) ;
- erreur API (toast, boutons réactivés) ;
- sauvegarde / chargement ;
- assets absents (composant portrait : placeholder `portrait-missing` visible).

Règles : vérifier les mutations affichées (valeur du DTO rendue), pas seulement la présence d'un bouton dans le DOM.

## Environnement de smoke test local

`curl` bloqué dans le bac à sable : utiliser `node` (fetch natif) contre `pnpm dlx tsx apps/api/src/server.mjs` + serve statique `apps/web` (port 8000).
