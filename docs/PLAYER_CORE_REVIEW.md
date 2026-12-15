# PLAYER_CORE_REVIEW — Revue corrective du chantier Player Core

Revue effectuée sur `Gaetan1303/Game-Reprise`, commit Player Core inspecté : `d8b9d2f` (branche `feature/player-core`), intégré à `origin/main` via la PR #29 (`6c39a39`) avec le correctif `52164db` « Assets PNJ rendus optionnels avec fallbacks… statistiques dérivées… états détaillés, effets courants/prochains et prérequis des talents ».

## 1. État Git initial

| Élément | Valeur |
|---|---|
| Branche locale au démarrage | `vibe/onboarding-24a3bc` (travail onboarding déjà pushé, PR #26 ; working tree propre) |
| `origin/main` au démarrage | `6c39a39` « Merge pull request #29 from Gaetan1303/feature/player-core » |
| Commit Player Core inspecté | `d8b9d2f` « branchement des tags et des pnj » (parent direct de `52164db`) |
| Base de la revue | `origin/main` = `6c39a39`, branche de travail `vibe/player-core-review-24a3bc` |
| Working tree initial sur la base | propre (`git status` vide) |
| Tests initiaux | 48 fichiers, 510 tests verts ; `typecheck` OK ; `lint` OK |

**Écart documentaire d'entrée** : les « documents Player Core » annoncés (PLAYER_CORE*.md, SKILLS_AUDIT.md) n'existaient **ni dans le dépôt ni en local** — aucun contenu de ce nom dans `docs/`, le working tree ou les documents partagés de la session. Les modifications qu'ils annonçaient ont été vérifiées directement dans le code de `6c39a39`. `docs/SKILLS_AUDIT.md` est créé par cette revue (voir §4) ; si les documents originaux existent ailleurs, ils devront être rapprochés de ce document.

Les modifications annoncées par le commit `52164db` sont bien présentes sur `origin/main` (l'écart « non visibles sur la branche distante inspectée » est résolu par le merge de la PR #29) ; elles ont été **vérifiées et non réimplémentées** :

- Dossier PNJ optionnel : `apps/api/src/game/npc/assets.ts` — lecture protégée (`try/catch` sur chaque parcours de dossiers), aucun crash si `PNJ/` absent ; `/pnj-assets` répond 404 proprement (`apps/api/src/server.mjs`).
- DTO You : statistiques dérivées (valeur, formule, sources) — présentes, complétées par cette revue (champ `base`, §3-A).
- DTO talents : `currentEffects`, `nextEffects`, `prerequisites`, `status` — présents (`apps/api/src/game/dto/hero.ts`, contrat `HeroSkillDto`).

## 2. Anomalies confirmées

| # | Anomalie | Localisation | Gravité |
|---|---|---|---|
| A1 | **Le marché noir masquait les sorts classiques après déblocage.** Le filtre `BLACK_MARKET_SPELL_IDS.has(spell.id) === blackMarketOpen` ne montrait QUE les sorts au noir une fois `NPC_SERVICE_OLGA_BLACK_MARKET_SPELLS` posé. | `apps/api/src/game/dto/town.ts` (arcane-emporium) | Majeure |
| A2 | **Les feature flags pouvaient être contournés par un ancien talent équipé.** `equipSkillCommand` ne vérifiait pas le flag et `heroBonus` appliquait les effets de tout talent rang ≥ 1 équipé, même flaggé (cas d'une vieille sauvegarde). Le DTO affichait en outre le statut « equipped » sur un talent inopérant. | `apps/api/src/game/commands/hero.ts`, `apps/api/src/game/systems/hero.ts`, `apps/api/src/game/dto/hero.ts` | Majeure |
| A3 | **Le coût temporel des renseignements n'était pas affiché.** `sell-information` consomme 30 min côté serveur mais le libellé frontend n'affichait que « · 10 or ». | `apps/web/src/pages/world-pages.js` | Mineure |
| A4 | **Fallbacks graphiques PNJ incomplets.** Seuls `villageoise` et `receptionist` avaient un portrait de repli ; les 15 autres PNJ féminins du roster apparaissaient sans image ni scènes LUST dès que le dossier personnel `PNJ/` est absent. | `apps/api/src/game/npc/assets.ts` | Mineure |
| A5 | **`craft` et `command` sans consommateur métier.** Les six caractéristiques et trois affinités sont conservées, mais `craft` et `command` ne sont lues par aucun système (hors DTO). | `apps/api/src/game/systems/*`, `packages/sim/*` | Informationnelle (non corrigée — voir §7) |

Écart corrigé avant verification : une première version du correctif A3 ajoutait 60 min à `purify` ; `fullPardon` consomme déjà lui-même 60 min — l'ajout a été retiré (aucune double dépense). Anomalie A3 sur la purification : fausse alerte, le comportement est correct.

## 3. Anomalies corrigées (cette revue)

### A1 — Filtre du marché noir (`apps/api/src/game/dto/town.ts`)

```diff
- .filter((spell) => SPELL_COSTS[spell.id] !== undefined && (BLACK_MARKET_SPELL_IDS.has(spell.id) === blackMarketOpen))
+ .filter((spell) => SPELL_COSTS[spell.id] !== undefined && (!BLACK_MARKET_SPELL_IDS.has(spell.id) || blackMarketOpen))
```

Les sorts classiques restent listés en vitrine ; les sorts au noir s'ajoutent au catalogue après déblocage. Test : « keeps classic spell offers listed once the black market opens ».

### A2 — Feature flags étanches (`equipSkillCommand`, `heroBonus`, statut DTO)

- `apps/api/src/game/commands/hero.ts` : `equip-skill` / `unequip-skill` refusent un talent derrière feature flag (`talentFeatureReason`), même déjà débloqué par une ancienne sauvegarde (le contrôle précède le test « déjà équipé »).
- `apps/api/src/game/systems/hero.ts` : `heroBonus` exclut les talents flaggés — un ancien talent équipé ne contribue plus aucun effet (défense en profondeur ; aujourd'hui sans effet numérique car les 59 talents flaggés ont des effets vides, mais l'invariant est garanti).
- `apps/api/src/game/dto/hero.ts` : `status` donne la priorité à `feature-unavailable` même sur un talent débloqué/équipé (plus d'affichage « equipped » trompeur).
- L'achat et l'amélioration étaient déjà verrouillés (`talentLockReason` dans `unlockSkillCommand`) — vérifié, non modifié.
- Tests : « refuses to equip a feature-flagged talent even from an old save » (équipement refusé avant et après `exportSave`/`restoreSave`, statut DTO vérifié).

### A3 — Coût temporel des renseignements (`apps/web/src/pages/world-pages.js`)

Le libellé des actions de service affiche désormais systématiquement le coût en minutes (` · 30 min`, ` · 60 min` pour la purification) ; « Acheter un renseignement · 10 or · 30 min ». Côté serveur, `sell-information` consomme bien 30 min par achat, `purify` 60 min via `fullPardon` (vérifié par tests).

### A4 — Fallbacks graphiques (`apps/api/src/game/npc/assets.ts`)

- `fallbackPortraits` étendu aux 17 PNJ féminins du roster (séraphine → priestess, kaede/olivier/vaelen → knight, olga → witch, ino/neela → thief, taverniere/selyne → dancer, tsunade/miri → alchemist, ysolt/kael → warrior, liane/pretresse/receptionist → priestess, villageoise → hunter) en réutilisant les visuels de classes du dépôt (`images/classes/<classe>/<variant>/calm/0_00001_.png` (chemins mis à jour après la restructuration des raiders)).
- Nouveau repli `classFallbackActs` : quand un PNJ n'a pas de dossier personnel, ses scènes LUST tombent sur les dossiers `images/classes/<classe>/<variant>/acts/<acte>/scene_*.png` (variant résolu dynamiquement) (2 scènes par acte, parcours protégés). Les PNJ masculins (anselme, aldous, alderic, brann, harsk, joran) restent sans image de repli volontairement (pas de visuels masculins dans `images/classes/`) — l'UI masque proprement l'image absente.

### Vérifications sans anomalie (déjà conformes)

- **Dossier PNJ réellement optionnel** : `assets.ts` protège chaque `readdirSync`/`statSync` ; aucun autre fichier ne lit `PNJ/` ; aucun test ne dépend des assets personnels (grep « PNJ » dans les tests : uniquement des libellés de fixtures). Les visuels de classes du dépôt sont trackés et servent de socle.
- **Protection des parcours de dossiers** : tous les accès fichiers d'`assets.ts` sont sous `try/catch` (scan racine, sections, Taimanin, replis de classes) ; le serveur répond 404 JSON sur asset manquant.
- **Conditions d'accès serveur aux services PNJ** : `assertSurfaceCommand` (`apps/api/src/game/world/navigation.ts`, appelé dans le pipeline de dispatch `apps/api/src/game/commands/global.ts:130`) route tout `npc-*` vers `npcAccessReason` (position, découverte du PNJ, décès, quartier/service, horaires, temps de trajet retour) avant d'exécuter la commande. Les DTO n'exposent les `serviceActions` qu'avec les mêmes garde-fous. Conforme.
- **Répétabilité des indices narratifs** : `storyClues` — sources répétables vérifiées (renseignement d'Ino à chaque achat, voyageur « speak » à chaque rencontre de route, axes d'âme à chaque action de ville éligible) et sources à guichet unique correctement bornées (choix narratif du prologue, recoupement d'enquête borné par `investigation.stage`). Aucune consommation (aucun débit) : compteur cumulatif exposé au DTO — conforme à l'état du design.
- **Compatibilité des anciennes sauvegardes** : `restoreSave` normalise chaque champ ajouté (city, world, npcs, sin, buildings, matériaux, encyclopédie, `onboardingStage` de secours, migration registre de personnages, drapeaux filtrés, `version: 1` → prologue) ; `restoreWorld` valide la progression monde. Tests existants : legacy player fields, portraits Data URL, talents historiques, round-trip NTR. Test ajouté (A2) couvre le round-trip d'un ancien talent flaggé équipé.

## 4. Matrice des 66 talents

La matrice exhaustive (identifiant, branche, palier, rang max, coûts, prérequis, type, contextes, effets, feature flag, commandes, consommateurs, tests, statut) est livrée dans **[docs/SKILLS_AUDIT.md](./SKILLS_AUDIT.md)**.

Bilan : **7 CONNECTED** (troncs palier I : iron-logistics, inventory-audit, taskmaster, mana-wellspring, deep-focus, weapon-mastery, hunters-instinct — chaque axe d'effet a un consommateur live et des tests), **59 CATALOG_ONLY** (feature flag, effets vides), **0 PARTIAL / LOCKED / BROKEN**. Aucun identifiant historique modifié ; `spellMagnitudePercent` et `preparedSpellSlots` sont des axes câblés (consommateurs prêts) sans talent porteur actuel. Règle de levée des flags (consommateur + test) formalisée dans SKILLS_AUDIT.md.

## 5. Statistiques (Étape 2)

- **Six caractéristiques conservées** (`PRIMARY_STAT_IDS` : strength, magic, espionage, craft, diplomacy, command) et **trois affinités** (`ESP`, `ESE`, `TRA`) — `packages/domain/src/stats.ts`, exposées dans le DTO héros avec action d'allocation.
- **You ne possède pas de HP** : aucun champ hp/health dans `GameState.player` ni dans le DTO. Aucun ajout.
- **DTO des statistiques dérivées** (`HeroDerivedStatDto`) : chacune des 8 dérivées expose désormais **valeur, base, formule, sources** (champ `base` ajouté dans `apps/api/src/game/dto/hero.ts` et `packages/contracts/src/rooms.ts`) ; les calculs réutilisent les fonctions métier existantes de `apps/api/src/game/systems/hero.ts` (aucun recalcul frontend). L'équilibrage historique est inchangé (bases : Frappe Ombre 16 + force×2 ; sorts 25 %/rang + 3 %/point de magie ; capture 2 %/point d'espionnage ; entretien plafonné 80 %).
- **`resolveEffectValue` audité** (`packages/domain/src/stats.ts`) : filtre par cible exacte, application par unités dans l'ordre points → percent → multiplier, puis par règle de cumul additive → multiplicative → best → non-stackable ; `best` orienté par `favorable` de la cible, `non-stackable` stabilisé par tri (id, source, valeur) — déterministe ; valeurs non finies ignorées ; bornes appliquées une fois à la fin. Couvert par `packages/domain/src/stats.test.ts` (ordre des unités, cumuls, best/non-stackable, bornes, migration legacy). Rien à corriger.
- **Consommateurs métier par caractéristique** :

| Caractéristique | Consommateurs |
|---|---|
| `strength` | Frappe Ombre (`systems/hero.ts` → `commands/raid.ts`) |
| `magic` | Puissance des sorts (`systems/hero.ts` → `commands/raid.ts`) ; hypnose PNJ (`commands/npc.ts`, `npc/chain.ts`) |
| `espionage` | Vol à l'étalage et gardes (`city/commands.ts` → `packages/sim`) ; bonus XP de capture (`systems/hero.ts` → `commands/capture.ts`) ; durée d'observation (`world/activities.ts`) ; réussite d'exploration (`packages/sim/src/city/exploration.ts`) |
| `diplomacy` | Séduction PNJ (`commands/npc.ts`, `npc/chain.ts`) ; gardes (`city/commands.ts`) ; durée d'interview (`world/activities.ts`) ; réussite d'exploration (`packages/sim`) |
| `craft` | **Aucun consommateur métier** (allocation + DTO uniquement) |
| `command` | **Aucun consommateur métier** (allocation + DTO uniquement) |

## 6. Contrats et DTO (Étape 4)

- Correspondance documents ↔ contrats : les contrats réels (`packages/contracts/src/rooms.ts`) couvrent tout ce que le commit `52164db` annonçait (`HeroSkillDto.currentEffects/nextEffects/prerequisites/status`, `HeroDerivedStatDto`) ; les « documents Player Core » eux-mêmes sont introuvables dans le dépôt (voir §1) — écart documentaire, sans impact code.
- Prérequis : `talentRequirementReasons` (graphe + tronc + couronnement) exposés en texte au DTO ; effets du rang courant et du rang suivant exposés (`currentEffects`/`nextEffects`) ; conditions d'activation via `status` + `disabledReason` des actions.
- Coûts et validations centralisés côté moteur : `rankCostOf`/`TIER_RANK_COSTS` (contenu), `unlockSkillCommand`/`equipSkillCommand` (validation), `heroBonus` (application). Le frontend n'expose que les DTO et ne recalcule aucune règle — vérifié sur `apps/web/src/pages/hero.js` et `world-pages.js`.
- Ajout contractuel de cette revue : `HeroDerivedStatDto.base: number`.

## 7. Fichiers modifiés

| Fichier | Modification |
|---|---|
| `apps/api/src/game/dto/town.ts` | A1 — filtre marché noir |
| `apps/api/src/game/commands/hero.ts` | A2 — refus d'équipement des talents flaggés |
| `apps/api/src/game/systems/hero.ts` | A2 — `heroBonus` exclut les talents flaggés |
| `apps/api/src/game/dto/hero.ts` | A2 — statut `feature-unavailable` prioritaire ; `base` des dérivées |
| `packages/contracts/src/rooms.ts` | A2/A4 — `HeroDerivedStatDto.base` |
| `apps/api/src/game/npc/assets.ts` | A4 — fallbacks portraits (17 PNJ) + scènes de classes |
| `apps/web/src/pages/world-pages.js` | A3 — coût temporel des services affiché |
| `apps/api/src/gameState.test.ts` | Tests : marché noir, talent flaggé + sauvegarde |
| `apps/api/src/game/npc/npc.test.ts` | Tests : renseignements (or/temps/indice, répétabilité), purification 60 min |
| `docs/SKILLS_AUDIT.md` | Nouveau — matrice exhaustive des 66 talents |
| `docs/PLAYER_CORE_REVIEW.md` | Nouveau — ce document |

## 8. Résultats des tests

| Commande | Résultat |
|---|---|
| `pnpm run typecheck` | ✅ OK (tsc racine + tsconfig.game) |
| `pnpm run lint` | ✅ OK (ESLint, 0 erreur) |
| `pnpm test` | ✅ **48 fichiers, 514 tests passés** (510 initiaux + 4 nouveaux) |

Nouveaux tests de non-régression :
1. « keeps classic spell offers listed once the black market opens » — A1.
2. « refuses to equip a feature-flagged talent even from an old save » — A2, y compris round-trip `exportSave`/`restoreSave`.
3. « facture or, temps et indice des renseignements, et reste répétable » — A3 (or −10, +30 min, +1 indice, double achat).
4. « la purification consomme le créneau de 60 minutes annoncé » — cohérence UI/serveur purification.

## 9. Écarts entre documentation et implémentation

1. Les « documents Player Core » (documents de conception annoncés par la commande) sont **absents du dépôt** — aucun PLAYER_CORE*.md ni SKILLS_AUDIT.md n'existait. Cette revue crée `docs/SKILLS_AUDIT.md` ; les documents originaux doivent être archivés dans `docs/` pour rapprochement.
2. 59 talents sur 66 sont présentés comme apprenables dans le graphe général alors qu'ils sont **inactifs** (feature flag, effets vides) : cohérent avec la stratégie « catalogué mais verrouillé », désormais affiché `feature-unavailable` même s'ils figurent débloqués dans une ancienne sauvegarde.
3. Les axes `spellMagnitudePercent` et `preparedSpellSlots` sont câblés côté moteur mais aucun talent ne les porte aujourd'hui (les talents correspondants sont flaggés) — documenté dans SKILLS_AUDIT.md.
4. Commit `52164db` : « statistiques dérivées et leurs sources dans le DTO You » — exact, mais le champ `base` requis par le cahier des charges manquait ; ajouté.

## 10. Travaux restants (proposés, hors périmètre de cette tranche)

1. **Consommateurs pour `craft` et `command`** (A5) : atelier/entretien pour `craft`, raiders alliés/défenses pour `command` — à arbitrer avant d'implémenter, sans toucher à l'équilibrage historique sans validation.
2. Activer progressivement les 59 talents CATALOG_ONLY selon la règle de levée des flags (consommateur + test), arbre par arbre.
3. Archiver les documents de conception Player Core d'origine dans `docs/` et les réconcilier avec SKILLS_AUDIT.md.
4. Repli visuel dédié pour les PNJ masculins (actuellement sans portrait de repli) si les visuels existent un jour dans les assets du dépôt.
5. UI/UX et iconographie : tranche suivante explicitement suspendue en attendant validation (aucune refonte frontend effectuée dans cette passe, conformément aux contraintes).
