# NPC_PERKS — Avantages des PNJ conquis

## Humeur (`apps/api/src/game/npc/perks.ts`)

`npcMoodOf` dérive l'humeur **uniquement** de l'état du lien (jamais l'inverse) :

- `dead` → `normal` (une morte n'accorde rien) ;
- `brokenAtDay` renseigné ou `psycheBroken` → `broken` ;
- stage `in_love`/`yandere` → `love` ; sinon `normal`.

L'humeur pilote les prix et ristournes ; elle **ne donne jamais l'accès à elle seule** : la disponibilité passe par `npcAccessReason` (voir plus bas).

## Services conquis

| Service | Rôles | Effet | Fréquence |
| --- | --- | --- | --- |
| `sleep-over` | taverniere, ysolt | cohérence +, chambre payante (ristourne selon humeur), risque de « glissade » nocturne | 1/jour |
| `guard-training` | kaede, olivier | XP (base + par niveau, selon humeur) | 1/jour |
| `alter-reports` | kaede, olivier | heat de recherche −, infamie − | 1/jour |
| `influence-surroundings` | kaede, olivier | défense de ville −, chaos + | 1/jour |
| `private-office` | receptionist | matériaux + | 1/jour |

Toutes les valeurs vivent dans `NPC_PERK_TUNING` (`packages/content/src/npcPerks.ts`) et les durées dans `NPC_SERVICE_REGISTRY` (`packages/content/src/npcServices.ts`) — aucune duplication côté API ou frontend.

## Disponibilité (centralisée)

`npcAccessReason` (`world/navigation.ts`) est la **seule** source de disponibilité : personnage inconnu, en mission, capturé/détenu/esclave dans le donjon, non découvert, décédé, mauvais quartier/service, ville inaccessible, horaire. Elle est appliquée :

1. au dispatch (`assertSurfaceCommand`) pour tout `npc-*` ;
2. au DTO (`dungeonDto` : actions et perks masqués avec raison) ;
3. au moteur de dialogue ;
4. dans `npcServiceCommand` avant exécution.

**Anomalie corrigée (tranche 2026-12-17)** : une PNJ capturée/détenue/esclave restait joignable en ville pour ses services ; le statut du personnage est désormais vérifié.

## Résolution journalière

`resolveNpcPerksDay` (appelée dans `resolveDaily`) :

- aubergiste brisée : drapeau de mariage (une seule fois), attachement quotidien ;
- réceptionniste brisée : contrebande (or +, chaos + via `applyChaosDelta`).

## DTO

`perkServiceStatus` expose `visible`, `reason`, `minutes`, `label` (prix dynamique inclus) ; les services classiques exposent `label`/`minutes` depuis le registre. Le frontend n'affiche que ce que le DTO fournit.
