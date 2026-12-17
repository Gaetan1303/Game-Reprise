# Inventaire

L'inventaire de héros est une structure persistante séparée du catalogue.

- Il possède un propriétaire, un type d'accès, une capacité configurable et des catégories autorisées.
- Les instances individuelles sont identifiées indépendamment de leur définition.
- Les piles restent disponibles pour les objets empilables.
- Les objets verrouillés et favoris sont persistés.
- Les transferts et les opérations de pile doivent être validés atomiquement.

Le stock d'atelier historique reste compatible avec `itemStock`. Les objets de résidente restent dans leur contrat dédié.
