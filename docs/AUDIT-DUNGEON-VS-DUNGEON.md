# Audit Donjon vs Donjon

Base 9f9e0de3b3365cfb75166ac7037b5d6e5048b2f3, main après PR 73. Dépôt propre, aucun AGENTS.md. Référence locale 160 fichiers et 1 369 tests, typecheck et ESLint réussis. Les contrats Workforce, les branches de narration, la refonte UI, les talents et la progression LUST partagent les mêmes points d'entrée. Les archives de docs/PACTES-RESONANCE-IMPLEMENTATION.md décrivent une situation antérieure aux six pactes. La matrice LUST de 371ce53 est historique. Le code courant prévaut.

## Périmètres et risques

| Source | Propriété actuelle | Frontière |
|---|---|---|
| state/types, factory, domain/models | Dungeon demo, pièces, garnison, Slave, Character, ledger. Ressources et âme de You sur player. | Les bâtiments, stocks, files, équipements et missions sont hors Dungeon. Les compteurs sont des fermetures. Préserver les identifiants. |
| systems/characterRegistry, persistence/migrations, urban/registry | Character par identifiant stable, Slave par characterId, statut, contrats, transferts et pactes. | Aucun rapprochement par nom. Les missions sélectionnent aussi certains personnages sans fiche. Séparer le registre mondial des listes d'agents. |
| commands/rooms, workshop, crafting, systems/materials | Dépenses validées, inventaire nommé, rotation, total dérivé, recettes et réservations. | La capacité et les remises dépendent du héros. Les services doivent recevoir le bon propriétaire. |
| workforce/clock, activities, orders et systems/daySystem | Plages, repos, décisions, crédits, entretien et construction. | Le marqueur resolved utilise missionMinute. Les événements journaliers, la ville et la nuit sont liés au héros. Extraire les opérations locales. |
| city/state, missions/runtime, world/rules, systems/endDay | Temps 08 h à 20 h, trajets, échéances, rituels, clôture, idempotence. | Les devis spirituels avancent une copie. Le traitement se fait sur l'état validé. Un jour est incrémenté au retour du raid. |
| worldMap, geography, world/dto, world/save | Helliyard, ville, villages, routes et verrouillages. | Seul Helliyard est un donjon cartographié. Utiliser les abords accessibles, sans remplacer les sites du lore. |
| raid/start, raid/raiders, commands/raid, sim/raidSim, battleSim | Composition par menace et niveau, profil, variante, pièges, JRPG, résolution des ennemis, récompenses. | RaidSim accepte Dungeon et RaidState, un envahisseur à la fois. Les alliés entrent en combat avec des monstres. Le lord est un acteur tactique. La capture et les récompenses historiques appartiennent à Helliyard. |
| packages/lust, sins, soul, urban/combat | Paliers, états, résistances, coûts, pactes et progression. | Aucun changement de formule. Isolation des actions stratégiques. Le patron des pactes de monstres est hero. |
| city/lifecycle, dialogue/engine, quests, narrative/runtime | Chaos, stabilité, factions, événements, scénarios, relations. | Aucun nouveau barème régional, aucun transfert automatique de contrat ni déblocage du Trône. |
| persistence/save, snapshot, codec, state/rollback, progression/receipts | Versions 1 à 3, Map, Set, BigInt, restauration des compteurs et déduplication. | Étendre le bloc optionnel et le rollback. Restaurer les références et valider avant publication. |
| dto/dungeon, contracts, web/main, pages, game-api, ui/event-log | Navigation, commandes, écrans et journal. | Ne transmettre que les connaissances acquises. Le client ne décide aucun coût ou résultat. |

## Risques à isoler

Les règles de la ville, les bonus de You, les événements de capture et les quêtes sont couplés au domaine historique. Les états de combat du simulateur sont distincts des projections. Les blessures et les points de vie doivent être restitués à l'unité d'origine. Les décisions de conquête, de destruction et de reconstruction définitives restent soumises à arbitrage. Le cahier historique précise que You intervient tactiquement sans jauge de PV. Les tests de caractérisation couvrent la reprise, les ressources et la séparation des comptes.

## Addendum V1.2 — critères 15 et 16

Révision demandée : `9846595d5fc7cf92ab01eb7967f0500adf6a74ef`, qui est aussi le HEAD de `origin/main` au début de l’audit. Les fichiers `versus` et les rapports V1.1 ont été relus avec le code réel.

Constats confirmés : une seule unité attaquante, des acteurs de combat copiés, une réinitialisation des monstres par la récupération régionale, une mutation des pièges avant résolution et des références partagées dans `localState()`. Le risque P0 d’isolation était donc réel, pas seulement documentaire.

Correctifs caractérisés : contextes clonés et registre limité au domaine, répercution complète avec préservation des identités, transactions de campagne, copie temporaire de rencontre, réconciliation des fiches et des défenseurs, rapport dérivé des mutations, récupération régionale sans réinitialisation des monstres. Le cœur physique utilise les transitions autorisées et Workforce pour la reconstruction. Les transitions spirituelles, la destruction, les dégâts structurels et les armées composites restent bloqués ou partiels.
