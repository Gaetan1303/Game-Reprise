# Mesures locales

Exécuter node scripts/measure-versus.mjs après pnpm build. Windows, Intel Core i7-14650HX, 16 826 990 592 octets de RAM, Node 25.5.0. Graine 77, deux échauffements et médiane de cinq mesures. Les tailles supérieures à trois utilisent une charge synthétique de domaines supplémentaires sans carte distincte. Le chargement de ces tailles est exclu. La journée mesure closeDomains, hors raid nocturne de Helliyard. La rencontre mesure une traversée sans garnison. La mémoire représente le tas total du processus.

| Mesure | 1 | 3 | 10 | 25 | 50 |
|---|---:|---:|---:|---:|---:|
| Journée en ms | 0,001 | 1,523 | 2,794 | 6,025 | 14,589 |
| Tas en octets | 29413272 | 36505152 | 45770224 | 55883328 | 80777336 |
| Sauvegarde en octets | 73790 | 102808 | 191288 | 381459 | 698509 |
| Chargement en ms | 3,924 | 5,152 | — | — | — |
| Commande en ms | 3,358 | 3,881 | 4,359 | 7,012 | 10,524 |
| Rencontre en ms | 0,054 | 0,048 | 0,049 | 0,052 | 0,056 |
| DTO en ms | 0,015 | 0,031 | 0,048 | 0,091 | 0,135 |

Une simulation de quatre heures a mobilisé deux matériaux et neutralisé une sentinelle. La comparaison de campagne longue et le comportement en pénurie restent à mesurer. Le budget expérimental reprend TUTORIAL_START_GOLD et le stock initial du jeu. Aucune valeur définitive de campagne n’est arrêtée.

### Comparaison de Helliyard à région inactive

Les deux versions ont été compilées depuis les sources avec les mêmes dossiers d’images et de PNJ. Une partie neuve avec un piège snare et un goblin-guard sert de référence. Les versions ont été exécutées en alternance, avec 11 échauffements puis 51 mesures par version. La fin de journée comprend le démarrage du raid. La taille est celle de la sauvegarde avant la clôture.

| Mesure | 9f9e0de | e94f60b | Écart |
|---|---|---|---|
| open-world-map en ms | 2,033 | 1,975 | -0,057 |
| dungeonDto en ms | 2,097 | 1,922 | -0,174 |
| Sauvegarde en octets | 74607 | 74607 | 0 |
| restoreSave en ms | 3,622 | 3,450 | -0,173 |
| end-day en ms | 3,659 | 3,669 | 0,010 |

La taille est identique. Les médianes de fin de journée diffèrent de 0,010 ms. Cette série ne suffit pas à caractériser les latences extrêmes ni les performances en partie longue.
