# Matrice mécanique P0 — Commande LUST et Pêchés

Base et HEAD local au début du chantier : `371ce53`. Aucun écart entre cette base et HEAD local. Source des valeurs : `packages/content/src/sins.ts`, `packages/content/src/spells.ts`, `packages/content/src/soulSpells.ts`, et `workflow/doc technique/Sin.md`. Les anciens IDs restent conservés. Une ligne « partiel » décrit précisément le périmètre disponible.

## Règles communes

Rangs I–III : achat 1/0/1 PG. Palier I = 10 Souillure, niveau 2 ; II = 25, niveau 6 ; III = 45, niveau 10 ; IV = 70, niveau 16 et quête IV. Tronc N1 requis pour une branche ; précédent N1 pour son second nœud. Les couronnements restent verrouillés. Les croisements exigent deux paliers III atteints et coûtent 2 PG. Les coûts d'action proviennent de Sin.md ; lorsqu'ils ne sont pas raccordés ils restent des références de conception.

C = combat, P = piège, V = ville, A = exploration, D = domaine, S = service/rituel. Il n'existe aucun talent de type réaction dans les 42 entrées effectives.

## Talents (42)

| ID | Palier / rangs | Type / contexte | Cible / prérequis supplémentaire | Coût d'action | Axe de catalogue N1/N2/N3 | Durée | État, effet et preuve |
|---|---|---|---|---|---|---|---|
| `lust.trunk.appetite` | 1/3 | passive C, S | — | — | lustMagnitudePercent 10/15/20 | Immédiat | **Partiel** — Magnitude des sorts, raid et ville ; autres sources prévues à préciser. Test : gameState, urban/combat. |
| `lust.hands.fingers` | 2/3 | active C, P | cible valide | 2COH | lustDamage 12/16/20 | Immédiat | **Partiel** — Acte existant en combat de raid ; contexte piège et autres cibles à arbitrer. Test : sins, battleSim (existant). |
| `lust.hands.edge` | 3/3 | active C | cible sous effet | 2COH | lustDefer 8/12/16 | 1 tour | **Partiel** — Report de jauge existant au tour suivant ; les effets spécifiques au seuil ne sont pas démontrés. Test : sins (existant). |
| `lust.mold.flesh-mold` | 2/3 | knowledge S | captive, atelier | 1E,2MAT,60min | moldQualityBonus 5/10/15 | Persistant | **Partiel** — Commande de fabrication existante, qualité selon rang. Contraintes d'accès à auditer. Test : sins (existant). |
| `lust.mold.living-onahole` | 3/3 | ritual S | moule, signature compatible | 2E,3MAT,120min | onaholeUses 3/6/9 | 3/6/9 usages | **Partiel** — Registre d'objets et compteur d'utilisations existants. Compatibilité de signature à auditer. Test : sins (existant). |
| `lust.crown.flesh-crown` | 4/1 | passive D, S | couronnement | — | onaholeSlots 2/2/2 | Cycle non défini | **Règle manquante** — Quête IV, emplacement et cycle passif à définir. Test : —. |
| `gluttony.trunk.throat` | 1/3 | passive C | — | — | throatDamagePercent 10/15/20 | +1T prévu | **À brancher** — Pas d'attaque de gorge typée dans le moteur ni de durée de base. Test : —. |
| `gluttony.milk.lactation` | 2/3 | knowledge D, S | cible femelle adulte | 1E,1MAT,60min | milkYield 2/3/4 | Service 60 min | **À brancher** — Pas de service de production correspondant. Test : —. |
| `gluttony.milk.fountain` | 3/3 | passive S | traite active | — | milkYieldPercent 15/25/35 | +1T prévu | **À brancher** — Production et buff d'endurance non raccordés. Test : —. |
| `gluttony.absorb.devour` | 2/3 | active C | cible sous effet | 3COH | lustDrain 10/14/18 | Immédiat | **À brancher** — Drain et soin allié déclarés, commande et conditions de cible à définir. Test : —. |
| `gluttony.absorb.bottomless` | 3/3 | passive C | — | — | lustCapBonus 10/15/20 | Combat | **Règle manquante** — Il faut concilier plafond de jauge et seuil de capture indépendant de 100. Test : —. |
| `gluttony.crown.mother` | 4/1 | passive D | couronnement, salle dédiée | — | dailyMilk 2/2/2 | Journalier | **Règle manquante** — Service, salle dédiée et quête IV absents. Test : —. |
| `greed.trunk.price` | 1/3 | passive V, D | — | — | sceneGoldPercent 10/15/20 | Par scène | **Règle manquante** — Aucune recette monétaire des scènes identifiée dans characterTraining. Test : —. |
| `greed.lease.lease` | 2/3 | knowledge V | captive, contrat | 2E,60min | leaseDays 3/3/3 | 3 jours | **Règle manquante** — Registre déclaré, contrat et revenu fixe sans montant exécutable. Test : —. |
| `greed.lease.usury` | 3/3 | passive D | bail actif | — | leaseBonusPercent 5/8/10 | Journalier | **À brancher** — Dépend du cycle de bail et de son revenu. Test : —. |
| `greed.market.trophy` | 2/3 | knowledge D | emplacement | — | trophySlots 5/5/5 | Persistant | **Règle manquante** — Collection et caractéristique exacte du domaine non définies. Test : —. |
| `greed.market.auction` | 3/3 | active V | marché ouvert | 3COH,60min | auctionPremiumPercent 10/20/30 | 60 min | **À brancher** — Marché existant ; aucun flux d'enchère correspondant. Test : —. |
| `greed.crown.banker` | 4/1 | passive V, D | couronnement | — | concurrentContracts 1/1/1 | Selon contrats | **Règle manquante** — Baux, enchère et quête IV non raccordés. Test : —. |
| `pride.trunk.carriage` | 1/3 | passive V, A | — | — | presenceReputationPoints 5/8/12 | Tant qu'actif | **Règle manquante** — Présence sans métrique consommée ; règle de réputation effective à définir. Test : —. |
| `pride.stage.stage` | 2/3 | active V | lieu public | 2COH,60min | reputationGain 4/6/8 | 60 min | **À brancher** — Action sociale publique distincte sans chemin d'exécution correspondant. Test : —. |
| `pride.stage.audience` | 3/3 | passive V | scène active | — | witnessBonusPercent 10/15/20 | Par scène | **À brancher** — Dépend du service de scène publique. Test : —. |
| `pride.voice.voice` | 2/3 | active V, A | cible valide | 3COH | hypnosisChance 55/65/75 | 2T selon Sin.md | **Partiel** — Une commande d'hypnose indépendante existe ; rang Voix et sa chance propre ne sont pas raccordés. Test : npc/hypnosis (existant, hors talent). |
| `pride.voice.choir` | 3/3 | active V, A | voix N2 | 5COH | hypnosisTargets 2/2/3 | 2T selon Sin.md | **À brancher** — Commande multi-cible absente. Test : —. |
| `pride.crown.idol` | 4/1 | passive V, C | couronnement | — | choirTargets 3/3/3 | Selon Chœur | **Règle manquante** — Chœur et quête IV absents, combat multi-cible à définir. Test : —. |
| `envy.trunk.gaze` | 1/3 | knowledge V, A | cible analysable | 1E,1H | revealedTraits 1/2/3 | Persistant | **Partiel** — Ouverture conditionnelle du Geass existante ; analyse des traits et coûts par rang absents. Test : npc/npc, sins (existant). |
| `envy.copy.copy` | 2/3 | active C | trait révélé | 3COH | copyTier 1/2/3 | 2T | **Règle manquante** — Registre de traits passifs copiables et leur effet non défini. Test : —. |
| `envy.copy.voracious` | 3/3 | passive C | copie N2 | — | concurrentCopies 2/2/2 | Selon copie | **À brancher** — Dépend du registre de copies. Test : —. |
| `envy.mirror.borrow` | 2/3 | ritual S | copie active | 2E,2MAT,120min | fixedCopyDays 1/1/1 | 1 jour | **À brancher** — Dépend du registre de copies et du rituel. Test : —. |
| `envy.mirror.infiltration` | 3/3 | ritual S | selon catalogue actuel | selon contrat actuel | infiltrationDiscount 10/15/20 | Action | **Partiel** — Le bonus de rang est lu par la chaîne PNJ, mais le talent dépend d'Emprunt verrouillé ; ancien Sin.md décrit un autre ID. Test : npc/npc (existant, rang injecté à vérifier). |
| `envy.crown.usurper` | 4/1 | passive C, S | couronnement | — | copyMaxTier 3/3/3 | Après rencontre | **Règle manquante** — Copie persistante et quête IV absentes. Test : —. |
| `wrath.trunk.heavy-hand` | 1/3 | passive C | — | — | restrainedDamagePercent 8/12/16 | Par frappe | **Implémenté** — Bonus PV du héros conditionné aux statuts actifs de sa cible en combat. Test : urban/combat. |
| `wrath.correct.correction` | 2/3 | active C, P | cible valide | 2COH | correctionDamage 10/14/18 | 2 activations du héros | **Implémenté** — Dégâts PV, affaiblissement CTRL −8 pp, activation et coût réels. Combat et piège. Test : gameState, urban/combat, E2E lust-combat. |
| `wrath.correct.mark` | 3/3 | passive C | correction N1 | — | markPenalty 5/5/5 | 2 activations du héros | **Implémenté** — Application sur Correction en combat, CTRL −5 pp et PV subis +5 %, sans empilement du même statut. Test : urban/combat. |
| `wrath.break.break` | 2/3 | active C | cible protégée | 3COH | resistanceBreak 10/15/20 | 2 activations du héros | **Partiel** — Choix de la résistance positive en combat, baisse réelle, coût et expiration. La barrière ennemie n'a pas de représentation branchée. Test : urban/combat. |
| `wrath.break.carnal-rage` | 3/3 | passive C | — | — | lustRagePercent 5/5/5 | Par frappe | **Implémenté** — Bonus PV du héros proportionnel au seuil de jauge, borné à 20 %. Test : urban/combat. |
| `wrath.crown.executioner` | 4/1 | passive C | couronnement | — | correctionTargets 2/2/2 | Selon Correction | **Règle manquante** — Quête IV et choix de deux cibles ennemies absents. Test : —. |
| `sloth.trunk.abandon` | 1/3 | passive S | — | — | coherenceRecovery 2/3/4 | Journalier | **Déjà fonctionnel** — Récupération de cohérence distincte en fin de cycle par rang actif. Test : sins (existant). |
| `sloth.delegate.delegate` | 2/3 | knowledge D | captive, salle | 1E,1MAT,60min | delegateSlots 1/1/1 | Persistant | **Règle manquante** — Pas de registre des services automatiques délégables par emplacement. Test : —. |
| `sloth.delegate.routine` | 3/3 | passive D | délégation N1 | — | delegateYield 1/2/3 | Journalier | **À brancher** — Dépend du service délégué et de son rendement. Test : —. |
| `sloth.rest.nap` | 2/3 | active S | hors rencontre | — | coherenceRestored 8/12/16 | 60 min | **Déjà fonctionnel** — Action de repos, coût temporel, cohérence plafonnée, y compris à 0. Test : sins, world (existant). |
| `sloth.rest.automatism` | 3/3 | passive D | routine N2 | — | serviceCostReduction 10/15/20 | Par service | **Règle manquante** — Unités des coûts de service en domaine non généralisées ; dépendance Routine N2 non raccordée. Test : —. |
| `sloth.crown.silk` | 4/1 | passive D | couronnement | — | autonomousDays 1/1/1 | 1 jour | **Règle manquante** — Cycle délégué et quête IV absents. Test : —. |

## Croisements (4)

| ID | Conditions | Coût | Durée et état | Test |
|---|---|---|---|---|
| `cross.flesh-and-voice` | Luxure III + Orgueil III | 2 PG | Règle manquante : dépend du service et du statut de cible correspondant. | Test d'achat verrouillé existant, aucun test d'effet. |
| `cross.milk-and-price` | Gourmandise III + Avarice III | 2 PG | À brancher : dépend de deux services absents et du tarif de scène. | Test d'achat verrouillé existant, aucun test d'effet. |
| `cross.copy-and-whip` | Envie III + Colère III | 2 PG | À brancher : Marque existe, registre de copie absent. | Test d'achat verrouillé existant, aucun test d'effet. |
| `cross.rest-and-crown` | Paresse III + Orgueil III | 2 PG | À brancher : Sieste existe, délégation et cible compatible absentes. | Test d'achat verrouillé existant, aucun test d'effet. |

## Grimoire classique (11 entrées)

Chaque sort classique a trois rangs : magnitude de base +0/+25/+50 %, amélioration à 250 or par rang. Tous les sorts exigent acquisition, préparation, mana, fenêtre d'action et recharge. Cibles offensives : adversaire ; soin/buff : allié vivant. Le moteur de raid est inchangé pour les pouvoirs déjà raccordés ; le combat urbain consomme maintenant le bonus du rang du sort et les modificateurs de combat actifs. Les sorts LUST utilisent leur résistance et le plafond du moteur ; le retour joueur mesure les variations réelles et le vol de mana effectif. Un sort de contrôle résisté ne se transforme pas en dégâts PV ni en variation de jauge.

| ID | Niveau | Coût PM / recharge ticks | Effet de base / durée ticks | État et test |
|---|---:|---|---|---|
| `ember-bolt` | 1 | 1 / 2 | damage 14 / 0 | Fonctionnel via RaidSim/BattleSim ; battleSim, gameState (existant) |
| `mending-light` | 1 | 1 / 4 | heal 10 / 0 | Fonctionnel via RaidSim/BattleSim ; battleSim, gameState (existant) |
| `siren-call` | 2 | 1 / 3 | lust 22 / 0 | Fonctionnel via RaidSim/BattleSim ; gameState et urban/combat (résistance, rang, rejeu) |
| `spank` | 1 | 1 / 4 | lust 18 / 0 ; vol mana max 3 ; magnitude LUST ×2 si cible à 0 PM au lancement | Fonctionnel via RaidSim/BattleSim ; gameState (vol de mana et cible à 0 PM) et chemin de résistance commun testé |
| `lust-siphon` | 4 | 2 / 5 | lust 28 / 0 ; vol mana max 3 | Chemin commun RaidSim/BattleSim ; pas de recette propre à cet ID ajoutée |
| `binding-word` | 3 | 1 / 4 | control 1 / 2 | Fonctionnel via RaidSim/BattleSim ; battleSim, gameState (existant) |
| `war-chant` | 3 | 1 / 4 | buff 4 / 3 | Fonctionnel via RaidSim/BattleSim ; battleSim, gameState (existant) |
| `frailty` | 4 | 1 / 4 | debuff 0.5 / 3 | Fonctionnel via RaidSim/BattleSim ; battleSim, gameState (existant) |
| `jolt` | 2 | 2 / 3 | damage 20 / 0 | Fonctionnel via RaidSim/BattleSim ; battleSim, gameState (existant) |
| `hypnosis` | 3 | 2 / 5 | control 1 / 3 | Fonctionnel via RaidSim/BattleSim ; battleSim, gameState (existant) |
| `shatter` | 4 | 2 / 4 | debuff 0.65 / 3 | Fonctionnel via RaidSim/BattleSim ; battleSim, gameState (existant) |

## Pouvoirs d'âme du grimoire (22)

Ils conservent leurs rangs d'acquisition et prérequis de voie (catalogue `soul.ts`), préparation/signature et coûts définis dans `soulSpells.ts`. Une invocation ou un lien multi-allié demeure exclu du combat urbain. Les effets de cible spécifiques existants restent exécutés par `soulCombat.ts`. Les sorts de dégâts profitent des modificateurs PV dans les combats C ; les sorts CTRL consultent la résistance effective. Les entrées ne constituent pas de nouvelles récompenses de progression.

| ID | Coût PM / recharge | Effet / durée | État et test |
|---|---|---|---|
| `blood.crimson-mark` | 1 / 3 | debuff 0.15 / 2 (marked) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `blood.vital-transfer` | 1 / 4 | heal 12 / 0 | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `blood.crimson-pact` | 2 / 5 | buff 0.35 / 3 (linked) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `void.conceptual-rupture` | 3 / 5 | damage 16 / 0 | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `blood.blood-fracture` | 2 / 4 | damage 18 / 0 | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `beasts.abyssal-roar` | 1 / 4 | buff 0.2 / 2 (roar) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `beasts.draconic-shell` | 1 / 4 | buff 4 / 2 (shell) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `beasts.frost-breath` | 2 / 4 | control 1 / 2 (slow) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `souls.spectral-echo` | 2 / 5 | buff 6 / 2 (summon) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `souls.dead-guardian` | 2 / 5 | buff 10 / 3 (summon) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `mind.mental-mirage` | 1 / 3 | debuff 0.2 / 2 (mirage) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `mind.confusion` | 2 / 4 | control 1 / 1 | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `laws.binding-rune` | 1 / 4 | control 1 / 2 (slow) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `laws.prohibition-seal` | 2 / 5 | control 1 / 2 | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `shadows.veil-strike` | 1 / 3 | damage 14 / 0 | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `surface.kinetic-pulse` | 2 / 3 | damage 20 / 0 | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `surface.aegis-jammer` | 2 / 4 | debuff 0.35 / 2 | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `void.void-silence` | 2 / 5 | debuff 1 / 0 (dispel) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `hybrid.vital-seal` | 2 / 4 | heal 16 / 0 | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `hybrid.draconic-adaptation` | 2 / 4 | buff 6 / 3 (shell) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `hybrid.organic-implant` | 2 / 4 | buff 0.35 / 3 (roar) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |
| `void.arcane-denial` | 2 / 5 | debuff 2 / 0 (dispel) | Fonctionnel dans son contexte préparé ; tests soul/soul, soul/preparation, battleSim existants (pas de recette individuelle ajoutée). |

## Attaques et commandes

| ID / action | Cible / coût / prérequis | Effet / durée | État et tests |
|---|---|---|---|
| shadow-strike / urban-action:attack | adversaire vivant, activation du héros, 1 énergie | PV selon statistiques, résistance et passifs actifs en combat | Implémenté ; urban/combat (avant-après, rangs, rejeu) |
| sin-lust-act:correction / urban-action:correction | cible exacte, talent actif, 2 cohérence | PV + CTRL −8 pp, Marque si active en combat, 2 tours héros | Implémenté ; gameState, urban/combat et E2E lust-combat |
| sin-lust-act:break / urban-action:break | cible exacte protégée, talent actif, choix de résistance, 3 cohérence | résistance choisie −10/15/20 pp, 2 tours héros | Partiel : voie résistance livrée ; barrière ennemie sans chemin identifié ; tests urban/combat |
| sin-lust-act:fingers / edge | talent actif, cible et activation de raid, 2 cohérence | jauge ou report de jauge ; retour joueur mesuré | Existant, partiel selon contexte ; tests sins |
| battle-command:attack / magic / special / lust / limit | monstre actif et cible ; mana et jauge selon MONSTER_COMMAND_FAMILIES | moteur de tour, PV/CTRL/jauge selon action ; pas de PV au héros | Fonctionnel selon les règles actuelles ; battleSim, gameState ; aucune modification des coûts ni du gain Limit Break |
| urban-action:command / end-turn / flee | activation, cible compagnon ; fenêtre d'action | ordre de combat ou transition, sans HP du Lord | Existant ; urban/combat |

## Intégration et arbitrages

Les statuts Colère sont sauvegardés avec le compteur de tours du héros, rafraîchis au lieu d'être dupliqués, et transmis durant le passage piège → monstre. Les reçus des actions combat conservent le résultat métier et le combinent avec le DTO actuel sans réexécuter la commande. Les anciens reçus restent lus. Les compétences actives sont affichées dans les contrôles existants. Les retours de combat affichent les variations et résistances sans animation de compétence.

La recette locale couvre également le blocage des actions indisponibles en ville, le refus temporel d'une aventure sans mutation, le nouveau cas Spank à 0 PM et la découverte d'une identité PNJ générique à partir d'un dossier ajouté pendant la partie. Les identités génériques ont un emplacement dans les rues et un service de conversation. Leur rôle spécialisé reste à définir.

À arbitrer : définition des traits copiables et leur effet chiffré, métrique de Présence et usage de réputation effective, systèmes de production/contrats/délégation, représentation d'une barrière ennemie et des cibles multi-ennemis, conditions de jauge séparées du seuil de capture, toutes les quêtes de palier IV. Le catalogue est la source actuelle ; le document Sin.md ancien mentionne envy.mirror.mirror alors que le code courant possède envy.mirror.infiltration. Aucun nouveau gain PG/PS ni modification des coûts d'acquisition. La récompense existante de Souillure correction (+2, plafond global) est raccordée à l'acte réussi avec un identifiant par combat/activation.

