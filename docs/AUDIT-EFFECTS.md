# AUDIT-EFFECTS — inventaire des catalogues

Base examinée : HEAD `8e464e5` (20 décembre 2026), avec les changements locaux du raccord LUST → Gourmandise et les changements de ce chantier. Inventaire extrait des catalogues TypeScript actuels.

Ce document est un **inventaire de définition**, pas une certification d’exécution. Le statut de chaque effet doit être confirmé dans son moteur, sa commande, sa sauvegarde et un test d’intégration avant de le déclarer IMPLEMENTED. Les `featureFlag` ou `feature` indiquent un blocage explicite à l’acquisition. Les lignes sans flag restent à auditer dans la matrice d’exécution ; elles ne sont pas déclarées fonctionnelles par simple présence dans le catalogue.

Coûts familiaux : talents généraux `TIER_RANK_COSTS` de `skills.ts`, talents des Péchés `SIN_RANK_PG_COST` de `sins.ts`, pouvoirs de voie via `soul/progression.ts`, sorts classiques via `state/definitions.ts`, compétences de Person via `characterTraining.ts`. Les champs de coûts propres à une entrée sont reproduits ci-dessous.
Entrées inventoriées dans ces onze catalogues : **246**. Les actes et familles de combat définis en registres, plutôt qu’en listes de capacités, figurent dans la section suivante.


## Talents généraux (66)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| general.management.iron-logistics | Logistique de fer | 3 | Niveau 2 | — | { upkeepDiscountPercent: 3 } | à auditer | progressionReceipts.test.ts, heroProgression.test.ts, progressionLedger.test.ts, soul.test.ts, gameState.test.ts, game-api.test.js, skills.test.ts | packages/content/src/skills.ts:165 |
| general.management.inventory-audit | Inventaire rigoureux | 3 | Niveau 1 | — | { materialsCapacityPercent: 5 } | à auditer | gameState.test.ts, skills.test.ts | packages/content/src/skills.ts:180 |
| general.management.taskmaster | Intendant du donjon | 2 | Niveau 6 | — | { energyPerNight: 1 } | à auditer | gameState.test.ts, skills.test.ts | packages/content/src/skills.ts:194 |
| general.management.supply-planning | Planification des stocks | 3 | Niveau 1 | — | {} | BLOCKED | heroProgression.test.ts, gameState.test.ts | packages/content/src/skills.ts:210 |
| general.management.bulk-orders | Achats groupés | 3 | Niveau 4 | [{ id: 'general.management.supply-planning', rank: 1 }] | {} | BLOCKED | progressionReceipts.test.ts, heroProgression.test.ts | packages/content/src/skills.ts:225 |
| general.management.reserve-protocol | Réserves d’urgence | 1 | Niveau 8 | [{ id: 'general.management.bulk-orders', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:241 |
| general.management.efficient-routing | Acheminement optimisé | 3 | Niveau 14 | [{ id: 'general.management.reserve-protocol', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:257 |
| general.management.logistics-master | Maître logisticien | 1 | Niveau 20 | [{ id: 'general.management.efficient-routing', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:273 |
| general.management.duty-roster | Répartition des tâches | 3 | Niveau 1 | — | {} | BLOCKED | gameState.test.ts | packages/content/src/skills.ts:290 |
| general.management.specialist-training | Formation des spécialistes | 3 | Niveau 4 | [{ id: 'general.management.duty-roster', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:305 |
| general.management.shift-planning | Gestion des rotations | 1 | Niveau 8 | [{ id: 'general.management.specialist-training', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:321 |
| general.management.emergency-coordination | Coordination d’urgence | 3 | Niveau 14 | [{ id: 'general.management.shift-planning', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:337 |
| general.management.domain-command | Commandement du domaine | 1 | Niveau 20 | [{ id: 'general.management.emergency-coordination', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:353 |
| general.management.research-method | Méthode de recherche | 3 | Niveau 1 | — | {} | BLOCKED | gameState.test.ts | packages/content/src/skills.ts:370 |
| general.management.resource-study | Étude des ressources | 3 | Niveau 4 | [{ id: 'general.management.research-method', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:385 |
| general.management.workshop-method | Méthode d’atelier | 3 | Niveau 8 | [{ id: 'general.management.resource-study', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:401 |
| general.management.prototype-review | Revue de prototype | 3 | Niveau 14 | [{ id: 'general.management.workshop-method', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:417 |
| general.management.innovation | Maître de recherche | 1 | Niveau 20 | [{ id: 'general.management.prototype-review', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:433 |
| general.management.learned-supply | Approvisionnement savant | 1 | Niveau 10 | [ { id: 'general.management.bulk-orders', rank: 2 }, { id: 'general.management.resource-study', rank: 2 }, ] | {} | BLOCKED | — | packages/content/src/skills.ts:450 |
| general.management.coordinated-estate | Intendance coordonnée | 1 | Niveau 10 | [ { id: 'general.management.reserve-protocol', rank: 1 }, { id: 'general.management.specialist-training', rank: 2 }, ] | {} | BLOCKED | — | packages/content/src/skills.ts:469 |
| general.management.shared-workshop | Atelier collectif | 1 | Niveau 10 | [ { id: 'general.management.shift-planning', rank: 1 }, { id: 'general.management.workshop-method', rank: 2 }, ] | {} | BLOCKED | — | packages/content/src/skills.ts:488 |
| general.management.estate-governor | Gouverneur du domaine | 1 | Niveau 20 | — | {} | BLOCKED | gameState.test.ts | packages/content/src/skills.ts:508 |
| general.combat.mana-wellspring | Source de Mana | 2 | Niveau 3 | — | { manaPerNight: 1 } | à auditer | gameState.test.ts, skills.test.ts | packages/content/src/skills.ts:525 |
| general.combat.deep-focus | Concentration profonde | 2 | Niveau 3 | — | { energyPerNight: 1 } | à auditer | gameState.test.ts, skills.test.ts | packages/content/src/skills.ts:540 |
| general.combat.weapon-mastery | Maîtrise des armes | 3 | Niveau 3 | — | { shadowStrikeDamagePercent: 5 } | à auditer | gameState.test.ts, skills.test.ts | packages/content/src/skills.ts:555 |
| general.combat.tactical-accuracy | Précision tactique | 3 | Niveau 1 | — | {} | BLOCKED | — | packages/content/src/skills.ts:571 |
| general.combat.expose | Ouverture | 3 | Niveau 4 | [{ id: 'general.combat.tactical-accuracy', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:586 |
| general.combat.measured-strike | Frappe mesurée | 3 | Niveau 8 | [{ id: 'general.combat.expose', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:602 |
| general.combat.decisive-window | Fenêtre décisive | 3 | Niveau 14 | [{ id: 'general.combat.measured-strike', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:618 |
| general.combat.tactical-mastery | Maîtrise tactique | 1 | Niveau 20 | [{ id: 'general.combat.decisive-window', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:634 |
| general.combat.cover | Mise à couvert | 3 | Niveau 1 | — | {} | BLOCKED | gameState.test.ts | packages/content/src/skills.ts:651 |
| general.combat.rally | Ralliement | 3 | Niveau 4 | [{ id: 'general.combat.cover', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:666 |
| general.combat.counter-order | Contre-ordre | 3 | Niveau 8 | [{ id: 'general.combat.rally', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:682 |
| general.combat.coordinated-defense | Défense coordonnée | 3 | Niveau 14 | [{ id: 'general.combat.counter-order', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:698 |
| general.combat.guardian-command | Ordre de protection | 1 | Niveau 20 | [{ id: 'general.combat.coordinated-defense', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:714 |
| general.combat.initiative | Anticipation | 3 | Niveau 1 | — | {} | BLOCKED | — | packages/content/src/skills.ts:731 |
| general.combat.preparation | Préparation tactique | 1 | Niveau 4 | [{ id: 'general.combat.initiative', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:746 |
| general.combat.arcane-economy | Économie arcanique | 3 | Niveau 8 | [{ id: 'general.combat.preparation', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:762 |
| general.combat.battle-analysis | Analyse de bataille | 3 | Niveau 14 | [{ id: 'general.combat.arcane-economy', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:778 |
| general.combat.ultimate-preparation | Préparation supérieure | 1 | Niveau 20 | [{ id: 'general.combat.battle-analysis', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:794 |
| general.combat.tactical-opening | Ouverture tactique | 1 | Niveau 10 | [ { id: 'general.combat.expose', rank: 2 }, { id: 'general.combat.rally', rank: 2 }, ] | {} | BLOCKED | — | packages/content/src/skills.ts:811 |
| general.combat.calculated-cover | Protection calculée | 1 | Niveau 10 | [ { id: 'general.combat.coordinated-defense', rank: 2 }, { id: 'general.combat.initiative', rank: 2 }, ] | {} | BLOCKED | — | packages/content/src/skills.ts:830 |
| general.combat.tactical-reserve | Réserve tactique | 1 | Niveau 10 | [ { id: 'general.combat.measured-strike', rank: 2 }, { id: 'general.combat.arcane-economy', rank: 2 }, ] | {} | BLOCKED | — | packages/content/src/skills.ts:849 |
| general.combat.abyssal-strategist | Stratège abyssal | 1 | Niveau 20 | — | {} | BLOCKED | — | packages/content/src/skills.ts:869 |
| general.exploration.hunters-instinct | Instinct du chasseur | 3 | Niveau 2 | — | { captureExperienceBonusPercent: 10 } | à auditer | gameState.test.ts, skills.test.ts | packages/content/src/skills.ts:886 |
| general.exploration.local-knowledge | Connaissance des lieux | 3 | Niveau 1 | — | {} | BLOCKED | — | packages/content/src/skills.ts:901 |
| general.exploration.field-kit | Équipement de terrain | 3 | Niveau 1 | — | {} | BLOCKED | — | packages/content/src/skills.ts:916 |
| general.exploration.observe | Observation | 3 | Niveau 1 | — | {} | BLOCKED | — | packages/content/src/skills.ts:932 |
| general.exploration.tracking | Pistage | 3 | Niveau 4 | [{ id: 'general.exploration.observe', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:947 |
| general.exploration.hazard-reading | Lecture des dangers | 3 | Niveau 8 | [{ id: 'general.exploration.tracking', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:963 |
| general.exploration.field-research | Étude de terrain | 3 | Niveau 14 | [{ id: 'general.exploration.hazard-reading', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:979 |
| general.exploration.cartographer | Cartographe | 1 | Niveau 20 | [{ id: 'general.exploration.field-research', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:995 |
| general.exploration.endurance | Endurance | 3 | Niveau 1 | — | {} | BLOCKED | — | packages/content/src/skills.ts:1012 |
| general.exploration.orientation | Orientation | 3 | Niveau 4 | [{ id: 'general.exploration.endurance', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:1027 |
| general.exploration.safe-route | Itinéraire prudent | 3 | Niveau 8 | [{ id: 'general.exploration.orientation', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:1043 |
| general.exploration.expedition-planning | Préparation d’expédition | 3 | Niveau 14 | [{ id: 'general.exploration.safe-route', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:1059 |
| general.exploration.long-range | Grande expédition | 1 | Niveau 20 | [{ id: 'general.exploration.expedition-planning', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:1075 |
| general.exploration.dialogue | Art du dialogue | 3 | Niveau 1 | — | {} | BLOCKED | — | packages/content/src/skills.ts:1092 |
| general.exploration.contacts | Contacts locaux | 1 | Niveau 4 | [{ id: 'general.exploration.dialogue', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:1107 |
| general.exploration.negotiation | Négociation | 3 | Niveau 8 | [{ id: 'general.exploration.contacts', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:1123 |
| general.exploration.diplomacy | Diplomatie | 3 | Niveau 14 | [{ id: 'general.exploration.negotiation', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:1139 |
| general.exploration.trusted-envoy | Émissaire reconnu | 1 | Niveau 20 | [{ id: 'general.exploration.diplomacy', rank: 1 }] | {} | BLOCKED | — | packages/content/src/skills.ts:1155 |
| general.exploration.trail-network | Réseau de pistes | 1 | Niveau 10 | [ { id: 'general.exploration.tracking', rank: 2 }, { id: 'general.exploration.contacts', rank: 1 }, ] | {} | BLOCKED | — | packages/content/src/skills.ts:1172 |
| general.exploration.safe-passage | Parcours sûr | 1 | Niveau 10 | [ { id: 'general.exploration.hazard-reading', rank: 2 }, { id: 'general.exploration.safe-route', rank: 2 }, ] | {} | BLOCKED | — | packages/content/src/skills.ts:1191 |
| general.exploration.local-guide | Guide local | 1 | Niveau 10 | [ { id: 'general.exploration.orientation', rank: 2 }, { id: 'general.exploration.negotiation', rank: 2 }, ] | {} | BLOCKED | — | packages/content/src/skills.ts:1210 |
| general.exploration.realm-scout | Éclaireur des royaumes | 1 | Niveau 20 | — | {} | BLOCKED | — | packages/content/src/skills.ts:1230 |

## Pouvoirs des voies et hybrides (52)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| blood.crimson-mark | Marque écarlate | I | voir règles de famille | — | Combat/piège : vulnérabilité +15%, 2 tours ou résolution locale | à auditer | preparation.test.ts, soul.test.ts, battleSim.test.ts | packages/content/src/soul.ts:36 |
| blood.vital-transfer | Transfert vital | I | voir règles de famille | — | Combat : soin allié 12 PV | à auditer | soul.test.ts | packages/content/src/soul.ts:37 |
| blood.blood-analysis | Analyse sanguine | II | voir règles de famille | — | Sanctuaire : compatibilité biologique | à auditer | soul.test.ts | packages/content/src/soul.ts:38 |
| blood.blood-fracture | Fracture sanguine | II | voir règles de famille | — | Combat : dégâts/saignement, interaction marque | à auditer | heroProgression.test.ts, progressionLedger.test.ts, preparation.test.ts, soul.test.ts | packages/content/src/soul.ts:39 |
| blood.crimson-pact | Pacte écarlate | III | voir règles de famille | — | Combat : lien entre alliés, partage borné | à auditer | soul.test.ts | packages/content/src/soul.ts:40 |
| blood.camazotz-heart | Cœur de Camazotz | V | voir règles de famille | — | Renforcement vital temporaire | à auditer | — | packages/content/src/soul.ts:41 |
| beasts.abyssal-roar | Rugissement abyssal | I | voir règles de famille | — | Combat : +20% attaque alliée 2 tours | à auditer | — | packages/content/src/soul.ts:42 |
| beasts.draconic-shell | Carapace draconique | I | voir règles de famille | — | Protection alliée temporaire | à auditer | — | packages/content/src/soul.ts:43 |
| beasts.frost-breath | Souffle de givre | II | voir règles de famille | — | Combat : ralentissement, initiative selon règles | à auditer | — | packages/content/src/soul.ts:44 |
| beasts.mineral-transmutation | Transmutation minérale | II | voir règles de famille | — | Domaine : transformation de matériaux | à auditer | — | packages/content/src/soul.ts:45 |
| beasts.primordial-incubation | Incubation primordiale | III | voir règles de famille | — | Évolution de monstres compatibles | à auditer | — | packages/content/src/soul.ts:46 |
| beasts.titan-awakening | Éveil du Titan | V | voir règles de famille | — | Renforcement mythique temporaire allié | à auditer | — | packages/content/src/soul.ts:47 |
| souls.spectral-echo | Écho spectral | I | voir règles de famille | — | Invocation temporaire | à auditer | — | packages/content/src/soul.ts:48 |
| souls.read-remnants | Lecture des vestiges | I | voir règles de famille | — | Exploration : indices | à auditer | — | packages/content/src/soul.ts:49 |
| souls.spirit-anchor | Ancrage spirituel | II | voir règles de famille | — | Protection de cohérence | à auditer | — | packages/content/src/soul.ts:50 |
| souls.dead-guardian | Gardien des morts | II | voir règles de famille | — | Invocation défensive | à auditer | — | packages/content/src/soul.ts:51 |
| souls.soul-library | Bibliothèque des âmes | III | voir règles de famille | — | Recherche à partir des Échos | à auditer | — | packages/content/src/soul.ts:52 |
| souls.yggdrasil-legacy | Héritage d'Yggdrasil | V | voir règles de famille | — | Savoir perdu, contexte narratif | à auditer | — | packages/content/src/soul.ts:53 |
| mind.mental-mirage | Mirage mental | I | voir règles de famille | — | Combat : -20% précision 2 tours | à auditer | — | packages/content/src/soul.ts:54 |
| mind.emotional-reading | Lecture émotionnelle | I | voir règles de famille | — | Information sur dispositions/résistances | à auditer | — | packages/content/src/soul.ts:55 |
| mind.memory-scramble | Brouillage mémoriel | II | voir règles de famille | — | City : détourner certaines investigations | à auditer | — | packages/content/src/soul.ts:56 |
| mind.confusion | Confusion | II | voir règles de famille | — | Combat : perturbation de décision résistible | à auditer | — | packages/content/src/soul.ts:57 |
| mind.collective-resonance | Résonance collective | III | voir règles de famille | — | City : influence contextuelle | à auditer | — | packages/content/src/soul.ts:58 |
| mind.oblivion-veil | Voile d'Oubli | V | voir règles de famille | — | Intervention mémorielle scénarisée | à auditer | — | packages/content/src/soul.ts:59 |
| laws.binding-rune | Rune d'entrave | I | voir règles de famille | — | Combat/piège : ralentissement 2 tours ou résolution locale | à auditer | — | packages/content/src/soul.ts:60 |
| laws.rune-enhancement | Renforcement runique | I | voir règles de famille | — | Amplifier un piège compatible | à auditer | — | packages/content/src/soul.ts:61 |
| laws.prohibition-seal | Sceau d'interdiction | II | voir règles de famille | — | Neutraliser une famille de pouvoirs temporairement | à auditer | — | packages/content/src/soul.ts:62 |
| laws.dimensional-matrix | Matrice dimensionnelle | II | voir règles de famille | — | Amélioration de salle | à auditer | — | packages/content/src/soul.ts:63 |
| laws.seal-network | Réseau de sceaux | III | voir règles de famille | — | Synergie entre salles | à auditer | — | packages/content/src/soul.ts:64 |
| laws.athanor-law | Loi de l'Athanor | V | voir règles de famille | — | Règle magique locale bornée | à auditer | — | packages/content/src/soul.ts:65 |
| shadows.shadow-step | Pas d'ombre | I | voir règles de famille | — | City/exploration : déplacement discret | à auditer | — | packages/content/src/soul.ts:66 |
| shadows.veil-strike | Frappe du Voile | I | voir règles de famille | — | Combat : 14 dégâts de base | à auditer | preparation.test.ts | packages/content/src/soul.ts:67 |
| shadows.mirror-gaze | Regard des miroirs | II | voir règles de famille | — | Détection de menaces | à auditer | — | packages/content/src/soul.ts:68 |
| shadows.abyssal-concealment | Dissimulation abyssale | II | voir règles de famille | — | Réduction de visibilité auprès des factions | à auditer | — | packages/content/src/soul.ts:69 |
| shadows.shadow-network | Réseau des Ombres | III | voir règles de famille | — | Opportunités d'espionnage | à auditer | — | packages/content/src/soul.ts:70 |
| shadows.hydra-portal | Portail d'Hydra | V | voir règles de famille | — | Déplacement dimensionnel conditionnel | à auditer | — | packages/content/src/soul.ts:71 |
| surface.kinetic-pulse | Impulsion cinétique | I | voir règles de famille | — | Combat : 20 dégâts de base | à auditer | — | packages/content/src/soul.ts:72 |
| surface.structural-diagnostics | Diagnostic structurel | I | voir règles de famille | — | Domaine : révéler améliorations | à auditer | — | packages/content/src/soul.ts:73 |
| surface.synthetic-interface | Interface synthétique | II | voir règles de famille | — | Implants compatibles | à auditer | — | packages/content/src/soul.ts:74 |
| surface.aegis-jammer | Brouilleur Aegis | II | voir règles de famille | — | Perturbation équipements ennemis | à auditer | — | packages/content/src/soul.ts:75 |
| surface.advanced-automation | Automatisation avancée | III | voir règles de famille | — | Opérations répétitives domaine | à auditer | — | packages/content/src/soul.ts:76 |
| surface.ouroboros-nexus | Nexus Ouroboros | V | voir règles de famille | — | Architecture magi-tech avancée | à auditer | — | packages/content/src/soul.ts:77 |
| void.void-silence | Silence du Néant | I | voir règles de famille | — | Dissipation compatible mineure | à auditer | — | packages/content/src/soul.ts:78 |
| void.existential-anchor | Ancre existentielle | I | voir règles de famille | — | Protection contre altération spirituelle | à auditer | — | packages/content/src/soul.ts:79 |
| void.arcane-denial | Déni arcanique | II | voir règles de famille | — | Annulation magique compatible | à auditer | — | packages/content/src/soul.ts:80 |
| void.overload-pact | Pacte de dépassement | II | voir règles de famille | — | Autorisation temporaire de surcharge | à auditer | — | packages/content/src/soul.ts:81 |
| void.conceptual-rupture | Rupture conceptuelle | III | voir règles de famille | — | Exception explicite à une règle locale | à auditer | preparation.test.ts | packages/content/src/soul.ts:82 |
| void.primordial-paradox | Paradoxe primordial | V | voir règles de famille | — | Pouvoir majeur, contrepartie explicite | à auditer | — | packages/content/src/soul.ts:83 |
| hybrid.vital-seal | Sceau vital | II | voir règles de famille | — | Soigne un allié de 16 PV. | à auditer | soul.test.ts | packages/content/src/soul.ts:84 |
| hybrid.draconic-adaptation | Adaptation draconique | II | voir règles de famille | — | Protège un allié pendant trois tours. | à auditer | — | packages/content/src/soul.ts:85 |
| hybrid.passage | Passage dimensionnel | II | voir règles de famille | — | Réduit le temps des explorations. | à auditer | — | packages/content/src/soul.ts:86 |
| hybrid.organic-implant | Implant organique | II | voir règles de famille | — | Renforce un allié pendant trois tours. | à auditer | — | packages/content/src/soul.ts:87 |

## Signatures des voies (18)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| blood.vampiric-trace | Marque plus efficace | — | voir règles de famille | — | — | à auditer | soul.test.ts | packages/content/src/soul.ts:15 |
| blood.vital-trace | Soutien vital | — | voir règles de famille | — | — | à auditer | city.test.ts, guardsFriendly.test.ts, capture.test.ts, progressionReceipts.test.ts, heroProgression.test.ts, progressionLedger.test.ts, corruption.test.ts, preparation.test.ts, soul.test.ts, gameState.test.ts | packages/content/src/soul.ts:16 |
| beasts.frost-trace | Protection et ralentissement | — | voir règles de famille | — | — | à auditer | preparation.test.ts, soul.test.ts | packages/content/src/soul.ts:17 |
| beasts.gold-trace | Protection et matériaux | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:18 |
| beasts.ember-trace | Renforcement offensif | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:19 |
| souls.spectral-echo | Invocation | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:20 |
| souls.funeral-imprint | Analyse de vestiges | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:21 |
| mind.psychic-resonance | Illusion | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:22 |
| mind.mnemonic-trace | Lecture d'informations | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:23 |
| laws.runic-matrix | Pièges | — | voir règles de famille | — | — | à auditer | soul.test.ts | packages/content/src/soul.ts:24 |
| laws.dimensional-shard | Entrave et espace | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:25 |
| shadows.umbral-trace | Furtivité | — | voir règles de famille | — | — | à auditer | preparation.test.ts, soul.test.ts | packages/content/src/soul.ts:26 |
| shadows.mirror-shard | Détection | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:27 |
| surface.synthetic-trace | Diagnostic et biotechnologie | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:28 |
| surface.solar-module | Impulsion et neutralisation | — | voir règles de famille | — | — | à auditer | balance.test.ts | packages/content/src/soul.ts:29 |
| void.primordial-trace | Dissipation mineure | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:30 |
| void.extinct-echo | Ancrage et mémoire | — | voir règles de famille | — | — | à auditer | soul.test.ts | packages/content/src/soul.ts:31 |
| void.fundamental-shard | Résistance aux altérations | — | voir règles de famille | — | — | à auditer | — | packages/content/src/soul.ts:32 |

## Talents des Péchés (42)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| lust.trunk.appetite | Appétit sans fond | 3 | Souillure SIN_TIER_TAINT[1] | — | [{ axis: 'lustMagnitudePercent', values: [10, 15, 20] }] | à auditer | heroProgression.test.ts, sins.test.ts, combat.test.ts, gameState.test.ts, sins.test.ts | packages/content/src/sins.ts:210 |
| lust.hands.fingers | Doigts experts | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'lustDamage', values: [12, 16, 20] }] | à auditer | sins.test.ts, sins.test.ts | packages/content/src/sins.ts:223 |
| lust.hands.edge | Bord | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'lustDefer', values: [8, 12, 16] }] | à auditer | sins.test.ts, sins.test.ts | packages/content/src/sins.ts:236 |
| lust.mold.flesh-mold | Moule charnel | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'moldQualityBonus', values: [5, 10, 15] }] | à auditer | sins.test.ts, sins.test.ts | packages/content/src/sins.ts:249 |
| lust.mold.living-onahole | Onahole vivante | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'onaholeUses', values: [3, 6, 9] }] | à auditer | sins.test.ts, sins.test.ts | packages/content/src/sins.ts:262 |
| lust.crown.flesh-crown | Époux de la Chair | 1 | Souillure SIN_TIER_TAINT[4] | — | [{ axis: 'onaholeSlots', values: [2, 2, 2] }] | BLOCKED | sins.test.ts | packages/content/src/sins.ts:275 |
| gluttony.trunk.throat | Gorge profonde | 3 | Souillure SIN_TIER_TAINT[1] | — | LUST des actes oraux +10/15/20 % avant résistance | IMPLEMENTED | sins.test.ts, npc.test.ts | packages/content/src/sins.ts:291 |
| gluttony.milk.lactation | Lactation | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'milkYield', values: [2, 3, 4] }] | BLOCKED | — | packages/content/src/sins.ts:305 |
| gluttony.milk.fountain | Fontaine | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'milkYieldPercent', values: [15, 25, 35] }] | BLOCKED | — | packages/content/src/sins.ts:319 |
| gluttony.absorb.devour | Dévoration | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'lustDrain', values: [10, 14, 18] }] | BLOCKED | — | packages/content/src/sins.ts:333 |
| gluttony.absorb.bottomless | Estomac sans fond | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'lustCapBonus', values: [10, 15, 20] }] | BLOCKED | — | packages/content/src/sins.ts:347 |
| gluttony.crown.mother | Mère nourricière | 1 | Souillure SIN_TIER_TAINT[4] | — | [{ axis: 'dailyMilk', values: [2, 2, 2] }] | BLOCKED | — | packages/content/src/sins.ts:361 |
| greed.trunk.price | Prix du corps | 3 | Souillure SIN_TIER_TAINT[1] | — | [{ axis: 'sceneGoldPercent', values: [10, 15, 20] }] | BLOCKED | — | packages/content/src/sins.ts:377 |
| greed.lease.lease | Bail | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'leaseDays', values: [3, 3, 3] }] | BLOCKED | — | packages/content/src/sins.ts:391 |
| greed.lease.usury | Usure | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'leaseBonusPercent', values: [5, 8, 10] }] | BLOCKED | — | packages/content/src/sins.ts:405 |
| greed.market.trophy | Trophée | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'trophySlots', values: [5, 5, 5] }] | BLOCKED | — | packages/content/src/sins.ts:419 |
| greed.market.auction | Enchère | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'auctionPremiumPercent', values: [10, 20, 30] }] | BLOCKED | — | packages/content/src/sins.ts:433 |
| greed.crown.banker | Banquier de chair | 1 | Souillure SIN_TIER_TAINT[4] | — | [{ axis: 'concurrentContracts', values: [1, 1, 1] }] | BLOCKED | — | packages/content/src/sins.ts:447 |
| pride.trunk.carriage | Port de reine | 3 | Souillure SIN_TIER_TAINT[1] | — | [{ axis: 'presenceReputationPoints', values: [5, 8, 12] }] | IMPLEMENTED | sins.test.ts, sins.test.ts | packages/content/src/sins.ts:463 |
| pride.stage.stage | Scène | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'reputationGain', values: [4, 6, 8] }] | BLOCKED | — | packages/content/src/sins.ts:476 |
| pride.stage.audience | Public | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'witnessBonusPercent', values: [10, 15, 20] }] | BLOCKED | — | packages/content/src/sins.ts:490 |
| pride.voice.voice | Voix | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'hypnosisChance', values: [55, 65, 75] }] | BLOCKED | — | packages/content/src/sins.ts:504 |
| pride.voice.choir | Chœur | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'hypnosisTargets', values: [2, 2, 3] }] | BLOCKED | — | packages/content/src/sins.ts:518 |
| pride.crown.idol | Idole du Trône | 1 | Souillure SIN_TIER_TAINT[4] | — | [{ axis: 'choirTargets', values: [3, 3, 3] }] | BLOCKED | — | packages/content/src/sins.ts:532 |
| envy.trunk.gaze | Regard jaloux | 3 | Souillure SIN_TIER_TAINT[1] | — | [{ axis: 'revealedTraits', values: [1, 2, 3] }] | à auditer | dialogue.test.ts, heroProgression.test.ts, npc.test.ts, sins.test.ts, geass.test.ts | packages/content/src/sins.ts:548 |
| envy.copy.copy | Copie | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'copyTier', values: [1, 2, 3] }] | BLOCKED | heroProgression.test.ts | packages/content/src/sins.ts:561 |
| envy.copy.voracious | Vorace | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'concurrentCopies', values: [2, 2, 2] }] | BLOCKED | — | packages/content/src/sins.ts:575 |
| envy.mirror.borrow | Emprunt | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'fixedCopyDays', values: [1, 1, 1] }] | BLOCKED | — | packages/content/src/sins.ts:589 |
| envy.mirror.infiltration | Infiltration | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'infiltrationDiscount', values: [10, 15, 20] }] | BLOCKED | infiltration.test.ts | packages/content/src/sins.ts:603 |
| envy.crown.usurper | Usurpateur | 1 | Souillure SIN_TIER_TAINT[4] | — | [{ axis: 'copyMaxTier', values: [3, 3, 3] }] | BLOCKED | — | packages/content/src/sins.ts:617 |
| wrath.trunk.heavy-hand | Main lourde | 3 | Souillure SIN_TIER_TAINT[1] | — | [{ axis: 'restrainedDamagePercent', values: [8, 12, 16] }] | à auditer | combat.test.ts, gameState.test.ts, sins.test.ts | packages/content/src/sins.ts:633 |
| wrath.correct.correction | Correction | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'correctionDamage', values: [10, 14, 18] }] | à auditer | combat.test.ts, gameState.test.ts, sins.test.ts | packages/content/src/sins.ts:646 |
| wrath.correct.mark | Marque | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'markPenalty', values: [5, 5, 5] }] | à auditer | combat.test.ts, gameState.test.ts, sins.test.ts | packages/content/src/sins.ts:659 |
| wrath.break.break | Bris | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'resistanceBreak', values: [10, 15, 20] }] | à auditer | combat.test.ts, sins.test.ts | packages/content/src/sins.ts:672 |
| wrath.break.carnal-rage | Rage charnelle | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'lustRagePercent', values: [5, 5, 5] }] | à auditer | combat.test.ts, sins.test.ts | packages/content/src/sins.ts:685 |
| wrath.crown.executioner | Bourreau | 1 | Souillure SIN_TIER_TAINT[4] | — | [{ axis: 'correctionTargets', values: [2, 2, 2] }] | BLOCKED | — | packages/content/src/sins.ts:698 |
| sloth.trunk.abandon | Abandon | 3 | Souillure SIN_TIER_TAINT[1] | — | [{ axis: 'coherenceRecovery', values: [2, 3, 4] }] | à auditer | sins.test.ts, sins.test.ts | packages/content/src/sins.ts:714 |
| sloth.delegate.delegate | Délégation | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'delegateSlots', values: [1, 1, 1] }] | BLOCKED | — | packages/content/src/sins.ts:727 |
| sloth.delegate.routine | Routine | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'delegateYield', values: [1, 2, 3] }] | BLOCKED | — | packages/content/src/sins.ts:741 |
| sloth.rest.nap | Sieste | 3 | Souillure SIN_TIER_TAINT[2] | — | [{ axis: 'coherenceRestored', values: [8, 12, 16] }] | à auditer | sins.test.ts, sins.test.ts | packages/content/src/sins.ts:755 |
| sloth.rest.automatism | Automatisme | 3 | Souillure SIN_TIER_TAINT[3] | — | [{ axis: 'serviceCostReduction', values: [10, 15, 20] }] | BLOCKED | — | packages/content/src/sins.ts:768 |
| sloth.crown.silk | Couche de soie | 1 | Souillure SIN_TIER_TAINT[4] | — | [{ axis: 'autonomousDays', values: [1, 1, 1] }] | BLOCKED | — | packages/content/src/sins.ts:782 |

## Croisements des Péchés (4)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| cross.flesh-and-voice | Chair et Voix | — | voir règles de famille | — | Une cible charmée compte comme moule valide pour un onahole. | BLOCKED | sins.test.ts | packages/content/src/sins.ts:799 |
| cross.milk-and-price | Traite et Prix | — | voir règles de famille | — | Le lait d’une captive en bail se vend au prix d’une scène. | BLOCKED | — | packages/content/src/sins.ts:806 |
| cross.copy-and-whip | Copie et Fouet | — | voir règles de famille | — | Une copie de trait survit à la fin de rencontre si la cible est marquée. | BLOCKED | — | packages/content/src/sins.ts:813 |
| cross.rest-and-crown | Repos et Couronne | — | voir règles de famille | — | Sieste peut être déléguée à une captive charmée. | BLOCKED | — | packages/content/src/sins.ts:820 |

## Sorts classiques (11)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| ember-bolt | Ember Bolt | — | Mana 1, Niveau 1 | — | damage | à auditer | gameState.test.ts, battleSim.test.ts, raidSim.test.ts | packages/content/src/spells.ts:17 |
| mending-light | Mending Light | — | Mana 1, Niveau 1 | — | heal | à auditer | gameState.test.ts, battleSim.test.ts, raidSim.test.ts | packages/content/src/spells.ts:18 |
| siren-call | Siren Call | — | Mana 1, Niveau 2 | — | lust | à auditer | combat.test.ts, gameState.test.ts, battleSim.test.ts, raidSim.test.ts | packages/content/src/spells.ts:19 |
| spank | Spank | — | Mana 1, Niveau 1 | — | lust | à auditer | purity.test.ts, gameState.test.ts, lustActsForeplay.test.ts, raidSim.test.ts | packages/content/src/spells.ts:20 |
| lust-siphon | Lust Siphon | — | Mana 2, Niveau 4 | — | lust | à auditer | — | packages/content/src/spells.ts:21 |
| binding-word | Binding Word | — | Mana 1, Niveau 3 | — | control | à auditer | gameState.test.ts, raidSim.test.ts | packages/content/src/spells.ts:22 |
| war-chant | War Chant | — | Mana 1, Niveau 3 | — | buff | à auditer | gameState.test.ts | packages/content/src/spells.ts:23 |
| frailty | Frailty | — | Mana 1, Niveau 4 | — | debuff | à auditer | gameState.test.ts | packages/content/src/spells.ts:24 |
| jolt | Jolt | — | Mana 2, Niveau 2 | — | damage | à auditer | gameState.test.ts | packages/content/src/spells.ts:25 |
| hypnosis | Hypnosis | — | Mana 2, Niveau 3 | — | control | à auditer | heroProgression.test.ts, gameState.test.ts, bond.test.ts, hypnosis.test.ts, psyche.test.ts, seduce.test.ts | packages/content/src/spells.ts:26 |
| shatter | Shatter | — | Mana 2, Niveau 4 | — | debuff | à auditer | — | packages/content/src/spells.ts:27 |

## Sorts des voies (22)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| blood.crimson-mark | blood.crimson-mark | — | voir règles de famille | — | debuff, 0.15, 1, 3, 2, marked | à auditer | preparation.test.ts, soul.test.ts, battleSim.test.ts | packages/content/src/soulSpells.ts:12 |
| blood.vital-transfer | blood.vital-transfer | — | voir règles de famille | — | heal, 12, 1, 4 | à auditer | soul.test.ts | packages/content/src/soulSpells.ts:13 |
| blood.crimson-pact | blood.crimson-pact | — | voir règles de famille | — | buff, 0.35, 2, 5, 3, linked | à auditer | soul.test.ts | packages/content/src/soulSpells.ts:14 |
| void.conceptual-rupture | void.conceptual-rupture | — | voir règles de famille | — | damage, 16, 3, 5 | à auditer | preparation.test.ts | packages/content/src/soulSpells.ts:15 |
| blood.blood-fracture | blood.blood-fracture | — | voir règles de famille | — | damage, 18, 2, 4 | à auditer | heroProgression.test.ts, progressionLedger.test.ts, preparation.test.ts, soul.test.ts | packages/content/src/soulSpells.ts:16 |
| beasts.abyssal-roar | beasts.abyssal-roar | — | voir règles de famille | — | buff, 0.2, 1, 4, 2, roar | à auditer | — | packages/content/src/soulSpells.ts:17 |
| beasts.draconic-shell | beasts.draconic-shell | — | voir règles de famille | — | buff, 4, 1, 4, 2, shell | à auditer | — | packages/content/src/soulSpells.ts:18 |
| beasts.frost-breath | beasts.frost-breath | — | voir règles de famille | — | control, 1, 2, 4, 2, slow | à auditer | — | packages/content/src/soulSpells.ts:19 |
| souls.spectral-echo | souls.spectral-echo | — | voir règles de famille | — | buff, 6, 2, 5, 2, summon | à auditer | — | packages/content/src/soulSpells.ts:20 |
| souls.dead-guardian | souls.dead-guardian | — | voir règles de famille | — | buff, 10, 2, 5, 3, summon | à auditer | — | packages/content/src/soulSpells.ts:21 |
| mind.mental-mirage | mind.mental-mirage | — | voir règles de famille | — | debuff, 0.2, 1, 3, 2, mirage | à auditer | — | packages/content/src/soulSpells.ts:22 |
| mind.confusion | mind.confusion | — | voir règles de famille | — | control, 1, 2, 4, 1 | à auditer | — | packages/content/src/soulSpells.ts:23 |
| laws.binding-rune | laws.binding-rune | — | voir règles de famille | — | control, 1, 1, 4, 2, slow | à auditer | — | packages/content/src/soulSpells.ts:24 |
| laws.prohibition-seal | laws.prohibition-seal | — | voir règles de famille | — | control, 1, 2, 5, 2 | à auditer | — | packages/content/src/soulSpells.ts:25 |
| shadows.veil-strike | shadows.veil-strike | — | voir règles de famille | — | damage, 14, 1, 3 | à auditer | preparation.test.ts | packages/content/src/soulSpells.ts:26 |
| surface.kinetic-pulse | surface.kinetic-pulse | — | voir règles de famille | — | damage, 20, 2, 3 | à auditer | — | packages/content/src/soulSpells.ts:27 |
| surface.aegis-jammer | surface.aegis-jammer | — | voir règles de famille | — | debuff, 0.35, 2, 4, 2 | à auditer | — | packages/content/src/soulSpells.ts:28 |
| void.void-silence | void.void-silence | — | voir règles de famille | — | debuff, 1, 2, 5, 0, dispel | à auditer | — | packages/content/src/soulSpells.ts:29 |
| hybrid.vital-seal | hybrid.vital-seal | — | voir règles de famille | — | heal, 16, 2, 4 | à auditer | soul.test.ts | packages/content/src/soulSpells.ts:30 |
| hybrid.draconic-adaptation | hybrid.draconic-adaptation | — | voir règles de famille | — | buff, 6, 2, 4, 3, shell | à auditer | — | packages/content/src/soulSpells.ts:31 |
| hybrid.organic-implant | hybrid.organic-implant | — | voir règles de famille | — | buff, 0.35, 2, 4, 3, roar | à auditer | — | packages/content/src/soulSpells.ts:32 |
| void.arcane-denial | void.arcane-denial | — | voir règles de famille | — | debuff, 2, 2, 5, 0, dispel | à auditer | — | packages/content/src/soulSpells.ts:33 |

## Compétences de Person (6)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| erotic-dance | Erotic Dance | 3 | Niveau 1 | — | { ...emptySkillEffects(), charmTrainingPercent: 10 } | à auditer | gameState.test.ts, characters.test.ts | packages/content/src/characters.ts:274 |
| soothing-touch | Soothing Touch | 3 | Niveau 1 | — | { ...emptySkillEffects(), fatigueRecoveryPercent: 5 } | à auditer | — | packages/content/src/characters.ts:283 |
| silver-tongue | Silver Tongue | 3 | Niveau 2 | — | { ...emptySkillEffects(), incomePercent: 8 } | à auditer | gameState.test.ts, characters.test.ts | packages/content/src/characters.ts:292 |
| iron-discipline | Iron Discipline | 3 | Niveau 2 | — | { ...emptySkillEffects(), obedienceTrainingPercent: 10 } | à auditer | — | packages/content/src/characters.ts:301 |
| veil-of-secrets | Veil of Secrets | 2 | Niveau 3 | — | { ...emptySkillEffects(), corruptionPercent: -15 } | à auditer | characters.test.ts | packages/content/src/characters.ts:310 |
| ladies-instruction | Lady’s Instruction | 2 | Niveau 2 | — | { ...emptySkillEffects(), sceneExperiencePercent: 20 } | à auditer | — | packages/content/src/characters.ts:319 |

## Traits de Person (10)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| raven-hair | Raven Hair | — | voir règles de famille | — | noEffects() | à auditer | characters.test.ts | packages/content/src/characters.ts:125 |
| alabaster-skin | Alabaster Skin | — | voir règles de famille | — | noEffects() | à auditer | — | packages/content/src/characters.ts:131 |
| lithe-frame | Lithe Frame | — | voir règles de famille | — | { ...noEffects(), charmTrainingPercent: 10 } | à auditer | characters.test.ts | packages/content/src/characters.ts:137 |
| athletic-build | Athletic Build | — | voir règles de famille | — | { ...noEffects(), fatigueRecoveryPercent: 20 } | à auditer | — | packages/content/src/characters.ts:143 |
| piercing-gaze | Piercing Gaze | — | voir règles de famille | — | { ...noEffects(), obedienceTrainingPercent: 10 } | à auditer | characters.test.ts | packages/content/src/characters.ts:149 |
| velvet-voice | Velvet Voice | — | voir règles de famille | — | { ...noEffects(), charmTrainingPercent: 15, incomePercent: 10 } | à auditer | characters.test.ts | packages/content/src/characters.ts:155 |
| haunting-scar | Haunting Scar | — | voir règles de famille | — | { ...noEffects(), incomePercent: -5 } | à auditer | characters.test.ts | packages/content/src/characters.ts:161 |
| fevered-blood | Fevered Blood | — | voir règles de famille | — | { ...noEffects(), corruptionPercent: 15 } | à auditer | — | packages/content/src/characters.ts:167 |
| iron-constitution | Iron Constitution | — | voir règles de famille | — | { ...noEffects(), fatigueRecoveryPercent: 10 } | à auditer | — | packages/content/src/characters.ts:173 |
| honeyed-lips | Honeyed Lips | — | voir règles de famille | — | { ...noEffects(), charmTrainingPercent: 5, obedienceTrainingPercent: -5 } | à auditer | characters.test.ts | packages/content/src/characters.ts:179 |

## Équipement (8)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| marches-sword | Épée des Marches | — | Niveau 1 | — | { shadowStrikeDamage: 2 } | à auditer | — | packages/content/src/equipment.ts:34 |
| ash-cleaver | Fendoir des Cendres | — | Niveau 2 | — | { shadowStrikeDamage: 5 } | à auditer | — | packages/content/src/equipment.ts:35 |
| veil-dagger | Dague du Voile | — | Niveau 2 | — | { shadowStrikeDamage: 4 } | à auditer | — | packages/content/src/equipment.ts:36 |
| oathblade | Lame du Serment | — | Niveau 4 | — | { shadowStrikeDamage: 8 } | à auditer | equipment.test.ts, gameState.test.ts | packages/content/src/equipment.ts:37 |
| nexus-focus | Focaliseur du Nexus | — | Niveau 2 | — | { spellMagnitudePercent: 8 } | à auditer | equipment.test.ts, gameState.test.ts | packages/content/src/equipment.ts:38 |
| scarlet-focus | Focaliseur écarlate | — | Niveau 4 | — | { spellMagnitudePercent: 14 } | à auditer | — | packages/content/src/equipment.ts:39 |
| marches-mail | Cotte des Marches | — | Niveau 1 | — | {} | à auditer | — | packages/content/src/equipment.ts:40 |
| relic-of-echoes | Relique des Échos | — | Niveau 6 | — | { spellMagnitudePercent: 18 } | à auditer | — | packages/content/src/equipment.ts:41 |

## Monstres (7)

| ID | Nom | Rangs | Coût / seuil propre | Prérequis propres | Effet déclaré | Statut | Tests citant l’ID | Source |
|---|---|---:|---|---|---|---|---|---|
| slime | Slime | — | voir règles de famille | — | { tier: 1, defense: 2, resistances: { damage: 10, lust: 10, control: 10 }, control: 1, alterations: 1, triggers: 1, conditions: 1, special: 1, } | à auditer | encyclopedia.test.ts, domination.test.ts, hypnosis.test.ts | packages/content/src/monsters.ts:87 |
| goblin-guard | Goblin Guard | — | voir règles de famille | — | { tier: 1, defense: 0, resistances: { damage: 0, lust: 0, control: 0 }, control: 0, alterations: 0, triggers: 0, conditions: 0, special: 2.5, } | à auditer | city.test.ts, guardsFriendly.test.ts, capture.test.ts, progressionReceipts.test.ts, heroProgression.test.ts, progressionLedger.test.ts, encyclopedia.test.ts, perks.test.ts, prologue.test.ts, suspicion-lifecycle.test.ts, corruption.test.ts, preparation.test.ts, soul.test.ts, gameloop.test.ts, world.test.ts, gameState.test.ts, http-server.test.mjs, services.test.ts, raidSim.test.ts | packages/content/src/monsters.ts:119 |
| stone-sentinel | Stone Sentinel | — | voir règles de famille | — | { tier: 1, defense: 4, resistances: { damage: 20, lust: 10, control: 20 }, control: 0, alterations: 0, triggers: 0, conditions: 0, special: 1, } | à auditer | — | packages/content/src/monsters.ts:149 |
| wizard | Wizard | — | voir règles de famille | — | { tier: 1, defense: 0, resistances: { damage: 0, lust: 0, control: 10 }, control: 1, alterations: 2, triggers: 1, conditions: 1, special: 2.5, } | à auditer | gameState.test.ts | packages/content/src/monsters.ts:179 |
| spider | Spider | — | voir règles de famille | — | { tier: 1, defense: 0, resistances: { damage: 5, lust: 10, control: 20 }, control: 3, alterations: 3, triggers: 1, conditions: 1, special: 1, } | à auditer | gameState.test.ts, domination.test.ts | packages/content/src/monsters.ts:211 |
| tentacle-horror | Tentacle Horror | — | voir règles de famille | — | { tier: 1, defense: 1, resistances: { damage: 5, lust: 15, control: 5 }, control: 2, alterations: 2, triggers: 1, conditions: 1, special: 0.25, } | à auditer | — | packages/content/src/monsters.ts:243 |
| incubus | Incubus | — | voir règles de famille | — | { tier: 1, defense: 0, resistances: { damage: 0, lust: 5, control: 0 }, control: 1, alterations: 1, triggers: 1, conditions: 0, special: 0, } | à auditer | prologue.test.ts | packages/content/src/monsters.ts:276 |

## Évolutions de monstres (14)

| ID | Monstre | Nom | Niveau | Effet déclaré | Source |
|---|---|---|---|---|---|
| big-slime | slime | Big Slime | Niveau 3 | — | packages/content/src/monsters.ts:98 |
| toxic-slime | slime | Toxic Slime | Niveau 3 | — | packages/content/src/monsters.ts:99 |
| horny-slime | slime | Horny Slime | Niveau 3 | — | packages/content/src/monsters.ts:100 |
| goblin-brute | goblin-guard | Goblin Brute | Niveau 3 | — | packages/content/src/monsters.ts:130 |
| obsidian-sentinel | stone-sentinel | Obsidian Sentinel | Niveau 3 | — | packages/content/src/monsters.ts:160 |
| control-wizard | wizard | Control Wizard | Niveau 3 | — | packages/content/src/monsters.ts:190 |
| summoner-wizard | wizard | Summoner Wizard | Niveau 3 | — | packages/content/src/monsters.ts:191 |
| wizard-overlord | wizard | Wizard Overlord | Niveau 3 | — | packages/content/src/monsters.ts:192 |
| spider-queen | spider | Spider Queen | Niveau 3 | — | packages/content/src/monsters.ts:222 |
| silk-weaver | spider | Silk Weaver | Niveau 3 | — | packages/content/src/monsters.ts:223 |
| cocoon-spinner | spider | Cocoon Spinner | Niveau 3 | — | packages/content/src/monsters.ts:224 |
| cultist-cthulhu | tentacle-horror | Cultist Chtullu | Niveau 3 | — | packages/content/src/monsters.ts:256 |
| inseminator | tentacle-horror | Cultist Inseminator | Niveau 3 | — | packages/content/src/monsters.ts:257 |
| incubus-lord | incubus | Incubus Lord | Niveau 3 | — | packages/content/src/monsters.ts:289 |

## Actes LUST des PNJ (13)

| ID | Définition | Source |
|---|---|---|
| tease | act('tease', 'Aguicher', 'foreplay', 6, 'attracted') | packages/lust/src/npc/lustActs.ts:23 |
| kiss | act('kiss', 'Embrasser', 'foreplay', 8, 'attracted') | packages/lust/src/npc/lustActs.ts:24 |
| spank | act('spank', 'Fesser', 'foreplay', 9, 'attracted', 0, true) | packages/lust/src/npc/lustActs.ts:25 |
| undress | act('undress', 'Déshabiller', 'foreplay', 10, 'attracted') | packages/lust/src/npc/lustActs.ts:26 |
| armor-break | act('armor-break', 'Briser l’armure', 'foreplay', 12, 'attracted', 0, true) | packages/lust/src/npc/lustActs.ts:27 |
| magic-touch | act('magic-touch', 'Toucher magique', 'foreplay', 14, 'curious', 1) | packages/lust/src/npc/lustActs.ts:28 |
| toy | act('toy', 'Jouet', 'act', 16, 'in_love') | packages/lust/src/npc/lustActs.ts:29 |
| oral | act('oral', 'Bouche', 'act', 18, 'attracted') | packages/lust/src/npc/lustActs.ts:30 |
| breast | act('breast', 'Poitrine', 'act', 20, 'attracted') | packages/lust/src/npc/lustActs.ts:31 |
| vaginal | act('vaginal', 'Sexe', 'act', 24, 'attracted') | packages/lust/src/npc/lustActs.ts:32 |
| anal | act('anal', 'Derrière', 'act', 26, 'attracted', 0, true) | packages/lust/src/npc/lustActs.ts:33 |
| bondage | act('bondage', 'Entrave', 'act', 22, 'attracted', 0, true) | packages/lust/src/npc/lustActs.ts:34 |
| cum | act('cum', 'Finition', 'act', 28, 'attracted') | packages/lust/src/npc/lustActs.ts:35 |

## Héritages (8)

| ID | Définition | Source |
|---|---|---|
| blood | { stats: { strength: 2, diplomacy: 2, espionage: 1 }, affinity: 'ESE' } | apps/api/src/game/onboarding/heritage.ts:4 |
| beasts | { stats: { command: 2, strength: 2, craft: 1 }, affinity: 'ESE' } | apps/api/src/game/onboarding/heritage.ts:5 |
| souls | { stats: { magic: 2, espionage: 2, diplomacy: 1 }, affinity: 'ESP' } | apps/api/src/game/onboarding/heritage.ts:6 |
| mind | { stats: { diplomacy: 2, magic: 2, espionage: 1 }, affinity: 'ESP' } | apps/api/src/game/onboarding/heritage.ts:7 |
| laws | { stats: { craft: 2, magic: 2, command: 1 }, affinity: 'ESE' } | apps/api/src/game/onboarding/heritage.ts:8 |
| shadows | { stats: { espionage: 2, strength: 2, diplomacy: 1 }, affinity: 'TRA' } | apps/api/src/game/onboarding/heritage.ts:9 |
| surface | { stats: { craft: 2, espionage: 2, strength: 1 }, affinity: 'TRA' } | apps/api/src/game/onboarding/heritage.ts:10 |
| void | { stats: { magic: 2, command: 2, espionage: 1 }, affinity: 'TRA' } | apps/api/src/game/onboarding/heritage.ts:11 |

## Familles de commandes de monstres (3)

| ID | Définition | Source |
|---|---|---|
| essence | { title: 'Essence', tags: ['slime', 'construct', 'arcane'], specialTitle: "Drain d'essence", specialDescription: 'Absorbe la réserve de mana de la cible et la convertit en dégâts.', specialLustCost: 30, specialEffect: 'drain', } | packages/content/src/monsters.ts:327 |
| transfuge | { title: 'Transfuge', tags: ['goblin', 'spider'], specialTitle: 'Assaut fuyant', specialDescription: 'Frappe en retrait et affaiblit les coups suivants de la cible.', specialLustCost: 30, specialEffect: 'debuff', } | packages/content/src/monsters.ts:335 |
| esprit | { title: 'Esprit', tags: ['tentacle', 'demon'], specialTitle: 'Emprise spirituelle', specialDescription: 'Saisit l’esprit de la cible et l’empêche d’agir à son tour.', specialLustCost: 40, specialEffect: 'stun', } | packages/content/src/monsters.ts:343 |

## Registres et effets transversaux

- `packages/content/src/monsters.ts#MONSTER_COMMAND_FAMILIES` : attaques normales, magie, spécial, LUST et limite des monstres, avec coût et effet par famille.
- `packages/lust/src/npc/lustActs.ts#LUST_ACTS` : actes de PNJ, prérequis, coûts et gains.
- `packages/lust/src/domination.ts#ACT_LABELS` et `apps/api/src/game/raid/dominationActs.ts#MASTER_DOMINATION_ACTS` : actes de domination de capture.
- `packages/content/src/sins.ts#SIN_SCENE_TAGS` : actes de scène et progression des Péchés.
- `apps/api/src/game/onboarding/heritage.ts#heritageBonuses` : huit héritages et leurs statistiques/affinités.
- `packages/domain/src/stats.ts#resolveEffectValue` : résolution des effets statistiques et règles de cumul.
- `docs/AUDIT-SKILLS-TALENTS.md` et `docs/SKILLS_AUDIT.md` : audits anciens des 175 entrées de talents/sorts ; leurs statuts doivent être revérifiés au HEAD actuel.

## Écarts certains repérés avant implémentation

- `pride.trunk.carriage` / Port de reine : le HEAD avait `featureFlag: sin-social` et aucun consommateur. Le lot actuel le relie aux calculs de présence sociale et de réputation effective ; les trois rangs, le Pardon et la sauvegarde sont testés.
- `gluttony.trunk.throat` / Gorge profonde : le HEAD annonçait des dégâts de gorge et une durée sans acte de combat correspondant. Le talent disponible agit maintenant sur la LUST orale des PNJ, avec une description alignée sur cet effet réel.
- Les talents généraux à `feature` et les talents des Péchés à `featureFlag` sont refusés à l’achat ; supprimer leurs placeholders requiert un consommateur métier vérifié.
- Les sorts des voies sont décrits une fois comme pouvoir et une fois comme sort exécutable ; leurs identifiants doivent rester identiques dans toute future matrice d’exécution.

## Suite de l’audit d’exécution

Pour chaque ligne : vérifier achat/apprentissage, rang actif, contexte/préparation, commande, consommateur de l’effet, journal de combat ou de ville, sauvegarde/restauration et test du résultat. Toute ligne sans cette preuve reste non certifiée. Les statuts IMPLEMENTED, PARTIAL, MISSING, PLACEHOLDER, BROKEN et BLOCKED seront renseignés dans cette matrice seulement après cette vérification.
