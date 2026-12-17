# Tests équipement

Les tests ciblés couvrent :

- l'équipement compatible dans la configuration active ;
- le remplacement de pièces ;
- le refus de niveau requis ;
- la création et l'activation de configurations ;
- le refus atomique d'une configuration incomplète ;
- la sauvegarde et restauration des instances et configurations ;
- la conservation des anciens objets lors de la restauration ;
- les effets du héros appliqués depuis la configuration active.

Commande ciblée :

`pnpm exec vitest run apps/api/src/game/equipment.test.ts apps/api/src/gameState.test.ts apps/api/src/game/soul/soul.test.ts`
