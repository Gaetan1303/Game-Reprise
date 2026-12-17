# Crafting — architecture actuelle

Le crafting du premier lot est limité à la réserve du domaine : matériaux,
composants et consommables. Il utilise le bâtiment `workshop` existant et des
recettes déterministes. Les définitions et recettes de jeu sont centralisées
sous `packages/content/src/craftingCatalog.ts`.

La réserve `GameState.domainInventory` est distincte de :

- `dungeon.materials`, ressource générique utilisée par la construction et la
  production quotidienne historique ;
- `itemStock`, stock d'équipement historique fabriqué pour les résidents ;
- `player.equipmentState.inventory`, inventaire d'instances du héros.

Les recettes sont désactivées tant que les ingrédients, quantités, rendements
et coûts n'ont pas été approuvés. Le HTML Helliyard sert de référence UX
(catalogue, réserve, fiche de recette, journal), pas de source de valeurs.

Une définition de consommable doit déclarer explicitement `usableBy`, avec un
ou les deux destinataires `hero` et `resident`. Le contrat et le contrôle de
permission sont présents ; les effets et commandes d'utilisation restent à
raccorder lorsque les effets par consommable seront définis. Aucun utilisateur
n'est autorisé par défaut.

Le système n'active ni RNG, ni affixes, ni sets, ni loot probabiliste, ni
qualité aléatoire, ni échec/destruction, ni durabilité/réparation, ni
amélioration/enchantement/gravure/démantèlement, ni prix dynamique, ni file de
production. Les coûts fixes éventuels ne sont pas remisés par le niveau
Workshop dans ce nouveau circuit : aucune règle économique supplémentaire
n'est introduite implicitement.

Les anciennes sauvegardes sans `domainInventory` ou `craftingHistory` sont
migrées vers une réserve vide et un journal vide. Le format historique et les
stocks existants restent inchangés.
