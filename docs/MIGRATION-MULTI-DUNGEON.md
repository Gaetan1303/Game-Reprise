# Sauvegarde

Les versions globales 1 à 3 demeurent lisibles. Le bloc optionnel versus version 1 se crée sur demande après le prologue. Aucune génération rétroactive. Le codec existant conserve cartes, ensembles et BigInt. La restauration vérifie les identités, les comptes, les stocks, les chantiers, les références de campagne, les unités mobilisées et les cœurs. Les rencontres conservent l’état de RaidSim, le journal et le générateur. Les champs `lossReport`, `combatDungeon` et `physicalHistory` sont optionnels ; leur absence dans une ancienne campagne ne crée aucune perte rétroactive. Les ordres `core-repair` sont validés avec Workforce. Le rollback partagé inclut le bloc régional. Le retour à une version antérieure du jeu reste non vérifié.

Les campagnes à plusieurs résidents enregistrent les identifiants dans `members`. Une ancienne campagne sans ce champ conserve son unique unité `unit`. Le premier combattant actif et les autres membres sont enregistrés dans `raid.raider` et `raid.reinforcements`. Le chargeur contrôle l’unicité des membres, leurs affectations et l’acteur actif du combat. Le rapport des pertes conserve l’ordre de mobilisation même si le chef tombe.

Le champ facultatif emptySites conserve les villages reconnus sans donjon. Les sauvegardes antérieures sans ce champ restent lisibles. Un site déclaré vide ne peut pas porter de territoire.
