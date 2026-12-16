# Game-Reprise · Royaume Déchu

## Installer et lancer le jeu

Prérequis de la version locale

- Node.js 24
- pnpm 12.25.1 pour installer les dépendances
- Un navigateur récent

### Depuis le dépôt

Ouvrez un terminal à la racine du dépôt.

```sh
pnpm install --frozen-lockfile
node apps/api/src/server.mjs --play
```

La commande compile le jeu et démarre le serveur. Ouvrez <http://127.0.0.1:3001/> et laissez le terminal ouvert pendant la partie. Sous Windows, ajoutez `--open` à la commande pour ouvrir le navigateur automatiquement.

### Depuis un artefact

Extrayez l’intégralité de l’artefact `game-reprise`. Sous Windows, lancez `Jouer.cmd` à la racine du dossier extrait. Le lanceur installe les dépendances de production si nécessaire et ouvre le jeu dans le navigateur.

Pour un lancement manuel depuis le dossier extrait ou depuis `build/`, utilisez ces commandes.

```sh
pnpm install --prod --frozen-lockfile
node apps/api/src/server.mjs --play
```

Ouvrez ensuite <http://127.0.0.1:3001/>. Si vous avez ouvert `apps/web/index.html` depuis l’Explorateur, revenez à ces étapes pour démarrer le serveur.

### Première partie

Cliquez sur **Commencer l’aventure**, choisissez votre nom, votre classe et votre signature du Premier Éveil, puis installez un piège et une créature dans deux salles distinctes. À l’issue du prologue, la fiche **Héros** donne accès aux onglets **Skills** et **Talents**. Sauvegardez entre deux raids depuis **Sauvegarder / Charger**.

## Fonctionnalités actuelles

- Création du héros et choix de la difficulté.
- Construction et amélioration des salles du donjon.
- Placement, désarmement et retrait de pièges.
- Placement, entraînement et évolution des monstres.
- Gestion des esclaves, de leurs affectations et de leur entraînement.
- Visite de la ville, achats et construction d'équipements.
- Résolution de la journée et déroulement des raids nocturnes.
- Sorts de combat, captures, rapports et journal des raids.
- Sorts de LUST qui volent le mana des raiders, avec animation visuelle et effet sonore pour Spank.
- Progression du héros : huit voies d’Éveil, signatures combinables, grimoire et équipement.
- Portrait automatique de classe ou import d’une image PNG, JPEG ou WebP de 750 Ko maximum.
- Sauvegarde et restauration locales entre deux raids.

## Sauvegardes et accès sur l’ancien port

L’API conserve la partie en mémoire pendant son exécution. Le menu **Sauvegarder / Charger** permet de la retrouver après un redémarrage. Le navigateur conserve les sauvegardes par adresse.

Pour retrouver une sauvegarde créée sur `127.0.0.1:8000`, démarrez la configuration de développement dans deux terminaux ouverts à la racine du dépôt.

```sh
pnpm dlx tsx apps/api/src/server.mjs
```

```sh
node apps/web/serve.mjs
```

Ouvrez alors <http://127.0.0.1:8000/> dans le navigateur utilisé pour enregistrer cette partie. Le premier terminal sert l’API du jeu sur le port 3001. Arrêtez une instance déjà lancée sur ce port avant de démarrer cette configuration.

## Vérifications et build

```sh
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run build
pnpm --dir build install --prod --frozen-lockfile
pnpm exec playwright install chromium
pnpm test:e2e
```

Le build regroupe dans `build/` le serveur compilé, l’interface, les médias du jeu et le lanceur Windows. Les images de jeu et les visuels des PNJ sont livrés en WebP. Les sauvegardes contenant un ancien chemin PNG continuent de charger le WebP correspondant. Les portraits téléversés restent dans les données locales. Playwright démarre un serveur isolé sur le port 3001. Libérez le port avant la recette. Les captures sont écrites dans `test-results/`.

Le [workflow CI](.github/workflows/ci.yml) installe le lockfile, vérifie le code, construit et teste la distribution, puis téléverse le dossier jouable.

## Structure du dépôt

```text
apps/
  api/          API HTTP et logique d'état du jeu
  web/          Interface navigateur
packages/
  content/      Contenu : salles, pièges, monstres, sorts et personnages
  contracts/    Contrats et types échangés
  domain/       Modèle du domaine
  sim/          Simulation des raids
  ui/           Composants et structures d'interface partagés
src/
  engine/       Portes et état du moteur
  infra/        Services d'infrastructure
images/         Images du jeu
gifs/           Animations
slaves/         Médias associés aux personnages esclaves
scripts/        Ressources d'une ancienne version
data/           Données auxiliaires
```

## État actuel

- L'API utilise une partie fixe nommée `demo`.
- L'état est conservé en mémoire côté serveur.
- Les sauvegardes sont stockées dans le navigateur, pas sur un serveur ou une base de données.
- L'interface est un ensemble de fichiers statiques ; elle n'utilise pas actuellement de bundler.

