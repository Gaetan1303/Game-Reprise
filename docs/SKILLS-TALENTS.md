# Skills et arbres de talents

Ouvrir **Héros → Skills** pour parcourir les compétences par famille et **Héros → Talents** pour investir dans les arbres. Les deux onglets partagent le même catalogue serveur. Les choix de famille, voie, branche, recherche et fiche restent en place lors d’une actualisation. Un talent consulté dans Skills ouvre son arbre de référence depuis la fiche de détail.

## Navigation et états

- Skills affiche les sorts du grimoire classique déjà accessibles, les talents généraux, les pouvoirs d’âme, les hybridations du catalogue et les Péchés. Les offres du marché noir deviennent visibles à leur découverte ou si le sort figure déjà dans la sauvegarde.
- Talents affiche les rangs réels des arbres généraux et des Péchés. Le palier spirituel indique une place dans la progression de la voie. Chaque pouvoir de voie s’acquiert une fois selon la règle en vigueur.
- Les traits du graphe représentent les prérequis individuels identifiés par le moteur. Les conditions agrégées, comme deux ponts ou un fragment analysé, restent lisibles sur la fiche. Un filtre peut retirer les nœuds et leurs traits de l’écran. Le mode liste garde les mêmes fiches.
- La fiche distingue le rang, l’état d’équipement ou de préparation, l’effet consommé en jeu, les écarts de réalisation, les prérequis et le prochain coût connu. Les sorts affichent leurs paramètres de base et le contexte d’utilisation. Le combat calcule les valeurs finales dans la rencontre.
- Le Sanctuaire, le Premier Éveil pour les anciennes sauvegardes, la résonance souveraine, l’équipement, le portrait et les statistiques restent accessibles depuis la fiche. Les affinités ont leur propre section et les statistiques affichent la ventilation reçue du serveur.

## Contrat et commandes

La fiche ajoute `hero.progression` à l’état existant, disponible sur la vue Héros hors raid. Le type `HeroProgressionDto` expose les fiches, leurs conditions évaluées et les actions. `hero.skills`, `hero.soul`, `hero.sin` et les DTO historiques des quartiers et de la boutique restent disponibles à leurs consommateurs.

| Circuit | Commandes utilisées |
|---|---|
| Talent général | `unlock-skill`, `upgrade-skill`, `equip-skill`, `unequip-skill` |
| Pouvoir de voie | `soul-action` avec `learn` ou `prepare`. Une préparation en piège utilise le même gestionnaire avec le contexte correspondant. |
| Péché et croisement | `sin-learn`, selon les prérequis et feature flags. |
| Grimoire classique | `upgrade-spell` pour un sort acquis. `purchase-spell` demande le Comptoir arcanique et ses horaires. Le raccourci vers les quartiers ouvre l’écran qui porte `toggle-prepared-spell`. |

Le bouton commun attend la réponse, bloque les soumissions concurrentes depuis son interface et recharge l’état. Le serveur compare la version envoyée par la fiche avant les investissements. Le champ reste facultatif pour les consommateurs historiques. Les opérations de voie conservent leurs reçus de commande. Les sauvegardes gardent leur format et la projection ne stocke aucune donnée supplémentaire.

Les annexes d’effets du DTO décrivent les consommateurs constatés lors de l’audit. Les cas futurs et les arbitrages sont listés dans [l’audit](AUDIT-SKILLS-TALENTS.md). La navigation par clé permet d’insérer ultérieurement des sections sans déplacer une sélection existante.
