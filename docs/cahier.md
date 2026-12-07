# Cahier des charges — Game-Reprise
 
**Type :** JRPG tactique / gestion de donjon, solo, hors ligne  
**Destination :** usage personnel ; Windows PC en première cible proposée  

---

## Table des matières

1. [Synopsis et vision](#1-synopsis-et-vision)
2. [Glossaire technique](#2-glossaire-technique)
3. [Spécifications fonctionnelles — User Stories](#3-spécifications-fonctionnelles--user-stories)
4. [Architecture technique](#4-architecture-technique)
5. [Sécurité et performance](#5-sécurité-et-performance)
6. [Architecture API — Endpoints](#6-architecture-api--endpoints)
7. [Annexes — recette, arbitrages et évolutions](#7-annexes--recette-arbitrages-et-évolutions)

## 1. Synopsis et vision

### Contexte et concept

Game-Reprise est une reprise jouable inspirée de Dungeon Lord: A New Beginning. Le joueur incarne un maître de donjon, Loki par défaut, qui développe Helliyard, organise ses défenses, gère ses ressources et ses personnages, puis affronte les invasions de raiders. Le joueur est un intervenant tactique, pas un combattant doté de points de vie. Le jeu associe gestion, progression JRPG, combat au tour par tour et narration à embranchements.

L'ambition est de construire un jeu extensible dont les systèmes s'alimentent mutuellement : les décisions du jour changent les combats de la nuit ; leurs conséquences changent les ressources, les personnages et les possibilités narratives du lendemain. Le projet reste destiné à un usage personnel, sans compte distant ni service obligatoire. Le contenu mature est traité comme une couche de contenu distincte des règles du moteur ; aucun scénario explicite n'est défini dans ce cahier des charges. Les personnages impliqués dans du contenu adulte doivent être des adultes fictifs ; les interactions intimes, si présentes, sont consensuelles et facultatives. Les combats, captures et relations narratives restent des systèmes distincts.

### Personas (profils de jeu, non personnes différentes)

| Profil | Objectif | Frustration à éviter | Réponse produit |
|---|---|---|---|
| Gestionnaire | Optimiser revenus, salles, entretien | Dépenses opaques, microgestion | Tableau de bord, prévisions, bilan |
| Tacticien JRPG | Composer une équipe et choisir ses actions | Tours incompréhensibles, ciblage arbitraire | Initiative, statuts, journal, prévisions |
| Joueur narratif | Découvrir des personnages et conséquences | Répétition, histoire sans impact | Chapitres, quêtes, flags, dialogues |
| Joueur-développeur | Ajouter du contenu et rejouer des cas | Régressions, dépendances lourdes | Catalogues, seeds, tests, sauvegardes versionnées |

### Mission et piliers

- **Lisibilité :** toute action annonce son coût, sa disponibilité et son résultat.
- **Profondeur :** la préparation modifie les choix tactiques ; aucun système ne doit être purement décoratif.
- **Progression :** des objectifs courts (une salle), moyens (une invasion), longs (un chapitre).
- **Narration :** les choix et résultats modifient des flags et ouvrent des possibilités, sans bloquer la boucle principale par accident.
- **Extensibilité :** règles testables, données séparées, compatibilité des sauvegardes et contenu additionnel.
- **Autonomie :** une version locale lançable sans terminal ni connexion Internet.

### Boucles de gameplay

```mermaid
flowchart TD
  A[Gestion du jour] --> B[Préparation des défenses]
  B --> C[Fin de journée et économie]
  C --> D[Invasion nocturne]
  D --> E[Bilan et conséquences]
  E --> F[Progression et événements narratifs]
  F --> A
  D --> G[Rencontres : pièges, combats, couloirs]
  G --> D
  A --> H[Ville, équipement, entraînement]
  H --> B
```

| Boucle | Fréquence | Entrées / décision | Sorties / réinvestissement |
|---|---|---|---|
| Économie | Jour | Affectations, dépenses, entretien | Gold, capacité de construction |
| Construction | Jour | Ordre des salles, pièges, monstres | Défense, nouvelles stratégies |
| Combat | Activation / round | Cible, sort, attaque, ordre, passage | PV, statuts, issue, consommation |
| Invasion | Nuit | Intervention et progression des raiders | Bilan, XP, gains/pertes |
| Héros | Plusieurs jours | Classe, stats, compétences, sorts | Nouvelles options tactiques |
| Équipe | Jour / nuit | Recrutement, équipement, récupération | Alliés, synergies, disponibilité |
| Exploration / ville | Jour | Achats, services, rencontres | Objets, opportunités, informations |
| Histoire | Chapitre | Quêtes, choix, conditions | Flags, événements, objectifs, déblocages |
| Collection / contenu | Long terme | Découverte, composition, progression | Bestiaire, journal, variantes |

### Phases de développement

| Phase | Périmètre | Porte de validation |
|---|---|---|
| MVP — Consolidation | Boucle jour/nuit, combat actuel, gestion, sauvegarde, UX | Une partie de plusieurs jours sans blocage ; tests critiques verts |
| Phase 2 — Alpha desktop | Exécutable Windows, sauvegardes locales, paramètres, distribution privée | Installation ou lancement portable sur PC propre, hors ligne |
| Phase 3 — RPG approfondi | Groupes de raiders, ciblage, inventaire et équipement, équilibrage | Rencontres multi-acteurs testées ; économie viable |
| Phase 4 — Narration | Chapitres, quêtes, dialogues, conséquences, événements | Un chapitre complet avec deux branches testées |
| Phase 5 — Extension | Contenu additionnel, outils de debug, packs, optimisation | Ajout de contenu sans changement des règles centrales |

Les phases sont proposées, non calendaires. La narration peut être prototypée dès le MVP via un événement simple ; le scénario final n'est pas encore spécifié.

## 2. Glossaire technique

| Terme | Définition |
|---|---|
| Game loop | Cycle répétable de décisions, résolution, feedback et progression. |
| Game phase | Phase métier (setup, jour, nuit, bilan), distincte de l'écran affiché. |
| Raid / invasion | Ensemble des passages de raiders durant une nuit ; actuellement 1 à 3 raiders successifs. |
| Encounter | Rencontre locale : piège ou bataille ; peut déboucher sur un couloir. |
| Under-salle | Couloir entre deux salles ; transition explicite, sans combat par défaut. |
| Round | Cycle complet des activations des acteurs. |
| Turn / activation | Passage d'un acteur dans l'ordre d'initiative. |
| Tick | Unité de l'horloge de simulation ; ne pas assimiler automatiquement à un round. |
| Dungeon Lord / User | Héros masculin, acteur de contrôle sans PV, non ciblable. |
| Raider | Envahisseur du donjon ; identité et fiche de personnage persistables. |
| Slave | Nom historique de l'entité du dépôt ; personnage du roster, parfois issu d'un raider capturé. |
| Ally | Acteur de défense dans un combat, dont certains personnages équipés. |
| Status | Effet temporaire avec magnitude et durée ; ex. stun, entangled, buff, debuff. |
| RNG seedée | Générateur pseudo-aléatoire reproductible pour tests et replay. |
| DTO | Projection des données métier vers l'interface, sans règles dupliquées. |
| Command | Action identifiée par un ID et un payload, validée par le moteur. |
| Domain event | Fait produit par le moteur et exploité par journal, animation et narration. |
| Ledger | Journal comptable des mouvements de Gold. |
| Story flag | Variable narrative persistée, modifiée par un événement ou choix validé. |
| Content pack | Ensemble versionné de données et médias validés, sans exécution de code arbitraire. |
| Save migration | Transformation contrôlée d'une sauvegarde d'une version à une autre. |
| MVP | Périmètre minimal complet et jouable, pas une simple démonstration. |
| E2E | Test traversant l'interface, les commandes et la persistance. |

## 3. Spécifications fonctionnelles — User Stories

**Notation :** ACTUEL = observé dans le dépôt audité ; PARTIEL = base existante à consolider ; CIBLE = proposition non implémentée ou non vérifiée. Les critères d'acceptation sont normatifs pour la cible, pas une déclaration de réussite. Les noms d'actions historiques sont conservés lorsqu'ils sont connus.

---

### Epic 1 — Partie, démarrage et configuration

> **Objectif :** Démarrer une partie compréhensible et retrouver une progression locale.

#### US 1.1 — Nouvelle partie `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** créer une partie et choisir mon héros **afin de** démarrer une progression cohérente.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le nom, la classe et la difficulté sont validés par le moteur. |
| CA-2 | Le setup impose un piège et un monstre sur deux étages distincts, conformément aux tests actuels. |
| CA-3 | Le bouton Start Game expose la raison de son indisponibilité. |
| CA-4 | Un redémarrage de partie demande confirmation si une progression risque d’être perdue. |

#### US 1.2 — Menu et reprise `MVP`

**État :** CIBLE

**En tant que** joueur, **je veux** accéder à Nouvelle partie, Continuer, Charger et Paramètres **afin de** retrouver mon jeu rapidement.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Continuer est indisponible si aucune sauvegarde valide n’existe. |
| CA-2 | Le menu indique la version du jeu et n’exige aucun compte. |
| CA-3 | La reprise restaure le jour, les ressources et la progression. |

#### US 1.3 — Difficulté `MVP`

**État :** ACTUEL

**En tant que** joueur, **je veux** choisir une difficulté **afin de** adapter la pression des invasions.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Les modes casual, normal et brutal sont exposés. |
| CA-2 | Le moteur applique seul les modificateurs de génération et de santé. |
| CA-3 | Les valeurs sont expliquées avant validation ; une modification en cours de raid est refusée. |

---

### Epic 2 — Gestion du donjon et économie

> **Objectif :** Rendre les dépenses, l’ordre des salles et la préparation stratégiquement significatifs.

#### US 2.1 — Tableau de bord `MVP`

**État :** PARTIEL

**En tant que** gestionnaire, **je veux** voir les ressources et les alertes **afin de** préparer le prochain raid.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Gold, Mana, Energy, LE, jour, réputation, objectif et menace proviennent du DTO. |
| CA-2 | L’interface n’invente pas de pourcentage de menace si son unité n’est pas définie. |
| CA-3 | Une estimation de bilan est clairement séparée du résultat réel. |

#### US 2.2 — Construction et ordre des salles `MVP`

**État :** ACTUEL

**En tant que** gestionnaire, **je veux** construire et réorganiser les étages **afin de** contrôler le chemin des raiders.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Chaque étage affiche son coût, ses prérequis, ses occupants et son état. |
| CA-2 | Les ordres de parcours suivent floorRoomIds ; le réordonnancement est bloqué pendant une invasion. |
| CA-3 | Une construction refusée ne débite rien. |

#### US 2.3 — Défenses `MVP`

**État :** PARTIEL

**En tant que** gestionnaire, **je veux** placer et améliorer mes pièges et monstres **afin de** composer une défense efficace.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le serveur valide capacité, coût et politique de placement. |
| CA-2 | Après setup, la coexistence piège + monstre est conservée provisoirement ; un piège room_entry précède le combat. |
| CA-3 | Un monstre KO ne combat plus dans le raid en cours. |
| CA-4 | Les pièges désarmés ou en cooldown ne se déclenchent pas. |

#### US 2.4 — Bilan quotidien `MVP`

**État :** PARTIEL

**En tant que** gestionnaire, **je veux** connaître revenus et entretien avant de finir la journée **afin de** éviter une dépense inattendue.

| # | Critère d’acceptation |
|---|---|
| CA-1 | La prévision ne mute aucun état. |
| CA-2 | End Day applique l’économie une seule fois puis crée le raid. |
| CA-3 | Les revenus, bonus, entretien payé et manque éventuel se réconcilient avec le ledger. |
| CA-4 | Une seconde commande End Day pendant un raid est rejetée. |

#### US 2.5 — Ville et équipements du donjon `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** acheter des ressources, sorts et services **afin de** diversifier ma préparation.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Les offres affichent prix, disponibilité et motif de verrouillage. |
| CA-2 | Le serveur contrôle le prix et la capacité au moment de l’achat. |
| CA-3 | Un achat valide produit un débit unique et un effet unique. |
| CA-4 | Les équipements non implémentés sont identifiés comme indisponibles. |

---

### Epic 3 — Invasions et rencontres

> **Objectif :** Faire du raid une succession explicite de rencontres et de transitions.

#### US 3.1 — Démarrage et progression `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** suivre l’arrivée des raiders **afin de** comprendre la progression nocturne.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le nombre de raiders, l’index actuel et l’étage sont affichés. |
| CA-2 | Le MVP conserve les raiders successifs actuellement générés ; les groupes simultanés relèvent de la phase 3. |
| CA-3 | Advance Raiders ne peut pas ignorer une rencontre active ou un événement bloquant. |

#### US 3.2 — Rencontre piège `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** intervenir une seule fois après le déclenchement **afin de** résoudre rapidement un piège.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le moteur applique le piège selon son déclencheur et les résistances. |
| CA-2 | Cible proposée : toute rencontre de piège effectivement déclenchée et non terminale offre une action facultative, puis une résolution. |
| CA-3 | Un piège ne réinitialise pas les PV ni les statuts du raider. |
| CA-4 | Après résolution, un monstre vivant dans la même salle ouvre un combat, sinon un couloir ; une issue terminale est prioritaire. |

#### US 3.3 — Couloirs `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** voir le passage entre les salles **afin de** comprendre le chemin parcouru.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le couloir affiche salle quittée et prochaine destination, ou issue finale. |
| CA-2 | Un clic avance au maximum selon la transition autorisée, sans dupliquer l’entrée de salle. |
| CA-3 | Aucune action de combat n’est disponible dans le couloir par défaut ; toute exception future est explicite. |

#### US 3.4 — Événements bloquants `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** reprendre un raid après un événement **afin de** éviter les blocages.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Lorsque World.blocked est présent, seule la reprise ou le choix autorisé est proposé. |
| CA-2 | Continue Raid ne rejoue pas le piège ni les récompenses déjà résolus. |
| CA-3 | Le journal identifie l’événement et sa résolution. |

#### US 3.5 — Fin de raider et bilan nocturne `MVP`

**État :** ACTUEL

**En tant que** joueur, **je veux** consulter les résultats et conséquences du raid **afin de** adapter ma stratégie.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Une résolution de capture ou de défaite ne peut être comptabilisée deux fois. |
| CA-2 | Le rapport expose raiders, résultats, Gold gagné/volé, XP et réputation. |
| CA-3 | Le retour à la gestion n’est disponible qu’après la fin du raid. |
| CA-4 | Les captures restent des résultats tactiques ; les interactions narratives ultérieures sont distinctes. |

---

### Epic 4 — Combat JRPG

> **Objectif :** Consolider les activations, le ciblage et la lisibilité du combat.

#### US 4.1 — Initiative et round `MVP`

**État :** ACTUEL

**En tant que** tacticien, **je veux** voir qui agit et dans quel ordre **afin de** anticiper le combat.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le MVP conserve User premier à chaque round (initiative 12–15 contre 0–11 pour les acteurs), règle actuellement testée. |
| CA-2 | Les égalités sont résolues de façon stable et déterministe. |
| CA-3 | End Turn résout les activations IA jusqu’à la prochaine décision ou issue terminale. |
| CA-4 | Les acteurs KO sont ignorés et la limite MAX_BATTLE_ROUNDS borne la rencontre. |

#### US 4.2 — Action du héros `MVP`

**État :** PARTIEL

**En tant que** tacticien, **je veux** utiliser une attaque ou un sort **afin de** influencer la bataille.

| # | Critère d’acceptation |
|---|---|
| CA-1 | User reste sans PV et ne peut être ciblé ou commandé. |
| CA-2 | Une seule action consommante est autorisée par activation. |
| CA-3 | Coût, cooldown, cible et état sont validés avant mutation ; un échec ne consomme rien. |
| CA-4 | La fin de tour sans action est autorisée. |

#### US 4.3 — Commandement des alliés `MVP`

**État :** PARTIEL

**En tant que** tacticien, **je veux** ordonner une cible à mes troupes **afin de** orienter leur activation.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le commandement cible un allié actif et un ennemi encore actif. |
| CA-2 | La cible devient visible avant résolution. |
| CA-3 | Le MVP conserve les ordres non consommants dans la fenêtre du joueur ; ce choix reste à valider. |
| CA-4 | Un ordre invalide ne modifie aucun état ; une cible devenue invalide déclenche une sélection de secours déterministe. |

#### US 4.4 — Statuts et résistances `MVP`

**État :** PARTIEL

**En tant que** tacticien, **je veux** lire les effets et résistances **afin de** faire un choix informé.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Chaque statut expose nom, effet, magnitude et durée restante en ticks. |
| CA-2 | Une durée expirée ne produit plus d’effet, même si le nettoyage des données est différé. |
| CA-3 | Les calculs de résistance sont exclusivement métier. |
| CA-4 | La règle de cumul, renouvellement ou remplacement est documentée pour chaque statut. |

#### US 4.5 — Formation et HUD `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** identifier immédiatement mon équipe et les adversaires **afin de** réduire les erreurs de lecture.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Les monstres alliés sont à gauche, les raiders à droite. |
| CA-2 | User et les personnages alliés du roster sont regroupés sous les monstres dans un conteneur commun. |
| CA-3 | User affiche portrait masculin, ressources et état de tour, jamais de PV. |
| CA-4 | L’initiative, les actions autorisées, les statuts et le journal restent accessibles au clavier. |

#### US 4.6 — Groupes et ciblage explicite `Phase 3`

**État :** CIBLE

**En tant que** tacticien, **je veux** affronter plusieurs raiders simultanément **afin de** développer des stratégies de groupe.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Chaque acteur possède un ID stable ; chaque action ciblée transmet targetId. |
| CA-2 | La neutralisation du premier raider ne termine pas le combat si d’autres restent actifs. |
| CA-3 | Les issues individuelles et l’issue collective sont distinctes ; la capture/récompense est comptabilisée par acteur. |
| CA-4 | Les sorts de soin sélectionnent un allié valide, pas implicitement le premier défenseur. |

#### US 4.7 — Objets et inventaire de combat `Phase 3`

**État :** CIBLE

**En tant que** tacticien, **je veux** utiliser un objet disponible **afin de** disposer d’alternatives aux sorts.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le moteur valide possession, quantité, cible, effet et fenêtre d’action. |
| CA-2 | Un usage valide consomme exactement un objet et une action si prévu. |
| CA-3 | Un usage invalide ne consomme rien. |
| CA-4 | Le MVP affiche la catégorie Items comme indisponible, sans simuler une fonctionnalité absente. |

---

### Epic 5 — Personnages, progression et équipe

> **Objectif :** Préserver l’identité des personnages et rendre la progression utile à la gestion et au combat.

#### US 5.1 — Progression du héros `MVP`

**État :** ACTUEL

**En tant que** joueur, **je veux** gagner XP et attribuer des points **afin de** personnaliser mon style.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Les classes warden, arcanist et tactician ont leurs passifs affichés. |
| CA-2 | Les plafonds et prérequis proviennent du moteur. |
| CA-3 | Une allocation invalide ne consomme aucun point. |
| CA-4 | La progression est conservée après sauvegarde. |

#### US 5.2 — Grimoire et compétences `MVP`

**État :** ACTUEL

**En tant que** joueur, **je veux** apprendre, améliorer et préparer des sorts **afin de** planifier mes actions.

| # | Critère d’acceptation |
|---|---|
| CA-1 | L’interface distingue connu, préparé, rang et disponibilité. |
| CA-2 | Les limites de slots sont calculées par le moteur et tiennent compte des bonus. |
| CA-3 | Le combat expose uniquement les sorts préparés autorisés. |

#### US 5.3 — Roster et identité `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** consulter et gérer mes personnages **afin de** conserver leur histoire et leur progression.

| # | Critère d’acceptation |
|---|---|
| CA-1 | La fiche affiche identité, archétype, statistiques, niveau, compétences et affectation. |
| CA-2 | Le passage raider vers le roster conserve origine, identité et données prévues par le modèle. |
| CA-3 | Cible : privilégier un noyau Character commun et des rôles composables plutôt qu’une duplication des fiches. |
| CA-4 | Aucune interaction intime ne découle automatiquement d’un statut de capture. |

#### US 5.4 — Équipe de défense et récupération `MVP`

**État :** ACTUEL

**En tant que** joueur, **je veux** équiper mes alliés et connaître leur état **afin de** éviter de perdre une défense par erreur.

| # | Critère d’acceptation |
|---|---|
| CA-1 | raidEquipped détermine la sélection initiale des alliés. |
| CA-2 | Les PV des alliés et monstres persistent entre les vagues d’une nuit. |
| CA-3 | Les monstres récupèrent à End Day ; les alliés équipés sont réinitialisés au début de la nuit selon le comportement actuel. |
| CA-4 | recover-slave est disponible hors raid selon les conditions existantes et son coût est annoncé. |

#### US 5.5 — Équipement RPG `Phase 3`

**État :** CIBLE

**En tant que** joueur, **je veux** équiper des objets sur mes personnages **afin de** développer des builds.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Chaque équipement possède un ID, des slots et modificateurs définis. |
| CA-2 | Les bonus sont recalculés sans cumul accidentel à chaque changement. |
| CA-3 | L’équipement est persistant et modifiable hors combat par défaut. |
| CA-4 | Le moteur refuse un objet absent ou incompatible. |

---

### Epic 6 — Histoire, quêtes et contenu mature

> **Objectif :** Introduire une progression narrative qui s’appuie sur les résultats du jeu sans rendre le moteur dépendant des médias.

#### US 6.1 — Prologue et objectifs `Phase 4`

**État :** CIBLE

**En tant que** joueur, **je veux** découvrir le contexte de Helliyard et mes objectifs **afin de** donner du sens à la progression.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Un prologue présente le rôle de Loki, le donjon et le premier objectif sans imposer de lore non validé. |
| CA-2 | Le tutoriel reste rejouable ou passable. |
| CA-3 | Un objectif courant apparaît dans le journal ; son achèvement est déclenché par un événement métier. |

#### US 6.2 — Chapitres et quêtes `Phase 4`

**État :** CIBLE

**En tant que** joueur, **je veux** suivre des objectifs principaux et secondaires **afin de** progresser au-delà des raids répétitifs.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Une quête possède ID, prérequis, étapes, état et récompenses. |
| CA-2 | Les transitions locked, available, active, completed, failed sont explicitement validées. |
| CA-3 | Les récompenses ne sont distribuées qu’une fois. |
| CA-4 | Une quête optionnelle échouée ne bloque pas la boucle jour/nuit. |

#### US 6.3 — Dialogues et choix `Phase 4`

**État :** CIBLE

**En tant que** joueur, **je veux** prendre des décisions narratives **afin de** voir leurs conséquences sur le monde.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Les dialogues sont décrits par des nœuds, choix et conditions référencés par ID. |
| CA-2 | Chaque choix produit un événement et des flags persistés. |
| CA-3 | Un choix indisponible est masqué ou expliqué ; aucun nœud ne mène vers un ID absent. |
| CA-4 | Deux branches au moins sont testées pour le premier chapitre. |

#### US 6.4 — Événements de monde `Phase 4`

**État :** PARTIEL

**En tant que** joueur, **je veux** rencontrer des événements liés à mes décisions **afin de** renouveler les journées.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le système de dayEvents et de World.blocked sert de base. |
| CA-2 | Chaque événement définit déclencheur, conditions, poids, cooldown et politique de répétition. |
| CA-3 | Les événements de sauvetage et objectifs alternatifs prévus dans invasion-roadmap.md sont traités comme extensions, pas comme fonctionnalités livrées. |

#### US 6.5 — Gestion du contenu adulte `Phase 2–4`

**État :** CIBLE

**En tant que** joueur adulte, **je veux** contrôler les catégories de contenu et leur affichage **afin de** adapter mon expérience privée.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le jeu identifie clairement sa destination adulte ; les personnages concernés sont adultes fictifs. |
| CA-2 | Les médias matures sont locaux, catégorisés et séparés du moteur ; aucun envoi distant par défaut. |
| CA-3 | Un réglage permet de masquer ou passer les séquences matures sans perdre la progression indispensable. |
| CA-4 | Le système narratif ne déclenche pas d’interaction intime à partir d’une capture ou d’une contrainte ; les interactions intimes sont consensuelles. |

---

### Epic 7 — UX, accessibilité et feedback

> **Objectif :** Unifier les écrans autour des états du gameplay et des actions serveur.

#### US 7.1 — Navigation et écrans `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** retrouver facilement mes écrans de gestion **afin de** limiter les clics inutiles.

| # | Critère d’acceptation |
|---|---|
| CA-1 | La navigation ne modifie pas la phase métier à elle seule. |
| CA-2 | Le menu expose Dungeon, Hero, Roster, Town, Amenities et Diary selon disponibilité. |
| CA-3 | Un écran bloqué affiche une raison et une issue autorisée. |

#### US 7.2 — Commandes et réseau local `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** recevoir une confirmation fiable de mes actions **afin de** éviter les doubles dépenses et tours sautés.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Une commande mutante en cours verrouille les commandes incompatibles. |
| CA-2 | Une réponse ancienne ne remplace jamais un état plus récent. |
| CA-3 | Après une erreur, le client relit l’état autoritaire sans rejouer aveuglément une mutation. |
| CA-4 | Le serveur rejette les actions obsolètes et déduplique les commandes identiques selon une politique définie. |

#### US 7.3 — Journal et animations `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** voir les résultats dans l’ordre **afin de** comprendre les changements de PV et ressources.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Les événements sont ordonnés par séquence et dédupliqués par ID. |
| CA-2 | Les animations sont une projection, ne pilotent pas l’horloge métier et peuvent être passées. |
| CA-3 | Une fin de bataille est affichée avant navigation vers l’issue suivante. |

#### US 7.4 — Accessibilité et paramètres `Phase 2`

**État :** CIBLE

**En tant que** joueur, **je veux** adapter affichage, volume et vitesse **afin de** jouer confortablement.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Les commandes principales sont accessibles au clavier et le focus reste visible. |
| CA-2 | Les statuts et équipes sont identifiables sans la couleur seule. |
| CA-3 | Les paramètres de volume, taille du texte et animations réduites persistent. |
| CA-4 | Les écrans sont testés à 1280×720 et 1920×1080 ; aucune action essentielle n’est inaccessible. |

---

### Epic 8 — Sauvegardes, exécutable et évolutivité

> **Objectif :** Permettre une utilisation quotidienne autonome et une maintenance durable.

#### US 8.1 — Sauvegarde et restauration `MVP`

**État :** PARTIEL

**En tant que** joueur, **je veux** sauvegarder entre deux raids **afin de** reprendre sans perdre ma progression.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le format actuel version 1 est conservé ou migré explicitement. |
| CA-2 | Le MVP refuse la sauvegarde en cours de raid avec une explication claire. |
| CA-3 | Un import invalide ou incompatible laisse la partie courante intacte. |
| CA-4 | Un aller-retour conserve ressources, personnages, progression et ordre des salles. |

#### US 8.2 — Slots et sauvegardes disque `Phase 2`

**État :** CIBLE

**En tant que** joueur, **je veux** conserver plusieurs parties locales **afin de** éviter une perte de progression.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Au moins trois slots manuels et un slot automatique sont proposés comme cible. |
| CA-2 | Une écriture atomique et une sauvegarde précédente protègent contre une interruption. |
| CA-3 | Le fichier est stocké dans un dossier utilisateur, séparé du dossier d’installation. |
| CA-4 | Le joueur peut exporter et importer un fichier sans compte ni cloud. |

#### US 8.3 — Exécutable autonome `Phase 2`

**État :** CIBLE

**En tant que** joueur, **je veux** lancer Game-Reprise depuis un fichier exécutable **afin de** jouer sans terminal ni environnement de développement.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Le package Windows x64 inclut runtime, interface, moteur et ressources nécessaires. |
| CA-2 | Aucune installation préalable de Node, pnpm ou Python n’est exigée. |
| CA-3 | Le jeu démarre hors ligne sur une machine de recette propre ; les erreurs de lancement sont lisibles. |
| CA-4 | La fermeture arrête les processus associés ; une mise à jour conserve les sauvegardes. |

#### US 8.4 — Catalogues et extensions `Phase 5`

**État :** CIBLE

**En tant que** développeur, **je veux** ajouter monstres, sorts, quêtes ou médias **afin de** faire évoluer le jeu sans réécrire ses règles.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Les données ont un schéma versionné et des identifiants uniques. |
| CA-2 | Les références manquantes, chemins invalides et doublons sont signalés au chargement. |
| CA-3 | Les packs ne contiennent pas de code exécutable arbitraire ; les médias manquants ont un fallback. |
| CA-4 | Une sauvegarde dépendant d’un pack absent reçoit un diagnostic avant chargement. |

#### US 8.5 — Outils de test et debug `MVP–Phase 5`

**État :** PARTIEL

**En tant que** développeur, **je veux** reproduire une rencontre et inspecter les transitions **afin de** corriger les régressions.

| # | Critère d’acceptation |
|---|---|
| CA-1 | Un fixture fixe état initial, seed et commandes pour reproduire une simulation. |
| CA-2 | Les tests existants restent verts ; les anomalies connues deviennent des tests ciblés. |
| CA-3 | Un mode debug local expose phase, tick, événements et version sans modifier la partie par simple consultation. |
| CA-4 | Les commandes de debug sont séparées des commandes normales. |

---

## 4. Architecture technique

### Stack et responsabilités

| Couche | Technologie actuelle | Orientation cible |
|---|---|---|
| Frontend | JavaScript, HTML, CSS statiques | Composants et écrans modulaires, conserver le stack au MVP |
| API | Node.js 24, TypeScript via tsx en développement | Services applicatifs séparés et commandes transactionnelles |
| Domaine | packages/domain | Entités, politiques, services et invariants purs |
| Simulation | packages/sim | Machines à états, RNG, événements, combat |
| Contenu | packages/content | Catalogues typés puis packs validés |
| Contrats | packages/contracts | DTO et payloads discriminés, validation runtime |
| UI partagée | packages/ui | Composants indépendants de la logique métier |
| Stockage | État serveur en mémoire et export vers localStorage | Fichiers JSON versionnés sur disque ; SQLite seulement si un besoin apparaît |
| Desktop | Absent | Electron comme candidat initial, prototype à valider |
| Tests | Vitest, TypeScript, ESLint, GitHub Actions | Ajouter E2E navigateur et recette du package |

### Structure et flux

```mermaid
flowchart LR
  UI[Web renderer] --> C[Command dispatcher]
  C --> A[Application services]
  A --> D[Domain]
  A --> S[Simulation]
  S --> E[Domain events]
  E --> N[Narrative rules]
  N --> A
  A --> P[DTO projections]
  P --> UI
  A --> F[Save repository]
  K[Content catalogs] --> S
  K --> N
```

La flèche événements → narration → services représente des commandes validées, pas des mutations réentrantes : traiter les événements dans une file bornée après la transition initiale. La sauvegarde enregistre les données sources et non les DTO. Le renderer ne possède aucun accès arbitraire au système de fichiers.

### Machines à états

| Niveau | États cibles | Règles |
|---|---|---|
| GamePhase | setup, day, day-resolution, night, report | Un seul état métier ; navigation orthogonale |
| RaidPhase | entrance, encounter, corridor, pending-resolution, finished | Index de raider monotone ; rapport unique |
| EncounterState | idle, trap, battle, corridor, complete | Union discriminée ; plus de drapeaux contradictoires |
| BattlePhase | initialization, player-turn, resolving, outcome | Actions validées ; arrêt sur décision ou issue |
| Narrative overlay | none, awaiting-choice, resolving | État orthogonal ; aucun double déclenchement |
| QuestState | locked, available, active, completed, failed | Récompenses idempotentes, transitions explicites |

Le modèle actuel `EncounterController` projette `complete`, `battle`, `trapEncounter` et `inCorridor`. La refactorisation doit d'abord fixer les tests de transition ; `complete` au niveau de la rencontre d'un raider ne signifie pas automatiquement la fin de toute la nuit. Certaines écritures directes existent dans `raidSim.ts`, malgré la règle de contribution documentée.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> trap: piège déclenché
  idle --> battle: défense vivante
  idle --> corridor: salle franchie
  trap --> battle: monstre vivant dans la salle
  trap --> corridor: résolution
  battle --> corridor: salle franchie
  trap --> complete: issue terminale
  battle --> complete: issue terminale
  corridor --> idle: prochaine salle
  corridor --> complete: fin du parcours
  complete --> [*]
```

### Modèle métier cible (conceptuel)

| Entité | Données essentielles | Relations |
|---|---|---|
| GameSession | id, schemaVersion, phase, day, revision | Dungeon, Hero, StoryState, Raid éventuel |
| Dungeon | gold, rank, reputation, threat | rooms ordonnées, ledger, roster |
| Room | id, kind, tier, occupants | Trap / Monster / affectation |
| Character | id, name, archetype, stats, skills, origin | Rôles Raider et membre du roster ; identité stable |
| Hero | classe, niveau, XP, ressources, sorts | Acteur de contrôle sans HP |
| Battle | id, roomId, round, turnOrder, activeActorId, outcome | BattleActor, Lord, statuses |
| Raid | id, day, seed, index, roomIndex, outcome | Rencontres, événements, rapport |
| Item | id, category, stackLimit, effect | Inventaire et équipement |
| QuestDefinition / QuestProgress | id, prerequisites, stages / state, progress | StoryFlags et récompenses |
| ContentPack | id, version, dependencies, assets | Définitions et manifest |
| SaveEnvelope | format, schemaVersion, gameVersion, payload, pack versions | Snapshot validé |

Character commun ne suppose pas nécessairement un héritage de classes TypeScript : préférer la composition et la conservation de l'identité. `RaidActor` et `Slave` restent compatibles pendant la migration. Item, Quest et ContentPack sont des cibles, pas des entités confirmées du moteur actuel.

### Découpage progressif

```text
apps/
  api/src/              # façade HTTP conservée en développement
  web/src/
    core/               # store, navigation, dispatcher
    screens/            # setup, dungeon, hero, roster, town, raid, report
    components/         # ressources, acteurs, statuts, initiative, actions
    encounters/         # trap, battle, corridor
  desktop/              # CIBLE : processus principal, preload, packaging
packages/
  domain/               # modèles et services métier
  sim/                  # boucle de jeu et résolution
  content/              # catalogues
  contracts/            # DTO et commandes
  ui/                   # composants partagés
  application/          # CIBLE : orchestration extraite de gameState.ts
  narrative/            # CIBLE : quêtes, dialogues et flags
  persistence/          # CIBLE : snapshots, migrations, stockage local
```

Ne pas déplacer l'intégralité des fichiers en une seule PR. Extraire par fonctionnalité et maintenir les imports et tests existants. `scripts/`, `data/` et `src/engine` contiennent notamment des ressources historiques : inventorier leurs usages avant suppression.

### Exécutable Windows — décision technique proposée

| Option | Avantage pour ce projet | Limite / validation |
|---|---|---|
| Electron | Réutilise l'interface web et le moteur Node/TS ; runtime embarqué | Taille du package, sécurisation du bridge et cycle de vie |
| Tauri | Shell desktop plus léger | Intégration du moteur Node via sidecar ou réarchitecture ; WebView disponible à vérifier |
| Godot / autre moteur | Outils de scène et rendu natif | Réécriture importante des interfaces et intégration du domaine existant |

**Choix de travail : Electron**, à confirmer par un prototype technique. Aucun numéro de version de dépendance ni garantie de compatibilité non vérifiée n'est imposé. Étapes : compiler l'application TypeScript et résoudre ses imports ; embarquer les assets ; lancer le service dans le processus principal ou un processus local géré ; exposer un bridge IPC étroit plutôt qu'une API HTTP ouverte en production ; créer un package Windows x64 ; tester lancement hors ligne, sauvegarde, fermeture et mise à jour. L'API HTTP existante reste utile pour les tests et le développement. Un package portable puis un installateur sont des cibles, non des livrables déjà produits.

### UX de référence

```text
┌──────────────────── Dungeon Command Center ────────────────────┐
│ Day • Gold • Mana • Energy • LE • Reputation • Threat          │
├──────────────────────┬─────────────────────────────────────────┤
│ Ordre des étages     │ Inspecteur : défense, coût, état         │
│ 1 — Trap             │ Actions autorisées                       │
│ 2 — Slime            │ Équipe, grimoire et alertes              │
│ 3 — Empty            │ Bilan prévisionnel                       │
├──────────────────────┴─────────────────────────────────────────┤
│ Dungeon | Hero | Roster | Town | Amenities | Diary    End Day   │
└────────────────────────────────────────────────────────────────┘

┌────────────────────── Tactical Encounter ──────────────────────┐
│ Floor • Round • Initiative • État de l'action                   │
├───────────────────────────────┬────────────────────────────────┤
│ ALLIÉS                        │ ENNEMIS                        │
│ Slime : portrait, HP, statuts  │ Raider : portrait, HP, statuts │
│ ┌───────────────────────────┐ │ Résistances et cible active    │
│ │ User : Mana / Energy, no HP │ │ Autres raiders (phase 3)      │
│ │ Slave : HP, rôle, statuts  │ │                                │
│ └───────────────────────────┘ │                                │
├───────────────────────────────┴────────────────────────────────┤
│ Journal • Skills | Spells | Items | Command          End Turn  │
└────────────────────────────────────────────────────────────────┘
```

Voir `docs/UX.md` pour les transitions, composants, wireframes et scénarios détaillés. Le présent document définit le produit ; UX.md définit le comportement et la recette de l'interface. En cas de divergence, arbitrer et mettre les deux documents à jour.

## 5. Sécurité et performance

### Sécurité et confidentialité

| Risque | Mesure proposée |
|---|---|
| API locale accessible par un autre site | Limiter le bind au loopback, supprimer CORS `*` en production, vérifier l'origine et un jeton de session locale si HTTP conservé ; privilégier IPC restreint |
| Mutations concurrentes | Sérialiser les commandes, vérifier expectedVersion, dédupliquer commandId, retourner un conflit sans mutation |
| Injection renderer | Échapper les chaînes, éviter innerHTML pour contenu dynamique, CSP restrictive |
| Accès disque desktop | Isolation du contexte, Node désactivé dans renderer, preload minimal, validation IPC |
| Sauvegarde invalide | Taille bornée, schéma strict, migrations explicites, chargement transactionnel, sauvegarde précédente |
| Pack malveillant | Valider chemins, formats et limites ; refuser traversal, liens inattendus et scripts arbitraires |
| Fuite de contenu privé | Aucun analytics/cloud par défaut ; pas de logs contenant médias ou dialogues sensibles ; assets et saves locaux |
| Perte de données | Écriture atomique, export manuel, restauration de secours et test de migration |
| Droits de distribution | Inventorier licences, provenance et droits de chaque média avant tout partage hors usage personnel |

L'instance `demo` unique et l'absence de compte sont cohérentes avec un solo local. Une authentification JWT, Redis, une base distante, des microservices et un serveur public ne font pas partie du MVP. Le mode privé ne rend pas à lui seul un asset réutilisable ou redistribuable légalement.

### Performance — cibles initiales à mesurer

| Mesure | Cible proposée | Protocole |
|---|---|---|
| Commande simple | p95 ≤ 150 ms | 100 commandes locales, hors animation |
| Résolution de round | p95 ≤ 200 ms | Fixtures représentatives, moteur seul puis UI |
| Retour visuel | ≤ 100 ms | Indicateur de traitement au clic |
| Démarrage desktop | ≤ 5 s | 10 démarrages à froid sur PC de référence à définir |
| Sauvegarde / chargement | ≤ 1 s pour une partie type | 10 opérations, taille enregistrée |
| Stabilité | 30 jours simulés sans blocage | Seeds fixes, limites de pas et contrôle des ressources |
| Médias | Chargement différé et fallback | Mesures mémoire/temps, aucun média nécessaire à la simulation |

Ces chiffres sont des objectifs, pas des mesures actuelles. Établir le matériel de référence avant de les transformer en seuils CI. Ne pas imposer 60 fps à une simulation au tour par tour ; la fluidité des animations est indépendante du moteur.

## 6. Architecture API — Endpoints

### Endpoints actuels (server.mjs)

Préfixe `/dungeons/demo` abrégé par `{D}` dans ce tableau. Tous sont locaux dans le déploiement actuel ; la liste décrit les routes, pas une nouvelle API publique.

| Méthode | Route | Description |
|---|---|---|
| GET | `/health` | Santé du serveur |
| GET | `{D}` | DungeonSummaryDto et actions/navigation |
| GET | `{D}/rooms` | Salles ; catégorie dungeon_floor optionnelle |
| GET | `{D}/floors` | Étages |
| GET | `{D}/slaves` | Roster |
| GET | `{D}/town` | Ville |
| GET | `{D}/town/location` | Lieu actif |
| GET | `{D}/amenities` | Équipements/salles spéciales |
| GET | `{D}/amenities/room` | Détail actif |
| GET | `{D}/battle` | BattleDto actif, 404 si absent |
| GET | `{D}/raids` | Historique des rapports |
| GET | `{D}/raids/:id/report` | Rapport |
| GET | `{D}/raids/:id/events` | Journal SSE fini par journal-complete ; pas un flux permanent |
| GET | `{D}/save` | Export de sauvegarde |
| POST | `{D}/save` | Restauration depuis payload.save |
| POST | `/rooms/:id/actions/:actionId` | Commande de salle |
| POST | `{D}/actions/:actionId` | Commande globale |
| POST | `{D}/day` | Fin de journée |
| POST | `{D}/battle/actions` | Commandes de combat avec actionId |

### Commandes principales

| Domaine | IDs existants (sélection) | Évolution |
|---|---|---|
| Setup | start-game, set-difficulty, set-hero | Validation explicite de phase |
| Donjon | place-trap, place-monster, build-room, move-room-up/down | Prévision de coût et version |
| Raid | advance-raid, continue-raid, return-to-dungeon | Encounter DTO discriminé |
| Combat | cast-spell, shadow-strike, end-battle-turn, battle-command | targetId et atomicité |
| Résolution | resolve-capture | Résultats individuels, déduplication |
| Héros | allocate-stat, unlock-skill, equip-skill, toggle-prepared-spell | Payloads typés |
| Roster | toggle-slave-raid, recover-slave, train-slave-skill | Équipement et progression |
| Ville | purchase-spell, purchase-treasure, enter-town-location | Inventaire ultérieur |

### Contrat de commande cible (exemple, non implémenté)

```json
{
  "commandId": "cmd-42",
  "expectedVersion": 12,
  "actionId": "cast-spell",
  "payload": { "spellId": "ember-bolt", "targetId": "raider-1" }
}
```

Réponse cible : nouvelle version, DTO cohérent, événements produits et résultat. Si la commande est refusée, code d'erreur stable, motif lisible et état inchangé. Si commandId déjà accepté, renvoyer le résultat original uniquement si le payload correspond. Définir la rétention des IDs sur la durée d'une session. Codes HTTP proposés : 400 payload invalide, 404 entité absente, 409 conflit de version ou phase, 422 règle métier ; la façade actuelle retourne principalement 400/404.

### Extensions d'interface proposées

| Méthode / canal | Route ou capacité | Phase |
|---|---|---|
| GET | `{D}/quests` et `{D}/story` | 4 |
| POST | `{D}/actions/choose-dialogue` | 4 |
| GET | `{D}/inventory` | 3 |
| POST | `{D}/actions/use-item` / equip-item | 3 |
| GET | `{D}/snapshot` (lecture cohérente des écrans) | MVP |
| IPC | saves:list / save / load / export / import | 2 |
| IPC | settings:get / update | 2 |
| IPC | game:command / game:snapshot | 2 |

Ces routes et canaux sont des propositions : ne pas les ajouter sans user story, schéma de contrat et tests. La même logique applicative doit être utilisée depuis HTTP et IPC.

## 7. Annexes — recette, arbitrages et évolutions

### Baseline et stratégie de test

La [CI du 4 décembre 2026](https://github.com/Gaetan1303/Game-Reprise/actions/runs/47359292019) du commit cb6f9ce indique 100 tests réussis, 16 fichiers, typecheck et lint réussis. Les quatre suites principales regroupent 75 tests. Aucun nouveau test n'a été exécuté dans le cadre de ce cahier des charges. Les résultats passés ne garantissent pas la validité des nouvelles exigences.

| Niveau | Outil | Périmètre |
|---|---|---|
| Unitaire | Vitest | Règles métier, transitions, calculs, RNG |
| Intégration | Vitest | Commandes API, DTO, persistance, journal |
| E2E | Playwright (candidat) | Parcours navigateur, clavier, erreurs et double clic |
| Simulation | Vitest / harness seedé | Campagne de 30 jours, invariants, reproductibilité |
| Desktop | Recette Windows et smoke tests | Démarrage, hors ligne, reprise, fermeture, installation |

### Matrice de recette prioritaire

Tous les cas ci-dessous sont à exécuter. « Existant » signale une couverture identifiée par les tests sources, non une nouvelle exécution. « À ajouter » signale une couverture cible.

| ID | US | Scénario Given / When / Then | Niveau | État |
|---|---|---|---|---|
| T01 | 1.1 | Setup incomplet / Start Game / refus sans mutation | API | Existant |
| T02 | 1.1 | Deux défenses sur étages distincts / démarrage / menu accessible | E2E | À ajouter |
| T03 | 1.3 | Même seed et difficulté / génération / même résultat | Sim/API | Existant partiel |
| T04 | 2.2 | Gold insuffisant / construction / ledger inchangé | API | À vérifier |
| T05 | 2.3 | Trap + monstre après setup / entrée / trap avant combat | Sim/API | Existant |
| T06 | 2.4 | Jour prêt / double End Day / une économie et un raid | API/E2E | À ajouter |
| T07 | 2.5 | Achat valide / même commande répétée / débit unique | API | À ajouter |
| T08 | 3.2 | Trap room_entry valide / End Turn / couloir si aucun monstre | Sim | Existant |
| T09 | 3.2 | Trap enemy_action déclenché / intervention / une seule action | Sim | À ajouter |
| T10 | 3.2 | Trap désarmé ou cooldown / entrée / aucun effet | Sim | Existant |
| T11 | 3.3 | Couloir / Advance / une seule entrée dans la salle suivante | Sim/E2E | À ajouter |
| T12 | 3.4 | World.blocked / avance / refus ; Continue / reprise unique | API | À ajouter |
| T13 | 3.5 | Raid terminé / résolution répétée / aucune récompense double | API | À ajouter |
| T14 | 4.1 | Initiative fixe / round / ordre stable, User premier | Sim | Existant |
| T15 | 4.2 | User présent / inspection / aucun HP, aucune cible valide | Sim/API/E2E | Existant moteur ; UI à ajouter |
| T16 | 4.2 | Sort sans cible valide / tentative / action et Mana inchangés | Sim/API | À ajouter |
| T17 | 4.2 | Une action consommée / deuxième action / refus | Sim | Existant |
| T18 | 4.3 | Cible KO / ordre / refus ou fallback déterministe | Sim | À ajouter |
| T19 | 4.4 | Statut arrivé à expiration / activation / effet absent | Sim | À vérifier |
| T20 | 4.5 | Slime et roster / affichage / alliés à gauche, raider à droite | E2E | À ajouter |
| T21 | 4.6 | Deux raiders / premier neutralisé / combat continue | Sim | Phase 3 |
| T22 | 4.7 | Objet absent / usage / aucun effet ni consommation | Sim/API | Phase 3 |
| T23 | 5.1 | Gain de niveau / attribution / points et save cohérents | API | Existant |
| T24 | 5.2 | Sort non préparé / combat / action indisponible | API | À vérifier |
| T25 | 5.3 | Raider rejoint roster / projection / identité conservée | API | Existant |
| T26 | 5.4 | Monstre KO / raider suivant / KO conservé | Sim/API | Existant |
| T27 | 5.4 | Alliée blessée / soin hors raid / débit et HP cohérents | API | Existant |
| T28 | 5.5 | Equipement incompatible / equip / état inchangé | Domain | Phase 3 |
| T29 | 6.2 | Quête accomplie / événement doublé / récompense unique | Narrative | Phase 4 |
| T30 | 6.3 | Dialogue à deux choix / chaque choix / flags persistés distincts | Narrative/E2E | Phase 4 |
| T31 | 6.5 | Option masquer contenu mature / scène facultative / progression conservée | E2E | Phase 2–4 |
| T32 | 7.2 | Deux requêtes concurrentes / réponse désordonnée / état récent conservé | E2E/API | À ajouter |
| T33 | 7.3 | Animation passée / reprise / même snapshot final | E2E | À ajouter |
| T34 | 7.4 | Navigation clavier à 1280×720 / combat / toutes actions accessibles | E2E | Phase 2 |
| T35 | 8.1 | Save valide / export et import / égalité métier | API | Existant partiel |
| T36 | 8.1 | Save corrompue / import / partie originale intacte | API | À ajouter |
| T37 | 8.2 | Écriture interrompue / relance / dernier snapshot valide | Persistence | Phase 2 |
| T38 | 8.3 | Windows propre sans Node / lancer hors ligne / partie jouable | Desktop | Phase 2 |
| T39 | 8.3 | Mise à jour / relance / slots conservés | Desktop | Phase 2 |
| T40 | 8.4 | Pack référence absente / validation / diagnostic explicite | Content | Phase 5 |
| T41 | 8.5 | Même fixture et seed / 2 simulations / mêmes événements | Sim | Existant partiel |
| T42 | 8.5 | 30 jours seedés / simulation / pas de blocage, doubles gains ni ressources invalides | Sim | À ajouter |

### Exécution locale des vérifications existantes

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run lint
pnpm test
```

Pour le jeu actuel : terminal 1 `pnpm dlx tsx apps/api/src/server.mjs` ; terminal 2 `python -m http.server 8000` à la racine ; ouvrir `http://127.0.0.1:8000/apps/web/`. Pour la future version desktop, ces commandes ne sont plus requises par le joueur. Les tests E2E et desktop sont à créer, aucun script correspondant n'est annoncé comme existant.

### Arbitrages de game design

| ID | Question | Choix de travail (à valider) |
|---|---|---|
| A01 | Une salle peut-elle avoir piège et monstre ? | Oui après setup, pour respecter les tests actuels ; décider avant changement |
| A02 | User a-t-il une initiative aléatoire ? | Non au MVP ; maintenir priorité actuelle ; option d'équilibrage ultérieure |
| A03 | Les raiders arrivent-ils en groupe ? | Successifs au MVP, groupes simultanés phase 3 |
| A04 | Une action en couloir ? | Non par défaut ; éventuels événements explicites |
| A05 | Les ordres consomment-ils l'action de User ? | Non au MVP, à confirmer ; limiter à la fenêtre de décision |
| A06 | Sauvegarde pendant un raid ? | Non au MVP ; reprise intra-raid après sérialisation World/RNG/états |
| A07 | Durées de statuts en rounds ou ticks ? | Ticks tant que moteur actuel ; expliciter les expirations |
| A08 | Histoire linéaire ou branches ? | Trame principale et branches locales ; lore et fins à définir |
| A09 | Plateforme et packaging ? | Windows x64, prototype Electron ; aucune migration de moteur obligatoire |
| A10 | Économie et rythme de progression ? | Valeurs actuelles d'abord ; mesurer puis équilibrer par simulation et sessions |

### Definition of Done

Une US est terminée lorsque ses critères d'acceptation sont vérifiés, ses tests sont présents et verts, les erreurs laissent l'état intact, le rendu utilise les DTO sans calcul métier dupliqué, le document UX et les contrats sont mis à jour si nécessaire, et aucune régression de sauvegarde n'est introduite. Les exigences non applicables à une US doivent être signalées, pas ignorées.

### Périmètre MVP et hors scope

Le MVP livre une boucle de jeu complète et stable, avec au moins une partie de plusieurs jours incluant un piège, une bataille, un couloir, un bilan et une sauvegarde restaurée. L'alpha desktop ajoute une version autonome. Les groupes complexes, équipement complet, chapitres narratifs, packs et outils avancés arrivent par incréments. Multijoueur, comptes distants, boutique réelle, cloud, mobile, génération IA et moteur graphique 3D sont hors scope sauf décision future explicite.

### Documents de référence

- [README.md](https://github.com/Gaetan1303/Game-Reprise/blob/cb6f9ceba85be9100504ef2d58bda1990ff00372/README.md).
- [Design patterns](https://github.com/Gaetan1303/Game-Reprise/blob/cb6f9ceba85be9100504ef2d58bda1990ff00372/docs/design-patterns.md).
- [Invasion roadmap](https://github.com/Gaetan1303/Game-Reprise/blob/cb6f9ceba85be9100504ef2d58bda1990ff00372/docs/invasion-roadmap.md).

