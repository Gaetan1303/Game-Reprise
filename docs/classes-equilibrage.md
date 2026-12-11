# Simulation des voies

Chaque stratégie joue les 18 signatures pendant 30 jours avec les graines 7, 73 et 137. Les deux premières stratégies commencent avec un piège et un garde gobelin. La troisième dépense une partie de l’or initial pour ajouter deux collets et deux gardes à une défense initiale composée d’une rune de feu et d’un gobelin. Les trois conservent leurs talents initiaux.

La première stratégie lance le premier pouvoir de voie disponible. La seconde utilise aussi les sorts historiques et Frappe de l’ombre lorsque les pouvoirs de voie sont indisponibles. Les deux passent la main après épuisement des actions.

Reproduire le rapport depuis la racine avec `node scripts/balance-classes.mjs`.

## Pouvoirs de voie seuls

| Voie | Raiders vaincues / rencontrées | Sorts de voie lancés par partie (min.–max.) | Or final médian |
|---|---:|---:|---:|
| Sanguinaire | 0 / 180 | 38–44 | 0 |
| Dominateur draconique | 0 / 270 | 39–43 | 0 |
| Nécromancien | 0 / 180 | 18–19 | 0 |
| Marionnettiste | 0 / 180 | 37–42 | 0 |
| Architecte runique | 0 / 180 | 39–42 | 0 |
| Tisseur du Voile | 0 / 180 | 37–43 | 0 |
| Technomancien | 0 / 180 | 18–19 | 0 |
| Héritier du Vide | 0 / 270 | 18–30 | 0 |

## Défense combinée

| Voie | Raiders vaincues / rencontrées | Sorts de voie lancés par partie (min.–max.) | Or final médian |
|---|---:|---:|---:|
| Sanguinaire | 0 / 180 | 41–43 | 0 |
| Dominateur draconique | 0 / 270 | 39–41 | 0 |
| Nécromancien | 0 / 180 | 7–9 | 0 |
| Marionnettiste | 0 / 180 | 30–31 | 0 |
| Architecte runique | 0 / 180 | 30–30 | 0 |
| Tisseur du Voile | 0 / 180 | 31–31 | 0 |
| Technomancien | 0 / 180 | 7–9 | 0 |
| Héritier du Vide | 0 / 270 | 7–30 | 0 |

## Trois salles fortifiées

| Voie | Raiders vaincues / rencontrées | Sorts de voie lancés par partie (min.–max.) | Or final médian |
|---|---:|---:|---:|
| Sanguinaire | 44 / 180 | 38–47 | 0 |
| Dominateur draconique | 52 / 270 | 37–45 | 0 |
| Nécromancien | 51 / 180 | 7–9 | 0 |
| Marionnettiste | 51 / 180 | 30–31 | 0 |
| Architecte runique | 57 / 180 | 30–31 | 0 |
| Tisseur du Voile | 64 / 180 | 31–31 | 0 |
| Technomancien | 61 / 180 | 5–9 | 0 |
| Héritier du Vide | 61 / 270 | 7–30 | 0 |

## Comparaison pure et hybride

Parties de niveau 12, même défense, mêmes graines et 200 points de maîtrise. La configuration pure place les 200 points dans la première voie. La configuration hybride en place 100 dans chaque voie, dispose des deux signatures et donne la priorité au sort hybride disponible. Le Passage dimensionnel agit en ville, hors de ce scénario.

| Configuration | Raiders vaincues / rencontrées · pure | Raiders vaincues / rencontrées · hybride |
|---|---:|---:|
| Architecte écarlate | 0 / 90 | 0 / 90 |
| Tyran draconique | 0 / 90 | 0 / 90 |
| Architecte dimensionnel | 0 / 90 | 0 / 90 |
| Bio-Architecte | 0 / 90 | 0 / 90 |
