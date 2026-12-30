# Validation de l'intendance

Base main 9ed00888cebbab522f8c85b3ef88a35637d09999. Branche feature/resident-workforce. Essais locaux Windows le 30 décembre 2026.

| Lot | Commit | Vérification |
|---|---|---|
| Audit et caractérisation | 48c97ad | 213 tests ciblés |
| Résidents | fc9ad79 | 15 tests d'identité, de capture et de migration |
| Planning et temps | eef8d4f | 9 tests de planning, missions et fin de journée |
| Autonomie | 131ee6a | 7 tests professionnels et typecheck |
| Construction | 0aa8a22 | 11 tests professionnels |
| Forge | 0020131 | 37 tests de production, forge et transactions |
| Interfaces | cbd2212 | 18 tests ciblés, parcours Chromium |
| Stabilisation | dd9fb7d | Suite complète, reprise et mesures |

## Résultats locaux

La base a passé 1 351 tests Vitest dans 153 fichiers. La branche a passé 1 369 tests dans 160 fichiers. Typecheck et ESLint réussis. pnpm build a produit un manifeste de 11 294 fichiers. node scripts/smoke-http.mjs build a confirmé la réponse 200 de /health et le rejet d'un Host étranger. pnpm test:e2e a passé 27 tests Chromium sur le port isolé 31874. Les résultats des mesures sont dans [l'équilibrage](EQUILIBRAGE-WORKFORCE.md).

Le parcours d'intendance démarre une campagne V0.4. Le test renforce les défenseurs dans une sauvegarde de fixture, passe par le raid et la capture physique, puis utilise les commandes normales d'hébergement et de forge. La première tentative avait démarré sans personnel. Le chantier était resté en attente, conformément à la règle de disponibilité.

Les tests vérifient notamment l'identité, les variantes, les homonymes, l'idempotence, le découpage horaire, la reprise après sauvegarde, la consommation de lots, la suspension, l'annulation, les conflits de stock, le rollback injecté et la garde. Les suites historiques couvrent les combats, les contrats, LUST, les Péchés, les dialogues, les missions, l'économie, le prologue et les migrations.

## Captures

Les captures restent locales dans docs/workforce. Le test e2e/workforce.spec.mjs produit les vues résident et planning, intendance, chantier et atelier dans test-results.

## Arbitrages et limites

L'activation explicite protège les parties et les commandes historiques. Les coûts sont prélevés à la réservation et les unités non livrées sont remboursées à l'annulation. Le budget des expéditions est un plafond. La collecte extérieure automatisée utilise gather. Le travail de déplacement réserve une plage personnelle. Les postes de service et d'intendance gèrent le repos et la coordination. Les contrats urbains spécialisés restent protégés.

Les hypothèses de rendement, les capacités et les remboursements partiels restent à valider. Les outils professionnels, la réparation structurelle et les dégâts techniques nécessitent des données de catalogue ou des états de dommage supplémentaires. Les équipements historiques restent fabriqués manuellement. Le réglage de la maintenance requiert un arbitrage sur la réinitialisation des pièges au début du raid. Les mesures économiques couvrent une journée de simulation, sans campagne longue.

La CI distante est consultable sur [GitHub Actions](https://github.com/Gaetan1303/Game-Reprise/actions/workflows/ci.yml?query=branch%3Afeature%2Fresident-workforce). Les résultats ci-dessus sont ceux de la machine locale.
