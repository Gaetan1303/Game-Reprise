# Tsunade — La dette des âmes

## État de cette tranche

La scène de départ, l’enquête, la salle de jeu, la négociation, plusieurs conclusions et le combat urbain dédié sont raccordés au jeu. Les 500 or sont révélés au cours de l’enquête : ils ne sont pas débités à l’ouverture. Le brief fixe 60 minutes comme cible, mais cette durée n’a pas été mesurée sur un parcours manuel. Les scènes et embranchements actuels ne permettent pas encore de certifier une première partie d’une heure.

La personne nommée « la Marraine » est **Kuroba Marraine**. Le dépôt garde l’identifiant de sauvegarde `marraine` pour préserver les campagnes PR57 ; son nom affiché est désormais `Kuroba Marraine`.

## Graphe actuel

```mermaid
flowchart TD
  A[1 · La taverne] --> B[1 · Observer / parler / jouer]
  B --> C[2 · Recouper les indices]
  C --> D{Deux indices réunis ?}
  D -->|non| C
  D -->|oui| E[2 · Révélation des 500 or]
  E --> F[3 · Piste de l'arrière-salle]
  F -->|casino| G[3 · Salle clandestine]
  G --> H[21 · tirage sauvegardé]
  G --> I[Deux dés · pari pair/impair]
  G --> J[Observer / registre / partir]
  H --> K[3 · Résultat et registre]
  I --> K
  J --> L[4 · Kuroba Marraine révélée]
  K --> L
  L --> M[4 · Négociation et garanties]
  M --> N[5 · Comptes à régler]
  N -->|Soutenir Tsunade| O[6 · Épilogue amour]
  N -->|Reprise · 500 or| P[6 · Épilogue neutre / reprise]
  N -->|Démantèlement| Q[6 · Épilogue neutre / démantèlement]
  N -->|Alliance| R[6 · Épilogue trahison]
  N -->|Contrôle de la salle · conditions| S[6 · Épilogue domination économique]
  N -->|Affrontement| T[Combat urbain standard]
  T -->|Victoire · éliminer| O
  T -->|Victoire · décliner| N
  T -->|Fuite / défaite| N
```

Les identifiants persistés des scènes et choix sont définis dans `apps/api/src/game/quests/tsunadeDebtScenario.ts`. Les conditions d’accès et les effets vivent dans `tsunadeDebt.ts` et `apps/api/src/game/dialogue/tsunadeQuestActions.ts`.

## Scènes et choix

| Chapitre | Cible du brief | Scènes implémentées | Points de passage |
|---|---:|---|---|
| 1 — Une mauvaise série | 8 min | Rencontre, observation, partie racontée, discussion et possibilité de revenir | Marque de carte, pertes anciennes, piste des jeux clandestins |
| 2 — L’échéance | 8 min | Tavernière, billet, rumeurs, retour à Tsunade, contrat ou négociation | Le montant 500 or apparaît après la découverte d’indices |
| 3 — Le casino clandestin | 15 min | Salle, règles visibles, vingt-et-un, dés, observation, registre et sortie | Les jetons sont internes et ne changent jamais l’or |
| 4 — Kuroba Marraine | 12 min | Audience, contrat d’âme, comptes, promesse, Ombres et arbitrage | PNJ absent des rencontres avant le chapitre 4 |
| 5 — Les comptes se règlent | 12 min | Soutien, reprise, démantèlement, alliance, contrôle sous conditions ou combat urbain | Le combat réutilise le moteur urbain ; fuite et défaite laissent une reprise possible |
| 6 — Le lendemain | 5 min | Résultat et effet durable affichés dans la conversation | Variantes selon résolution et statut du casino |

Les durées du tableau sont les valeurs-cibles du brief, pas une mesure de temps réel. Les minutes consommées par le calendrier du jeu ne sont pas une mesure de durée de jeu humain.

## Conséquences

| Résultat interne | Effet persistant | Coût / limite |
|---|---|---|
| `love` | Rupture du contrat de Tsunade, confiance accrue si le joueur l’a soutenue | La dette ne donne aucune autorisation intime ; l’issue combat exige la résolution urbaine |
| `neutral` — reprise | Débit de 500 or, drapeau de reprise et 5 or de revenu par jour de ville résolu | Trésorerie requise ; les factions surveillent la reprise |
| `neutral` — démantèlement | Infamie de ville réduite, stabilité diminuée | Vide politique réel ; le contrat d’âme n’est pas automatiquement rompu |
| `betrayal` | Alliance persistée, confiance de Tsunade réduite, confiance de Kuroba accrue | Obligations politiques futures ; aucun asservissement imposé |
| `domination` | Contrôle du casino persisté, revenu journalier de 10 or et infamie accrue | Conditions : fréquentation du casino et vérification des comptes ; l’état d’Avarice n’est pas déclenché car le dépôt ne fournit pas de chaîne de déblocage exploitable pour cette quête |

Ces revenus sont traités une fois par jour dans le tick de ville, protégé par `lastResolvedDay`. Aucun bonus initial massif n’est accordé.

## Mini-jeux

### Vingt-et-un simplifié

- 52 cartes représentées par 13 rangs répétés quatre fois ; figures à 10, as à 1 ou 11.
- Mise fixe : 2 jetons de la maison. Le joueur peut tirer, tenir ou abandonner.
- Le croupier tire jusqu’à 17. Une victoire rend 4 jetons, une égalité rend 2 jetons, une défaite conserve la mise à la maison.
- Le sabot mélangé, les mains, le tour, la mise et le résultat sont dans `TsunadeDebtState`. Un rechargement ne redistribue pas la main.

### Deux dés

- Mise fixe : 2 jetons. Pair ou impair est choisi avant que le résultat soit révélé.
- Deux d6 équitables : la somme a une probabilité de 50 % d’être paire et 50 % d’être impaire.
- Une victoire rend 4 jetons, une défaite perd la mise ; retirer son pari avant le lancer rend les 2 jetons.
- La graine vient de la source déterministe de ville, puis le résultat est enregistré dans la manche.

## Sauvegarde et migration PR57

`TsunadeDebtState` est versionné (`version: 1`) et sérialisé avec la campagne. Il conserve le statut, le chapitre, le nœud, l’historique, les indices, les décisions, les jetons, la manche complète, le checkpoint et la conclusion. Le rollback transactionnel inclut cet état.

À l’import d’une ancienne campagne :

- `TSUNADE_QUEST_STARTED` seul reprend au chapitre 2 sans ajouter d’indice ni de choix fictif ;
- `TSUNADE_DEBT_COLLECTED` reprend à la piste du chapitre 3 et conserve le débit ancien ; aucun nouveau débit n’est fait ;
- un ancien flag de route reprend terminée au chapitre 6, conserve cette conclusion et ne déclenche aucune récompense supplémentaire ;
- les anciens flags restent lisibles ; les nouvelles parties n’utilisent plus les commandes de choix de route PR57.

L’export de sauvegarde restaure une partie en cours sans reroll. Les commandes de dialogue passent par les reçus idempotents existants et rejettent un écran obsolète ou un choix hors de la scène active.

## Limites à vérifier avant publication

- Vérifications locales : `pnpm run typecheck`, `pnpm run lint`, `pnpm test` (137 fichiers, 1 229 tests), `pnpm build` et `pnpm test:e2e` (16 tests) réussis. L’E2E Tsunade couvre la découverte en ville, le démarrage du chapitre 1, la suspension puis la reprise ; il ne joue pas les conclusions complètes.
- Mesurer une partie manuelle et vérifier qu’elle approche réellement 60 minutes.
- Jouer des parcours complets réussite casino, échec casino et enquête alternative ; mesurer leurs durées et vérifier les transitions de l’épilogue après le combat.
- Étendre les E2E Playwright par clics depuis une campagne jouable, y compris import/export à chaque checkpoint et perte de réponse réseau.
- Les scènes restent plus courtes que les cibles de temps du brief ; la négociation doit encore intégrer des répliques réellement conditionnelles selon relations, alliances et résultat de table.
- L’issue économique d’Avarice reste volontairement non reliée à `SIN_QUEST_IV_GREED` tant qu’un vrai point d’entrée de quête n’est pas présent dans le dépôt.
