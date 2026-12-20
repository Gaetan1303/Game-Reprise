# DIALOGUE — Sessions Visual Novel et actions sociales

*Chantier « Relations, dialogues Visual Novel et Suspicion » — LOTS 3 à 5.*

## Architecture

```
packages/content/src/dialogue/actions.ts   catalogue des actions (données pures)
packages/contracts/src/dialogue.ts         DTO de session (contrat partagé)
apps/api/src/game/dialogue/state.ts        session persistée (une seule active)
apps/api/src/game/dialogue/engine.ts       exécution : validations, coûts, tirages, impacts
apps/api/src/game/dialogue/dto.ts          DTO léger (portraits, jauges visibles, chances)
apps/api/src/game/dialogue/normalize.ts    réparation de session au chargement (ACTIVE → SUSPENDED)
apps/api/src/game/commands/dialogue.ts     4 commandes enregistrées dans le registre global
apps/web/src/pages/dialogue.js             overlay Visual Novel + contrôleur (mise à jour en place)
apps/web/src/styles/dialogue.css           styles dark fantasy, petit écran inclus
```

Le frontend **ne décide rien** : il envoie `start-dialogue` / `dialogue-action` / `dialogue-choice` / `end-dialogue` et affiche le DTO retourné. Aucun rechargement complet : chaque réponse remplace le contenu de l'overlay ; seule la fermeture rafraîchit la vue.

## Session (`DialogueSession`)

`dialogueId`, `playerCharacterId` (`you`), `targetCharacterId` (`npc-<id>`), `targetNpcId`, `locationId`, `contextType`, `currentNodeId`, `revision` (optimiste : toute action la bump, un écran obsolète est refusé sans mutation), `startedDay/Minute`, `lastActionDay/Minute`, `history` (bornée à 80), `effects`, `attemptsToday` (anti-farming), `pendingIncident`, `status` (ACTIVE / SUSPENDED / CLOSED).

- Une seule conversation active à la fois.
- Session rechargée ACTIVE → SUSPENDED (une sauvegarde ne reprend jamais une conversation « en direct ») ; réouverture possible, jauges conservées.
- Persistance : `state.dialogue` dans le snapshot ; absent des vieilles sauvegardes → `null`.

## Catalogue des actions sociales (`packages/content/src/dialogue/actions.ts`)

| Action | Catégorie | Coût | Susp. publique | Résolution |
|---|---|---|---|---|
| `greet` Saluer | social | 5 min | 0 | moteur social |
| `discuss` Discuter | social | 30 min | 0 | moteur social |
| `seduce` Séduire | romantic | 1 action (2 COH) | 6 | délégué `npc-seduce` |
| `gift` Offrir un cadeau | exchange | 10 or | 2 | délégué `npc-seduce` + cadeau |
| `private-meeting` Tête-à-tête | context | 15 min (+ COH) | 4 | délégué `npc-seduce` teteATete ; succès → contexte PRIVATE |
| `hypnotize` Hypnotiser | psychic | 3 COH | 10 | délégué `npc-hypnotize` |
| `ask-quest` Demander une quête | information | 30 min | 0 | délégué `npc-service` (quest) |
| `rumor` Écouter les rumeurs | information | 30 min | 0 | délégué `npc-service` (rumor) |
| `information` Acheter un renseignement | information | 30 min + or | 0 | délégué `npc-service` (sell-information, Ino uniquement) |
| `apologize` S'excuser | social | 10 min | 0 | moteur social (1/jour, seulement si tension) |
| `end` Terminer | system | — | 0 | fermeture propre |

Les mécanismes NTR restent **exclusivement** dans les commandes métier existantes : aucune règle dupliquée, aucun équilibrage modifié. L'hypnose ne débloque aucune interaction intime sans consentement (règles existantes de la chaîne NTR).

## Portraits

Résolution serveur : asset personnel du PNJ (`/pnj-assets/...`) sinon artwork de classe ; You : portrait personnalisé sinon artwork d'origine (`/images/descendant/heritage/<origine>.webp`). Aucune variante d'expression inventée : le statut s'affiche dans l'interface. Les URLs passent par `resolveApiAssetUrl` (jamais de chemin Windows).

## Probabilités (voir SOCIAL_TUNING dans `relations/modifiers.ts`)

`socialOdds` = base de l'action + somme pondérée des 8 dimensions (poids négatifs pour peur/suspicion/hostilité) + modificateur de contexte + bonus de rencontres (+2 % par 5 rencontres, plafonné +10 %) − pénalité de répétition le même jour (−15 % par tentative). Plafond global ±35 % sur la somme de tous les modificateurs (hors chance de base, `SOCIAL_TUNING.totalCap`), puis chances bornées 5–95 %. Le DTO expose l'estimation (`chance`, en %) ; les statistiques cachées du PNJ ne sont jamais envoyées au frontend.

## Commandes et validations

Chaque commande vérifie : session existante et `dialogueId` correct, `revision` à jour, personnage vivant et découvert (`npcAccessReason`), quartier/service correct, temps urbain disponible (`consumeCityMinutes`, une seule consommation par action), tiroir de COH/or pour les pouvoirs et cadeaux. Une commande refusée ne mute rien (transactions `withNpcTransaction` des commandes déléguées).

## Interface

- Haut : lieu, contexte (Public / À l'écart / Privé), témoins, fermeture.
- Gauche : You (portrait, titre, familiarité/confiance/affinité).
- Centre : interlocuteur, texte, ligne de résolution, historique (30 dernières lignes), sujets découverts.
- Droite : PNJ (portrait, rôle) et jauge de méfiance avec palier.
- Bas : actions avec coût, chance estimée, motif de verrouillage (`disabledReason`).

## Tests

- `dialogue.test.ts` (13 tests) : ouverture, refus (inconnu / non découvert / mort), temps consommé, révision obsolète, action inconnue, cadeau (or consommé une fois, journal des cadeaux, confiance), hypnose avec et sans talent (COH consommé), tête-à-tête (contexte décidé par le métier), incident unique, réouverture sans réinitialisation, round-trip de sauvegarde, temps épuisé.
- `e2e/dialogue.spec.mjs` : Parler en ville → overlay, Saluer fait évoluer le texte, aucune page rechargée (marqueur window), fermeture propre.
