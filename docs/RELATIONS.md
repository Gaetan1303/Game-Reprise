# RELATIONS — Modèle relationnel social directionnel

*Chantier « Relations, dialogues Visual Novel etSuspicion » — LOT 1.*

## Ce qui existe déjà (réutilisé, non dupliqué)

- `city.relationships[characterId]` (connaissance, confiance, affinité, suspicion, statut) : source historique côté ville. Les relations sociales **amorcent paresseusement** leurs jauges depuis cette structure au premier contact (`ensureRelation`).
- `NpcBondState` (packages/lust/src/bond.ts : attachement, convoitise, suspicion, discrétion, allégeance) : couche NTR distincte, pilotée par la chaîne NPC existante. **Aucune fusion** : les deux systèmes coexistent et les commandes NTR (séduction, hypnose, tête-à-tête, services) restent la résolution métier de référence.
- Registre Character (`packages/domain/src/models.ts`) : identités stables. Clé relationnelle : `subject->target` avec `YOU_CHARACTER_ID = 'you'` et cibles `npc-<idHistorique>`.

## Modèle (`apps/api/src/game/relations/types.ts`)

`SocialRelation` — relation **directionnelle** entre deux identités du registre :

| Dimension | Intervalle |
|---|---|
| Affinity | -100 … 100 |
| Trust | 0 … 100 |
| Respect | 0 … 100 |
| Attraction | 0 … 100 |
| Fear | 0 … 100 |
| Suspicion | 0 … 100 |
| Familiarity | 0 … 100 |
| Hostility | 0 … 100 |

Historique conservé : `firstMetDay`, `lastInteractionDay/Minute`, `encounterCount`, `discoveredTopics`, `promises`, `gifts`, `conflicts`, `memories`, `limits`, `questIds`, `events` (journal borné à 120 entrées), `suspicionTierCrossed` (anti double-événement).

Toutes les écritures passent par `applyRelationDelta` (bornes garanties) ; la normalisation défensive (`normalize.ts`) répare un snapshot corrompu sans lever.

## Moteur (`relations/engine.ts`)

- `ensureRelation` / `getRelation` : amorçage paresseux depuis `city.relationships`.
- `recordEncounter` : premier contact + compteur de rencontres (jamais doublé).
- `recordInteraction` : événement typé dans le journal borné.
- `recordGift` : journal des cadeaux (borné), réaction notée.

## Persistance

- `state.relations` entre dans `SaveSnapshot` (`exportSave` : `relations ?? {}`) et repasse `normalizeRelations` à la restauration : anciennes sauvegardes compatibles (champ absent → vide).
- Test de round-trip byte-equal et de corruption dans `relations.test.ts`.

## Portée jouable

Seules les interactions **You–PNJ** sont jouables (dialogue Visual Novel, voir DIALOGUE.md). Les relations PNJ–PNJ et résident–résident utilisent le même modèle et seront activées par de futurs systèmes (diplomatie, renseignement, population) sans migration.

## Tests

`apps/api/src/game/relations/relations.test.ts` (8 tests) : bornes des dimensions, amorçage depuis `city.relationships`, franchissement unique des paliers, calcul des chances et pénalité de répétition, round-trip de sauvegarde, snapshot corrompu.
