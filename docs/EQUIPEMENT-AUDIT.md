# Audit équipement

## État constaté

- `packages/content/src/equipment.ts` contient huit objets historiques, quatre emplacements (`weapon`, `focus`, `armor`, `relic`) et trois effets simples.
- `packages/content/src/items.ts` contient les équipements de résidentes, avec une autre notion d'item et une limite de deux pièces.
- `apps/api/src/game/commands/hero.ts` expose `equip-equipment`/`unequip-equipment` avec un seul identifiant `equippedEquipmentId`.
- `apps/api/src/game/systems/hero.ts` applique les effets du seul objet équipé.
- `apps/api/src/game/dto/hero.ts` projette le catalogue complet comme équipement disponible.
- `apps/web/src/ui/equipment-card.js` affiche une silhouette de personnage et une grille d'inventaire.
- `apps/api/src/game/persistence/migrations.ts` conserve l'ancien identifiant équipé et retire les identifiants inconnus.
- `apps/api/src/game/state/factory.ts` initialise le héros sans inventaire d'équipement.

## Architecture réutilisable

- Les conventions de contenu restent dans `packages/content`.
- Les contrats HTTP sont définis dans `packages/contracts`.
- Les structures persistantes peuvent être ajoutées à `packages/domain` sans créer un moteur parallèle.
- Les commandes passent par `applyGlobalAction` et conservent les validations atomiques.
- Les sauvegardes utilisent `exportSave`/`restoreSave` avec normalisation côté API.
- Les effets du héros sont centralisés dans `apps/api/src/game/systems/hero.ts`.
- La fiche Héros est le point d'entrée UI existant.

## Décisions prises

- Le nouvel état d'équipement est porté par `player.equipmentState`.
- Les instances possèdent un identifiant unique indépendant de la définition.
- Les huit emplacements de la spécification sont désormais les emplacements canoniques.
- Les anciennes valeurs `focus` et `armor` sont migrées vers `seal` et `chest`.
- La configuration active est une référence vers des instances, jamais une copie.
- Les anciens équipements sont conservés dans l'inventaire pour préserver les parties existantes.
- Les effets physiques restent séparés de la Blessure spirituelle.
- Les configurations sont limitées à des références atomiques et ne changent pas pendant une invasion.

## Limites encore à arbitrer

- Les probabilités d'affixes, les budgets et les coefficients de rareté ne sont pas fixés.
- Les tables de butin, les prix dynamiques et les marchés spécialisés restent à valider.
- Les recettes de crafting nécessitent des décisions sur durabilité, échec et amélioration maximale.
- Les inventaires Person, marchands, mission et temporaires restent des contrats futurs.
- Les équipements narratifs du IXe Clan restent hors génération automatique.

## Fichiers concernés

- `packages/domain/src/equipment.ts`
- `packages/content/src/equipment.ts`
- `apps/api/src/game/state/types.ts`
- `apps/api/src/game/state/factory.ts`
- `apps/api/src/game/persistence/migrations.ts`
- `apps/api/src/game/commands/hero.ts`
- `apps/api/src/game/systems/hero.ts`
- `apps/api/src/game/dto/hero.ts`
- `packages/contracts/src/rooms.ts`
- `apps/web/src/ui/equipment-card.js`
- `apps/web/src/pages/hero.js`
- `apps/web/src/styles/equipment.css`
