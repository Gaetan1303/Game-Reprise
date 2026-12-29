# Tsunade — La dette des âmes

## État de cette tranche

La quête est jouable dans le moteur de dialogue visual novel et dans le moteur urbain existant. Les 500 or sont révélés pendant l’enquête, mais ne sont pas débités à l’ouverture. Le brief fixe 60 minutes comme cible humaine ; cette cible n’est pas certifiée par les parcours automatisés.

La personne nommée « la Marraine » est **Kuroba Marraine**. Le dépôt conserve l’identifiant de sauvegarde `marraine` pour préserver les campagnes PR57 ; son nom affiché est `Kuroba Marraine`.

## Graphe actuel

```mermaid
flowchart TD
  A[1 · La taverne] --> B[1 · Observer / parler / jouer]
  B --> C[2 · Recouper les indices]
  C --> D{Deux indices réunis ?}
  D -->|non| C
  D -->|oui| E[2 · Révélation des 500 or]
  E --> F[3 · Piste de l’arrière-salle]
  F -->|casino| G[3 · Salle clandestine]
  G --> H[21 · tirage sauvegardé]
  G --> I[Deux dés · pari pair/impair]
  G --> J[Observer / personnel / registre / partir]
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
  N -->|Contrôle · victoire et comptes| S[6 · La voie du péché : avarice]
  S -->|Refuser| X[6 · Épilogue domination / refus]
  S -->|Encaisser puis lier les dettes| T[6 · Couronner ou briser les contrats]
  T -->|Couronner| U[6 · Avarice couronnée]
  T -->|Briser| X
  N -->|Affrontement| V[Combat urbain dédié]
  V -->|Victoire · éliminer| O
  V -->|Victoire · décliner| N
  V -->|Fuite / défaite| N
```

Les identifiants persistés des scènes et choix sont définis dans `apps/api/src/game/quests/tsunadeDebtScenario.ts`. Les conditions et les effets vivent dans `tsunadeDebt.ts` et `apps/api/src/game/dialogue/tsunadeQuestActions.ts`. La cible du PNJ est centralisée dans `tsunadeExpectedNpc` pour le DTO, le dialogue et la commande.

## Scènes et choix

| Chapitre | Cible du brief | Scènes implémentées | Points de passage |
|---|---:|---|---|
| 1 — Une mauvaise série | 8 min | Rencontre, observation, partie racontée, discussion et possibilité de revenir | Marque de carte, pertes anciennes, piste des jeux clandestins |
| 2 — L’échéance | 8 min | Tavernière, billet, rumeurs, retour à Tsunade, contrat ou négociation | Le montant 500 or apparaît après au moins deux indices |
| 3 — Le casino clandestin | 15 min | Salle, vingt-et-un, dés, observation, personnel, registre, seconde partie et sortie | Les jetons sont internes et ne changent jamais l’or |
| 4 — Kuroba Marraine | 12 min | Audience, contrat d’âme, comptes, promesse, Ombres et arbitrage | Kuroba devient joignable dans les rues basses au chapitre 4 |
| 5 — Les comptes se règlent | 12 min | Soutien, reprise, démantèlement, alliance, contrôle sous conditions ou combat urbain | Les garanties, preuves, alliances et résultats de table ouvrent ou ferment les issues |
| 6 — Le lendemain | 5 min | Épilogue et, après domination, quête secrète en trois scènes | La couronne d’avarice ou son refus sont persistés |

Les durées du tableau sont les valeurs-cibles du brief, pas une mesure de temps réel. Les minutes consommées par le calendrier du jeu ne sont pas une mesure de durée de jeu humain.

## Conditions du chapitre 5

- **Soutenir Tsunade** exige une garantie : contrat demandé, négociation proposée, promesse tenue, contrat d’âme lu ou confiance Tsunade ≥ 10.
- **Reprendre les comptes** exige 500 or disponibles et une preuve financière : registre authentifié, détail des comptes, copie du contrat ou espionnage du cartel.
- **Démanteler le cartel** exige le registre authentifié, ou une copie du contrat corrobore par les comptes, la méthode du croupier ou le témoignage du personnel.
- **Alliance avec Kuroba** exige un contact ou une alliance et n’est pas disponible après un refus de son offre.
- **Contrôle du casino** exige une fréquentation non contournée, une vérification des comptes et une victoire au casino. Une perte, un abandon ou une enquête sans mise ferment cette issue.
- Tous les choix passent aussi par les contrôles de lieu, de PNJ et de temps, y compris le trajet de retour avant 20 h.

## Conséquences

| Résultat interne | Effet persistant | Coût / limite |
|---|---|---|
| `love` | Rupture du contrat de Tsunade et confiance accrue si le joueur l’a soutenue | La dette ne donne aucune autorisation intime ; l’issue combat exige la résolution urbaine |
| `neutral` — reprise | Débit de 500 or, drapeau de reprise et revenu de ville résolu | Trésorerie et preuve requises |
| `neutral` — démantèlement | Infamie de ville réduite, stabilité diminuée | Le contrat d’âme n’est pas automatiquement rompu |
| `betrayal` | Alliance persistée, confiance de Tsunade réduite, confiance de Kuroba accrue | Obligations politiques futures |
| `domination` | Contrôle du casino persisté, revenu journalier de 10 or et infamie accrue | Ouvre `La voie du péché : avarice` au lieu de clore immédiatement la quête |

La quête secrète peut être refermée sans couronnement. Le couronnement pose `SIN_QUEST_IV_GREED`, accorde une fois 4 PG via l’enveloppe existante `sins.reserved` et débloque le chemin du talent `greed.crown.banker`, sous les exigences normales de souillure, niveau, rangs et PG. Si cette enveloppe est saturée, la quête se termine sans bloquer la campagne et le message signale que la récompense reste en attente.

Ces revenus de ville sont traités une fois par jour dans le tick de ville, protégé par `lastResolvedDay`. Aucun bonus initial massif n’est accordé.

## Mini-jeux

### Vingt-et-un simplifié

- 52 cartes représentées par 13 rangs répétés quatre fois ; figures à 10, as à 1 ou 11.
- Mise fixe : 2 jetons de la maison. Le joueur peut tirer, tenir ou abandonner.
- Le croupier tire jusqu’à 17. Une victoire rend 4 jetons, une égalité rend 2 jetons, une défaite conserve la mise à la maison.
- L’abandon est atomique : la manche passe à `abandoned`, le résultat à `loss`, la décision à `abandoned` et le nœud à `ch3.casino-result`. Les deux jetons ne sont pas remboursés et une seconde abandon de la même manche est refusée.
- Le sabot mélangé, les mains, le tour, la mise et le résultat sont dans `TsunadeDebtState`. Un rechargement ne redistribue pas la main.

### Deux dés

- Mise fixe : 2 jetons. Pair ou impair est choisi avant que le résultat soit révélé.
- Deux d6 équitables : la somme a une probabilité de 50 % d’être paire et 50 % d’être impaire.
- Une victoire rend 4 jetons, une défaite perd la mise ; retirer son pari avant le lancer rend les 2 jetons. Cette règle de retrait avant lancer ne s’applique pas à l’abandon du vingt-et-un.
- La graine vient de la source déterministe de ville, puis le résultat est enregistré dans la manche.

## Combat et reprise

Pendant l’arc, les combats génériques contre Kuroba sont refusés : le duel doit passer par la machine de quête au checkpoint prévu. Une résolution hors quête est également refusée. La victoire, la fuite, la défaite, le statu quo et la disparition du PNJ sont réconciliés sans laisser la campagne bloquée.

Le duel suspend la session de dialogue. Après une fuite ou une défaite, le même dialogue reprend ; après l’élimination de Kuroba, une conversation d’épilogue avec Tsunade est ouverte. Le frontend remonte cette session active après `urban-leave`. Les anciens combats génériques encore présents dans une sauvegarde sont résolus dans la même machine de quête.

## Sauvegarde et migration PR57

`TsunadeDebtState` est versionné (`version: 1`) et sérialisé avec la campagne. Il conserve le statut, le chapitre, le nœud, l’historique, les indices, les décisions, les jetons, la manche complète, le checkpoint et la conclusion. Le checkpoint suit chaque nœud, y compris les scènes secrètes. Le rollback transactionnel inclut cet état.

À l’import d’une ancienne campagne :

- `TSUNADE_QUEST_STARTED` seul reprend au chapitre 2 sans ajouter d’indice ni de choix fictif ;
- `TSUNADE_DEBT_COLLECTED` reprend à la piste du chapitre 3 et conserve le débit ancien ; aucun nouveau débit n’est fait ;
- un ancien flag de route reprend terminée au chapitre 6, conserve cette conclusion et ne déclenche aucune récompense supplémentaire ;
- les anciens flags restent lisibles ; les nouvelles parties n’utilisent plus les commandes de choix de route PR57.

L’export de sauvegarde restaure une partie en cours sans reroll. Les commandes de dialogue passent par les reçus idempotents existants et rejettent un écran obsolète ou un choix hors de la scène active. Une session active devient suspendue au chargement ; une PNJ disparue est réconciliée sans bloquer la reprise.

## Vérifications et mesures

Commandes exécutées sur l’arbre livré :

- `pnpm typecheck` — réussi ;
- `pnpm lint` — réussi ;
- `pnpm test` — 138 fichiers, 1 247 tests réussis ;
- `pnpm build` — réussi ;
- `pnpm test:e2e` — 20 tests réussis.

Les trois parcours ci-dessous utilisent de vrais clics Playwright, des sauvegardes et rechargements dans le navigateur. Les temps muraux commencent après la préparation de la campagne en ville et excluent l’onboarding. Ils mesurent un automate, pas un joueur humain.

| Parcours | Temps mural automatisé | Minutes de calendrier consommées | Résultat |
|---|---:|---:|---|
| Échec : abandon du vingt-et-un, sauvegarde, rechargement, épilogue | 6,812 s | 205 min | Contrat libéré par le soutien, contrôle du casino fermé |
| Réussite : victoire aux dés, conditions du chapitre 5, domination et couronnement | 6,742 s | 277 min | `SIN_QUEST_IV_GREED` et quête secrète terminée |
| Enquête : personnel, preuves, aucune mise | 6,363 s | 245 min | Cartel démantelé, 10 jetons conservés |

Le test de réussite utilise la graine déterministe persistée pour choisir le pari gagnant ; il valide le flux et la persistance, pas l’équilibrage du hasard.

## Limites connues

- La durée humaine d’une heure n’est pas certifiée. Les mesures automatisées ci-dessus ne doivent pas être présentées comme une validation de cette cible.
- Les scènes restent plus courtes que les cibles narratives du brief pour un lecteur humain ; une mesure manuelle reste nécessaire.
- Si l’enveloppe de récompense est saturée, les 4 PG de la couronne restent en attente sans bloquer la fin de quête.
