# PROGRESSION_V1 — Architecture de progression

- Les soldes restent portés par player.skillPoints, player.statPoints et player.soul.specialization.
- Le registre GameState.progression enregistre les récompenses, les dépenses et remboursements et les gains d'expérience identifiés.
- La progression de niveau et les seuils de maîtrise utilisent grantProgressionReward. Les paliers de Souillure utilisent un identifiant par péché et par palier.
- Les acquisitions et remboursements de pouvoirs, talents, croisements et caractéristiques utilisent spendProgressionPoints après validation des prérequis métier.
- Les commandes de progression munies d'un commandId sont traitées dans une transaction. Les reçus survivent à la sauvegarde et au changement de contexte.
- Les DTO projettent le journal de récompenses, l'expérience et les dépenses récentes pour la fiche héros.
- Les anciens soldes et acquisitions sont conservés. Une ancienne partie sans journal historique ne reçoit aucun crédit rétroactif.
- Les budgets existants sont le point de départ de la réconciliation. Aucun nouveau gain de campagne sans répartition métier définie et validée.

## Points de décision

Le choix d'un pouvoir initial de rang I et la répartition des nouvelles enveloppes de récompenses nécessitent de résoudre les écarts entre le catalogue actuel et les références historiques du P0.
