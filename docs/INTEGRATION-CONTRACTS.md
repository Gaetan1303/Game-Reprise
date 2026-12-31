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

## Intendance V1

workforce/schedule reçoit les intentions du joueur et vérifie la version. workforce/clock résout les intervalles en utilisant la minute du jeu. workforce/activities lit les disponibilités de la fiche existante et demande les missions à missionCommand. L'attribution d'une récompense reste sous la responsabilité de syncMissions. La fermeture appelle la résolution avant le traitement de la nuit. Le marqueur resolved rend les appels répétés sans effet.

workforce/orders gère les états, l'or via LedgerService, les matières via spendMaterials et les livraisons. La fiche de la salle et le niveau du bâtiment changent à la livraison. Les commandes de forge utilisent la consommation et la sortie de domain/crafting. Les réservations sont attachées aux ordres. La capacité de stockage inclut les matières réservées. Les mutations passent par les transactions existantes et le reçu commandId. Les événements d'intendance sont inscrits dans city.history puis projetés dans le journal web.

Les commandes de planning et la file de forge sont disponibles en gestion à Helliyard. Les DTO en lecture seule portent les raisons, les affectations et les estimations. Le contrat WorkforceDto est défini dans packages/contracts. Le validateur de reprise intervient après les migrations du registre et de l'inventaire. Les versions antérieures sans extension conservent leurs mécanismes jusqu'à activation.

## Donjon vs Donjon

| Propriétaire | Lecteurs et mutations | Temps et protection |
|---|---|---|
| Character, Dungeon, Workforce | registry, generation, withDomain. Identités mondiales, stocks, ordres et comptes locaux. | Le codec conserve les identités. Le rollback restaure les comptes et les files. |
| Économie, inventaire et craft | economy, workshop, materials, ledger, crafting. Les ordres passent par les devis et réservations. | Échéances existantes, débit local, aucune fusion des stocks. |
| Missions, relations, diplomatie | scout utilise missionCommand. contact, treaty et dispatch enregistrent les accords et convois. | Fin de mission, livraison unique et contrôle préalable de la capacité. |
| Raids et combat urbain | battle pilote RaidSim sur le défenseur. urban/combat conserve ses propres commandes. | Rencontre sérialisée, groupe mobilisé indisponible, résolution unique. |
| LUST, Péchés, pactes et contrats | Modules historiques propriétaires des effets et des prérequis. Le domaine lit les indisponibilités. | Aucune mutation stratégique de ces états. |
| Héritages, talents, Résonance et Blessure | player et soul/charge portent les droits personnels. Les maîtres disposent de leurs propres ressources. | Aucun transfert de capacité. |
| Dialogue, quêtes, Chaos, stabilité et factions | narrative/runtime reçoit territory.changed. world/dto projette les campagnes connues. | Événement corrélé, aucun barème régional ajouté. |
| Journal et interface | city.history, historique des campagnes, versusDto et pages/versus. | Visibilité limitée aux participants et connaissances de You. |

La commande `versus-invade` accepte `group: true` pour mobiliser les résidents indiqués sur la carte. `versus-step` accepte `targetId` uniquement pendant le tour d’un attaquant en campagne manuelle. Le moteur valide la cible vivante et applique l’attaque physique. Les mêmes actions alimentent le journal et les pertes. `versus-auto` peut prendre la suite d’un tour manuel.

Les commandes versus passent par applyGlobalAction, le contrôle de version et les reçus. Le rollback commun contient le registre régional. Le bloc optionnel versus de la sauvegarde est contrôlé par validateRegistry et validateRegion.
