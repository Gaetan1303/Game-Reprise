/**
 * Missions de la Guilde des aventuriers.
 *
 * Exports branchés dans le moteur :
 *  - `EXTRA_GUILD_CONTRACTS` : fusionné dans `GUILD_CONTRACTS` (worldMap.ts) ;
 *    world/activities.ts les accepte, les fait avancer sur place et les paie.
 *  - `PLANNED_GUILD_CONTRACTS` : affichés au tableau comme « À venir »
 *    (désactivés tant que leur lieu est verrouillé), jamais acceptables.
 *  - `GUILD_MISSION_TEXTS` : briefing / narration / conseil, lus par
 *    world/activities.ts (journal de ville) et world/dto.ts (journal de quêtes).
 *  - `GUILD_RANKS` : titre de rang affiché, prérequis des contrats, prochain palier.
 *
 * `renown` = rang requis (la remise d’un contrat donne +1 renommée).
 * `district` (optionnel) = quartier de la ville où l’action `survey` est possible.
 *
 * Ce module n’importe PAS worldMap.ts (qui l’importe) : les ids de lieux
 * ci-dessous sont dupliqués et vérifiés par guildMissions.test.ts.
 */
import { CITY, FERRY, STONE } from '../geography.js';

export const COMBAT_GUILD_CATEGORIES = Object.freeze([
  'Extermination',
  'Purge',
  'Chasse',
  'Traque',
] as const);

export interface GuildContractDef {
  readonly id: string;
  readonly category: string;
  readonly title: string;
  readonly objective: string;
  readonly action: string;
  readonly place: string;
  readonly minutes: number;
  readonly gold: bigint;
  readonly renown: number;
  readonly evidence?: string;
  /** Quartier de la ville requis pour l’action sur place (contrats `place: CITY`). */
  readonly district?: string;
  /**
   * Monstre du catalogue à capturer vivant pour résoudre le contrat (contrat de
   * capture). Présent, le contrat ne passe jamais « prêt » par consommation
   * du temps : seule la confirmation de capture valide le contrat.
   */
  readonly captureMonsterId?: string;
}

export interface GuildRank {
  readonly minRenown: number;
  readonly title: string;
}

export const GUILD_RANKS: readonly GuildRank[] = Object.freeze([
  { minRenown: 0, title: 'Aspirant' },
  { minRenown: 1, title: 'Éclaireur' },
  { minRenown: 3, title: 'Pisteur' },
  { minRenown: 6, title: 'Vétéran' },
  { minRenown: 10, title: 'Maître des Marches' },
]);

export function guildRankTitle(renown: number): string {
  let title = GUILD_RANKS[0]!.title;
  for (const rank of GUILD_RANKS) if (renown >= rank.minRenown) title = rank.title;
  return title;
}

/** Prochain palier de rang, ou `null` au rang maximal. */
export function nextGuildRank(renown: number): GuildRank | null {
  return GUILD_RANKS.find((rank) => rank.minRenown > renown) ?? null;
}

const COMPTOIR = 'comptoir-des-invoques';
const BETE = 'hameau-de-la-bete';

export const EXTRA_GUILD_CONTRACTS: readonly GuildContractDef[] = Object.freeze([
  // ───────────── Rang Aspirant (renommée 0) ─────────────
  { id: 'cave-de-la-taverne', category: 'Extermination', title: 'Gelée dans la cave',
    objective: 'Capturer vivante la gélée qui envahit la cave de la taverne.', action: 'Descendre dans la cave',
    place: CITY, minutes: 40, gold: 30n, renown: 0, evidence: 'Gelée de cave', district: 'tavern',
    captureMonsterId: 'slime' },
  { id: 'registre-egare', category: 'Enquête', title: 'Le registre égaré',
    objective: 'Retrouver dans les rues basses le registre volé à la Guilde.', action: 'Fouiller les ruelles',
    place: CITY, minutes: 45, gold: 35n, renown: 0, evidence: 'Registre de la Guilde', district: 'city-streets' },
  { id: 'pli-du-comptoir', category: 'Livraison', title: 'Un pli sous scellé',
    objective: 'Porter un pli scellé de la Guilde au Comptoir des Invoqués.', action: 'Remettre le pli au relais',
    place: COMPTOIR, minutes: 35, gold: 40n, renown: 0 },
  { id: 'herbes-ameres', category: 'Ressources', title: 'Les herbes amères',
    objective: 'Cueillir des herbes amères près du Hameau des Passeurs pour Sœur Liane.', action: 'Cueillir les herbes',
    place: FERRY, minutes: 40, gold: 40n, renown: 0, evidence: 'Herbes amères' },

  // ───────────── Rang Éclaireur (renommée 1) ─────────────
  { id: 'gobelins-du-bac', category: 'Extermination', title: 'Les pillards du bac',
    objective: 'Chasser les gobelins qui rançonnent les passeurs du hameau.', action: 'Tendre une embuscade',
    place: FERRY, minutes: 45, gold: 55n, renown: 1, evidence: 'Oreille de gobelin' },
  { id: 'sentinelle-fissuree', category: 'Reconnaissance', title: 'La sentinelle fissurée',
    objective: 'Examiner une sentinelle de pierre fissurée aux abords de Pierre-Muette.', action: 'Examiner la sentinelle',
    place: STONE, minutes: 40, gold: 65n, renown: 1, evidence: 'Éclat de sentinelle' },
  { id: 'sel-de-l-aube', category: 'Livraison', title: 'Le sel de l’Aube',
    objective: 'Livrer au Comptoir un coffret de sel consacré, à l’abri de l’humidité.', action: 'Livrer le coffret',
    place: COMPTOIR, minutes: 35, gold: 55n, renown: 1 },

  // ───────────── Rang Pisteur (renommée 3) ─────────────
  { id: 'toile-de-la-route', category: 'Extermination', title: 'La toile de la route',
    objective: 'Brûler la toile qui bloque la route du Comptoir et abattre ses tisseuses.', action: 'Brûler la toile',
    place: COMPTOIR, minutes: 50, gold: 80n, renown: 3, evidence: 'Soie de Tisseuse' },
  { id: 'mage-renegat', category: 'Traque', title: 'Le mage renégat',
    objective: 'Retrouver près du Hameau des Passeurs un mage de contrôle qui asservit des voyageurs.', action: 'Traquer le mage',
    place: FERRY, minutes: 55, gold: 95n, renown: 3, evidence: 'Grimoire calciné' },
  { id: 'ronde-de-nuit', category: 'Protection', title: 'La ronde de Kaede',
    objective: 'Renforcer la garde de nuit dans les rues basses, là où des gens disparaissent.', action: 'Patrouiller la nuit',
    place: CITY, minutes: 60, gold: 75n, renown: 3, district: 'city-streets' },

  // ───────────── Rang Vétéran (renommée 6) ─────────────
  { id: 'cultistes-sous-l-eglise', category: 'Purge', title: 'Le murmure sous l’Aube',
    objective: 'Descendre dans la crypte de l’église et en chasser un culte tentaculaire.', action: 'Purger la crypte',
    place: CITY, minutes: 60, gold: 130n, renown: 6, evidence: 'Sceau cultiste', district: 'church' },
  { id: 'convoi-disparu', category: 'Enquête', title: 'Le convoi disparu',
    objective: 'Découvrir ce qu’est devenu le convoi attendu au Hameau de la Bête.', action: 'Suivre les traces du convoi',
    place: BETE, minutes: 55, gold: 120n, renown: 6, evidence: 'Fanion du convoi' },
  { id: 'noble-au-bal', category: 'Chasse', title: 'Le noble qui ne vieillit pas',
    objective: 'Démasquer un incube qui se fait passer pour un noble dans le quartier des marchés.', action: 'Démasquer l’imposteur',
    place: CITY, minutes: 55, gold: 150n, renown: 6, evidence: 'Cachet d’incube', district: 'market' },

  // ───────────── Rang Maître des Marches (renommée 10) ─────────────
  { id: 'sentinelle-d-obsidienne', category: 'Extermination', title: 'L’obsidienne s’éveille',
    objective: 'Briser la sentinelle d’obsidienne qui garde la route de Pierre-Muette.', action: 'Briser la sentinelle',
    place: STONE, minutes: 70, gold: 200n, renown: 10, evidence: 'Cœur d’obsidienne' },
  { id: 'maitre-des-mages', category: 'Traque', title: 'Le Mage-Suzerain',
    objective: 'Mettre fin au règne du mage qui tient le Hameau de la Bête sous son sortilège.', action: 'Affronter le Mage-Suzerain',
    place: BETE, minutes: 80, gold: 250n, renown: 10, evidence: 'Sceptre du Mage-Suzerain' },
]);

/** Contrats prévus mais bloqués tant que la route n’est pas ouverte (worldMap `locked`). */
export const PLANNED_GUILD_CONTRACTS: readonly GuildContractDef[] = Object.freeze([
  { id: 'ruines-de-yozakura', category: 'Reconnaissance', title: 'Sous les cerisiers morts',
    objective: 'Cartographier l’entrée des ruines de Yozakura sans réveiller les Tisseurs d’Ombre.', action: 'Cartographier l’entrée',
    place: 'ruines-de-yozakura', minutes: 70, gold: 220n, renown: 10 },
  { id: 'val-putride', category: 'Ressources', title: 'L’air du Val-Putride',
    objective: 'Rapporter un flacon d’air contaminé du Val-Putride pour la Guilde et l’Église.', action: 'Prélever l’air vicié',
    place: 'val-putride', minutes: 60, gold: 210n, renown: 10, evidence: 'Flacon d’air vicié' },
  { id: 'crocs-brises', category: 'Diplomatie', title: 'Parler aux Crocs Brisés',
    objective: 'Négocier un passage sûr avec le clan du camp des Crocs Brisés.', action: 'Parlementer avec le clan',
    place: 'camp-des-crocs-brises', minutes: 75, gold: 240n, renown: 10 },
]);

export interface GuildMissionText {
  /** PNJ à l’origine de la mission (npcs.ts). */
  readonly giverId: string;
  /** Ce que dit la Réceptionniste ou le donneur à l’acceptation. */
  readonly briefing: readonly string[];
  /** Narration au moment de l’action sur place. */
  readonly onSurvey: string;
  /** Dialogue à la remise du rapport. */
  readonly onClaim: readonly string[];
  /** Petit conseil affiché dans le journal de quêtes. */
  readonly tip: string;
}

export const GUILD_MISSION_TEXTS: Readonly<Record<string, GuildMissionText>> = Object.freeze({
  // ───────────── Contrats de base (worldMap.ts) ─────────────
  'reconnaissance-des-passeurs': {
    giverId: 'receptionist',
    briefing: [
      '« Le Hameau des Passeurs relève les marques de passage. Rapportez-les telles quelles, sans les interpréter. »',
      '« Les Passeurs changent de code toutes les saisons. Ne devinez pas : relevez. »',
    ],
    onSurvey: 'Sur le bac, trois traits, un cercle, un trait barré. Vous relevez les marques une à une, sans en inventer une seule.',
    onClaim: [
      '« Trois traits, un cercle, un trait barré. Les Passeurs changent de code toutes les saisons. »',
      '« Bon travail. Vous êtes officiellement quelqu’un de fiable. »',
    ],
    tip: 'Un contrat simple pour apprendre la route du Hameau.',
  },
  'relais-des-invoques': {
    giverId: 'receptionist',
    briefing: [
      '« Vérifiez au Comptoir le registre du relais : quand passe le prochain convoi de voyageurs. »',
      '« Les Invoqués adorent les calendriers et détestent les dates. Bonne chance. »',
    ],
    onSurvey: 'Le gardien du relais feuillette son registre et vous montre la ligne : le prochain passage est dans deux jours, noté à l’encre fraîche.',
    onClaim: [
      '« Le registre du relais est à jour. Le prochain passage est dans deux jours. »',
      '« Vous avez gagné la sympathie du gardien, c’est rare. »',
    ],
    tip: 'Le registre du relais mentionne aussi les convois attendus.',
  },
  'echantillon-de-pierre-muette': {
    giverId: 'receptionist',
    briefing: [
      '« Maître Harsk veut un échantillon de la pierre qui borde la route de Pierre-Muette. »',
      '« Une pierre grise, granuleuse. Rapportez-la entière, pas en poussiere. »',
    ],
    onSurvey: 'Vous détachez un éclat gris, granuleux, veiné de rouge. Sous les doigts, la pierre est plus tiède qu’elle ne devrait l’être.',
    onClaim: [
      '« Granuleux, gris, et cette veine rouge… ce n’est pas de la pierre ordinaire. Maître Harsk va vouloir le voir. »',
      '« Et un conseil : ne dites à personne où vous l’avez prise. »',
    ],
    tip: 'La pierre se détache mieux avec un outil qu’avec les ongles.',
  },
  'temoignage-du-hameau': {
    giverId: 'receptionist',
    briefing: [
      '« Le Conclave attend un témoignage du Hameau de la Bête sur les passages des Marches. »',
      '« Le témoin parle beaucoup. Notez ce qui importe, laissez le reste. »',
    ],
    onSurvey: 'Au Hameau, le témoin raconte longuement, une chope à la main. Vous notez ce qui importe ; la dernière page tache déjà de bière.',
    onClaim: [
      '« Il y a des taches de bière sur la dernière page. Je comprends mieux le troisième paragraphe. »',
      '« Le témoin tenait à trinquer, alors. »',
    ],
    tip: 'Le témoin tient à trinquer. Prévoyez du temps.',
  },

  // ───────────── Contrats par rang (ci-dessous) ─────────────
  'cave-de-la-taverne': {
    giverId: 'taverniere',
    briefing: [
      '« La Tavernière a payé d’avance. Des gelées dans sa cave, et elles mangent les tonneaux. »',
      '« Rien de dangereux, soi-disant. Mais le dernier qui a dit ça avait perdu une botte. »',
    ],
    onSurvey: 'Les marches de la cave collent sous vos semelles. Dans le noir, quelque chose gargouille. Vous dégainez et frappez, deux fois, trois fois, jusqu’à ce que le silence revienne.',
    onClaim: [
      '« Ma cave sent le vinaigre, mais elle est à moi ! Tiens, pour la peine. »',
      '« La Tavernière vous offre une pinte. Je vous conseille d’accepter. »',
    ],
    tip: 'Prenez une lanterne : la cave est plus sombre qu’elle n’en a l’air.',
  },
  'registre-egare': {
    giverId: 'receptionist',
    briefing: [
      '« Quelqu’un a volé un registre. Pas n’importe lequel : celui des primes. Je préfère ne pas imaginer pourquoi. »',
      '« Cherchez dans les rues basses. Un voleur de papier laisse toujours des miettes. »',
    ],
    onSurvey: 'Dans une ruelle, un gamin tient un carnet comme un trésor. Vous le suivez de loin, jusqu’à une planque derrière les tonneaux. Le registre est là, intact, un peu gras.',
    onClaim: [
      '« Vous l’avez retrouvé ! J’ai failli devoir tout recopier. Merci, vraiment. »',
      '« Cette fois je mets un verrou. Promis. »',
    ],
    tip: 'Ino, dans les rues basses, voit tout ce qui y passe.',
  },
  'pli-du-comptoir': {
    giverId: 'receptionist',
    briefing: [
      '« Un pli à porter au Comptoir des Invoqués. Sceau intact, s’il vous plaît. Ne le lisez pas. »',
      '« Les routes sont calmes en ce moment. Je dis bien : en ce moment. »',
    ],
    onSurvey: 'Le relais est un bâtiment bas aux fenêtres closes. Le gardien examine le sceau, hoche la tête, et signe sans un mot.',
    onClaim: ['« Livré, signé, reçu. Voilà le travail propre que j’aime. »'],
    tip: 'Un contrat simple pour apprendre la route du Comptoir.',
  },
  'herbes-ameres': {
    giverId: 'liane',
    briefing: [
      '« Sœur Liane manque d’herbes amères pour ses cataplasmes. Elles poussent près du Hameau des Passeurs, au pied des vieux saules. »',
      '« Cueillez les tiges, pas les racines. Elle vous le rappellera, croyez-moi. »',
    ],
    onSurvey: 'Les saules pleurent sur la berge. Vous trouvez les herbes sous la vase, tiges pâles, odeur âcre. Vos doigts en gardent le goût pour la journée.',
    onClaim: [
      '« Parfait ! Vous avez cueilli les tiges ! L’Aube vous le rendra. »',
      '« Venez me voir si vous êtes blessé. Je vous soignerai en priorité. »',
    ],
    tip: 'Sœur Liane se souviendra de votre geste.',
  },
  'gobelins-du-bac': {
    giverId: 'receptionist',
    briefing: [
      '« Des gobelins rançonnent le bac du Hameau des Passeurs. Les passeurs paient, ou ils nagent. »',
      '« La Guilde veut qu’on leur apprenne la politesse. À l’épée. »',
    ],
    onSurvey: 'Embusqué derrière une barque retournée, vous attendez. Quand les gobelins sortent des roseaux, vous tombez sur eux. L’un s’enfuit. Les autres restent.',
    onClaim: [
      '« Des oreilles, très bien. C’est lugubre, mais c’est la preuve. »',
      '« Les passeurs vous remercient. Certains vous offriraient bien un repas. »',
    ],
    tip: 'Les gobelins s’approchent à la tombée du jour.',
  },
  'sentinelle-fissuree': {
    giverId: 'harsk',
    briefing: [
      '« Une sentinelle de pierre s’est fissurée près de Pierre-Muette. Elles ne se fissurent pas. Elles tombent ou elles tuent. »',
      '« Allez voir. Ne la touchez pas. Rapportez ce qu’elle laisse. »',
    ],
    onSurvey: 'La sentinelle est immobile, une lueur terne dans la fente de son flanc. Un éclat s’est détaché au sol. Vous le ramassez, retenant votre souffle.',
    onClaim: [
      '« Hm. Une pierre qui saigne de la lumière. Je n’aime pas ça. Vous avez bien fait. »',
      '« Je transmets au Heaume Gris. Gardez ça pour vous. »',
    ],
    tip: 'Pierre-Muette demande d’avoir reconnu la route.',
  },
  'sel-de-l-aube': {
    giverId: 'aldous',
    briefing: [
      '« Frère Aldous attend un coffret de sel consacré au Comptoir. Il l’a préparé, c’est à vous de le porter. »',
      '« Ne le laissez pas prendre l’eau. Le sel consacré, c’est comme la foi : ça se dissout. »',
    ],
    onSurvey: 'Le coffret est lourd et tiède. Au Comptoir, un invoqué l’ouvre d’un doigt, goûte un grain, et grimace. « Bon. »',
    onClaim: ['« Le sel est arrivé intact. Frère Aldous sera content. Il a de plus en plus besoin de rites. »'],
    tip: 'Frère Aldous parle volontiers du geass si on l’interroge.',
  },
  'toile-de-la-route': {
    giverId: 'harsk',
    briefing: [
      '« Une toile immense barre la route du Comptoir. Deux convois s’y sont perdus. »',
      '« Prenez de l’huile et du feu. Les araignées n’aiment que l’un des deux. »',
    ],
    onSurvey: 'La soie brille comme des fils de verre. Vous versez l’huile, jetez la torche. La toile hurle en brûlant. Des silhouettes noires se dérobent entre les troncs.',
    onClaim: [
      '« La route est libre. Les marchands vous doivent une tournée. »',
      '« Les Tisseuses reviendront. Mais pas cette semaine. »',
    ],
    tip: 'Le feu bat l’acier contre la soie.',
  },
  'mage-renegat': {
    giverId: 'olga',
    briefing: [
      '« Un mage de contrôle rôde près du hameau. Il prend les gens par le regard. Ensuite, ils font ce qu’il veut. »',
      '« Je vous donne un conseil, héros : ne le fixez jamais dans les yeux. »',
    ],
    onSurvey: 'Il vous attend dans une grange, un sourire poli aux lèvres. Il lève la main. Vous fermez les yeux et chargez à l’aveugle. Le grimoire tombe, noirci.',
    onClaim: [
      '« Ça sent le soufre et le désespoir. Je prends le grimoire, vous prenez l’or. Marché conclu. »',
      '« Si vous retrouvez d’autres de sa sorte, vous savez où me trouver. »',
    ],
    tip: 'Olga achète volontiers les reliques de magiciens.',
  },
  'ronde-de-nuit': {
    giverId: 'kaede',
    briefing: [
      '« Des gens disparaissent dans les rues basses, la nuit. Rien de prouvé. Je n’ai pas assez d’hommes. »',
      '« Faites la ronde. Jouez les passants. Et revenez avec ce que vous avez vu. »',
    ],
    onSurvey: 'Vous marchez dans la lumière rare des lanternes. Une porte claque, des pas se taisent. Vous suivez un bruit jusqu’à une cour vide. Une trace de pas traîne dans la boue, et se perd dans un puits.',
    onClaim: [
      '« Un puits ? Hm. Je vais envoyer deux hommes. Bon travail. »',
      '« Ne le répétez pas, mais je suis rassurée de vous savoir de notre côté. »',
    ],
    tip: 'Kaede garde les rapports. Ils comptent pour la Couronne.',
  },
  'cultistes-sous-l-eglise': {
    giverId: 'seraphine',
    briefing: [
      '« Des voix montent de la crypte, la nuit. Les prêtres refusent d’y descendre. Je ne peux pas me permettre d’avoir peur. »',
      '« Allez-y. Purifiez ce qui doit l’être. L’Aube vous en tiendra compte. »',
    ],
    onSurvey: 'Les marches s’enfoncent. Au bas, des silhouettes chantent à genoux, des tentacules d’ombre grimpent sur les murs. Vous brandissez la lame, et la crypte se tait peu à peu.',
    onClaim: [
      '« Vous avez nettoyé la crypte. L’Aube est reconnaissante. L’Église aussi. »',
      '« Les cultistes disaient qu’une chose les appelait d’en dessous. Nous veillerons. »',
    ],
    tip: 'Frère Aldous peut bénir vos armes avant la descente.',
  },
  'convoi-disparu': {
    giverId: 'harsk',
    briefing: [
      '« Un convoi de la Guilde n’est jamais arrivé au Hameau de la Bête. Quatre charrettes, douze hommes. »',
      '« Je veux savoir qui a fait ça. Et pourquoi. Ramenez des preuves, pas des hypothèses. »',
    ],
    onSurvey: 'Les traces de roues s’arrêtent net au milieu de la route. Plus loin, un fanion déchiré, et des empreintes qui ne sont pas humaines. Vous suivez, le cœur lourd.',
    onClaim: [
      '« Des empreintes de bête… et un fanion. Merci. Je préviens le Conclave. »',
      '« J’aurais préféré une autre réponse. Mais elle est là. »',
    ],
    tip: 'Le Hameau de la Bête exige d’avoir reconnu la route.',
  },
  'noble-au-bal': {
    giverId: 'ino',
    briefing: [
      '« Un noble qui séduit toutes les dames du quartier et ne vieillit jamais, ça vous évoque quelque chose ? »',
      '« Je vends l’info, vous faites le sale boulot. Et ce soir, il est de sortie. »',
    ],
    onSurvey: 'Sous la lumière des lustres, son sourire est trop parfait. Vous vous glissez derrière lui. Le miroir ne le reflète pas. Vous croisez son regard, puis la lame.',
    onClaim: [
      '« Je savais que vous étiez doué. Voilà votre paie, et un renseignement en prime. »',
      '« Le cachet que vous avez pris ? Ne le montrez pas à l’Église. »',
    ],
    tip: 'Ino paie plus cher pour des preuves que pour des mots.',
  },
  'sentinelle-d-obsidienne': {
    giverId: 'brann',
    briefing: [
      '« Une sentinelle d’obsidienne bloque la route de Pierre-Muette. Elle ne bouge pas, elle attend. Elle tue ceux qui approchent. »',
      '« Il faut la briser. Si vous réussissez, la Couronne vous devra une faveur. »',
    ],
    onSurvey: 'Elle se lève dans un grondement de roche. Votre lame rebondit, jette des étincelles. Vous attaquez la fissure, encore et encore, jusqu’à ce que le cœur éclate en éclats noirs.',
    onClaim: [
      '« Elle est tombée ? Vous êtes plus fou et plus fort que je ne pensais. »',
      '« Voilà de quoi payer un banquet. Et une plaque à la Porte. »',
    ],
    tip: 'Mieux vaut avoir un soigneur et des fioles de mana.',
  },
  'maitre-des-mages': {
    giverId: 'alderic',
    briefing: [
      '« Le Hameau de la Bête est tenu par un mage. Il se fait appeler Suzerain. Les gens obéissent comme des bêtes. »',
      '« La Couronne ne peut pas intervenir sans guerre. Vous, vous n’êtes pas la Couronne. »',
    ],
    onSurvey: 'Il vous attend sur une estrade, entouré de villageois au regard vide. Le sceptre brille. Vous tranchez le fil de ses incantations, un geste à la fois, jusqu’à ce que le sceptre se brise.',
    onClaim: [
      '« Le Hameau est libre. Il se souviendra de votre nom. »',
      '« Le sceptre n’appartient à personne. À moi, peut-être. Je vous remercie d’avoir pensé à moi. »',
    ],
    tip: 'Le dernier contrat de la Guilde. Les suivants dépendront de vous.',
  },
});

export function missionBriefing(contractId: string, roll: number): string {
  const pool = GUILD_MISSION_TEXTS[contractId]?.briefing ?? [];
  if (pool.length === 0) return '';
  return pool[Math.min(pool.length - 1, Math.floor(Math.max(0, Math.min(0.999999, roll)) * pool.length))] ?? '';
}
