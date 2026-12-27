# Les six pactes initiaux

Depuis la fiche Héros ou le Sanctuaire à Helliyard, ouvrez **Pactes** après le Premier Éveil et le prologue. Les trois degrés demandent respectivement les niveaux 2, 6 et 10 et coûtent 5, 10 et 15 de Cohérence. Les pactes de Luxure exigent aussi 10, 25 puis 45 de Souillure de Luxure. Les Bêtes exigent une signature active de Dominateur draconique lors du rituel.

| Pacte | Effet aux degrés I / II / III | Souillure quotidienne | Entretien en COH |
|---|---|---|---|
| Désir insatiable | Luxure en raid +10 / 20 / 30 % | Luxure +1 / 2 / 3 | 0 / 1 / 1 |
| Convoitise liée | Plafond quotidien par PNJ +4 / 8 / 12 | Luxure +0 / 1 / 1 | 1 / 1 / 2 |
| Voile de velours | Économie de 1 / 1 / 2 COH, minimum 1 | Luxure +1 / 1 / 2 | 0 / 0 / 1 |
| Jörmungandr-Caëlith · Givre | Soins et boucliers +8 / 12 / 16 % | Aucune | 1 / 1 / 2 |
| Mammon-Aurenthas · Or | Matériaux −10 / 15 / 20 % | Avarice +1 / 1 / 2 | 0 / 1 / 1 |
| Surtur-Khorrath · Lave | Dégâts physiques du héros +8 / 12 / 16 % | Colère +1 / 1 / 2 | 0 / 1 / 1 |

Désir et Convoitise s’excluent. Une seule Bête peut être liée à la fois. Chaque degré remplace le précédent. Les passifs fonctionnent à zéro Résonance et persistent après un changement de signatures. Le Voile réduit la séduction, y compris les variantes cadeau et tête-à-tête, l’hypnose, l’infiltration et la rupture PNJ. Le Geass et la purification gardent leurs tarifs.

La fin de journée traite les pactes dans l’ordre du tableau avant le regain de Cohérence. La Souillure passe par le plafond partagé de 12 et les récompenses historiques de palier. Si la Cohérence manque, le pacte perd un degré ou se rompt au degré I. Le journal de ville signale la perte. Une nouvelle conclusion recommence au degré I sans remboursement.

## Intégration depuis f54ebdb

Les règles des fichiers locaux `workflow/pactes-lust.patch` et `workflow/pactes-composants.patch` alimentent `soul/initialPacts.ts`. Le moteur conserve `player.soul.contracts`, les reçus de `soul-action` en mode `contract` et les budgets PG/PS. Aucun registre parallèle de Péchés ni commande supplémentaire. Les six rituels n’ajoutent ni charge ni réserve faute de barème dans ces sources. Voir [Résonance](RESONANCE-SPIRITUELLE.md).

Une rupture volontaire qui dépasserait la capacité indique le nombre de points à libérer. Si un entretien force une surcharge, le moteur conserve les signatures, ouvre la dette de fragmentation historique et indique comment reconfigurer puis stabiliser l’âme. Les tests de capacité utilisent un contrat de test doté d’un bonus de capacité.
