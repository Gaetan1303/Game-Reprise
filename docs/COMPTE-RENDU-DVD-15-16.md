# Compte rendu DVD V1.2 — critères 15 et 16

## Identification

| Indicateur | Résultat |
|---|---|
| Chantier | DONJON VS DONJON V1.2 |
| Dépôt | `Gaetan1303/Game-Reprise` |
| Branche | `vibe/dvd-persistent-losses-dungeon-core-07bf7b` |
| SHA initial | `9846595d5fc7cf92ab01eb7967f0500adf6a74ef` |
| SHA final du code | `1ee0817fa00f86b06ac3402a9e3dc5f792b977eb` |
| Rapport de revue | `docs/COMPTE-RENDU-DUNGEON-VS-DUNGEON.json` |
| Critère 15 | PARTIEL |
| Critère 16 | BLOQUÉ |
| Verdict | BLOQUÉ — ne pas fusionner |

Le SHA final du code précède le commit de documentation. Les lots sont : audit `66965ff`, isolation et pertes `b07ca95`, cœur physique et reconstruction `1ee0817`. Le lot spirituel n’est pas activé.

## Audit et correctifs réalisés

L’audit a confirmé les défauts suivants : pertes limitées au PV de l’attaquant, copies de combat non réconciliées, réinitialisation des monstres par la récupération régionale, mutation anticipée des pièges et isolation multidomaine insuffisante.

Ont été implémentés :

- isolation clonée des ressources, inventaires, bâtiments, files, âmes et personnages propres à chaque domaine ;
- répercution complète de `withDomain()` avec préservation des identités d’objets ;
- transactions sur mobilisation, résolution et résolution du cœur ;
- copie temporaire de rencontre et réconciliation des unités, défenseurs, monstres, équipements et pièges ;
- rapport `Campaign.lossReport` dérivé des mutations, sans seconde source de mutation ;
- récupération régionale sans réinitialisation des PV des monstres, sans changer les raids historiques ;
- cycle physique du cœur, contrats d’issues et reconstruction de Helliyard par un ordre Workforce `core-repair` ;
- projections DTO et carte respectant le brouillard de guerre et les journaux existants.

## Critère 15 — pertes persistantes

**PARTIEL.** Les pertes d’une unité attaquante, des défenseurs, des monstres, des pièges déclenchés et du ravitaillement sont persistantes et testées. Les identités Character, les équipements et les transactions sont préservés. Les armées composites, la mort/disparition automatique et les dégâts structurels ne sont pas inventés.

| ID | Scénario | Statut |
|---|---|---|
| LOSS-01 | Blessure persistante après combat et sauvegarde | VALIDÉ |
| LOSS-02 | Retraite sans restauration gratuite | VALIDÉ |
| LOSS-03 | Consommation unique des ressources | VALIDÉ |
| LOSS-04 | Conservation des identités | VALIDÉ |
| LOSS-05 | Conservation des équipements | VALIDÉ |
| LOSS-06 | Pertes de plusieurs unités | PARTIEL — plusieurs défenseurs couverts, armée de plusieurs attaquants absente |
| LOSS-07 | Pertes des défenseurs et monstres | VALIDÉ |
| LOSS-08 | Équivalence joueur et IA | PARTIEL — contrat commun exercé, parité exhaustive non démontrée |
| LOSS-09 | Indisponibilité pendant le retour | VALIDÉ |
| LOSS-10 | Récupération selon les règles métier | VALIDÉ |
| LOSS-11 | Sauvegarde après pertes et ancienne campagne | VALIDÉ |
| LOSS-12 | Rollback complet | VALIDÉ |
| LOSS-13 | Idempotence de la résolution | VALIDÉ |

**Tests LOSS : 11 / 13 validés, 13 exécutés.**

## Critère 16 — cœur physique et spirituel

**BLOQUÉ.** Le cœur physique est intégré à une salle réelle, possède un historique de transitions et une reconstruction progressive. Le contrôle militaire, la propriété, l’administration et l’autorité spirituelle restent distincts. Le cycle spirituel ne peut pas être validé : aucune transition de lien ou issue irréversible n’a été arbitrée.

| ID | Scénario | Statut |
|---|---|---|
| CORE-01 | Localisation physique valide | VALIDÉ |
| CORE-02 | Accès sans transfert automatique | VALIDÉ |
| CORE-03 | Occupation sans transfert spirituel | VALIDÉ |
| CORE-04 | Autorité du maître conservée | VALIDÉ |
| CORE-05 | Transition physique autorisée | VALIDÉ |
| CORE-06 | Transition spirituelle autorisée | BLOQUÉ — arbitrage propriétaire requis |
| CORE-07 | Refus d’une transition invalide | VALIDÉ |
| CORE-08 | Réparation progressive | VALIDÉ |
| CORE-09 | Isolation des ressources spirituelles | VALIDÉ |
| CORE-10 | Reconstruction de Helliyard | VALIDÉ via Workforce |
| CORE-11 | Sauvegarde et migration | VALIDÉ pour les champs optionnels testés |
| CORE-12 | Non-régression LUST | VALIDÉ |
| CORE-13 | Non-régression des Péchés | VALIDÉ |
| CORE-14 | Non-régression des pactes | VALIDÉ |
| CORE-15 | Non-régression des raids historiques | VALIDÉ |

**Tests CORE : 14 / 15 validés ; CORE-06 bloqué.**

## Isolation et protections

| Indicateur | Résultat |
|---|---|
| Isolation multidomaine | VALIDÉE par les tests de ressources, âme, bâtiments, inventaire et personnages |
| Non-régression LUST | VALIDÉE — suites LUST et 181 tests ciblés |
| Non-régression des Péchés | VALIDÉE — suites des Péchés |
| Non-régression des pactes | VALIDÉE — suite des pactes urbains |
| Compatibilité des sauvegardes | PARTIELLE — ancienne campagne et cœur sans historique testés, migration exhaustive non démontrée |
| Régressions introduites | 0 confirmée sur les suites exécutées |
| GitHub Actions | EN ATTENTE après ouverture de la PR |

## Décisions non arbitrées

1. Conditions et conséquences des liens `affaibli`, `conteste`, `scelle`, `rompu` et `restauration`.
2. Issues de négociation, tutelle, scellement, transfert d’autorité et destruction du cœur.
3. Dégâts structurels, destruction de pièges ou de salles et règles de réparation associée.
4. Armées composites, mort permanente, disparition et détention issues du combat.
5. Coûts définitifs de reconstruction de campagne et équilibrage des guerres IA prolongées.
6. Preuve exhaustive de parité joueur/IA et migration vers une version antérieure du moteur.

## Vérifications exactes

| Commande | Résultat |
|---|---|
| `git diff --check` | Réussi |
| `pnpm run typecheck` | Réussi |
| `pnpm run lint` | Réussi |
| `pnpm test` | 171 fichiers, 1 403 tests réussis |
| Tests LUST/Péchés/pactes/raids/versus ciblés | 22 fichiers, 181 tests réussis |
| `pnpm build` | Réussi — manifeste de 4 825 fichiers |
| `node scripts/smoke-http.mjs build` | SMOKE OK — `/health` 200, Host étranger rejeté |
| `pnpm test:e2e` | 29 scénarios Playwright réussis |
| `pnpm test:e2e e2e/versus.spec.mjs` | 2 scénarios réussis |

## Verdict

**BLOQUÉ.** Le critère 15 reste partiel et le critère 16 est bloqué par l’absence d’arbitrage spirituel. Cette livraison ne doit pas être fusionnée automatiquement dans `main`. Les fonctionnalités actives sont néanmoins implémentées, persistantes, intégrées aux moteurs existants et testées.
