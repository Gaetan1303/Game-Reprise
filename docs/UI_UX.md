# UI_UX — Conventions d'interface

## Identité visuelle

Dark Fantasy JRPG : panneaux thématiques (`jrpg.js` : cadres, titres gravés), superpositions narratives, portraits illustrés. Aucune évocation de panneau d'administration.

## Composants réutilisables (`apps/web/src/ui/`)

| Composant | Fichier | Rôle |
| --- | --- | --- |
| Bouton d'action | `action-controls.js` (`createActionButton`, `createDungeonAction`) | Bouton unique pour toute commande DTO ; label par identifiant, coût et raison d'indisponibilité affichés |
| Exécution commune | `command-runner.js` | Attente partagée, anti double-clic, toast d'erreur, feedback avant refresh |
| Feedback / toast | `feedback.js` | Résolutions métier (`result.line`), erreurs |
| Narration | `narrative.js` | Superposition de dialogue (continue / choix / skip) |
| Fiches | `raider-profile.js`, `player-summary.js`, `soul-sheet.js`, `character-sheet` via pages | Fiches de personnage, statistiques, maîtrises |
| Statuts | `meters.js`, `stat-grid.js` | Jauges, états visuels (`LustStage`) |
| Combat | `combat.js`, `battle-actions.js`, `battle-unit.js` | Écran de combat et commandes de tour |
| Onglets | `profile-tabs.js` | Préservation du contexte local (onglets, filtres) |

## Règles d'interaction

1. **Toute interaction produit un retour perceptible** : feedback de la résolution (réussite ou échec explicite), jamais un silence ni un toast de succès simulé.
2. **Coûts affichés avant validation** : fournis par le DTO (`costs`/`disabledReason`) ; le frontend n'invente pas les coûts.
3. **Conséquences affichées après résolution** : `result.line` et DTO actualisée.
4. **Contexte conservé** : le refresh ne réinitialise pas les onglets/filtres contrôlés localement (`profile-tabs.js`, filtres de listes) ; limitation connue documentée dans `GLOBAL_AUDIT.md` (A9) pour les sélections Issues d'un état serveur.
5. **Protection double-clic** : garde partagée du runner + garde locale `actionPending` des boutons.
6. **Actions indisponibles** : désactivées avec `disabledReason` cohérent, jamais masquées arbitrairement ; une fonctionnalité inexistante n'est pas simulée.

## Navigation (direction UX respectée)

- Villages accessibles depuis la World Map uniquement — pas d'onglet permanent au menu inférieur.
- Accès Personnages depuis la ville ; accès contextuels à You conservés.
- Services urbains depuis la ville et ses lieux (`enter-town-location`) ; guilde via les quêtes existantes ; sortie de ville via le voyage (`world-travel`).
- Boutons Retour vérifiés : `back-to-town`, `back-to-amenities`, `main-menu` — aucune impasse (chaque vue expose au moins `main-menu`/`quick-menu`).

## Traductions et accessibilité

- Libellés FR uniformisés via `ACTION_LABELS` (`action-controls.js`) ; corrections d'encodage visées : les cartes monde (`world-pages.js`) contiennent encore des séquences mal encodées (« Ã‰gout », « Ã‰tat ») — correctif programmé, non engagé dans cette tranche (frontend hors périmètre massif).
- Clavier : les boutons sont des `<button>` natifs ; la superposition narrative expose `aria-label` et `role="dialog"`.

## Travaux restants

1. Corriger les séquences d'encodage restantes de `world-pages.js`.
2. Tooltips de coût enrichis sur les cartes difficulté et les actes.
3. Componentisation portrait (service d'assets → composant `<portrait>` partagé).
