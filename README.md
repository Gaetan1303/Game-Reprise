# Game-Reprise

Reprise jouable de **Dungeon Lord: A New Beginning**. Le jeu web sépare l'interface et l'état de jeu : le navigateur affiche les données de l'API et lui envoie les actions du joueur.

Le fichier `Dungeon Lord_ A New Beginning.html` est conservé comme référence historique. L'application actuelle se trouve dans `apps/`.

## Fonctionnalités

- Préparer le donjon et choisir sa difficulté.
- Construire et gérer les salles, puis y placer des pièges ou des monstres.
- Faire progresser les salles et les monstres, notamment par entraînement et évolution.
- Gérer les esclaves, leurs salles et leur entraînement.
- Visiter la ville et ses services.
- Terminer la journée pour résoudre l'économie et lancer le raid nocturne.
- Intervenir pendant le raid avec des sorts, résoudre les captures et consulter le journal des raideuses vaincues.

## Prérequis

- Node.js 24 ou une version compatible avec l'exécution des fichiers TypeScript utilisés par l'API.
- pnpm 12.25.1.
- Python 3, pour servir les fichiers web localement.

## Installation et lancement

À la racine du dépôt, installez les dépendances :

```sh
pnpm install --frozen-lockfile
```

Lancez l'API dans un premier terminal :

```sh
node --experimental-strip-types apps/api/src/server.mjs
```

Elle écoute sur `http://127.0.0.1:3001`.

Dans un deuxième terminal, servez les fichiers du dépôt :

```sh
python -m http.server 8000
```

Ouvrez ensuite l'application à l'adresse <http://127.0.0.1:8000/apps/web/>. La page HTML de référence est disponible séparément à la racine du serveur.

L'API expose également `GET http://127.0.0.1:3001/health`, qui renvoie son état de disponibilité.

## Commandes de développement

```sh
pnpm run typecheck
pnpm run lint
pnpm test
```

La CI exécute ces trois vérifications après l'installation verrouillée des dépendances.

## Structure

```text
apps/
  api/          Serveur HTTP et état de jeu
  web/          Interface navigateur (HTML, CSS et JavaScript)
packages/
  content/      Définitions des salles, pièges, monstres, sorts et raideuses
  contracts/    Types des actions et données échangées
  domain/       Modèle de jeu, règles et services
  sim/          Horloge et moteur de simulation du raid
  ui/           Package partagé d'interface
images/         Illustrations et médias du jeu
gifs/           Animations du jeu
slaves/         Médias associés aux esclaves
```

## État et limites actuelles

L'API conserve l'état du donjon uniquement en mémoire. Le jeu utilise un donjon de démonstration (`demo`) ; redémarrer l'API réinitialise la partie. Il n'y a pas de base de données ni de sauvegarde persistante.

L'interface web est servie comme fichiers statiques et communique avec l'API à `127.0.0.1:3001`. Pour le développement local, gardez les deux serveurs actifs.
