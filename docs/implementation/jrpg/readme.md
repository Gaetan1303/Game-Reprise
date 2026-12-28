# Royaume Déchu · Refonte JRPG

Branche `refonte/jrpg-ui-ux`, issue de `d86f8d6184a0641faed5b0c69bc2e75afe3032cb`. Les captures sont conservées uniquement en local, hors Git. Aucun changement de coût, de progression ou de format de sauvegarde.

## Captures Chromium

Campagne de test Aiden, jour 1. Les captures utilisent la préférence de mouvement réduit, une hauteur de 900 px et le même parcours avant et après. L’atelier est construit via la commande normale. À 390 px, la largeur du document héros passe de 399 à 390 px. Les autres pages capturées tiennent dans les deux largeurs.

Les fichiers locaux suivent le format `{before,after}-{menu,forge,hero}-{390,1440}.png` dans ce dossier.

## Principes

Le relevé `getComputedStyle` du menu donne le fond du cycle #17131e avec halo #362132, une bordure #6c5240 et une ombre noire à 33 % (0, 12, 30 px). Les titres sont en Georgia #d5b577. Le texte courant utilise Inter ou la police système, en #f0e6d2. L’action de fin de journée associe un dégradé #5e2b3c vers #3b1826 et le texte #f3d8a0. Le tableau de bord conserve son arc SVG et les destinations existantes. Les portraits proviennent des DTO du jeu.

La réponse HTTP confirme la commande. Le journal de rencontre conserve les événements du serveur dans leur ordre, avec les retours complémentaires de l’interface à la position où ils ont été reçus. Le journal de session garde 100 entrées, filtre par catégorie et évite les doublons par identifiant quand disponible. Les refus restent consultables après modification du formulaire. Le chargement d’une sauvegarde réinitialise dialogue, journal de session et sélection d’atelier. Les journaux d’origine restent pilotés par le serveur.

La fabrication valide toujours le lot entier. Le reçu `batch` utilise le dernier identifiant de journal, les coûts unitaires appliqués et la quantité acceptée. Son coût en or est une chaîne pour rester sérialisable. Le reçu est rejouable même au-delà de 30 objets. Le poste attend la concordance du reçu et du journal avant d’animer. Le serveur ne dépend jamais du rendu.

## Fichiers

Chemins web relatifs à `apps/web/src`, chemins API relatifs à `apps/api/src`.

| Fichier | Modification |
|---|---|
| Web · app.css | Import des styles communs et de l’atelier |
| Web · styles/dashboard-helliyard.css | Réemploi des variables du menu |
| Web · styles/helliyard.css | Couleurs, cartes, états, navigation clavier, adaptation mobile et mouvement |
| Web · styles/dialogue.css | Réplique, conséquence, refus et portraits |
| Web · styles/workshop.css | Scènes, filtres, cartes et bilan des bâtiments |
| Web · main.js | Cycle de rendu, paramètres, chargement, missions et journaux |
| Web · game-api.js | Purge des commandes non confirmées au chargement |
| Web · ui/motion.js | Préférence système et case persistée dans les paramètres |
| Web · ui/event-log.js | Historique borné, filtres, contexte et suivi du défilement |
| Web · ui/action-controls.js | Routage des retours de commande et des refus |
| Web · ui/command-runner.js | Transmission du statut HTTP |
| Web · ui/combat.js | Groupe allié, inspection, tour et journal ouvert |
| Web · ui/battle-actions.js | Intégration du choix de cible |
| Web · ui/battle-feedback.js | Filtre des cibles autorisées et variations des jauges |
| Web · pages/urban-combat.js | Acteur actif, initiative, cartes et journal |
| Web · pages/raid.js | Journal visible des pièges |
| Web · pages/dialogue.js | Apparition progressive, passage immédiat, focus et verrou |
| Web · pages/buildings.js | Bilan, stock de pièges, sélection et confirmation des lots |
| Web · ui/craft-stage.js | Rendu du reçu, interruption et démontage |
| Web · pages/hero.js | Refus du Sanctuaire |
| Web · ui/spiritual-wound.js | Jauge distincte de Résonance et arrêt du canvas |
| API · game/commands/global.ts | Reçu du lot au sein de la transaction existante |
| API · game/assets/classes.ts | Index des variantes |
| API · game/npc/assets.ts | Portraits et actes en mémoire, invalidation des dossiers imbriqués |
| API · http-server.mjs | Surveillance pendant la vie du serveur et synchronisation au chargement |
| API · game/npc/assets.test.ts | Remplacement d’une image imbriquée et retrait de l’ancienne |
| API · game/forge.test.ts | Lot de 35 avec réduction, restauration et rejeu |
| Web · ui/event-log.test.js | Ordre, identifiants, borne, effacement et défilement |
| Web · pages/urban-combat.test.js | Changement d’acteur et cibles autorisées |
| e2e/dialogue.spec.mjs | Double validation et clavier |
| e2e/forge-reserve.spec.mjs | Chargement pendant animation, refus, pièges, MAX et filtres |
| e2e/lust-combat.spec.mjs | Dégâts dans le journal et absence du toast correspondant |
| scripts/measure-atelier.mjs | Mesure reproductible sur le build |

## Validation locale Windows

Exécutions séquentielles, serveur Playwright isolé par `GAME_REPRISE_E2E_PORT=3197`. Les durées incluent le lancement des processus. Aucun délai de test changé.

| Commande | Base | Branche |
|---|---:|---:|
| `pnpm install --frozen-lockfile` | 0,48 s | 0,27 s |
| `pnpm run typecheck` | 4,50 s | 4,62 s |
| `pnpm run lint` | 5,22 s | 11,09 s |
| `pnpm test` | 1 173 / 11,97 s | 1 178 / 19,95 s |
| `pnpm build` | 36,17 s | 44,46 s |
| `node scripts/smoke-http.mjs build` | 1,20 s | 1,71 s |
| `pnpm test:e2e` | 12 / 93,00 s | 12 / 101,06 s |

La référence ne présentait aucun échec. La première passe modifiée a révélé un refus affiché deux fois dans le DOM de la fiche héros. Le contenu du journal fermé est maintenant monté à la demande. Les 12 scénarios repassent ensemble avec les assertions du héros inchangées.

Après compilation, `node scripts/measure-atelier.mjs` mesure 35 passages et garde la valeur centrale supérieure des 30 derniers. Le même protocole sur la base donne 0,488 ms pour la capture, 0,455 ms pour la restauration avec clonage et 1,923 ms pour 20 lingots. La dernière mesure donne respectivement 1,163 ms, 1,076 ms et 4,632 ms. Les temps ont augmenté également sur les opérations dont le code est inchangé. Une exécution par version ne permet pas d’attribuer cet écart à une cause précise. Le rendu du DTO en double dans le premier essai du reçu a été supprimé. L’atomicité reste intégrale.

## Limites de vérification

- Le journal complémentaire est local à la page. Un rechargement du navigateur le vide. Les événements serveur et les fabrications conservent leurs mécanismes de sauvegarde habituels.
- Le serveur choisit les cibles quand il n’expose qu’une option. Aucun PV supplémentaire n’est attribué au héros. Le test urbain utilise les DTO de test et le parcours navigateur couvre les pièges. Une revue visuelle de toutes les compositions reste utile.
- La détection à chaud dépend de la surveillance native des racines PNJ existantes. Si elle est indisponible, redémarrer le serveur pour reconstruire les index. Les classes livrées sont indexées au démarrage.
- Les effets de l’atelier utilisent CSS et l’icône de piège du jeu. Les comparaisons visuelles couvrent trois écrans à deux largeurs, sans prétendre couvrir chaque embranchement.
- Un serveur Node démarré avant la mise à jour conserve ses modules API en mémoire. Sauvegarder la partie avant son prochain redémarrage pour disposer du reçu de lot.
