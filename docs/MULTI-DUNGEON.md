# Registre des domaines

GameState conserve Helliyard et son identifiant historique. versus.domains contient les autres domaines. Chaque entrée possède son maître, ses salles, son ledger, son stock, ses bâtiments, ses travaux et son périmètre de missions. localState crée une vue clonée pour les services de gestion, limitée aux personnages du domaine. withDomain répercute tous les champs gérés et fusionne les entités existantes sans changer leurs identités. Les compteurs locaux sont préfixés par domaine. Character reste la référence commune, sans propriété commune des ressources. Les agents d’un autre domaine sont exclus des missions.

Les profils générés s’appuient sur raiderRoster. Les maîtres sont des personnages uniques. La génération réserve les abords de villages accessibles et conserve la géographie de worldMap. Les maîtres narratifs nécessitent un catalogue et une attribution validés.
