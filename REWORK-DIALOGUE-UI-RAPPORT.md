# Rework dialogue UI — rapport d'intégration

## Base et workspace

- SHA de départ : `72955167a658c9eae6597623bf7e78cc1f378ac1`.
- `git fetch origin` effectué ; `main` et `origin/main` désignaient ce même SHA.
- Workspace propre au démarrage. Aucun commit, push ou merge créé.
- Pas de `AGENTS.md` à la racine. Documentation consultée : `UI_UX`, `RELATIONS`, `SUSPICION`, `ACTION_MATRIX`, `COMMAND_SYSTEM`, `DIALOGUE`. Les documents historiques ne remplacent pas les règles du code courant ; notamment, les incidents à 100 déclenchent désormais attaque ou appel de garde.
- Aucun `NARRATIVE.md` trouvé dans l'inventaire initial des fichiers du dépôt.

## Entrées et composants

Les rencontres de la ville, des services, du village et du domaine passent par `renderNtrPanel` et `renderNtrCard` dans `world-pages.js`. Les pages JRPG et `main.js` leur fournissent les contrôleurs existants. `createDialogueController` garde une session unique et transmet les révisions et reçus de commande.

Les cartes exposent Attaquer, Discuter et Hypnotiser. Les boutons indisponibles restent désactivés ; le backend fournit leurs conditions. Les anciennes commandes restent enregistrées. Les actions secondaires passent par les actions sociales existantes ou la projection `contextualDialogueActions`, qui délègue aux commandes PNJ existantes : services, infiltration, Geass, rupture, purification, corruption, dette et actes complémentaires.

Réutilisations : `createElement`, `createPortrait`, `createActionButton`, runner de commandes, portraits PNJ et du héros résolus par l'API, classes de narration existantes et variables `--realm-*`. Aucun asset externe ajouté. Aucun nouveau moteur de dialogue, de combat ou de quête.

## Présentation et cycle de vie

- Cadre de présentation commun aux dialogues, à la narration et aux événements urbains ; variantes conservées selon le contenu.
- Nom, lieu, contexte, témoins, ressources courantes et palier de méfiance dans le dialogue.
- Méfiance sociale déjà connue sur les cartes, depuis la relation directionnelle serveur ; décor de service issu du même catalogue que la page du lieu.
- Quatre regroupements explicites, par identifiant ou catégorie DTO : Conversation, Relations, Quêtes et aventures, Pouvoirs. Les groupes absents ne sont pas créés.
- Catégories secondaires repliables ; historique et zone d'actions ont leur défilement local. L'ouverture de l'historique et sa position sont conservées lors d'un rendu de session.
- Choix narratifs prioritaires pour les scènes de Tsunade et les remises ; commandes sociales incompatibles masquées. Branches narratives indisponibles masquées.
- Les libellés de choix de la Tavernière ne révèlent plus les noms des routes. Identifiants, conditions et résolutions métier conservés.
- Ressources affichées depuis le DTO courant ; aucun calcul de méfiance dans le navigateur.
- Le contrôleur ne réactive plus une action bloquée après erreur. Une erreur HTTP 409 déclenche une relecture autoritaire.
- Arrière-plan rendu inerte pendant la conversation sociale ; retour du focus au bouton d'origine ; garde de focus clavier dans le cadre commun.
- Accès explicite à la fenêtre de sauvegarde existante depuis l'en-tête du dialogue, afin de préserver la sauvegarde/reprise sans réactiver les commandes derrière la fenêtre.
- Styles encapsulés, portraits en `object-fit: contain`, zones d'actions accessibles et réduction des animations selon la préférence système.

## Incident de méfiance

Défaut identifié dans `resolveSuspicionIncident` : le franchissement était enregistré et le dialogue fermé avant de vérifier que le moteur pouvait lancer le combat. Un refus rendait la confrontation définitivement consommée.

Le refus laisse maintenant la confrontation en attente sur la relation directionnelle (`pendingConfrontation`, champ facultatif compatible avec les anciennes sauvegardes). L'évaluation suivante peut lancer le combat lorsque les conditions métier le permettent. Le marqueur de palier existant assure l'unicité et l'attente est effacée après lancement effectif. Un cas supplémentaire a été reproduit : un simple marqueur de palier perdait l'incident après apaisement. Le test couvre désormais blocage, deux sauvegardes/reprises, apaisement pendant le report, déblocage et absence de doublon. Le test de récidive vérifie aussi qu'une deuxième confrontation attend la fin du combat actif. Les seuils de méfiance restent identiques.

## Inventaire des modifications

| Groupe | Fichiers |
| --- | --- |
| Présentation et contrôleur | `apps/web/src/pages/dialogue.js`, `world-pages.js`, `city.js` |
| Cadre et narration | `apps/web/src/ui/conversation-frame.js`, `narrative.js` |
| Styles | `apps/web/src/styles/dialogue.css`, `apps/web/src/app.css` |
| Projection et délégation | `apps/api/src/game/dialogue/contextActions.ts`, `dto.ts`, `engine.ts`, `taverniereQuestActions.ts` |
| Persistance de l'incident | `apps/api/src/game/relations/types.ts`, `normalize.ts` |
| Contrats, conditions d'attaque et décors | `packages/contracts/src/dialogue.ts`, `apps/api/src/game/dto/dungeon.ts`, `apps/api/src/game/dto/town.ts` |
| Tests unitaires | `apps/web/src/pages/dialogue.test.js`, `world-pages.test.js`, `apps/api/src/game/dialogue/dialogue.test.ts`, `dialogue-suspicion.test.ts` |
| Tests navigateur | `e2e/dialogue.spec.mjs`, `dialogue-recovery.spec.mjs`, `tsunade-helpers.mjs`, `tsunade-debt.spec.mjs`, `taverniere-dialogue.spec.mjs` |

## Validation

- Référence avant modification : 138 fichiers Vitest, 1 253 tests réussis.
- Suite complète après intégration principale : 139 fichiers, 1 257 tests réussis.
- Après complément du cadre partagé : 32 tests ciblés réussis. Après renforcement de la persistance de confrontation : 56 tests ciblés, puis la suite complète de 1 257 tests réussie.
- Typecheck et lint exécutés avec succès.
- Recette complète `GAME_REPRISE_E2E_PORT=3127 pnpm test:e2e` : 23 tests réussis, incluant la Tavernière, l'événement urbain et la sauvegarde/reprise de l'épilogue de victoire.
- Après le dernier changement de persistance et l'ajustement final des cartes : les 11 tests Playwright concernés ont été rejoués avec succès (dialogue social, récupération réseau, Tavernière, événement urbain, six parcours Tsunade).
- Deux anciennes règles inline d'`app.css` écrasaient la nouvelle grille PNJ après les imports. Elles ont été supprimées, puis le dialogue social aux quatre résolutions, la Tavernière et l'événement urbain ont été rejoués.
- `pnpm build` exécuté avec succès après le changement de persistance (distribution de 10 423 fichiers empreints). Le staging a été régénéré après le dernier ajustement CSS ; les empreintes des deux fichiers CSS ont été vérifiées contre le manifeste.
- Smoke HTTP exécuté avec succès : santé HTTP 200 et rejet d'un Host étranger.
- Une première recette a échoué car le port 3001 était occupé. Les suivantes utilisent le port 3127. Une compilation ayant chevauché une recette a produit des erreurs de chargement ; la recette de livraison doit porter sur une distribution complètement construite.
- L'interface existante sur 3001 a été inspectée en lecture : écran d'accueil, aucune erreur JavaScript observée. La sauvegarde de cette instance n'a pas été modifiée.

## Captures et limites de validation

Le test social produit `npc-card.png` et `dialogue-1280.png`, `dialogue-1366.png`, `dialogue-1920.png`, `dialogue-2560.png` dans son dossier sous `test-results`. Il vérifie l'absence de débordement horizontal et l'accès au bouton de sortie dans chaque résolution. Les tests ajoutés produisent des captures de la Tavernière et des événements urbains ; les helpers de Tsunade capturent introduction et confrontation.

Pour les captures « avant », une archive Git du SHA exact `72955167a658c9eae6597623bf7e78cc1f378ac1` a été compilée dans un dossier temporaire isolé. Les mêmes dépendances installées et assets locaux lui ont été rendus accessibles par jonctions ; aucun code produit de cette référence n'a été modifié. Quatre parcours Playwright supplémentaires ont été exécutés sur le port 3138 : conversation sociale et quatre résolutions, Tavernière, événement/résultat urbain, Tsunade/confrontation/combat. Les quatre ont réussi. Les images `avant_*.png` proviennent de cette instance de référence, et les images sans préfixe de la version refondue. La référence a été reconstituée après l'implémentation, et non photographiée chronologiquement avant les travaux.

Les sept situations demandées sont représentées avant/après. Ces captures ne constituent pas une validation visuelle exhaustive de tous les événements et rapports possibles. Le mode Electron n'a pas été lancé.

Les 22 captures conservées durablement sont dans `docs/rework_dialogue_ui/captures/` : carte PNJ, dialogue social aux quatre résolutions, Tavernière, événement urbain, résultat d'événement, introduction et confrontation de Tsunade, combat urbain. Les sorties temporaires des recettes ne sont pas la seule copie de ces livrables.

La mutualisation porte sur les dialogues, la narration et les événements urbains. Les vues métier de rapports et les résolutions de combat conservent leurs interfaces dédiées. Aucun défaut métier de destination n'a été corrigé sans reproduction ; les commandes historiques de navigation restent présentes. Les tests existants de parcours vérifient les transitions utilisées, sans établir une preuve exhaustive sur tous les anciens raccourcis.

## Décisions de présentation et compatibilité future

Les catégories secondaires sont repliables, les quêtes sont ouvertes par défaut et les choix indisponibles d'une scène narrative restent cachés. Ces décisions de présentation n'altèrent pas les coûts, probabilités ou scénarios.

Le cadre commun reçoit une identité, un contexte modal et un contenu libre ; portraits, textes, choix et session restent fournis par les moteurs existants. Il permet d'ajouter des participants et variantes de présentation sans imposer une fusion des moteurs. Aucun graphe, scheduler, checkpoint générique, éditeur ou accès LLM n'a été introduit.
