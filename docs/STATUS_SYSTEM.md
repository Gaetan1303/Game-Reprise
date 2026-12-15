# STATUS_SYSTEM — États et statuts

## Séparation des dimensions

| Dimension | Type canonique | Localisation | Ne pas confondre avec |
| --- | --- | --- | --- |
| Statut social / juridique | `CharacterStatus` = `'free' \| 'resident' \| 'employed' \| 'recruited' \| 'captured' \| 'detained' \| 'enslaved' \| 'fleeing' \| 'disappeared' \| 'dead'` | `packages/domain/src/models.ts` | État visuel |
| État visuel (lust) | `LustStage` = `'calm' \| 'horny' \| 'edging' \| 'broken'` | `packages/lust/src/stages.ts` | Statut social |
| Statut de combat | `statuses[]` par raider : `'marked' \| 'linked' \| 'roar' \| 'shell' \| 'mirage' \| 'summoned' \| 'slow' \| 'stun' \| 'poison' \| 'hypnosis' \| 'horny' \| 'entangled' \| 'buff' \| 'debuff' \| 'edge-deferred'` | `packages/lust` (raider combat) | État visuel hors combat |
| Statut de vie (You) | non applicable — You ne possède pas de HP (contrainte Player Core) | — | — |
| Disponibilité | champs `enabled` (lieux de ville) / `enabled` + `disabledReason` (actions DTO) | `apps/api/src/game/dto` | État permanent |

## Canonique et compatibilité

- **`edging`** est l'identifiant canonique dans le code existant (`packages/lust/src/stages.ts`) ; il est conservé.
- La variante `'edge'` n'existe pas comme état visuel. Les occurrences `'edge'` du code sont deux choses distinctes :
  - `sin-lust-act { act: 'edge' }` : payload d'action du joueur (commande), pas un état ;
  - `edge-deferred` : identifiant de statut de combat.
- Aucun alias de migration n'est nécessaire : aucune sauvegarde ne contient `'edge'` comme `LustStage` (aucune écriture de cette valeur dans l'historique du code).

## Transitions

- `LustStage` : déterminées par le moteur lust (`packages/lust`) lors des résolutions de combat et des actes sin — aucune transition automatique ajoutée dans cette tranche.
- `CharacterStatus` : mutations métier explicites (capture, recrutement, vente, disparition, mort) via les commandes dédiées ; le frontend ne modifie jamais un statut.
- Disponibilité des actions : calculée par les DTO (`enabled` + `disabledReason`, ex. difficulté verrouillée hors étape `destiny`, navigation masquée à l'étape `destiny`).

## Règle

Les transitions restent déterminées par les systèmes métier concernés (lust, ville, raid, esclaves). Le frontend lit et affiche ; il ne déduit ni ne transforme un statut.
