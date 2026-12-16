# SUSPICION — Trois niveaux, paliers et incidents

*Chantier « Relations, dialogues Visual Novel et Suspicion » — LOT 2.*

## A. Suspicion personnelle

Dimension `suspicion` (0–100) de la `SocialRelation` (voir RELATIONS.md). Elle augmente avec les échecs sociaux, les actions mal perçues et les pouvoirs repérés ; elle baisse via `relaxSuspicion` (−4 par jour écoulé, appliqué par les systèmes de temps existants) et les excuses réussies (une par jour, pas de réduction illimitée).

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

- `detectSuspicionTierCrossing` : un palier ne déclenche son événement **qu'une seule fois** (`suspicionTierCrossed` persisté sur la relation) ; revenir sous un palier puis le franchir à nouveau le redéclenche.
- Le libellé du palier courant est exposé au frontend (`relation.suspicionLabel`) et module les chances via le poids `suspicion` de `SOCIAL_TUNING`.

## Incidents (`relations/incidents.ts`)

À 100, `resolveIncident` choisit une réaction contextuelle : avertissement verbal, refus de poursuivre, départ, appel à un garde, intervention d'un témoin, expulsion, pression territoriale (`searchHeat` +1), dénonciation.

- Le tempérament du personnage domine (fanatiques/dévots → dénonciation ; prudents → retrait), le contexte module (gardes présents → appel de garde possible).
- **Jamais de combat systématique** ; la session est suspendue ou close selon la réaction (`pendingIncident`, `closesDialogue`), le journal de ville trace l'incident (`dialogue-incident`).

## Tests

- `relations.test.ts` : franchissement unique, détente quotidienne.
- `dialogue.test.ts` : incident unique déclenché par le franchissement lors d'une action à suspicion publique, suspicion publique nulle en privé.
