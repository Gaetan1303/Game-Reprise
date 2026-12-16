# Rapport du chantier — Relations, dialogues Visual Novel et Suspicion

Branche : `feature/relations-dialogue-vn` (base : `origin/main` = `02f8e51`).
Commits : LOT 1-2 (`7807ff5`), LOT 3, LOT 4, LOT 5, LOT 6 + documents.

## Périmètre livré

| Lot | Contenu | Tests |
|---|---|---|
| 0 — Audit | Cartographie : `city.relationships`, `NpcBondState`, commandes NPC, `npcAccessReason`, `withNpcTransaction`, sauvegarde, portraits | — |
| 1 — Relations | `apps/api/src/game/relations/` : SocialRelation 8 dimensions, historiques, journal borné, amorçage `city.relationships`, normalisation, persistance | 8 (relations.test.ts) |
| 2 — Suspicion | Paliers 0–100, franchissement unique, contextes PUBLIC/SEMI_PRIVATE/PRIVATE avec témoins et multiplicateurs, incidents par tempérament, `searchHeat` | couvert par relations + dialogue |
| 3 — Dialogue Engine | Sessions persistées, révision optimiste, catalogue de 11 actions, délégation aux commandes NPC existantes, DTO léger | 13 (dialogue.test.ts) |
| 4 — Interface VN | `pages/dialogue.js` + `styles/dialogue.css` : overlay en place, portraits, jauges, coûts, chances, verrous, historique | e2e |
| 5 — Intégration | Bouton « Parler » sur toutes les cartes PNJ (ville, services, villages, résidents), 4 commandes autorisées hors Helliyard | e2e |
| 6 — Validation | lint, typecheck, 551 tests unitaires (55 fichiers), 3 specs Playwright | ✔ |

## État final des vérifications

- `pnpm run lint` : OK.
- `pnpm run typecheck` : OK.
- `pnpm vitest run` : **551 tests / 55 fichiers** verts (dont 21 nouveaux).
- `pnpm run test:e2e` : **3/3** verts (dont le nouveau scénario dialogue Visual Novel).

## Invariants respectés

- Serveur autoritaire ; aucune décision de réussite côté frontend ; chances affichées = estimation du moteur.
- RNG déterministe existant (`npcRoll`) ; temps via `consumeCityMinutes` (aucune horloge indépendante) ; COH via `sinSpendCoherence` et les coûts existants.
- Registre Character non dupliqué (`you`, `npc-<idHistorique>`) ; amorçage depuis `city.relationships` ; couche NTR (`NpcBondState`) intacte.
- Anciennes sauvegardes compatibles (`relations`/`dialogue` absents → vides) ; session ACTIVE rechargée en SUSPENDED ; validation de sauvegarde inchangée.
- Hypnose : aucun talent requis n'a été inventé (le Geass garde `envy.trunk.gaze`) ; aucun contenu non consenti ; l'hypnose ne débloque pas d'interactions intimes.
- Aucune règle d'équilibrage existante modifiée ; les dialogues réutilisent PROLOGUE/cityEvent/aventures.

## Décisions à arbitrer (game design)

1. **Combat dans les incidents** : la dénonciation/armement d'un garde n'ouvre pas encore le moteur de rencontre ; `searchHeat` augmente uniquement. À arbitrer : quelles réactions déclenchent un combat réel.
2. **Dialogues narratifs enrichis** : le catalogue social couvre Saluer→Terminer ; les dialogues à nœuds narratifs (arbres de choix par PNJ, quêtes conversationnelles) restent sur les mécanismes existants (PROLOGUE_STEPS, cityEvent, aventures). Un futur `nodes.ts` dans `packages/content` pourrait les étendre.
3. **Relations PNJ–PNJ et résident–résident** : modèle prêt, aucune interaction jouable ; activation à décider avec les systèmes de diplomatie/renseignement/population.
4. **Sessions en voyage/raid** : l'ouverture de dialogue est bloquée hors ville/village par `npcAccessReason` (comportement historique conservé).
5. **Encyclopédie** : les sujets découverts et événements relationnels sont stockés mais pas encore projetés dans les fiches de l'encyclopédie.

## Fichiers principaux

- API : `game/relations/*` (7 fichiers), `game/dialogue/*` (6 fichiers), `commands/dialogue.ts`, `world/navigation.ts`, `state/types.ts`, `persistence/{save,snapshot}.ts`.
- Contenu : `packages/content/src/dialogue/actions.ts` ; contrat : `packages/contracts/src/dialogue.ts`.
- Frontend : `pages/dialogue.js`, `pages/world-pages.js`, `pages/jrpg.js`, `main.js`, `styles/dialogue.css`, `app.css`.
- Tests : `relations.test.ts`, `dialogue.test.ts`, `e2e/dialogue.spec.mjs`.
- Documents : `docs/RELATIONS.md`, `docs/DIALOGUE.md`, `docs/SUSPICION.md`, `docs/CHANTIER-RELATIONS-RAPPORT.md`.
