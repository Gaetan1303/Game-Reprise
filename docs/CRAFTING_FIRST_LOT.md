# Crafting — premier lot

## Périmètre

Le premier lot couvre les matériaux bruts, les composants transformés et les
consommables. Il ne remplace ni l'équipement du héros, ni celui des résidents,
ni le stock historique `itemStock`.

## Sources de vérité

- `dungeon.materials` reste la ressource générique historique des bâtiments.
- `itemStock` reste le stock d'équipement historique fabriqué à l'atelier.
- `player.equipmentState.inventory` reste l'inventaire d'instances du héros.
- La réserve de crafting est un inventaire `kind: 'domain'`, séparé des trois.

## Règles déterministes

Une recette validée déclare un poste, un niveau minimal, des ingrédients en
quantités entières positives, une sortie fixe et éventuellement un coût fixe
en or. Le moteur consomme exactement les ingrédients et produit exactement
la sortie. Il ne tire aucun nombre aléatoire.

Aucun échec, destruction, qualité aléatoire, affixe, rareté aléatoire, prix
dynamique, durabilité, réparation, enchantement, gravure, démantèlement ou
production différée n'est activé dans ce lot.

## Transaction

1. Résoudre la recette par son identifiant.
2. Vérifier son activation, le poste, les ingrédients et l'or.
3. Calculer une nouvelle valeur d'inventaire sans muter l'état source.
4. Publier ensemble l'inventaire et le débit d'or dans la commande API.
5. Ne rien modifier si une précondition échoue.

`applyCraftingInventoryTransaction` ne débite que les ingrédients. L'appelant
API doit valider phase de jeu, bâtiment, or, persistance et version globale.

## Consommables

Chaque définition de consommable doit déclarer `usableBy` (`hero`, `resident`
ou les deux). Le contrat expose `canUseCraftingConsumable` pour appliquer cette
restriction. Les effets et commandes d'utilisation restent à raccorder lorsque
les effets concrets des consommables seront validés ; aucun effet n'est inventé.

## Compatibilité

Ne pas convertir automatiquement `dungeon.materials` en minerais, bois ou
herbes : cette ressource abstraite est déjà utilisée par les bâtiments.
Ne pas convertir `itemStock` en piles de composants. Les anciennes sauvegardes
doivent initialiser la nouvelle réserve vide sans altérer les stocks existants.

## Hors périmètre

Affixes, sets, loot probabiliste, durabilité, réparation, amélioration d'objets,
enchantement, gravure, démantèlement, queues de production, échec, destruction,
qualité aléatoire, prix variables et commerce. Ces systèmes restent désactivés
jusqu'à validation explicite de leurs règles et coefficients.

## État de l'intégration

L'interface de forge est branchée dans l'écran Bâtiments et reprend les espaces
Réserve, Catalogue de fabrication et Journal. Les commandes API, les devis,
les transactions déterministes et la sauvegarde du stock/journal sont câblés.
Le catalogue de contenu reste vide tant que les objets et recettes ne sont pas
validés : l'interface affiche donc un état vide plutôt que des recettes fictives.
