# Protection LUST

| Propriétaire et contexte | Lecture et mutation | Conditions et dépendances | Vérification |
|---|---|---|---|
| packages/lust machine, stages, wounds, domination | Paliers, blessures, résistances, progression de scène | Acteur de rencontre, seuils et règles de combat | machine.test, stages.test, wounds.test, domination.test |
| sim/battleSim et raidSim | Actions, statuts, résistance, effets et résultat | Initiative, acteur, cible, dommages, état de la salle | battleSim.test, raidSim.test |
| commands/raid, capture et sins/engine | Actions de You, coût, Souillure, résolution et récompense | Raid nocturne, pouvoirs, prérequis, reçus | capture.test, sins.test, progressionReceipts.test |
| urban/combat, npc/chain, packages/lust/npc | États individuels, interactions urbaines, contrats | PNJ, lieu, dialogue et conditions de disponibilité | combat.test, npc.test, pact.test |
| systems/characters, dto/characters, raid/images | Portraits, variantes, catalogues et paliers | Identifiant stable et état de la fiche | images.test, slave-lust-scenes.test |
| soul/heritages, charge, pacts | Modificateurs, charge et ressources de You | Héritage, conditions et engagements individuels | heritages.test, resonance.test |
| persistence/save et migrations | Fiches, progression, contrats, combat, comptes | Version et validation des références | characterRegistry.test, gameState.test |

Les invasions militaires utilisent les règles physiques et les résistances du simulateur. Les scénarios stratégiques ne créent aucune interaction adulte, récompense de capture ou nouvelle commande LUST. Les pouvoirs de You restent sous le contrôle des commandes historiques. Les pièges et créatures dont l'effet nécessite un arbitrage LUST doivent être isolés.
