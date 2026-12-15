# CHARACTER_CONTRACTS — Modèle canonique des personnages

## Modèle canonique existant (réutilisé)

`packages/domain/src/models.ts` définit déjà la composition canonique ; cette tranche n'introduit aucun modèle concurrent.

- `Character` : `id`, `type` (`'unique' | 'raider'`), `essential`, `adult`, `identity { name, portrait, appearance }`, `factionId`, `affiliations`, `personality`, `beliefs`, `preferences`, `relationships[]`, `status`, `history[]`.
- Traçabilité d'origine : `seed` (raiders uniquement, instance stable), `originRaiderId`, `originNpcId` — un raider capturé ou un PNJ changeant de rôle garde une seule identité, rattachée à son origine.
- `Slave` : modèle spécialisé avec `originRaiderId` / `originNpcId`, équipement (`equipment`, max `MAX_SLAVE_EQUIPPED`), tâche, et propriétés de gestion résidente.
- Registres : `characterRegistry` / `characterCatalog` (`apps/api/src/game/systems/characterRegistry.ts`, `characterCatalog.ts`) — jamais de rapprochement par nom.

## Séparation des composants (état constaté)

| Composant | Où il vit | Notes |
| --- | --- | --- |
| Identité | `Character.identity` (+ `CharacterAppearance`) | Portait résolu par le service d'assets (`ASSET_SYSTEM.md`) |
| Statistiques | modèles Raider / Slave + DTO hero dérivées | You conserve son modèle spécifique, sans HP |
| Progression | systèmes hero/talents/sorts (state.player) | Propre au joueur |
| Apparence | `CharacterAppearance` | |
| États | `LustStage` (combat/visuel), statuts urbains | Voir `STATUS_SYSTEM.md` |
| Relations | `CharacterRelationship[]` | |
| Inventaire / équipement | `Slave.equipment`, inventaire du joueur | |
| Localisation | position de surface, affectations esclave | |
| Historique | `CharacterEvent[]` (encounter, capture, release, recruit, betrayal, marriage, death, disappearance) | |

## État visuel canonique

`LustStage = 'calm' | 'horny' | 'edging' | 'broken'` (`packages/lust/src/stages.ts`) — aucun code source actif n'utilise la variante `'edge'` ; les occurrences `'edge'` restantes sont des identifiants d'action (`sin-lust-act { act: 'edge' }`) ou de statut de combat (`edge-deferred`), pas des états visuels. Aucune migration requise.

## Contrats DTO (règle de non-duplication)

Les DTO exposés au frontend restent composés à partir des types existants de `packages/contracts/src/rooms.ts` (fiches Raider/Slave, `DungeonNpcDto` de ville). Cette tranche n'a pas créé de `CharacterIdentityDto` etc. en double : les noms de la mission sont indicatifs et les types existants remplissent déjà ces rôles. Première étape de scission réalisée (exports publics compatibles) :
- `packages/contracts/src/actions.ts` : union `DungeonActionId`, `NarrativeChoiceDto`, `NarrativeStepDto`, `DungeonAction` ;
- `packages/contracts/src/characters.ts` : `CharacterTraitDto`, `CharacterPreferenceDto`, `CharacterSkillDto`, `SlaveSceneDto`, `CharacterStatTrainingDto`, `SlaveEquipmentDto`, `LustActDto`, `CharacterSheetDto`, `SlaveDto` ;
- `rooms.ts` re-exporte les deux (`export *`) et garde ses imports de type : tous les imports profonds `contracts/src/rooms.js` restent valides (19 fichiers consommateurs vérifiés).

## Règles respectées

- Identifiants historiques inchangés.
- Aucune identité dupliquée à la conversion raider → capturé → résident (`originRaiderId`).
- Aucune information cachée au joueur exposée : les DTO ne contiennent que les champs présentés.
- You : modèle dédié, aucune HP ajoutée (contrainte Player Core).
