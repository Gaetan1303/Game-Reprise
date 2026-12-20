# PROGRESSION — Rapport d'implémentation P0

## Livré

Branche locale chantier/p0-progression-lust, base 37ee0ad. Les travaux consolidés couvrent :

- Attribution des PG, PS et points de caractéristiques par le registre commun ; progression de niveau et maîtrise intégrées.
- Enregistrement des gains d'XP identifiés et prévention du double crédit.
- Attribution individuelle des paliers de Souillure, y compris les seuils multiples.
- Dépenses et remboursements PG/PS/caractéristiques via le service commun.
- Reçus permanents des commandes et transactions de progression, de combat et des commandes LUST concernées.
- Historique persistant des récompenses, dépenses et XP et projection récente dans la fiche Héros.
- Sauvegardes historiques préservées, normalisation des nouvelles entrées et aucune réattribution rétroactive.

## Équilibrage

Budgets appliqués avant et après identiques (140 PG et 200 PS au maximum des sources accessibles actuelles). Les corrections rétablissent les paliers précédemment omis lors d'un franchissement multiple. Les valeurs de Souillure, coûts des actions, prix des talents et seuils de maîtrise restent définis par les catalogues existants.

## Vérifications

- pnpm typecheck : réussi.
- pnpm lint : réussi.
- pnpm test : 947 tests réussis, 113 fichiers.
- pnpm build : réussi, manifeste de distribution généré.
- pnpm test:e2e e2e/hero-progression.spec.mjs e2e/onboarding.spec.mjs : 3 tests réussis.
- git diff --check : réussi.

## Fichiers principaux

- apps/api/src/game/progression/{types,rewards,normalize,spending,receipts}.ts
- apps/api/src/game/soul/{architecture,context,sanctuary}.ts
- apps/api/src/game/systems/hero.ts
- apps/api/src/game/sins/engine.ts
- apps/api/src/game/commands/{global,hero,raid,capture,rooms}.ts
- apps/api/src/game/raid/raiders.ts, npc/perks.ts, state/rollback.ts
- apps/api/src/game/dto/heroProgression.ts
- packages/contracts/src/hero-progression.ts
- apps/web/src/{game-api,main}.js, apps/web/src/ui/hero-progression.js
- apps/api/src/game/progression/rewards.test.ts et apps/api/src/game/commands/progressionReceipts.test.ts
- PROGRESSION_AUDIT.md, PROGRESSION_V1.md, PROGRESSION_ECONOMY.md, POINTS.md

## Restant

La livraison du P0 complet nécessite les arbitrages exposés dans PROGRESSION_ECONOMY.md. La règle de choix du pouvoir de rang I doit correspondre à un catalogue où les deux pouvoirs de la voie sont déjà accessibles. La répartition des budgets historiques, des PS de chapitre, des défis et des nouveaux jalons de gameloops doit être validée avant modification des gains en vigueur. La recette de ces nouvelles acquisitions et récompenses n'a donc pas été exécutée.
