# GUILD — Guilde des aventuriers

## Rangs et renommée

`GUILD_RANKS` (`packages/content/src/city/guildMissions.ts`) : Aspirant (0), Éclaireur (1), Pisteur (3), Vétéran (6), Maître des Marches (10). Chaque remise rapporte `SURFACE_BALANCE.contractStanding` (1) de renommée. Le DTO montre les contrats du rang courant et du prochain rang, jamais les 18 d'un coup.

## Cycle d'un contrat

1. **`accept`** (à la guilde, gratuit) : conditions = rang atteint + lieu déverrouillé (`placeUnlocked`) + catégorie non verrouillée ; écrit le briefing du commanditaire dans le journal de ville (`GUILD_MISSION_TEXTS`).
2. **`survey`** (sur place) : n'apparaît qu'au lieu du contrat (et au bon district pour les contrats urbains) ; consomme les minutes du contrat, marque `ready` et journalise la narration d'action.
3. **`claim`** (à la guilde) : verse l'or (registre `services.ledger`, anti double-débit par `requestId`), +1 renommée, et ouvre la **remise narrative** : conversation SUSPENDED avec la Réceptionniste (`openTurnInDialogue`), un seul choix relationnel, puis adieux et clôture.

## Verrou combat

Les catégories `Extermination`, `Purge`, `Chasse`, `Traque` (7 contrats sur 18) sont affichées mais explicitement refusées (`COMBAT_LOCK_REASON`) tant que le moteur de combat de surface n'est pas relié aux contrats — jamais de passage à « prêt » par consommation de temps, y compris pour un contrat accepté dans une ancienne sauvegarde.

## Contrats prévus

`PLANNED_GUILD_CONTRACTS` (`ruines-de-yozakura`, `val-putride`, `crocs-brises`) : visibles en aperçu grisé au rang 10, jamais acceptables tant que leur lieu reste `locked` dans `worldMap.ts`.

## Transactions et audit

Chaque étape passe par la transaction globale de `applyWorldActivity` (voir `docs/COMMAND_SYSTEM.md`). Le test « chaque contrat jouable se résout de bout en bout » (`world.test.ts`) parcourt les 11 contrats non-combat : textes de mission présents, briefing journalisé, or et renommée exacts, remise narrative ouverte avec la bonne scène.
