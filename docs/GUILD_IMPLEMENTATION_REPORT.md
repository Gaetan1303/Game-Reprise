# Intégration guilde — consolidation en cours

Base inspectée : `a5e594a`. Catalogue de référence : `fe6c0e399713a6316ea9c21f19bb1177a363355a`.

Les quatre contrats historiques, quinze supplémentaires et trois futurs sont présents.
`npcLines.ts` est déjà la source des répliques ; `voices.ts` sert de point d'entrée.
Les remises passent déjà par `openTurnInDialogue`, avec file persistante et choix relationnels.
Ces raccords ne suffisent pas à déclarer tous les objectifs métier implémentés.

## État individuel constaté avant raccord des résolveurs

PARTIAL signifie ici : acceptation, déplacement, action temporisée, récompense et narration raccordés,
mais absence de preuve structurée indépendante du statut `ready` et de résolveur spécialisé.
LOCKED signifie : résolution indisponible explicitement, sans simulation de combat par le temps.

| Contrat | Statut | Dépendance restante |
|---|---|---|
| reconnaissance-des-passeurs | PARTIAL | Preuve de reconnaissance |
| relais-des-invoques | PARTIAL | Preuve d'exploration |
| echantillon-de-pierre-muette | PARTIAL | Acquisition et remise de ressource |
| temoignage-du-hameau | PARTIAL | Témoignage validé par dialogue |
| cave-de-la-taverne | LOCKED | Combat de surface |
| registre-egare | PARTIAL | Preuve d'enquête |
| pli-du-comptoir | PARTIAL | Preuve de livraison |
| herbes-ameres | PARTIAL | Acquisition et remise de ressource |
| gobelins-du-bac | LOCKED | Combat de surface |
| sentinelle-fissuree | PARTIAL | Preuve de reconnaissance |
| sel-de-l-aube | PARTIAL | Preuve de livraison |
| toile-de-la-route | LOCKED | Combat de surface |
| mage-renegat | LOCKED | Traque et combat de surface |
| ronde-de-nuit | PARTIAL | Objectif de protection |
| cultistes-sous-l-eglise | LOCKED | Combat de surface |
| convoi-disparu | PARTIAL | Preuve d'enquête |
| noble-au-bal | LOCKED | Identification et combat de surface |
| sentinelle-d-obsidienne | LOCKED | Combat de surface |
| maitre-des-mages | LOCKED | Traque et combat de surface |
| ruines-de-yozakura | LOCKED | Route future |
| val-putride | LOCKED | Route future |
| crocs-brises | LOCKED | Route future et diplomatie |

## Première consolidation

`geography.ts` centralise HOME/CITY/FERRY/STONE sans dépendance de catalogue.
`worldMap.ts` conserve ses exports pour les consommateurs existants et les identifiants restent inchangés.
La consolidation complète des autres lieux et du catalogue de missions reste à effectuer.

## Travail restant

Résolveurs et preuves serveur, migration des preuves historiques, tableau filtrable,
intégrations JRPG, validation automatique complète des catalogues et tests d'intégration/E2E.
Le rang initial est actuellement « Aspirant » ; la demande indique « Novice ».
Les seuils restent 0/1/3/6/10.

## Validation

Aucune validation exécutée pour ce lot : exécution reportée à la fin du chantier à la demande de l'utilisateur.
CI GitHub et packaging Game Core non vérifiés. Ce rapport ne vaut pas livraison complète.
