# Équipement

Le système d'équipement réutilise les contrats de domaine existants.

- `packages/domain/src/equipment.ts` porte les contrats `ItemInstance`, `ItemStack`, `InventoryState`, `EquipmentLoadout`, `ItemAffix`, `ItemSet`, `LootTable` et `CraftingRecipe`.
- `packages/content/src/equipment.ts` porte les définitions immuables.
- `player.equipmentState` porte les instances possédées, les piles et les configurations persistantes.
- Les huit emplacements canonique sont `helm`, `shoulders`, `chest`, `leggings`, `boots`, `weapon`, `relic` et `seal`.
- Une configuration contient des identifiants d'instances, jamais des copies.
- La configuration active est appliquée aux statistiques du héros.
- Les changements d'équipement sont interdits pendant une invasion.

Les équipements historiques sont migrés vers des instances déterministes. Les sauvegardes anciennes conservent l'ancien équipement actif grâce à la normalisation.
