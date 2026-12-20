import type { ActTag } from '../../../../../packages/lust/src/domination.js';

/** Tags rencontrés dans les noms de fichiers PNJ et les dossiers d'actes des classes. */
const IMAGE_TAGS: Readonly<Partial<Record<ActTag, readonly string[]>>> = {
  tease: ['tease', 'foreplay', 'flirt', 'inspect', 'pet'],
  kiss: ['kiss', 'kissing'],
  spank: ['spank', 'spanking'],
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

export function actForImageTag(tag: string): ActTag | undefined {
  return tagToAct.get(tag.toLowerCase());
}

export function imageTagsForAct(act: string): readonly string[] {
  return IMAGE_TAGS[act as ActTag] ?? [act];
}
