import { ACT_LABELS, type ActTag } from '../../../../../packages/lust/src/domination.js';

/** Tags rencontrés dans les noms de fichiers PNJ et les dossiers d'actes des classes. */
const IMAGE_TAGS: Readonly<Partial<Record<ActTag, readonly string[]>>> = {
  tease: ['tease', 'foreplay', 'flirt', 'inspect', 'pet'],
  kiss: ['kiss', 'kissing'],
  spank: ['spank', 'spanking', 'fesse', 'fesses', 'fessee'],
  undress: ['undress', 'strip', 'stripping'],
  'armor-break': ['armor-break', 'armorbreak', 'armour-break', 'armourbreak'],
  'magic-touch': ['magic-touch', 'magictouch', 'touch', 'caress'],
  toy: ['toy', 'vibrator'],
  oral: ['oral', 'deepthroat', 'facefuck', 'irrumatio', 'blowbang', 'cunnilingus', 'fellatio', 'fellation'],
  breast: ['breast', 'paizuri', 'tits'],
  vaginal: ['vaginal', 'doggy', 'missionary', 'cowgirl', 'matingpress', 'standing'],
  anal: ['anal'],
  bondage: ['bondage', 'restraint', 'shibari', 'blindfold', 'collar'],
  cum: ['cum', 'creampie', 'bukkake', 'cumdump', 'squirt'],
};

const tagToAct = new Map<string, ActTag>(Object.entries(IMAGE_TAGS).flatMap(([act, tags]) =>
  tags.map(tag => [tag, act as ActTag] as const)));

/** Libellés des scènes de packs d'images non couverts par ACT_LABELS. */
export const SLAVE_SCENE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  deepthroat: 'Gorge profonde',
  display: 'Exhibition',
  double: 'Double pénétration',
  group: 'Groupe',
  hand: 'Main',
  hypnosis: 'Hypnose',
  milk: 'Lactation',
  overstim: 'Surstimulation',
  restraint: 'Entrave',
  rimming: 'Anilingus',
});

/** Ordre canonique du catalogue LUST des résidentes : actes du maître, puis scènes de pack. */
export const SLAVE_SCENE_ORDER: readonly string[] = Object.freeze([
  ...Object.keys(ACT_LABELS),
  ...Object.keys(SLAVE_SCENE_LABELS),
]);

export function slaveSceneLabel(tag: string): string {
  return ACT_LABELS[tag as ActTag] ?? SLAVE_SCENE_LABELS[tag] ?? tag;
}

/** Rang de tri d'un tag dans le catalogue ; les tags inconnus passent après, par ordre alphabétique. */
export function slaveSceneRank(tag: string): number {
  const known = SLAVE_SCENE_ORDER.indexOf(tag);
  return known === -1 ? SLAVE_SCENE_ORDER.length : known;
}

export function actForImageTag(tag: string): ActTag | undefined {
  return tagToAct.get(tag.toLowerCase());
}

export function imageTagsForAct(act: string): readonly string[] {
  return IMAGE_TAGS[act as ActTag] ?? [act];
}
