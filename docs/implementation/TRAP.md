# Pièges : architecture et parcours

## État audité au début du chantier

- `packages/content/src/traps.ts` contenait cinq pièges : Snare, Spike Ball (`dart-wall`), Crotch Bridge, Dart Trap et Fire Rune. Leurs dégâts, effets, délais et temps de recharge sont conservés.
- `packages/domain/src/models.ts` stockait les exemplaires dans `Room.occupants`. La politique de `packages/domain/src/occupants.ts` limitait une salle à un piège et appliquait les résistances.
- `apps/api/src/game/commands/rooms.ts` achetait et installait dans la même commande. Les prix existants sont `TRAP_COSTS`, dans `apps/api/src/game/state/definitions.ts`.
- `packages/sim/src/raidSim.ts` ouvrait la rencontre, autorisait You à agir puis déclenchait le piège à la fin de son tour. `apps/api/src/game/dto/raid.ts` et `apps/web/src/pages/raid.js` en projetaient l'état.
- `apps/api/src/game/raid/images.ts` indexait les variantes de classes et les actes ; `images/traps/` fournit les portraits des cinq pièges. `apps/api/src/game/persistence/save.ts` sérialise l'invasion et les salles.
- La réserve du domaine existait dans `domainInventory`, mais son catalogue de recettes était vide. Aucun coût de fabrication, de charge, de durabilité ou d'amélioration de piège n'était défini.

## Modèle

`packages/domain/src/traps.ts` définit la classe abstraite `Trap`, les six classes de famille, les contrats de définition, d'exemplaire, de coût et de résolution. Toutes les familles utilisent la même règle de résistances et les statuts existants ; les images et tags visuels n'affectent pas le résultat métier.

Les cinq définitions historiques sont classées dans les familles physique, mécanique, LUST et magie. Les familles alchimie et monstres sont disponibles dans le contrat, sans entrée jouable inventée. Les pièges historiques restent identifiés par leurs ID d'origine et conservent leurs effets et valeurs.

Une salle peut installer jusqu'à `room.tier` pièges. L'exemplaire installé reste dans `Room.occupants`, identifié par son ID unique. Les exemplaires en réserve sont des piles `trap:{definitionId}` dans `domainInventory` ; retirer un piège rend une unité à la réserve. Le remplacement rend l'ancien piège puis installe le nouveau dans une transaction. Les anciennes salles à un piège respectent déjà le format `occupants` et n'ont pas besoin de conversion destructrice.

## Commandes et rencontres

| Étape | Commande | État persistant |
| --- | --- | --- |
| Sélection | `trigger-trap` avec un ID d'exemplaire installé | `selection` puis `trap` |
| Tour du piège | `continue-trap` | `hero`, ou `result` si la rencontre se termine |
| Intervention du joueur | `cast-spell`, `shadow-strike`, ou `end-battle-turn` pour passer | `result` |
| Résultat | `end-battle-turn` | couloir, combat de monstres ou résolution terminale |

Le déclenchement rejette un piège absent, désarmé, en recharge, déjà utilisé contre ce Raider, ou une phase périmée. Le coût et les effets sont validés par le serveur. Les commandes de salle et le déclenchement passent par le mécanisme de rollback du jeu. La sélection seule n'utilise ni ressource ni RNG de combat. Les pouvoirs préparés, résistances, statuts et bonus de maîtrise existants restent raccordés aux résolveurs du raid. You est le joueur et n'a pas de jauge HP.

`apps/api/src/game/raid/images.ts` choisit la première image WebP valide du premier tag visuel compatible, dans la classe et la variante du Raider. L'index est établi au chargement, trié, et les tags sont validés. En l'absence d'acte compatible, le service prend le statut de la même variante, puis le portrait existant. Cette sélection ne consomme pas le RNG métier. L'URL résolue est transmise par le DTO ; le navigateur ne construit pas les chemins de classe.

## Achat, craft et progression

Le Treasure Shop expose les cinq pièges historiques aux prix `TRAP_COSTS`. Un achat ajoute une unité à la réserve de Helliyard. Les commandes d'installation peuvent aussi acheter directement, pour conserver le parcours historique. Les achats marchands utilisent le verrou de mutation HTTP, une révision et un reçu de commande ; les actions de salle exposent la révision du donjon. Les images du catalogue restent dans `images/traps/`.

Les recettes de craft restent vides : aucune recette validée ni consommation de composants n'existait dans le HEAD, et `workflow/design/trap-combat.html` précise que ses valeurs sont fictives. Les contrats acceptent charges, durabilité et coûts facultatifs, mais les cinq pièges historiques n'en déclarent aucun. Le réarmement historique est `arm-trap` ; l'amélioration de capacité est `upgrade-room`. Aucun gain de PG/PS ni chiffre de combat nouveau n'a été ajouté.

## Interface et persistance

Le raid affiche un écran tactique dédié avec étapes, progression, piège et héros à gauche, Raider à droite, aperçu au centre, filtres d'arsenal, menu d'actions réelles et journal réduit. Le nom et le portrait du joueur proviennent du héros sauvegardé. Le résultat affiche l'image contextuelle résolue par le serveur.

Les phases sont sérialisées avec l'invasion. L'export est disponible pendant le raid et utilise le format de sauvegarde v3 ; les anciennes sauvegardes sans `trapPhase` sont lues comme une sélection. Le dossier `PNJ/` et tous les assets existants sont laissés en place.
