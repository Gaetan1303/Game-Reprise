# GAMELOOP — Boucle journalière

## Vue d'ensemble

Cycle : **gestion (jour)** → `end-day` → `resolveDaily` → **raid de nuit** → post-raid (`day += 1`, unique increment, `raid/raiders.ts`) → retour en gestion. La ville vit son tick au moment de `resolveCityDay`, avant le raid, pour que les échéances urbaines se règlent quand les agents sont encore joignables.

## Garde de phase (`resolveEndDay`, `systems/endDay.ts`)

Refus explicites avant toute mutation : phase `setup` (pieges/monstres manquants), raid actif, événement urbain en attente (`city.pendingEvent`), héros hors de Helliyard ou en déplacement. Puis rituel d'invasion (`pendingAtInvasion` : suspendre = cohérence −2 et échéance repoussée d'une nuit), `syncMissions` (échéances de jour), `minuteOfDay = CITY_CLOCK_CLOSE_MINUTE`, et enfin `resolveDaily`.

## Ordre exact de `resolveDaily` (`systems/daySystem.ts`)

1. **Idempotence** : si `city.lastResolvedDay === state.day` → `throw` (« La journée a déjà été résolue ; terminez d'abord le raid de la nuit. »). Un double clic, une relance réseau ou un appel direct ne produit ni double revenu, ni double propagation, ni double récompense.
2. **Événement du jour** : RNG dédié `SeededRandom(day * 104_729 + dungeon.version)` → `state.dayEvent`.
3. **Économie** : `economy.resolve` (revenus base, entretien, remises héros/storeroom) — **immédiat** (ledger).
4. **Récupération** : `recoverDefenders` (fatigue des esclaves + bain-house, PV et effets des monstres remis à neuf).
5. **Tâches assignées** : `runAssignedTasks` (tâches d'esclaves, nuits en salles de monstres).
6. **Revenus bonus** : `payIncomeBonuses` (esclaves courtisanes + événement du jour) — **immédiat**.
7. **Bâtiments** : `resolveBuildings`.
8. **Ville** : `resolveCityDay` (`city/lifecycle.ts`) — graines PNJ/joueur, propagation, gouvernance ; idempotent par jour via `lastResolvedDay` ; **dès ce point la journée est marquée résolue** (`lastResolvedDay = state.day`).
9. **Péchés** : `resolveSinDayEnd`.
10. **Chaîne NTR** : `npcChain.rollDay` (décroissance d'attachement, repos de discrétion, reset des plafonds quotidiens).
11. **Psyché** : `resolveNpcPsycheDay` — graines de corruption des PNJ brisées, messe noire du clergé corrompu, propagation (chaos via `applyChaosDelta`).
12. **Avantages PNJ** : `resolveNpcPerksDay` — aubergiste brisée (mariage une fois, attachement), réceptionniste brisée (contrebande).
13. **Commit NTR** : `commitNpcChain` (snapshot + journal tronqué à 40).
14. **Bonus de mana** de l'événement, `advanceClock()`.
15. **Raid de nuit** : `startNightRaid` ; `version += 1` ; retour du DTO.

## Effets immédiats vs différés

| Effet | Moment |
| --- | --- |
| Revenus, entretien, tâches d'esclaves, bonus de cour | Immédiat dans `resolveDaily` |
| Tick urbain (graines, propagation, gouvernance) | Immédiat dans `resolveCityDay` (avant le raid) |
| Raid de nuit, captures, corruption de salles | Différé : pendant le raid |
| Avancement du jour (`day += 1`) | Différé : post-raid uniquement (`raiders.ts`), unique increment du jeu |
| Échéances d'opérations d'invasion | `end-day` (rituel suspendre/poursuivre), avant `resolveDaily` |

## Idempotence et protection

- `resolveDaily` : garde `lastResolvedDay` (marqué par `resolveCityDay`, seule voie d'appel).
- Commandes urbaines : reçus `requestId` (rejeu = même réponse, aucune nouvelle mutation).
- Maîtrise d'âme : empreintes `soul.receipts` (64 dernières).
- Échec métier (ressource manquante, condition non remplie) ≠ erreur technique : un échec métier ne rollbacke pas la journée, une exception technique restaure tout (voir `COMMAND_SYSTEM.md`).

## Interruption / reprise

- `exportSave` est **refusé pendant un raid actif** (sauf prologue `PROLOGUE_V04`) : la sauvegarde se fait entre deux cycles.
- Après un raid complété, l'action `return-to-dungeon` vide `activeRaid` ; l'état est alors sauvegardable.
- `restoreSave(currentState, serialized)` reconstruit l'état complet (ville, NTR, relations, RNG, compteurs) ; le test `gameloop.test.ts` vérifie : sauvegarde entre deux cycles → reprise → journée suivante résolue **une seule fois** → second appel refusé sans toucher au journal.

## Déterminisme RNG

- Événement du jour : `day * 104_729 + version` (canal dédié).
- Ville : canal urbain `cityChannelRandom(city, label, day)` + `city.rngCounter` (aucun partage avec les tirages de combat).
- NTR/psyché : `npcRoll(state)` = `0x6e7472 + day*7919 + tick*104729 + idSequence*7919`, avec `advanceClock`.
- Changer le nombre de variantes de prose ne change jamais un jet métier : les canaux sont indépendants du contenu.

## Contrats de guilde : jamais « prêt » par le temps

Les catégories de combat (`Extermination`, `Purge`, `Chasse`, `Traque`) sont verrouillées explicitement (`COMBAT_LOCK_REASON` dans `world/activities.ts`) tant que le moteur de combat de surface n'est pas relié aux contrats : ils restent affichés mais refusés, y compris pour un contrat déjà accepté dans une ancienne sauvegarde. Une mission de combat ne passe donc jamais à l'état « prêt » par simple consommation de temps. Voir `docs/GUILD.md`.
