# Combat urbain V2

Base auditée `559aaf8852a161bca7167ffb18e0677fbab8566b`. Les changements sont locaux.

## Combat et équipement

Le combat normal accepte un héros seul ou un accompagnateur disponible. En solo, la Cotte des Marches ajoute 15 PV et une défaite ramène à Helliyard. Les armes renforcent la Frappe Ombre, les sceaux et reliques la puissance des sorts. Les objets des résidents utilisent la projection partagée des raids. La guilde conserve son accompagnateur obligatoire et sa capture de monstre vivant par LUST.

Les attaques gratuites occupent une action. Le profil serveur choisit Force ou Magie et transmet le style au moteur. Les deux styles utilisent la résistance aux dégâts. L'impulsion utilise Commandement et la résistance LUST. Les multiplicateurs des héritages sont calculés dans les profils et le grimoire.

## Capacités urbaines

Pour chaque pouvoir actif préparé, le catalogue `packages/content/src/soulSpells.ts` porte la puissance, les PM, la recharge et la durée. Le grimoire applique les mutations et signatures. Les soins et protections ciblent le défenseur, les autres effets visent l'adversaire. La disponibilité, les ressources et les recharges sont contrôlées dans `urbanSpellBlockReason`. Le moteur partagé résout les effets.

| Voie | Pouvoirs du catalogue | Traitement |
| --- | --- | --- |
| Sang | crimson-mark, vital-transfer, blood-fracture | marque, soin, dégâts |
| Sang | crimson-pact | indisponible, lien entre défenseurs |
| Vide | conceptual-rupture, void-silence, arcane-denial | dégâts, dissipation |
| Bêtes | abyssal-roar, draconic-shell, frost-breath | renforcement, protection, ralentissement |
| Âmes | spectral-echo, dead-guardian | indisponibles, invocation |
| Esprit | mental-mirage, confusion | mirage, contrôle |
| Lois | binding-rune, prohibition-seal | ralentissement, contrôle |
| Ombres | veil-strike | dégâts |
| Surface | kinetic-pulse, aegis-jammer | dégâts, affaiblissement |
| Hybride | vital-seal, draconic-adaptation, organic-implant | soin, protection, renforcement |

## Résolution et identité

Le moteur donne priorité à raider-captured quand les deux seuils sont simultanés. Un PNJ vaincu par LUST propose un recrutement volontaire. Le joueur peut décliner. Une victoire physique laisse le choix entre élimination et capture. Le reçu de résolution reprend l'identité Character et sert au journal. Le registre de guilde reste réservé aux monstres.

Le transfert affecte la première chambre disponible. La file persistante est traitée à la prise en charge et au règlement quotidien. Les captifs arrivent à zéro PV et utilisent recover-slave. Les recrutés disposent de la même fiche de résident et conservent leur identité unique. Les interactions intimes sont exclues de ce parcours.

Les anciennes victoires sont clôturées, y compris si l'issue historique est ambiguë. Un combat actif reprend son tour. Les nouvelles décisions en attente bloquent la sortie. Les reçus, la phase, le registre versionné et les statuts sont vérifiés à la restauration.

## Contrats et expérience

Dans Hébergement, un recruté disponible peut signer gratuitement. Le choix de spécialité est définitif. La rupture ferme le contrat et bloque une nouvelle signature. Les trois rôles sont compatibles et chaque rôle ne peut figurer qu'une fois.

| Degré | Droit |
| --- | --- |
| I | rôle principal et spécialité |
| II | premier rôle secondaire |
| III | branche SIN secondaire si rôle Péché |
| IV | second rôle secondaire |
| V | accès aux deux fonctions du rôle Combat principal |

Une journée disponible après la signature fait avancer le degré. L'escorte et la défense demandent la fonction correspondante. Combat et Péché donnent accès aux missions. Compagnie réduit la fatigue de 10 en fin de journée, sur soi pour Repos ou sur la personne disponible la plus fatiguée pour Soutien. La spécialisation Missions du Péché permet aussi une progression de degré sur mission réussie.

Un jour d'activité donne 2 XP et une mission réussie 4 XP, avec moitié au secondaire. La limite est de 10 XP par branche et par jour pour tout le domaine. Le bilan LUST indique la maîtrise à 100 XP. Les reçus utilisent le jour du monde ou l'identifiant de mission, le contrat et la branche. Une mission suspend l'activité du jour. Ces crédits sont indépendants des budgets de Souillure, PG et PS.
