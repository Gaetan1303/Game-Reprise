# Moteur narratif générique

## Objet et autorités

Le moteur orchestre les graphes narratifs de manière déterministe. Il ne réimplémente ni combat, ni économie, ni progression, ni relations : les systèmes métier existants restent l’autorité de leurs règles et de leurs effets.

Pendant une migration, les commandes legacy restent la seule source des mutations métier. Une projection narrative en lecture seule peut être synchronisée pour le journal et la présentation, sans rejouer les flags ou les récompenses.

## Architecture

- `apps/api/src/game/narrative/types.ts` : contrats TS des scénarios, instances, événements, mémoire et sauvegarde.
- `registry.ts` : registre versionné des scénarios.
- `validation.ts` : validation des nœuds, transitions, conditions, graphes et références.
- `engine.ts` : démarrage, avance, choix, reprise, interruption, checkpoints et sous-graphes.
- `runtime.ts` : transaction avec `GameState`, horloge du jeu et adaptateurs métier.
- `events.ts`, `scheduler.ts` : bus synchrone local, corrélations exactes et échéances.
- `state.ts`, `persistence.ts` : store, export/restauration, validation et normalisation des saves.
- `memory.ts`, `autonomous.ts` : mémoire structurée et templates d’événements autonomes.
- `commands/narrative.ts`, `dto.ts` : commandes et projections player filtrées.

Le contenu déclaratif ne doit pas importer `GameState` ni les commandes API. Les adaptateurs exécutables restent côté serveur.

## Scénario et sous-graphes

Un scénario racine possède `id`, `version`, `entry`, `nodes`, `repeat`, `variables` et `participants`. Les graphes réutilisables sont déclarés dans `graphs` :

```ts
{
  id: 'example', version: 1, entry: 'call', repeat: 'once',
  variables: { clues: 0 }, participants: {},
  nodes: {
    call: {
      id: 'call', kind: 'subgraph',
      config: { graphId: 'inspection', args: { threshold: 2 } },
      transitions: [{ to: 'after' }],
    },
    after: { id: 'after', kind: 'ending', transitions: [] },
  },
  graphs: {
    inspection: {
      entry: 'check', variables: { threshold: 0 },
      nodes: {
        check: {
          id: 'check', kind: 'condition',
          transitions: [{
            to: 'done',
            when: { op: 'predicate', id: 'threshold-met', args: { expected: 2 } },
          }],
        },
        done: { id: 'done', kind: 'ending', transitions: [] },
      },
    },
  },
}
```

Les paramètres du nœud `subgraph` sont des scalaires. Le graphe reçoit ses propres variables initiales fusionnées avec ces paramètres. La pile conserve le graphe parent, le nœud de retour et les variables parent. Une fin de sous-graphe retourne au graphe parent ; seule une fin du graphe racine termine l’instance.

Limites : 128 transitions automatiques par commande, 16 niveaux de sous-graphes et 64 événements en cascade. Les cycles automatiques sans attente sont refusés par le validateur ; la profondeur de récursion est aussi bornée à l’exécution.

## Événements, temps et autonomie

Chaque `DomainEvent` possède un ID, un type, une version de schéma, une minute, une séquence, une corrélation et un payload. La reprise d’une instance exige la correspondance exacte du type **et** de l’ID de corrélation.

La publication d’un ID déjà connu est idempotente uniquement si le type, la minute, la corrélation, la causalité et le payload sont identiques. Tout autre contenu avec le même ID est refusé.

Les templates autonomes sont versionnés et ordonnés par priorité descendante puis ID. Ils supportent des conditions, des bindings scalaires, un cooldown et un nombre maximal de répétitions. Les reçus sont persistants et une même minute ne produit pas deux fois le même template.

Leurs définitions restent immuables dans le registre global. Un adaptateur d’activation optionnel (`registerAutonomousActivation`) peut conditionner l’émission à la partie courante ; sans adaptateur, le template reste actif. Cela permet d’isoler l’autonomie de plusieurs sauvegardes dans un même processus sans muter le registre.

## Mémoire et journal

Une mémoire contient ID, type, sujet, participants, source, minute, importance, visibilité et faits typés. Les faits peuvent être confirmés ou non ; une rumeur non confirmée ne devient pas un fait du monde sans confirmation.

Les index par sujet, type et instance sont reconstruits lors de la restauration. La mémoire est bornée à 512 entrées et les détails les plus anciens sont compactés. Le journal expose uniquement des connaissances publiques, jamais les variables, bindings, decks ou corrélations secrets.

## Persistance et rejeu

Le bloc `narrative` de la sauvegarde est versionné. Les anciennes saves sans `memory`, `memorySequence`, `autonomousReceipts`, `graphId` ou variables de pile sont normalisées avec des valeurs par défaut.

La normalisation répare les compteurs à partir des IDs et séquences existants, refuse les receipts de commande dupliqués et conserve les références de checkpoints valides. Les checkpoints sont bornés à 256 ; la mémoire à 512 entrées, l’historique d’événements à 512 et les receipts de commande à 256.

Une même origine et les mêmes commandes doivent produire le même export de sauvegarde. Un `requestId` rejoué avec le même payload ne produit aucun effet supplémentaire ; le même ID avec un payload différent est refusé.

## Commandes et DTO

Commandes existantes : `narrative-start`, `narrative-advance`, `narrative-choice`, `narrative-interrupt`, `narrative-resume`, `narrative-checkpoint`, `narrative-abandon`. Les `minutes` d’un choix sont consommées par l’horloge city existante puis synchronisées avec le runtime narratif ; elles ne constituent pas un minuteur frontend.

Les DTO n’exposent ni variables internes, ni bindings, ni pile, ni deck, ni corrélations secrètes. Les projections de liste sont en lecture seule (`persist: false`).

La projection du prologue est actuellement **en lecture seule** : ses commandes legacy conservent l’autorité des effets. Les adaptateurs factions/Péchés lisent les états existants ; l’effet de Souillure délègue à `grantTaint`.

## Adaptateurs de nœuds et checkpoints automatiques

Un handler de nœud peut répondre `continue` avec un `nodeId` optionnel pour rediriger une résolution, par exemple un `skill-check` vers son nœud de succès ou d’échec. La redirection suit les mêmes limites de transitions automatiques que les transitions déclaratives.

Sans handler enregistré, un nœud `wait` utilise nativement `eventType`, `correlationId`, `offset` ou `deadline`, `priority` et `onDeadline`. Il produit un `WaitState` persisté ; aucune transition automatique ne contourne l’attente.

Les nœuds `checkpoint` créent un `NarrativeCheckpoint` automatique une seule fois par visite, avec un receipt borné. Ils conservent la position narrative sans restaurer les mutations métier du monde.

Un adaptateur `travel` peut transmettre `narrativeCorrelationId` à `startTravel`. La rencontre de voyage conserve ce champ optionnel dans les saves ; `resolveTravel` publie alors `LOCATION_ENTERED` avec la corrélation exacte pour reprendre le nœud narratif.

Le catalogue accepte également `NARRATIVE_RUMOR_SPREAD`, `NARRATIVE_APPOINTMENT` et `NARRATIVE_REVELATION` pour les événements narratifs spécifiques. Les événements de domaine existants conservent leur signification.

## Vérifications

```bash
pnpm test
pnpm run typecheck
pnpm run lint
pnpm build
node scripts/smoke-http.mjs build
```

Les tests E2E Playwright nécessitent Chromium installé dans l’environnement. Les limites restantes sont l’éditeur visuel et l’interface facultative de suggestions LLM ; aucune intégration LLM réseau n’est incluse.
