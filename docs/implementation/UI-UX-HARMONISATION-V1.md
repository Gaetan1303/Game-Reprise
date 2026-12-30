# Harmonisation UI/UX V1

Base f0a6ec4a72e1533200ff68b3372e640f3f005859, origin/main. Branche feat/ui-ux-harmonisation-v1. [Captures de référence](ui-ux-v1/avant) · [Piège](ui-ux-v1/piege.json) · [Raid](ui-ux-v1/raid.json).

## Lot 0 · Inventaire

Lecture de README, cahier (boucles, combat, UX, sauvegarde), UI_UX, URBAN-COMBAT, NARRATIVE, rapport dialogue et documentation JRPG. Entrée index.html → main.js → pages et composants ui. Contrats actions, rooms, characters, world, city, dialogue, narrative, hero-architecture et hero-progression. Les projections du serveur complètent les contrats. Le rendu utilise app.css, base, realm, helliyard, combat, urban-combat, jrpg et les feuilles spécialisées.

## Matrice de référence

[Index détaillé des actions](ui-ux-v1/actions.json) et [exemples du raid](ui-ux-v1/raid.json) et [du piège](ui-ux-v1/piege.json).

L’index regroupe 279 déclarations statiques issues des projections TypeScript et des catalogues de dialogue. Les expressions sont conservées sous forme de texte avec leur emplacement source. Les lignes correspondent aux sites de déclaration, y compris les variantes d'une même commande. Les paramètres des actions générées en boucle dépendent de la partie. Les champs absents sont indiqués par null. Pour worldAction, le motif fourni détermine la disponibilité. Les coûts peuvent figurer dans le libellé. Les contrôles construits directement dans le navigateur et les identifiants dynamiques sont décrits dans les tableaux.

Chaque ligne décrit une famille paramétrée. Pour chaque instance, le libellé, le coût, la disponibilité et le motif sont ceux de l'action DTO. Les paramètres ci-dessous identifient les variantes, les JSON conservent les objets complets. Le routage de game-api.js ajoute les reçus définis par le serveur. Les commandes de salle incluent roomId dans l'URL.

| Contexte | Action et ID | Payload et cible | Coût et disponibilité | Résolution |
|---|---|---|---|---|
| Départ | begin-onboarding, commit-character, commit-origin, commit-awakening, set-difficulty, start-game, skip-tutorial | nom, origine et allocation, signature, difficulté, défenses | étape et prérequis du prologue | première journée |
| Domaine | open-slave-rooms, open-dungeon-manager, open-buildings, open-amenities, upgrade-research, end-day | action du menu, ritual interrupt ou continue si proposé | or, position, rituel | gestion ou nuit |
| Navigation | main-menu, quick-menu, open-world-map, open-hero, open-inventory, open-journal, open-guidebook, open-encyclopedia, open-raid-diary, open-slave-packs | navigation DTO | accès courant | vue ou fiche |
| Salles | build-room, open-room, move-room-up, move-room-down, upgrade-room, edit-layout, place-monster, place-trap, buy-trap, remove-trap, replace-trap, arm-trap, disarm-trap, remove-occupant, train-monster, evolve-monster | room.actions et occupant | prix, place, état | plan et modale |
| Résidents | assign-slave, unassign-slave, post-slave, recall-slave, train-slave, train-slave-lust, assign-slave-job, assign-slave-task, recover-slave, toggle-slave-raid, train-slave-skill, train-slave-stat, hold-scene | résident, chambre, acte, tâche ou talent | disponibilité, mission, ressources | fiche et scène |
| Services | build-amenity, enter-amenity, back-to-amenities, back-to-town, enter-town-location, open-town, open-npcs, open-church, open-merchants, open-factions, open-faction-war, open-sewer | lieu et service | horaire, position, accès | retour quartier |
| Voyage, villages, ville, guilde | world-travel, world-resolve-travel, world-open-place, city-explore, world-investigate, world-guild, world-rest, city-resolve-event | destination, encounterId, choice, district, step, contractId, requestId et expectedRevision selon commande | minutes et retour, rang, événement | trajet, activité, remise ou rencontre |
| Atelier et marché | construct-building, upgrade-building, craft-item, craft-domain-item, use-domain-consumable, use-consumable, purchase-spell, purchase-treasure, purchase-trap, purchase-market-slave, sell-slave | bâtiment, recette, quantity si > 1, objet ou résident | stock, or, niveau | réserve, bilan ou refus |
| You, sanctuaire | set-hero, set-portrait, allocate-stat, unlock-skill, upgrade-skill, equip-skill, unequip-skill, upgrade-spell, toggle-prepared-spell, equip-equipment, unequip-equipment, give-slave-item, remove-slave-item, open-sanctuary, soul-action, sin-learn | fiche, équipement, id, mode, préparation, pacte, pardon | PG, PS, conditions du catalogue | fiche et historique |
| Expédition | mission-start, mission-archive | agentIds, kind, version, targetId si prise de contrôle, missionId à l'archivage | effectif, disponibilité, cible | mission, rapport |
| PNJ | urban-start, npc-hypnotize, start-dialogue, dialogue-action, end-dialogue | npcId, dialogueId, revision, actionId | accès, chance, coût, contexte | combat, dialogue ou fermeture |
| Dialogue | greet, discuss, gift, seduce, private-meeting, hypnotize, apologize, lust-*, context:*, turnin:*, taverniere-quest-*, tsunade-quest-* | actionId dans dialogue-action | minutes, COH, or, indices, décisions et prérequis | réplique, incident, reprise ou choix |
| Narration | narrative-continue, narrative-choice, narrative-start, narrative-advance, narrative-interrupt, narrative-resume, narrative-checkpoint, narrative-abandon | stepId ou instanceId, revision, choice | scène et choix accessibles | historique et checkpoint |
| Sauvegarde | save-load, réglages, sauvegarde locale, reprise | slot, export et import | verrou de la phase | nouvelle projection, reprise du dialogue |
| Raid | advance-raid, continue-raid, continue-domination, resolve-capture, return-to-dungeon | choix kiss, enslave, resurrect ou suite fournie | phase, cause et blocage | vague suivante, bilan ou retour |
| Piège | trigger-trap, continue-trap, end-battle-turn | trapId puis commandes de phase | piège armé, sélection, intervention, résultat | validation puis salle ou combat |
| Donjon | simple-strike, shadow-strike, battle-command, end-battle-turn | cible implicite ou actorId, targetId, act attack, magic, special, lust, limit | 0, énergie, jauges, tour | action, ordre ou passage |
| Ville, monstre, quête | urban-action | battleId, round, turnIndex, action simple-attack, attack, command, item, flee, end-turn | tour, compagnon, stock, énergie | combat, fuite, fin de tour |
| Décision urbaine | urban-select-companion, urban-resolve, urban-capture, urban-pact-start, urban-pact-contract, urban-pact-scene, urban-pact-conclude, urban-pact-cancel, urban-leave | identifiant, décision, étape et révision du DTO | résultat et phase | transfert, pacte, refus, retour ou épilogue |

### LUST et héritages

| Contexte | ID | Cible et paramètres | Coût et blocage | Résultat |
|---|---|---|---|---|
| Raid et piège | lust-impulse | raider courant | gratuit, tour, plafond | Luxure |
| Raid | sin-lust-act | act fingers, edge, correction, break, targetId et resistance selon variante | COH, talent, jauge, résistance | effet et statut |
| Piège | sin-lust-act | correction et targetId | COH, talent, intervention | dégâts et statut |
| Raid et piège | cast-spell | spellId, target, targetId, effect, magnitude, durationTicks, cooldownTicks, costLabel et métadonnées intégrales | préparation distincte, PM, recharge, cible | sort, journal et scène |
| Ville | urban-action | action lust-impulse, correction, break ou spell, targetId et resistance selon action | tour, talent, coût affiché | effet, victoire ou résolution |
| PNJ et résident | npc-lust-act, train-slave-lust | npcId ou résident et act | accès, emprise, palier, plafond | scène et jauges |

Le grimoire couvre Sang, Vide, Bêtes, Âmes, Esprit, Lois, Ombres, Surface et Hybride. La préparation et les restrictions de chaque pouvoir viennent du DTO. Exemple réel de Sang et de Spank dans les deux relevés JSON. Le bouton de fin de tour reste indépendant de la sélection. L'entrée advance-raid désactivée pendant l'intervention existe dans le DTO global. La vue tactique masque la barre globale pendant cette phase. Tab, Entrée, Espace, Échap, flèches des onglets et fermeture native sont les entrées clavier existantes. Les filtres et l'inspection sont locaux.

## Lot 1 · Caractérisation

Build initial 11 265 fichiers. Parcours navigateur de référence sur 3127 avec les fixtures de production. Domaine, atelier, donjon, inventaire, piège, intervention, raid, correction LUST, progression, dialogue et victoire de Kuroba. Six tests passés avant refonte, puis répétition du parcours de référence pour conserver les actions exactes.

### Compléments de la matrice

| Contexte | ID | Payload et cible | Disponibilité et motif | Résolution |
|---|---|---|---|---|
| Prologue | continue-onboarding, back-onboarding | étape active | progression initiale | étape suivante ou précédente |
| Défenses initiales | place-monster, place-trap, arm-trap, remove-occupant | roomId et occupantId | emplacement et coût du DTO | aperçu et validation |
| Navigation et récupération | open-villages, resume-encounter | destination, rencontre active | accès et rencontre | lieu ou événement |
| Gestion de la ville | city-infiltrate, city-adventure-choice, city-abandon-adventure, city-plant-chaos-seed, city-audience, city-conquer, city-govern | action de ville, requestId et expectedRevision | conditions du quartier, de la faction ou de l'aventure | journal et nouvelle projection |
| Équipement | create-equipment-loadout, rename-equipment-loadout, activate-equipment-loadout, delete-equipment-loadout | configuration et nom | accès à la fiche et sélection | équipement actif ou configuration |
| Péchés | sin-pardon, sin-full-pardon, sin-nap, sin-craft-mold, sin-craft-onahole, sin-use-onahole | péché, objet ou emplacement | talent, coût et contexte du DTO | progression, repos ou objet |
| Options PNJ | npc-setting, npc-service, npc-seduce, npc-infiltrate, npc-geass, npc-purify, npc-break, npc-satisfy, npc-corrupt, npc-recruit-dette | ntr, npcId et paramètres du service ou de l'action | accès, ressources, étape de relation | fiche, dialogue ou recrutement |
| Capture | perform-domination, continue-domination | acte ou étape de scène | type de capture et progression | scène ou résolution |
| Contrats | urban-contract | receiptId, revision, key | disponibilité et degré | signature, rôle, spécialisation ou rupture |

Les routes enregistrées dans game-api.js décrivent les commandes possibles. La présence d'un bouton dépend de la projection et de la page. Pour le dialogue, les commandes contextuelles déléguées au serveur passent par dialogue-action. Les contrôles locaux sans requête incluent la sélection de salle, l'aperçu du piège, les filtres de la forge, le choix de cible, les onglets, l'inspection, les panneaux du journal et la fermeture de scène. Flèches gauche et droite, Début et Fin naviguent dans les onglets de profil. Échap ferme les fenêtres natives et la conversation. Le clic de retour de la fiche de salle restitue le plan. Le chargement du navigateur passe par GET puis POST sur /dungeons/demo/save.

## Lots 2 à 5 · Intégration

La feuille styles/harmonisation.css chargée par app.css complète les variables de helliyard.css. Les cartes utilisent le fond sombre, le bronze pour les contours, l'or pour les titres, le bordeaux pour les actions principales et un contraste distinct pour les refus. Les panneaux à défilement interne gardent les commandes accessibles. Les réglages de mouvement et la préférence système sont pris en compte.

- ui/command-dock.js rend seulement les catégories alimentées. ui/battle-actions.js conserve les fenêtres natives du piège et les boutons de fin de tour. ui/spell-preview.js partage les descriptions des sorts. ui/battle-feedback.js associe le filtre aux cibles déjà fournies.
- ui/combat.js, ui/battle-unit.js et ui/meters.js présentent la formation, le tour, les résistances et les statuts. Le héros du raid utilise ses ressources. Les cartes urbaines utilisent les PV du héros seulement quand la projection les fournit.
- pages/raid.js réutilise la barre pour l'intervention. pages/urban-combat.js rapproche les décisions du journal, y compris pour les quêtes, les monstres et les pactes. La scène de pacte conserve le portrait dans la formation.
- main.js replace le début de la nouvelle page dans la fenêtre. pages/jrpg.js regroupe l'équipement dans une grille. Les styles communs couvrent le domaine, les salles, les résidents, les fiches, la ville, la forge, la progression, les dialogues, les paramètres et la sauvegarde. Le cadre de conversation existant reste le point d'entrée.
- e2e/harmonisation.spec.mjs utilise le serveur de production. Les références JSON proviennent d'une partie démarrée par startCampaign. Le test vérifie les actions complètes du piège et du raid, les contrôles effectivement affichés, les refus, la fermeture clavier sans dépense, le payload du sort hérité et la fin du tour.

## Recette par lot

Les trois parcours de raid, piège et Correction ont chacun passé leur vérification ciblée. Le harnais initial attendait des images hors écran. La capture attend désormais les images visibles. Le test du sort ferme la scène avant le passage de tour. Quatre parcours urbains ont passé la recette ciblée, puis sept tests de gestion, progression, forge, dialogue, événement urbain et roster. Les contrôles de défilement et de clavier ont ensuite été ajoutés au parcours du domaine.

[Avant](ui-ux-v1/avant) · [Après](ui-ux-v1/apres). Les captures de départ proviennent de la version de référence avant les changements du frontend. Les premières captures ont parfois précédé le chargement des illustrations et certaines pages étaient déjà défilées. Le test attend désormais le rendu avant capture. Les images accompagnent les assertions de comportement.

### Identifiants dynamiques et décisions

- Dialogue social, cible de la session active. dialogue-action transmet dialogueId, revision, actionId et commandId. Les actes sont lust-tease, lust-kiss, lust-spank, lust-undress, lust-armor-break, lust-magic-touch, lust-toy, lust-oral, lust-breast et lust-vaginal. Les variantes supplémentaires prennent la forme context:act:<id>. Le serveur fournit durée, palier, contexte, disponibilité et motif.
- Services et pouvoirs de dialogue. context:geass, context:infiltrate:<option>, context:break:<issue>, context:purify, context:corrupt, context:recruit et context:service:<id> suivent le même transport. La remise de guilde utilise turnin:<id>. La narration affiche les choix de l'instance active.
- Quêtes. Les quatre décisions de la Tavernière utilisent taverniere-quest-route-love, taverniere-quest-route-neutral, taverniere-quest-route-yandere et taverniere-quest-route-espionage. La dette de Tsunade utilise tsunade-quest-start puis tsunade-quest-choice-<id>. L'index précise les choix de l'enquête, des tables, de la confrontation et de l'épilogue.
- Résolution urbaine. urban-resolve transmet battleId, revision et choice. Les décisions proposées dépendent de la victoire et des protections de quête. Le pacte utilise primary et specialty, puis sceneId et éventuellement image. Chaque étape vérifie battleId et revision. L'annulation revient à la proposition. Le retour urbain se fait par urban-leave.
- Préparation. soul-action transmet mode, id, version et éventuellement context trap. Les choix learn, prepare, reset-talent, contract, awaken, title, preset, rename-preset et remove-preset sont pilotés par la fiche et le sanctuaire. Le retour d'une réinitialisation détaille le remboursement et les dépendances avant validation.
- Le serveur fournit les ordres par acteur et par cible. Les sorts disponibles dans le piège sont regroupés selon category. Dans le raid et la ville, les sorts de Luxure restent dans LUST et les autres dans Magie. Le filtre n'utilise que les targetId activés. La sélection « Toutes les cibles » restitue la liste complète. Aucune dépense lors de cette sélection.

## Lot 6 · Vérifications

| Contrôle | Résultat |
|---|---|
| pnpm run typecheck | Réussi |
| pnpm run lint | Réussi |
| pnpm test | 1 324 tests sur 152 fichiers |
| pnpm build | 11 278 fichiers dans le manifeste |
| pnpm run test:e2e | 25 parcours réussis en 2 min 54 s environ, dont le contrôle urbain de ciblage |
| CI de la base | Linux verify et Windows réussis sur le run 52709449608 |

Les deux relevés JSON de référence couvrent 9 entrées de l'intervention et 16 du raid, incluant la progression, les effets de sorts, les coûts, les raisons de blocage et les cibles. Le test compare les objets complets et le rendu des commandes du raid. Les tests de clic vérifient l'envoi du payload de Marque écarlate en raid et en ville, avec le reçu de commande. Pour le filtre urbain, le héros commence à pleine santé. Le premier tour permet à l'adversaire d'agir et rend le soin disponible. Le test choisit l'allié, revient à toutes les cibles, compare l'état puis lance le sort sur le PNJ.

### Écrans comparés

| Écran | Référence | Refonte |
|---|---|---|
| Domaine | [Avant](ui-ux-v1/avant/domaine.png) | [Après](ui-ux-v1/apres/domaine.png) |
| Piège | [Avant](ui-ux-v1/avant/piege.png) | [Après](ui-ux-v1/apres/piege.png) |
| Intervention | [Avant](ui-ux-v1/avant/intervention.png) | [Après](ui-ux-v1/apres/intervention.png) |
| Raid | [Avant](ui-ux-v1/avant/raid.png) | [Après](ui-ux-v1/apres/raid.png) |
| Duel de Kuroba | [Avant](ui-ux-v1/avant/urban-combat.png) | [Après](ui-ux-v1/apres/urban-combat.png) |
| Gestion des salles | [Avant](ui-ux-v1/avant/donjon.png) | [Après](ui-ux-v1/apres/donjon.png) |
| Atelier | [Avant](ui-ux-v1/avant/atelier.png) | [Après](ui-ux-v1/apres/atelier.png) |
| Inventaire | [Avant](ui-ux-v1/avant/inventaire.png) | [Après](ui-ux-v1/apres/inventaire.png) |
| Talents | [Avant](ui-ux-v1/avant/talents.png) | [Après](ui-ux-v1/apres/talents.png) |
| PNJ | [Avant](ui-ux-v1/avant/npc-card.png) | [Après](ui-ux-v1/apres/npc-card.png) |
| Dialogue | [Avant](ui-ux-v1/avant/dialogue-1280.png) | [Après](ui-ux-v1/apres/dialogue-1280.png) |

Les captures de raid couvrent 1280 × 720, 1366 × 768, 1920 × 1080, 2560 × 1440 et 390 × 844. La recette vérifie la largeur du document et la présence du bouton de fin de tour à chaque taille. Les dialogues sont contrôlés aux quatre tailles PC. Les onglets de profil et le graphe de talents gardent leur défilement interne sur les petites largeurs.

### Rapport de non-régression

| Priorité | Constat | Origine et portée |
|---|---|---|
| P0 | Aucune perte de partie ou de commande critique observée | Parcours exécutés sur des sauvegardes isolées |
| P1 | Aucune régression bloquante observée sur les parcours validés | Les vérifications couvrent les transitions de raid, l'action LUST, le combat urbain, les quêtes, le chargement et les refus |
| P2 | Certains boutons urbains désactivés ne reçoivent aucun motif | Préexistant dans urban/combat.ts pour certaines attaques, la fiole et la fuite. Le frontend affiche le motif lorsqu'il est fourni |
| P2 | Les talents de Luxure Doigts experts et Bord apparaissent avant leur acquisition | Préexistant dans dto/battle.ts. Le serveur fournit les deux actions avec leurs prérequis. Une distinction entre découverte et acquisition demanderait une décision métier |
| P2 | Les libellés de certaines décisions de Tsunade annoncent leurs conséquences | Préexistant dans le scénario de la base. Les parcours existants utilisent ces libellés |
| P3 | Quelques libellés anglais et données brutes subsistent dans les fiches et le journal | Préexistant dans les projections et les messages de raid |
| P3 | L'onglet de profil et le graphe nécessitent un défilement interne sur écran étroit | Préexistant. L'utilisateur garde le choix de la présentation en liste |

Le dossier contient 16 captures avant et 24 après. La recette locale a utilisé Chromium sous Windows. Les résultats GitHub concernent le SHA de départ. La branche locale n'a pas encore de résultat CI distant. Les contrôles automatisés ne couvrent pas chaque permutation de progression, chaque cible ou chaque page à toutes les dimensions. Les tests de commandement de l'alliée ressuscitée et de recrutement par pacte utilisent l'API du serveur. La comparaison intégrale des objets de référence porte sur le piège et le raid. La ville est vérifiée par les commandes, les cibles et les résultats des parcours, avec comparaison du payload au DTO courant.
