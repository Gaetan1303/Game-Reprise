# PROGRESSION_ECONOMY — Matrice P0

## Enveloppes vérifiées avant intervention

| Source | PG | PS | État |
|---|---:|---:|---|
| Niveaux 1→50 | 98 | 0 | Active |
| Paliers des sept Pêchés | 42 | 0 | Active |
| Croisements | 4 | 0 | Réservée, feature flag |
| Quêtes IV et couronnes | 49 | 0 | Réservées |
| Maîtrise des huit voies | 0 | 200 | Active |
| Chapitres | 0 | 0 | Référence historique 36 PS, répartition à établir |
| Défis avancés | 0 | 0 | Référence historique 24/12, répartition à établir |

Le maximum théorique accessible des sources actuelles est de 140 PG et 200 PS. L'économie déclarée des Pêchés totalise 95 PG, dont 42 accessibles. Les 14 PG réservés historiques et les 81 PG libres ne peuvent donc pas être rapprochés mécaniquement des 140 PG déjà accessibles.

## Simulation des sources actives

| Profil illustratif | Niveaux | Paliers atteints | Maîtrise | PG | PS |
|---|---|---|---|---:|---:|
| Minimaliste | 10 | 3 paliers I | 1 voie à 300 | 24 | 6 |
| Moyen | 30 | 7 paliers I, 4 paliers II, 2 paliers III | 3 voies à 700 | 84 | 36 |
| Complétionniste | 50 | 21 paliers | 8 voies à 2500 | 140 | 200 |

Ces profils illustrent les règles actuelles, avec calcul à partir des seuils. Ils ne constituent pas une mesure de difficulté de campagne.

## Répartition future

Définir les jalons uniques par source et leur plafond avant d'ouvrir les nouvelles enveloppes. Les missions existantes utilisent syncMissions et les contrats de guilde utilisent leur résolution persistante. Les récompenses d'agents et d'artisans restent indépendantes du héros.


### Arbitrage exprimé et incohérences à résoudre

Le joueur a demandé l'utilisation des budgets historiques après définition de leur répartition précise. La décision sur leur priorité face aux 140 PG existants reste attendue. Il a aussi demandé un choix de pouvoir initial de rang I issu de l'héritage. Le code rend déjà disponibles les deux pouvoirs de rang I de chaque voie d'origine ; aucune acquisition de rang I supplémentaire n'existe dans la même voie. Les deux options soumises sont un pouvoir supplémentaire d'une autre voie de la même affinité ou une modification de la distribution des deux pouvoirs existants.

Aucun nouvel octroi de PG/PS ni modification de coûts n'est appliqué tant que ces incohérences de conception restent ouvertes.


### Proposition chiffrée soumise à arbitrage

Sous l'hypothèse de conserver les 140 PG accessibles existants, les 49 PG actuellement réservés aux quêtes IV et couronnes pourraient être distribués comme suit.

| Enveloppe proposée | PG | Conditions de jalon à définir |
|---|---:|---|
| Réserve Pêchés | 14 | Deux PG réservés par Péché |
| Missions et expéditions | 10 | Premières réussites d'objectifs distincts |
| Guilde et quêtes | 8 | Jalons de rang et de contrats uniques |
| Économie et artisanat | 7 | Premières réalisations de paliers distincts |
| Exploration et découvertes | 6 | Objectifs uniques |
| Diplomatie et souveraineté | 4 | Jalons de campagne |
| Total réalloué | 49 | Aucun dépassement de l'enveloppe existante |

Les 4 PG de croisements restent dans leur enveloppe actuelle. Au maximum, 193 PG seraient alors autorisés parmi les sources actuelles et les réserves réallouées. Cette hypothèse ne réalise pas le plafond historique de 81 PG libres ; elle maintient la progression jouable des sauvegardes existantes.

Pour les PS de chapitre, une répartition équilibrée des 36 PS correspondrait à 9 PS par chapitre sur quatre chapitres. Les voies de destination et le déclencheur du premier chapitre doivent être définis. Les chapitres III et IV restent à raccorder lorsqu'ils seront jouables. Le repère 24/12 des défis avancés nécessite de préciser le sens de chaque valeur.

Cette proposition n'est pas appliquée au code.
