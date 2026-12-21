# SUSPICION — Trois niveaux, paliers et incidents

*Chantier « Relations, dialogues Visual Novel et Suspicion » — LOT 2.*

## A. Suspicion personnelle

Dimension `suspicion` (0–100) de la `SocialRelation` (voir RELATIONS.md). Elle augmente avec les échecs sociaux, les actions mal perçues et les pouvoirs repérés ; elle baisse via `relaxAllSuspicion` (−4 par jour, appelée une seule fois par `resolveDaily`, donc protégée par son idempotence journalière) et les excuses réussies (−6, une par jour, pas de réduction illimitée).

## B. Suspicion publique

**Pas de nouvelle jauge** : la suspicion publique est générée par action (`publicSuspicion` du catalogue, voir DIALOGUE.md) puis **pondérée par le contexte** avant d'alimenter la suspicion personnelle :

| Contexte | Multiplicateur | Témoins | Gardes |
|---|---|---|---|
| PUBLIC | ×1 | 3 | oui |
| SEMI_PRIVATE (« À l'écart ») | ×0.5 | 1 | non |
| PRIVATE | ×0 | 0 | non |

- `contextForLocation` déduit le contexte réel du lieu (taverne, emporium arcanique, guilde → à l'écart ; domaine de You, ruelle sombre, pièces privées → privé ; défaut → public).
- En privé **réel** (0 témoin) aucune suspicion publique n'est générée ; la suspicion personnelle et les résistances du PNJ restent applicables.
- Le passage en privé est une **transition métier** (tête-à-tête accepté par le moteur NTR), jamais un drapeau frontend.

## C. Suspicion territoriale

Raccordée aux systèmes existants : un incident de dénonciation augmente `searchHeat` (pression de recherche urbaine déjà en place). Aucune jauge territoriale redondante n'a été créée.

## Paliers (`relations/suspicion.ts`)

| Palier | Seuil | Libellé |
|---|---|---|
| 0 | 0 | Normal |
| 1 | 20 | Intrigué |
| 2 | 40 | Méfiant |
| 3 | 60 | Sur ses gardes |
| 4 | 80 | Alarmé |
| 5 | 100 | Incident |

- `detectSuspicionTierCrossing` : un palier ne se déclenche **qu'une seule fois** (`suspicionTierCrossed` persisté sur la relation). Dès que la suspicion baisse (excuses via `applyRelationDelta`, détente quotidienne), le palier franchi est rabaissé (`syncSuspicionTier`) : revenir sous un palier puis le franchir à nouveau le redéclenche.
- Le palier 5 (« Incident ») produit une réaction du PNJ (voir plus bas). Les paliers 1 à 4 produisent chacun un **événement de palier** (section suivante), en plus du libellé exposé et du poids `suspicion` des probabilités.
- Le libellé du palier courant est exposé au frontend (`relation.suspicionLabel`) et module les chances via le poids `suspicion` de `SOCIAL_TUNING`.

## Événements de palier (paliers 1 à 4)

Quand une action ratée fait franchir un palier, un événement est tiré dans le catalogue de contenu
`packages/content/src/dialogue/suspicionEvents.ts` (`SUSPICION_EVENT_DEFINITIONS`), puis résolu par
`relations/suspicionEvents.ts`. Même vocabulaire que les événements de ville : définitions déclaratives, effets
`CityEffect`, tirage pondéré (`drawEvent`) sur un canal aléatoire dédié (`suspicion-event`, rejouable : même jour, même
compteur, même résultat).

| Palier | Visibilité | Événements | Conséquences |
|---|---|---|---|
| 1 · Intrigué | toujours | un regard de trop ; une question anodine | narration seule |
| 2 · Méfiant | toujours | une distance prudente ; des réponses évasives | confiance −3, ou confiance −2 et familiarité −2 |
| 3 · Sur ses gardes | avec témoins | des chuchotements | confiance −3 ; **infamie de la ville +1** et journal de rumeur |
| 3 · Sur ses gardes | sans témoin | une porte vérifiée | confiance −4 |
| 4 · Alarmé | avec témoins | les passants sont prévenus (poids 10) ; un garde est prévenu (poids 6) | confiance −5 / −3 ; infamie +2 / +1 et journal |
| 4 · Alarmé | sans témoin | un dernier avertissement | confiance −5, respect −2 |

- **Une fois par franchissement** : `suspicionTierCrossed` empêche de rejouer l'événement tant que la suspicion reste dans le palier ; il se rouvre quand elle redescend (excuses, détente quotidienne).
- Si un échec fait sauter plusieurs paliers d'un coup, seul l'événement du palier atteint est joué.
- **Effets de ville** : l'infamie réutilise `applyCityEffects`, donc la règle existante « un incident d'infamie en ville met les gardes en alerte » s'applique : `searchHeat` +1, une fois par jour. Les rumeurs exigent des témoins ; en privé, aucun effet de ville.
- **Traces** : une ligne de narration dans la conversation, une entrée `suspicion-event` dans l'historique de la ville et un événement relationnel de type `suspicion` (qui ne compte pas comme un incident pour la récidive).
- Pour ajouter un événement, il suffit d'ajouter une définition au catalogue : le test `suspicionEvents.test.ts` vérifie que chaque palier reste couvert avec et sans témoins, que les poids sont positifs, que la jauge de suspicion n'est jamais modifiée par un événement et que seuls `infamy` et `log` sont utilisés.

## Incidents (`relations/incidents.ts`)

L'incident est évalué **après chaque action ratée**, que la hausse vienne de la suspicion publique ou des seuls impacts relationnels de l'échec (échec de discussion, contexte privé où la suspicion publique est nulle). À 100, `resolveIncident` choisit une réaction contextuelle.

Réactions, évaluées dans cet ordre (première règle qui s'applique, voir `relations/incidents.ts`) :

| # | Condition | Réaction | Effet |
|---|---|---|---|
| 1 | tempérament prudent, timide ou secret | `departure` | ferme la conversation, le PNJ s'éloigne |
| 2 | tempérament zélé, rigide, pieux ou dévoué | `guard-call` (lieu gardé) ou `denunciation` | Kaede est appelée (combat urbain si le héros peut se battre) ; sinon `searchHeat` +1 (plafond 4) |
| 3 | **récidive** (au moins un incident déjà journalisé avec ce PNJ) et aucun témoin (privé) | `refusal` | ferme la conversation ; le PNJ refuse de vous parler pour le reste de la journée |
| 3 | **récidive** devant des témoins | `territorial-pressure` | ferme la conversation ; `searchHeat` +1 (plafond 4) |
| 4 | établissement (contexte « à l'écart » : taverne, emporium, guilde) | `expulsion` | ferme la conversation, le joueur est reconduit au quartier (`service = null`) ; le PNJ refuse de vous parler aujourd'hui et demain |
| 5 | lieu public gardé avec au moins 2 témoins (pas au village) | `witness-intervention` | ferme la conversation ; confiance −5 auprès du PNJ ; aucun verrou |
| 6 | sinon (village, privé) | `verbal-warning` | avertissement, la conversation continue |

- Les valeurs d'équilibrage sont dans `INCIDENT_TUNING` (`witnessInterventionMinWitnesses`, `witnessInterventionTrustLoss`, `territorialPressureHeat`, `refusalLockDays`, `expulsionLockDays`).
- Le **verrou** est `SocialRelation.lockedUntilDay` (persisté, normalisé à la lecture d'une sauvegarde, `null` par défaut). Tant que `state.day < lockedUntilDay`, `npcAccessReason` répond « <PNJ> refuse de vous parler pour le moment. » : cela bloque l'ouverture d'un dialogue et les actions qui passent par cet accès. Un verrou existant n'est jamais raccourci.
- Les tempéraments des PNJ sont presque tous « unknown » dans le contenu actuel : en pratique, ce sont le contexte et la récidive qui décident.
- Aucune réaction ne déclenche un combat sauf `guard-call` à la porte de la ville.

- Le tempérament du personnage domine (fanatiques/dévots → dénonciation ; prudents → retrait), le contexte module (gardes présents → appel de garde possible).
- **Jamais de combat systématique** ; la session est suspendue ou close selon la réaction (`pendingIncident`, `closesDialogue`), le journal de ville trace l'incident (`dialogue-incident`).

## Tests

- `relations.test.ts` : franchissement unique, détente quotidienne.
- `suspicion-lifecycle.test.ts` : palier rabaissé quand la suspicion baisse, `relaxAllSuspicion`, détente de −4 par journée résolue (une seule fois), plafond ±35 % des modificateurs.
- `dialogue-suspicion.test.ts` : incident après un échec sans suspicion publique (public et privé), pas d'incident sous le palier, un seul incident par franchissement puis nouvel incident après apaisement ; expulsion, refus et pression territoriale de bout en bout.
- `suspicion-events.test.ts` (API) et `suspicionEvents.test.ts` (contenu) : tirage par palier et par visibilité, conséquences, journaux, déterminisme, persistance du type `suspicion` ; `dialogue-suspicion.test.ts` couvre aussi les événements de palier en dialogue.
- `incident-reactions.test.ts` : échelle de décision des 8 réactions, verrou (jamais raccourci), `searchHeat` plafonné, persistance de `lockedUntilDay`.
- `dialogue.test.ts` : incident unique déclenché par le franchissement lors d'une action à suspicion publique, suspicion publique nulle en privé.

## Autres « suspicions » du dépôt (hors périmètre)

Trois autres jauges portent ce nom et ne sont pas reliées à celle-ci : `CityRelationshipStat.suspicion` (faction/établissement, simple amorce de la relation au premier contact), la suspicion opérationnelle du contre-espionnage des missions (reconstruite depuis l'historique) et la suspicion d'infiltration de `packages/lust` (seuil `blownAt`). `searchHeat` (0–4) est la pression de recherche urbaine. Voir `SOCIAL_SYSTEM_INVENTORY.md`, « Suspicion double ».
