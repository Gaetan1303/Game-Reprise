# Pertes persistantes — DONJON VS DONJON V1.2

## Base et audit

Base auditée : `9846595d5fc7cf92ab01eb7967f0500adf6a74ef`, identique au HEAD distant au moment de l’audit. Aucun commit supplémentaire n’existait entre cette revue et `origin/main`.

Le code initial ne persistait que le PV de l’attaquant principal. Les autres acteurs de combat étaient des projections `RaidActor`, les PV des monstres étaient réinitialisés par `recoverDefenders()` et `prepare()` modifiait les cooldowns des pièges avant la résolution. Les contextes `localState()` partageaient encore des références et `withDomain()` ne répercutait pas tous les champs.

## Implémentation

- `localState()` clone les ressources, l’âme, les inventaires, les bâtiments, les files et le registre des personnages propres au domaine. Le registre Character reste commun pour les identités, mais chaque vue ne contient que les personnages du domaine.
- `withDomain()` répercute tous les champs gérés et fusionne les entités existantes sans changer leurs identifiants ou leurs références d’objet. Une erreur restaure le compteur local.
- `mobilize()` et `resolveCampaign()` utilisent la transaction partagée. Une campagne terminée ne peut pas être résolue une seconde fois.
- La rencontre utilise une copie temporaire `combatDungeon`. À la fin ou au retrait, `reconcileEncounter()` réconcilie les PV, effets, alliés, monstres et pièges avec les fiches persistantes.
- `recoverDefenders(local, { restoreMonsters: false })` est utilisé uniquement pour la clôture régionale. La récupération historique des raids nocturnes conserve son comportement par défaut.

## Rapport de pertes

Le rapport est stocké dans `Campaign.lossReport` uniquement pour les nouvelles campagnes. Il est calculé à partir des instantanés avant mobilisation et des mutations après résolution ; il ne pilote aucune mutation.

| Catégorie | État implémenté | Limite |
|---|---|---|
| Unités | PV, PV maximum, fatigue, XP, niveau, équipement, Character, domaine et statut militaire dérivé | Groupes de résidents, sans unités non résidentes |
| Défenseurs | PV et maximum persistants pour toutes les fiches du domaine cible | Aucun statut de mort automatique |
| Monstres | PV et effets réconciliés avec les occupants d’origine | Pas de règle nouvelle de destruction ou de capture |
| Équipements | Identifiants conservés, aucune duplication, perte calculée si un retrait existe | Aucune destruction ou récupération automatique inventée |
| Consommables | Inventaires avant/après exposés ; aucun consommable n’est mobilisé par le moteur actuel | Aucune consommation nouvelle |
| Ravitaillement | Débit unique du supply au départ, sans remboursement au retrait | Les autres dépenses de Workforce ne sont pas attribuées à la campagne |
| Pièges | Déclenchement, armement et cooldown réconciliés | Dégâts structurels et destruction non arbitrés |
| Structures | Niveaux de salle lus avant/après | Aucune durabilité arbitraire |
| Ressources | Supply et soldes avant/après pour les deux domaines | Production, chantier et entretien restent distincts des pertes de campagne |

## Récupération et disponibilité

Le statut militaire est dérivé des données existantes : `mobilized`, `due`, `encounter`, `raidHp`, `raidMaxHp`, `fatigue` et `Character.status`. Il ne crée pas une seconde machine persistante incompatible. Une unité à zéro PV reste indisponible ; la mort, la disparition et la détention ne sont pas déduites arbitrairement du combat.

Les soins, le repos et la maintenance existants peuvent ensuite restaurer une unité ou un piège selon leurs règles. Les pertes du rapport restent celles constatées à la résolution ; une récupération ultérieure est une mutation distincte.

## Transactions et sauvegarde

Les champs nouveaux sont optionnels. Les saves sans `lossReport`, sans `combatDungeon` ou sans `physicalHistory` restent lisibles. Aucune perte n’est inventée rétroactivement pour une ancienne campagne. Les références de campagne, les rencontres et les ordres de réparation sont validés au chargement.

## Vérification

La suite `losses.test.ts` exécute 13 scénarios LOSS. Onze sont validés ; LOSS-06 reste partiel pour les armées composites et LOSS-08 pour la preuve exhaustive de parité joueur/IA. Les tests de rollback, d’idempotence, de sauvegarde et d’isolation sont inclus. Le lot suivant couvre dans `campaign.test.ts` la perte du chef, la reprise du combat et la libération de tous les membres au retrait.
