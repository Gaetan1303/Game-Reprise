# Trap Rework V1.0 — rapport d'implémentation

## Livré

- Classe abstraite et six familles ; migration non destructive des cinq pièges historiques, sans changement de leurs valeurs.
- Capacité de plusieurs pièges selon le rang de la salle ; achat en réserve, installation, retrait et remplacement transactionnels ; offres du Treasure Shop aux prix existants.
- Phases de sélection, déclenchement, intervention et résultat avec commandes explicites. Un seul piège peut se déclencher par rencontre. Une capture par piège conserve l'écran de résultat jusqu'à validation.
- Résolution déterministe d'image de résultat à partir de la classe, de la variante et des tags visuels, avec repli sur statut ou portrait.
- Écran tactique inspiré de `workflow/design/trap-combat.html`, raccordé aux commandes du serveur.
- Sauvegarde et reprise à chaque phase ; garde contre les doubles déclenchements et les révisions d'actions de salle transmises par l'interface.

## Arbitrages et limites

- Les familles alchimie et monstres n'avaient aucun piège historique. Les classes et règles communes existent, mais aucun piège jouable fictif n'a été ajouté.
- Le catalogue de craft initial ne contient aucune recette approuvée. Les pièges sont des objets de réserve reconnus par le catalogue, mais aucune fabrication de piège n'est proposée. Les valeurs de la maquette HTML sont indiquées comme fictives.
- Aucune charge, durabilité ou amélioration individuelle n'était chiffrée dans le jeu. Le réarmement existant et l'amélioration des salles restent utilisables. Réparation à base de composants, recharge et amélioration individuelle restent à définir à partir de données de jeu validées.
- L'inventaire de réserve stocke les unités non installées en piles ; il ne conserve pas l'identité individuelle d'un piège après son retrait. L'identité de l'exemplaire installé est stable tant qu'il reste en salle.
- La protection des actions de salle par révision s'applique aux payloads qui portent `version`. Les anciens clients sans révision restent admis pour compatibilité ; ils doivent migrer pour bénéficier de cette protection.
- La sélection de résultat trouve une scène uniquement lorsqu'un tag visuel du catalogue correspond réellement aux assets de la classe et variante ; les pièges historiques utilisent souvent le repli sur portrait.

## Validation

- `pnpm typecheck` : réussi.
- `pnpm lint` : réussi.
- `pnpm test` : 842 tests réussis, 97 fichiers.
- `pnpm build` : réussi ; manifeste de 7 173 fichiers.
- Playwright : 6 scénarios sur 6 réussis sur le build de production, dont le parcours tactique et le prologue. Une première exécution avait révélé l'ID d'exemplaire de l'ancien Snare ; le réarmement a été corrigé puis toute la suite a réussi.
- Smoke HTTP du serveur compilé : `/` 200, `/dungeons/demo` 200, `/images/traps/ball/pic.webp` 200 (`image/webp`).

Aucune image ni le dossier `PNJ/` n'a été modifié. Aucun merge ni push n'a été effectué.
