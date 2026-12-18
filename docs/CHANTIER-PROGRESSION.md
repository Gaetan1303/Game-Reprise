# CHANTIER-PROGRESSION — V0.1

## Objectif
Consolider la progression de You dans Game-Reprise, depuis le Premier Éveil jusqu'au Trône Cendré. Toutes les gameloops doivent permettre de progresser, y compris une campagne sans combat personnel.

## 1. Audit préalable (PROG-00)
Auditer le HEAD et les documents POINTS, GAMELOOP, CHANTIER-HEROS, voies, general_tree, hybrid, Sin et ONBOARDING, dans leurs versions disponibles. Recenser les compteurs, catalogues, commandes, DTO, interfaces, sauvegardes et tests. Distinguer les fonctionnalités opérationnelles, partielles, absentes et dupliquées. Produire AUDIT-PROGRESSION.md. Ne pas créer de système parallèle.

## 2. Contrats et budgets (PROG-01)
- PG : talents généraux, selon les branches autorisées.
- PS : talents de spécialisation, affectation par voie et verrouillage selon les règles existantes.
- XP du héros et XP des voies : distinctes des points dépensables.
- XP des agents et artisans : indépendante de You.
- Résonance Souveraine : progression narrative distincte.
- Blessure spirituelle : capacité et contraintes d'équipement, pas une monnaie d'achat.

Réconcilier les références historiques : 339/365 (plafond libre), 36/36 (chapitres), 24/12 (défis avancés, écart à résoudre), 248/556 (joueur typique), 339/556 (contenu total), 81 PG libres et 14 réservés pour les péchés, surplus de 3 conservé. Ces chiffres ne sont pas des constantes à injecter sans audit. Toute nouvelle source remplace une enveloppe existante. Documenter les budgets autorisés, implémentés, accessibles, réservés et les coûts des arbres dans POINTS.md et PROGRESSION-BUDGET.md.

## 3. Attribution des points (PROG-02)
Centraliser les récompenses dans un service métier commun. Catalogue déclaratif : identifiant stable, source, condition, enveloppe, montant PG/PS, voie éventuelle, limite, chapitre et description. Registre persistant des attributions, horodatage monde, idempotence, validation des plafonds et atomicité. Interdire les doubles récompenses et les soldes négatifs. Les activités répétables peuvent donner XP, or, ressources et réputation, mais pas des PG/PS illimités.

## 4. Premier Éveil et héritages (PROG-03)
Auditer les points initiaux, la première voie, la signature choisie, les bonus d'héritage et le pouvoir supplémentaire initial. Afficher les conséquences avant confirmation. Attribution unique même après passage du tutoriel, reprise de sauvegarde ou nouvelle visite de l'écran. Ne pas inventer les montants manquants.

## 5. Talents (PROG-04)
Catalogue : ID, arbre, branche, symbole, rang, coût par rang, monnaie, prérequis, effets et skills débloqués. Maximum trois rangs pour les talents améliorables ; talents uniques possibles. Connexions entre branches d'une voie. Un ultime par spécialisation et un ultime commun nécessitant un ultime de spécialisation, deux talents transversaux et une quête.

Commande d'achat : vérifier existence, rang, prérequis, incompatibilités, voie, contexte, solde et version de l'état. Débiter et appliquer le rang et les effets atomiquement. Un refus ne modifie rien. Les bonus doivent modifier les calculs métier réels.

## 6. Skills (PROG-05)
Distinguer inconnu, découvert, disponible, appris, préparé, utilisable et temporairement indisponible. Acquisition par héritage, talent, quête, découverte, signature, voie, hybridation ou apprentissage direct autorisé. Définir coût éventuel, monnaie, prérequis et contexte. Ne pas facturer deux fois un skill débloqué par un talent sans règle explicite.

Séparer les commandes d'achat de talent, amélioration, apprentissage, préparation, retrait et utilisation. Vérifier les coûts et les prérequis côté serveur ; interdire le double apprentissage.

## 7. Blessure spirituelle et hybridations (PROG-06)
Raccorder capacité, charge, signatures actives, mutations, configurations et compétences préparées. Conserver les acquis permanents ; rendre indisponibles les pouvoirs dépendant d'une signature inactive. Retirer automatiquement les pouvoirs préparés devenus indisponibles selon les règles existantes. Classes hybrides dérivées des combinaisons réelles : classe mère, spécialisations filles, titre dominant et registre des découvertes. Ne pas créer de classes parallèles. Préserver les règles des sept péchés et la séparation PG/PS, Souillure, corruption et cohérence.

## 8. Raccord aux gameloops (PROG-07)
| Gameloop | Jalons candidats (à budgéter) |
|---|---|
| Combat et défense | Boss, défis, protection majeure |
| Exploration | Ruines, régions et découvertes uniques |
| Missions et infiltration | Renseignements stratégiques, objectifs uniques |
| Bas-fonds | Implantation et contrôle de réseaux |
| Économie et gestion | Reconstruction, autonomie, chaînes de production |
| Craft | Découverte de savoirs et fabrications majeures |
| Diplomatie | Traités, alliances, crises résolues |
| Souveraineté | Reconnaissance politique et administration |
| Histoire | Chapitres et quêtes |

Ces exemples ne constituent pas de nouveaux budgets. Préparer les points d'intégration des systèmes futurs sans fausses fonctionnalités. L'expérience des résidents reste indépendante.

## 9. Reset et migrations (PROG-08)
Respecter le Sanctuaire : reset gratuit d'un talent sans durée, reset complet d'une voie avec durée. Vérifier les dépendances, rembourser exactement les points investis, préserver les acquis permanents et recalculer les configurations. Aucun gain net par reset. Migrer les sauvegardes de façon déterministe : soldes, rangs, skills, héritages, voies, signatures, hybridations et récompenses déjà obtenues. Ne pas réattribuer rétroactivement les points sans stratégie explicite.

## 10. Interface (PROG-09)
Respecter CHANTIER-HEROS : Héros, Attaques et Signal, Magie, Héritages, LUST, Talents, Équipement, Progression. Ne créer que les pages utiles au périmètre.

- Progression : niveau, XP, PG/PS disponibles et investis, historique, jalons connus.
- Talents : arbres, symboles, connexions, rangs, coûts, effets actuels et suivants, raisons de verrouillage, achat/reset.
- Skills : acquis, apprenables, préparés, indisponibles, coûts, recharge et conditions.

Direction dark fantasy, occultisme, magi-tech. Assets existants, pas d'images générées ni d'animations de skills. Tous les boutons doivent appeler des commandes réelles. Ne pas révéler les secrets non découverts.

## 11. Tests et validation (PROG-10)
Tester attribution initiale unique, héritages, PG/PS, affectation et verrouillage, budgets, idempotence, achats et rangs, prérequis, solde insuffisant, version obsolète, apprentissage, préparation, signature inactive, capacité, hybridation, reset et remboursement, sauvegardes et migrations, effets métier et progression sans combat. Vérifier les régressions missions, craft et gestion. Exécuter typecheck, lint, Vitest et vérifier la CI ; rapporter les résultats réellement obtenus.

## 12. Feuille de route
| Lot | Priorité | État |
|---|---|---|
| PROG-00 Audit | P0 | À vérifier |
| PROG-01 Budgets | P0 | À vérifier |
| PROG-02 Attribution | P0 | À vérifier |
| PROG-03 Héritages | P1 | À vérifier |
| PROG-04 Talents | P1 | À vérifier |
| PROG-05 Skills | P1 | À vérifier |
| PROG-06 Capacité et hybrides | P1 | À vérifier |
| PROG-07 Gameloops | P1 | À vérifier |
| PROG-08 Reset et migrations | P2 | À vérifier |
| PROG-09 UI | P2 | À vérifier |
| PROG-10 Validation | P2 | À vérifier |

## 13. Livrables et consignes Codex
Produire AUDIT-PROGRESSION.md, POINTS.md, PROGRESSION.md, TALENTS.md, SKILLS.md, PROGRESSION-BUDGET.md et PROGRESSION-MIGRATION.md, en consolidant les documents existants plutôt qu'en les dupliquant.

Commencer par PROG-00 et PROG-01. Implémenter ensuite les corrections non ambiguës par lots autonomes et testables. Pour chaque lot : fichiers modifiés, décisions, tests, résultats, risques, arbitrages et prochaines étapes. Ne pas refactoriser massivement GameState ni modifier les systèmes hors périmètre sans justification. Soumettre les arbitrages de game design avant de modifier les règles.

## Limites
Ce document reprend le cadrage discuté ; il ne constitue pas un audit du HEAD actuel. Les montants des nouvelles récompenses et les bonus initiaux non confirmés restent à valider. Aucun code n'est modifié par ce document.
