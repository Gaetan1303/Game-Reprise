# Combat urbain V0.1

## État du HEAD audité

Le combat de raid repose sur `packages/sim/src/battleSim.ts` : initiative, tours automatiques, dégâts, résistances, statuts, sorts et issue. Le héros agit hors de la liste des acteurs et conserve Énergie, Mana et Cohérence. Les esclaves disposent déjà d'une projection de combat dans `apps/api/src/game/systems/allies.ts`. Les PNJ du catalogue disposent de `rank`, `cha` et `ment`, mais n'ont pas encore de fiche de combat, d'équipement ou de compétences de combat persistants.

## Fonctionnalités raccordées

| Fonction | Raccordement |
| --- | --- |
| Accompagnateur | Sélection d'un esclave disponible à Helliyard, conservée dans la sauvegarde. Un esclave blessé à 0 PV ou occupé ne peut pas être choisi. |
| Composition | Héros sans PV, un esclave allié, un PNJ adverse. La projection de l'esclave est partagée avec les raids. Ses blessures restent sur l'esclave après le combat. |
| Déclenchement | Attaque depuis la fiche PNJ, attaque dans un dialogue actif, incident de suspicion publique qui appelle la garde à la porte de la ville : Kaede devient l'adversaire si elle est présente. |
| Tours | `createBattle` et `BattleSim` règlent l'initiative et les tours automatiques. Le héros peut attaquer avec l'action et le coût Énergie du raid, lancer ses sorts préparés (dont LUST et certains pouvoirs d'Héritage), utiliser une fiole de mana, commander l'esclave, fuir ou terminer son tour. Les sorts conservent leurs coûts et délais de recharge. |
| Résolution | Victoire, défaite, fuite ou limite de tours ; retour au lieu urbain. Le combat inscrit un événement dans le journal de ville. Un combat public en ville hors duel augmente la pression des recherches, comme les dénonciations existantes. |
| Persistance | Le combat, le tour, les acteurs, les statuts, l'horloge du moteur, le RNG, les sorts en recharge et l'issue sont sauvegardés. La restauration valide la composition et reprend le même tour. Les conséquences sont appliquées une seule fois ; aucune récompense n'est créée. Les anciennes sauvegardes prennent un accompagnateur et un combat nuls. |
| Interface | Écran JRPG avec héros et esclave à gauche, PNJ à droite, portraits existants, PV de l'esclave et du PNJ, ressources du héros, statuts, initiative, commandes disponibles, journal compact et écran de résolution. |

## Points d'entrée techniques

- `apps/api/src/game/urban/combat.ts` : état, adaptation des personnages, transitions, validation, DTO et conséquences urbaines.
- `apps/api/src/game/commands/global.ts` : commandes `urban-select-companion`, `urban-start`, `urban-action`, `urban-leave`. Les commandes de combat actives bloquent les autres transitions.
- `apps/api/src/game/commands/dialogue.ts`, `apps/api/src/game/dialogue/engine.ts` : dialogue hostile et suspicion.
- `apps/api/src/game/persistence/{save,snapshot}.ts`, `apps/api/src/game/state/rollback.ts` : sauvegarde, reprise et transactions.
- `apps/web/src/pages/urban-combat.js`, `apps/web/src/styles/urban-combat.css` : sélection et écran de combat.

## Tests et vérifications

- `apps/api/src/game/urban/combat.test.ts` : sélection, composition, initiative, commande obsolète, commandes API, dialogue hostile, sauvegarde/reprise, rejeu des conséquences et sauvegarde corrompue.
- `apps/web/src/pages/urban-combat.test.js` : disposition, actions et sélection de l'accompagnateur.
- Vérifications exécutées : `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.

## Limitations restantes

- Le vol générique raté ne nomme aucun PNJ opposant dans l'événement existant ; il conserve donc sa résolution actuelle. L'infiltration de ville actuelle cherche un dossier et n'a pas d'échec de confrontation. L'échec de l'infiltration NTR concerne un PNJ envoyé à distance et ne place pas le héros face à l'adversaire. Les quêtes et duels ne disposent pas encore d'un événement qui transmet un adversaire et un contexte au combat.
- Le catalogue PNJ n'a ni statistiques de combat complètes, ni équipement, ni compétences, ni résistances persistantes. La V0.1 projette provisoirement `rank`, `cha` et `ment` avec les formules existantes de PV et d'attaque des esclaves ; les résistances initiales sont nulles. Il faut créer des fiches de combat PNJ explicites avant d'affirmer que ces données sont prises en compte.
- Les invocations et le pouvoir lié à deux défenseurs sont exclus, car la composition de cette version n'a qu'un esclave. Le moteur de combat peut produire une issue de capture par LUST, mais cette issue ne crée pas encore de captif PNJ ni de récompense.
- Les conséquences restent limitées au journal, aux blessures de l'esclave et à la pression des recherches en ville publique. Il manque les réactions de faction, la réputation, les sanctions, les suites de quête et une résolution détaillée selon chaque village.
- L'interface a des tests de rendu structurel, mais aucun contrôle visuel dans un navigateur n'a été exécuté.
