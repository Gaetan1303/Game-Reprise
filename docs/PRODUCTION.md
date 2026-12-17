# Lancer Royaume Déchu

Sous Windows, ouvrez **Jouer.cmd** à la racine du dossier du jeu. Le lanceur démarre le serveur et ouvre le navigateur à l’adresse <http://127.0.0.1:3001/>. Gardez la fenêtre du serveur ouverte pendant la partie. Le jeu utilise Node.js 24 et, pour installer les dépendances lors du premier lancement, pnpm 12.25.1.

## Jouer depuis le dépôt

Depuis la racine du dépôt, lancez `node apps/api/src/server.mjs --play` puis ouvrez <http://127.0.0.1:3001/>. Cette commande construit le jeu et prépare les dépendances manquantes avant de démarrer le serveur. Ajoutez `--open` sous Windows pour ouvrir le navigateur automatiquement.

## Construire un artefact depuis le dépôt

```sh
pnpm install --frozen-lockfile
pnpm build
```

Le dossier `build/` contient le lanceur, l’API compilée, l’interface et ses ressources. L’assemblage privilégie les WebP des portraits, icônes et sorts. Il inclut leurs nouveaux fichiers avant même le suivi Git. Les portraits téléversés restent hors distribution. En CI, une ressource suivie absente fait échouer l’assemblage.

Les ressources personnelles (`PNJ/`, `slaves/`, ignorées par Git) ne sont jamais copiées dans la distribution : l’interface utilise les portraits de classe de remplacement. L’assemblage produit `build/manifest.json`, le manifeste SHA-256 de chaque fichier embarqué, et échoue si un fichier interdit (ressources personnelles, portraits téléversés, secrets, sauvegardes locales) s’y est glissé. Les dépendances de production (`sharp`) sont installées dans le dossier : la distribution est exécutable telle quelle.

## Lancer depuis un artefact

Extrayez tout l’artefact `game-reprise` dans un dossier. Sous Windows, double-cliquez sur `Jouer.cmd`. Pour un lancement manuel, exécutez ces commandes à la racine extraite ou depuis `build/`.

Si un dossier `runtime/` contenant `node.exe` (Windows x64) est présent à côté de `Jouer.cmd`, le lanceur l’utilise en priorité : aucun Node.js ni pnpm à installer. Sinon, il revient sur le Node.js du système.

```sh
pnpm install --prod --frozen-lockfile
node apps/api/src/server.mjs --play
```

Ouvrez <http://127.0.0.1:3001/>. Ce serveur prend en charge l’interface, les médias et l’état du jeu. Ouvrir `apps/web/index.html` depuis l’Explorateur affiche la procédure de lancement.

Les sauvegardes du navigateur sont associées à l’adresse de l’interface. Si une partie était enregistrée sur l’ancienne adresse `127.0.0.1:8000`, elle reste accessible en utilisant le [lancement à deux terminaux](../README.md#lancer-le-jeu).

## Vérifications et pipeline

```sh
pnpm run typecheck
pnpm run lint
pnpm test
pnpm build
pnpm --dir build install --prod --frozen-lockfile
pnpm exec playwright install chromium
pnpm test:e2e
```

Playwright démarre l’API compilée et l’interface en un seul processus par test sur le port 3001. Pour tester avec Chrome installé localement, définir `GAME_REPRISE_BROWSER=chrome`. Les captures de la recette sont écrites dans `test-results/`.

Le [workflow CI](../.github/workflows/ci.yml) installe le lockfile, vérifie les types et les frontières, lance Vitest, construit et teste la distribution, puis téléverse le dossier jouable avec le lanceur. Le premier lancement installe `sharp` pour la plateforme cible.
