# Game-Reprise

**Game-Reprise** est une reprise jouable, en cours de développement, inspirée de **Dungeon Lord: A New Beginning**. L'application navigateur repose sur une API locale qui contient les règles et l'état de la partie.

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
- Progression du héros : classes aux bonus distincts, compétences, sorts et équipement de classe.
- Portraits prédéfinis ou import d'une image PNG, JPEG ou WebP de 750 Ko maximum.
- Sauvegarde et restauration locales entre deux raids.

## Prérequis

- Node.js 24
- pnpm 12.25.1
- Python 3 pour servir l'interface web statique en développement

## Installation

Depuis la racine du dépôt :

```sh
pnpm install --frozen-lockfile
```

## Lancer le jeu

Dans un premier terminal, démarrez l'API avec `tsx` pour résoudre les imports TypeScript du projet :

```sh
pnpm dlx tsx apps/api/src/server.mjs
```

L'API écoute sur `http://127.0.0.1:3001`. L'état de santé est disponible via `GET /health`.

Dans un second terminal, servez l'interface depuis la racine du dépôt :

```sh
python -m http.server 8000
```

Ouvrez ensuite <http://127.0.0.1:8000/apps/web/>.

L'interface charge ses données depuis `http://127.0.0.1:3001` : les deux serveurs doivent rester actifs pendant le jeu.

## Sauvegarde

La page **Save / Load** permet d'enregistrer la partie dans le `localStorage` du navigateur ou de la restaurer depuis celui-ci. Les sauvegardes sont disponibles uniquement entre deux raids.

Redémarrer l'API réinitialise son état interne, mais une sauvegarde enregistrée dans le navigateur peut être restaurée après un nouveau démarrage.

## Vérifications

Les mêmes vérifications que la CI peuvent être exécutées localement :

```sh
pnpm run typecheck
pnpm run lint
pnpm test
```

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
## Patterns & architecture

Les patterns de conception et de jeu (State, Strategy, Command, Event Queue,
Game Loop, Update Method…) sont documentés dans
[docs/design-patterns.md](docs/design-patterns.md), avec les règles à suivre
pour étendre le combat et les invasions.

Les mécaniques de soin des monstres et des Slaves, la santé mentale, les events
de délivrance et les issues victoire/défaite de l'invasion sont détaillées dans
[docs/invasion-roadmap.md](docs/invasion-roadmap.md).

Le storyboard du prologue et du tutoriel (*Royaume Déchu*) — spécification UX &
narrative en 5 séquences, avec annexe d'ancrage technique — se trouve dans
[docs/storyboard-prologue-tutoriel.md](docs/storyboard-prologue-tutoriel.md).
