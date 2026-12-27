# Dialogues du héros au Sanctuaire et commentaires de la Sœur

Deux ajouts de narration qui réutilisent l'état du jeu sans rien ajouter à la sauvegarde : tout est **dérivé au moment
d'afficher**, avec un tirage stable (même état, même réplique ; un rafraîchissement ne change rien).

## La Sœur

La Sœur est la présence qui accompagne le héros depuis le Premier Éveil (la « Voix » du prologue : « quelqu'un qui
refuse de te perdre »). Ce document la nomme ainsi parce que c'est l'étiquette d'interlocutrice du jeu ; **son identité
reste privée**, comme celle du Premier frère et du Second frère (`PROLOGUE-IMPLEMENTATION.md`). Les tests interdisent
donc à ses répliques et à celles du héros de contenir un nom, « frère », « sœur » ou « souverain ». Pour la renommer,
il suffit de changer `SISTER_SPEAKER` dans `packages/content/src/dialogue/sanctuaryTalk.ts`.

Ton : calme, concrète, un peu sèche, protectrice sans jamais dire ce qu'elle sait du passé du héros.

## Au Sanctuaire

Dans l'écran du Sanctuaire, le DTO du héros expose `soul.dialogue` : une réplique du héros (à la première personne),
souvent suivie d'une réponse de la Sœur. La scène est choisie par priorité :

1. **fragmentation** (dette de l'âme) ;
2. **attente** : un rituel, une analyse ou une opération est en cours ;
3. le **dernier rapport** d'opération (reconfiguration réussie ou interrompue, rituel, analyse, évolution, assimilation
   réussie / partielle / incomplète, talents réinitialisés) ;
4. sinon une simple **visite** (première fois, ou retour).

La **cohérence de l'âme** (faible < 40, moyenne < 80, haute) fait préférer certains échanges, sans exclure les autres.
Le tirage utilise la graine de l'âme, le jour et le rapport : il change d'un jour à l'autre, jamais à l'actualisation.

Les 36 échanges sont dans `SANCTUARY_EXCHANGES` ; le classement des rapports est `SOUL_REPORT_SCENES`.

**Garde-fou** : `heroTalk.test.ts` relit `apps/api/src/game/soul/sanctuary.ts` et échoue si un rapport écrit par le code
n'est pas reconnu. Ajouter un nouveau type de rapport au Sanctuaire oblige donc à ajouter sa scène et ses échanges.

## Au craft

Chaque entrée du journal de fabrication reçoit un commentaire de la Sœur (`forge.history[].comment`, et le plus récent
dans `forge.latestComment`), affiché dans l'écran Bâtiments sous le journal. Choix, du plus fort au plus faible :

| Priorité | Cas | Exemple |
|---|---|---|
| 9 | premier ouvrage du journal | « Ton premier ouvrage. Peu importe ce que c'est : garde-le en tête, il compte. » |
| 8 | première fois dans une discipline ; jalons de 5, 10 et 25 fabrications | « De l'alchimie, maintenant. Garde les fenêtres ouvertes. » |
| 7 | recette précise (12 recettes) | « Pour ton mana, pas pour mes nerfs. Bois-la entre deux raids, pas pendant. » |
| 3 | type d'objet (piège, potion, composant) | « Un bon piège est un bon employé. » |
| 2 | discipline | « Dose, temps, patience. » |
| 0 | repli | « Bien. Continue. » |

Les événements (priorité 8 et plus) l'emportent toujours ; sinon la ligne la plus précise sort 3 fois sur 5, pour ne pas
répéter la même remarque. Le journal ne garde que les 30 dernières fabrications (`CRAFTING_HISTORY_LIMIT`) : une fois
la limite atteinte, la Sœur **n'affirme plus de « première fois » ni de jalon**, faute de pouvoir le prouver.

Chaque recette du catalogue doit avoir un commentaire (recette précise ou discipline) : `sisterTalk.test.ts` le vérifie.

## Ajouter du contenu

- **Échange de Sanctuaire** : une entrée `x(...)` dans `SANCTUARY_EXCHANGES` (scène, réplique du héros, réponse de la
  Sœur, bande de cohérence facultative). Chaque scène doit garder au moins deux échanges dont un sans bande.
- **Commentaire de craft** : une entrée `L(...)` dans `SISTER_CRAFT_LINES` ; un `recipeId` inconnu ou un jalon qui ne
  nomme pas son nombre fait échouer les tests.
- La Sœur parle entre « guillemets français » ; le héros, non.

## Limites

- Les dialogues du Sanctuaire sont un commentaire, pas un choix : le joueur ne répond pas.
- La Sœur ne commente que la fabrication, pas encore l'achat de matériaux ni l'usage des potions.
- Le texte n'est pas traduit : tout est en français.

## Adaptation au HEAD

Le catalogue métier est vide à ce commit. Les recettes citées sont des réserves narratives, non des recettes activées. La discipline est déduite du préfixe de l’identifiant, sans modifier les règles du craft. Les tests utilisent des entrées synthétiques. Les commentaires historiques peuvent changer lorsque le journal atteint sa limite.
