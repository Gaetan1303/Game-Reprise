# Audit Skills et Talents

## État initial

Base inspectée `0cc142e` (fusion de la PR 30). Le répertoire de travail contenait des changements d’images indépendants. Aucun `AGENTS.md` applicable trouvé. Les catalogues TypeScript, les commandes et les validations de sauvegarde font foi.

| Sources de conception | État au HEAD |
|---|---|
| `docs/classes.md`, `workflow/doc technique/CLASSES.md`, `voies.md`, `skill-balance.md` | Huit voies et préparation par contexte. Les 206 entrées, les rangs multiples par talent de voie et les respecs du document de tuning dépassent le catalogue et les commandes livrés. |
| `general_tree.md`, `docs/SKILLS_AUDIT.md`, `docs/PLAYER_CORE_REVIEW.md` | Les trois arbres sont présents. Les feature flags interdisent l’achat et l’activation des talents en attente. |
| `hybrid.md`, lore des Sang-Mêlés | Quatre hybridations calculées à partir des voies actives et de la maîtrise. Le catalogue cible étendu reste une proposition. |
| `Sin.md`, lore des pactes | Souillure, acquisition, rang actif, pardon et quelques consommateurs présents. Plusieurs branches et quêtes de couronnement restent derrière des feature flags. |
| `docs/UI_UX.md`, `docs/ARCHITECTURE.md`, `README.md`, `invasion-roadmap.md` | Composants DOM et commandes HTTP, simulations seedées, frontend statique. CI limitée à installation, typecheck, lint et Vitest. |

`CHANTIER-HEROS.md`, `AUDIT-HEROS.md`, `hero-data.json`, `GAMELOOP.md`, `GESTION.md`, `ONBOARDING.md` et `CITY.md` n’ont pas été trouvés. La compatibilité avec CHANTIER-HEROS s’appuie sur les contraintes de la mission. Les règles actuelles de cycle, prologue et ville sont dans `packages/sim/src/gameLoop.ts` et `apps/api/src/game/{systems,onboarding,world}`.

## Circuits et écarts

| Identifiants | Catalogue | Commandes au HEAD | DTO au HEAD | Consommateur métier | Persistance | Tests existants | État initial |
|---|---|---|---|---|---|---|---|
| `general.*`, 66 lignes détaillées dans [SKILLS_AUDIT.md](SKILLS_AUDIT.md) | `content/skills.ts` | `unlock-skill`, `upgrade-skill`, `equip-skill`, `unequip-skill` | `hero.skills` | Entretien, capacité de stockage, énergie et mana de nuit, Frappe Ombre, XP de capture | `player.skills`, `equippedSkillIds` | `skills.test.ts`, `gameState.test.ts` | 7 raccordés, 59 déclarés. L’écran affiche une liste et des clés techniques. |
| `blood.*` à `void.*`, `hybrid.*` | `content/soul.ts`, `soulSpells.ts`, `soulContexts.ts` | `soul-action` (apprendre, préparer, reconfigurer) | `hero.soul` | Combat, intervention en piège, ville, chantiers et Sanctuaire | `player.soul` (signatures, maîtrise, PS, acquis, préparations) | `soul.test.ts`, `balance.test.ts` | Catalogue exposé partiellement, coût et disponibilité recalculés dans l’interface. Aucun graphe de nœuds déclaré pour ces voies. |
| Sorts du grimoire classique | `content/spells.ts` | `purchase-spell`, `upgrade-spell`, `toggle-prepared-spell` | Boutique et quartiers | Raid et combat, y compris les sorts de Luxure | `knownSpellIds`, `preparedSpellIds`, `spellRanks` | `gameState.test.ts` | Raccordés via les lieux, absents de l’inventaire transversal. La boutique filtre les offres au noir. |
| Sept Péchés et croisements `cross.*` | `content/sins.ts` | `sin-learn`, pardon et services dédiés | `hero.sin` | LUST, atelier, Sieste, certains calculs PNJ | `player.sin` | Tests Péchés et LUST | Achat individuel dans la fiche avec formule de coût dupliquée. Les croisements sont absents de la fiche. |

Le calcul des statistiques effectives et les trois affinités sont déjà exposés par le serveur. Les affinités sont conservées en sauvegarde. Aucun consommateur d’affinité identifié dans la simulation inspectée. L’équipement dispose de son circuit actuel. Les jauges LUST et les systèmes de souveraineté n’ont pas de nouveau consommateur à ajouter à partir de la mission. L’accès aux effets reste soumis à leurs déclencheurs réels.

## Plan retenu

1. Rendre disponibles dans une projection de lecture les références de graphe, les conditions, les commandes et les effets vérifiés.
2. Construire les vues Skills et Talents dans la navigation de la fiche existante, avec les lieux historiques pour les opérations contextuelles.
3. Vérifier la réutilisation des commandes, la restauration, l’usage en jeu et le lancement isolé. Reporter les arbitrages sur les effets de tuning et les réinitialisations sans règle exécutable.

## Matrice par identifiant

Inventaire maximal des catalogues exécutables, offres du marché noir comprises. Le statut décrit les effets consommés au moment de la livraison. Les fichiers de la colonne Tests citent explicitement l’identifiant. Une mention peut vérifier le catalogue, une commande ou un effet. Une ligne sans mention peut être couverte par un test générique. Les 66 talents généraux disposent de coûts et de rangs détaillés dans [SKILLS_AUDIT.md](SKILLS_AUDIT.md). Les règles de niveau, de coût et le rang individuel sont projetés selon la sauvegarde.

| Groupe | Entrées | Fonctionnelles | Partielles | Déclarées | Sans mention explicite dans un test |
|---|---:|---:|---:|---:|---:|
| Talents généraux | 66 | 7 | 0 | 59 | 53 |
| Pouvoirs des voies et hybrides | 52 | 29 | 12 | 11 | 46 |
| Sorts classiques | 11 | 11 | 0 | 0 | 2 |
| Talents et croisements des Péchés | 46 | 7 | 1 | 38 | 34 |
| **Total** | **175** | **54** | **13** | **108** | **135** |

### Talents généraux

Catalogue `packages/content/src/skills.ts`. Persistance `player.skills` et préparation. Projection nouvelle `hero.progression`. Exposition initiale hero.skills.

| ID et nom | Arbre, branche et rang | Commande | Effet observé et consommateur | Tests | Statut |
|---|---|---|---|---|---|
| `general.management.iron-logistics` — Logistique de fer | Gestion · Tronc · Palier I · max. 3 | `unlock-skill`, `upgrade-skill`, équipement | Entretien quotidien | heroProgression.test.ts, hero-progression.spec.mjs, soul.test.ts, gameState.test.ts, skills.test.ts | Fonctionnel |
| `general.management.inventory-audit` — Inventaire rigoureux | Gestion · Tronc · Palier I · max. 3 | `unlock-skill`, `upgrade-skill`, équipement | Capacité de stockage | gameState.test.ts, skills.test.ts | Fonctionnel |
| `general.management.taskmaster` — Intendant du donjon | Gestion · Tronc · Palier I · max. 2 | `unlock-skill`, `upgrade-skill`, équipement | Énergie de fin de nuit | gameState.test.ts, skills.test.ts | Fonctionnel |
| `general.management.supply-planning` — Planification des stocks | Gestion · Logistique · Palier I · max. 3 | Acquisition et équipement refusés | — | heroProgression.test.ts, gameState.test.ts | Déclaré |
| `general.management.bulk-orders` — Achats groupés | Gestion · Logistique · Palier II · max. 3 | Acquisition et équipement refusés | — | heroProgression.test.ts | Déclaré |
| `general.management.reserve-protocol` — Réserves d’urgence | Gestion · Logistique · Palier III · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.efficient-routing` — Acheminement optimisé | Gestion · Logistique · Palier IV · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.logistics-master` — Maître logisticien | Gestion · Logistique · Palier V · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.duty-roster` — Répartition des tâches | Gestion · Commandement · Palier I · max. 3 | Acquisition et équipement refusés | — | gameState.test.ts | Déclaré |
| `general.management.specialist-training` — Formation des spécialistes | Gestion · Commandement · Palier II · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.shift-planning` — Gestion des rotations | Gestion · Commandement · Palier III · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.emergency-coordination` — Coordination d’urgence | Gestion · Commandement · Palier IV · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.domain-command` — Commandement du domaine | Gestion · Commandement · Palier V · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.research-method` — Méthode de recherche | Gestion · Recherche · Palier I · max. 3 | Acquisition et équipement refusés | — | gameState.test.ts | Déclaré |
| `general.management.resource-study` — Étude des ressources | Gestion · Recherche · Palier II · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.workshop-method` — Méthode d’atelier | Gestion · Recherche · Palier III · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.prototype-review` — Revue de prototype | Gestion · Recherche · Palier IV · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.innovation` — Maître de recherche | Gestion · Recherche · Palier V · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.learned-supply` — Approvisionnement savant | Gestion · Pont · Pont · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.coordinated-estate` — Intendance coordonnée | Gestion · Pont · Pont · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.shared-workshop` — Atelier collectif | Gestion · Pont · Pont · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.management.estate-governor` — Gouverneur du domaine | Gestion · Couronnement · Couronnement · max. 1 | Acquisition et équipement refusés | — | gameState.test.ts | Déclaré |
| `general.combat.mana-wellspring` — Source de Mana | Combat · Tronc · Palier I · max. 2 | `unlock-skill`, `upgrade-skill`, équipement | Mana de fin de nuit | gameState.test.ts, skills.test.ts | Fonctionnel |
| `general.combat.deep-focus` — Concentration profonde | Combat · Tronc · Palier I · max. 2 | `unlock-skill`, `upgrade-skill`, équipement | Énergie de fin de nuit | gameState.test.ts, skills.test.ts | Fonctionnel |
| `general.combat.weapon-mastery` — Maîtrise des armes | Combat · Tronc · Palier I · max. 3 | `unlock-skill`, `upgrade-skill`, équipement | Dégâts de Frappe Ombre | gameState.test.ts, skills.test.ts | Fonctionnel |
| `general.combat.tactical-accuracy` — Précision tactique | Combat · Intervention · Palier I · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.expose` — Ouverture | Combat · Intervention · Palier II · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.measured-strike` — Frappe mesurée | Combat · Intervention · Palier III · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.decisive-window` — Fenêtre décisive | Combat · Intervention · Palier IV · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.tactical-mastery` — Maîtrise tactique | Combat · Intervention · Palier V · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.cover` — Mise à couvert | Combat · Soutien · Palier I · max. 3 | Acquisition et équipement refusés | — | gameState.test.ts | Déclaré |
| `general.combat.rally` — Ralliement | Combat · Soutien · Palier II · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.counter-order` — Contre-ordre | Combat · Soutien · Palier III · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.coordinated-defense` — Défense coordonnée | Combat · Soutien · Palier IV · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.guardian-command` — Ordre de protection | Combat · Soutien · Palier V · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.initiative` — Anticipation | Combat · Concentration · Palier I · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.preparation` — Préparation tactique | Combat · Concentration · Palier II · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.arcane-economy` — Économie arcanique | Combat · Concentration · Palier III · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.battle-analysis` — Analyse de bataille | Combat · Concentration · Palier IV · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.ultimate-preparation` — Préparation supérieure | Combat · Concentration · Palier V · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.tactical-opening` — Ouverture tactique | Combat · Pont · Pont · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.calculated-cover` — Protection calculée | Combat · Pont · Pont · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.tactical-reserve` — Réserve tactique | Combat · Pont · Pont · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.combat.abyssal-strategist` — Stratège abyssal | Combat · Couronnement · Couronnement · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.hunters-instinct` — Instinct du chasseur | Exploration · Tronc · Palier I · max. 3 | `unlock-skill`, `upgrade-skill`, équipement | XP à la capture | gameState.test.ts, skills.test.ts | Fonctionnel |
| `general.exploration.local-knowledge` — Connaissance des lieux | Exploration · Tronc · Palier I · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.field-kit` — Équipement de terrain | Exploration · Tronc · Palier I · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.observe` — Observation | Exploration · Observation · Palier I · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.tracking` — Pistage | Exploration · Observation · Palier II · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.hazard-reading` — Lecture des dangers | Exploration · Observation · Palier III · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.field-research` — Étude de terrain | Exploration · Observation · Palier IV · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.cartographer` — Cartographe | Exploration · Observation · Palier V · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.endurance` — Endurance | Exploration · Mobilité · Palier I · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.orientation` — Orientation | Exploration · Mobilité · Palier II · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.safe-route` — Itinéraire prudent | Exploration · Mobilité · Palier III · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.expedition-planning` — Préparation d’expédition | Exploration · Mobilité · Palier IV · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.long-range` — Grande expédition | Exploration · Mobilité · Palier V · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.dialogue` — Art du dialogue | Exploration · Contacts · Palier I · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.contacts` — Contacts locaux | Exploration · Contacts · Palier II · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.negotiation` — Négociation | Exploration · Contacts · Palier III · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.diplomacy` — Diplomatie | Exploration · Contacts · Palier IV · max. 3 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.trusted-envoy` — Émissaire reconnu | Exploration · Contacts · Palier V · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.trail-network` — Réseau de pistes | Exploration · Pont · Pont · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.safe-passage` — Parcours sûr | Exploration · Pont · Pont · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.local-guide` — Guide local | Exploration · Pont · Pont · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |
| `general.exploration.realm-scout` — Éclaireur des royaumes | Exploration · Couronnement · Couronnement · max. 1 | Acquisition et équipement refusés | — | — | Déclaré |

### Pouvoirs des voies et hybrides

Catalogue `packages/content/src/soul.ts`. Persistance `player.soul`. Projection nouvelle `hero.progression`. Exposition initiale hero.soul.

| ID et nom | Arbre, branche et rang | Commande | Effet observé et consommateur | Tests | Statut |
|---|---|---|---|---|---|
| `blood.crimson-mark` — Marque écarlate | Sanguinaire · Palier I | `soul-action` apprentissage, préparation | Marque de vulnérabilité (raidSim et battleSim) | soul.test.ts, battleSim.test.ts | Fonctionnel |
| `blood.vital-transfer` — Transfert vital | Sanguinaire · Palier I | `soul-action` apprentissage, préparation | Soin · valeur de base 12 (raidSim et battleSim) | hero-progression.spec.mjs, soul.test.ts | Fonctionnel |
| `blood.blood-analysis` — Analyse sanguine | Sanguinaire · Palier II | `soul-action` apprentissage, préparation | Améliore les chances d’assimilation au Sanctuaire. | soul.test.ts | Fonctionnel |
| `blood.blood-fracture` — Fracture sanguine | Sanguinaire · Palier II | `soul-action` apprentissage, préparation | Dégâts · valeur de base 18 (raidSim et battleSim) | heroProgression.test.ts | Partiel |
| `blood.crimson-pact` — Pacte écarlate | Sanguinaire · Palier III | `soul-action` apprentissage, préparation | Partage des dégâts (raidSim et battleSim) | soul.test.ts | Fonctionnel |
| `blood.camazotz-heart` — Cœur de Camazotz | Sanguinaire · Palier V | — | — | — | Déclaré |
| `beasts.abyssal-roar` — Rugissement abyssal | Dominateur draconique · Palier I | `soul-action` apprentissage, préparation | Renforcement offensif (raidSim et battleSim) | — | Fonctionnel |
| `beasts.draconic-shell` — Carapace draconique | Dominateur draconique · Palier I | `soul-action` apprentissage, préparation | Protection (raidSim et battleSim) | — | Fonctionnel |
| `beasts.frost-breath` — Souffle de givre | Dominateur draconique · Palier II | `soul-action` apprentissage, préparation | Ralentissement (raidSim et battleSim) | — | Fonctionnel |
| `beasts.mineral-transmutation` — Transmutation minérale | Dominateur draconique · Palier II | — | — | — | Déclaré |
| `beasts.primordial-incubation` — Incubation primordiale | Dominateur draconique · Palier III | `soul-action` apprentissage, préparation | Ajoute 3 à l’attaque des monstres défenseurs en raid. | — | Partiel |
| `beasts.titan-awakening` — Éveil du Titan | Dominateur draconique · Palier V | — | — | — | Déclaré |
| `souls.spectral-echo` — Écho spectral | Nécromancien · Palier I | `soul-action` apprentissage, préparation | Invocation (raidSim et battleSim) | — | Fonctionnel |
| `souls.read-remnants` — Lecture des vestiges | Nécromancien · Palier I | Signature ou hybridation, puis préparation | Accorde des indices en résolvant une rencontre urbaine. | — | Fonctionnel |
| `souls.spirit-anchor` — Ancrage spirituel | Nécromancien · Palier II | `soul-action` apprentissage, préparation | Réduit la perte de cohérence lors d’une assimilation ratée. | — | Fonctionnel |
| `souls.dead-guardian` — Gardien des morts | Nécromancien · Palier II | `soul-action` apprentissage, préparation | Invocation (raidSim et battleSim) | — | Fonctionnel |
| `souls.soul-library` — Bibliothèque des âmes | Nécromancien · Palier III | `soul-action` apprentissage, préparation | Accorde des indices et de la maîtrise en améliorant la recherche. | — | Partiel |
| `souls.yggdrasil-legacy` — Héritage d'Yggdrasil | Nécromancien · Palier V | — | — | — | Déclaré |
| `mind.mental-mirage` — Mirage mental | Marionnettiste · Palier I | `soul-action` apprentissage, préparation | Réduction de la précision (raidSim et battleSim) | — | Fonctionnel |
| `mind.emotional-reading` — Lecture émotionnelle | Marionnettiste · Palier I | Signature ou hybridation, puis préparation | Réduit l’infamie en résolvant une rencontre urbaine. | — | Partiel |
| `mind.memory-scramble` — Brouillage mémoriel | Marionnettiste · Palier II | `soul-action` apprentissage, préparation | Réduit l’infamie en résolvant une rencontre urbaine. | — | Partiel |
| `mind.confusion` — Confusion | Marionnettiste · Palier II | `soul-action` apprentissage, préparation | Entrave (raidSim et battleSim) | — | Fonctionnel |
| `mind.collective-resonance` — Résonance collective | Marionnettiste · Palier III | `soul-action` apprentissage, préparation | Augmente la stabilité en résolvant une rencontre urbaine. | — | Partiel |
| `mind.oblivion-veil` — Voile d'Oubli | Marionnettiste · Palier V | — | — | — | Déclaré |
| `laws.binding-rune` — Rune d'entrave | Architecte runique · Palier I | `soul-action` apprentissage, préparation | Ralentissement (raidSim et battleSim) | — | Fonctionnel |
| `laws.rune-enhancement` — Renforcement runique | Architecte runique · Palier I | Signature ou hybridation, puis préparation | Renforce les pièges pendant le raid. | — | Fonctionnel |
| `laws.prohibition-seal` — Sceau d'interdiction | Architecte runique · Palier II | `soul-action` apprentissage, préparation | Entrave (raidSim et battleSim) | — | Partiel |
| `laws.dimensional-matrix` — Matrice dimensionnelle | Architecte runique · Palier II | — | — | — | Déclaré |
| `laws.seal-network` — Réseau de sceaux | Architecte runique · Palier III | `soul-action` apprentissage, préparation | Renforce les pièges si au moins deux salles ont un piège armé. | — | Fonctionnel |
| `laws.athanor-law` — Loi de l'Athanor | Architecte runique · Palier V | — | — | — | Déclaré |
| `shadows.shadow-step` — Pas d'ombre | Tisseur du Voile · Palier I | Signature ou hybridation, puis préparation | Réduit la durée d’une exploration urbaine. | — | Fonctionnel |
| `shadows.veil-strike` — Frappe du Voile | Tisseur du Voile · Palier I | `soul-action` apprentissage, préparation | Dégâts · valeur de base 14 (raidSim et battleSim) | — | Fonctionnel |
| `shadows.mirror-gaze` — Regard des miroirs | Tisseur du Voile · Palier II | `soul-action` apprentissage, préparation | Réduit la pression de recherche en explorant la ville. | — | Fonctionnel |
| `shadows.abyssal-concealment` — Dissimulation abyssale | Tisseur du Voile · Palier II | — | — | — | Déclaré |
| `shadows.shadow-network` — Réseau des Ombres | Tisseur du Voile · Palier III | `soul-action` apprentissage, préparation | Accorde un indice et de la maîtrise lors d’une infiltration. | — | Fonctionnel |
| `shadows.hydra-portal` — Portail d'Hydra | Tisseur du Voile · Palier V | — | — | — | Déclaré |
| `surface.kinetic-pulse` — Impulsion cinétique | Technomancien · Palier I | `soul-action` apprentissage, préparation | Dégâts · valeur de base 20 (raidSim et battleSim) | — | Fonctionnel |
| `surface.structural-diagnostics` — Diagnostic structurel | Technomancien · Palier I | Signature ou hybridation, puis préparation | Accorde des indices et de la maîtrise à la construction ou à l’amélioration. | — | Partiel |
| `surface.synthetic-interface` — Interface synthétique | Technomancien · Palier II | `soul-action` apprentissage, préparation | Récupère de l’énergie et donne de la maîtrise lors de la fabrication. | — | Partiel |
| `surface.aegis-jammer` — Brouilleur Aegis | Technomancien · Palier II | `soul-action` apprentissage, préparation | Affaiblissement (raidSim et battleSim) | — | Partiel |
| `surface.advanced-automation` — Automatisation avancée | Technomancien · Palier III | `soul-action` apprentissage, préparation | Donne des matériaux lors de la fabrication. | — | Partiel |
| `surface.ouroboros-nexus` — Nexus Ouroboros | Technomancien · Palier V | — | — | — | Déclaré |
| `void.void-silence` — Silence du Néant | Héritier du Vide · Palier I | `soul-action` apprentissage, préparation | Dissipation (raidSim et battleSim) | — | Fonctionnel |
| `void.existential-anchor` — Ancre existentielle | Héritier du Vide · Palier I | Signature ou hybridation, puis préparation | Protège la cohérence après un raid et lors d’une assimilation ratée. | — | Fonctionnel |
| `void.arcane-denial` — Déni arcanique | Héritier du Vide · Palier II | `soul-action` apprentissage, préparation | Dissipation (raidSim et battleSim) | — | Fonctionnel |
| `void.overload-pact` — Pacte de dépassement | Héritier du Vide · Palier II | `soul-action` apprentissage, préparation | Ouvre le rituel de surcharge temporaire au Sanctuaire. | — | Fonctionnel |
| `void.conceptual-rupture` — Rupture conceptuelle | Héritier du Vide · Palier III | `soul-action` apprentissage, préparation | Dégâts · valeur de base 16 (raidSim et battleSim) | — | Partiel |
| `void.primordial-paradox` — Paradoxe primordial | Héritier du Vide · Palier V | — | — | — | Déclaré |
| `hybrid.vital-seal` — Sceau vital | Hybridations · Architecte écarlate · Palier II | Signature ou hybridation, puis préparation | Soin · valeur de base 16 (raidSim et battleSim) | soul.test.ts | Fonctionnel |
| `hybrid.draconic-adaptation` — Adaptation draconique | Hybridations · Tyran draconique · Palier II | Signature ou hybridation, puis préparation | Protection (raidSim et battleSim) | — | Fonctionnel |
| `hybrid.passage` — Passage dimensionnel | Hybridations · Architecte dimensionnel · Palier II | Signature ou hybridation, puis préparation | Réduit la durée d’une exploration urbaine. | — | Fonctionnel |
| `hybrid.organic-implant` — Implant organique | Hybridations · Bio-Architecte · Palier II | Signature ou hybridation, puis préparation | Renforcement offensif (raidSim et battleSim) | — | Fonctionnel |

### Sorts classiques

Catalogue `packages/content/src/spells.ts`. Persistance `knownSpellIds`, `preparedSpellIds`, `spellRanks`. Projection nouvelle `hero.progression`. Exposition initiale boutique et quartiers.

| ID et nom | Arbre, branche et rang | Commande | Effet observé et consommateur | Tests | Statut |
|---|---|---|---|---|---|
| `ember-bolt` — Ember Bolt | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Dégâts · valeur de base 14, Puissance liée au rang · +0 % (raidSim et battleSim) | gameState.test.ts, battleSim.test.ts, raidSim.test.ts | Fonctionnel |
| `mending-light` — Mending Light | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Soin · valeur de base 10, Puissance liée au rang · +0 % (raidSim et battleSim) | gameState.test.ts, battleSim.test.ts, raidSim.test.ts | Fonctionnel |
| `siren-call` — Siren Call | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Luxure · valeur de base 22 (raidSim et battleSim) | gameState.test.ts, battleSim.test.ts, raidSim.test.ts | Fonctionnel |
| `spank` — Spank | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Luxure · valeur de base 18, Vol de mana · jusqu’à 3, Puissance liée au rang · +0 % (raidSim et battleSim) | gameState.test.ts, raidSim.test.ts | Fonctionnel |
| `lust-siphon` — Lust Siphon | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Luxure · valeur de base 28, Vol de mana · jusqu’à 3 (raidSim et battleSim) | — | Fonctionnel |
| `binding-word` — Binding Word | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Entrave (raidSim et battleSim) | gameState.test.ts, raidSim.test.ts | Fonctionnel |
| `war-chant` — War Chant | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Soutien (raidSim et battleSim) | gameState.test.ts | Fonctionnel |
| `frailty` — Frailty | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Affaiblissement (raidSim et battleSim) | gameState.test.ts | Fonctionnel |
| `jolt` — Jolt | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Dégâts · valeur de base 20 (raidSim et battleSim) | gameState.test.ts | Fonctionnel |
| `hypnosis` — Hypnosis | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Entrave (raidSim et battleSim) | heroProgression.test.ts, gameState.test.ts | Fonctionnel |
| `shatter` — Shatter | Grimoire classique · max. 3 | Boutique selon offre, amélioration, préparation | Affaiblissement (raidSim et battleSim) | — | Fonctionnel |

### Talents et croisements des Péchés

Catalogue `packages/content/src/sins.ts`. Persistance `player.sin`. Projection nouvelle `hero.progression`. Exposition initiale hero.sin.

| ID et nom | Arbre, branche et rang | Commande | Effet observé et consommateur | Tests | Statut |
|---|---|---|---|---|---|
| `lust.trunk.appetite` — Appétit sans fond | Luxure · Tronc · Palier 1 · max. 3 | `sin-learn` | Puissance des sorts de Luxure (commands/raid) | heroProgression.test.ts, sins.test.ts, sins.test.ts | Fonctionnel |
| `lust.hands.fingers` — Doigts experts | Luxure · Doigts experts · Palier 2 · max. 3 | `sin-learn` | Luxure appliquée en combat (commands/sins) | sins.test.ts, sins.test.ts | Fonctionnel |
| `lust.hands.edge` — Bord | Luxure · Doigts experts · Palier 3 · max. 3 | `sin-learn` | Luxure différée en combat (commands/sins) | sins.test.ts, sins.test.ts | Fonctionnel |
| `lust.mold.flesh-mold` — Moule charnel | Luxure · Moule charnel · Palier 2 · max. 3 | `sin-learn` | Qualité de fabrication (commands/sins) | sins.test.ts, sins.test.ts | Fonctionnel |
| `lust.mold.living-onahole` — Onahole vivante | Luxure · Moule charnel · Palier 3 · max. 3 | `sin-learn` | Nombre d’utilisations de l’objet (commands/sins) | sins.test.ts, sins.test.ts | Fonctionnel |
| `lust.crown.flesh-crown` — Époux de la Chair | Luxure · Couronnement · Palier 4 · max. 1 | `sin-learn` refusé | — | sins.test.ts | Déclaré |
| `gluttony.trunk.throat` — Gorge profonde | Gourmandise · Tronc · Palier 1 · max. 3 | `sin-learn` refusé | — | sins.test.ts | Déclaré |
| `gluttony.milk.lactation` — Lactation | Gourmandise · Lactation · Palier 2 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `gluttony.milk.fountain` — Fontaine | Gourmandise · Lactation · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `gluttony.absorb.devour` — Dévoration | Gourmandise · Dévoration · Palier 2 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `gluttony.absorb.bottomless` — Estomac sans fond | Gourmandise · Dévoration · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `gluttony.crown.mother` — Mère nourricière | Gourmandise · Couronnement · Palier 4 · max. 1 | `sin-learn` refusé | — | — | Déclaré |
| `greed.trunk.price` — Prix du corps | Avarice · Tronc · Palier 1 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `greed.lease.lease` — Bail | Avarice · Bail · Palier 2 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `greed.lease.usury` — Usure | Avarice · Bail · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `greed.market.trophy` — Trophée | Avarice · Trophée · Palier 2 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `greed.market.auction` — Enchère | Avarice · Trophée · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `greed.crown.banker` — Banquier de chair | Avarice · Couronnement · Palier 4 · max. 1 | `sin-learn` refusé | — | — | Déclaré |
| `pride.trunk.carriage` — Port de reine | Orgueil · Tronc · Palier 1 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `pride.stage.stage` — Scène | Orgueil · Scène · Palier 2 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `pride.stage.audience` — Public | Orgueil · Scène · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `pride.voice.voice` — Voix | Orgueil · Voix · Palier 2 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `pride.voice.choir` — Chœur | Orgueil · Voix · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `pride.crown.idol` — Idole du Trône | Orgueil · Couronnement · Palier 4 · max. 1 | `sin-learn` refusé | — | — | Déclaré |
| `envy.trunk.gaze` — Regard jaloux | Envie · Tronc · Palier 1 · max. 3 | `sin-learn` | Condition d’accès au Geass. Révélation de traits absente. | heroProgression.test.ts, npc.test.ts, sins.test.ts | Partiel |
| `envy.copy.copy` — Copie | Envie · Copie · Palier 2 · max. 3 | `sin-learn` refusé | — | heroProgression.test.ts | Déclaré |
| `envy.copy.voracious` — Vorace | Envie · Copie · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `envy.mirror.borrow` — Emprunt | Envie · Emprunt · Palier 2 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `envy.mirror.infiltration` — Infiltration | Envie · Emprunt · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `envy.crown.usurper` — Usurpateur | Envie · Couronnement · Palier 4 · max. 1 | `sin-learn` refusé | — | — | Déclaré |
| `wrath.trunk.heavy-hand` — Main lourde | Colère · Tronc · Palier 1 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `wrath.correct.correction` — Correction | Colère · Correction · Palier 2 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `wrath.correct.mark` — Marque | Colère · Correction · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `wrath.break.break` — Bris | Colère · Bris · Palier 2 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `wrath.break.carnal-rage` — Rage charnelle | Colère · Bris · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `wrath.crown.executioner` — Bourreau | Colère · Couronnement · Palier 4 · max. 1 | `sin-learn` refusé | — | — | Déclaré |
| `sloth.trunk.abandon` — Abandon | Paresse · Tronc · Palier 1 · max. 3 | `sin-learn` | Cohérence à la résolution de journée (sins/engine) | sins.test.ts, sins.test.ts | Fonctionnel |
| `sloth.delegate.delegate` — Délégation | Paresse · Délégation · Palier 2 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `sloth.delegate.routine` — Routine | Paresse · Délégation · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `sloth.rest.nap` — Sieste | Paresse · Sieste · Palier 2 · max. 3 | `sin-learn` | Cohérence par la Sieste (world/activities, sins/engine) | sins.test.ts, sins.test.ts | Fonctionnel |
| `sloth.rest.automatism` — Automatisme | Paresse · Sieste · Palier 3 · max. 3 | `sin-learn` refusé | — | — | Déclaré |
| `sloth.crown.silk` — Couche de soie | Paresse · Couronnement · Palier 4 · max. 1 | `sin-learn` refusé | — | — | Déclaré |
| `cross.flesh-and-voice` — Chair et Voix | Croisements | `sin-learn` refusé | — | sins.test.ts | Déclaré |
| `cross.milk-and-price` — Traite et Prix | Croisements | `sin-learn` refusé | — | — | Déclaré |
| `cross.copy-and-whip` — Copie et Fouet | Croisements | `sin-learn` refusé | — | — | Déclaré |
| `cross.rest-and-crown` — Repos et Couronne | Croisements | `sin-learn` refusé | — | — | Déclaré |
