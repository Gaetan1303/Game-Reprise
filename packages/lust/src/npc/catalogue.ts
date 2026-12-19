import { BOND_STAGES, type BondStageId } from '../bond.js';
import type { ActTag } from '../domination.js';

/** Four rotating, authored lines per act. */
export const LUST_ACT_LINES: Readonly<Record<ActTag, readonly string[]>> = Object.freeze({
  tease: ['{raider} suit le jeu du regard.', 'Un sourire de {raider} prolonge le silence.', '{raider} repond a la provocation.', 'La distance entre vous trouble {raider}.'],
  kiss: ['{raider} accepte un baiser furtif.', '{raider} retient ce baiser un instant.', 'Le souffle de {raider} se fait proche.', '{raider} ferme les yeux avant de reculer.'],
  spank: ['{raider} sursaute sous le geste.', '{raider} proteste puis reste tout pres.', 'Le geste surprend {raider}.', '{raider} reprend son souffle et te fixe.'],
  undress: ['{raider} defait une couche de sa tenue.', '{raider} laisse tomber un pan de tissu.', '{raider} plie soigneusement un vetement.', 'Une couche de la tenue de {raider} disparait.'],
  'armor-break': ['Une piece de l\'armure de {raider} cede.', '{raider} recule quand son armure se rompt.', 'La protection de {raider} se brise.', '{raider} observe son armure endommagee.'],
  'magic-touch': ['Une chaleur magique parcourt {raider}.', '{raider} sent le sort sous ses doigts.', 'La magie fait fremir {raider}.', '{raider} suit la lueur qui glisse sur sa peau.'],
  toy: ['{raider} decouvre le jouet avec curiosite.', '{raider} prend le jouet entre ses mains.', 'Le jouet attire toute l\'attention de {raider}.', '{raider} te rend le jouet avec un sourire.'],
  oral: ['{raider} s\'approche sans un mot.', '{raider} prend son temps.', '{raider} garde les yeux sur toi.', '{raider} ralentit pour prolonger le moment.'],
  breast: ['{raider} se rapproche avec assurance.', '{raider} retient ton regard.', '{raider} laisse durer ce contact.', '{raider} sourit devant ta reaction.'],
  vaginal: ['{raider} cede a son desir.', '{raider} cherche ton regard.', '{raider} se laisse aller au moment.', '{raider} reste pres de toi ensuite.'],
  anal: ['{raider} serre les dents puis souffle.', '{raider} reprend son souffle.', '{raider} te demande de ralentir.', '{raider} reste immobile un instant.'],
  bondage: ['{raider} eprouve ses liens.', '{raider} se laisse guider.', '{raider} observe les noeuds.', '{raider} attend que tu detaches ses liens.'],
  cum: ['{raider} laisse retomber la tension.', '{raider} reprend lentement son souffle.', '{raider} reste contre toi.', '{raider} prolonge encore le silence.'],
});

/**
 * Pools de lignes et beats de scène du vol de PNJ. Toute la prose vit ici :
 * le code n'écrit jamais de ligne en dur. Un tag, un Péché propriétaire
 * (lore-14 §5) : act → Luxure, cadre → Avarice/Orgueil/Colère/Envie,
 * lien → Envie (ntr, dette, serment, maître, partenaire), état → stades de Lust.
 */

export type NpcBeatKind =
  | 'rencontre'
  | 'seduction'
  | 'hypnose'
  | 'infiltration'
  | 'geass'
  | 'break'
  | 'satisfy';

export interface NpcSceneBeat {
  readonly kind: NpcBeatKind;
  /** Tag propriétaire : `gaze` (Envie), `voice`/`stage` (Orgueil), actes Luxure,
   *  `infiltration` (Envie cadre), `ntr` (Envie lien), `correction`/`marque` (Colère). */
  readonly tag: string;
  readonly cohCost: number;
  readonly requiredStage: BondStageId;
  readonly opening: string;
  readonly closing: string;
}

export const NPC_BEATS: Readonly<Record<NpcBeatKind, NpcSceneBeat>> = Object.freeze({
  rencontre: Object.freeze({
    kind: 'rencontre',
    tag: 'gaze',
    cohCost: 1,
    requiredStage: 'neutral',
    opening: 'Le regard s’attarde sur ce qu’elle possède, et que le donjon n’a pas.',
    closing: 'Tu sais désormais où elle dort, et qui la garde la nuit.',
  }),
  seduction: Object.freeze({
    kind: 'seduction',
    tag: 'voice',
    cohCost: 2,
    requiredStage: 'curious',
    opening: 'Elle t’a laissé entrer. Elle dira que c’était pour le travail.',
    closing: 'Elle parle de son amant au passé, puis s’interrompt.',
  }),
  hypnose: Object.freeze({
    kind: 'hypnose',
    tag: 'oral',
    cohCost: 3,
    requiredStage: 'attracted',
    opening: 'Un mot de trop et son regard se vide ; elle répète le tien à la place.',
    closing: 'Elle t’attend devant la porte et ne s’en cache plus.',
  }),
  infiltration: Object.freeze({
    kind: 'infiltration',
    tag: 'infiltration',
    cohCost: 2,
    requiredStage: 'in_love',
    opening: 'Elle dessine les patrouilles à la craie, en riant, comme un jeu.',
    closing: 'La ville dort derrière ses murs ; elle t’en a laissé une clef.',
  }),
  geass: Object.freeze({
    kind: 'geass',
    tag: 'ntr',
    cohCost: 6,
    requiredStage: 'in_love',
    opening: 'Elle prononce ton nom comme un serment qu’elle n’a pas choisi.',
    closing: 'Ce qui la reliait à sa ville est rompu ; il ne reste que toi.',
  }),
  break: Object.freeze({
    kind: 'break',
    tag: 'correction',
    cohCost: 4,
    requiredStage: 'yandere',
    opening: 'Elle a gardé le couteau. Elle dit que c’était pour toi.',
    closing: 'Ce qui restait de son ancien amour ne tiendra plus jamais debout.',
  }),
  satisfy: Object.freeze({
    kind: 'satisfy',
    tag: 'ntr',
    cohCost: 0,
    requiredStage: 'in_love',
    opening: 'Elle se place devant toi, prête à te donner ce que tu demandes.',
    closing: 'Sa dévotion est devenue une promesse qu’elle renouvelle chaque jour.',
  }),
});

/** Lignes de stade : la tonale imposée, une entrée par palier. */
export const STAGE_LINES: Readonly<Record<BondStageId, readonly string[]>> = Object.freeze({
  neutral: Object.freeze([
    'Elle te croise sans te voir, comme on contourne un meuble.',
    'Elle ignore le donjon ; sa vie tient dans ses habitudes.',
  ]),
  curious: Object.freeze([
    'Elle t’a laissé entrer. Elle dira que c’était pour le travail.',
    'Elle pose des questions sur le donjon, et repose son regard une seconde de trop.',
  ]),
  attracted: Object.freeze([
    'Elle parle de son amant au passé, puis s’interrompt.',
    'Elle choisit la robe avant tes visites, puis fait semblant de ne pas l’avoir fait.',
  ]),
  in_love: Object.freeze([
    'Elle t’attend devant la porte et ne s’en cache plus.',
    'Elle a cessé de mentir à son amant ; le mensonge coûtait trop de temps perdu avec toi.',
  ]),
  yandere: Object.freeze([
    'Elle a gardé le couteau. Elle dit que c’était pour toi.',
    'Elle a appris les horaires de l’autre. Pas pour le fuir : pour le surprendre.',
  ]),
});

/** Lignes par issue exclusive du break. */
export const BREAK_OUTCOME_LINES: Readonly<
  Record<'denounce' | 'sabotage' | 'kill', readonly string[]>
> = Object.freeze({
  denounce: Object.freeze([
    'Elle a tout écrit : noms, routes, cachettes. Sa faction ne se relèvera pas de l’ humiliation.',
    'Elle a livré les siens au grand jour ; la ville n’a plus de secret pour toi.',
  ]),
  sabotage: Object.freeze([
    'Elle a laissé le poterne ouvert une nuit entière, puis est repartie en sifflant.',
    'Les gonds des portes sont limés ; les défenses de la ville ont fondu d’un quart.',
  ]),
  kill: Object.freeze([
    'L’ancien amant ne parlera plus jamais. Elle a nettoyé elle-même, sans trembler.',
    'On l’a retrouvé au pied de l’escalier. Personne n’a songe à la regarder.',
  ]),
});

/** Répliques de soumission après le break. La scène reste suggestive. */
export const SATISFY_LINES: Readonly<Record<'love' | 'yandere', readonly string[]>> = Object.freeze({
  love: Object.freeze([
    'Elle revient vers toi sans hésiter : « Dis-moi comment te plaire. »',
    'Son sourire est tendre. « Je veux que tu sois satisfait. »',
  ]),
  yandere: Object.freeze([
    'Elle s’agenouille avec un calme inquiétant : « Tout ce que tu veux. »',
    'Son regard ne quitte pas le tien. « Je ferai tout pour toi. »',
  ]),
});

export const SATISFY_FAIL_LINES: Readonly<Record<'love' | 'yandere', readonly string[]>> = Object.freeze({
  love: Object.freeze(['Elle hésite, puis demande un moment pour reprendre son souffle.']),
  yandere: Object.freeze(['Elle serre les dents : son obsession vacille, mais elle reviendra.']),
});

/**
 * Actes LUST jugés brutaux : une blessure accompagne la scène (wounds.ts).
 * La sévérité est déterministe : `Math.floor(max × 0,25)` d'overkill donne
 * systématiquement `deep`. À `MAX_WOUNDS` déjà atteint, `LustMachine.inflict`
 * renvoie null et l'acte reste silencieux (pas de gore, pas d'erreur).
 */
export const BRUTAL_ACTS: readonly string[] = Object.freeze(['spank', 'armor-break', 'bondage', 'anal']);

/** Lignes du geass : l'instant où l'emprise mentale remplace la volonté. */
export const GEASS_LINES: readonly string[] = Object.freeze([
  'Ton regard se vide, puis se remplit d’une obéissance qui n’a jamais été la tienne.',
  'Tes mots restent les tiens ; l’ordre qui les guide, lui, ne l’est plus.',
]);

/** Remplit les pools `lines` des stades gelés : mutation du tableau, jamais de l'objet. */
export function applyBondLines(): void {
  for (const stage of BOND_STAGES) {
    stage.lines.length = 0;
    stage.lines.push(...STAGE_LINES[stage.id]);
  }
}

/** Tirage déterministe dans un pool (roll ∈ [0,1[ injecté). */
export function pickLine(pool: readonly string[], roll: number): string {
  const clamped = Number.isFinite(roll) ? Math.max(0, Math.min(0.999999, roll)) : 0;
  return pool[Math.floor(clamped * pool.length)] ?? pool[0]!;
}
