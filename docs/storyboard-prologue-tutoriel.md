# Storyboard — Prologue & Tutoriel (*Royaume Déchu*)

**Statut :** Spécification UX & Narrative (Phase MVP / Refactorisation UI)  
**Cible technique :** Intégration avec `GamePhase`, `EncounterState`, `NarrativeOverlay` et commandes moteur  
**Cadre narratif :** *Royaume Déchu* — L'éveil à La Brèche-Sèche (15 ans après la Purge des Marches)

---

## 1. Principes d'intégration UX & Moteur

Ce storyboard est conçu pour accompagner la refactorisation de l'interface vers les vues **Dungeon Command Center** et **Tactical Encounter**, tout en respectant les règles strictes du cahier des charges :

1. **Orthogonalité narrative (`NarrativeOverlay`) :** Les dialogues du tutoriel s'affichent en surimpression (`awaiting-choice` / `resolving`) sans corrompre la `GamePhase` sous-jacente (`setup`, `day`, `night`, `report`).
2. **Tutoriel non bloquant et rejouable (`US 6.1`) :** Un bouton **« Passer le tutoriel »** reste accessible à tout moment. Il initialise directement un état de départ valide (1 piège + 1 monstre sur 2 étages distincts, ressources de base) et positionne le flag `TUTORIAL_SKIPPED = true`.
3. **Apprentissage par l'action (Guided Highlight) :** Plutôt que de longs pavés de texte, **Kael — seule interlocutrice du tutoriel —** verrouille temporairement les boutons non pertinents (`disabled` avec tooltip explicatif) pour guider le clic vers l'action attendue. Après la fin du prologue, **Sœur Sylas** prend le relais comme assistante permanente.
4. **Règle d'or de *You* :** Dès la première rencontre, l'interface doit rendre évident que le héros (Loki) **n'a pas de barre de PV**, agit en premier, et commande depuis le Nexus.

---

## 2. Vue d'ensemble du flux du Prologue (5 Séquences)

```mermaid
flowchart LR
  S1[S1. Éveil & Setup<br/>GamePhase: setup] --> S2[S2. Les Ruines<br/>GamePhase: day]
  S2 --> S3[S3. L'Alerte Nocturne<br/>GamePhase: night / trap]
  S3 --> S4[S4. Premier Sang<br/>GamePhase: night / battle]
  S4 --> S5[S5. Bilan & Pacte<br/>GamePhase: report -> day]
```

| Séquence | Phase métier | Écran principal | Interlocuteur | Mécanique enseignée |
| :--- | :--- | :--- | :--- | :--- |
| **S1. L'Éveil dans la Cendre** | `setup` | Écran de création | Kael | Choix de classe (Architecture de l'Âme), difficulté, placement initial obligatoire (`US 1.1`). |
| **S2. Le Bastion en Ruine** | `day` | Command Center | Kael | Lecture des ressources (`Gold`, `Mana`, `Energy`, `LE`), prévision économique, `End Day` (`US 2.1`, `2.4`). |
| **S3. L'Intrusion (Piège)** | `night` (`trap`) | Tactical Encounter | Kael | Progression par étages, déclenchement de piège (`room_entry`), passage en couloir (`US 3.2`, `3.3`). |
| **S4. La Cicatrice de Sang** | `night` (`battle`) | Tactical Encounter | Kael | Initiative (`You` en 1er), sort du héros, ordre gratuit à un allié, absence de PV du héros (`US 4.1`–`4.5`). |
| **S5. Les Murmures du Neuvième** | `report` $\rightarrow$ `day` | Bilan Nocturne & Diary | Sœur Sylas | Lecture du rapport, capture/recrutement (`Roster`), découverte du premier indice narratif, enlèvement de Kael (`US 3.5`, `5.3`). |

---

## 3. Découpage détaillé des scènes (Plan par plan)

---

### Séquence 1 — L'Éveil dans la Cendre (`GamePhase: setup`)

* **Objectif UX :** Remplir les conditions de validation de `start-game` (nom, classe, difficulté, 1 piège et 1 monstre sur 2 étages distincts) en les habillant narrativement.
* **Déclencheur :** Lancement d'une nouvelle partie (`US 1.1`).
* **UX révisée (implémentée) :** la configuration vient d'abord — le joueur saisit son nom, choisit sa classe et sa difficulté, place son piège et son monstre sur l'écran de setup — puis **l'histoire débute après `start-game`** : les plans 1.1 et 1.2 sont joués en `NarrativeOverlay` au-dessus du **Dungeon Command Center** (flags `PROLOGUE_STARTED`, étape `prologue-awakening` de `packages/content/src/narrative.ts`).

#### Plan 1.1 — Ouverture narrative (Overlay plein écran)
* **Visuel :** Fond sombre texturé (ruines enfumées de La Brèche-Sèche). Portrait de **Kael** (armure usée, regard vigilant) à gauche.
* **Texte (Kael) :**
  > *« Respirez doucement, Seigneur. Le rituel vous a arraché aux cendres, mais votre corps est lié au Nexus. Quinze ans ont passé depuis la Purge des Marches… Malakor croit notre lignée éteinte. Il doit continuer de le croire. »*
* **Action joueur :** Clic sur `[Continuer]` (ou `[Passer le tutoriel]`).

#### Plan 1.2 — Définition de l'Architecture de l'Âme (Sélection Héros)
* **Visuel :** Panneau de configuration du héros mis en avant.
* **Texte (Kael) :**
  > *« La Nuit du Siphonnage a laissé un vide en vous — la Cicatrice de Sang. Quelle forme allez-vous donner à ce qui reste de votre essence ? »*
* **Interaction UX :**
  * Le joueur choisit son nom (défaut : `Loki`), sa classe (`Warden`, `Arcanist`, `Tactician` avec affichage clair des passifs) et la difficulté (`Casual`, `Normal`, `Brutal`).
  * **Feedback UX :** Les modificateurs de difficulté s'affichent en clair avant validation (`CA-3` de `US 1.3`).

#### Plan 1.3 — Première ligne de défense (Contrainte Setup)
* **Visuel :** Schéma simplifié des 2 premiers étages de La Brèche-Sèche. Le bouton `Start Game` est désactivé avec l'infobulle explicite : *"Requiert 1 piège et 1 monstre sur deux étages distincts"* (`CA-3` de `US 1.1`).
* **Texte (Kael) :**
  > *« Des charognards de Kuro-Eden rôdent déjà autour du brouillage. Placez une fosse à pieux à l'entrée et postez une créature au second palier. Sans ça, nous ne passerons pas la nuit. »*
* **Interaction UX :**
  1. Le joueur sélectionne **Étage 1** $\rightarrow$ clique sur `Place Trap` (Fosse à pieux).
  2. Le joueur sélectionne **Étage 2** $\rightarrow$ clique sur `Place Monster` (Slime / Goule des cendres).
  3. Dès que les deux conditions sont remplies, le bouton `Start Game` s'illumine.
* **Commande émise :** `set-hero`, `set-difficulty`, `place-trap`, `place-monster`, puis `start-game`.
* **Flags posés :** `PROLOGUE_STARTED = true`.

---

### Séquence 2 — Le Bastion en Ruine (`GamePhase: day`)

* **Objectif UX :** Présenter le **Dungeon Command Center**, la barre de ressources supérieure, l'inspecteur latéral et le bouton `End Day`.
* **Déclencheur :** Transition réussie vers `GamePhase: day`.

#### Plan 2.1 — Tour d'horizon du Command Center
* **Visuel :** L'interface principale s'affiche. Un halo met en surbrillance la **barre supérieure** (`Day 1 • Gold • Mana • Energy • LE • Threat`).
* **Texte (Kael) :**
  > *« Voici l'état de La Brèche-Sèche. Nos réserves d'or sont maigres, mais le Nexus canalise assez de Mana et d'Énergie pour soutenir vos sorts. Surveillez la jauge de Menace : si elle grimpe trop vite, les radars d'Ouroboros perceront notre brouillage. »*
* **Action joueur :** Clic sur `[Compris]`.

#### Plan 2.2 — Inspection et Bilan prévisionnel
* **Visuel :** Le halo se déplace sur la **colonne centrale/droite (Inspecteur & Bilan prévisionnel)**, puis sur la barre de navigation inférieure (`Dungeon | Hero | Roster | Town | Amenities | Diary`).
* **Texte (Kael) :**
  > *« Chaque salle a un coût d'entretien. Consultez toujours le bilan prévisionnel avant de clore la journée, ou vous vous réveillerez les coffres vides. Pour ce soir, nos défenses sont en place. »*
* **Interaction UX :**
  * Les onglets `Town` et `Amenities` affichent un cadenas léger avec le motif *"Disponible au Jour 2"* (`CA-3` de `US 7.1`).
  * Le bouton **`End Day`** pulse doucement.
* **Action joueur :** Clic sur **`End Day`**.
* **Commande émise :** `end-day` (aplique l'économie une seule fois et génère le premier raid nocturne).

---

### Séquence 3 — L'Intrusion Nocturne (`GamePhase: night`, `EncounterState: trap` $\rightarrow$ `corridor`)

* **Objectif UX :** Introduire la vue **Tactical Encounter**, la progression des raiders par étage, le déclenchement automatique d'un piège `room_entry` et la transition explicite par couloir (`Under-salle`).
* **Déclencheur :** Début de la nuit 1. Un raider unique (`Éclaireur de Kuro-Eden`) entre à l'Étage 1.

#### Plan 3.1 — Déclenchement du piège
* **Visuel :** Vue **Tactical Encounter**. À gauche : l'icône du piège de l'Étage 1. À droite : portrait et barre de PV de l'`Éclaireur de Kuro-Eden`. Le journal de combat en bas affiche la séquence ordonnée.
* **Texte (Kael) :**
  > *« Il a mordu à l'hameçon ! Votre piège d'entrée se déclenche avant même qu'il ne puisse dégainer. »*
* **Comportement moteur & UX :**
  * Le piège inflige des dégâts et applique un statut (`Entangled` ou `Bleeding`), visible sous le portrait du raider avec sa durée en ticks (`US 4.4`).
  * Comme aucun monstre ne partage l'Étage 1, l'état passe en `corridor` (`US 3.2` / `3.3`).

#### Plan 3.2 — Traversée du couloir (`Under-salle`)
* **Visuel :** Bannière de transition claire au centre : *"Étage 1 franchi $\rightarrow$ Descente vers l'Étage 2"*. Les boutons de combat sont masqués ; seul **`Advance Raid`** est actif.
* **Texte (Kael) :**
  > *« Il est blessé, mais il continue de descendre vers le second palier où attend notre créature. Préparez-vous à intervenir depuis le Nexus. »*
* **Action joueur :** Clic sur **`Advance Raid`**.
* **Commande émise :** `advance-raid`.

---

### Séquence 4 — La Cicatrice de Sang (`GamePhase: night`, `EncounterState: battle`)

* **Objectif UX :** Enseigner la disposition spatiale du combat (`US 4.5`), la priorité de *You*, l'absence de PV du héros, l'utilisation d'un sort et l'ordre gratuit aux alliés (`A05`).
* **Déclencheur :** Entrée du raider blessé à l'Étage 2 face au monstre et à Kael (si équipée dans `raidEquipped`).

#### Plan 4.1 — Lecture du champ de bataille et statut de *You*
* **Visuel :** Mise en évidence du **bloc Alliés (à gauche)** et du **bloc Ennemis (à droite)**. Sous le monstre allié se trouve le conteneur du **Nexus (`You` + `Kael`)**. La barre d'initiative en haut montre le portrait de `You` en position 1.
* **Texte (Kael) :**
  > *« Regardez votre projection dans le Nexus, Seigneur. Vous n'avez pas de points de vie : tant que nos défenses tiennent, l'ennemi ne peut pas vous atteindre. Et votre esprit frappe toujours en premier. »*
* **Vérification UX (`T15`) :** Aucune barre de PV n'est affichée sur la carte de `You`, uniquement `Mana` et `Energy`.

#### Plan 4.2 — L'action du Maître (`Cast Spell`)
* **Visuel :** La barre d'actions inférieure met en surbrillance l'onglet **`Spells`**. L'onglet **`Items`** est grisé avec la mention *"Indisponible (Phase 3)"* (`CA-4` de `US 4.7`).
* **Texte (Kael) :**
  > *« Puisez dans votre Cicatrice de Sang. Lancez un sort sur l'éclaireur pour briser sa garde. Vous n'avez droit qu'à une seule action consommante par tour. »*
* **Interaction UX :**
  1. Le joueur sélectionne le sort de base (ex. *Éclat d'Ombre*) et clique sur l'`Éclaireur`.
  2. Le journal affiche les dégâts ; le bouton `Spells` passe en état utilisé pour ce tour (`CA-2` de `US 4.2`).

#### Plan 4.3 — Le Commandement Tactique (`Command`) et Fin de Tour
* **Visuel :** Le bouton **`Command`** reste actif (ordre non consommant au MVP, `A05`).
* **Texte (Kael) :**
  > *« Votre sort est lancé, mais vous pouvez encore orienter nos troupes sans dépenser d'énergie. Désignez une cible à notre créature, puis terminez votre tour. »*
* **Interaction UX :**
  1. Le joueur utilise `Command` pour cibler l'`Éclaireur` (un indicateur de cible apparaît sur l'ennemi).
  2. Le joueur clique sur **`End Turn`**.
  3. L'IA résout les activations du monstre allié (qui achève ou neutralise le raider) et affiche l'écran de fin de bataille (`CA-3` de `US 7.3`).
* **Commandes émises :** `cast-spell`, `battle-command`, `end-battle-turn`.

---

### Séquence 5 — Les Murmures du Neuvième (`GamePhase: report` $\rightarrow$ `day`)

* **Objectif UX :** Clôturer la boucle jour/nuit, présenter le **Bilan Nocturne**, introduire la distinction tactique/narrative de la capture (`US 3.5`, `5.3`) et ouvrir la trame de *Royaume Déchu*.
* **Déclencheur :** Victoire du combat et fin du raid nocturne.

#### Plan 5.1 — Le Rapport Nocturne (`GamePhase: report`)
* **Visuel :** Écran **Bilan du Raid** affichant : Raiders vaincus/capturés, `Gold` récupéré, `LE` (Essence Vitale) absorbée par la Cicatrice, et `XP` gagnée par le héros.
* **Texte (Sœur Sylas — savante aux yeux bandés, assistante fidèle du Seigneur, tenant un registre) :**
  > *« Le calme retombe sur La Brèche-Sèche. Votre Cicatrice a absorbé l'essence résiduelle de l'intrus… mais regardez ce qu'il portait sur lui : une carte menant droit jusqu'ici, tracée à l'encre de Kuro-Eden. Quelqu'un attire délibérément ces proies vers votre donjon. »*
* **Interaction UX :**
  * Si le raider a été capturé, une mention explicite précise : *"Prisonnier transféré vers le Roster (statut : Captif — aucun lien narratif actif)"* (`CA-4` de `US 3.5`).
  * Le bouton **`Return to Dungeon`** devient actif.

#### Plan 5.2 — Retour au Jour 2 et premier choix narratif (`NarrativeOverlay`)
* **Visuel :** Retour au **Dungeon Command Center** (Jour 2). Les onglets `Hero`, `Roster`, `Town` et `Diary` sont désormais déverrouillés. Une notification pulse sur `Diary` et ouvre un dialogue court.
* **Texte (Sœur Sylas) :**
  > *« Nous avons survécu à la première nuit, mais ce n'est qu'un début. Comment devons-nous agir face à cette mystérieuse "bienfaitrice" qui nous envoie des intrus ? »*
* **Choix joueur (`StoryFlags`) :**
  * **Choix A :** *"Exploiter cette manne. Préparons des pièges plus mortels pour récolter leurs essences."* $\rightarrow$ `FLAG_PRAGMATIC_LORD = true`, `+10 Gold`.
  * **Choix B :** *"Rester sur nos gardes. Inspectons chaque cadavre pour découvrir qui nous manipule."* $\rightarrow$ `FLAG_INVESTIGATE_SISTER = true`, `+1 Indice dans le Diary`.

#### Plan 5.3 — L'Ombre aux Ruines : l'enlèvement de Kael (clôture du prologue)
* **Visuel :** Juste après le choix, cutscene courte en `NarrativeOverlay` plein écran : une silhouette émerge des ruines fumées, emmène **Kael** dehors sans que le joueur n'ait pu agir, puis disparaît dans le brouillard.
* **Texte (Sœur Sylas) :**
  > *« Kael ! … Ne sortez pas, Seigneur. Cette ombre a laissé la même trace d'encre que la carte. Elle disait votre nom en s'éloignant. Nous récupérerons ce qui nous appartient — mais la nuit prochaine, ce sera nous qui frapperons. »*
* **Canon narratif & flags (`StoryFlags`) :**
  * **Kael est emmenée par le « méchant »** (antagoniste non nommé au MVP) : `FLAG_KAEL_TAKEN = true`.
  * Cet enlèvement **débloque le contenu NTR** (couche de contenu adulte, paramétrable et facultative — voir le cadre du cahier des charges) : `FLAG_NTR_UNLOCKED = true`.
  * Kael devient une **cible de capture à retrouver** dans les invasions suivantes : les PNJ narratrices (**Kael, Vaelen, Sœur Sylas**) sont des femmes et des **raiders capturables** à terme.
  * **Sœur Sylas devient l'assistante permanente du joueur** : c'est elle qui commente tous les écrans et systèmes à partir du Jour 2 ; Kael n'apparaît plus.
* **Clôture du Tutoriel :**
  * Affichage d'un bandeau discret : *"Prologue terminé — Sauvegarde automatique disponible"*.
  * Positionnement de `PROLOGUE_DONE = true`. Le joueur a désormais le contrôle total de la boucle de jeu.

---

## 4. Checklist de recette UX pour le développeur

Pour valider ce storyboard lors de ta refactorisation UX (en complément de la matrice `T01`–`T42` du cahier des charges) :

- [ ] **Interruption propre :** Cliquer sur *« Passer le tutoriel »* à n'importe quel plan (1.1 à 5.3) nettoie l'overlay narratif, garantit un état de jeu valide au Jour 1 ou Jour 2, et ne laisse aucun bouton verrouillé.
- [ ] **Résistance au rafraîchissement (`F5`) :** Si le joueur recharge la page en plein tutoriel (hors raid au MVP), l'étape narrative courante est restaurée depuis les `StoryFlags` sans rejouer les gains de ressources.
- [ ] **Clarté du ciblage :** Lors du Plan 4.2 et 4.3, le survol d'une action affiche immédiatement les cibles valides en surbrillance et grises les cibles interdites (dont `You`).
- [ ] **Navigation clavier :** Toutes les étapes du tutoriel (validation de dialogue, choix de salle, sélection de sort, `End Turn`) sont franchissables sans souris (`US 7.4`).
- [ ] **Cohérence DTO :** Aucun texte du tutoriel ne hardcode de valeurs numériques (coût d'un piège, dégâts d'un sort) qui pourraient diverger des catalogues de `packages/content`.
---

## Annexe A — Ancrage technique (état du dépôt après PR #6, `6f4f277`)

Cette annexe relie chaque élément du storyboard au code réellement présent, et
signale ce qui reste à construire. Les références de cahier des charges
renvoient à [`docs/cahier.md`](cahier.md).

### A.1 Éléments déjà en place

| Élément du storyboard | Ancrage réel |
| :--- | :--- |
| Commandes S1 : `set-hero`, `set-difficulty`, `place-trap`, `place-monster`, `start-game` | `DungeonActionId` (`packages/contracts/src/rooms.ts`) + actions de room ; validation « 1 piège + 1 monstre sur 2 étages distincts » dans `apps/api/src/gameState.ts` (`resolveEndDay` / `start-game`) |
| Commandes S2 : `end-day` | `DungeonActionId` ; applique l'économie une seule fois puis démarre le raid nocturne (`startNightRaid`) |
| S3 : `EncounterState: trap` → `corridor`, déclenchement `room_entry` | `packages/sim/src/encounterState.ts` (`idle/trap/battle/corridor/complete`, transitions `trap → corridor`) ; pièges `room_entry` traités avant les monstres dans `raidSim.step()` |
| S3 : `advance-raid` | `DungeonActionId` ; seule action autorisée en couloir (voir `RAID_COMMANDS`, `apps/api/src/gameState.ts`) |
| S4 : `EncounterState: battle`, initiative, *You* sans PV, une action joueur par activation | `packages/sim/src/battleSim.ts` : lord discriminé sans PV (`BattleLord`), `activeActorId`/`turnIndex`, `playerActionUsed`, initiative lord ≥ 12 |
| S4 : `cast-spell`, `battle-command`, `end-battle-turn` | `DungeonActionId` + whitelist serveur (`/dungeons/demo/battle/actions`) |
| S4 : ordre gratuit à un allié (Command, A05) | `battle-command` non consommant : gating sur `castSpell`/`shadowStrike` uniquement (`battleSim.ts`) |
| S4 : Slaves équipées présentes au combat | `raidEquipped`/`raidHp`/`raidMaxHp` + `equippedSlaveAllies` (`gameState.ts`), seed `kind: 'ally'` dans `raidSim.startBattle` |
| S5 : rapport de raid, capture → Roster | `getRaidReport`, `resolve-capture` (`enslave`/`resurrect`), `listRaidReports` |
| Personnages héroïques : Warden / Arcanist / Tactician ; difficultés Casual / Normal / Brutal | `packages/content/src/skills.ts` (`classId`), `packages/contracts/src/rooms.ts` (`difficulty`) |
| Rendu combat dédié (S4, blocs Alliés/Ennemis, ordre d'initiative) | `apps/web/src/ui/combat.js` + `apps/web/src/styles/combat.css` (refactorisation PR #6) |

### A.2 Éléments à construire (CIBLE)

| Élément du storyboard | État | Point d'ancrage proposé |
| :--- | :--- | :--- |
| `GamePhase` (setup/day/night/report) | Le cahier la définit (CIBLE, `docs/cahier.md`) ; le DTO expose aujourd'hui `view: GameView` | Soit introduire `GamePhase` dérivé côté API, soit mapper S1→`starter-setup`, S2→`main-menu`/`dungeon-manager`, S3/S4→`raid`, S5→`raid-diary`/`capture-resolution` |
| `NarrativeOverlay` | **Implémenté** (`apps/web/src/ui/narrative.js`) : overlay non bloquant au-dessus de toutes les vues, bouton « Passer le tutoriel » toujours visible, rendu piloté par `dungeon.narrative` du DTO | Highlights guidés (`disabled` + tooltip) encore à câbler sur les étapes S1/S2 |
| Tutoriel passable / `TUTORIAL_SKIPPED` | **Implémenté** : action `skip-tutorial` (hors raid), flag `TUTORIAL_SKIPPED` + `PROLOGUE_DONE`, overlay nettoyé | Rejouabilité complète (relance du prologue) à prévoir |
| `StoryFlags` (`PROLOGUE_DONE`, `FLAG_KAEL_TAKEN`, `FLAG_NTR_UNLOCKED`, choix A/B du Plan 5.2) | **Implémenté** : `GameState.storyFlags` (+ compteur `storyClues`), exposés dans le DTO, persistés dans les sauvegardes | Conséquences des flags sur le gameplay (contenu NTR, quêtes) à venir |
| Étapes narratives du prologue | **Implémenté** : catalogue `packages/content/src/narrative.ts` (`prologue-awakening` → `prologue-abduction`), actions `narrative-continue` / `narrative-choice`, hooks sur `start-game`, premier piège/couloir/combat de la nuit 1 et fin du raid 1 | Faire diverger les suites narratives (chapitres suivants) |
| Ressources `Energy` et `LE` (Plan 2.1) | CIBLE du cahier ; le DTO expose `gold`, `mana`, `threat`, `réputation` | Étendre `dungeonDto` le moment venu ; ne pas hardcoder dans l'UI |
| Onglets Town/Amenities verrouillés « Jour 2 » (Plan 2.2) | Non verrouillés actuellement | Gating côté `GameView`/DTO à la refactorisation US 7.1 |
| `Items` grisés « Phase 3 » (Plan 4.2) | Absent | Simple entrée désactivée dans la barre d'actions de combat (`ui/combat.js`) |
| Sélection de cible (survol → cibles valides, Plan 4.2/4.3) | Non implémenté | `ui/combat.js` : filtrage des acteurs ciblables via `BattleActorDto.kind`/`side` (le lord n'est jamais ciblable, déjà garanti par le moteur) |

### A.3 Points d'attention

1. **Cohérence de toponymie (tranché).** **La Brèche-Sèche est la région**, et
   **Helliyard est le nom du donjon** : les deux appellations coexistent donc
   sans conflit — le joueur s'éveille dans la région de La Brèche-Sèche, et les
   textes du tutoriel désignent son domaine comme Helliyard. Les factions
   (Kuro-Eden, Ouroboros) et les PNJ (Kael, Vaelen, Sœur Sylas) restent
   à ajouter dans `packages/content` avant d'écrire les catalogues de
   dialogues.
2. **Canon narratif des PNJ (tranché).**
   - **Kael, Vaelen et Sœur Sylas sont des femmes** et seront des **raiders
     capturables** à terme (cibles des invasions futures, au même titre que le
     roster).
   - **Kael est la seule PNJ du tutoriel** ; le corps du storyboard a été
     révisé en conséquence (les répliques initialement attribuées à Vaelen sont
     désormais portées par Kael).
   - **À la fin du prologue (Plan 5.3), Kael est emmenée par le « méchant »** :
     `FLAG_KAEL_TAKEN = true`, ce qui **débloque le contenu NTR**
     (`FLAG_NTR_UNLOCKED = true`, couche adulte facultative). Kael devient une
     cible à retrouver/capturer dans les invasions suivantes.
   - **Sœur Sylas est l'assistante permanente du joueur** à partir du Jour 2 :
     elle commente tous les écrans et remplace Kael comme voix du tutoriel
     achevé. Implémentation prévue : un module `ui/narrative.js` piloté par des
     séquences dont l'intervenante courante dépend des `StoryFlags`.
3. **Ombre portée du package `lust` (feat `fc556e8`).** Les états de LUST et les
   wounds/saignement de `packages/lust` peuvent habiller S4 (statuts visibles
   sous le portrait du raider, `US 4.4`) ; la machine n'est pas encore branchée
   sur `battleSim`, qui émet ses statuts et violations via `effects` et les
   événements de domaine.
4. **Ne jamais hardcoder les valeurs.** Conformément à la checklist §4 : coûts
   et dégâts affichés par le tutoriel doivent venir des DTO
   (`RoomAction.label` contient déjà le coût, ex. « 250 Gold ») et des
   catalogues de `packages/content`.
