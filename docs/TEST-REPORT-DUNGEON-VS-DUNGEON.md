# Recette Donjon vs Donjon V1.1

La référence est 9f9e0de3b3365cfb75166ac7037b5d6e5048b2f3. Le périmètre des tests est celui de la livraison fonctionnelle décrite dans le [compte rendu](COMPTE-RENDU-DUNGEON-VS-DUNGEON.md). Les assertions régionales sont dans `apps/api/src/game/versus`. Les fichiers de la suite Vitest mélangent tests unitaires et intégration.

| Scénario §50 | Preuve | Portée |
|---|---|---|
| A | characterization.test.ts, workforce.spec.mjs, raid/start.test.ts, urban/combat.test.ts | Parcours historiques exécutés séparément. Ancienne partie réelle de longue durée à vérifier. |
| B | economy.test.ts, versus.spec.mjs | Deux rivaux, atelier, production, entretien et reprise. |
| C | campaign.test.ts, battle.test.ts | Mobilisation collective, déplacement, piège, attaque ciblée, journal et restitution des PV. Chromium utilise les résidents de la partie initiale pour préparer une sauvegarde après le prologue. |
| D | campaign.test.ts, scripts/measure-versus.mjs | Invasion collective autonome entre rivaux et occupation avec la graine 71. Conflit prolongé à vérifier. |
| E | core.test.ts, versus.spec.mjs | Contrôle distinct de la propriété, administration directe, conservation des comptes. |
| F | core.test.ts | Perte de contrôle, reprise et activation de Workforce. Reconstruction des bâtiments à réaliser. |
| G | campaign.test.ts, diplomacy.test.ts | Reprise en trajet, en combat et en transit. La reprise d’un groupe vérifie le changement de chef et le rejet des identités dupliquées. Deuxième résolution refusée. Le navigateur reprend aussi un site reconnu vide et un domaine occupé. |

## Couverture du §49

- Architecture et génération. registry, generation et characterization vérifient les identités, le coût de construction, le rollback, les stocks et les comptes distincts. La génération prend les villages accessibles. Maîtres narratifs à couvrir.
- Économie et temps. economy compare huit avances d’une heure à une avance de huit heures, puis vérifie l’entretien. Les suites workforce et forge couvrent les services historiques. Égalité exhaustive entre maîtres, pénuries prolongées et simultanéité de plusieurs guerres à vérifier.
- Combat. battle compare les états et journaux des deux modes. campaign et core couvrent les trois directions d’invasion. Les raids ordinaires sur rivaux et la restitution de tous les équipements restent à vérifier.
- Progression. Les suites packages/lust, sins, soul, urban et raid sont exécutées avec la suite complète. Voir §6 du rapport pour les limites de l’isolation.
- Diplomatie. diplomacy vérifie les prérequis, le commerce, la rupture et le transit. dto contrôle les données masquées. Les offres négociées entre IA restent à couvrir.
- Conquête et narration. core vérifie l’occupation et la reprise. Les suites historiques de narration et de quêtes passent. Les effets territoriaux sur le Chaos, la stabilité et les disponibilités restent à vérifier.
- Persistance. validation refuse un contrôle orphelin et une cargaison négative. Les tests de registre, de campagne et de chantier couvrent les reprises avec état actif.

## Reproduction

Exécuter `pnpm run typecheck`, `pnpm run lint`, `pnpm test`, `pnpm build`, `node scripts/smoke-http.mjs build`, puis `pnpm test:e2e`. Pour isoler la carte, exécuter `pnpm test:e2e e2e/versus.spec.mjs` sur la distribution construite. Pour reproduire la guerre et les mesures, lancer `node scripts/measure-versus.mjs`. Les captures de Chromium sont locales dans `test-results`. Les résultats détaillés et les limites figurent aux §10 à 16 du compte rendu.
