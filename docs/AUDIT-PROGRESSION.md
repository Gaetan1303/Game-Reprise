# AUDIT-PROGRESSION — Chantier progression (PROG-00)

*Audit réalisé sur `main` au commit `50e5932` (garde-fous PG de péché inclus). Chaque constat cite son
ancrage code ou test. Statuts : **Implémenté** (raccord métier + test), **Partiel** (existe mais trou),
**Non raccordé** (déclaré, jamais appliqué), **Absent**.*

## 1. Systèmes de progression — vue d'ensemble

| Système | État | Ancrage | Notes |
|---|---|---|---|
| Niveau du héros | **Implémenté** | `systems/hero.ts:225` `addPlayerExperience`, plafond `10 + 10 × chapitre` (`architecture.ts` `levelCap`) | 2 PG + 2 points de caractéristiques par niveau ; XP excédentaire conservée, aucun PG au-delà du plafond (testé) |
| Expérience du héros | **Implémenté** | captures (`commands/capture.ts`), entraînement garde (`npc/perks.ts:201`) | sources répétables plafonnées par niveau |
| PG | **Implémenté** (2 sources) | niveaux 98 + paliers de Souillure 42 = **140 PG** | ancré par `soul/progressionBudget.test.ts` |
| PS | **Implémenté** (1 source) | `soul/architecture.ts:93` `gainMastery`, 10 seuils → **25 PS/voie × 8 = 200 PS** | PS propres à la voie (`soul.specialization[path]`), non convertibles en PG |
| Expérience de voie | **Implémenté** | maîtrise via contextes (`soul/context.ts`, 5–20/action) | distincte des PS (les PS sont le produit des seuils de maîtrise) |
| Héritages | **Implémenté** | `heritageBonuses` (stats + affinité), appliqués au `commit-origin`, remboursement avant re-choix | bonus initiaux une seule fois, re-choix d'origine déduit l'ancien bonus (`global.ts:396-410`) |
| Résonance souveraine | **Implémenté** | `soul.milestones`, `resonance` (onglet Héritages, soulTabs) | progression narrative, aucun PG direct |
| Blessure spirituelle | **Implémenté** | `soul/charge.ts` (capacité/charge/risques), préparation `soul/preparation.test.ts`, rendu canvas (`ui/spiritual-wound.js`) | capacité = équipement spirituel ; voir §5 |
| Progression des résidents | **Implémenté** | `addSlaveExperience` (`systems/characters.ts`), entraînement `commands/characterTraining.ts` | XP professionnelle indépendante du héros |
| Progression des agents | **Implémenté** | `missions/progression.ts` (XP 10 succès / 2 échec, rangs 0→1000) | indépendante du héros ; missions → or/pistes, **aucun PG** (`missions/economy.ts`) |
| Signatures actives | **Implémenté** | `soul.active`, `soul/charge.ts`, revalidation au Sanctuaire | pouvoir dépendant d'une signature inactive retiré de la charge |
| Classes hybrides | **Implémenté** | `activeHybrids`, registre `hybridsSeen`, titres (`soul/architecture.ts:89`, `sanctuary.ts:44`) | dérivées des voies réellement actives ; pas de système parallèle |
| Sept péchés | **Implémenté** | `sins/engine.ts` (paliers → PG une fois, talents `sin-learn` en PG), corruption → Souillure sans double PG (`corruption.test.ts`) | enveloppes distinctes de PG/PS/cohérence |

## 2. Arbres, talents, skills

| Fonctionnalité | État | Ancrage | Notes |
|---|---|---|---|
| Catalogue des talents généraux | **Implémenté** | `packages/content/src/skills.ts` (123 talents dont 66 ouvrables, 3 arbres Gestion/Combat/Exploration, `general_tree.md V1/TUNING`) | talents hors-système verrouillés par feature flag et **refusés à l'achat** |
| Rangs | **Implémenté** | `maxRank` par talent, coûts `TIER_RANK_COSTS` (`skills.ts:128`, via `rankCostOf`) | plafond 3 rangs respecté ; talents à rang unique présents |
| Achat / amélioration | **Implémenté** | `commands/hero.ts:45` `unlockSkillCommand` (unlock + upgrade) | validations : existence, niveau, prérequis, feature, rang max, solde ; atomique ; achat refusé sans mutation |
| Équipement des talents | **Implémenté** | `commands/hero.ts:86`, `MAX_EQUIPPED_SKILLS = 3` | règle validée : **les effets ne s'appliquent qu'équipés** (`SKILLS_AUDIT.md`, `HERO-DECISIONS.md`) |
| Effets réellement consommés | **Implémenté** | entretien (`systems/daySystem.ts:169`), capacité matériaux (`systems/materials.ts:24`), mana/énergie de nuit (`raid/raiders.ts:271`), XP capture (`commands/capture.ts`), magnitude de sort et Frappe du Voile (combat), slots de sorts préparés | agrégat `heroBonus` (`systems/hero.ts:106`) |
| Prérequis et incompatibilités | **Implémenté** | `talentRequirementReasons`, `talentLockReason` | motifs de verrouillage exposés au DTO |
| Compétences débloquées par talent | **Implémenté** | pouvoirs de voie rangs II–V (`soul/progression.ts:8` `rankCosts` : II 1/1 à 100 maîtrise, III 2/2 à 300, IV 2/3 à 700, V 3/5 à 1500) | apprendre un pouvoir ne coûte qu'une fois ; pas de double paiement talent + skill |
| Sorts (grimoire) | **Implémenté** | `soul/spellbook.ts`, `toggle-prepared-spell`, préparation au Sanctuaire uniquement | distinction appris / préparé respectée |
| Réinitialisation (Sanctuaire) | **Implémenté** | `soul/sanctuary.ts:173-184` : remboursement exact PG+PS, reset par talent et par voie avec durée, revalidation de charge | pas de génération de points (refund = prix payé) |

## 3. Points de vigilance (trous réels)

1. **Aucun reçu de récompense PG/PS.** Les attributions (niveau, palier de Souillure) sont idempotentes
   **par état** (`palierReached`, niveau courant) mais sans provenance ni historique : impossible d'afficher
   « PG acquis / investis / réservés, et pourquoi ». `soul.receipts` ne couvre que les commandes soul-action
   (`global.ts:533-541`, 64 empreintes) ; `unlock-skill`/`sin-learn` n'ont **aucune garde d'idempotence par
   requête** (un retry réseau double la dépense d'un rang). → PROG-02.
2. **53 PG déclarés jamais accordés** (`SIN_QUEST_IV_PG_REWARD` ×7 = 28, `SIN_CROWN_PG_REWARD` ×7 = 21,
   `SIN_CROSSOVER_PG_REWARD` ×4 = 4) : contenu verrouillé par feature flag, budget futur **non relié à des
   jalons identifiés**. → à rattacher au moteur de récompenses (PROG-02/07).
3. **Aucune source PG/PS hors combat/niveaux/péchés** : missions (or + pistes seulement), économie, craft,
   diplomatie, exploration ne versent aucun point. La **campagne sans combat personnel n'est pas soutenue**
   (le héros ne peut progresser que par captures, entraînement de garde, Souillure et maîtrise).
4. **Pas de « PS de chapitre »** (référence STORYBOARD 36/36 introuvable dans le code).
5. **Page Progression** : affiche niveau, PG courant, maîtrise/PS par voie — mais ni PG investis par arbre,
   ni historique de récompenses, ni jalons (dépend du reçu, point 1).
6. **Doublons** : aucun système parallèle détecté — PS/PG, XP héros/agents/artisans et Souillure/cohérence
   restent bien séparés ; les repères STORYBOARD (339/365, 24/12, 248/556, 81+14) sont **absents du code**.

## 4. Sources de récompenses actuelles — cartographie gameloops

| Gameloop | Source de progression actuelle | PG/PS | Verdict |
|---|---|---|---|
| Combat (raids, captures) | XP héros → niveaux → PG | indirect | Implémenté |
| Défense (raid de nuit réussi) | XP via captures | indirect | Implémenté |
| Souveraineté / péchés | paliers de Souillure | 42 PG directs | Implémenté |
| Compétence (maîtrise de voie) | contextes de jeu | 200 PS | Implémenté |
| Missions / espionnage | XP agents (indépendant), or, pistes | **aucun** | Partiel — jalons manquants |
| Économie / gestion | or, entretien, bâtiments | **aucun** | Partiel — jalons manquants |
| Craft | savoirs + or (`crafting.ts`), XP artisans indépendante | **aucun** | Partiel — jalons manquants |
| Diplomatie | renommée guilde, factions | **aucun** | Absent — points d'intégration à documenter |
| Exploration | découvertes de missions (événements informationnels) | **aucun** | Partiel — jalons manquants |
| Histoire | chapitres (plafonds de niveau, contenu) | plafonds seulement | Partiel |

## 5. Tests existants (base de non-régression)

`soul/progressionBudget.test.ts` (registre chiffré PG/PS), `soul/soul.test.ts`, `soul/preparation.test.ts`,
`commands/atomicity.test.ts`, `missions/*`, `sins/corruption.test.ts`, `persistence/*` (migrations, refunds),
`heroProgression.test.ts` (DTO), E2E `hero-progression.spec.mjs` (8 onglets, Sanctuaire, wound canvas).

## 6. Décisions à arbitrer (bloquants game design, non traités sans validation)

1. **Budget cible** : les repères historiques (339/365, 36/36, 24/12, 248/556, 81+14) sont externes au dépôt
   et contradictoires entre eux ; voir `PROGRESSION-BUDGET.md` pour le tableau de réconciliation.
2. **Nouvelles sources PG/PS** pour missions/économie/craft/diplomatie/exploration : chaque jalon doit
   **remplacer une enveloppe existante** (ex. les 53 PG de péchés verrouillés restent-ils réservés aux
   péchés, ou une partie re-loge des jalons non combattants ?).
3. **PS de chapitre** (36/36) : créer la source ou retirer la référence.
4. **Idempotence de `unlock-skill`** par requête (reçu) : extension du registre `soul.receipts` à toutes
   les commandes de dépense, ou garantie par validation d'état suffisante.
