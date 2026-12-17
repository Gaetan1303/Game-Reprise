# CITY — Système urbain

## État urbain (`packages/domain/src/city.ts`, `apps/api/src/game/city/`)

`CityState` porte : `chaosBp` (0–10 000, points de base), `defense`, `religion`, `infamy`, `stability`, `mode` (`independent` → `unrest` → `conquest-ready` → `governed`/`contested`), `seeds` (dormant/active/purified), `dossiers`, `adventures`, `relationships`, `pendingEvent`, `revision`, `lastResolvedDay`, `rngSeed`/`rngCounter` (canal RNG urbain déterministe).

## Chaos : un helper unique

**Toute** modification du chaos hors tick journalier passe par `applyChaosDelta` (`city/lifecycle.ts`) :

- bornes clampées `[0, CITY_CHAOS_MAX_BP]` ;
- paliers franchis (`CITY_STAGE_LADDER` : whispers 20 %, influence 40 %, unstable 60 %, collapse 80 %, ready 100 %) enregistrés une seule fois dans `reachedStages` et journalisés ;
- `city.mode` resynchronisé via `cityModeAfterChaos`.

Le tick journalier (`cityTick` dans `packages/sim`) calcule ses propres deltas et suit les mêmes règles. Utilisateurs : événements urbains, messe noire (`npcPsyche.ts`), contrebande de la réceptionniste, avantages PNJ, directives de gouvernance. **Anomalie corrigée (tranche 2026-12-17)** : la directive de gouvernance écrivait `chaosBp` en direct et pouvait franchir un palier sans l'enregistrer ni resynchroniser le mode.

## Graines de corruption

- Plantage joueur : `city-plant-chaos-seed`, max `CITY_MAX_SEEDS` simultanées, 2/jour, infamie +3.
- Graines PNJ (`resolveNpcPsycheDay`) : une PNJ à la psyché brisée peut en produire (35 %/jour), identifiant `seed-npc-<id>-<jour>`, hors quota joueur.
- Les graines purifiées ne bloquent plus les graines PNJ ; rien ne se produit en ville `governed` ou `contested`.

## Gouvernance

`city-conquer` (chaos 100 % + mode `conquest-ready`) → mode `governed`, stabilité 30, gouvernance initialisée. Une directive/jour (`city-govern`) modifie légitimité, résistance, stabilité et chaos (via `applyChaosDelta`). Le tick journalier gouverné collecte un revenu et fait évoluer légitimité/résistance.

## Invariants vérifiés par tests

- `city.test.ts` : 36 tests (bornes, paliers, modes, révision, reçus d'idempotence `requestId`, repli d'événement à définition inconnue, directive franchissant un palier).
- Toute commande urbaine est transactionnelle (voir `COMMAND_SYSTEM.md`) : échec = restauration complète.
