# Pactes et Résonance

Depuis la base `f54ebdb`, les [six pactes](PACTS.md) utilisent le moteur intégré, avec devis PNJ partagés, contrôle de rupture et fragmentation après entretien. Les deux patchs ont été retrouvés dans le dossier local `workflow`. Les maquettes de `workflow/design` distinguent la Résonance souveraine narrative de la charge. La spécification V1.0 et ses scénarios R01 à R24 restent à identifier.

# Archive du rapport initial avant intégration des six pactes

Branche `feat/pactes-resonance` créée depuis `main` à `7eb4815309f2f009c59387bf89b90629180584ee`. Le clone était propre. Le SHA de livraison se lit avec `git log -1 --format=%H -- docs/PACTES-RESONANCE-IMPLEMENTATION.md` et figure dans le compte rendu de livraison.

## Audit et périmètre

Le dépôt et le texte du chantier ne fournissent ni les deux patchs ni la spécification Résonance V1.0. Les décisions Héros signalent déjà les lacunes du catalogue. Les [six pactes](PACTS.md) restent tous à importer. Impossible de certifier leurs identifiants, leurs effets et exclusions, la compatibilité avec les sauvegardes des patchs ou les scénarios R01 à R24. Aucun des six contrats n’est jouable dans cette livraison.

La création et la validation de l’âme passent par `architecture.ts`. Le Sanctuaire, la fiche et la restauration utilisaient des chemins distincts pour contrôler la charge. Ils utilisent désormais `charge.ts`. Les fonctions historiques de coût par signature et de maîtrise conservent leurs conventions. Le moteur de progression reste propriétaire des PG et PS. Les commandes et DTO de dialogue et de PNJ utilisaient plusieurs valeurs en dur. Les actes de combat des Péchés remboursaient manuellement la Cohérence en cas d’exception. Ils utilisent désormais la transaction partagée.

## État par source

| Source | Raccordement effectif et limites |
|---|---|
| Signatures | Coût et maîtrise par instance, dédoublonnage, aperçu et vérification à échéance |
| Héritages | Les signatures portent la fondation. Une règle de voie peut fournir une contribution complémentaire. Les tarifs secondaires manquent. |
| Compétences | Lecture des identifiants équipés et des rangs. Aucun tarif activé. |
| Sorts | Préparations classiques, spirituelles et de pièges. Devis et paiement en combat, piège et ville. Aucun coût structurel ajouté. |
| Talents | Lecture des acquisitions générales et de voie. Achat contractuel par le registre PG/PS et devenir à la rupture testés sur une définition de test. |
| Pactes | Registre unique, degrés, exclusions, activations, passifs, entretien et rupture. Catalogue de production vide. |
| Sept Péchés | Adaptateur du palier atteint. Devis pour Correction, Bris, Doigts experts et Bord selon leur contexte. Courbes de charge non activées. |
| Entités et PNJ | Les règles peuvent filtrer un personnage canonique vivant et présent. Aucune création automatique de lien, aucun nouveau registre de liens validé. Plusieurs actions sociales utilisent le devis commun. |
| Temporaire | Surcharge historique de 20 points, date de fin, fragmentation et dette. Les autres autorisations attendent leurs règles. |

## Persistance et décisions

La lecture complète les champs absents des âmes et brouillons. Les parties sans âme passent par la fabrique existante. Les contrats et les minutes de récupération commencent vides, la réserve inactive à zéro. Le maximum et la charge sont recalculés après restauration des registres. Les données narratives, les reçus, les identifiants et les rituels existants sont conservés. Une sauvegarde qui présente un contrat inconnu est refusée.

La commande existante `soul-action` assure le rejeu idempotent de l’interface. Les contrats sont distincts du pacte temporaire et du registre des Péchés. Les paramètres et [propositions chiffrées](RESONANCE-SPIRITUELLE.md) attendent arbitrage. Le plafond de Souillure reste de 12 par jour. Un gain plafonné n’entraîne aucune nouvelle récompense automatique.

## Limites fonctionnelles

- La Résonance reste inactive en partie normale. Le moteur sait borner, payer et récupérer sur événement avec délai, mais aucune régénération, action de repos, stabilisation, potion ou obligation de production ne possède de barème validé.
- Les modes imposés, les propositions narratives, les teintes et la compatibilité avec la commande des patchs restent en attente. L’onglet est masqué sans offre.
- Les modifications de coûts couvrent les consommateurs cités. Les autres gestes de gestion, le Signal, les actes sociaux spécialisés et les recettes conservent leur économie propre. Les multiplicateurs de fabrication utilisent le consommateur des héritages.
- Les futurs barèmes devront compléter les contrôles à chaque acquisition et changement de statut, notamment en cas de perte de capacité d’un lien. Le refus transactionnel protège une rupture volontaire incompatible. Une obligation quotidienne qui ferait perdre trop de capacité devra prévoir une résolution explicite pour éviter de bloquer la journée.
- Les définitions de test ne constituent ni un catalogue de production ni une preuve de conformité aux six pactes demandés.

## Vérifications locales

Sur la base, `pnpm typecheck`, `pnpm lint` et `pnpm test` réussissent avec 1 056 tests sur 124 fichiers. L’environnement utilise Node 24 et pnpm 11.25.0 avec le verrou existant. Le dépôt déclare pnpm 12.25.1. Aucun fichier de dépendances n’a été modifié.

Après correction de l’ordre de débit du cadeau, du motif de blocage en combat et du passage de l’activation à la commande, la dernière exécution locale donne les résultats suivants.

| Contrôle | Résultat |
|---|---|
| TypeScript et ESLint | Réussis |
| Vitest | 1 069 tests réussis, 126 fichiers |
| Tests ajoutés | 12 côté serveur et 1 côté interface |
| Build | Réussi, manifeste de 3 575 fichiers |
| Contrôle HTTP | Santé 200 et hôte étranger rejeté |
| Playwright | 9 scénarios réussis |
| Contrôle des espaces Git | Réussi |
| CI distante | Non vérifiée à la rédaction |

## Fichiers modifiés ou créés

```text
apps/api/src/game/commands/npc.ts
apps/api/src/game/commands/raid.ts
apps/api/src/game/commands/sins.ts
apps/api/src/game/dialogue/dto.ts
apps/api/src/game/dto/battle.ts
apps/api/src/game/dto/dungeon.ts
apps/api/src/game/dto/hero.ts
apps/api/src/game/dto/raid.ts
apps/api/src/game/npc/chain.ts
apps/api/src/game/persistence/save.ts
apps/api/src/game/persistence/snapshot.ts
apps/api/src/game/sins/payment.ts
apps/api/src/game/soul/architecture.ts
apps/api/src/game/soul/catalog.ts
apps/api/src/game/soul/charge.ts
apps/api/src/game/soul/heritages.ts
apps/api/src/game/soul/pacts.ts
apps/api/src/game/soul/resonance.test.ts
apps/api/src/game/soul/resources.ts
apps/api/src/game/soul/sanctuary.ts
apps/api/src/game/soul/spellbook.ts
apps/api/src/game/systems/daySystem.ts
apps/api/src/game/urban/combat.ts
apps/web/src/pages/hero.js
apps/web/src/pages/world-pages.js
apps/web/src/ui/battle-actions.js
apps/web/src/ui/soul-sheet.js
apps/web/src/ui/soul-sheet.test.js
apps/web/src/ui/spiritual-wound.js
docs/EFFECTS-ARCHITECTURE.md
docs/EFFECTS-IMPLEMENTATION.md
docs/HERO-DECISIONS.md
docs/HERO-IMPLEMENTATION.md
docs/HERO-TESTS.md
docs/PACTES-RESONANCE-IMPLEMENTATION.md
docs/PACTS.md
docs/RESONANCE-SPIRITUELLE.md
packages/contracts/src/hero-architecture.ts
```
