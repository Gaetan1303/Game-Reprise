# DONJON VS DONJON V1.1

## 1. Identification de la livraison

| Information | Valeur |
|---|---|
| Chantier | DONJON VS DONJON V1.1 |
| Dépôt | Gaetan1303/Game-Reprise |
| Branche | feature/dungeon-versus-dungeon |
| SHA initial | 9f9e0de3b3365cfb75166ac7037b5d6e5048b2f3 |
| SHA final | e94f60b23267661c6dd09f0752c2d61aac0282a3 |
| Date de livraison | 2026-12-31 |
| Nombre de commits | 13 |
| Fichiers ajoutés | 26 |
| Fichiers modifiés | 18 |
| Fichiers supprimés | 0 |
| Lignes ajoutées | 1555 |
| Lignes supprimées | 10 |
| Pull Request | Aucune |
| GitHub Actions | [Windows et Ubuntu réussis sur e94f60b](https://github.com/Gaetan1303/Game-Reprise/actions/runs/52911272919) |
| Statut global | PARTIEL |

Les chiffres couvrent la livraison fonctionnelle jusqu’au correctif de reconnaissance inclus. Le commit de documentation qui contient ce rapport est hors de ce calcul. Les preuves sont consultables depuis le dépôt.

## 2. Résumé exécutif

La carte Monde permet de générer des rivaux, de les découvrir, de mobiliser un résident et de gérer un fort occupé. La recette Chromium a traversé ces étapes à partir d’une sauvegarde préparée avec les résidents du donjon initial. Les domaines possèdent des comptes, stocks, chantiers et maîtres distincts. Ils partagent l’horloge, le registre des personnages et les services de production. Une invasion entre IA a été exécutée et enregistrée.

Les limites principales concernent les armées, les décisions tactiques, les guerres prolongées, les effets narratifs et la reconstruction. Les budgets, seuils et conséquences définitives nécessitent une validation du propriétaire. La portée des contrôles de sauvegarde et des tests de progression est détaillée ci-dessous.

## 3. Matrice de conformité aux arbitrages

| ID | Arbitrage | Implémentation réelle | Statut | Preuve |
|---|---|---|---|---|
| ARB-01 | Génération procédurale | Graine et profils persistants | CONFORME | [apps/api/src/game/versus/generation.ts](../apps/api/src/game/versus/generation.ts) · generate · [apps/api/src/game/versus/generation.test.ts](../apps/api/src/game/versus/generation.test.ts) |
| ARB-02 | Territoires fixes et dynamiques | Contrôle distinct de la propriété et influence sur le site | CONFORME | [apps/api/src/game/versus/core.ts](../apps/api/src/game/versus/core.ts) · settleCore · [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) |
| ARB-03 | Économie identique joueur/IA | Devis et entretien partagés, couverture partielle des métiers | PARTIEL | [apps/api/src/game/versus/economy.ts](../apps/api/src/game/versus/economy.ts) · decide · [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) |
| ARB-04 | Maîtres narratifs et générés | Maîtres générés uniquement | PARTIEL | [apps/api/src/game/versus/generation.ts](../apps/api/src/game/versus/generation.ts) · generate · [apps/api/src/game/versus/generation.test.ts](../apps/api/src/game/versus/generation.test.ts) |
| ARB-05 | Armées selon le maître et le domaine | Un résident par campagne | PARTIEL | [apps/api/src/game/versus/campaign.ts](../apps/api/src/game/versus/campaign.ts) · mobilize · [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) |
| ARB-06 | Logistique variable | Durée et coût liés au trajet | CONFORME | [apps/api/src/game/versus/diplomacy.ts](../apps/api/src/game/versus/diplomacy.ts) · route · [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) |
| ARB-07 | Guerre selon relations et contexte | Contact et traités, contexte limité | PARTIEL | [apps/api/src/game/versus/campaign.ts](../apps/api/src/game/versus/campaign.ts) · planConflict · [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) |
| ARB-08 | Invasion directe | Parcours réel des salles | CONFORME | [apps/api/src/game/versus/battle.ts](../apps/api/src/game/versus/battle.ts) · step · [apps/api/src/game/versus/battle.test.ts](../apps/api/src/game/versus/battle.test.ts) |
| ARB-09 | Cœur physique et spirituel | Physique et reconstruction actives ; cycle spirituel bloqué | PARTIEL | [apps/api/src/game/versus/coreLifecycle.ts](../apps/api/src/game/versus/coreLifecycle.ts) · [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) |
| ARB-10 | Gestion directe et gouverneurs | Construction directe et délégation | PARTIEL | [apps/api/src/game/versus/core.ts](../apps/api/src/game/versus/core.ts) · administer · [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) |
| ARB-11 | Transport selon les moyens | Convoi terrestre uniquement | PARTIEL | [apps/api/src/game/versus/diplomacy.ts](../apps/api/src/game/versus/diplomacy.ts) · dispatch · [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) |
| ARB-12 | Diplomatie progressive | Trois types, alliance au rang 2 | PARTIEL | [apps/api/src/game/versus/diplomacy.ts](../apps/api/src/game/versus/diplomacy.ts) · treaty · [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) |
| ARB-13 | Simulation complète IA contre IA | Une invasion, sans campagne prolongée | PARTIEL | [apps/api/src/game/versus/campaign.ts](../apps/api/src/game/versus/campaign.ts) · resolveCampaign · [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) |
| ARB-14 | Reconstruction après défaite | Reprise du contrôle et intendance | PARTIEL | [apps/api/src/game/versus/core.ts](../apps/api/src/game/versus/core.ts) · rebuild · [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) |
| ARB-15 | Plusieurs voies vers le Trône Cendré | Conditions en attente | NON IMPLÉMENTÉ | [apps/api/src/game/world/dto.ts](../apps/api/src/game/world/dto.ts) · journalDto · Trône en attente |

## 4. État d’avancement des lots

Chaque ligne reprend les exigences du §48. Le numérateur compte les éléments livrés et vérifiés dans le périmètre indiqué. Les critères de fin de lot et les limites de la recette restent distincts de ce décompte. Le §9 détaille la jouabilité.

| Lot | Périmètre | Exigences satisfaites / total | Statut | SHA | Blocage |
|---|---|---|---|---|---|
| 0 | Audit et caractérisation | 7 / 7 · Audit du HEAD, cartographie, tests historiques, contrats LUST et Workforce, migrations, risques | TERMINÉ | 52fb346 | Aucun sur les livrables d’audit |
| 1 | Architecture multidomaine | 5 / 6 · Contextes, identités, registre, ressources, commandes historiques | PARTIEL | 6cb379e | Migration de parties historiques réelles |
| 2 | Monde procédural | 5 / 6 · Seed, donjons, territoires, connaissances, persistance | PARTIEL | 655c309 | Maîtres narratifs |
| 3 | Économie et autonomie | 4 / 6 · Workforce, production, construction, entretien | PARTIEL | eba1545 | Fabrication autonome complète, décisions étendues |
| 4 | Diplomatie et renseignement | 4 / 6 · Relations, traités, missions, transport | PARTIEL | 2fc2eaf | Brouillard étendu et logistique multi-moyens |
| 5 | Généralisation du combat | 3 / 7 · Contextes, résolution automatique, raids historiques | PARTIEL | d8b85c6 | Rencontres multiples, tactique, résistances et LUST multidomaines |
| 6 | Guerres et invasions | 3 / 7 · Mobilisation, déplacement, invasion directe | PARTIEL | 168d1ad | Armées, campagnes, guerre IA complète et conséquences |
| 7 | Cœur et conquête | 2 / 6 · Cœur physique, occupation | PARTIEL | 0a5dc62 | Évolution du lien spirituel, résolutions, gouverneurs et reconstruction |
| 8 | Monde narratif | 0 / 7 · Événement et prédicat intégrés en préparation | PARTIEL | 729a2ae | Chaos, stabilité, factions, dialogues, quêtes, politique et Trône |
| 9 | Interfaces et stabilisation | 6 / 9 · Carte, invasions, journaux, mesures, E2E, CI | PARTIEL | 9277c65 | Administration complète, campagnes et équilibrage |

## 5. Matrice de protection des logiques métier

Les statuts portent sur les comportements effectivement exercés par les tests cités. Les extensions de contexte sont indiquées même lorsque les formules historiques sont conservées.

| Système | Comportement initial | Modifications | Comportement final | Tests | Statut |
|---|---|---|---|---|---|
| LUST | Paliers et résistances | Restriction militaire | État individuel préservé | [packages/lust/src/machine.test.ts](../packages/lust/src/machine.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Sept Péchés | Sept branches de You | Maître local distinct | Sin conservé au chargement | [apps/api/src/game/sins/sins.test.ts](../apps/api/src/game/sins/sins.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Pactes | Liens individuels | Maintien des liens | Pacte urbain repris | [apps/api/src/game/urban/pact.test.ts](../apps/api/src/game/urban/pact.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Contrats | Contrats urbains | Filtre des résidents | Contrat actif après recrutement | [apps/api/src/game/urban/pact.test.ts](../apps/api/src/game/urban/pact.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Blessure spirituelle | État de l’âme | Contexte du maître | Couverture spécifique incomplète | [apps/api/src/game/soul/resonance.test.ts](../apps/api/src/game/soul/resonance.test.ts) | NON VÉRIFIÉ |
| Résonance spirituelle | Résonance de You | Contexte du maître | Progression historique | [apps/api/src/game/soul/resonance.test.ts](../apps/api/src/game/soul/resonance.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Héritages | Bonus d’origine | Vue locale | Bonus historiques | [apps/api/src/game/soul/heritages.test.ts](../apps/api/src/game/soul/heritages.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Compétences | Progression du héros | Profils de résidents | Actions historiques | [apps/api/src/game/../gameState.test.ts](../apps/api/src/game/../gameState.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Talents | Arbre du héros | État local | Couverture spécifique incomplète | [apps/api/src/game/../gameState.test.ts](../apps/api/src/game/../gameState.test.ts) | NON VÉRIFIÉ |
| Person / Character | Fiche et identifiant | Registre commun | Identités distinctes | [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |
| Combat urbain | Rencontre urbaine | Garde de disponibilité | Suite urbaine verte | [apps/api/src/game/urban/combat.test.ts](../apps/api/src/game/urban/combat.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Raids nocturnes | Raid de fin de journée | Clôture régionale | Raid historique testé | [apps/api/src/game/raid/start.test.ts](../apps/api/src/game/raid/start.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |
| Pièges | Déclenchement en salle | RaidSim partagé | Piège physique simulé | [packages/sim/src/raidSim.test.ts](../packages/sim/src/raidSim.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |
| Monstres | Garnison et PV | Combat partagé | Sentinelle neutralisée | [packages/sim/src/battleSim.test.ts](../packages/sim/src/battleSim.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |
| Workforce | Planning des résidents | Blocage militaire | Chantiers persistants | [apps/api/src/game/workforce/clock.test.ts](../apps/api/src/game/workforce/clock.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |
| Craft | Recettes et réservations | File du rival | Atelier commun | [apps/api/src/game/workforce/craft.test.ts](../apps/api/src/game/workforce/craft.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |
| Économie | Compte de Helliyard | Comptes distincts | Entretien réel | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |
| Inventaires | Stocks nominatifs | Convoi | Livraison unique | [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |
| Missions | Agents et échéances | Reconnaissance | Mission de 120 min | [apps/api/src/game/missions/runtime.test.ts](../apps/api/src/game/missions/runtime.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |
| Dialogues | Dialogue actif | Garde de la carte | Dialogue historique testé | [apps/api/src/game/dialogue/dialogue.test.ts](../apps/api/src/game/dialogue/dialogue.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Quêtes | Quêtes historiques | Événement territorial | Quête de Tsunade testée | [apps/api/src/game/quests/tsunadeDebt.test.ts](../apps/api/src/game/quests/tsunadeDebt.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Chaos | Calcul urbain | Pas de barème régional | Règles de ville | [packages/sim/src/city/chaos.test.ts](../packages/sim/src/city/chaos.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |
| Stabilité | Calcul local | Intendance régionale | Calcul historique | [apps/api/src/game/workforce/stability.test.ts](../apps/api/src/game/workforce/stability.test.ts) | NON VÉRIFIÉ |
| Factions | Relations de la ville | Relations entre maîtres | Effets régionaux incomplets | [apps/api/src/game/city/city.test.ts](../apps/api/src/game/city/city.test.ts) | NON VÉRIFIÉ |
| Prologue | Introduction | Activation différée | Parcours historique | [apps/api/src/game/onboarding/prologue.test.ts](../apps/api/src/game/onboarding/prologue.test.ts) | INCHANGÉ ET VÉRIFIÉ |
| Tutoriel | Apprentissage | Garde de progression | Carte après prologue | [e2e/onboarding.spec.mjs](../e2e/onboarding.spec.mjs) | INCHANGÉ ET VÉRIFIÉ |
| Sauvegardes | Versions 1 à 3 | Bloc optionnel | Validation des références | [apps/api/src/game/versus/validation.test.ts](../apps/api/src/game/versus/validation.test.ts) | ÉTENDU SANS RÉGRESSION VÉRIFIÉE |

## 6. Rapport spécifique LUST — P0

### 6.1 Périmètre des modifications

| Fichier | Symbole | Modification directe ou indirecte | Justification | Autorisation |
|---|---|---|---|---|
| packages/lust | machine, stages, wounds, domination | Aucun changement direct | Conservation des règles | Protection P0 |
| [apps/api/src/game/versus/campaign.ts](../apps/api/src/game/versus/campaign.ts) | mobilize | Indirecte | Refus des défenses LUST en invasion | Isolation militaire |
| [apps/api/src/game/versus/battle.ts](../apps/api/src/game/versus/battle.ts) | prepare | Indirecte | Contrôle des occupants avant RaidSim | Isolation militaire |
| [apps/api/src/game/missions/runtime.ts](../apps/api/src/game/missions/runtime.ts) | residentAvailable | Indirecte | Disponibilité des personnages | Isolation des acteurs |
| [apps/api/src/game/persistence/save.ts](../apps/api/src/game/persistence/save.ts) | exportSave / restoreSave | Indirecte | Persistance de la région | Extension de sauvegarde |

### 6.2 Vérification des invariants

| Invariant | Avant | Après | Test | Résultat |
|---|---|---|---|---|
| Formules existantes | Paliers | Paliers | [packages/lust/src/machine.test.ts](../packages/lust/src/machine.test.ts) | Suite réussie |
| Coûts | Débit de You | Débit de You | [apps/api/src/game/sins/sins.test.ts](../apps/api/src/game/sins/sins.test.ts) | Contrôle indirect |
| Résistances | Résistances de combat | Résistances de combat | [packages/sim/src/battleSim.test.ts](../packages/sim/src/battleSim.test.ts) | Contrôle indirect |
| Conditions d’activation | Conditions de scène | Conditions de scène | [packages/lust/src/stages.test.ts](../packages/lust/src/stages.test.ts) | Suite réussie |
| Commandes historiques | Actions urbaines | Actions urbaines | [apps/api/src/game/urban/combat.test.ts](../apps/api/src/game/urban/combat.test.ts) | Contrôle indirect |
| États persistants | LUST individuel | 37 après reprise | [apps/api/src/game/versus/characterization.test.ts](../apps/api/src/game/versus/characterization.test.ts) | Suite réussie |
| Contrats historiques | Pacte urbain | Pacte urbain | [apps/api/src/game/urban/pact.test.ts](../apps/api/src/game/urban/pact.test.ts) | Suite réussie |
| Catalogues | Actes disponibles | Actes disponibles | [packages/lust/src/domination.test.ts](../packages/lust/src/domination.test.ts) | Suite réussie |
| Sélection des assets | Variantes de scène | Variantes de scène | [packages/lust/src/domination.stageAssets.test.ts](../packages/lust/src/domination.stageAssets.test.ts) | Suite réussie |
| Interaction avec les Péchés | Souillure | Souillure | [apps/api/src/game/sins/sins.test.ts](../apps/api/src/game/sins/sins.test.ts) | Suite réussie |
| Interaction avec les héritages | Bonus de lignée | Bonus de lignée | [apps/api/src/game/soul/heritages.test.ts](../apps/api/src/game/soul/heritages.test.ts) | Contrôle indirect |
| Isolation des ressources | Réserves du maître | Mana de You à 3 | [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) | Contrôle indirect |
| Application des modificateurs | Effets d’héritage | Effets d’héritage | [apps/api/src/game/soul/heritages.test.ts](../apps/api/src/game/soul/heritages.test.ts) | Contrôle indirect |
| Compatibilité des sauvegardes | Fiche et âme | Fiche et âme | [apps/api/src/game/versus/characterization.test.ts](../apps/api/src/game/versus/characterization.test.ts) | Suite réussie |
| Combat urbain | Résolution urbaine | Résolution urbaine | [apps/api/src/game/urban/combat.test.ts](../apps/api/src/game/urban/combat.test.ts) | Suite réussie |
| Raids nocturnes | Début du raid | Début du raid | [apps/api/src/game/raid/start.test.ts](../apps/api/src/game/raid/start.test.ts) | Suite réussie |

### 6.3 Dépendances multidomaines

You conserve les commandes de raid, ses coûts, sa Souillure, ses héritages et ses pactes. Helliyard conserve la résolution des captures et les contrats urbains. La vue locale substitue le maître, ses ressources et le donjon. Le registre Character reste commun. Les opérations militaires emploient les transitions physiques et excluent les défenses LUST. Aucun mécanisme sexuel coercitif supplémentaire dans les guerres, captures et populations conquises. Le partage du registre et les services hérités de GameState imposent de vérifier les appels indirects. [Audit LUST](LUST-INTEGRATION.md)

### 6.4 Conclusion LUST

**NON-RÉGRESSION PARTIELLEMENT DÉMONTRÉE**

Les suites historiques passent et la sauvegarde préserve la valeur individuelle 37. Le test du registre vérifie la séparation du mana. Les combinaisons de modificateurs en environnement multidomaine restent à couvrir.

## 7. Rapport d’architecture

### Architecture avant

```mermaid
flowchart TD
  Client --> Commandes --> GameState
  GameState --> Helliyard
  GameState --> You
  GameState --> Ville
  Helliyard --> RaidSim
  GameState --> Sauvegarde
```

Les commandes lisent le donjon, le joueur, le stock et les missions du même GameState. La ville et la progression dépendent de You. [Audit](AUDIT-DUNGEON-VS-DUNGEON.md)

### Architecture après

```mermaid
flowchart TD
  Monde --> versusCommand --> GameState
  GameState --> Helliyard
  GameState --> RivalWorld --> Domain
  Domain --> localState --> Workforce
  GameState --> Character
  localState --> Character
  RivalWorld --> Campaign --> RaidSim
  GameState --> Sauvegarde
  GameState --> versusDto --> Monde
```

### Responsabilités métier

| Module | Responsabilité | Données possédées | Dépendances | Mutations autorisées |
|---|---|---|---|---|
| registry | Identités | Domain et maître | Character | Inscription |
| economy | Échéances | resolved | Workforce | Chantiers et entretien |
| diplomacy | Relations | Traités et convois | Missions, stocks | Contact et transfert |
| campaign | Mobilisation | Campagne et journal | battle, materials | Débit et résultat |
| core | Contrôle | Territoires et cœurs | Narration | Occupation et reprise |
| dto | Lecture | Projection | Connaissances | Aucune |

### Contrats d’intégration

| Producteur | Consommateur | Contrat | Données échangées | Validation |
|---|---|---|---|---|
| global | versusCommand | Version et reçu | Action et cible | [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) |
| withDomain | Workforce | Vue locale | Stock et ordres | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) |
| battle | campaign | Encounter | Raid, RNG, journal | [apps/api/src/game/versus/battle.test.ts](../apps/api/src/game/versus/battle.test.ts) |
| core | narrative | territory.changed | Site et contrôle | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) |
| save | restoreSave | versus v1 | Cartes et références | [apps/api/src/game/versus/validation.test.ts](../apps/api/src/game/versus/validation.test.ts) |
| versusDto | renderVersus | Actions filtrées | Carte et campagne | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) |

### Dette technique

| ID | Dette | Origine | Impact | Priorité | Correctif proposé |
|---|---|---|---|---|---|
| D1 | Vue locale large | GameState | Fuite de contexte | P1 | Limiter les dépendances des services |
| D2 | Un seul acteur | RaidSim | Armée limitée | P1 | Gérer les effectifs et les pertes |
| D3 | Ordre de résolution | Horloge partagée | Conflits simultanés | P2 | Tester les échéances concurrentes |

Le registre et les transitions partagées facilitent l’extraction vers Helliyard. Les services qui lisent directement GameState exigent encore une adaptation. [Contrats](INTEGRATION-CONTRACTS.md)

## 8. Inventaire des modifications

### Fichiers ajoutés

| Fichier | Responsabilité | Justification | Tests associés |
|---|---|---|---|
| [apps/api/src/game/versus/battle.test.ts](../apps/api/src/game/versus/battle.test.ts) | Recette | Équivalence des tours | [apps/api/src/game/versus/battle.test.ts](../apps/api/src/game/versus/battle.test.ts) |
| [apps/api/src/game/versus/battle.ts](../apps/api/src/game/versus/battle.ts) | Simulation de salle | Service régional | [apps/api/src/game/versus/battle.test.ts](../apps/api/src/game/versus/battle.test.ts) |
| [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Recette | Autorité militaire, combat et reprise | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) |
| [apps/api/src/game/versus/campaign.ts](../apps/api/src/game/versus/campaign.ts) | Campagne et déplacements | Service régional | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) |
| [apps/api/src/game/versus/characterization.test.ts](../apps/api/src/game/versus/characterization.test.ts) | Recette | Conservation de la fiche et des coûts | [apps/api/src/game/versus/characterization.test.ts](../apps/api/src/game/versus/characterization.test.ts) |
| [apps/api/src/game/versus/commands.ts](../apps/api/src/game/versus/commands.ts) | Commandes régionales | Service régional | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) |
| [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Recette | Occupation et reprise de Helliyard | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) |
| [apps/api/src/game/versus/core.ts](../apps/api/src/game/versus/core.ts) | Contrôle territorial | Service régional | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) |
| [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) | Recette | Traité, rupture, convoi et reçus | [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) |
| [apps/api/src/game/versus/diplomacy.ts](../apps/api/src/game/versus/diplomacy.ts) | Traités et convois | Service régional | [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) |
| [apps/api/src/game/versus/dto.test.ts](../apps/api/src/game/versus/dto.test.ts) | Recette | Brouillard et lecture sans mutation | [apps/api/src/game/versus/dto.test.ts](../apps/api/src/game/versus/dto.test.ts) |
| [apps/api/src/game/versus/dto.ts](../apps/api/src/game/versus/dto.ts) | Projection des connaissances | Service régional | [apps/api/src/game/versus/dto.test.ts](../apps/api/src/game/versus/dto.test.ts) |
| [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | Recette | Échéances et entretien | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) |
| [apps/api/src/game/versus/economy.ts](../apps/api/src/game/versus/economy.ts) | Production et échéances | Service régional | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) |
| [apps/api/src/game/versus/generation.test.ts](../apps/api/src/game/versus/generation.test.ts) | Recette | Graine, profils, défenses et reprise | [apps/api/src/game/versus/generation.test.ts](../apps/api/src/game/versus/generation.test.ts) |
| [apps/api/src/game/versus/generation.ts](../apps/api/src/game/versus/generation.ts) | Génération des rivaux | Service régional | [apps/api/src/game/versus/generation.test.ts](../apps/api/src/game/versus/generation.test.ts) |
| [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) | Recette | Isolation des comptes et rollback | [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) |
| [apps/api/src/game/versus/registry.ts](../apps/api/src/game/versus/registry.ts) | Registre des domaines | Service régional | [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) |
| [apps/api/src/game/versus/types.ts](../apps/api/src/game/versus/types.ts) | Vue métier locale | Service régional | [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) |
| [apps/api/src/game/versus/validate.ts](../apps/api/src/game/versus/validate.ts) | Validation des références | Service régional | [apps/api/src/game/versus/validation.test.ts](../apps/api/src/game/versus/validation.test.ts) |
| [apps/api/src/game/versus/validation.test.ts](../apps/api/src/game/versus/validation.test.ts) | Recette | Références invalides et chantier | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) |
| [apps/web/src/pages/versus.js](../apps/web/src/pages/versus.js) | Interface | Carte active | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) |
| [docs/AUDIT-DUNGEON-VS-DUNGEON.md](../docs/AUDIT-DUNGEON-VS-DUNGEON.md) | Audit | Traçabilité | §5 et §6 |
| [docs/LUST-INTEGRATION.md](../docs/LUST-INTEGRATION.md) | Audit | Traçabilité | §5 et §6 |
| [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | Interface | Carte active | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) |
| [scripts/measure-versus.mjs](../scripts/measure-versus.mjs) | Mesures | Reproduction | §14 |

### Fichiers modifiés

| Fichier | Modification | Impact métier | Risque de régression |
|---|---|---|---|
| [apps/api/src/game/commands/global.ts](../apps/api/src/game/commands/global.ts) | Commandes, transaction, temps | [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) | Double exécution |
| [apps/api/src/game/commands/rooms.ts](../apps/api/src/game/commands/rooms.ts) | Contrôle des salles | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Affectation concurrente |
| [apps/api/src/game/dto/dungeon.ts](../apps/api/src/game/dto/dungeon.ts) | Projection régionale | [apps/api/src/game/versus/dto.test.ts](../apps/api/src/game/versus/dto.test.ts) | Fuite d’information |
| [apps/api/src/game/dto/workforce.ts](../apps/api/src/game/dto/workforce.ts) | Libellés des ordres | Statuts partagés avec la carte | Présentation |
| [apps/api/src/game/missions/runtime.ts](../apps/api/src/game/missions/runtime.ts) | Agents et mobilisation | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Agent indisponible |
| [apps/api/src/game/narrative/worldAdapters.ts](../apps/api/src/game/narrative/worldAdapters.ts) | Condition de contrôle | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Déclenchement prématuré |
| [apps/api/src/game/persistence/save.ts](../apps/api/src/game/persistence/save.ts) | Export et restauration | [apps/api/src/game/versus/validation.test.ts](../apps/api/src/game/versus/validation.test.ts) | Références invalides |
| [apps/api/src/game/persistence/snapshot.ts](../apps/api/src/game/persistence/snapshot.ts) | Bloc optionnel | [apps/api/src/game/versus/generation.test.ts](../apps/api/src/game/versus/generation.test.ts) | Version incompatible |
| [apps/api/src/game/state/rollback.ts](../apps/api/src/game/state/rollback.ts) | Retour transactionnel | [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) | Mutation résiduelle |
| [apps/api/src/game/state/types.ts](../apps/api/src/game/state/types.ts) | État régional | [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) | Couplage global |
| [apps/api/src/game/systems/daySystem.ts](../apps/api/src/game/systems/daySystem.ts) | Services de journée | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | Entretien en double |
| [apps/api/src/game/systems/endDay.ts](../apps/api/src/game/systems/endDay.ts) | Clôture de la région | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | Échéance manquée |
| [apps/api/src/game/workforce/residents.ts](../apps/api/src/game/workforce/residents.ts) | Disponibilité militaire | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Occupation simultanée |
| [apps/api/src/game/world/dto.ts](../apps/api/src/game/world/dto.ts) | Journal des campagnes | [apps/api/src/game/versus/dto.test.ts](../apps/api/src/game/versus/dto.test.ts) | Fuite de journal |
| [apps/web/src/game-api.js](../apps/web/src/game-api.js) | Reçus de commande | [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) | Rejeu réseau |
| [apps/web/src/main.js](../apps/web/src/main.js) | Navigation Monde | [apps/api/src/game/versus/dto.test.ts](../apps/api/src/game/versus/dto.test.ts) | Écran inaccessible |
| [packages/contracts/src/actions.ts](../packages/contracts/src/actions.ts) | Actions régionales | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Charge utile invalide |
| [packages/domain/src/models.ts](../packages/domain/src/models.ts) | Mobilisation et PV | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | État de santé |

### Fichiers supprimés

| Fichier | Justification | Remplacement | Compatibilité |
|---|---|---|---|
| Aucun | Sans objet | Sans objet | Sans objet |

### Contrats publics modifiés

| Commande / DTO / API | Avant | Après | Compatibilité | Migration |
|---|---|---|---|---|
| versus-start | Absent | Graine et nombre | Action versionnée | Activation explicite |
| versus-wait | Absent | Avance limitée par échéance | Action versionnée | Activation explicite |
| versus-scout | Absent | Agent et village | Action versionnée | Activation explicite |
| versus-treaty | Absent | Accord ou rupture | Action versionnée | Activation explicite |
| versus-send | Absent | Matériau et quantité | Action versionnée | Activation explicite |
| versus-invade | Absent | Résident et cible | Action versionnée | Activation explicite |
| versus-step, versus-auto, versus-withdraw | Absent | Identifiant de campagne | Action versionnée | Activation explicite |
| versus-core | Absent | Occupation ou retrait | Action versionnée | Activation explicite |
| versus-admin | Absent | Direct, délégué, bâtiment | Action versionnée | Activation explicite |
| versus-rebuild | Absent | Retour du contrôle | Action versionnée | Activation explicite |
| Dungeon DTO | Helliyard | versus | Champ additionnel | Lecture conditionnelle |
| SaveSnapshot | Versions 1 à 3 | versus v1 facultatif, emptySites optionnel | Chargement historique | Aucune génération implicite |
| Slave | Fiche historique | mobilized, raidHp | Champs facultatifs | Lecture existante |

## 9. Fonctionnalités réellement jouables

| Fonctionnalité | Backend | Frontend | Persistance | Test E2E | Jouable |
|---|---|---|---|---|---|
| Génération des domaines | OUI | OUI | OUI | OUI | OUI |
| Découverte des domaines | OUI | OUI | OUI | OUI | OUI |
| Économie autonome | PARTIEL | PARTIEL | OUI | PARTIEL | PARTIEL |
| Construction IA | PARTIEL | PARTIEL | OUI | PARTIEL | PARTIEL |
| Craft IA | PARTIEL | NON | OUI | NON TESTÉ | NON |
| Espionnage | PARTIEL | PARTIEL | OUI | PARTIEL | PARTIEL |
| Diplomatie | PARTIEL | PARTIEL | OUI | NON TESTÉ | PARTIEL |
| Mobilisation | PARTIEL | OUI | OUI | OUI | OUI |
| Transport | PARTIEL | PARTIEL | OUI | NON TESTÉ | PARTIEL |
| Invasion offensive | OUI | OUI | OUI | OUI | OUI |
| Invasion défensive | PARTIEL | NON | OUI | NON TESTÉ | PARTIEL |
| Combat manuel | PARTIEL | PARTIEL | OUI | PARTIEL | PARTIEL |
| Combat automatique | OUI | OUI | OUI | OUI | OUI |
| Guerre IA contre IA | PARTIEL | NON | OUI | NON TESTÉ | NON |
| Résolution du cœur | PARTIEL | PARTIEL | OUI | PARTIEL | PARTIEL |
| Conquête | PARTIEL | OUI | OUI | OUI | OUI |
| Gouverneurs | PARTIEL | PARTIEL | OUI | PARTIEL | PARTIEL |
| Reconstruction | PARTIEL | PARTIEL | OUI | NON TESTÉ | PARTIEL |
| Conséquences narratives | PARTIEL | NON | OUI | NON TESTÉ | NON |

La colonne Persistance indique la présence des données dans le bloc sauvegardé. Les reprises réellement testées sont détaillées au §13. Le parcours de conquête utilise une partie préparée, avec une seule unité. La défense est automatique. Le mode manuel avance les tours.

## 10. Vérification des boucles de gameplay

Les fonctions indiquées sont les appels métier des tests Vitest. Les commandes versus sont aussi exercées dans Chromium lorsque la preuve renvoie à Playwright. Les coûts non isolés sont signalés.

| N° | Boucle | Conditions | Actions et commandes | Attendu | Observé | Consommé | Produit | État persistant | Preuve | Anomalie ou limite |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Journée de Helliyard | Partie historique | construct-building, end-day | Atelier et raid | Atelier niveau 1, raid dans la suite historique | 400 or, 10 matériaux | Atelier | Bâtiments et comptes | [apps/api/src/game/versus/characterization.test.ts](../apps/api/src/game/versus/characterization.test.ts) | Parcours séparés |
| 2 | Développement rival | Graine 71, deux rivaux | advanceDomains, closeDomains | Ordre autonome | Ateliers et entretien | Coût du devis et entretien | Production positive | Ledger et Workforce | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | Montants non isolés |
| 3 | Production et construction | Deux domaines, huit heures | advanceDomains en 1 puis 8 appels | Même état | États égaux, or de You stable | Coût local | Atelier par rival | Ordres et compteurs | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | Découpage corrigé |
| 4 | Renseignement | Graine 42, Mira et Sera | versus-scout, versus-wait | Contact après succès | Fort du Comptoir découvert | 120 min par mission, 0 or | Contact | Missions et known | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | Site vide mémorisé après succès |
| 5 | Diplomatie | Contact établi | treaty trade, dispatch, treaty break | Rupture et livraison | Accord clos, livraison unique | 1 minerai de fer | 1 minerai livré | Traité et convoi | [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) | Négociation absente |
| 6 | Mobilisation | Helliyard, résident libre | versus-invade | Verrou et ravitaillement | Agent indisponible, trajet de 95 min | 2 matériaux | Aucun | Campagne et mobilized | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Une unité |
| 7 | Invasion offensive | Trajet vers le Comptoir | versus-wait, versus-step, versus-auto | Accès au coffre | Salle floor-1 puis choix d’occupation | Ravitaillement au départ | Victoire | Rencontre et PV | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | Choix tactiques absents |
| 8 | Défense de Helliyard | Graine 77, un rival | contact, mobilize, advanceDomains | Résolution défensive | Cœur occupé | Ravitaillement du rival | Aucun | Cœur et contrôle | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Défense automatique |
| 9 | Guerre entre IA | Graine 77, deux rivaux | node scripts/measure-versus.mjs | Résolution et contrôle | Victoire et occupation à 565 | 2 matériaux de route | Voir §11 | Journal et territoire | §11 | Conflit court |
| 10 | Conquête et administration | Victoire de Helliyard | versus-core, versus-admin | Gestion sans copie | Déléguer disponible, 2 habitants | Aucun à la prise de contrôle | Autorité locale | Contrôle et direct | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | Transfert politique limité |
| 11 | Défaite et reconstruction | Helliyard occupé | rebuild | Poursuite de la partie | Cœur protégé et You préservé | Aucun | Intendance activée | Cœur et Workforce | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Reprise immédiate |
| 12 | Reprise de campagne | Unité mobilisée | exportSave, restoreSave, versus-wait, resolveCampaign | Une résolution | PV restitués, deuxième appel refusé | Un seul débit initial | Aucune récompense ajoutée | Rencontre et unité | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Pause à échéance |

## 11. Rapport de simulation IA

| Information | Valeur |
|---|---|
| Seed | 77 |
| Version du moteur | Région 1 · RaidSim au SHA e94f60b23267661c6dd09f0752c2d61aac0282a3 |
| Durée simulée | 240 min, de 480 à 720 |
| Domaines participants | rival-comptoir-des-invoques → rival-hameau-des-passeurs |
| Population initiale | Deux résidents par domaine |
| Ressources initiales | 1 750 or et 20 matériaux par domaine |
| Forces initiales | rival-comptoir-des-invoques · 2 habitants, 1750 or, 20 matériaux, PV 84 et 59, sentinelle 90 PV · rival-hameau-des-passeurs · 2 habitants, 1750 or, 20 matériaux, PV 84 et 88, sentinelle 90 PV · un piège par fort |
| Ressources consommées | 2 matériaux de ravitaillement. Soldes nets de l’attaquant −400 or et −11 matériaux, du défenseur −405 or et −6 matériaux. Les soldes incluent la production. |
| Pertes | Sentinelle du Hameau à 0 PV. Effectifs et PV des résidents conservés au relevé final. |
| Rencontres résolues | Un piège et un combat |
| Résultat militaire | victory |
| Résultat politique | occupy · contrôle par rival-comptoir-des-invoques |
| État final des domaines | rival-comptoir-des-invoques · 2 habitants, 1350 or, 9 matériaux, PV 84 et 59, sentinelle 90 PV · rival-hameau-des-passeurs · 2 habitants, 1345 or, 14 matériaux, PV 84 et 88, sentinelle 0 PV |

Exécution de [measure-versus.mjs](../scripts/measure-versus.mjs) avec mobilisation déclenchée par le script. La résolution, les pertes et l’occupation viennent du moteur.

- Minute 480 · Mobilisation · Priestess 1 · 2 matériaux
- Minute 565 · Invasion · hameau-des-passeurs
- Minute 565 · Cœur atteint
- Minute 565 · Occupation des abords

Ordre exact des événements de la rencontre

```text
ROOM_ENTERED
TRAP_TRIGGERED
TRAP_ENCOUNTER_RESOLVED
CORRIDOR_ENTERED
ROOM_ENTERED
RAIDER_ATTACKED
MONSTER_ATTACKED
RAIDER_ATTACKED
RAIDER_ATTACKED
RAIDER_ATTACKED
MONSTER_ATTACKED
RAIDER_ATTACKED
RAIDER_ATTACKED
RAIDER_ATTACKED
MONSTER_ATTACKED
RAIDER_ATTACKED
RAIDER_ATTACKED
RAIDER_ATTACKED
MONSTER_ATTACKED
RAIDER_ATTACKED
RAIDER_ATTACKED
RAIDER_ATTACKED
DEFENDER_DOWN
BATTLE_STARTED
BATTLE_WON
CORRIDOR_ENTERED
ROOM_ENTERED
RAID_COMPLETE
```

## 12. Rapport des tests

### Comparaison avant / après

| Vérification | HEAD initial | HEAD final | Écart | Statut |
|---|---|---|---|---|
| Typecheck | Réussi | Réussi | Aucun échec | Réussi |
| ESLint | Réussi | Réussi | Aucun échec | Réussi |
| Tests unitaires | 1 369 avec intégration | 1 386 avec intégration | +17 | Réussi |
| Tests d’intégration | Inclus dans Vitest | Inclus dans Vitest | Décompte commun | Réussi |
| Tests E2E | 27 scénarios, état réussi | 29 scénarios en CI, 28 en suite locale et 2 ciblés | +2 distincts | Réussi |
| Build | Réussi | Réussi | 11 978 entrées au manifeste final | Réussi |
| Smoke tests | Réussi | Réussi | HTTP 200 et refus du Host invalide | Réussi |
| GitHub Actions | [main](https://github.com/Gaetan1303/Game-Reprise/actions/runs/52837276488) | [Branche](https://github.com/Gaetan1303/Game-Reprise/actions/runs/52911272919) | Deux jobs réussis au SHA e94f60b | Vérifié au SHA indiqué |

### Exécutions détaillées

| Commande exacte | Tests réussis | Échecs | Ignorés | Durée | Code de sortie |
|---|---|---|---|---|---|
| pnpm run typecheck | — | 0 | 0 | Non relevée | 0 |
| pnpm run lint | — | 0 | 0 | Non relevée | 0 |
| pnpm test | 1386 | 0 | 0 | 39,51 s | 0 |
| pnpm build | — | 0 | 0 | Non relevée | 0 |
| node scripts/smoke-http.mjs build | — | 0 | 0 | Non relevée | 0 |
| pnpm test:e2e | 28 | 0 | 0 | 3,5 min | 0 |
| pnpm test:e2e e2e/versus.spec.mjs | 2 | 0 | 0 | 16,8 s | 0 |
| pnpm test:e2e (CI Ubuntu) | 29 | 0 | 0 | Non relevée | 0 |
| node scripts/measure-versus.mjs | — | 0 | 0 | Non relevée | 0 |

Les 28 scénarios locaux précèdent le test de conquête. Les deux tests ciblés ont été rejoués après les corrections de la carte. La CI a exécuté la suite complète de 29 scénarios. Le port local de la recette est 31874. Les premières exécutions ont révélé un dépassement de l’échéance manuelle, une absence d’agent, une zone vide et une attente de rendu trop tôt après le clic. Les scénarios corrigés ont réussi. Les vérifications manquantes du §49 sont listées dans le [rapport de tests](TEST-REPORT-DUNGEON-VS-DUNGEON.md).

Le job Ubuntu a aussi exécuté `pnpm test:e2e` sur les 29 scénarios du SHA livré. Le job Windows a exécuté le typecheck et Vitest.

### Tests ajoutés

| Fichier | Scénario | Invariant protégé | Résultat |
|---|---|---|---|
| [apps/api/src/game/versus/characterization.test.ts](../apps/api/src/game/versus/characterization.test.ts) | Conservation de la fiche et des coûts | createGameState / restoreSave | Réussi |
| [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) | Isolation des comptes et rollback | registerDomain | Réussi |
| [apps/api/src/game/versus/generation.test.ts](../apps/api/src/game/versus/generation.test.ts) | Graine, profils, défenses et reprise | generate | Réussi |
| [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | Échéances et entretien | advanceDomains | Réussi |
| [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) | Traité, rupture, convoi et reçus | dispatch | Réussi |
| [apps/api/src/game/versus/battle.test.ts](../apps/api/src/game/versus/battle.test.ts) | Équivalence des tours | step | Réussi |
| [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Autorité militaire, combat et reprise | mobilize | Réussi |
| [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Occupation et reprise de Helliyard | settleCore | Réussi |
| [apps/api/src/game/versus/dto.test.ts](../apps/api/src/game/versus/dto.test.ts) | Brouillard et lecture sans mutation | versusDto | Réussi |
| [apps/api/src/game/versus/validation.test.ts](../apps/api/src/game/versus/validation.test.ts) | Références invalides et chantier | validateRegion | Réussi |
| [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | Carte et conquête | Projection, sauvegarde et administration | 2 réussis |

### Tests modifiés ou supprimés

| Test | Modification | Justification | Impact sur la couverture |
|---|---|---|---|
| Suites de la base | Aucune suppression ou modification | Conservation de la référence | Aucune diminution identifiée |
| campaign.test.ts | Arrêt à l’échéance | Respect de la pause manuelle | Contrôle de la reprise |
| [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | Ajout de la conquête | Vérification du parcours | Un scénario supplémentaire |

## 13. Rapport des sauvegardes et migrations

| Scénario | Sauvegarde initiale | Résultat après migration | Perte de données | Statut |
|---|---|---|---|---|
| Ancienne sauvegarde Helliyard | Sans versus | Lecture de la structure historique | Aucune sur la fixture | PARTIEL |
| Raid actif | Raid historique | Suite de reprise existante | Aucune observée | PARTIEL |
| Mission active | Mission historique | Tests de registre et validation | Non mesurée en région | PARTIEL |
| Construction active | Rival en chantier | Atelier terminé après reprise | Aucune observée | VALIDÉ |
| Craft actif | File de fabrication | Reprise en région | Non mesurée | NON EXÉCUTÉ |
| Campagne active | Trajet et combat | Deux reprises, résolution unique | Aucune observée | VALIDÉ |
| Transport actif | Minerai en transit | Livraison unique après rupture | Aucune observée | VALIDÉ |
| Domaine conquis | Occupation | Gestion directe après reprise | Aucune observée | VALIDÉ |
| Reconstruction | Helliyard occupé | Reprise du contrôle en mémoire | Non mesurée après sauvegarde | PARTIEL |

Versions historiques 1 à 3. L’export utilise les versions 2 ou 3 et ajoute versus v1 uniquement après activation. Le chargement conserve les identités et les comptes, sans régénérer les domaines. Les fixtures vérifient la conservation de sin, soul, LUST individuel et des stocks. Les pactes urbains sont repris dans leur scénario historique. Le rejeu d’une commande avec le même reçu est testé. La migration répétée de toutes les archives et le retour à l’ancien moteur restent à vérifier. [Migration](MIGRATION-MULTI-DUNGEON.md)

## 14. Rapport de performances

Exécuter node scripts/measure-versus.mjs après pnpm build. Windows, Intel Core i7-14650HX, 16 826 990 592 octets de RAM, Node 25.5.0. Graine 77, deux échauffements et médiane de cinq mesures. Les tailles supérieures à trois utilisent une charge synthétique de domaines supplémentaires sans carte distincte. Le chargement de ces tailles est exclu. La journée mesure closeDomains, hors raid nocturne de Helliyard. La rencontre mesure une traversée sans garnison. La mémoire représente le tas total du processus.

| Mesure | 1 domaine | 3 domaines | 10 domaines | 25 domaines | 50 domaines |
|---|---:|---:|---:|---:|---:|
| Journée en ms | 0,001 | 1,523 | 2,794 | 6,025 | 14,589 |
| Tas en octets | 29413272 | 36505152 | 45770224 | 55883328 | 80777336 |
| Sauvegarde en octets | 73790 | 102808 | 191288 | 381459 | 698509 |
| Chargement en ms | 3,924 | 5,152 | — | — | — |
| Commande en ms | 3,358 | 3,881 | 4,359 | 7,012 | 10,524 |
| Rencontre en ms | 0,054 | 0,048 | 0,049 | 0,052 | 0,056 |
| DTO en ms | 0,015 | 0,031 | 0,048 | 0,091 | 0,135 |

Une simulation de quatre heures a mobilisé deux matériaux et neutralisé une sentinelle. La comparaison de campagne longue et le comportement en pénurie restent à mesurer. Le budget expérimental reprend TUTORIAL_START_GOLD et le stock initial du jeu. Aucune valeur définitive de campagne n’est arrêtée.

### Comparaison de Helliyard à région inactive

Les deux versions ont été compilées depuis les sources avec les mêmes dossiers d’images et de PNJ. Une partie neuve avec un piège snare et un goblin-guard sert de référence. Les versions ont été exécutées en alternance, avec 11 échauffements puis 51 mesures par version. La fin de journée comprend le démarrage du raid. La taille est celle de la sauvegarde avant la clôture.

| Mesure | 9f9e0de | e94f60b | Écart |
|---|---|---|---|
| open-world-map en ms | 2,033 | 1,975 | -0,057 |
| dungeonDto en ms | 2,097 | 1,922 | -0,174 |
| Sauvegarde en octets | 74607 | 74607 | 0 |
| restoreSave en ms | 3,622 | 3,450 | -0,173 |
| end-day en ms | 3,659 | 3,669 | 0,010 |

La taille est identique. Les médianes de fin de journée diffèrent de 0,010 ms. Cette série ne suffit pas à caractériser les latences extrêmes ni les performances en partie longue.

## 15. Rapport UI / UX

| Page | Modification | Composants réutilisés | Assets utilisés | Test | Capture |
|---|---|---|---|---|---|
| Monde | Génération et reconnaissance | jrpg-page, amenity-grid | Carte existante | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | region.png |
| Monde | Invasion et journal | jrpg-panel, details | Portrait du profil | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | Occupation après combat |
| Monde | Administration | amenity-card, createAction | Portrait du maître | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | occupation.png |
| Journal | Campagnes connues | Journal existant | Aucun nouvel asset | [apps/api/src/game/versus/dto.test.ts](../apps/api/src/game/versus/dto.test.ts) | Non réalisée |

Captures locales de Chromium en 1280 × 720 dans test-results. La première montre deux zones masquées à 09 h 00. La seconde montre le Comptoir à 15 h 35 avec 2 habitants, 1 700 or, 23 matériaux et 13 produits. Les cartes reprennent les teintes sombres et les titres dorés. Les champs ont des noms accessibles. Les commandes et prix viennent du serveur. Le journal de combat affiche les derniers événements. La recette vérifie la navigation, la lisibilité sur bureau et le brouillard. Les erreurs, le clavier, les lecteurs d’écran, la fluidité et le mobile restent à vérifier. Aucune capture antérieure disponible.

## 16. Régressions et anomalies

| ID | Gravité | Système | Description | Reproduction | Origine | Correctif | Statut |
|---|---|---|---|---|---|---|---|
| A1 | P2 | Temps | État variable selon le découpage | 480 min contre 8 × 60 | Introduite | Échéances communes | Corrigée · economy.test.ts |
| A2 | P2 | Campagne | Franchissement de la pause manuelle | Avance au-delà de l’arrivée | Découverte en recette | Arrêt à échéance par versus-wait | Vérifiée · campaign.test.ts |
| A3 | P0 | Sauvegarde | Contrôle orphelin et cargaison invalide | Altérer le bloc versus | Introduite | Validation avant reprise | Corrigée · validation.test.ts |
| A4 | P3 | Carte | Libellés workshop, done et Quarry | Gestion directe du Comptoir | Introduite | Traduire les libellés | Corrigée · versus.spec.mjs |
| A5 | P2 | Renseignement | Zone vide encore proposée après reconnaissance | Graine 42, un rival, premier village | Introduite | Mémoriser les zones reconnues | Corrigée · versus.spec.mjs |
| A6 | P2 | Carte | Absence d’indication sans agent disponible | Activer après le prologue | Introduite | Expliquer le prérequis | Corrigée · versus.spec.mjs |
| A7 | P1 | Contexte | Risque de partage indirect entre maîtres | Services sur localState | Risque non confirmé | Auditer les dépendances | À vérifier |

## 17. Décisions prises sans arbitrage explicite

| ID | Décision | Justification | Impact métier | Réversible | Validation nécessaire |
|---|---|---|---|---|---|
| D1 | Game design · Deux résidents, budget du tutoriel et stock initial de 20 | Budget de la partie initiale | Démarrage des rivaux | Oui | Propriétaire |
| D2 | Technique · Génération explicite sur les abords accessibles | Carte existante | Activation optionnelle | Oui | Revue technique |
| D3 | Game design · Trêve et commerce au contact, alliance au rang 2 | Progression par le rang | Accès aux traités | Oui | Propriétaire |
| D4 | Game design · Une matière par heure de route entamée | Mesure du trajet | Coût militaire | Oui | Propriétaire |
| D5 | Game design · Atelier puis dépôt ou carrière, un lingot | Services de production | Priorités de chantier | Oui | Propriétaire |
| D6 | Game design · Une première offensive pour un maître ambitieux | Initiative du maître | Premier conflit | Oui | Propriétaire |
| D7 | Game design · Occupation sans changement de propriété ni de lien | Protection des liens | Contrôle distinct | Oui | Propriétaire |
| D8 | Game design · Reprise immédiate de Helliyard avec activation de l’intendance | Continuité de la partie | Reprise provisoire | Oui | Propriétaire |
| D9 | Technique · Ordre de résolution par échéance, puis convoi et guerre | Déterminisme | Convois avant invasions | Oui | Revue technique |
| D10 | Game design · Exclusion des défenses nécessitant un arbitrage LUST | Protection P0 | Défenses incompatibles refusées | Oui | Propriétaire |
| D11 | Technique · versus v1 facultatif et emptySites optionnel | Sauvegardes historiques | Conservation des sites vides après reconnaissance | Oui | Revue technique |
| D12 | Technique · limite de 1 024 transitions | Arrêt des boucles | Refus de rencontre au seuil | Oui | Revue technique |
| D13 | Game design · retrait sans remboursement | Débit au départ | Coût du repli | Oui | Propriétaire |

Les valeurs de départ, le seuil d’alliance et la règle de ravitaillement sont expérimentaux. La génération laisse choisir le nombre de rivaux dans les limites géographiques. La priorité de traitement est l’échéance, puis la livraison, puis les invasions dans leur ordre d’inscription. La carte expose des commandes versionnées avec reçus. Le registre conserve une seule identité par personnage. Les arbitrages réservés du §53 restent ouverts pour tout effet définitif.

## 18. Fonctionnalités manquantes et blocages

| ID | Fonctionnalité | Travail réalisé | Travail restant | Cause | Dépendance | Priorité |
|---|---|---|---|---|---|---|
| M1 | Économie | Atelier, entretien, production | Égalité des filières et budgets | Politique courte | Équilibrage | P1 |
| M2 | Génération | Profils et villages | Maîtres narratifs, diversité des plans | Génération limitée | Contenu | P1 |
| M3 | Diplomatie | Accords et rupture | Offres, refus et espionnage | Interactions limitées | Relations | P1 |
| M4 | Logistique | Route et cargaison | Moyens, équipages et interception | Transport unique | WorldMap | P1 |
| M5 | Armées | Résident mobilisé | Groupes, équipements et pertes | Un acteur par rencontre | RaidSim | P1 |
| M6 | Combat | Tours communs | Cibles, compétences, défense manuelle et raids ordinaires IA | Pilotage limité | RaidSim | P1 |
| M7 | Guerre | Invasion IA | Conflit prolongé, renforts et objectifs | Une offensive autonome | Campagnes | P1 |
| M8 | Cœur | Salle et lien | Pouvoirs et destruction | Arbitrage réservé | Propriétaire | P1 |
| M9 | Conquête | Contrôle et travaux | Gouverneurs, administration complète et contrats | Périmètre réduit | Pactes et autorité | P1 |
| M10 | Reconstruction | Reprise de contrôle | Coûts, délais et reconstruction physique | Arbitrage réservé | Propriétaire | P1 |
| M11 | Narration | Événement et prédicat | Quêtes, factions, Chaos, stabilité et Trône | Effets à définir | Propriétaire | P1 |
| M12 | Protection | Recette historique | Isolation des modificateurs et migration longue | Scénarios incomplets | Fixtures historiques | P0 |
| M13 | Mesures | Charge synthétique et comparaison de Helliyard | Parties longues et latences extrêmes | Mesures courtes | Campagnes prolongées | P2 |
| M14 | UI | Carte et conquête | Mobile, accessibilité et journal tactique | Recette bureau | Playwright | P2 |

## 19. Historique Git

| SHA | Lot | Message | Périmètre | Tests exécutés | Statut |
|---|---|---|---|---|---|
| 52fb346 | 0 | audit: identifier les dépendances de Helliyard et caractériser les transactions | Audit et caractérisation | [apps/api/src/game/versus/characterization.test.ts](../apps/api/src/game/versus/characterization.test.ts) | Intégré |
| 6cb379e | 1 | feat: isoler les domaines, leurs comptes et leur persistance | Architecture multidomaine | [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) | Intégré |
| 655c309 | 2 | feat: générer les maîtres et les domaines aux abords des villages accessibles | Monde procédural | [apps/api/src/game/versus/generation.test.ts](../apps/api/src/game/versus/generation.test.ts) | Intégré |
| eba1545 | 3 | feat: résoudre la production et les dépenses des rivaux sur le temps commun | Économie et autonomie | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | Intégré |
| 2fc2eaf | 4 | feat: relier la reconnaissance, les accords et les convois aux services existants | Diplomatie et renseignement | [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) | Intégré |
| d8b85c6 | 5 | feat: piloter les invasions manuelles et automatiques avec RaidSim | Généralisation du combat | [apps/api/src/game/versus/battle.test.ts](../apps/api/src/game/versus/battle.test.ts) | Intégré |
| 168d1ad | 6 | feat: mobiliser les résidents et résoudre les invasions aux échéances communes | Guerres et invasions | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Intégré |
| 0a5dc62 | 7 | feat: distinguer victoire, contrôle territorial et administration du domaine | Cœur et conquête | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Intégré |
| 729a2ae | 8 | feat: publier les changements de contrôle dans le journal et le moteur narratif | Monde narratif | [apps/api/src/game/versus/dto.test.ts](../apps/api/src/game/versus/dto.test.ts) | Intégré |
| 9277c65 | 9 | feat: exposer les campagnes et la diplomatie sur la carte des Marches | Interfaces et stabilisation | [apps/api/src/game/versus/validation.test.ts](../apps/api/src/game/versus/validation.test.ts) | Intégré |
| 07ffaa4 | 9 | fix: sécuriser les références, les échéances et la reprise des campagnes | Reprise et échéances | Vitest | Intégré |
| e16ca15 | 9 | test: verifier le parcours de reconnaissance et de conquete depuis la carte | Parcours conquête | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | Intégré |
| e94f60b | 9 | fix: conserver les zones reconnues et clarifier les actions de la carte | Renseignement et carte | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | Intégré |

Départ 9f9e0de3b3365cfb75166ac7037b5d6e5048b2f3 et livraison fonctionnelle e94f60b23267661c6dd09f0752c2d61aac0282a3 sur feature/dungeon-versus-dungeon. Le rapport couvre la plage de commits indiquée au §1. Les tests cités sont ceux de la recette cumulée. Le répertoire de travail contenait les documents de livraison avant leur commit. Aucun conflit ni rebase rencontré. Aucune PR. Le build, les captures locales et les mesures sont les artefacts de recette. Les captures PNG restent dans test-results. [CI fonctionnelle](https://github.com/Gaetan1303/Game-Reprise/actions/runs/52911272919)

## 20. Matrice finale des critères d’acceptation

| ID | Critère | Statut | Preuve | Test | Réserve |
|---|---|---|---|---|---|
| 1 | Helliyard conserve son fonctionnement historique. | VALIDÉ | [apps/api/src/game/commands/global.ts](../apps/api/src/game/commands/global.ts) | [apps/api/src/game/versus/characterization.test.ts](../apps/api/src/game/versus/characterization.test.ts) | Journée et coûts historiques |
| 2 | Plusieurs domaines peuvent exister simultanément. | VALIDÉ | [apps/api/src/game/versus/registry.ts](../apps/api/src/game/versus/registry.ts) | [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) | Deux rivaux et Helliyard |
| 3 | Les identités restent persistantes. | VALIDÉ | [apps/api/src/game/versus/generation.ts](../apps/api/src/game/versus/generation.ts) | [apps/api/src/game/versus/generation.test.ts](../apps/api/src/game/versus/generation.test.ts) | Reprise des profils |
| 4 | Les domaines sont générés procéduralement. | VALIDÉ | [apps/api/src/game/versus/generation.ts](../apps/api/src/game/versus/generation.ts) | [apps/api/src/game/versus/generation.test.ts](../apps/api/src/game/versus/generation.test.ts) | Graine et villages accessibles |
| 5 | Les maîtres disposent d'une autonomie réelle. | PARTIEL | [apps/api/src/game/versus/economy.ts](../apps/api/src/game/versus/economy.ts) | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | Politique courte |
| 6 | Les IA utilisent les mêmes règles économiques que You. | PARTIEL | [apps/api/src/game/versus/economy.ts](../apps/api/src/game/versus/economy.ts) | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | Seuls les services utilisés sont communs |
| 7 | Les domaines produisent réellement leurs ressources. | VALIDÉ | [apps/api/src/game/versus/economy.ts](../apps/api/src/game/versus/economy.ts) | [apps/api/src/game/versus/economy.test.ts](../apps/api/src/game/versus/economy.test.ts) | Production et entretien |
| 8 | Les territoires évoluent. | VALIDÉ | [apps/api/src/game/versus/core.ts](../apps/api/src/game/versus/core.ts) | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Contrôle et influence |
| 9 | Les relations diplomatiques fonctionnent. | PARTIEL | [apps/api/src/game/versus/diplomacy.ts](../apps/api/src/game/versus/diplomacy.ts) | [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) | Accords sans négociation |
| 10 | Les transports sont persistants. | VALIDÉ | [apps/api/src/game/versus/diplomacy.ts](../apps/api/src/game/versus/diplomacy.ts) | [apps/api/src/game/versus/diplomacy.test.ts](../apps/api/src/game/versus/diplomacy.test.ts) | Livraison unique |
| 11 | Les armées utilisent de véritables unités. | VALIDÉ | [apps/api/src/game/versus/campaign.ts](../apps/api/src/game/versus/campaign.ts) | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Un résident |
| 12 | Les invasions directes sont fonctionnelles. | VALIDÉ | [apps/api/src/game/versus/battle.ts](../apps/api/src/game/versus/battle.ts) | [apps/api/src/game/versus/battle.test.ts](../apps/api/src/game/versus/battle.test.ts) | Parcours des salles |
| 13 | Les combats manuels et automatiques utilisent les mêmes règles. | VALIDÉ | [apps/api/src/game/versus/battle.ts](../apps/api/src/game/versus/battle.ts) | [apps/api/src/game/versus/battle.test.ts](../apps/api/src/game/versus/battle.test.ts) | Même transition par tour |
| 14 | Les guerres IA contre IA sont entièrement simulées. | PARTIEL | [apps/api/src/game/versus/campaign.ts](../apps/api/src/game/versus/campaign.ts) | [apps/api/src/game/versus/campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) | Une seule offensive |
| 15 | Les pertes sont persistantes. | PARTIEL | [apps/api/src/game/versus/losses.ts](../apps/api/src/game/versus/losses.ts) | [apps/api/src/game/versus/losses.test.ts](../apps/api/src/game/versus/losses.test.ts) | Armées composites, dégâts structurels et parité exhaustive |
| 16 | Les cœurs disposent de leurs dimensions physique et spirituelle. | BLOQUÉ | [apps/api/src/game/versus/coreLifecycle.ts](../apps/api/src/game/versus/coreLifecycle.ts) | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Cycle spirituel et issues irréversibles en attente d’arbitrage V1.2 |
| 17 | Les conquêtes ne dupliquent aucune donnée. | PARTIEL | [apps/api/src/game/versus/core.ts](../apps/api/src/game/versus/core.ts) | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Identités et or vérifiés sur un cas |
| 18 | Les domaines conquis peuvent être administrés. | PARTIEL | [apps/api/src/game/versus/core.ts](../apps/api/src/game/versus/core.ts) | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Construction et délégation |
| 19 | Helliyard peut être reconstruit après une défaite. | PARTIEL | [apps/api/src/game/versus/core.ts](../apps/api/src/game/versus/core.ts) | [apps/api/src/game/versus/core.test.ts](../apps/api/src/game/versus/core.test.ts) | Reprise immédiate |
| 20 | Les systèmes narratifs restent compatibles. | PARTIEL | [apps/api/src/game/narrative/worldAdapters.ts](../apps/api/src/game/narrative/worldAdapters.ts) | [apps/api/src/game/narrative/runtime.test.ts](../apps/api/src/game/narrative/runtime.test.ts) | Quêtes historiques, impacts régionaux limités |
| 21 | LUST ne subit pas de régression. | PARTIEL | [packages/lust/src/machine.ts](../packages/lust/src/machine.ts) | [packages/lust/src/machine.test.ts](../packages/lust/src/machine.test.ts) | Recette historique, couverture indirecte limitée |
| 22 | Les sept Péchés conservent leurs règles. | PARTIEL | [apps/api/src/game/sins/engine.ts](../apps/api/src/game/sins/engine.ts) | [apps/api/src/game/sins/sins.test.ts](../apps/api/src/game/sins/sins.test.ts) | Règles historiques uniquement |
| 23 | Les héritages et talents conservent leurs effets. | PARTIEL | [apps/api/src/game/soul/heritages.ts](../apps/api/src/game/soul/heritages.ts) | [apps/api/src/game/soul/heritages.test.ts](../apps/api/src/game/soul/heritages.test.ts) | Effets historiques |
| 24 | Les pactes et contrats historiques sont préservés. | PARTIEL | [apps/api/src/game/urban/registry.ts](../apps/api/src/game/urban/registry.ts) | [apps/api/src/game/urban/pact.test.ts](../apps/api/src/game/urban/pact.test.ts) | Pactes et contrats historiques |
| 25 | Les sauvegardes restent utilisables. | PARTIEL | [apps/api/src/game/persistence/save.ts](../apps/api/src/game/persistence/save.ts) | [apps/api/src/game/versus/validation.test.ts](../apps/api/src/game/versus/validation.test.ts) | Cas de reprise du §13 |
| 26 | Les tests passent. | PARTIEL | [CI](https://github.com/Gaetan1303/Game-Reprise/actions/runs/52911272919) | §12 | Suites existantes et nouvelles |
| 27 | Les performances sont mesurées. | VALIDÉ | [scripts/measure-versus.mjs](../scripts/measure-versus.mjs) | §14 | Mesures synthétiques au-delà de trois |
| 28 | Les interfaces utilisent les véritables données métier. | VALIDÉ | [apps/api/src/game/versus/dto.ts](../apps/api/src/game/versus/dto.ts) | [e2e/versus.spec.mjs](../e2e/versus.spec.mjs) | Carte et occupation |
| 29 | Les arbitrages ouverts sont clairement identifiés. | VALIDÉ | §17 | §17 | Arbitrages du §53 |
| 30 | L'architecture reste compatible avec les futurs développements de Helliyard. | PARTIEL | [apps/api/src/game/versus/registry.ts](../apps/api/src/game/versus/registry.ts) | [apps/api/src/game/versus/registry.test.ts](../apps/api/src/game/versus/registry.test.ts) | Couplage à GameState |

30 critères obligatoires, 13 validés, 16 partiels, 1 bloqué, 0 échoués et 0 non vérifiés. Taux de conformité de 13 / 30, soit 43,33 %. Les critères partiels et bloqués sont exclus du numérateur. Cette réévaluation V1.2 rétrograde le critère 16 sans augmenter le nombre de critères validés.

## 21. Autorisation de fusion

- [ ] Les quinze arbitrages sont respectés.
- [ ] Les critères d'acceptation obligatoires sont satisfaits.
- [x] Aucune régression P0 introduite.
- [x] Aucune régression P1 introduite.
- [ ] Aucune modification métier non autorisée.
- [ ] Non-régression LUST démontrée.
- [ ] Non-régression des sept Péchés démontrée.
- [ ] Non-régression des pactes démontrée.
- [ ] Non-régression de la progression spirituelle démontrée.
- [x] Non-régression du combat urbain démontrée.
- [x] Non-régression des raids nocturnes démontrée.
- [ ] Isolation multidomaine démontrée.
- [ ] Égalité économique joueur/IA démontrée.
- [ ] Simulation complète IA contre IA démontrée.
- [ ] Migration des sauvegardes validée.
- [ ] Tests obligatoires exécutés avec succès.
- [ ] Performances vérifiées.
- [x] Documentation à jour.
- [x] GitHub Actions validées.
- [ ] Arbitrages bloquants résolus.
- [ ] Validation du propriétaire obtenue.

**NO GO — Corrections nécessaires.** La décision finale appartient au propriétaire du projet.

## 22. Conclusion finale normalisée

| Indicateur | Résultat |
|---|---|
| Statut global | PARTIEL |
| Conformité aux arbitrages | 4 / 15 |
| Critères d’acceptation validés | 13 / 30 |
| Lots entièrement validés | 1 / 10 |
| Tests réussis | 1 415 distincts |
| Tests échoués | 0 sur les suites finales |
| Tests non exécutés | Couverture incomplète du §49, nombre indéterminé |
| Régressions P0 introduites | 1 défaut de validation corrigé |
| Régressions P1 introduites | 0 confirmée |
| Régressions P2 introduites | 3 corrigées |
| Régressions P3 introduites | 1 corrigée |
| Modifications métier non autorisées | Aucune confirmée, choix provisoires au §17 |
| Non-régression LUST | Partiellement démontrée |
| Non-régression des Péchés | Partiellement démontrée |
| Compatibilité des sauvegardes | Partielle |
| Isolation multidomaine | Partielle |
| Simulation IA complète | Non |
| GitHub Actions | [Windows et Ubuntu réussis sur e94f60b](https://github.com/Gaetan1303/Game-Reprise/actions/runs/52911272919) |
| Arbitrages bloquants | §17 et §18 |
| Verdict de fusion | NO GO |

### Ce qui fonctionne réellement

La carte génère et sauvegarde des domaines. Une reconnaissance réussie révèle un fort ou un site vide. Les résidents et les ressources alimentent les chantiers. Une invasion peut aboutir à l’occupation et à la gestion directe. La reprise conserve les unités mobilisées et les convois.

### Ce qui ne fonctionne pas encore

L’IA ne mène pas de guerre prolongée. La défense est automatique. Les choix tactiques, les armées composites, les maîtres narratifs et les conséquences de la conquête restent incomplets. La reprise de contrôle ne reconstruit pas les bâtiments.

### Ce qui doit être corrigé avant fusion

Compléter les scénarios du §49, vérifier les ressources et modificateurs de chaque maître, éprouver les sauvegardes historiques et comparer les performances à la base. Étendre le combat, la diplomatie et les conséquences narratives.

### Ce que le propriétaire doit arbitrer

Fixer le nombre de domaines, les budgets, les seuils diplomatiques, les pouvoirs du cœur, les conséquences de sa destruction et de la défaite, le sort des pactes, les droits des maîtres, les capacités des Péchés, les effets sur le Chaos et la stabilité et les conditions du Trône Cendré. Toute modification fonctionnelle de LUST reste soumise à son accord.

## Addendum V1.2 — critères 15 et 16

Le code de la livraison V1.2 est identifié par `1ee0817fa00f86b06ac3402a9e3dc5f792b977eb`. Le critère 15 reste **PARTIEL** pour les armées composites et la parité exhaustive. Le critère 16 est **BLOQUÉ** pour le cycle spirituel et les issues irréversibles. Le total global passe donc à **13 critères validés sur 30**, sans augmentation artificielle.

Les pertes d’une unité, des défenseurs, des monstres, des pièges déclenchés et du supply sont persistantes. Le cœur physique et la reconstruction Workforce sont exécutables. Les transitions spirituelles, les dégâts structurels et les issues de destruction restent non activées.

Détails : [compte rendu DVD 15/16](COMPTE-RENDU-DVD-15-16.md) · [pertes](PERSISTENT-LOSSES.md) · [cœur](DUNGEON-CORE.md). Verdict V1.2 : **BLOQUÉ — ne pas fusionner automatiquement**.

## Addendum V1.3 — groupes et ciblage manuel

Base de travail `3bd34d32a09c5c31edded37fb21be6404f8262e2`. Ce lot local complète les critères 11, 12, 13 et 15. Les rapports précédents décrivent leurs versions respectives.

| Périmètre | Comportement vérifié | Preuve |
|---|---|---|
| Mobilisation | Groupe de résidents issus du domaine de départ. Le coût est multiplié par l’effectif. Les unités étrangères et doublons sont refusés avant paiement. | [campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) |
| Attaque | La rencontre marque une pause à chaque tour d’attaquant. Le choix du joueur et la sélection automatique passent par le même calcul. | [battleSim.ts](../packages/sim/src/battleSim.ts) · [battle.test.ts](../apps/api/src/game/versus/battle.test.ts) |
| Reprise | La sauvegarde conserve les membres, les PV, l’initiative et le journal. Une cible amie, une version périmée ou une identité dupliquée est refusée. | [validate.ts](../apps/api/src/game/versus/validate.ts) · [campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) |
| Retrait | Une unité à 0 PV reste indisponible. Le suivant prend la tête. Le retrait libère tout le groupe et conserve les pertes. | [losses.ts](../apps/api/src/game/versus/losses.ts) · [campaign.test.ts](../apps/api/src/game/versus/campaign.test.ts) |
| Carte | Départ collectif, trajet, choix de cible, journal, résolution automatique et gestion directe après occupation. | [versus.spec.mjs](../e2e/versus.spec.mjs) |

### Décisions de ce lot

La taille du groupe reprend la limite de trois raiders. Le joueur peut envoyer un seul résident ou les premiers résidents disponibles dans la limite du stock. Le même choix s’applique à l’offensive autonome du maître ambitieux. Chaque membre consomme une matière par heure de route entamée. Cette extension du coût et la priorité de sélection restent à valider pour l’équilibrage. Le premier combattant valide prend la tête quand le précédent tombe. Le mode automatique cible le premier défenseur vivant.

### Simulation

La graine 71 génère deux rivaux à 08 h 00. Une avance de 240 minutes déclenche une offensive du Comptoir des Invoqués contre le Hameau des Passeurs sans commande de You. Deux résidents partent avec quatre matériaux. À 09 h 25 ils atteignent le cœur et occupent les abords. Les deux combattants commencent à 91 PV. Le bilan conserve 77 et 91 PV. La garnison passe de 45 à 0 PV. Le stock du Comptoir passe de 20 à 6 matériaux avec quatre matériaux de ravitaillement et dix de chantier. Le stock du Hameau passe de 20 à 11. Chaque domaine passe de 2 100 à 1 700 or. Les graines 1, 3, 5 et 7 ont aussi produit une victoire suivie d’une occupation, vérifiée après reprise. Cette série couvre une offensive par partie. Le test de la graine 71 se reproduit avec `pnpm exec vitest run apps/api/src/game/versus/campaign.test.ts`.

### Limites

Les groupes restent composés de résidents. Le contrôle manuel couvre les attaques physiques et le choix de la cible. La défense de Helliyard reste automatique. Les compétences tactiques, les renforts en cours de campagne et les guerres prolongées restent à intégrer. Le critère 15 reste partiel. Les arbitrages du cœur spirituel restent ouverts. Le verdict de fusion demeure **NO GO**.

### Vérification locale

Le typecheck, ESLint, le build et le smoke test HTTP sont réussis. Vitest a exécuté 1 408 tests sur 171 fichiers. Les 29 scénarios Playwright sont passés. La CI de ce lot local reste à vérifier.
