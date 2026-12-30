# Contrats d’intégration

Les projections et le web lisent les données du serveur. Les commandes passent par les gardes de phase et les services propriétaires. Le rollback partagé restaure les données décrites ci-dessous, les compteurs, le journal et les reçus. La sauvegarde encode les Map et BigInt. Les extensions métier doivent être versionnées et validées après les migrations existantes.

| Propriétaire | Lecture, commandes et événements | Invariant et persistance |
|---|---|---|
| Character, Slave, urban/registry | Capture, marché, transfert, contrat, affectation, rappel et vente. Roster et missions lisent les identifiants. | Identité par characterId, logement via assignment, statut via registre. Fiche professionnelle attachée au lien existant. |
| packages/lust, sins, dialogues | Scènes, entraînement, domination, combats, échéances et crédits. Lecture des indisponibilités uniquement. | Modules propriétaires des effets, images, consentement, contrats et progression. États sauvés dans leurs emplacements historiques. |
| city/state, endDay | Déplacements, actions et fermeture. Échéances missionMinute. | Une seule horloge, aucune production pendant la nuit. Marqueur de résolution sauvegardé. |
| missions/engine et runtime | mission-start, mission-archive, syncMissions, résultat et butin. | Agent par Character, résultat unique, aucune tâche locale pendant l'absence. Registre existant. |
| LedgerService et DayEconomyService | Débits, revenus, entretien, remboursements et impayés. | Solde non négatif, écritures en BigInt. Pas de salaire. |
| systems/materials et domain/crafting | Collecte, dépense générique, consommation nommée, butin. | Stacks uniques, total dérivé, rotation sauvegardée. Réservations rattachées aux ordres. |
| commands/crafting, workshop | Fabrication manuelle et file, devis et historique. | Recettes existantes, validation des coûts et des postes. Journal borné. |
| commands/rooms, workshop, dungeon | Construction, amélioration, aménagements, armement et désarmement. | Niveau opérationnel avant achèvement, salles actives seules dans floorRoomIds. |
| raid/start, raid/raiders | Déclenchements, défenses, captures et retour au jour. | Aucune mutation professionnelle au combat. Sauvegarde du raid et des acteurs. |
| progression, systems/characters | XP, points, compétences, récompenses et reçus. | Maîtrises professionnelles distinctes des niveaux RPG. Aucun gain général implicite. |
| city/state | Historique, événements datés et news. | Identifiant stable, 200 entrées, pas de toast par unité. |
