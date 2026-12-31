# Cœur du donjon — DONJON VS DONJON V1.2

## Distinctions

Le cœur référence une salle réelle validée dans `floorRoomIds` et dans le donjon du domaine. Les notions suivantes restent distinctes :

- `territories.owner` : propriété du territoire ;
- `territories.control` : contrôle militaire ;
- `Domain.direct` : administration directe ou délégation ;
- `DungeonCore.authority` : autorité spirituelle historique ;
- `DungeonCore.physical` : intégrité physique ;
- `DungeonCore.link` : lien spirituel.

Atteindre la salle ne transfère ni la propriété, ni le contrôle, ni les pactes, ni l’autorité spirituelle. L’occupation transfère seulement le contrôle militaire et conserve `authority` et `link`.

## Cycle physique

Les états candidats sont `protected`, `exposed`, `reached`, `contested`, `occupied`, `damaged`, `repairing`, `restored` et `destroyed`. Seules les transitions suivantes sont actives :

| Initial | Final | Déclencheur | Conséquence |
|---|---|---|---|
| `protected` | `reached` | Victoire d’une campagne | La salle du cœur est atteinte |
| `reached` | `occupied` | `versus-core` / `occupy` | Contrôle militaire transféré, autorité inchangée |
| `reached` | `protected` | `versus-core` / `release` | Retrait après victoire |
| `occupied` | `repairing` | `versus-rebuild` | Ordre de réparation réservé |
| `repairing` | `restored` | Achèvement de l’ordre Workforce | Contrôle de Helliyard rétabli |

Les autres transitions sont refusées avec une erreur explicite. `exposed`, `contested`, `damaged` et `destroyed` sont des états de contrat pour la suite, pas des règles activées. `physicalHistory` conserve les transitions réelles ; son absence dans une ancienne sauvegarde est acceptée.

## Cycle spirituel

Les états `active`, `affaibli`, `conteste`, `scelle`, `rompu` et `restauration` sont représentés par le contrat, mais aucune transition de changement n’est activée. `transitionCoreSpiritual()` refuse toute mutation tant que les conditions et conséquences irréversibles ne sont pas arbitrées. Aucune jauge spirituelle nouvelle n’est créée.

Les ressources de `player.soul`, de `player.sin`, les pactes, les héritages et la Résonance restent dans leurs systèmes historiques. Les contextes de domaine clonent ces ressources ; les ressources de You ne sont jamais utilisées pour agir pour un maître rival. Les issues de négociation, tutelle, scellement, transfert et destruction sont des contrats bloqués dans `CORE_OUTCOME_CONTRACTS`.

## Reconstruction de Helliyard

`versus-rebuild` ne rétablit plus immédiatement le contrôle. Il réserve un ordre `core-repair` dans Workforce avec un technicien. L’ordre réutilise les paramètres existants de maintenance (`maintenanceGold`, `maintenanceMaterials` et une heure nominale de travail) ; ces valeurs ne constituent pas un équilibrage définitif de campagne et restent à arbitrer.

Le contrôle ne revient à Helliyard qu’à l’achèvement de l’ordre. Une défaite ne réinitialise ni le monde, ni You, ni les Péchés, ni les pactes, ni les ressources perdues. La continuation et la reprise sont testées après sauvegarde pendant la réparation et après restauration.

## Vérification

Les scénarios CORE couvrent la localisation, l’absence de transfert à l’accès, l’occupation sans transfert spirituel, la conservation de l’autorité, les transitions autorisées et refusées, la réparation progressive, l’isolation spirituelle, la reconstruction et les migrations. CORE-06 reste bloqué pour le cycle spirituel. Les non-régressions LUST, Péchés, pactes et raids historiques sont vérifiées par leurs suites existantes.
