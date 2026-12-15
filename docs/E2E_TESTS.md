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

## Niveau 3 — E2E navigateur (non implémenté dans cette tranche)

Aucun framework E2E navigateur n'existait dans le dépôt. L'introduction de Playwright est programmée mais non engagée (contrainte : pas de dépendance inutile sans validation ; l'installation de navigateurs dans cet environnement n'est pas garantie). Périmètre prévu, dans l'ordre :

1. Configuration minimale Playwright au niveau du monorepo (`playwright.config.ts`, `webServer` pointant sur `apps/api/src/server.mjs` + serve statique `apps/web`).
2. Fixtures déterministes : `GameState` seedé, assets personnels absents (fallbacks de classe).
3. Scénarios prioritaires :
   - création de personnage → tutoriel complet ; création → tutoriel ignoré ;
   - navigation principale et retour ;
   - Séduire : réussite et échec métier (retour perceptible, fiche actualisée) ;
   - interaction PNJ indisponible (raison affichée) ;
   - achat avec ressources suffisantes / insuffisantes (coût affiché, refus explicite) ;
   - double clic sur une action (une seule résolution) ;
   - erreur API (toast, boutons réactivés) ;
   - sauvegarde / chargement ;
   - assets absents (portrait de fallback visible).
4. Règles : vérifier les mutations affichées (valeur du DTO rendue), pas seulement la présence d'un bouton dans le DOM.

## Environnement de smoke test local

`curl` bloqué dans le bac à sable : utiliser `node` (fetch natif) contre `pnpm dlx tsx apps/api/src/server.mjs` + serve statique `apps/web` (port 8000).
