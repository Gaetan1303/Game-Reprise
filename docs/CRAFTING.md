# Crafting — architecture actuelle

Le crafting du premier lot est limité à la réserve du domaine : matériaux,
composants et consommables. Il utilise le bâtiment `workshop` existant et des
recettes déterministes. Les définitions et recettes de jeu sont centralisées
sous `packages/content/src/craftingCatalog.ts`.

La réserve `GameState.domainInventory` contient les matériaux bruts nommés,
les composants, les potions et les pièges. Seuls les matériaux bruts comptent
pour la construction et le plafond de stockage. Le compteur historique
`dungeon.materials` reflète leur somme, recalculée à chaque export.
Les crédits font avancer `materialCursor` du nombre d’unités acceptées.
Les dépenses laissent ce curseur intact. Les équipements des résidents
(`itemStock`) et du héros (`player.equipmentState.inventory`) restent séparés.

La forge valide le lot entier et conserve une entrée par unité dans le journal.
Les commandes `craft-domain-item` et `use-domain-consumable` partagent le
mécanisme de reçus persistants. Lors d’une reprise réseau le client renvoie
le même `commandId`. Une nouvelle opération utilise un nouvel identifiant.

Le système n'active ni RNG, ni affixes, ni sets, ni loot probabiliste, ni
qualité aléatoire, ni échec/destruction, ni durabilité/réparation, ni
amélioration/enchantement/gravure/démantèlement, ni prix dynamique, ni file de
production. Les coûts fixes éventuels ne sont pas remisés par le niveau
Workshop dans ce nouveau circuit : aucune règle économique supplémentaire
n'est introduite implicitement.

Avec `materialsVersion: 1`, seuls les stocks nommés font foi au chargement.
Sans version, le compteur est converti uniquement en l’absence de réserve
ou si elle est vide ou limitée aux pièges et sans historique de fabrication.
Les piles nommées existantes sont conservées sans compensation d’écart.
