/**
 * Remise des contrats à la Réceptionniste de la Guilde : de vraies
 * conversations, pas une simple ligne de log.
 *
 * Une remise = cadre (accueil selon la familiarité) + scène du contrat
 * + éventuellement un palier de rang + choix du héros + adieu.
 *
 *   const scene = buildTurnIn(contractId, { handedIn, renownBefore, renownAfter, nearClosing, gold, evidence }, roll);
 *   scene.lines   → à pousser dans l’historique (appendLine) avec le bon locuteur
 *   scene.choices → options proposées au héros (effets de relation légers)
 *
 * Locuteurs : 'receptionist' → nom du PNJ, 'you' → le héros, 'narration' → narration.
 * Variables dans les textes : {gold} {evidence} {title} {rank}.
 * Ton : professionnel, ironique, de plus en plus chaleureux avec le temps.
 * Rien d’explicite : le flirt reste léger et optionnel.
 */
import { guildRankTitle } from './guildMissions.js';

export type TurnInSpeaker = 'receptionist' | 'you' | 'narration';

export interface TurnInLine {
  readonly speaker: TurnInSpeaker;
  readonly text: string;
}

export interface TurnInChoice {
  readonly id: string;
  readonly label: string;
  /** Deltas de relation avec la Réceptionniste (stats de CityRelationshipStat). */
  readonly effects: { readonly trust?: number; readonly affinity?: number; readonly knowledge?: number };
  readonly lines: readonly TurnInLine[];
}

export interface TurnInScene {
  readonly lines: readonly TurnInLine[];
  readonly choices: readonly TurnInChoice[];
  /** Adieux : joués APRÈS le choix du héros, jamais pendant la scène. */
  readonly farewell: readonly TurnInLine[];
}

export interface TurnInContext {
  /** Nombre de contrats déjà remis AVANT celui-ci. */
  readonly handedIn: number;
  readonly renownBefore: number;
  readonly renownAfter: number;
  /** La Guilde ferme bientôt (guildClose dans worldMap). */
  readonly nearClosing: boolean;
  readonly gold: bigint | number;
  readonly evidence?: string;
  readonly title?: string;
}

const R = (text: string): TurnInLine => ({ speaker: 'receptionist', text });
const Y = (text: string): TurnInLine => ({ speaker: 'you', text });
const N = (text: string): TurnInLine => ({ speaker: 'narration', text });

type Tier = 'formal' | 'familiar' | 'friendly';
const tierOf = (handedIn: number): Tier => (handedIn < 3 ? 'formal' : handedIn < 7 ? 'familiar' : 'friendly');

// ───────────────────────────── Cadre : accueil et adieux ─────────────────────────────

const WELCOME: Readonly<Record<Tier, readonly TurnInLine[][]>> = {
  formal: [
    [R('« Au suivant. Nom, contrat, état de santé. Dans cet ordre. »'), Y('« Je viens remettre un rapport. »'), R('« Parfait. Posez-le là. Ne touchez pas au tampon. »')],
    [N('Elle ne lève pas les yeux de son registre.'), R('« Un instant. … Voilà. Vous disiez ? »')],
  ],
  familiar: [
    [R('« Tiens, vous revenez en un seul morceau. Je commence à vous faire confiance. »'), Y('« Ça devient une habitude. »'), R('« C’est rare, une bonne habitude. Montrez ce que vous avez. »')],
    [R('« J’ai gardé votre dossier sur le dessus de la pile. Ne le dites à personne. »')],
  ],
  friendly: [
    [R('« Ah, mon aventurier préféré ! Ne me dites rien, je veux deviner. »'), Y('« Allez-y. »'), R('« Fatigué, boueux, content de vous. Je gagne ? »')],
    [R('« Vous voilà ! J’avais déjà préparé le tampon. J’ai de l’avance sur vous, pour une fois. »')],
  ],
};

const FAREWELL: Readonly<Record<Tier, readonly TurnInLine[]>> = {
  formal: [R('« Le prochain contrat est au tableau. Bonne journée. »')],
  familiar: [R('« Reposez-vous. Et revenez quand vous voulez, mon registre vous attend. »')],
  friendly: [R('« Prenez soin de vous, vous êtes l’un de mes meilleurs dossiers. Et mon seul ami qui fasse des exploits. »')],
};

const CLOSING_TIME: readonly TurnInLine[] = [
  R('« Dépêchez-vous, la Guilde ferme dans un instant. Je tamponne vite, mais je n’aime pas qu’on m’y oblige. »'),
  Y('« Je suis là, je suis là. »'),
  R('« Bien. Voilà. Pas de rature, c’est un miracle. »'),
];

// ───────────────────────────── Paliers de rang ─────────────────────────────

const RANK_UP: Readonly<Record<string, readonly TurnInLine[]>> = {
  'Éclaireur': [
    R('« Attendez. Votre renommée vient de franchir un seuil. »'),
    R('« Rang Éclaireur. Les contrats de reconnaissance et d’extermination légère s’ouvrent à vous. »'),
    Y('« C’est tout ? »'),
    R('« C’est déjà beaucoup. Le dernier qui s’est plaint de ça a fini sur le tableau des disparus. »'),
  ],
  'Pisteur': [
    R('« Rang Pisteur. Je dois vous remettre la plaque de bronze, c’est la règle. »'),
    N('Elle sort une plaque ternie d’un tiroir et la frotte sur sa manche.'),
    R('« Elle sent le vieux tiroir, mais elle est authentique. Les marchands la reconnaissent et baissent leurs prix. Un peu. »'),
  ],
  'Vétéran': [
    R('« Rang Vétéran. Je dois vous prévenir, à partir de là, les contrats ne pardonnent plus. »'),
    Y('« Les précédents pardonnaient ? »'),
    R('« Un peu. Disons qu’ils laissaient la possibilité de revenir. Maintenant, on peut ne pas revenir. »'),
    R('« Maître Harsk voudra vous voir. Il fait toujours ça pour les Vétérans. »'),
  ],
  'Maître des Marches': [
    N('Elle se lève de sa chaise, ce qu’elle ne fait jamais.'),
    R('« Maître des Marches. Je n’ai écrit ce titre que deux fois en dix ans. »'),
    R('« La Guilde vous doit plus que de l’or. Je ne sais pas encore quoi. Mais je le sais. »'),
    Y('« Vous êtes émue. »'),
    R('« Je suis consciente. Nuance. Asseyez-vous avant que je ne dise des bêtises. »'),
  ],
};

// ───────────────────────────── Choix communs ─────────────────────────────

const COMMON_CHOICES: readonly TurnInChoice[] = [
  {
    id: 'ask-rumor',
    label: 'Demander s’il y a des rumeurs',
    effects: { knowledge: 5 },
    lines: [
      Y('« Du nouveau en ville ? »'),
      R('« Toujours. Mais je ne dis rien gratuitement. … Bon, un petit. Quelqu’un a vu des lumières sous la Brèche-Sèche, cette nuit. »'),
    ],
  },
  {
    id: 'joke',
    label: 'Plaisanter sur la paperasse',
    effects: { affinity: 5 },
    lines: [
      Y('« Votre registre a plus de pages que mes cicatrices. »'),
      R('« Et il ne guérit pas tout seul. Mais je vous le prête, si vous voulez le lire en rentrant. »'),
      N('Elle a presque souri.'),
    ],
  },
  {
    id: 'flirt',
    label: 'Lui faire un compliment',
    effects: { affinity: 8 },
    lines: [
      Y('« Votre écriture est magnifique. Et vous aussi, pour être honnête. »'),
      R('« … Je note “compliment reçu” dans la colonne divers. »'),
      R('« Ne le répétez pas à Maître Harsk, il croirait que j’ai le temps pour ces choses-là. »'),
    ],
  },
  {
    id: 'business',
    label: 'Rester professionnel',
    effects: { trust: 5 },
    lines: [
      Y('« Rien d’autre. Merci pour votre travail. »'),
      R('« Voilà un aventurier qui sait qu’un bon dossier vaut mieux qu’un bon mot. Merci. »'),
    ],
  },
];

// ───────────────────────────── Scènes de contrats ─────────────────────────────

interface ContractScene {
  readonly lines: readonly TurnInLine[];
  /** Choix propre au contrat (en plus des choix communs). */
  readonly choice?: TurnInChoice;
}

const SCENES: Readonly<Record<string, ContractScene>> = {
  // ── Contrats d’origine ──
  'reconnaissance-des-passeurs': {
    lines: [
      Y('« J’ai relevé les marques au Hameau des Passeurs. »'),
      R('« Voyons… Trois traits, un cercle, un trait barré. Les Passeurs changent de code toutes les saisons. »'),
      R('« Bon travail. {gold} or, et un tampon. Vous êtes officiellement quelqu’un de fiable. »'),
    ],
  },
  'relais-des-invoques': {
    lines: [
      Y('« Le registre du relais est à jour. Le prochain passage est dans deux jours. »'),
      R('« Les Invoqués adorent les calendriers et détestent les dates. Vous avez réussi à leur en tirer une. »'),
      R('« {gold} or. Vous avez gagné la sympathie du gardien, c’est rare. »'),
    ],
  },
  'echantillon-de-pierre-muette': {
    lines: [
      Y('« Voici l’échantillon : {evidence}. »'),
      N('Elle le tourne sous la lampe, plisse les yeux.'),
      R('« Granuleux, gris, et cette veine rouge… ce n’est pas de la pierre ordinaire. Maître Harsk va vouloir le voir. »'),
      R('« {gold} or. Et un conseil : ne dites à personne où vous l’avez prise. »'),
    ],
  },
  'temoignage-du-hameau': {
    lines: [
      Y('« J’ai le témoignage du Conclave, tel que demandé. »'),
      R('« Il y a des taches de bière sur la dernière page. »'),
      Y('« Le témoin tenait à trinquer. »'),
      R('« Je comprends mieux le troisième paragraphe. {gold} or. Et de la patience pour déchiffrer. »'),
    ],
  },

  // ── Rang Aspirant ──
  'cave-de-la-taverne': {
    lines: [
      Y('« La cave est nettoyée. Voici la gelée : {evidence}. »'),
      R('« Elle n’est pas très appétissante, mais elle suffira. »'),
      R('« La Tavernière m’a dit qu’elle a retrouvé trois tonneaux qu’elle croyait perdus. Elle vous aime bien. »'),
      R('« {gold} or de la Guilde. Elle a ajouté une pinte pour vous, je vous la signale. »'),
    ],
    choice: {
      id: 'ask-smell',
      label: 'Se plaindre de l’odeur',
      effects: { affinity: 3 },
      lines: [
        Y('« Je sens le vinaigre depuis ce matin. »'),
        R('« La gelée a cet effet. Prenez un bain. Je vous recommande de prendre de l’eau chaude. »'),
      ],
    },
  },
  'registre-egare': {
    lines: [
      Y('« Le registre des primes. Un peu gras, mais complet. »'),
      N('Elle le serre contre elle un instant, puis se reprend.'),
      R('« Merci. Vous n’avez pas idée du temps que j’aurais passé à recopier. Le voleur ? »'),
      Y('« Un gamin qui voulait un livre à lui. J’ai laissé filer. »'),
      R('« … Je ne l’ai pas entendu. {gold} or, rapport accepté. »'),
    ],
    choice: {
      id: 'spare-kid',
      label: 'Plaider pour le gamin',
      effects: { trust: 6 },
      lines: [
        Y('« Il n’a rien volé d’autre. Il ne savait peut-être pas lire. »'),
        R('« Alors qu’il vienne ici. La Guilde a besoin de commissionnaires, et moi d’un assistant. »'),
      ],
    },
  },
  'pli-du-comptoir': {
    lines: [
      Y('« Pli livré au Comptoir. Reçu signé. »'),
      R('« Intact, le sceau, et l’accusé de réception tamponné. C’est du travail propre. »'),
      R('« {gold} or. J’ai l’impression que vous êtes le premier à ne pas l’avoir ouvert. Bravo. »'),
    ],
    choice: {
      id: 'ask-pli',
      label: 'Demander ce qu’il contenait',
      effects: { knowledge: 4 },
      lines: [
        Y('« Je suis curieux. »'),
        R('« C’est une très mauvaise qualité pour un livreur. … Un inventaire de rations pour la Brèche-Sèche, rien de plus. Voilà, vous êtes content ? »'),
      ],
    },
  },
  'herbes-ameres': {
    lines: [
      Y('« Les herbes amères pour Sœur Liane. Tiges coupées, pas arrachées. »'),
      R('« Elle aurait été vexée si vous aviez fait autrement. Elle vérifie, vous savez. »'),
      R('« Je les lui fais porter tout de suite. {gold} or pour vous. Et elle a dit que si vous êtes blessé, vous passez devant. »'),
    ],
    choice: {
      id: 'ask-liane',
      label: 'Demander des nouvelles de Liane',
      effects: { affinity: 4 },
      lines: [
        Y('« Elle va bien ? »'),
        R('« Fatiguée. Elle soigne trop de monde pour une seule paire de mains. Vous pourriez l’aider. »'),
      ],
    },
  },

  // ── Rang Éclaireur ──
  'gobelins-du-bac': {
    lines: [
      Y('« Les gobelins ne rançonneront plus le bac. »'),
      N('Elle regarde le sac que vous posez sur le comptoir.'),
      R('« Des oreilles. Vous auriez pu les mettre dans un sachet. »'),
      Y('« Je n’y ai pas pensé. »'),
      R('« Évidemment. {gold} or, et un seau d’eau pour le comptoir. »'),
    ],
    choice: {
      id: 'gobelin-escape',
      label: 'Avouer qu’un gobelin s’est enfui',
      effects: { trust: 8 },
      lines: [
        Y('« Il y en a un qui s’est échappé. Je préfère vous le dire. »'),
        R('« Merci. J’aime l’honnêteté, même quand elle est incomplète. Je préviens le hameau. Un éclaireur prudent vaut deux téméraires. »'),
      ],
    },
  },
  'sentinelle-fissuree': {
    lines: [
      Y('« J’ai examiné la sentinelle. Voici l’éclat : {evidence}. »'),
      R('« Ne l’approchez pas de la lampe. Elle réagit à la lumière. Vous l’avez porté combien de temps ? »'),
      Y('« Une demi-journée. »'),
      R('« … Vous allez bien ? Vous n’avez pas de visions ? Pas de voix ? »'),
      Y('« Seulement la vôtre. »'),
      R('« C’est drôle. Cinq cents mots plus tard, je suis moins convaincue. {gold} or. Maître Harsk vous attend. »'),
    ],
    choice: {
      id: 'sentinel-worry',
      label: 'Demander si c’est grave',
      effects: { knowledge: 6 },
      lines: [
        Y('« C’est dangereux, cette pierre ? »'),
        R('« Si elle se fissure, c’est qu’elle manque de quelque chose. Ou qu’elle attend quelqu’un. Je préfère ne pas conclure. »'),
      ],
    },
  },
  'sel-de-l-aube': {
    lines: [
      Y('« Le sel est arrivé au Comptoir, sec comme demandé. »'),
      R('« Frère Aldous va être soulagé. Il m’a envoyé trois messagers, un par jour, pour savoir où il en était. »'),
      R('« {gold} or. Et un mot de sa part : “Que l’Aube vous préserve des rites ratés.” Ça sonne comme un compliment. »'),
    ],
    choice: {
      id: 'ask-aldous',
      label: 'Demander pourquoi il a besoin de sel',
      effects: { knowledge: 5 },
      lines: [
        Y('« Il fait quoi, de tout ce sel ? »'),
        R('« Il trace des cercles. Il en met sous les portes. Je crois qu’il a peur de ce qu’il a déjà exorcisé. »'),
      ],
    },
  },

  // ── Rang Pisteur ──
  'toile-de-la-route': {
    lines: [
      Y('« La route du Comptoir est dégagée. La toile a brûlé. »'),
      R('« Vous sentez la fumée et la soie. Ça ne part pas avant trois jours, je vous préviens. »'),
      Y('« J’ai ramené de la soie : {evidence}. »'),
      R('« Oh. Les marchands paient cher pour ça. Gardez-en un peu pour vous. {gold} or, et un bain. »'),
    ],
    choice: {
      id: 'spider-queen',
      label: 'Évoquer la reine des araignées',
      effects: { knowledge: 7 },
      lines: [
        Y('« Il y avait une plus grosse que les autres. Elle s’est enfuie dans les bois. »'),
        R('« Une reine, probablement. Elles reviennent toujours. Je note. La Guilde enverra quelqu’un plus tard. »'),
      ],
    },
  },
  'mage-renegat': {
    lines: [
      Y('« Le mage ne vous causera plus d’ennuis. J’ai rapporté son grimoire : {evidence}. »'),
      N('Elle recule d’un pas devant le livre noirci.'),
      R('« Je ne vais pas le toucher. Olga le fera. Elle a l’estomac pour ça. »'),
      R('« Vous avez fermé les yeux ? »'),
      Y('« Dès qu’il a levé la main. »'),
      R('« Bonne réaction. Vous êtes encore vivant et vous le saurez toujours : ne fixez jamais un mage. {gold} or. »'),
    ],
    choice: {
      id: 'mage-victims',
      label: 'Demander ce que deviennent ses victimes',
      effects: { trust: 6 },
      lines: [
        Y('« Les gens qu’il contrôlait… ils vont retrouver leurs esprits ? »'),
        R('« Certains. L’Église s’en occupe. Les autres… je ne sais pas. Merci de poser la question. Peu de gens le font. »'),
      ],
    },
  },
  'ronde-de-nuit': {
    lines: [
      Y('« J’ai fait la ronde. Rien dans les rues, mais une piste dans un puits. »'),
      R('« Kaede m’a prévenue : elle voulait que vous le fassiez, personne d’autre. »'),
      R('« Elle a envoyé deux hommes au puits ce matin. Ils ont trouvé quelque chose de pas très joli. »'),
      R('« {gold} or. Et une note de Kaede : “Merci. Dormez. Ne dites à personne que j’ai dit merci.” »'),
    ],
    choice: {
      id: 'kaede-note',
      label: 'Demander ce qu’ils ont trouvé',
      effects: { knowledge: 6 },
      lines: [
        Y('« Qu’est-ce qu’ils ont trouvé, dans ce puits ? »'),
        R('« Des vêtements, des pièces, une chaîne. Pas de corps. Je préfère ne pas imaginer pourquoi. »'),
      ],
    },
  },

  // ── Rang Vétéran ──
  'cultistes-sous-l-eglise': {
    lines: [
      Y('« La crypte est purgée. Voici leur sceau : {evidence}. »'),
      R('« Je l’emballe dans du lin avant de le porter à Mère Séraphine. Je préfère qu’il ne touche pas mes doigts. »'),
      R('« Vous êtes pâle. Assise là, je vous apporte un verre d’eau. »'),
      N('Elle vous tend un gobelet. Vos mains tremblent un peu.'),
      R('« Vous avez vu des choses. Je ne vous les ferai pas répéter. {gold} or. L’Église vous doit beaucoup. »'),
    ],
    choice: {
      id: 'crypt-call',
      label: 'Raconter ce que disaient les cultistes',
      effects: { trust: 8, knowledge: 6 },
      lines: [
        Y('« Ils parlaient d’une chose qui les appelait d’en dessous. »'),
        R('« … Je transmets à Séraphine, et à Maître Harsk. Ne le répétez à personne d’autre. Merci de me l’avoir dit. »'),
      ],
    },
  },
  'convoi-disparu': {
    lines: [
      Y('« Je n’ai pas retrouvé les hommes. Seulement ceci : {evidence}. »'),
      N('Elle prend le fanion déchiré et le lisse sur le comptoir, sans rien dire pendant un moment.'),
      R('« C’était le convoi de Brann. Mon cousin y était. »'),
      Y('« Je suis désolé. »'),
      R('« Non. Vous avez fait ce que personne d’autre ne pouvait. Vous m’avez rendu une certitude. C’est… plus que ce que j’espérais. »'),
      R('« {gold} or. Je transmettrai à Maître Harsk. Allez vous reposer. »'),
    ],
    choice: {
      id: 'convoy-comfort',
      label: 'Lui dire que vous resterez un instant',
      effects: { trust: 12, affinity: 10 },
      lines: [
        Y('« Je reste un peu, si vous voulez. »'),
        R('« … Oui. Juste un peu. »'),
        N('Vous restez en silence. Dehors, la nuit tombe sur la Guilde.'),
      ],
    },
  },
  'noble-au-bal': {
    lines: [
      Y('« Le noble n’était pas un noble. Voici son cachet : {evidence}. »'),
      R('« Un incube. Alors c’était donc ça. Trois dames de la ville ne sortent plus de chez elles. »'),
      R('« Vous êtes sûr que vous n’avez pas… succombé ? »'),
      Y('« Je suis là, entier. »'),
      R('« Entier de corps, peut-être. Je regarde vos yeux. … Ils vont. {gold} or. Ino m’a dit qu’elle vous devait un service. »'),
    ],
    choice: {
      id: 'incubus-tease',
      label: 'Plaisanter sur le charme de l’incube',
      effects: { affinity: 6 },
      lines: [
        Y('« Il était plutôt charmant, pour un démon. »'),
        R('« Les démons le sont toujours. C’est leur métier. Heureusement que vous, vous avez le charme d’un contrat bien rempli. »'),
      ],
    },
  },

  // ── Rang Maître des Marches ──
  'sentinelle-d-obsidienne': {
    lines: [
      Y('« La sentinelle d’obsidienne est tombée. Voici son cœur : {evidence}. »'),
      N('Elle fait glisser le cœur noir dans un coffret doublé de plomb.'),
      R('« Brann m’a dit qu’il l’avait vue se lever la veille. Il pensait que personne ne reviendrait. »'),
      R('« Vous êtes revenu. Et avec ça. … Je ne sais pas si je dois m’asseoir ou vous embrasser la main. »'),
      Y('« Asseyez-vous. »'),
      R('« Alors je m’assieds. {gold} or. Et une plaque à la Porte, comme promis. »'),
    ],
    choice: {
      id: 'obsidian-price',
      label: 'Avouer que c’était plus dur que prévu',
      effects: { trust: 10 },
      lines: [
        Y('« J’ai failli ne pas m’en sortir. »'),
        R('« Je sais. Je l’ai lu dans la façon dont vous êtes entré. Merci de me le dire. Personne ne l’avoue jamais. »'),
      ],
    },
  },
  'maitre-des-mages': {
    lines: [
      Y('« Le Hameau de la Bête est libre. Le Mage-Suzerain est mort. »'),
      N('Elle se lève de sa chaise, les mains à plat sur le comptoir.'),
      R('« Libre. Les villageois reviennent de chez eux. L’un d’eux est déjà arrivé en ville pour vous remercier. Il est dans la salle d’attente depuis l’aube. »'),
      R('« Le sceptre. {evidence}. Je ne sais pas si je dois y toucher. »'),
      Y('« Ne le touchez pas. Donnez-le à la Couronne. »'),
      R('« C’est ce que je vais faire. {gold} or, et ce que la Guilde ne peut pas payer : ma gratitude. »'),
    ],
    choice: {
      id: 'final-thanks',
      label: 'Lui dire que ce n’est pas fini',
      effects: { trust: 12, affinity: 8 },
      lines: [
        Y('« Il y aura d’autres contrats. »'),
        R('« Oui. Et vous les prendrez. Moi, je tiendrai le comptoir. C’est notre accord, à ma façon. »'),
        N('Elle vous tend la main. Pour une fois, elle ne tient pas de plume.'),
      ],
    },
  },
};

const GENERIC_SCENE: ContractScene = {
  lines: [
    Y('« Mission accomplie. Voici mon rapport. »'),
    R('« Je regarde… Tout est en règle. {gold} or. Bon travail. »'),
  ],
};

// ───────────────────────────── Assemblage ─────────────────────────────

function pick<T>(pool: readonly T[], roll: number): T | undefined {
  if (pool.length === 0) return undefined;
  return pool[Math.min(pool.length - 1, Math.floor(Math.max(0, Math.min(0.999999, roll)) * pool.length))];
}

function fill(line: TurnInLine, ctx: TurnInContext): TurnInLine {
  const rank = guildRankTitle(ctx.renownAfter);
  return {
    speaker: line.speaker,
    text: line.text
      .replaceAll('{gold}', String(ctx.gold))
      .replaceAll('{evidence}', ctx.evidence ?? 'la preuve')
      .replaceAll('{title}', ctx.title ?? 'le contrat')
      .replaceAll('{rank}', rank),
  };
}

/** Construit la conversation de remise d’un contrat à la Réceptionniste. */
export function buildTurnIn(contractId: string, ctx: TurnInContext, roll: number): TurnInScene {
  const tier = tierOf(ctx.handedIn);
  const scene = SCENES[contractId] ?? GENERIC_SCENE;
  const rankBefore = guildRankTitle(ctx.renownBefore);
  const rankAfter = guildRankTitle(ctx.renownAfter);

  const lines: TurnInLine[] = [];
  if (ctx.nearClosing) lines.push(...CLOSING_TIME);
  else lines.push(...(pick(WELCOME[tier], roll) ?? []));
  lines.push(...scene.lines);
  if (rankAfter !== rankBefore) lines.push(...(RANK_UP[rankAfter] ?? []));

  const choices = [...(scene.choice ? [scene.choice] : []), ...COMMON_CHOICES].map((choice) => ({
    ...choice,
    lines: choice.lines.map((line) => fill(line, ctx)),
  }));
  return { lines: lines.map((line) => fill(line, ctx)), choices, farewell: FAREWELL[tier].map((line) => fill(line, ctx)) };
}

/** Marqueurs de locuteur → nom affichable dans l’historique. */
export function turnInSpeakerName(speaker: TurnInSpeaker, receptionistName: string, heroName: string): string {
  return speaker === 'receptionist' ? receptionistName : speaker === 'you' ? heroName : 'narration';
}
