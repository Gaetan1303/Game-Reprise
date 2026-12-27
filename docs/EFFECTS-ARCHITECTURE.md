# Architecture des effets de gameplay

## Sources de vérité existantes

- Les catalogues de `packages/content/src` décrivent les identifiants, coûts, rangs et valeurs. Les identifiants historiques restent stables.
- `packages/domain/src/stats.ts#resolveEffectValue` fournit les unités, règles de cumul et bornes pour les effets numériques. Les moteurs de combat dans `packages/sim/src` et `apps/api/src/game/raid` restent propriétaires des tours, cibles et statuts.
- Les commandes de `apps/api/src/game/commands` valident les coûts et les prérequis, exécutent l'action, puis mettent à jour l'état. Les commandes à risque utilisent `runInTransaction`.
- `apps/api/src/game/sins/engine.ts#sinTalentActiveRank` distingue le rang appris du rang actif : le Pardon coupe les effets conditionnés par la Souillure sans effacer l'apprentissage.
- La sauvegarde enregistre les choix et états de base. Les effets passifs sont recalculés à la lecture ou à la résolution de l'action ; ils ne sont pas ajoutés durablement aux statistiques sauvegardées.

## Règle de raccordement

Un effet devient disponible seulement après validation d'un consommateur métier, de sa projection DTO et d'un test du résultat. Un `featureFlag` reste posé jusqu'à ce que le consommateur soit raccordé. Les composants web affichent l'état fourni par le serveur et ne calculent pas les bonus.

Pour un passif social, le moteur calcule la valeur totale du rang actif et la fournit aux commandes de dialogue, de ville ou d'exploration. Pour une réputation conditionnelle, la valeur effective est dérivée de la réputation persistante. Cela évite de cumuler le bonus lors des améliorations, du chargement ou du Pardon.

Pour un effet temporaire de combat, les statuts et durées existants du simulateur sont l'unique propriétaire du temps. Les futures capacités doivent y déclarer la source, la cible, la durée et les règles de cumul ; elles ne doivent pas créer une seconde horloge dans le frontend.

## Port de reine

`pride.trunk.carriage` fournit `presenceReputationPoints` aux rangs I/II/III : 5/8/12. `effectiveSocialPresence` ajoute la valeur à la diplomatie pour les interactions sociales ; `effectiveReputation` l'ajoute à la réputation de base, avec plafond 500. La réputation persistante et les points de statistiques restent inchangés. Le Pardon retire immédiatement le bonus effectif.

## Gorge profonde

`gluttony.trunk.throat` fournit 10/15/20 % de LUST supplémentaire à l'acte NPC `oral`. Le bonus est calculé à partir du rang actif, transmis au moteur LUST, puis appliqué avant la résistance de la cible. Aucun multiplicateur n'est sauvegardé ; le chargement et le Pardon recalculent la valeur.

## Limites de conception constatées

Le héros ne possède pas de statistique primaire `presence` : la diplomatie est actuellement la valeur sociale consommée par les commandes. Les catégories cataloguées avec `feature` ou `featureFlag` n'ont pas toutes un système destinataire ; retirer leurs verrous sans moteur exécutable présenterait un faux effet. Pour les talents généraux sans valeurs dans `effects`, l'utilisateur autorise désormais des valeurs de conception nouvelles : chaque choix devra être inscrit dans le catalogue et testé avec son consommateur.

## Contributions spirituelles

`SpiritualContribution` décrit une source identifiée par sa famille et son identifiant. Le calcul de `soul/charge.ts` exclut les sources expirées, refuse les doublons, calcule les totaux et relève les incompatibilités. Les coûts et la récupération utilisent les modificateurs des mêmes entrées. Les effets multiplicatifs passent par le consommateur existant de `soul/heritages.ts`.
