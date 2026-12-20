import type { InfiltrationAction } from '../bond.js';
import { pickLine } from './catalogue.js';

/**
 * Répliques d'infiltration (Envie) : une scène courte par tentative, indexée par
 * ACTION × ISSUE × PRÉSENCE DU DÉTENTEUR, plus une ligne de tension selon la suspicion.
 *
 *   approche  : ce que fait le héros (une ligne par action)
 *   issue     : le geste et sa conséquence (réussite ou grillé ; détenteur absent ou présent)
 *   tension   : l'ambiance de la maison après une réussite (calme / tendue / au bord)
 *
 * Ton furtif et tendu : aucune scène explicite. Le genre de la cible et du détenteur dépend du
 * PNJ : les lignes « détenteur présent » ne les reprennent jamais par un pronom sujet (il / elle),
 * et le narrateur parle à la 2e personne.
 */

export type InfiltrationOutcome = 'success' | 'blown';
export type TensionBand = 'calm' | 'tense' | 'edge';

/** Seuils de suspicion d'infiltration (0-100, grillé à NTR_TUNING.infiltration.blownAt). */
export const TENSION_BANDS = Object.freeze({ tenseFrom: 40, edgeFrom: 75 });

export function tensionBandOf(suspicion: number): TensionBand {
  if (suspicion >= TENSION_BANDS.edgeFrom) return 'edge';
  if (suspicion >= TENSION_BANDS.tenseFrom) return 'tense';
  return 'calm';
}

interface HolderPools {
  readonly absent: readonly string[];
  readonly present: readonly string[];
}

function freezePools(pools: HolderPools): HolderPools {
  return Object.freeze({ absent: Object.freeze([...pools.absent]), present: Object.freeze([...pools.present]) });
}

export const INFILTRATION_APPROACH: Readonly<Record<InfiltrationAction, readonly string[]>> = Object.freeze({
  trap: Object.freeze([
    'Tu repères le chemin des rondes et amorces un piège discret : une corde, un seau d’huile, rien qui trahisse une main étrangère.',
    'Entre deux tours de garde, tu tends ton piège au bas de l’escalier, là où personne ne regarde ses pieds.',
  ]),
  'charm-guard': Object.freeze([
    'Tu choisis le garde qui s’ennuie le plus et l’abordes avec le sourire de quelqu’un qui n’a rien à cacher.',
    'Un mot sur le temps, un autre sur la solde : tu laisses le garde parler, c’est lui qui ouvrira la voie.',
  ]),
  'delay-patrol': Object.freeze([
    'Tu connais l’heure de la relève ; il suffit qu’elle soit en retard de dix minutes.',
    'Un message mal acheminé, une consigne contredite : tu sèmes le désordre là où la patrouille se forme.',
  ]),
  'open-gate': Object.freeze([
    'La porte de service n’est fermée que par habitude. Tu glisses la main sous la barre et retiens ton souffle.',
    'Tu attends que le guetteur tourne le dos, puis tu fais jouer le loquet, millimètre par millimètre.',
  ]),
});

export const INFILTRATION_OUTCOME: Readonly<
  Record<InfiltrationAction, Readonly<Record<InfiltrationOutcome, HolderPools>>>
> = Object.freeze({
  trap: Object.freeze({
    success: freezePools({
      absent: [
        'Le piège tient. Le couloir reste calme, et personne ne songe à lever les yeux.',
        'Un pas hésitant, un juron étouffé, puis le silence : la maison parlera d’un accident, pas de toi.',
      ],
      present: [
        'La corde claque dans le dos du détenteur ; pendant que le bruit trouble la cour, tu es déjà sous le porche.',
        'Le détenteur trébuche, jure, se retourne vers ses hommes. Personne ne te regarde, et tu en profites.',
      ],
    }),
    blown: freezePools({
      absent: [
        'La corde accroche une cheville de service. Le cri réveille toute l’aile ; on cherche déjà qui a posé ça.',
        'Le seau se renverse avec fracas. Des portes claquent, des lanternes s’allument : le piège a parlé pour toi.',
      ],
      present: [
        'Le détenteur te voit tendre la corde. « Toi. » Un seul mot, et la maison se referme comme une main.',
        'Le piège se retourne contre toi : le détenteur est là, les yeux froids, et ses gardes bouchent déjà la sortie.',
      ],
    }),
  }),
  'charm-guard': Object.freeze({
    success: freezePools({
      absent: [
        'Le garde rit, te confie la consigne et oublie ton visage avant la fin de la phrase.',
        '« Passe, passe, je n’ai rien vu », marmonne le garde en refermant son registre.',
      ],
      present: [
        'Le garde bavarde assez fort pour couvrir tes pas ; à trois portes de là, le détenteur n’entend qu’un tour de garde ordinaire.',
        'Tu retiens le garde par la conversation tandis que le détenteur traverse la cour sans lever les yeux.',
      ],
    }),
    blown: freezePools({
      absent: [
        '« Attends… on se connaît ? » Le garde plisse les yeux, et son sourire disparaît d’un coup.',
        'Le garde demande ton nom, puis le nom de ton maître. Tu n’as pas de réponse qui tienne.',
      ],
      present: [
        'Le garde se tourne vers le détenteur : « Quelqu’un pose beaucoup de questions. » Le détenteur n’a pas besoin de réfléchir.',
        'Le détenteur s’approche, un sourire poli aux lèvres. Le garde, soudain très raide, te désigne du menton.',
      ],
    }),
  }),
  'delay-patrol': Object.freeze({
    success: freezePools({
      absent: [
        'La relève arrive en retard, mécontente et désordonnée. Le couloir est à toi pour un moment.',
        'Les gardes se renvoient la faute pour la consigne. Pendant qu’ils se disputent, tu passes.',
      ],
      present: [
        'La patrouille se perd en excuses devant le détenteur ; tu profites de chaque seconde de gêne.',
        'Le détenteur gronde ses hommes pour le retard, sans voir ce que ce retard cache.',
      ],
    }),
    blown: freezePools({
      absent: [
        'La patrouille arrive à l’heure, finalement, et croise exactement ce qu’elle ne devait pas croiser : toi.',
        'Une lanterne se lève au bout du couloir. Quelqu’un a compris que le retard n’avait rien de naturel.',
      ],
      present: [
        'Le détenteur sait compter : une relève en retard le jour même où un inconnu rôde. Le détenteur lève la main, et les gardes convergent.',
        'Le détenteur arrête la patrouille d’un geste et regarde dans ta direction. Le désordre était trop bien orchestré.',
      ],
    }),
  }),
  'open-gate': Object.freeze({
    success: freezePools({
      absent: [
        'Le loquet cède sans bruit. La porte s’entrouvre sur une cour déserte, et tu te glisses dans l’ombre.',
        'Un souffle, un déclic. La porte de service te laisse passer, ni vu ni connu.',
      ],
      present: [
        'Le détenteur rentre par la cour principale ; toi, tu passes par la porte de service, et la barre retombe sans un bruit.',
        'À quelques pas du détenteur, la porte glisse sur ses gonds bien huilés. Tu passes, et la nuit se referme.',
      ],
    }),
    blown: freezePools({
      absent: [
        'La barre tombe sur le pavé dans un fracas de cloche. En quelques secondes, toute la cour est éveillée.',
        'Le loquet résiste, puis cède d’un coup avec un cri de métal. Une voix demande qui va là.',
      ],
      present: [
        'La porte grince exactement au moment où le détenteur passe. Le détenteur tourne la tête, et ton nom monte à ses lèvres.',
        'Le détenteur est là, adossé au mur, depuis assez longtemps pour avoir tout vu. « La porte était ouverte pour toi, bien sûr. »',
      ],
    }),
  }),
});

/** Ambiance de la maison après une RÉUSSITE, selon la suspicion d'infiltration restante. */
export const INFILTRATION_TENSION: Readonly<Record<TensionBand, readonly string[]>> = Object.freeze({
  calm: Object.freeze([
    'Rien ne bouge. Tu pourrais recommencer demain sans que personne ne s’en aperçoive.',
    'Les domestiques reprennent leurs gestes ; la maison ne s’est aperçue de rien.',
  ]),
  tense: Object.freeze([
    'Quelque chose a changé dans la manière dont les gardes se regardent. Ils commencent à compter.',
    'On parle plus bas dans la cour. Un regard s’attarde sur toi une seconde de trop.',
  ]),
  edge: Object.freeze([
    'Tout craque autour de toi : un faux pas de plus, et la maison entière se retournera.',
    'Tu sens le cercle se refermer. La prochaine fois sera peut-être la dernière.',
  ]),
});

export interface InfiltrationSceneOptions {
  readonly action: InfiltrationAction;
  readonly outcome: InfiltrationOutcome;
  readonly holderPresent: boolean;
  /** Suspicion d'infiltration APRÈS l'action (sert à choisir la tension d'une réussite). */
  readonly suspicion: number;
  /** Tirage ∈ [0,1[ injecté (déterministe). */
  readonly roll: number;
}

/** Sous-tirage déterministe : un seul `roll` alimente plusieurs choix indépendants. */
function subRoll(roll: number, index: number): number {
  const base = Number.isFinite(roll) ? roll : 0;
  const value = (base * (3 + 4 * index) + index * 0.6180339887) % 1;
  return value < 0 ? value + 1 : value;
}

/**
 * Scène d'une tentative : approche, issue propre à l'action, puis (réussite seulement)
 * une ligne de tension. Pure et déterministe pour un `roll` donné.
 */
export function infiltrationScene(options: InfiltrationSceneOptions): readonly string[] {
  const pools = INFILTRATION_OUTCOME[options.action][options.outcome];
  const outcomePool = options.holderPresent ? pools.present : pools.absent;
  const lines = [
    pickLine(INFILTRATION_APPROACH[options.action], subRoll(options.roll, 0)),
    pickLine(outcomePool, subRoll(options.roll, 1)),
  ];
  if (options.outcome === 'success') {
    lines.push(pickLine(INFILTRATION_TENSION[tensionBandOf(options.suspicion)], subRoll(options.roll, 2)));
  }
  return Object.freeze(lines);
}
