# Héros Ultimate V0.4

La Blessure spirituelle représente la **capacité d’équipement** du héros. La capacité de base, les autorisations temporaires et la charge viennent du moteur. La Cohérence influence la stabilité visuelle de la fissure et garde ses règles propres. La Souillure, la corruption, la santé mentale et la LUST restent indépendantes.

La référence de rendu est le Canvas de `workflow/design/Blessure spirituelle — capacité d’équipement.html`. Les 62 cellules du prototype illustrent la maquette. En jeu, le nombre de cellules suit la capacité autorisée. La fissure et les couleurs présentent les charges déclarées. Toute prévisualisation est calculée côté serveur.

Les opérations de configuration et la préparation sont accessibles au Sanctuaire. La confirmation d’une reconfiguration engage le temps du monde. Le moteur revalide la charge à la fin de l’opération et retire les préparations dont les sources ne sont plus actives. Les nouvelles règles encore dépendantes de catalogues ou de décisions complètes sont détaillées dans [HERO-DECISIONS.md](HERO-DECISIONS.md).

## Équipement physique

Les objets physiques sont persistés dans `player.equipmentState`, séparément de la Blessure spirituelle. La fiche Héros présente les huit emplacements, les configurations nommées et l'inventaire. Une configuration référence des instances existantes et peut être activée hors invasion. Les effets d'équipement sont résolus côté domaine et restent distincts des signatures, talents, sorts et pactes. Les décisions détaillées sont dans [EQUIPEMENT.md](EQUIPEMENT.md).
