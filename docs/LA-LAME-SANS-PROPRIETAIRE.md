# La lame sans propriétaire

## Statut et source canonique

- Scénario natif : `ownerless-blade`, version `1`, répétition `once`.
- Titre public : **La lame sans propriétaire**.
- Source canonique : le chantier fourni par le propriétaire. Aucun scénario externe n’était présent dans le repository.
- Le scénario utilise le moteur narratif générique, son registre, son validateur, son runtime, sa mémoire, ses événements, ses échéances et ses checkpoints.
- Les flags `OWNERLESS_` sont des états narratifs persistants. Ils ne réimplémentent ni LUST, ni les contrats, ni les Péchés, ni le combat, ni l’économie.

## Canon minimal

Aubin Ferrand, comptable, est retrouvé mort dans une ruelle. Une lame portant le poinçon de la Forgeronne est découverte. Gil, débardeur ivre, dormait à proximité et Kaede souhaite clore rapidement l’affaire.

La lame appartient en réalité aux trois lames de serment qui scellent la trêve entre les Familles, les Clans et les Ordres. Son sang peut être interprété comme une rupture du pacte. Les Familles agissent par les contrats et l’économie, les Clans par les serments, les alliances et les forces, les Ordres par leurs intérêts propres. Une puissance obscure exploite les tensions.

La Bête royale et la Vérité restent inaccessibles tant que les conditions narratives ne sont pas remplies. Aucun origine, pouvoir, identité ou lien avec le Trône Cendré n’est inventé.

## Actes et graphes

Le graphe racine contient 49 nœuds, dont les appels aux sous-graphes et les quatre fins. Les 17 sous-graphes contiennent 117 nœuds. Au total : 166 nœuds, 62 choix et 178 transitions, transitions de choix comprises.

### Acte I — Une affaire ordinaire

- Découverte du corps et de la lame.
- Rencontre avec Kaede.
- Inspection de la scène, interrogatoire de Gil et recherche de témoins.
- Accusation, défense, refus de conclure ou confrontation des contradictions.
- L’examen de la lame ouvre la révélation de l’acte II ; la Forgeronne confirme ensuite le serment.

Sous-graphes : `inspect_scene`, `interrogate_gil`, `search_witnesses`.

### Acte II — Les trois lames de serment

- Révélation de la dimension diplomatique de la lame.
- Investigations parallèles des Familles, Clans, Ordres et bas-fonds.
- Nouvelle rencontre avec la Forgeronne et comparaison avec Kaede.
- Le Conseil nocturne exige des découvertes et un appui réel, pas un score de route.

Sous-graphes : `forge_analysis`, `kaede_meeting`, `families_investigation`, `clans_investigation`, `orders_investigation`, `underworld_investigation`. L’accès aux bas-fonds utilise un aller/retour `travel` réel entre la ville et le Hameau des Passeurs ; une encounter en route attend `LOCATION_ENTERED` avec la corrélation exacte.

### Acte III — Le Conseil nocturne

- Convocation et rendez-vous daté dans l’horloge du monde.
- Participation ouverte, observation discrète, infiltration ou absence.
- Les échecs laissent des informations indirectes exploitables dans les recherches.
- Le Conseil révèle un réseau clandestin sans révéler automatiquement la Bête royale.

Sous-graphes : `council_attendance`, `council_observation`, `council_infiltration`.

### Actes IV et V — Le jeu des influences

- Recherches royales et croisement des sources.
- Les engagements sont rendus possibles par des faits, des appuis, des épreuves et des actes.
- Les quatre résolutions sont des cinématiques suivies de fins du graphe racine.
- La voie secrète est un choix `hint` conditionné par `visibleWhen`; elle est absente du DTO avant les découvertes.

Sous-graphes : `royal_research`, `peace_operation`, `black_operation`, `war_operation`, `silence_operation`. Chaque action du graphe racine ouvre une opération avec ses propres choix avant la cinématique de résolution.

## Types de nœuds utilisés

| Type | Utilisation |
|---|---|
| `dialogue` | Interrogatoires, négociations, confrontations et témoignages |
| `narration` | Observations, transitions et conséquences |
| `cinematic` | Meurtre, révélations, Conseil et résolutions |
| `choice` | Investigations, expressions, actions et engagements conditionnels |
| `condition` | Ouvertures et vérifications de faits persistants |
| `skill-check` | Examens, persuasion, observation et infiltrations avec stats du joueur et canal RNG city déterministe |
| `wait` | Départ d’un témoin, rumeur et convocation |
| `travel` | Aller/retour réel vers les bas-fonds avec encounter et `LOCATION_ENTERED` |
| `objective` | Objectif connu du joueur sur les registres d’Aubin |
| `subgraph` | Investigations et séquences réutilisables |
| `checkpoint` | Reprise après le meurtre, la révélation et la convocation |
| `ending` | Retour des sous-graphes et fins du graphe racine |

Les types `combat`, `minigame`, `event` et `reward` ne sont pas utilisés dans cette version : leurs adaptateurs de production ne sont pas tous disponibles ou leurs règles de résolution exigent un rattachement métier supplémentaire. Aucun combat, casino ou déplacement factice n’a été ajouté. Le type `travel` délègue à `startTravel`/`resolveTravel`; les activités du monde existantes déclenchent la synchronisation du runtime narratif.

## Conditions des trajectoires

Les conditions sont des predicates `ownerless-flag` sur les flags persistants. Elles ne sont pas quatre compteurs.

| Trajectoire | Conditions minimales implémentées | Déblocage persistant |
|---|---|---|
| Trêve et Paix | `OWNERLESS_KAEDE_ALLIANCE`, `OWNERLESS_NETWORK_CONFIRMED`, `OWNERLESS_PEACE_PREPARE` | `OWNERLESS_UNLOCK_PEACE_CHAIN` |
| La Quatrième Lame | `OWNERLESS_BLACK_CONTACT`, `OWNERLESS_BLACK_TRIAL`, `OWNERLESS_COVER` | `OWNERLESS_UNLOCK_BLACK_ORDER` |
| La Guerre | une puissance Famille ou Clan, `OWNERLESS_FORCE_ASSESSMENT`, `OWNERLESS_RIVALRY_EXPLOITED` | `OWNERLESS_UNLOCK_CLAN_WAR` |
| Le Silence | réseau confirmé, connaissance royale, forces contrôlables et `OWNERLESS_TRUTH_CONFIRMED` | `OWNERLESS_UNLOCK_PALACE` |

La résolution pose aussi `OWNERLESS_COMPLETED` et le flag de route correspondant. Les flags de déblocage sont des contrats persistants, pas l’implémentation des systèmes futurs.

### Matrice des opérations et conséquences

| Action racine | Choix dans l’opération | Conséquence narrative persistante |
|---|---|---|
| Protéger les témoins | Protéger les témoins | `OWNERLESS_PEACE_PROTECTED` |
| Protéger les témoins | Couper les communications | `OWNERLESS_PEACE_COMMUNICATION_CUT` |
| Mission pour les ombres | Accomplir la mission | `OWNERLESS_BLACK_MISSION` |
| Mission pour les ombres | Protéger la couverture | `OWNERLESS_COVER_PROTECTED` |
| Soutenir les rivalités | Sceller une alliance | `OWNERLESS_WAR_ALLIANCE` |
| Soutenir les rivalités | Exploiter une division | `OWNERLESS_WAR_RIVALRY` |
| Prendre le contrôle des forces | Contrôler les forces | `OWNERLESS_SILENCE_FORCES` |
| Prendre le contrôle des forces | Partager la Vérité en cercle fermé | `OWNERLESS_SILENCE_TRUTH` |

Ces actes alimentent la mémoire et les futurs consommateurs des déblocages ; ils ne sont pas des scores de trajectoire.

## Mémoire et confidentialité

`ownerless-discover` écrit à la fois le flag durable et une entrée `NarrativeMemoryEntry` avec identifiant déterministe `ownerless:memory:<flag>`.

- Les témoignages et rumeurs peuvent rester `confirmed: false`.
- Les découvertes matérielles et les serments peuvent être confirmés.
- Les informations clandestines et royales sont `private` ou `player` selon le cas.
- Les flags `OWNERLESS_` sont filtrés du DTO de donjon.
- Les variables, la pile, les bindings et les corrélations ne sont pas exposés par le DTO narratif.
- Les choix cachés sont filtrés côté serveur ; la voie secrète utilise `visibleWhen` avec `hint`.

## Événements autonomes et échéances

Quatre templates versionnés sont enregistrés :

| Template | Événement | Corrélation | Condition |
|---|---|---|---|
| `ownerless-gil-departure` | `PERSON_STATUS_CHANGED` | `ownerless:gil:departure` | Témoignage de Gil non confirmé |
| `ownerless-rumor-spread` | `NARRATIVE_RUMOR_SPREAD` | `ownerless:rumor` | Rumeur non confirmée |
| `ownerless-council-summons` | `NARRATIVE_APPOINTMENT` | `ownerless:council` | Invitation confirmée |
| `ownerless-verite-revealed` | `NARRATIVE_REVELATION` | `ownerless:verite` | Révélation confirmée |

Les templates ont des cooldowns et des limites de répétition. Leurs définitions restent immuables dans le registre global : l’activation est évaluée par partie courante via un adaptateur d’activation, sans mutation globale. Une partie terminée (`OWNERLESS_COMPLETED`) ou abandonnée (`OWNERLESS_ABANDONED`) n’émet plus, sans empêcher une autre partie active du même processus d’émettre ; un abandon refuse aussi une reprise automatique. Les attentes reprennent uniquement avec le type et la corrélation exacts. Les échéances utilisent `onDeadline: continue` pour ouvrir une récupération plutôt qu’échouer toute l’instance.

Les nouveaux types d’événements sont ajoutés au catalogue narratif. Les activités city qui consomment du temps synchronisent le runtime après une commande réussie, sans horloge `Date.now()`.

## Checkpoints et persistance

Les checkpoints automatiques sont créés aux nœuds `act1.checkpoint`, `act2.checkpoint` et `act3.checkpoint`. Ils conservent le graphe, la pile, la visite, la révision et l’attente. Ils ne restaurent pas le monde métier.

Les tests couvrent la sauvegarde/rechargement pendant une attente, la reprise par événement, les receipts et l’activation des templates par partie après redémarrage du serveur. Le scénario et ses adaptateurs sont réenregistrés à la restauration d’une sauvegarde et à la création du serveur HTTP, avant toute projection DTO. Le checkpoint manuel existant reste disponible dans l’UI narrative.

## Commandes et point d’entrée

- `ownerless-blade-start` : démarrage dédié, conditionné par le prologue, la présence en ville, l’absence de combat/raid et l’absence d’instance active.
- `narrative-start` refuse `ownerless-blade` pour empêcher un démarrage secret arbitraire.
- `narrative-advance`, `narrative-choice`, `narrative-interrupt`, `narrative-resume`, `narrative-checkpoint` et `narrative-abandon` restent génériques.
- Le bouton **La lame sans propriétaire** apparaît dans la navigation existante seulement lorsque le démarrage est disponible.
- `apps/web/src/game-api.js` et `packages/contracts/src/actions.ts` exposent la nouvelle action.

## Contrats des systèmes futurs

| Système | État fourni | Non implémenté volontairement |
|---|---|---|
| Chaîne de démantèlement | `OWNERLESS_UNLOCK_PEACE_CHAIN` | Quêtes ultérieures et pacification automatique de toute la ville |
| Ordre de la Main Noire | `OWNERLESS_UNLOCK_BLACK_ORDER` | Hiérarchie, économie et pouvoir de l’Ordre |
| Guerre des clans | `OWNERLESS_UNLOCK_CLAN_WAR` | Carte de guerre, territoires et affrontements |
| Conquête du Palais et de La Bête | `OWNERLESS_UNLOCK_PALACE` | Aventure secrète et révélation anticipée |

Ces contrats doivent être consommés par les futurs systèmes via les flags persistants et leurs propres règles d’accès. Aucune page vide ou fausse interface n’est créée.

## Tests et limites

Les tests du fichier `ownerlessBladeNarrative.test.ts` couvrent la validation structurelle, les quatre parcours, les skill-checks, les correlations, les échéances, les templates, la synchronisation city, la sauvegarde, les `requestId`, le démarrage conditionné et la confidentialité.

Limites de cette lot :

- Les adaptateurs de production pour combat, minigame, event et reward ne sont pas tous implémentés ; ces types ne sont donc pas simulés. Le travel utilise les systèmes réels de déplacement.
- Les chains de quêtes et les systèmes débloqués restent futurs.
- Les arbitrages de lore sur la Bête, le Trône Cendré, le jumeau et la sœur de You restent ouverts.
- Les tests E2E dépendent de Chromium et doivent être documentés séparément s’il est indisponible.
