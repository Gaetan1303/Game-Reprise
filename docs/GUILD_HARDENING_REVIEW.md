# GUILD_HARDENING_REVIEW — Revue d'endurcissement guilde & transactions

Référence : mission « GUILD & TRANSACTION HARDENING V0.2 », branche `vibe/guild-transaction-hardening-b4b3fb` (PR #39), base 617d891.

## Anomalies confirmées et corrections

| # | Constat | Correction |
|---|---------|------------|
| 1 | La disponibilité PNJ était revalidée **après** la reprise de session : une remise en attente court-circuitait les vérifications (capture, décès, mission, horaires) | `npcAccessReason` validé avant toute ouverture/reprise (`dialogue/engine.ts`), puis revalidé à chaque action sociale |
| 2 | Une session suspendue pouvait être écrasée par une nouvelle conversation | File persistante `state.dialogueQueue` (versionnée dans les sauvegardes) ; promotion automatique à la clôture (`advanceDialogue`) |
| 3 | Les adieux de remise étaient joués pendant la scène d'ouverture | `buildTurnIn` expose `farewell` séparément ; joués après le choix, puis clôture automatique |
| 4 | Les répliques du héros portaient le marqueur interne `you` | `turnInSpeakerName` : `state.player.name` dans l'historique et le DTO |
| 5 | Les activités du monde n'avaient pas de transaction englobante (versement d'or possible sans remise si panne) | `runInTransaction` dans `applyWorldActivity` ; test d'exception après versement avec `exportSave` strictement identique |
| 6 | Une mission de combat pouvait passer à « prêt » par consommation de temps (anciennes sauvegardes) | Verrou `COMBAT_CATEGORIES` explicite, appliqué aussi au survey des contrats déjà acceptés |
| 7 | Les 4 contrats de base n'avaient aucune entrée `GUILD_MISSION_TEXTS` : briefing/tip/journal silencieusement ignorés par `logMission` | Textes ajoutés (cohérents avec les scènes de remise existantes) + test d'audit qui échoue si un contrat jouable perd ses textes |
| 8 | Aucun test de non-régression sur la disponibilité des avantages après décès | Tests `perks.test.ts` : décès → avantages perdus ; absence temporaire → avantage conservé |

## Invariants vérifiés sans modification

- **`applyChaosDelta` / `resolveCityDay`** : bornes, paliers, mode et stabilité déjà couverts par la PR #38 (`city.test.ts`, `actionEvents.test.ts`, `docs/CITY.md`) — aucun écart trouvé.
- **Anti double-récompense** : `requestId` urbain (rejouer une même remise sans second débit) et statut `claimed` déjà en place ; couverts par `world.test.ts` (E) et `city.test.ts`.
- **`resolveNpcPerksDay`** : mariage de l'aubergiste brisée et contrebande de la Réceptionniste déjà testés (`perks.test.ts`).

## Tests réellement exécutés

- `pnpm run typecheck` (tsc + tsconfig.game) : OK.
- `npx eslint --no-error-on-unmatched-pattern apps packages` : OK.
- `npx vitest run` : **727 tests / 85 fichiers au vert**, dont :
  - `world.test.ts` (21) : remises successives, file de remises, remise interrompue puis reprise, file survivant à la sauvegarde, exception après versement d'or, audit bout en bout des 11 contrats jouables, contrats de combat grisés ;
  - `perks.test.ts` (16) : décès / absence temporaire.

## Dépendances restantes (non inventées)

- **Moteur de combat de surface** : requis pour les 7 contrats verrouillés (Extermination/Purge/Chasse/Traque) ; aucun moteur concurrent créé.
- **Contrats planned** (`ruines-de-yozakura`, `val-putride`, `crocs-brises`) : lieux `locked` dans `worldMap.ts` ; textes de mission et scènes de remise à écrire quand les routes s'ouvriront (le test d'audit les couvrira automatiquement).
- Les compteurs documentaires étaient figés ; `GUILD_CONTRACT_COUNTS` les recompute désormais depuis les contrats historiques, supplémentaires, jouables, verrouillés et prévus.

