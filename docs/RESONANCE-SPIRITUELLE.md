# Résonance spirituelle · note d’intégration

La spécification V1.0 citée dans le chantier manque au dépôt de départ. Conserver cette note séparément lors de son import. Les scénarios R01 à R24 restent à confronter à l’original.

## Comportement de la branche

Le moteur dérive la Blessure du niveau et des sources actives. Une signature coûte la charge de sa voie, diminuée de 1 % par tranche de 10 de maîtrise d’instance, avec un plafond de 30 % et un arrondi supérieur. Les signatures portent la fondation des héritages. La capacité normale vaut `40 + 2 × (niveau − 1)`. Le pacte de surcharge accorde 20 points jusqu’à son échéance exclusive. Sa perte peut déclencher la fragmentation historique. Une perte forcée de capacité après entretien suit la même règle. Les [six pactes initiaux](PACTS.md) sont passifs et ne modifient pas la capacité.

La Résonance mobilisable a son propre maximum, indépendant de la place libre. Aucun barème validé ne fournit actuellement de réserve de base. La fiche signale donc une ressource inactive. La sauvegarde contient le courant dans `player.soul.resonanceResource`. Le DTO expose le couple courant/maximum dans `hero.soul.resonanceResource`. Les jalons restent dans `hero.soul.resonance`. Une hausse du maximum ne remplit rien.

Les devis additionnent les lignes de même ressource ou de même identifiant de stock avant d’appliquer les modificateurs fixes par action. Le plancher est zéro. Or et matériaux génériques du donjon, piles de matériaux, objets en stock, temps, mana, Cohérence et Résonance peuvent être combinés. L’or est une chaîne décimale dans le DTO. La commande recalcule le devis et utilise le rollback du jeu. Les conditions de cible, de contexte et les reçus restent à la charge de la commande appelante.

## Proposition à valider séparément

Ces chiffres servent à une prochaine simulation d’équilibrage. Aucun n’est chargé par le jeu.

| Paramètre | Hypothèse de départ |
|---|---|
| Réserve initiale et maximum de base | 12 sur 20 |
| Migration des sauvegardes sans réserve | 12 une seule fois après activation, en distinguant les parties déjà épuisées |
| Temps et repos | 1 par 120 minutes du monde, 5 par nuit, plafond commun du maximum |
| Stabilisation au Sanctuaire | 4 à la fin du rituel, au plus une fois par jour |
| Charge d’un pacte I / II / III | 8 / 12 / 16 avant bonus spécifiques |
| Résonance maximale par degré | +4 / +8 / +14 |
| Compétence équipée et sort préparé | 1 / 2, aucune charge à l’apprentissage seul |
| Péché par palier de 0 à IV | 0 / 1 / 2 / 4 / 8, courbe à étudier par Péché |
| Lien explicite PNJ ou entité | 0 à 4 de charge, aucune par simple présence |
| Talent spécialisé | simuler 1 PG et 1 PS pour une réduction de 1 sur une action désignée |
| Rupture | simuler le retrait du bonus et le sommeil du talent sans remboursement, vérifier le dépassement avant de confirmer |

Avant activation, simuler les anciennes configurations au niveau 1 et à haut niveau, vérifier les budgets par voie et choisir comment protéger les sauvegardes déjà à pleine charge. Aucun coût rétroactif n’est appliqué ici.
