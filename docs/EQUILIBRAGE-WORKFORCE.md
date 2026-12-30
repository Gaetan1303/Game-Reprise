# Équilibrage provisoire

Les paramètres sont centralisés dans packages/content/src/workforce.ts. Le régime est expérimental. Un poste à 100 % réalise 6 000 unités de travail en une heure. Le rendement vaut 100 % plus 2 points par unité des deux caractéristiques, le bonus de rang et 3 points par point investi. Chaque niveau de la carrière ajoute 5 points au rendement de collecte. Une unité livrée vaut 1 XP. Une formation donne 2 XP dans la discipline et 2 de plus avec un spécialiste. Les seuils de rang sont 0, 10, 30, 60, 100 et 150 XP. Les bonus correspondants sont 0, 5, 10, 15, 20 et 25 %. Un passage de rang donne un point.

La fatigue augmente de 6 par heure de travail et baisse de 12 par heure de repos. Arrêt à 80, reprise à 40. Une unité de forge demande deux heures nominales. Un chantier demande quatre heures par niveau visé. L'entretien d'un piège demande une heure nominale, 5 or et un matériau. Les rendements, coûts de maintenance et capacités doivent être arbitrés avant équilibrage de campagne.

## Mesure

Exécuter node scripts/measure-workforce.mjs après pnpm build. Windows, moteur compilé, huit heures, trois bâtiments de niveau 3, personnel synthétique avec identités distinctes. Cinq échauffements puis vingt essais. Temps de résolution seul, hors construction de l'état, HTTP, rendu, sauvegarde et raid.

| Résidents | Médiane (ms) | P95 (ms) |
|---:|---:|---:|
| 10 | 0,346 | 1,269 |
| 50 | 1,555 | 1,953 |
| 100 | 2,508 | 4,269 |
| 250 | 8,806 | 11,137 |

## Simulation sur une journée

Les stocks et soldes initiaux ci-dessous sont mesurés après réservation. La simulation va jusqu'au déclenchement du raid. La fatigue initiale varie de 0 à 44. L'atelier, la carrière et le dépôt ont le niveau indiqué. Les autres bâtiments sont absents.

| Scénario | Population | Niveau | Stock libre | Production | Ordres livrés | Or | Impayé |
|---|---:|---:|---:|---|---:|---:|---|---:|
| Début, atelier en chantier | 2 | 0 | 10 → 36 | 26 | 1 | 9600 → 9526 | 0 |
| Intermédiaire | 10 | 1 | 20 → 65 | 45 | 0 | 10000 → 9911 | 0 |
| Avancé | 100 | 3 | 20 → 134 | 114 | 0 | 10000 → 9856 | 0 |
| Pénurie de matières | 2 | 0 | 0 → 15 | 15 | 0 | 10000 → 9938 | 0 |
| Sans personnel | 0 | 0 | 10 → 10 | 0 | 0 | 9600 → 9538 | 0 |
| Trois améliorations | 10 | 1 | 49 → 116 | 67 | 3 | 8400 → 8283 | 0 |
| Entretien insuffisant | 10 | 1 | 20 → 65 | 45 | 0 | 3 → 0 | 56 |
| Excédent | 250 | 3 | 358 → 360 | 2 | 0 | 10000 → 9856 | 0 |

Le chantier sans personnel conserve dix matériaux réservés. La production avancée atteint 114 matériaux sur une seule journée. Le plafond de 360 est atteint dans le scénario excédentaire. Les impayés indiqués correspondent à l'entretien courant déclaré par DayEconomyService. Le paiement des bâtiments intervient ensuite et reste plafonné au solde. Ces essais ne mesurent pas la rentabilité d'une campagne complète.
