# REFACTOR_REPORT — Rapport final de la refactorisation globale

## Références

- Commit initial inspecté : `d8b9d2f` (chantier Player Core, base distante `origin/main` = `6c39a39`).
- Branche de travail : `feature/global-interaction-refactor` (depuis `main`), commits :
  - `eea7ad0` — Revue corrective Player Core (marché noir, feature flags, fallbacks PNJ, coûts, docs) ;
  - commit documentaire ;
  - `068dcd4` — Raccord des fallbacks PNJ à la restructuration des raiders ;
  - `395cc4b` — Retour perceptible pour purification, recrutement par dette et réglage NTR (phase 2) ;
  - `14ab286` — Correction de l'encodage des libellés des pages monde (phase 6) ;
  - `4e6cafe` — Scission des contrats : `actions.ts` et `characters.ts` (phase 3) ;
  - `dd036cd` — Service partagé de résolution des visuels de classes (phase 4) ;
  - `eddf241` — Composant portrait réutilisable avec repli générique (phase 6) ;
  - commit E2E Playwright (phase 7).
- Aucun merge dans `main`, aucun push sans validation.

## Bilan des interactions

| Mesure | Valeur |
| --- | --- |
| Interactions recensées (contrat) | 134 (115 `DungeonActionId` + 19 `RoomActionId`) + interactions UI locales documentées |
| Interactions cassées confirmées | 8 (A1, A2 ×6 commandes comptées en 2 anomalies d'écran, A3, A4, A5, A6, A7) |
| Interactions corrigées | 8 groupes : `sin-lust-act`, 6 × `sin-*`, retrait `raise-demon`, dispatcher commun, feedback PNJ (phase 1), retours manquants `npc-purify`/`npc-recruit-dette`/`npc-setting` (phase 2), 2 tests de registre |
| Interactions encore verrouillées / non implémentées | 2 (`open-faction-war`, `open-sewer` — jamais émises, vues descriptives ; décision de game design requise) |
| Actions de navigation pure | CONNECTED via contrat, aucune impasse détectée |

## Contrats mutualisés

- Aucune duplication créée ; le modèle canonique `Character` de `packages/domain` est documenté comme référence (`CHARACTER_CONTRACTS.md`).
- Contrat de résultat commun : `{ dungeon: DungeonDto }` + `result.line` affiché par le runner — un seul format, pas de DTO intégral imposé inutilement.
- Scission de `rooms.ts` par domaine : programmée, non engagée (compatibilité des exports publics préservée).

## Duplications supprimées

- Mécanismes d'exécution concurrents fusionnés dans `apps/web/src/ui/command-runner.js` (attente, erreurs, refresh).
- Registre mort `raise-demon` retiré du contrat.

## Migrations réalisées

Aucune migration de données : le format de sauvegarde est inchangé, les identifiants historiques préservés, `version`/`revision` continuent de garantir la cohérence. Compatibilité anciennes sauvegardes non régressée (suite verte).

## Fichiers modifiés (phase 1 + docs)

- `apps/web/src/game-api.js` — handlers `sin-lust-act` + 6 `sin-*` ; tests.
- `apps/web/src/main.js` — dispatcher commun pour `runNpcAction`/`runDungeonAction`, affichage de `result.line`.
- `apps/web/src/ui/command-runner.js` — nouveau (exécution commune).
- `packages/contracts/src/rooms.ts` — retrait `raise-demon`.
- `apps/api/src/commands-registry.test.ts`, `apps/web/src/game-api.test.js` — nouveaux tests de registre.
- `docs/` — 11 documents de cette tranche (+ `PLAYER_CORE_REVIEW.md`, `SKILLS_AUDIT.md` de la tranche précédente).

## Résultats réels des tests

- `pnpm run typecheck` : OK (2 projets tsc).
- `pnpm run lint` : OK (ESLint, 0 erreur — boundaries compris).
- `pnpm test` : **523 tests / 51 fichiers, tous verts** (baseline Player Core : 514/47 ; +9 tests de registre, non-régression et service d'assets).
- `pnpm run test:e2e` : **1 scénario Playwright vert** (onboarding complet avec double clic maîtrisé, Chromium headless).

## Régressions restantes

Aucune connue. Limitations documentées (non-régressions assumées) :
- A9 : coût du `refresh()` (4+ GET par action) et réinitialisation des sélections Issues d'un état serveur.
- E2E navigateur non implémenté (voir `E2E_TESTS.md`).

## Décisions de game design nécessaires

1. **Guerre de factions** : état de guerre persistant, actions financer/saboter/corrompre (`open-faction-war` existe mais jamais émise).
2. **Égouts / conquête** : étapes de conquête à connecter au scheduler du moteur (`open-sewer`).
3. **Dialogues PNJ** : contenu des interactions Parler/Consulter/Demander une quête (moteur prêt, contenu non spécifié).
4. **`trueclasse.md`** : propositions design non implémentées — à valider avant tout codage.

## Travaux restants

1. Phases 4–5 complémentaires : service d'assets commun unique (fusion `npc/assets.ts` + `raid/images.ts`), émission réelle des vues faction-war/sewer.
2. Phase 6 : componentisation UI (portraits, tooltips de coût).
3. Phase 7 : scénarios E2E complémentaires (Séduire réussite/échec, achat, sauvegarde/chargement, erreur API — gabarit en place).
4. Renommage du dossier `images/classes/witch/Nouveau dossier` (URL avec espace) — côté utilisateur.
