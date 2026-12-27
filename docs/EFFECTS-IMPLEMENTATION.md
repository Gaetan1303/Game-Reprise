# Suivi du chantier des effets

Base examinée : HEAD `8e464e5`, avec les changements locaux LUST → Gourmandise conservés.

| Lot | État | Preuve et suite |
|---|---|---|
| 1 — Inventaire | Partiel | `AUDIT-EFFECTS.md` énumère 246 entrées de onze catalogues, les évolutions, actes LUST, héritages et familles de commandes. La vérification individuelle des moteurs, coûts résolus et tests reste à faire avant d'attribuer un statut final à chaque entrée. |
| 2 — Architecture | Documentée | `EFFECTS-ARCHITECTURE.md` décrit les moteurs existants et la règle de raccordement ; aucun registre parallèle n'a été ajouté. |
| 3 — Statistiques et passifs | En cours | `pride.trunk.carriage` : bonus de rang actif 5/8/12 consommé par les interactions sociales, la réputation effective et le DTO ; test de rangs, Pardon et sauvegarde. |
| 4 — Sorts et combat | À faire | Vérification individuelle de la cible, des coûts, des statuts et de l'expiration. |
| 5 — Social | En cours | Port de reine est raccordé aux commandes NPC, garde et enquête. Les autres talents sociaux restent à vérifier. |
| 6 — LUST et Péchés | En cours | `oral`/`cum` nourrissent la Souillure de Gourmandise. `Gorge profonde` augmente la LUST des actes oraux de 10/15/20 % selon le rang actif ; sauvegarde et Pardon testés. |
| 7 — Gestion et exploration | À faire | Vérifier les consommateurs de production, missions, économie, construction et pièges. |
| 8 — Effets temporaires | À faire | Auditer l'expiration et la persistance dans les statuts existants. |
| 9 — Frontend et DTO | En cours | Port de reine et Gorge profonde exposent leur valeur exacte par rang. La fiche affiche les raisons précises des capacités encore bloquées. |
| 10 — Validation | En cours | 986 tests unitaires et d’intégration réussis, typecheck, lint, build et scénario navigateur de progression réussis. L'audit d'exécution par entrée reste à achever. |

## Blocages vérifiés

- Les scènes de domination et les actes NPC n'utilisent pas de statut « gorge maintenue » en tours. `Gorge profonde` emploie la LUST orale du système NPC actuel ; aucune durée fictive n'est affichée.
- Beaucoup de talents généraux bloqués ont `effects: {}`. L'utilisateur autorise maintenant l'invention des valeurs manquantes à partir des descriptions et des règles du jeu ; elles restent à définir, documenter et raccorder à un système métier avant de lever les verrous.
- Les couronnements de Péchés attendent les quêtes de palier IV ; leur état `BLOCKED` est réel.

## Paiement composite

`soul/resources.ts` centralise les devis et les débits. Les sorts de raid, piège et ville, les actes de combat des Péchés et plusieurs actions PNJ utilisent ce calcul. Le débit du cadeau suit le tirage pour conserver la séquence déterministe du grand livre. Voir les [limites de couverture](PACTES-RESONANCE-IMPLEMENTATION.md).
