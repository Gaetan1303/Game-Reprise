# Pactes · intégration partielle

## Catalogue à importer

| Famille | Pacte | État |
|---|---|---|
| LUST | Désir insatiable | Définition manquante |
| LUST | Convoitise liée | Définition manquante |
| LUST | Voile de velours | Définition manquante |
| Bêtes | Jörmungandr-Caëlith — Givre | Définition manquante |
| Bêtes | Mammon-Aurenthas — Or | Définition manquante |
| Bêtes | Surtur-Khorrath — Lave | Définition manquante |

Les noms de patrons dans le catalogue des voies ne suffisent pas à reconstituer les identifiants des contrats. Les patchs `pactes-lust.patch` et `pactes-composants.patch` sont absents. Leur inventaire, leur compatibilité et le passage de `sin-pact.mode` à `sin-pact.operation` restent à vérifier dans cet ordre. Aucune commande `sin-pact` n’existait sur la base de travail.

## Cycle pris en charge

Le catalogue serveur de `soul/catalog.ts` est vide en production. Une définition décrit la découverte, le patron, l’ancrage, les conditions, trois degrés, les coûts, les effets, l’entretien facultatif et la rupture facultative. Une entrée unique dans `player.soul.contracts` porte le degré courant, l’état, les talents et le dernier jour traité. Les états suspendu et rompu désactivent les passifs du degré. Les passifs ne dépendent pas de la voie équipée.

Le DTO masque les contrats inconnus. L’onglet apparaît si un contrat est découvert ou détenu. La fiche et le Sanctuaire envoient la commande existante `soul-action` avec `mode=contract`, un identifiant, une version, un reçu et une opération parmi `conclude`, `deepen`, `activate`, `learn` et `break`. Un achat de talent précise aussi `talentId`. Le serveur refuse le mode imposé. L’aperçu indique les coûts et les totaux de la prochaine configuration. Les conditions du catalogue doivent rester pures.

Les talents passent par le registre PG/PS. Un talent peut être permanent, dormant, retiré ou conditionnel après rupture. Le contrat définit les effets de rupture. Une charge encore excessive après ceux-ci annule l’opération. Le Pardon agit sur les Péchés sans toucher au registre des contrats.

## Entretien et Souillure

La résolution marque le jour avant le rappel d’entretien, dans une transaction. Une exception restaure aussi le marqueur. L’entretien précède la résolution quotidienne des Péchés. Une obligation de Souillure doit utiliser `grantTaint` avec une clé d’acte stable. Au plafond, le gain peut être nul ou partiel. Aucun dépassement ni rattrapage automatique n’est accordé. La définition devra préciser le traitement d’une obligation non satisfaite. Aucune obligation réelle n’a pu être confrontée au plafond sans les patchs.
