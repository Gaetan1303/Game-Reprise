# ASSET_SYSTEM — Résolution des assets et fallbacks

## Service partagé de résolution (`apps/api/src/game/assets/classes.ts`)

Primitives communes aux deux services, extraites en phase 4 pour supprimer la duplication :
- `classProfileFolder(classId)` — dossier de profile (`sorcerer` → `sorceress`) ;
- `classImageVariants(classId)` — variants disponibles (dossiers `0`, `1`, …), parcours protégé ;
- `preferredClassVariant(classId, requested?)` — variant préféré (`0` prioritaire, sinon premier trié, sinon `0` par convention ; variante demandée honorée seulement si elle existe).

Consommateurs : `npc/assets.ts` (repli des actes par classe) et `raid/images.ts` (portraits d'étape, scènes d'acte, variants de reproduction).

## Sources d'assets

| Source | Localisation | Optionnalité |
| --- | --- | --- |
| Dossiers personnels PNJ | `PNJ/<nom>/…` à la racine du dépôt (répété hors git : assets personnels) | **Optionnel** — absent par défaut, jamais requis |
| Portraits de classe | `apps/web/public/images/classes/<classe>/<variant>/<état>/…` (variant `0` depuis la restructuration des raiders `d97e0cd` ; `witch` utilise temporairement le dossier `Nouveau dossier`) | Livrés avec le jeu |
| Scènes de raid | `apps/web/public/images/…` + `apps/api/src/game/raid/images.ts` (`stagePortrait` par étape de raid) | Livrés avec le jeu |
| Lieux de ville | `apps/web/public/images/town/*.webp`, `misc/unknown.webp` | Livrés avec le jeu |

## Chaîne de résolution PNJ (`apps/api/src/game/npc/assets.ts`)

1. Asset spécifique au personnage et à son état — dossier personnel `PNJ/<nom>/<état>/` (calm, puis états lust).
2. Portrait neutre du personnage — `fallbackPortraits[npcId]` (portrait de classe calme mappé par id PNJ).
3. Acts de repli par classe — `fallbackClassByNpcId[npcId]` : les actes tentés dans `PNJ/<nom>/acts/` retombent sur `images/classes/<classe>/<variant>/acts/` (variante résolue dynamiquement : `0` préféré, sinon premier dossier trié).
4. `null` explicite — le DTO expose `null` et le frontend affiche le portrait générique de l'UI plutôt qu'une image cassée.

Priorité conforme à la mission : spécifique personnage+état → classe+état → neutre personnage → neutre classe → fallback générique.

## Garanties

- **Tous les parcours de dossiers sont protégés** : chaque `readdirSync` est sous `try/catch` (dossier absent, `statSync` non répertoire) ; l'absence du dossier `PNJ/` entier dégrade silencieusement vers les fallbacks de classe.
- **Les tests ne dépendent d'aucun asset personnel** : les tests d'assets (`apps/api/src`) s'exécutent sans le dossier `PNJ/` et vérifient la chaîne de fallback.
- **URLs historiques conservées** : les routes `/images/…` sont inchangées ; aucun asset existant n'a été déplacé.
- **Les tags graphiques ne remplacent pas les validations métier** : l'existence d'une image d'acte n'autorise jamais une interaction ; l'autorisation vient exclusivement des commandes métier (`managementCommands`).

## Étendre la couverture

Ajouter un PNJ = une entrée dans `fallbackPortraits` + une entrée dans `fallbackClassByNpcId` (ou un dossier personnel `PNJ/<nom>/`). Le service dérive le reste ; aucun changement de DTO ni de frontend.
