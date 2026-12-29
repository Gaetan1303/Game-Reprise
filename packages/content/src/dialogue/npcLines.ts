/**
 * Répliques des PNJ : toute la prose de dialogue vit ici (comme pour LUST,
 * le moteur n'écrit aucune ligne en dur). Chaque PNJ a sa voix.
 *
 * Utilisation côté moteur (apps/api/src/game/dialogue/engine.ts) :
 *   pickNpcLine(npcId, 'greet', success, roll)  // roll ∈ [0, 1)
 *   pickServiceLine(npcId, 'rumor', roll)
 *
 * Les lignes sont écrites à la voix du PNJ, entre guillemets français.
 * Aucune scène explicite : le ton reste suggestif, les actes LUST gardent
 * leurs propres beats dans packages/lust.
 */
import type { NpcServiceId } from '../npcs.js';

export interface NpcVoice {
  /** Ligne d'ouverture quand le héros approche (remplace « Vous approchez… »). */
  readonly opening: readonly string[];
  readonly greet: { readonly success: readonly string[]; readonly fail: readonly string[] };
  readonly discuss: { readonly success: readonly string[]; readonly fail: readonly string[] };
  /** Réponses aux services (clé = NpcServiceId, voir npcs.ts). */
  readonly services?: Readonly<Partial<Record<NpcServiceId, readonly string[]>>>;
  readonly apologize?: { readonly success: readonly string[]; readonly fail: readonly string[] };
  readonly gift: { readonly success: readonly string[]; readonly fail: readonly string[] };
  readonly seduce: { readonly success: readonly string[]; readonly fail: readonly string[] };
  readonly privateMeeting?: { readonly success: readonly string[]; readonly fail: readonly string[] };
  readonly hypnotize?: { readonly success: readonly string[]; readonly fail: readonly string[] };
  readonly farewell: readonly string[];
}

export const NPC_VOICES: Readonly<Record<string, NpcVoice>> = Object.freeze({
  // ───────────────────────── GUILDE DES AVENTURIERS ─────────────────────────
  receptionist: {
    opening: [
      '« Bienvenue à la Guilde. Nom, rang, et objet de la visite — dans cet ordre, s’il vous plaît. »',
      'Derrière le comptoir, elle ne lève même pas la tête de son registre. « Une seconde. Je termine cette ligne. »',
      '« Encore vous ? Parfait, j’aime les clients qui reviennent. Surtout quand ils reviennent vivants. »',
    ],
    greet: {
      success: [
        '« Tiens, un visage connu ! Je vous ai gardé la bonne plume, celle qui ne bave pas. »',
        '« Bonjour ! Le tableau a bougé depuis hier, il y a du neuf pour vous. »',
      ],
      fail: [
        '« Bonjour. Prenez un ticket. Oui, il y a des tickets. Non, je ne sais pas pourquoi. »',
        'Elle vous adresse un sourire de façade sans quitter ses papiers des yeux.',
      ],
    },
    discuss: {
      success: [
        '« Entre nous, la paperasse, c’est ce qui sépare une guilde d’une bande de brigands avec des épées. »',
        '« Vous savez que Maître Harsk relit chaque contrat ? Chaque. Contrat. Je le plains et je l’admire. »',
        '« Un conseil gratuit : lisez les petites lignes. Elles ont fait plus de morts que les gobelins. »',
      ],
      fail: [
        '« Désolée, la file derrière vous commence à grogner. On reparle plus tard ? »',
        '« Je n’ai pas le temps pour la causette, j’ai trois contrats qui brûlent. »',
      ],
    },
    services: {
      quest: [
        '« Voilà. Votre nom est inscrit, le tableau est à vous. Ne signez rien d’autre sans me demander. »',
        '« Une mission pour vous… Ne faites pas cette tête, elle est presque sans danger. Presque. »',
        '« Je vous ai mis sur la liste. Si vous mourez, je raye. C’est l’avantage du crayon. »',
      ],
      rumor: [
        '« On dit que quelqu’un a vu des lueurs sous la Brèche-Sèche, la nuit dernière. Je ne dis rien, je répète. »',
        '« Une caravane est arrivée à moitié vide. Les marchands refusent de dire où est passé le reste. »',
        '« Les gardes du Heaume Gris se font discrets cette semaine. Quand ils se taisent, c’est qu’ils ont peur. »',
      ],
    },
    apologize: {
      success: ['« Allons, c’est oublié. Ma patience a des limites, mais elle a aussi une mémoire courte. »'],
      fail: ['« Je note vos excuses. Dans la colonne “à vérifier”. »'],
    },
    gift: {
      success: ['« Pour moi ? Vous savez que je ne peux pas accorder de faveurs… mais je peux accorder du temps. »'],
      fail: ['« C’est gentil, mais la Guilde interdit les pots-de-vin. Je le dis pour le registre. »'],
    },
    seduce: {
      success: [
        '« Vous êtes direct. Ça change des formulaires… Revenez après la fermeture, on verra. »',
        'Elle rougit, referme son registre et baisse la voix. « Pas ici, voyons. »',
      ],
      fail: [
        '« Charmant. Mais je suis au travail, et vous aussi, je l’espère. »',
        '« Dans une autre vie, peut-être. Aujourd’hui, j’ai des contrats. »',
      ],
    },
    privateMeeting: {
      success: ['« La réserve des archives est tranquille à cette heure. Cinq minutes, pas plus. »'],
      fail: ['« Pas pendant les heures d’ouverture. Et pas devant Maître Harsk. »'],
    },
    hypnotize: {
      success: ['Sa plume s’immobilise. « Oui… tout ce que vous voulez… Je note. » Son sourire se fait lointain.'],
      fail: ['« Pourquoi vous me fixez comme ça ? Vous avez quelque chose dans l’œil ? »'],
    },
    farewell: [
      '« Bonne chasse. Et rapportez les reçus. »',
      '« À bientôt ! Revenez entier, ça simplifie les rapports. »',
    ],
  },

  harsk: {
    opening: [
      'Maître Harsk croise les bras. « Vous avez l’air d’avoir une question. Ou un problème. C’est souvent la même chose. »',
      '« Je n’ai pas de temps à perdre. Mais vous allez quand même en prendre. Allez-y. »',
    ],
    greet: {
      success: ['« Vous tenez debout, c’est déjà ça. Bonjour. »'],
      fail: ['Il grogne et retourne à sa carte des Marches.'],
    },
    discuss: {
      success: [
        '« Trente ans de contrats. Les héros passent, les dettes restent. »',
        '« La Guilde ne juge pas les méthodes, seulement les résultats. Retenez-le. »',
      ],
      fail: ['« Pas maintenant. Une quête n’attend pas, et moi non plus. »'],
    },
    services: {
      quest: ['« J’ai un travail pour vous. Si vous échouez, ne revenez pas me le dire. Revenez avec une excuse valable. »'],
      rumor: ['« Les rumeurs ne sont pas mon rayon. Mais j’entends tout ce qui sort des contrats. Écoutez bien. »'],
    },
    gift: { success: ['« Hmpf. Garder ça… oui. Merci. »'], fail: ['« Je ne suis pas à vendre. Remballez ça. »'] },
    seduce: {
      success: ['Il tousse, détourne le regard. « Vous êtes gonflé. Je n’ai pas dit non. »'],
      fail: ['« Je pourrais être votre père. Ou votre chef. Dans les deux cas, non. »'],
    },
    farewell: ['« Allez. Et vivez. »'],
  },

  // ───────────────────────────────── TAVERNE ─────────────────────────────────
  taverniere: {
    opening: [
      'Elle essuie un verre avec un chiffon douteux. « Assieds-toi, mon grand. Ce que tu veux, je l’ai. Ou je trouve. »',
      '« Les clients, ça va, ça vient. Les bons, ça paie. Tu es lequel ? »',
      'La salle sent la bière chaude et le bois ciré. « Alors, qu’est-ce qui te fait pousser ma porte ? »',
    ],
    greet: {
      success: [
        '« Bonsoir, toi ! Ta chaise t’attend. Je l’ai défendue contre trois ivrognes. »',
        '« Ah, mon préféré ! Bière ou histoire ? »',
      ],
      fail: [
        '« Salut. Commande ou dégage la table, il y a du monde. »',
        'Elle te fait un signe du menton sans cesser de remplir ses chopes.',
      ],
    },
    discuss: {
      success: [
        '« La taverne, c’est comme le feu : il faut le nourrir, le surveiller, et ne jamais laisser un idiot s’en approcher. »',
        '« Joran m’aide à tenir les comptes et les portes. Sans lui, je finirais noyée sous la bière et les dettes. »',
        '« Je tiens ce comptoir depuis dix ans. J’ai entendu toutes les menteries de la ville. Les tiennes me plaisent. »',
        '« Tu sais ce que boivent les nobles quand ils croient que personne ne les voit ? De la piquette. Je les ai tous vus. »',
      ],
      fail: [
        '« Plus tard, mon cœur, la salle est pleine et ma patience est vide. »',
        '« Je n’ai que deux mains, et elles servent déjà à autre chose. »',
      ],
    },
    services: {
      serve: [
        '« Voilà, une pinte pour la route. Ne la renverse pas, c’est mon meilleur tonneau. »',
        '« Tiens, mange. Tu as une mine de héros qui oublie les repas. »',
        '« Une table près du feu, un verre plein, et on ne te dérange pas. Mon petit luxe pour les bons clients. »',
      ],
      manage: [
        '« Les charges ? Le bois, la bière, les réparations… Joran s’occupe des livraisons pendant que je gère le comptoir. »',
        '« Quand un client ne paie pas, je compte jusqu’à dix. Au-delà, je compte mes poings. »',
        '« Gérer une taverne, c’est savoir qui ment, qui paie, et qui revient. Les trois ne sont presque jamais la même personne. »',
      ],
    },
    apologize: {
      success: ['« Allez, c’est oublié. Une tournée pour sceller ça ? C’est toi qui offres. »'],
      fail: ['« Tes excuses valent ce que vaut ta bourse. Pour l’instant, pas grand-chose. »'],
    },
    gift: {
      success: [
        '« Pour moi ? Voyez-vous ça… Je vais te servir ton prochain verre sans eau, c’est promis. »',
        '« Tu sais parler aux femmes, toi. Ou alors tu as une dette. Dans les deux cas, j’accepte. »',
      ],
      fail: ['« Garde ça pour qui te le demandera. Moi, je ne vends pas mes sourires. »'],
    },
    seduce: {
      success: [
        'Elle te sert un verre en prenant son temps. « Tu as de l’audace. J’aime l’audace… quand elle paie bien. »',
        '« Reste jusqu’à la fermeture. On verra si tu tiens aussi bien que ce que tu racontes. Et si Joran se moque, je te le ferai savoir. »',
      ],
      fail: [
        '« Mon grand, j’ai éconduit des chevaliers. Toi, tu vas devoir faire mieux. »',
        '« Pas ce soir. Et sûrement pas devant les clients. »',
      ],
    },
    privateMeeting: {
      success: ['« L’arrière-salle est libre. Ferme la porte derrière toi, c’est un conseil de patronne. »'],
      fail: ['« Pas pendant le service. Reviens quand les chaises sont retournées sur les tables. »'],
    },
    hypnotize: {
      success: [
        'Son regard se perd dans la chope qu’elle essuie encore. « Oui… patron… » murmure-t-elle, la voix étrangement douce.',
      ],
      fail: ['« Tu me regardes comme un loup regarde un agneau. Tu m’as prise pour qui ? »'],
    },
    farewell: [
      '« Reviens vite, ton tabouret te regrettera. »',
      '« Prends soin de toi. Les morts ne paient pas leurs notes. »',
    ],
  },

  tsunade: {
    opening: [
      'Elle bat les cartes d’une main experte, sans te regarder. « Tu veux jouer, ou tu veux juste me regarder perdre ? »',
      '« Chut. Je suis en pleine série. Ne portez pas malheur. »',
    ],
    greet: {
      success: ['« Eh, un visage amical ! Assieds-toi, la chance tourne enfin. »'],
      fail: ['« Pas maintenant, j’ai la main. Enfin… j’avais. »'],
    },
    discuss: {
      success: [
        '« J’ai tout perdu une nuit de pluie. Je me suis dit que la suivante serait la bonne. Ça fait des mois. »',
        '« La dette, c’est comme un chat noir : il vous suit même quand vous changez de rue. »',
      ],
      fail: ['« Laisse. J’ai trop de choses à rattraper pour faire la causette. »'],
    },
    services: {
      'debt-quest': [
        '« Bon. Tu veux savoir combien ? Assieds-toi, ça va prendre un moment… et un verre. »',
        '« Je dois bien plus que ce que je gagne en dix ans. Si tu m’aides, je te revaudrai ça. D’une manière ou d’une autre. »',
      ],
    },
    gift: {
      success: ['« De l’or ? Pour moi ? Je ne te dois rien, hein… enfin, pas plus que d’habitude. »'],
      fail: ['« Je ne prends pas la charité. Je prends les paris. Nuance. »'],
    },
    seduce: {
      success: ['Elle sourit en coin. « Je mise un baiser contre ta bourse. Tu relèves ? »'],
      fail: ['« Je suis déjà assez endettée sans y ajouter les cœurs brisés. »'],
    },
    farewell: ['« Reviens me voir quand j’aurai gagné. Ce qui peut prendre un moment. »'],
  },

  marraine: {
    opening: [
      'Elle vous observe depuis l’ombre d’un salon clandestin, un cigare aux lèvres. « Alors, le héros. Tu es venu pour la dette de la petite, ou pour ton propre compte ? »',
      '« Les bas-fonds ont leurs règles. Et moi, je les écris. »',
    ],
    greet: {
      success: ['« Ah, le sauveur de Tsunade. Assieds-toi, le casino t’attend. »'],
      fail: ['« Je ne perds pas de temps avec les visiteurs de passage. »'],
    },
    discuss: {
      success: [
        '« Tsunade ? Une petite joueuse avec de grandes dettes. Mon cartel collectionne les âmes endettées, tu sais. »',
        '« Le contrat d’âme qui pèse sur elle ? C’est moi qui le tiens. Ce contrat, c’est mon pouvoir. »',
      ],
      fail: ['« Parle à mon ombre, elle écoutera plus volontiers que moi. »'],
    },
    services: {
      'debt-quest': [
        '« Tu veux parler de dettes ? Asseyons-nous. Les chiffres, c’est ma langue maternelle. »',
        '« La petite Tsunade me doit une fortune. Et moi, je collectionne ce que les autres doivent. »',
      ],
    },
    gift: {
      success: ['« De l’or ? Tu tries dans le bon panier, héros. »'],
      fail: ['« Je ne prends pas la charité. Je prends le pouvoir. »'],
    },
    seduce: {
      success: ['« Un baiser contre une dette ? Tu négocies comme un vrai joueur. »'],
      fail: ['« Je ne vends pas mon sourire. Je vends des destins. »'],
    },
    farewell: ['« Reviens quand tu auras décidé de quel côté de la dette tu es. »'],
  },

  ysolt: {
    opening: [
      '« Bienvenue au Boar’s Rest. Les lits sont propres, la soupe est chaude, les questions sont facultatives. »',
      'Elle ajuste son tablier. « Vous cherchez une chambre, ou des nouvelles de la route ? »',
    ],
    greet: {
      success: ['« Ah, vous revoilà ! La taverne a bonne mine quand vous passez. »'],
      fail: ['« Bonjour. Je suis occupée par les chambres et la soupe. »'],
    },
    discuss: {
      success: [
        '« Les voyageurs partent et reviennent. Moi, je garde les lits propres et les histoires au chaud. »',
        '« J’ai l’habitude d’attendre. Ça fait de moi une bonne aubergiste, et une bonne conteuse peut-être. »',
      ],
      fail: ['« Désolée, j’ai les chambres à changer avant la nuit. »'],
    },
    gift: {
      success: ['« Vous n’auriez pas dû… mais je ne vais pas faire la fine bouche. Merci. »'],
      fail: ['« Gardez vos cadeaux pour quelqu’un qui peut les accepter. »'],
    },
    seduce: {
      success: ['Elle hésite, la main sur la rampe. « Vous êtes charmant… mais je dois d’abord fermer les chambres. »'],
      fail: ['« Vous êtes poli. C’est pour ça que je ne vous gifle pas. Allez-vous-en. »'],
    },
    farewell: ['« Bonne route. La porte est toujours ouverte. »'],
  },

  joran: {
    opening: [
      'Il sent la mer et le goudron. « Ho, l’ami ! Assieds-toi, que je te raconte la tempête de l’an dernier. »',
    ],
    greet: {
      success: ['« Camarade ! Vingt ans de mer, et je me réjouis toujours de voir un visage de terre. »'],
      fail: ['Il hoche la tête, l’œil sur l’horizon, déjà ailleurs.'],
    },
    discuss: {
      success: [
        '« Ma femme tient la taverne et moi, je lui porte les livraisons. Elle dit que je pars trop. Elle a raison. »',
        '« Les marins ne mentent jamais. Ils embellissent, nuance. Et la chevalerie a toujours besoin de bras. »',
      ],
      fail: ['« Pas le temps, ça tire sur les amarres. »'],
    },
    gift: { success: ['« Un verre de rhum ! Voilà un ami. »'], fail: ['« Garde ça, compagnon. Je ne bois qu’avec ceux que je connais. »'] },
    seduce: {
      success: ['Il éclate de rire. « Moi ? Tu es fou. Mais ça fait plaisir. »'],
      fail: ['« Ma femme m’attend à la taverne. Et elle sait manier la poêle. »'],
    },
    farewell: ['« Bon vent, l’ami ! »'],
  },

  // ───────────────────────────── ÉGLISE DE L’AUBE BLANCHE ─────────────────────────────
  pretresse: {
    opening: [
      'Elle joint les mains dans la lumière des vitraux. « Que l’Aube vous trouve en paix, voyageur. »',
      '« Entrez, la porte ne se ferme jamais pour ceux qui doutent. »',
    ],
    greet: {
      success: ['« Bonjour, mon enfant. Votre pas est plus léger qu’hier. L’Aube vous réussit. »'],
      fail: ['Elle incline la tête, sereine mais distante. « Paix à vous. »'],
    },
    discuss: {
      success: [
        '« La foi n’est pas l’absence de doute. C’est la décision de marcher malgré lui. »',
        '« Les cendres de la Brèche ne s’éteignent jamais tout à fait. Nous veillons pour que personne ne les ranime. »',
        '« Chaque flamme du chœur porte le nom d’un disparu. Je les connais tous. »',
      ],
      fail: ['« Le temps de la prière approche. Revenez après l’office, voulez-vous ? »'],
    },
    services: {
      pray: [
        '« Fermez les yeux. Écoutez la lumière. Elle n’a pas besoin de mots… seulement de silence. »',
        'La flamme du chœur vacille, puis se redresse. Un calme étrange vous envahit.',
      ],
      purify: [
        '« Que l’Aube lave ce qui vous ronge. Ce qui a été lié sera délié. Ce qui a été souillé sera blanchi. »',
        'Elle trace le signe de l’Aube sur votre front. Le poids sur vos épaules s’allège.',
      ],
    },
    apologize: {
      success: ['« L’Aube pardonne à qui regrette. Moi aussi. Allez en paix. »'],
      fail: ['« Le pardon se mérite par des actes, non par des mots. »'],
    },
    gift: {
      success: ['« Pour l’église ? L’Aube vous bénira. Et moi aussi, discrètement. »'],
      fail: ['« Nous ne vendons pas nos bénédictions. Mais le tronc est là-bas, si le cœur vous en dit. »'],
    },
    seduce: {
      success: [
        'Elle rougit, saisit son pendentif. « Vous êtes… dangereux. L’Aube me pardonnera d’avoir hésité. »',
      ],
      fail: [
        '« Je suis liée par serment. Ne m’obligez pas à vous le rappeler. »',
        '« Ce lieu est sacré. Vos paroles y sont déplacées. »',
      ],
    },
    privateMeeting: {
      success: ['« La sacristie est vide. Entrez vite, avant que quelqu’un ne nous voie. »'],
      fail: ['« Pas ici. Pas ainsi. Quittez cette église avant que je ne sonne la garde. »'],
    },
    hypnotize: {
      success: ['Ses yeux se voilent de blanc. « Je suis votre servante… » La flamme du chœur vacille un instant.'],
      fail: ['Elle recule, le signe de l’Aube tracé dans l’air. « Un sortilège ? Ici ? Sortez ! »'],
    },
    farewell: ['« Que l’Aube vous guide, et que la nuit vous épargne. »'],
  },

  seraphine: {
    opening: [
      'La Haute Prêtresse vous toise, immobile, drapée de blanc. « Qui ose troubler le recueillement de l’Aube ? »',
      '« Approchez. L’Aube Blanche voit tout. Mais j’aime entendre ce que les hommes veulent bien dire. »',
    ],
    greet: {
      success: ['« Vous êtes revenu. L’Aube sait garder ses fidèles. Parlez. »'],
      fail: ['Elle incline à peine la tête. « Que voulez-vous ? »'],
    },
    discuss: {
      success: [
        '« Le pouvoir de l’Église repose sur une idée simple : il faut que quelqu’un décide ce qui est pur. »',
        '« J’ai vu des rois s’agenouiller. Ils pleurent tous de la même façon. »',
      ],
      fail: ['« Mon temps est compté, et le vôtre, vraisemblablement, aussi. Partez. »'],
    },
    apologize: { success: ['« Je vous accorde le pardon. Une fois. »'], fail: ['« Le pardon de l’Église n’est pas un dû. »'] },
    gift: { success: ['« Vous avez le sens de l’offrande. Utile. »'], fail: ['« Mon aumônier s’en occupera. Je ne touche pas l’or. »'] },
    seduce: {
      success: ['Un sourire fin. « Vous jouez avec le feu, enfant. Je sais l’éteindre. Ou l’attiser. »'],
      fail: ['« Un geste de plus, et c’est la Question qui vous répondra. »'],
    },
    hypnotize: {
      success: ['Les yeux de glace se troublent. « Je… écoute. Dites. » Un frisson de pouvoir passe dans la salle.'],
      fail: ['« Votre geass sent la fumée. Il fallait mieux vous préparer. » Elle ne cille même pas.'],
    },
    farewell: ['« Allez. L’Aube est patiente. Pas moi. »'],
  },

  liane: {
    opening: [
      'Elle essuie ses mains sur son tablier blanc. « Vous êtes blessé ? Asseyez-vous, je regarde. »',
      '« Ma porte est ouverte à tous. Même à ceux qui disent qu’ils n’ont besoin de rien. »',
    ],
    greet: {
      success: ['« Vous avez meilleure mine ! L’Aube veille sur vous, ou alors vous mangez mieux. »'],
      fail: ['« Bonjour. Pardon, j’ai un malade en attente. »'],
    },
    discuss: {
      success: [
        '« Guérir, ce n’est pas faire disparaître la douleur. C’est lui apprendre à rester à sa place. »',
        '« Les soldats viennent avec des plaies. Les nobles avec des caprices. Les enfants avec des rires. J’aime ces derniers. »',
      ],
      fail: ['« Pardon, je dois changer un pansement. On se reparle ? »'],
    },
    gift: { success: ['« Oh… c’est très gentil. Je m’en servirai pour les malades. »'], fail: ['« Je ne peux pas, vraiment. Mais merci. »'] },
    seduce: {
      success: ['Elle baisse les yeux, les joues roses. « Ce n’est pas très… sacré, ce que vous dites. Continuez. »'],
      fail: ['« Je guéris les corps, pas les cœurs qui jouent. Allez voir ailleurs. »'],
    },
    farewell: ['« Prenez soin de vous. Et revenez me voir avant d’être à l’agonie. »'],
  },

  anselme: {
    opening: [
      'Le confesseur baisse la voix. « Approchez, mon fils. Ici, les murs savent se taire. »',
    ],
    greet: {
      success: ['« Votre âme paraît plus claire ce matin. Un bon présage. »'],
      fail: ['Il joint les mains et ferme les yeux. « Paix. »'],
    },
    discuss: {
      success: [
        '« J’ai entendu les péchés de toute la ville. Les plus intéressants ne sont jamais ceux qu’on avoue. »',
        '« Le secret de la confession est sacré. Mais le silence aussi pèse, croyez-moi. »',
      ],
      fail: ['« La confession n’est pas une conversation, mon fils. Revenez avec quelque chose à avouer. »'],
    },
    gift: { success: ['« Béni soit votre geste. »'], fail: ['« Les dons se font au tronc, pas dans ma main. »'] },
    seduce: { success: ['Il tousse. « Des pensées étranges… Que l’Aube me pardonne. »'], fail: ['« Je prierai pour vous. Longuement. »'] },
    farewell: ['« Allez, et ne péchez que par nécessité. »'],
  },

  aldous: {
    opening: [
      'L’exorciste vous scrute, une fiole de sel à la main. « Pas de possession ici ? Bien. Parlons. »',
    ],
    greet: {
      success: ['« Vous n’avez rien d’infernal aujourd’hui. C’est un compliment. »'],
      fail: ['Il vous contourne en murmurant une litanie.'],
    },
    discuss: {
      success: [
        '« Les démons aiment les pièces sombres et les gens fatigués. Dormez, mangez, et priez si ça vous console. »',
        '« Un geass est un fil dans l’esprit. Je sais le couper. Mais personne ne remercie jamais le chirurgien. »',
      ],
      fail: ['« J’ai un rite à préparer. Revenez après l’aube. »'],
    },
    gift: { success: ['« Du sel ? Voilà qui est utile ! Merci. »'], fail: ['« Je ne prends rien d’un homme que je n’ai pas examiné. »'] },
    seduce: { success: ['« Hm. Pas aussi possédé que je le craignais. Plutôt… intéressant. »'], fail: ['« Un mot de plus et je vous asperge d’eau bénite. »'] },
    hypnotize: { success: ['Ses lèvres murmurent un exorcisme qui se délite. « …je ne… résiste… plus. »'], fail: ['Il trace un cercle de sel. « Pas sur moi, démon. »'] },
    farewell: ['« Gardez l’âme nette. »'],
  },

  sylas: {
    opening: ['Frère Sylas relève la tête de son parchemin, l’encre aux doigts. « Chut. Les archives dorment. »'],
    greet: {
      success: ['« Ah ! Un lecteur. Rare. Bonjour. »'],
      fail: ['Il retourne à son manuscrit sans un mot.'],
    },
    discuss: {
      success: [
        '« Les chroniques disent ce que les puissants veulent qu’on retienne. Les marges disent le reste. »',
        '« J’ai copié trois fois la même histoire. À chaque fois, la fin changeait. »',
      ],
      fail: ['« Je suis en plein dans une enluminure. Pardon. »'],
    },
    gift: { success: ['« De l’encre rare ! Vous me gâtez. »'], fail: ['« Je n’ai besoin de rien, sauf de silence. »'] },
    seduce: { success: ['Il rougit jusqu’aux oreilles. « Je… je n’ai pas de chapitre pour ça. »'], fail: ['« Je préfère les livres. Ils ne m’interrompent pas. »'] },
    farewell: ['« Revenez quand vous voulez lire. Ou vous taire. »'],
  },

  // ───────────────────────────── GARDE & COURONNE ─────────────────────────────
  kaede: {
    opening: [
      '« Halte. Identité, motif, destination. Et gardez les mains où je les vois. »',
      'Elle ne dépose pas la main de son pommeau. « La Porte est surveillée. Parlez. »',
    ],
    greet: {
      success: ['« Vous revoilà. Passez. Mais restez sage. »'],
      fail: ['« Circulez, rien à voir. »'],
    },
    discuss: {
      success: [
        '« La nuit, je compte les torches. S’il en manque une, quelqu’un est en train de passer. »',
        '« La Couronne me paie pour surveiller les entrées. L’Église me demande de surveiller les âmes. Je préfère les entrées. »',
      ],
      fail: ['« En service. On parlera plus tard. »'],
    },
    services: {
      'guard-duty': [
        '« Rondes à l’aube et au crépuscule. La Porte ferme à la tombée de la nuit. Ne soyez pas dehors. »',
        '« Le couvre-feu est strict. Ceux qui l’oublient dorment au poste, et ils ne sont pas contents le matin. »',
      ],
    },
    apologize: { success: ['« D’accord. Mais je vous surveille. »'], fail: ['« Un mot ne répare pas un ordre bafoué. »'] },
    gift: { success: ['« Ce n’est pas réglementaire… Je ferai semblant de ne rien avoir vu. »'], fail: ['« Une tentative de corruption ? Rangez ça. »'] },
    seduce: {
      success: ['Un souffle de rire lui échappe. « Vous croyez que ça marche sur moi ? … Peut-être un peu. »'],
      fail: ['« Insistez encore et je vous colle trois nuits au cachot. »'],
    },
    privateMeeting: { success: ['« Ma ronde finit à minuit. Je ne dis pas où je serai. »'], fail: ['« Pas en service. Jamais en service. »'] },
    hypnotize: { success: ['Sa main quitte son pommeau. « Ordres… oui… j’obéis. »'], fail: ['« Un sortilège ! Aux armes ! … Je plaisante. Mais ne recommencez pas. »'] },
    farewell: ['« Ne causez pas d’ennuis. »'],
  },

  olivier: {
    opening: ['« Vous êtes dans la zone des chevaliers. Soit vous avez une bonne raison, soit une mauvaise idée. »'],
    greet: {
      success: ['« Salut. Votre nom commence à circuler. Pas toujours en mal. »'],
      fail: ['Elle vous jauge d’un regard bref. « Poursuivez votre route. »'],
    },
    discuss: {
      success: [
        '« Un chevalier ne se bat pas pour la gloire. Il se bat parce que quelqu’un doit tenir la ligne. »',
        '« Les ordres viennent d’en haut. Les erreurs retombent toujours sur ceux d’en bas. »',
      ],
      fail: ['« Pas le temps. Une patrouille m’attend. »'],
    },
    services: {
      'knight-briefing': [
        '« Les mouvements de la semaine : renfort au nord, rondes doublées à la Brèche. Ne vous trompez pas de chemin. »',
        '« Consignes simples : pas d’épée dégainée en ville, pas de magie dans les rues. Le reste, c’est du bon sens. »',
      ],
    },
    gift: { success: ['« Hm. Utile. Merci. »'], fail: ['« Je ne prends pas de pots-de-vin. Remballez. »'] },
    seduce: { success: ['Elle esquisse un sourire. « Vous manquez de respect… avec talent. »'], fail: ['« Je suis votre supérieure, ou je pourrais l’être. Réfléchissez. »'] },
    farewell: ['« Gardez la tête haute. Et la garde aussi. »'],
  },

  brann: {
    opening: ['Le capitaine soupèse sa hallebarde. « Encore un aventurier ? Dites-moi ce que vous venez casser. »'],
    greet: {
      success: ['« Tiens, un des rares qui ne finit pas au cachot. Bonjour. »'],
      fail: ['Il grogne et vous tourne le dos.'],
    },
    discuss: {
      success: [
        '« Trente ans à la Porte. J’ai vu passer des rois, des brigands, et parfois c’étaient les mêmes. »',
        '« La garnison dort mal. Il y a quelque chose sous la Brèche, et personne n’ose y toucher. »',
      ],
      fail: ['« Je suis de garde. Déjà trop bavard. »'],
    },
    gift: { success: ['« De la bière ? Vous avez mes respects. »'], fail: ['« Rien n’achète un capitaine. »'] },
    seduce: { success: ['Il éclate de rire. « Gamin ! Vous avez du courage. »'], fail: ['« Je vais faire comme si je n’avais pas entendu. »'] },
    farewell: ['« Bonne marche. »'],
  },

  alderic: {
    opening: ['Le Seigneur vous reçoit assis, sans se lever. « Parlez, mais soyez bref. »'],
    greet: {
      success: ['« Vous êtes revenu. C’est bon signe pour un homme qui sert la Couronne. »'],
      fail: ['Il vous adresse un geste vague de la main. « Passez. »'],
    },
    discuss: {
      success: [
        '« Gouverner, c’est choisir qui l’on déçoit. Le reste est de la cérémonie. »',
        '« La Couronne est lointaine. Moi, je suis ici. Les gens l’oublient. »',
      ],
      fail: ['« J’ai des audiences. Revenez quand je serai moins occupé. »'],
    },
    gift: { success: ['« La Couronne vous en sera gré. Moi aussi. »'], fail: ['« Trop voyant. Reprenez. »'] },
    seduce: { success: ['« Audacieux. Je connais votre sorte. Continuez. »'], fail: ['« Gardes ! … Non, restez. J’ai changé d’avis. Mais ne recommencez pas. »'] },
    farewell: ['« Servez bien. »'],
  },

  selyne: {
    opening: ['Elle ajuste un pli de sa robe, une liasse de clefs au poignet. « Vous êtes attendu ? Non ? Alors soyez bref. »'],
    greet: {
      success: ['« Bonjour. Le seigneur est de bonne humeur, profitez-en. »'],
      fail: ['« Bonjour. Je suis occupée. »'],
    },
    discuss: {
      success: [
        '« Une maison se tient par ses intendants. Les seigneurs l’oublient volontiers. »',
        '« J’ai les clefs de chaque porte. Je sais donc qui entre, qui sort, et à quelle heure. »',
      ],
      fail: ['« Les comptes n’attendent pas. Plus tard. »'],
    },
    gift: { success: ['« C’est gentil… et poli. Merci. »'], fail: ['« Je ne peux rien accepter qui n’ait été déclaré. »'] },
    seduce: { success: ['Elle baisse la voix. « On pourrait nous entendre… Mais je ne ferme pas la porte. »'], fail: ['« Ma discrétion est mon métier. Votre indiscrétion, non. »'] },
    farewell: ['« La porte est par là. »'],
  },

  // ───────────────────────────── RUES, OMBRES, MAGIE ─────────────────────────────
  villageoise: {
    opening: [
      '« Oh, bonjour ! Vous venez d’où ? On ne voit pas souvent de nouveaux visages dans les Marches. »',
      'Elle porte un panier de pommes. « Vous m’aidez ? Il est plus lourd que ça en a l’air. »',
    ],
    greet: {
      success: ['« Salut, vous ! Content de vous voir. Il fait beau, non ? »'],
      fail: ['Elle sourit poliment et poursuit son chemin.'],
    },
    discuss: {
      success: [
        '« Moi, je connais tout le monde. Le boulanger fait le pain, sa femme fait les ragots. »',
        '« Hier, j’ai vu des lueurs au loin, du côté de la Brèche. Personne ne veut m’en parler. »',
        '« Mon frère dit que les aventuriers sont fous. Moi je dis qu’ils sont courageux. Ça revient au même. »',
      ],
      fail: ['« Désolée, je suis pressée, ma mère m’attend. »'],
    },
    services: {
      chat: [
        '« Vous savez, j’ai croisé une femme étrange près du puits hier. Elle parlait toute seule. »',
        '« Les marchands se plaignent des prix. Les nobles aussi. Les pauvres, eux, ne se plaignent pas, ils sont occupés à manger. »',
        '« Il paraît qu’un nouveau héros est arrivé en ville. J’espère qu’il est gentil. »',
      ],
    },
    apologize: { success: ['« Ce n’est rien, ça arrive. »'], fail: ['« Hmm… peut-être plus tard. »'] },
    gift: { success: ['« Pour moi ? Merci ! Vous êtes adorable. »'], fail: ['« Je ne peux pas, ma mère me gronderait. »'] },
    seduce: {
      success: ['Elle glousse, une mèche entre les doigts. « Vous êtes drôle. Continuez. »'],
      fail: ['« Oh, je suis déjà promise à quelqu’un du village. Désolée. »'],
    },
    privateMeeting: { success: ['« Derrière le moulin, à la tombée du jour. Ne dites rien à ma mère. »'], fail: ['« Pas ici, il y a du monde ! »'] },
    hypnotize: { success: ['Son panier lui échappe. « Oui… je viens avec vous… »'], fail: ['« Pourquoi vous me regardez comme ça ? Ça me fait peur. »'] },
    farewell: ['« À bientôt ! Dites bonjour de ma part à… à tout le monde ! »'],
  },

  ino: {
    opening: [
      'Dans l’ombre d’une ruelle, une voix douce : « Tu cherches quelque chose… ou quelqu’un ? »',
      '« Tu as l’air d’un homme qui paierait cher pour savoir. Tombe bien, je vends. »',
    ],
    greet: {
      success: ['« Tiens, tiens. Mon client préféré. Les murs t’aiment bien, on dirait. »'],
      fail: ['Elle te sourit sans te regarder. « Pas ce soir. »'],
    },
    discuss: {
      success: [
        '« Le Bas Quartier est un livre. Je suis la seule à savoir le lire en entier. »',
        '« Les nobles paient pour qu’on se taise. Les pauvres paient pour qu’on parle. Dans les deux cas, je gagne. »',
        '« Personne ne se méfie d’une femme qui sourit. C’est mon plus grand atout. »',
      ],
      fail: ['« Je n’ai rien à te dire. Aujourd’hui, du moins. »'],
    },
    services: {
      'sell-information': [
        '« Un nom, une cachette, un secret. Tout se vend. Voici ce que j’ai pour toi. »',
        '« Cher, mais vérifiable. Je ne vends pas de ragots, je vends des faits. »',
      ],
      espionage: [
        '« Mes yeux sont partout. Tes poursuivants vont chercher dans la mauvaise direction. »',
        '« Les gardes ont perdu ta trace. Comme par hasard. Tu me dois une faveur. »',
      ],
    },
    apologize: { success: ['« Les excuses ne coûtent rien. Voyons ce que tu comptes faire ensuite. »'], fail: ['« Je n’oublie rien. Retiens-le. »'] },
    gift: { success: ['« Un cadeau ? Tu cherches une alliée ou une complice ? »'], fail: ['« Je n’aime pas qu’on m’achète. Je préfère qu’on me paie. »'] },
    seduce: {
      success: ['Elle te glisse un doigt sous le menton. « Tu joues bien. Mais je joue mieux. »'],
      fail: ['« Je mélange rarement plaisir et affaires. Aujourd’hui n’est pas une exception. »'],
    },
    privateMeeting: { success: ['« Suis-moi. Les ruelles ont leurs recoins, et ils sont plus sûrs que ta chambre. »'], fail: ['« Pas ce soir. Et pas sans payer d’avance. »'] },
    hypnotize: { success: ['Son sourire s’efface. « Je… dis tout ce que tu veux savoir… »'], fail: ['« Un tour de passe-passe ? Joli. Mais je les connais tous. »'] },
    farewell: ['« Dispara… Je veux dire, bonne nuit. »'],
  },

  neela: {
    opening: ['Elle glisse hors d’un recoin d’ombre. « Chut. La Cité a des oreilles. Parle bas. »'],
    greet: {
      success: ['« Ah, c’est toi. Les ombres t’ont laissé passer. »'],
      fail: ['Elle te fait signe de te taire et disparaît.'],
    },
    discuss: {
      success: [
        '« Je guide ceux qui veulent passer sans être vus. Les murs de la Cité sont percés plus qu’on ne croit. »',
        '« Ne sors jamais deux nuits de suite par le même chemin. Les chats finissent par parler. »',
      ],
      fail: ['« Pas ici. Les ombres sont trop claires. »'],
    },
    gift: { success: ['« Un présent… Je m’en souviendrai. »'], fail: ['« Je ne vends pas mes chemins. Je les prête. »'] },
    seduce: { success: ['Elle sourit sous sa capuche. « Les ombres savent garder les secrets. »'], fail: ['« Je ne m’attache à personne. Surtout pas à toi. »'] },
    farewell: ['« Fonds-toi dans la nuit. »'],
  },

  olga: {
    opening: [
      'Entre des fioles qui fument, elle te dévisage. « Tu sens la magie, toi. Ou la bêtise. Parfois c’est pareil. »',
      '« Ferme la porte, tu laisses entrer le jour. Mes sorts n’aiment pas la lumière. »',
    ],
    greet: {
      success: ['« Tiens ! Le client qui n’a rien fait exploser. Bienvenue. »'],
      fail: ['« Touche à rien, regarde avec les yeux. »'],
    },
    discuss: {
      success: [
        '« La magie ne ment jamais. Les magiciens, si. Surtout sur leurs honoraires. »',
        '« Le marché noir, c’est un marché comme un autre. Sauf que les erreurs de dosage sont plus… définitives. »',
        '« Un sort mal lancé, c’est comme une épée mal affûtée : ça blesse surtout celui qui la tient. »',
      ],
      fail: ['« Je suis en pleine incantation. Ne parle pas, ça fait tourner la mixture. »'],
    },
    services: {
      'arcane-consultation': [
        '« Montre-moi les signes. Hmm… Ce n’est pas un sort commun. Voilà ce que j’en pense. »',
        '« Ton aura vibre bizarrement. Tu as touché à quelque chose qui ne voulait pas être touché. »',
      ],
      'black-market-spells': [
        '« Mon catalogue n’existe pas. Mais si tu es discret, je t’en lis un extrait. »',
        '« Sorts interdits, grimoires sans nom, pactes douteux. Les prix sont fermes, la morale optionnelle. »',
      ],
    },
    apologize: { success: ['« Oublié. Mais ne casse plus rien. »'], fail: ['« Tu as brisé une fiole précieuse. Je note. »'] },
    gift: { success: ['« Un ingrédient rare ! Voilà quelqu’un qui comprend mon art. »'], fail: ['« Je n’ai pas besoin de cadeaux. J’ai besoin de composants. »'] },
    seduce: { success: ['Elle te regarde par-dessus ses lunettes. « Je pourrais te transformer en grenouille. Mais ce serait dommage. »'], fail: ['« Les philtres d’amour, c’est moi qui les vends. Je n’en bois jamais. »'] },
    privateMeeting: { success: ['« Dans l’arrière-boutique, là où l’air est épais. Garde ta langue. »'], fail: ['« Pas ici. Mes fioles sont jalouses. »'] },
    hypnotize: { success: ['La fiole glisse de sa main. « Je… obéis… » Les vapeurs tournent autour d’elle.'], fail: ['« Une tentative d’emprise sur une sorcière ? Tu es très courageux. Ou très bête. »'] },
    farewell: ['« Ne reviens pas les mains vides, ni les poches pleines. »'],
  },

  // ───────────────────────────── BRÈCHE-SÈCHE ─────────────────────────────
  kael: {
    opening: ['« Tu arrives pile pour l’inventaire. Prends un crayon, ou tais-toi. »'],
    greet: {
      success: ['« Ah, te voilà. Le camp tient, grâce à moi. Et un peu à toi. »'],
      fail: ['Elle te jette un regard sec par-dessus ses listes. « Oui ? »'],
    },
    discuss: {
      success: [
        '« L’intendance, c’est ce qu’on ne remarque que quand ça manque. Je préfère qu’on m’oublie. »',
        '« Les murs de la Brèche-Sèche tiennent grâce aux petits gestes. Les miens. »',
      ],
      fail: ['« Les rations ne se comptent pas toutes seules. Plus tard. »'],
    },
    gift: { success: ['« Des provisions ! Tu viens de me sauver deux jours. »'], fail: ['« Je n’ai pas le droit. Le registre ne le permet pas. »'] },
    seduce: { success: ['« Tu veux que je note ça dans les inventaires ? … Je blague. »'], fail: ['« Je ne mélange pas le service et le reste. »'] },
    farewell: ['« Reviens avec des vivres. »'],
  },

  vaelen: {
    opening: ['Il fixe la carte, la voix grave. « J’ai connu tous les sièges de cette citadelle. Assieds-toi. »'],
    greet: {
      success: ['« Tu me rappelles quelqu’un. Un bon soldat, peut-être. »'],
      fail: ['Il hoche la tête, perdu dans ses souvenirs.'],
    },
    discuss: {
      success: [
        '« La Brèche-Sèche n’a jamais été prise. Elle a été abandonnée. Ce n’est pas pareil. »',
        '« J’ai vu des hommes tomber. J’ai retenu leurs noms. C’est la seule chose que je puisse faire. »',
      ],
      fail: ['« Les souvenirs ne se partagent pas à n’importe quelle heure. »'],
    },
    gift: { success: ['« Du vin… Ça faisait longtemps. Merci. »'], fail: ['« Je n’ai besoin de rien. J’ai tout ce qu’il faut : de la mémoire. »'] },
    seduce: { success: ['Il rit, sourd. « Cinquante ans de moins, et je t’aurais répondu autrement. »'], fail: ['« Garde tes sourires pour les jeunes. »'] },
    farewell: ['« Souviens-toi de ceux qui sont tombés. »'],
  },

  miri: {
    opening: ['Elle sort d’un amas de rouages, le front noir de graisse. « Oh ! Attention aux pièces, ça mord. »'],
    greet: {
      success: ['« Salut ! Tu tombes bien, j’ai un truc à te montrer. Il fait boum. Mais en bien. »'],
      fail: ['« Pas maintenant, j’ai un engrenage qui me regarde de travers. »'],
    },
    discuss: {
      success: [
        '« Les machines ne mentent pas : si ça casse, c’est qu’on les a mal comprises. »',
        '« J’ai bricolé une arbalète qui tire dans les coins. Ne me demande pas pourquoi. »',
      ],
      fail: ['« Une seconde… voilà. Non, c’est cassé. Reviens plus tard ! »'],
    },
    gift: { success: ['« Un ressort neuf ! Tu sais parler à une fille. »'], fail: ['« Rien d’intéressant dedans. Je prends les boulons, pas les rubans. »'] },
    seduce: { success: ['Elle essuie ses mains en rougissant. « Tu veux m’aider à… réparer quelque chose ? »'], fail: ['« Je préfère les rouages. Ils sont moins compliqués. »'] },
    farewell: ['« À plus ! Ne touche à rien ! »'],
  },
});

/** Pools génériques pour un PNJ sans fiche dédiée ou un tirage vide. */
export const GENERIC_VOICE: NpcVoice = Object.freeze({
  opening: ['Vous approchez. Le regard qui vous répond est prudent mais ouvert.'],
  greet: { success: ['« Bonjour. Content de vous revoir. »'], fail: ['Un signe de tête distrait, sans plus.'] },
  discuss: { success: ['« Volontiers. Ça fait du bien de parler. »'], fail: ['« Pas maintenant, désolé. »'] },
  apologize: { success: ['« Excuses acceptées. »'], fail: ['« Je ne peux pas encore vous pardonner. »'] },
  gift: { success: ['« Merci, c’est gentil. »'], fail: ['« Non merci, je préfère ne rien accepter. »'] },
  seduce: { success: ['Un sourire gêné, mais qui ne dit pas non.'], fail: ['« Vous vous méprenez. Arrêtez. »'] },
  privateMeeting: { success: ['« Retrouvons-nous à l’écart. »'], fail: ['« Je préfère rester ici. »'] },
  hypnotize: { success: ['Son regard se voile. « Je vous écoute… »'], fail: ['« Que faites-vous ? »'] },
  farewell: ['« À bientôt. »'],
});

export type NpcLineKind = 'opening' | 'greet' | 'discuss' | 'apologize' | 'gift' | 'seduce' | 'privateMeeting' | 'hypnotize' | 'farewell';

function pick(pool: readonly string[], roll: number): string {
  if (pool.length === 0) return '';
  const index = Math.min(pool.length - 1, Math.floor(Math.max(0, Math.min(0.999999, roll)) * pool.length));
  return pool[index] ?? '';
}

export function npcVoice(npcId: string): NpcVoice {
  return NPC_VOICES[npcId] ?? GENERIC_VOICE;
}

/** Ligne d'action sociale. `roll` ∈ [0, 1) (utiliser npcRoll du moteur). */
export function pickNpcLine(npcId: string, kind: NpcLineKind, success: boolean, roll: number): string {
  const voice = npcVoice(npcId);
  if (kind === 'opening' || kind === 'farewell') return pick(voice[kind], roll);
  const group = voice[kind] ?? GENERIC_VOICE[kind];
  if (group === undefined) return '';
  return pick(success ? group.success : group.fail, roll);
}

/** Ligne de service (quête, rumeur, prière, etc.). */
export function pickServiceLine(npcId: string, service: NpcServiceId, roll: number): string | undefined {
  const pool = npcVoice(npcId).services?.[service];
  return pool && pool.length > 0 ? pick(pool, roll) : undefined;
}
