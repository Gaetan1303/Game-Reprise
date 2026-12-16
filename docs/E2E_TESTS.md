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

La fixture `e2e/fixtures.mjs` démarre un serveur compilé par test avec l’API et l’interface sur le même port. Chaque processus utilise un état isolé. Les commandes et prérequis sont dans le [README](../README.md#vérifications-et-build).

Scénarios couverts

- `e2e/onboarding.spec.mjs` vérifie le menu, la maîtrise du double clic, la saisie du nom, le choix de classe et l’arrivée au Premier Éveil.
- `e2e/hero-progression.spec.mjs` vérifie la préparation, l’achat et l’équipement d’un talent, le refus d’une action obsolète, la persistance et l’affichage mobile.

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
