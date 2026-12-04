# Roadmap invasion — soins, santé mentale, loot et events

Ce document fait le point sur les mécaniques de récupération pendant et après
l'invasion, et formalise les systèmes prévus mais pas encore implémentés.

## 1. Récupération des monstres (implémenté)

Les monstres ont deux sources de soin complémentaires :

- **Drain LUST pendant l'invasion.** Quand un monstre dont le style de combat
  est `lust` réalise son attaque LUST sur le Raider, il récupère des PV égaux
  aux points de LUST infligés, plafonnés à ses PV maximum. L'événement de
  domaine `MONSTER_HEALED` est émis à chaque soin
  (`packages/sim/src/battleSim.ts`, stratégie `lustStrategy`).
  Les alliées (Slaves équipées) ne bénéficient jamais de ce drain.
- **Soin complet à la fin de la soirée.** Comme les monstres n'ont pas
  d'action de soin dédiée entre deux invasions, `resolveEndDay` restaure les PV
  de chaque occupant monstre à son `maxHp` persisté et efface ses effets de
  statut. Le `maxHp` est renseigné au placement (`place-monster`) et augmenté
  par l'entraînement (`train-monster`, +5 par niveau) et l'évolution
  (`evolve-monster`, `hpBonus`).

La room reste la source persistée des PV : les acteurs de combat ne sont qu'une
projection temporaire synchronisée à la fin de chaque rencontre
(`syncMonstersToRoom`).

## 2. Récupération des Slaves (implémenté)

Les Slaves ne se soignent pas d'elles-mêmes et ne drainent pas de LUST. Leur
récupération passe par une action explicite du joueur :

- **Action `recover-slave`** (150 or), disponible :
  - sur la fiche de la Slave (panneau roster), dès qu'elle est équipée pour la
    défense, blessée, et qu'il n'y a pas d'invasion en cours ;
  - dans les actions de sa slave room, lorsqu'elle y est assignée.
- L'action restaure `raidHp` au `raidMaxHp` via le ledger (traçable en
  comptabilité du donjon) et refuse de fonctionner pendant une invasion.
- Les Slaves équipées récupèrent en plus leurs PV de raid au début de chaque
  invasion (`startNightRaid` remet `raidHp = raidMaxHp`), mais jamais entre
  deux Raiders d'une même invasion.

## 3. Barre de santé mentale des Slaves (planifié)

Chaque Slave équipée pour combattre affichera, à côté de sa barre de PV de
défense, une **barre de santé mentale**.

- La santé mentale décroît lors des combats, des scènes subies et des
  événements d'invasion (décroissance modulée par la volonté et les traits).
- Les soins et actions de récupération de la slave room restaureront aussi une
  partie de la santé mentale.
- **À 0 de santé mentale, la Slave devient une « esclave sous contrat » avec le
  joueur** : elle reste intégrée au donjon, mais son statut, ses réactions et sa
  progression évoluent (fin de la résistance personnelle, obéissance forcée).

Points d'ancrage prévus : champ `sanity`/`mentalHp` sur `Slave` (models), DTO
`SlaveDto`, événements de domaine dédiés, et évolution de l'action
`recover-slave` pour couvrir les deux jauges.

## 4. Esclave room, salle d'équipement (planifié en partie)

La slave room devient la salle spéciale d'où le joueur **équipe ses esclaves
pour combattre** :

- équipement offensif/défensif affectant les stats de raid (attaque,
  résistances, PV) ;
- accès direct aux soins et à la récupération de santé mentale ;
- visibilité de l'équipe de défense avant l'invasion.

L'actuel bouton « Add/Remove from Defense » et l'action `recover-slave`
constituent la première brique de ce système.

## 5. Events de délivrance (planifié)

Des events permettront aux Raiders de venir **sauver leur consœur capturée**
lors des raids suivants :

- si une Slave provient d'un Raider capturé (`originRaiderId`), une invasion
  peut inclure un event de délivrance : le groupe attaquant vise la room/la
  Slave concernée ;
- réussite de l'event : la Slave est libérée et réintègre le camp des Raiders ;
- échec : renfort de LUST/réputation pour le joueur.
- Ces events se déclenchent prioritairement **à la défaite de l'invasion**
  (voir §6).

## 6. Victoire et défaite de l'invasion (planifié)

- **Victoire du joueur (défense réussie)** : l'invasion rapporte du **loot** —
  or, équipement, objets rares — en fonction du nombre de Raiders vaincus et de
  la difficulté.
- **Défaite du joueur (donjon conquis)** : les Raiders **pillent le donjon et
  volent** le joueur (or, ressources, équipement). C'est également lors de la
  défaite que se déclenchent les **events de délivrance** des Slaves capturées
  (§5).

## État d'implémentation

| Système | État |
| --- | --- |
| Drain LUST des monstres (`MONSTER_HEALED`) | Implémenté |
| Soin des monstres à la fin de la soirée | Implémenté |
| `recover-slave` (150 or, hors invasion) | Implémenté |
| Barre de santé mentale → esclave sous contrat à 0 | Planifié |
| Esclave room = salle d'équipement complète | Partiel |
| Events de délivrance par les Raiders | Planifié |
| Loot de victoire d'invasion | Planifié |
| Pillage et vol en cas de défaite | Planifié |
