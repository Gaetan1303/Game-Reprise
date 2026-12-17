# Décisions équipement

- `equipmentState` est placé sur `player` pour préserver la frontière de sauvegarde actuelle.
- Les anciennes définitions restent disponibles sous leurs identifiants historiques.
- Les anciennes valeurs `focus` et `armor` sont migrées vers `seal` et `chest`.
- Les objets historiques sont initialisés comme instances possédées afin de préserver le comportement actuel.
- Les configurations Combat, Exploration et Gestion sont créées au démarrage.
- Le changement de configuration est bloqué pendant une invasion.
- Les effets de rareté ne sont pas extrapolés par multiplicateur.
- Les affixes, sets et loot ne sont activés sans catalogue validé et coefficients approuvés.
