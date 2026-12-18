/**
 * Events spawned by player actions (diplomatie, infiltration, donjon, corruption, autre)
 * and gated by the corruption phase of the city.
 *
 * Phases (see `corruptionPhaseOf` in the domain):
 *   0 · la ville vit tranquillement, aucun effet sur l’état de la ville
 *   1 · début de corruption : les gens enquêtent, commettent de mauvaises actions, s’éloignent de leur foi
 *   2 · corruption intermédiaire : les gens exécutent les actions initiées par les graines et le Péché du héros
 *   3 · chute : la ville est sous l’emprise du héros
 */

import { CORRUPTION_TAINT } from '../corruptionSins.js';
import type { CityEventDef } from './events.js';

export const ACTION_EVENT_DEFINITIONS: readonly CityEventDef[] = Object.freeze<CityEventDef[]>([
  // --- Diplomatie (audience avec une faction) --------------------------------------------
  {
    id: 'dip-questions-curieuses',
    category: 'action',
    origin: 'diplomacy',
    phases: [1],
    title: 'Un émissaire trop curieux',
    text: 'Pendant l’audience, un émissaire pose des questions qui ne concernent pas la faction : vos horaires, vos visiteurs, l’état de vos finances.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'answer-carefully',
        label: 'Répondre avec prudence',
        outcome: 'Vos réponses sont polies et creuses. Il repart sans rien de précis.',
        effects: [{ type: 'log', message: 'Vous esquivez les questions d’un émissaire curieux.' }],
      },
      {
        id: 'feed-doubt',
        label: 'Laisser entendre qu’il y a quelque chose à cacher',
        outcome: 'Son regard change. Il ira poser ses questions ailleurs.',
        effects: [
          { type: 'chaos', deltaBp: 150 },
          { type: 'infamy', delta: 2 },
          { type: 'taint', sinId: 'pride', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Votre silence nourrit les soupçons de l’émissaire.' },
        ],
      },
    ],
  },
  {
    id: 'dip-foi-vacillante',
    category: 'action',
    origin: 'diplomacy',
    phases: [1, 2],
    title: 'Un prêtre qui doute',
    text: 'Un desservant de la faction vous prend à part. Il avoue que ses prières restent sans réponse depuis quelque temps.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'nurture-doubt',
        label: 'Nourrir son doute',
        outcome: 'Il ne dit rien, mais il ne regarde plus l’autel de la même façon.',
        effects: [
          { type: 'chaos', deltaBp: 200 },
          { type: 'infamy', delta: 2 },
          { type: 'taint', sinId: 'pride', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Vous creusez la foi d’un desservant.' },
        ],
      },
      {
        id: 'comfort',
        label: 'Le rassurer',
        outcome: 'Il vous remercie et retourne à ses devoirs.',
        effects: [
          { type: 'chaos', deltaBp: -100 },
          { type: 'log', message: 'Vous raffermissez un prêtre hésitant.' },
        ],
      },
    ],
  },
  {
    id: 'dip-delegation-acquise',
    category: 'action',
    origin: 'diplomacy',
    phases: [2],
    minActiveSeeds: 1,
    title: 'Une délégation à votre service',
    text: 'Les notables que vous recevez n’attendent plus rien de vous : ils demandent quels ordres vous souhaitez voir exécutés.',
    weight: 12,
    unique: false,
    choices: [
      {
        id: 'order-sabotage',
        label: 'Ordonner un sabotage discret',
        outcome: 'Ils s’inclinent. Quelque chose cédera cette semaine.',
        effects: [
          { type: 'chaos', deltaBp: 300 },
          { type: 'infamy', delta: 4 },
          { type: 'taint', sinId: 'wrath', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Des notables acquis préparent un sabotage en votre nom.' },
        ],
      },
      {
        id: 'demand-tribute',
        label: 'Exiger un tribut',
        outcome: 'La bourse arrive avant la fin de l’audience.',
        effects: [
          { type: 'gold', amount: 40n },
          { type: 'infamy', delta: 3 },
          { type: 'taint', sinId: 'greed', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Une délégation vous verse un tribut.' },
        ],
      },
      {
        id: 'stay-discreet',
        label: 'Leur demander de rester discrets',
        outcome: 'Ils obéissent, déçus, mais ils obéissent.',
        effects: [
          { type: 'infamy', delta: -2 },
          { type: 'log', message: 'Vous freinez le zèle de vos partisans.' },
        ],
      },
    ],
  },
  {
    id: 'dip-serment-du-conseil',
    category: 'action',
    origin: 'diplomacy',
    phases: [3],
    title: 'Le conseil vous prête serment',
    text: 'Les derniers notables qui hésitaient s’agenouillent, un par un. Plus personne ne cherche à vous cacher quoi que ce soit.',
    weight: 10,
    unique: true,
    choices: [
      {
        id: 'accept-oath',
        label: 'Accepter leur serment',
        outcome: 'La salle se vide dans un silence soumis.',
        effects: [
          { type: 'gold', amount: 50n },
          { type: 'log', message: 'Le conseil de la ville vous prête serment.' },
        ],
      },
    ],
  },

  // --- Infiltration ----------------------------------------------------------------------
  {
    id: 'inf-routines-paisibles',
    category: 'action',
    origin: 'infiltration',
    phases: [0],
    title: 'Une ville sans histoire',
    text: 'Vos informateurs ne rapportent rien d’anormal : les marchands marchandent, les fidèles prient, les gardes s’ennuient.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'note-routines',
        label: 'Noter leurs habitudes',
        outcome: 'Un carnet de plus. Il servira peut-être.',
        effects: [{ type: 'log', message: 'Vous consignez les routines de la ville.' }],
      },
    ],
  },
  {
    id: 'inf-enqueteur',
    category: 'action',
    origin: 'infiltration',
    phases: [1, 2],
    title: 'Quelqu’un enquête sur vous',
    text: 'Un habitant vous suit depuis le dernier carrefour. Il prend des notes, sans trop chercher à s’en cacher.',
    weight: 12,
    unique: false,
    choices: [
      {
        id: 'shake-off',
        label: 'Le semer dans les ruelles',
        outcome: 'Il perd votre trace au troisième détour.',
        effects: [
          { type: 'infamy', delta: 1 },
          { type: 'log', message: 'Vous semez un enquêteur.' },
        ],
      },
      {
        id: 'intimidate',
        label: 'L’intimider',
        outcome: 'Il ne parlera pas, mais il racontera à tout le monde qu’il a eu peur.',
        effects: [
          { type: 'chaos', deltaBp: 200 },
          { type: 'infamy', delta: 5 },
          { type: 'taint', sinId: 'wrath', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Vous intimidez un enquêteur ; la peur se propage.' },
        ],
      },
      {
        id: 'ignore',
        label: 'Faire comme si de rien n’était',
        outcome: 'Il note tout. Votre indifférence aussi.',
        effects: [
          { type: 'infamy', delta: 3 },
          { type: 'log', message: 'Un habitant consigne vos allées et venues.' },
        ],
      },
    ],
  },
  {
    id: 'inf-complices-zeles',
    category: 'action',
    origin: 'infiltration',
    phases: [2],
    minActiveSeeds: 1,
    title: 'Des complices un peu trop zélés',
    text: 'Vos contacts ont déjà agi avant votre arrivée : une rumeur lancée, une serrure forcée, un témoin qui ne parlera plus.',
    weight: 12,
    unique: false,
    choices: [
      {
        id: 'encourage',
        label: 'Les encourager',
        outcome: 'Vous leur laissez de quoi continuer.',
        effects: [
          { type: 'gold', amount: -15n },
          { type: 'chaos', deltaBp: 300 },
          { type: 'taint', sinId: 'wrath', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Vous financez le zèle de vos complices.' },
        ],
      },
      {
        id: 'take-loot',
        label: 'Prendre votre part',
        outcome: 'Ils vous tendent la bourse sans discuter.',
        effects: [
          { type: 'gold', amount: 25n },
          { type: 'infamy', delta: 3 },
          { type: 'taint', sinId: 'greed', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Vos complices vous reversent leur butin.' },
        ],
      },
    ],
  },
  {
    id: 'inf-archives-ouvertes',
    category: 'action',
    origin: 'infiltration',
    phases: [3],
    title: 'Des archives grandes ouvertes',
    text: 'Personne ne garde plus les registres de la ville. Les clés sont dans les serrures, et les gardes détournent les yeux.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'take-materials',
        label: 'Faire emporter ce qui a de la valeur',
        outcome: 'Des charrettes quittent la ville avant le soir.',
        effects: [
          { type: 'materials', amount: 2 },
          { type: 'gold', amount: 30n },
          { type: 'taint', sinId: 'greed', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Vous videz les entrepôts d’une ville soumise.' },
        ],
      },
    ],
  },

  // --- Corruption (pose d’une graine) ----------------------------------------------------
  {
    id: 'cor-premier-murmure',
    category: 'action',
    origin: 'corruption',
    phases: [0],
    title: 'Le premier murmure',
    text: 'En quittant l’endroit où vous avez enterré la graine, vous entendez un enfant fredonner un air que personne ne lui a appris.',
    weight: 10,
    unique: true,
    choices: [
      {
        id: 'listen',
        label: 'Écouter jusqu’au bout',
        outcome: 'La mélodie reste dans votre tête jusqu’à la nuit.',
        effects: [
          { type: 'chaos', deltaBp: 100 },
          { type: 'log', message: 'La graine murmure déjà par la bouche d’un enfant.' },
        ],
      },
      {
        id: 'walk-away',
        label: 'Vous éloigner',
        outcome: 'Le chant s’éteint derrière vous.',
        effects: [{ type: 'log', message: 'Vous quittez les lieux sans vous retourner.' }],
      },
    ],
  },
  {
    id: 'cor-temoin',
    category: 'action',
    origin: 'corruption',
    phases: [1, 2],
    title: 'Un témoin',
    text: 'Un habitant a vu vos mains pleines de terre. Il ne dit rien pour l’instant, mais il ne s’en va pas.',
    weight: 12,
    unique: false,
    choices: [
      {
        id: 'bribe',
        label: 'Acheter son silence (20 Gold)',
        outcome: 'La pièce disparaît dans sa manche.',
        effects: [
          { type: 'gold', amount: -20n },
          { type: 'log', message: 'Vous achetez le silence d’un témoin.' },
        ],
      },
      {
        id: 'threaten',
        label: 'Le menacer',
        outcome: 'Il pâlit, recule, et la rue entière le verra courir.',
        effects: [
          { type: 'chaos', deltaBp: 200 },
          { type: 'infamy', delta: 5 },
          { type: 'taint', sinId: 'wrath', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Vous menacez un témoin ; la rue l’a vu.' },
        ],
      },
      {
        id: 'let-go',
        label: 'Le laisser partir',
        outcome: 'Il s’éloigne en se retournant deux fois.',
        effects: [
          { type: 'infamy', delta: 3 },
          { type: 'log', message: 'Un témoin s’éloigne avec ce qu’il a vu.' },
        ],
      },
    ],
  },
  {
    id: 'cor-graine-nourrie',
    category: 'action',
    origin: 'corruption',
    phases: [2],
    minActiveSeeds: 2,
    title: 'Des mains qui arrosent la graine',
    text: 'Des habitants ont pris l’initiative de veiller sur ce que vous avez planté. Ils ne savent pas ce que c’est, ils savent seulement que cela doit grandir.',
    weight: 12,
    unique: false,
    choices: [
      {
        id: 'encourage',
        label: 'Les encourager',
        outcome: 'Ils redoublent de dévotion, sans demander pourquoi.',
        effects: [
          { type: 'chaos', deltaBp: 400 },
          { type: 'infamy', delta: 3 },
          { type: 'taint', sinId: 'pride', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Des habitants nourrissent votre graine de leur propre initiative.' },
        ],
      },
      {
        id: 'hold-back',
        label: 'Les freiner',
        outcome: 'Ils obéissent, mais vous sentez qu’ils attendront.',
        effects: [
          { type: 'chaos', deltaBp: -200 },
          { type: 'log', message: 'Vous ralentissez le zèle de vos fidèles.' },
        ],
      },
    ],
  },

  // --- Donjon ----------------------------------------------------------------------------
  {
    id: 'dun-rumeurs',
    category: 'action',
    origin: 'dungeon',
    phases: [1, 2],
    title: 'Des rumeurs sur votre donjon',
    text: 'En ville, on parle de lumières anormales et de cris la nuit. Les récits grossissent de jour en jour.',
    weight: 12,
    unique: false,
    choices: [
      {
        id: 'silence',
        label: 'Étouffer les rumeurs (15 Gold)',
        outcome: 'Quelques pièces bien placées, et la conversation change de sujet.',
        effects: [
          { type: 'gold', amount: -15n },
          { type: 'infamy', delta: -3 },
          { type: 'log', message: 'Vous étouffez les rumeurs sur votre donjon.' },
        ],
      },
      {
        id: 'let-spread',
        label: 'Les laisser courir',
        outcome: 'La peur est une publicité comme une autre.',
        effects: [
          { type: 'chaos', deltaBp: 150 },
          { type: 'infamy', delta: 2 },
          { type: 'taint', sinId: 'pride', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Les rumeurs sur votre donjon se répandent.' },
        ],
      },
    ],
  },
  {
    id: 'dun-pelerins-corrompus',
    category: 'action',
    origin: 'dungeon',
    phases: [2, 3],
    title: 'Des pèlerins à votre porte',
    text: 'Après la nuit, des habitants se tiennent devant l’entrée du donjon. Ils ne viennent pas se plaindre : ils viennent offrir.',
    weight: 12,
    unique: false,
    choices: [
      {
        id: 'accept-offerings',
        label: 'Accepter leurs offrandes',
        outcome: 'Ils déposent leur offrande et attendent, sans un mot.',
        effects: [
          { type: 'materials', amount: 3 },
          { type: 'gold', amount: 20n },
          { type: 'taint', sinId: 'greed', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Des habitants déposent des offrandes à votre porte.' },
        ],
      },
      {
        id: 'send-away',
        label: 'Les renvoyer',
        outcome: 'Ils s’éloignent à regret.',
        effects: [{ type: 'log', message: 'Vous renvoyez des pèlerins venus vous offrir leurs biens.' }],
      },
    ],
  },

  // --- Autre (voyage, monde) -------------------------------------------------------------
  {
    id: 'oth-voyageur-change',
    category: 'action',
    origin: 'other',
    phases: [1, 2, 3],
    title: 'Un voyageur qui a changé',
    text: 'Sur la route, un marchand que vous aviez croisé en ville vous salue. Il parle de la ville avec un sourire qui n’était pas le sien.',
    weight: 10,
    unique: false,
    choices: [
      {
        id: 'ask',
        label: 'Lui demander ce qui se passe',
        outcome: 'Il répond avec trop de calme, et vous comprenez que la corruption voyage mieux que vous.',
        effects: [{ type: 'log', message: 'Un voyageur vous parle d’une ville qui change.' }],
      },
      {
        id: 'pass',
        label: 'Passer votre chemin',
        outcome: 'Son sourire vous suit un moment sur la route.',
        effects: [{ type: 'log', message: 'Vous laissez le voyageur derrière vous.' }],
      },
    ],
  },

  // --- Promenade (exploration) -----------------------------------------------------------
  {
    id: 'walk-fidele-deserteur',
    category: 'npc',
    phases: [1, 2],
    title: 'Un fidèle qui quitte le sanctuaire',
    text: 'Un homme sort du sanctuaire en essuyant son visage. Il dit qu’il n’y croit plus, et qu’il ne sait pas à quoi croire à la place.',
    weight: 10,
    unique: false,
    districts: ['city-streets', 'market'],
    choices: [
      {
        id: 'listen',
        label: 'Écouter ses doutes',
        outcome: 'Vous l’écoutez longtemps. Il repart plus léger, et moins fidèle.',
        effects: [
          { type: 'chaos', deltaBp: 150 },
          { type: 'taint', sinId: 'pride', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Vous entendez un fidèle perdre sa foi.' },
        ],
      },
      {
        id: 'send-back',
        label: 'Le renvoyer à ses prières',
        outcome: 'Il hausse les épaules et repart vers le sanctuaire.',
        effects: [
          { type: 'chaos', deltaBp: -100 },
          { type: 'log', message: 'Vous renvoyez un fidèle à sa prière.' },
        ],
      },
    ],
  },
  {
    id: 'walk-habitants-imitateurs',
    category: 'npc',
    phases: [2],
    minActiveSeeds: 1,
    title: 'Des habitants qui vous imitent',
    text: 'Un groupe d’habitants répète, devant un étal, un geste que vous avez fait hier. Ils le font avec soin, comme un rituel.',
    weight: 10,
    unique: false,
    districts: ['city-streets', 'market'],
    choices: [
      {
        id: 'guide',
        label: 'Leur montrer le geste suivant',
        outcome: 'Ils apprennent vite, et sans poser de questions.',
        effects: [
          { type: 'chaos', deltaBp: 300 },
          { type: 'infamy', delta: 2 },
          { type: 'taint', sinId: 'pride', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Vous guidez des habitants dans leur imitation.' },
        ],
      },
      {
        id: 'watch',
        label: 'Les observer sans intervenir',
        outcome: 'Vous retenez qui est là, et qui ne l’est pas.',
        effects: [{ type: 'log', message: 'Vous observez des habitants rejouer vos gestes.' }],
      },
    ],
  },
  {
    id: 'walk-ville-soumise',
    category: 'npc',
    phases: [3],
    title: 'Des rues qui s’écartent',
    text: 'Sur votre passage, les gens s’écartent, baissent les yeux et murmurent votre nom comme on récite une prière.',
    weight: 15,
    unique: false,
    districts: ['city-streets', 'market'],
    choices: [
      {
        id: 'collect',
        label: 'Accepter les présents',
        outcome: 'Des mains tendues déposent des pièces dans les vôtres.',
        effects: [
          { type: 'gold', amount: 20n },
          { type: 'taint', sinId: 'greed', amount: CORRUPTION_TAINT.event },
          { type: 'log', message: 'Les habitants vous offrent leurs présents.' },
        ],
      },
      {
        id: 'walk-on',
        label: 'Passer sans un regard',
        outcome: 'Le silence se referme derrière vous.',
        effects: [{ type: 'log', message: 'Vous traversez une ville qui retient son souffle.' }],
      },
    ],
  },
]);
