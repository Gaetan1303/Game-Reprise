# PROGRESSION_AUDIT — P0

## État de référence

Audit de main au commit 37ee0ad. Les travaux sont réalisés sur la branche locale chantier/p0-progression-lust.

| Composant | État avant modification |
|---|---|
| PG de niveau | 2 PG par niveau, crédit direct dans systems/hero.ts |
| PS de maîtrise | 25 par voie, crédit direct dans soul/architecture.ts |
| Points de caractéristiques | 2 par niveau, attribution directe |
| Souillure | grantTaint et enveloppe sins.taint-paliers. Un franchissement de plusieurs seuils pouvait perdre des récompenses intermédiaires |
| Dépenses | Débits répartis entre commands/hero.ts, sins/engine.ts et soul/sanctuary.ts |
| Reçus | 64 dernières commandes dans player.soul.receipts ; les reçus de récompense PG/PS existaient déjà |
| Héritages | Bonus appliqués dans commit-origin, origine persistante et déduction en cas de re-choix |
| Premier Éveil | Deux pouvoirs de rang I de la voie sont déjà accessibles automatiquement par availablePowers |
| Autres gameloops | Gains indépendants de progression des agents, or, matériaux, réputation et indices. Aucun jalon PG/PS historique de chapitre ou défi raccordé |
| DTO | Catalogue de progression, soldes et historique récent des récompenses, sans journal des dépenses |

Les contrats de commandes et les routeurs couvrent les domaines de combat, de progression et des Pêchés. Les tests existants de machines d'état, d'intégration et de sauvegarde fournissent la base de non-régression.

Le catalogue actuel des voies et les plafonds testés sont décrits dans POINTS.md et PROGRESSION-BUDGET.md. Les références historiques 81 + 14 PG et 339/365 ont un périmètre distinct ou indéterminé par rapport aux gains existants.


## Commandes LUST et Pêchés

| Routes | État du raccordement de progression |
|---|---|
| sin-learn | Débit PG centralisé, reçu persistant et contrôle des prérequis |
| sin-pardon, sin-full-pardon, sin-nap | Transaction et reçu de commande |
| sin-lust-act, sin-craft-mold, sin-craft-onahole, sin-use-onahole | Transaction et reçu de commande |
| train-slave-lust, hold-scene | Transaction et reçu de commande ; la voie de salle accepte le même mécanisme |
| perform-domination, continue-domination | Transaction et reçu de commande |
| npc-seduce, npc-hypnotize, npc-lust-act, npc-infiltrate, npc-geass, npc-break, npc-purify, npc-corrupt, npc-satisfy, npc-recruit-dette, npc-service | Transaction et reçu de commande |
| battle-command, cast-spell, resolve-capture, trigger-trap, continue-trap | Transaction et reçu de commande |
| dialogue-action, dialogue-choice | Transactions existantes et contrôle des révisions de session |

Le package lust conserve ses règles métier. Les gains de progression existants sont centralisés à leur point d'attribution ; les nouveaux reçus de commande empêchent de rejouer un coût ou un résultat déjà validé si le même identifiant arrive à nouveau. Les appels historiques sans identifiant restent utilisables. Les interfaces concernées transmettent les identifiants pour les actions du registre frontend ; la révision du dialogue reste la protection propre aux commandes de dialogue.

Les tests du registre de commandes, du package lust, des Pêchés, du combat, des PNJ, de la restauration et de la progression couvrent les régressions. La recette spécifique de chacun des scénarios P0 reste à compléter après les arbitrages de game design.
