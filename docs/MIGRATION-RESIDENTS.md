# Migration des résidents

Les versions globales 1 à 3 restent acceptées. L'extension facultative dungeon.workforce est versionnée indépendamment. Son absence conserve les mécanismes historiques jusqu'à activation. Aucune journée antérieure n'est simulée. La migration Character existante établit les liens avant la validation. L'origine de rencontre est facultative pour les anciennes fiches. Aucun rapprochement par nom.

Les carrières sont sérialisées dans les fiches Slave. Les ordres, priorités, plafond d'expédition, production cumulée et dernière échéance sont dans le donjon. Les réservations contiennent les quantités prélevées par unité. Les coûts sont en BigInt via le codec existant. Le stock libre est sauvé dans domainInventory. Un chargement ne débite rien.

Le validateur refuse les versions inconnues, les dates futures, les plages hors limites, les points incohérents, les ordres dupliqués, les cibles invalides et les quantités ou tarifs incompatibles avec les catalogues. Les ordres actifs ne peuvent pas excéder la capacité de stockage. Les références de cibles sont vérifiées après restauration des salles, bâtiments et recettes.

Le rollback du donjon couvre les carrières et les ordres. La restauration commune couvre également les missions, les reçus, les compteurs, le journal, les stocks, les équipements, la progression et le temps. Les tests de reprise utilisent le codec réel et le parcours HTTP. Les sauvegardes de parties sans intendance sont couvertes par les tests historiques de migration.
