import { raiderProfiles, type RaiderProfileDef } from '../../../../../packages/content/src/raiders.js';
import { raiderSheetFor, type RaiderSheetDef } from '../../../../../packages/content/src/characters.js';

/** One runtime catalogue entry owns all métier data used for a raider class. */
export interface RaiderClassDef {
  id: string;
  profile: RaiderProfileDef;
  sheet: RaiderSheetDef;
  selectableForRaids: boolean;
}

/**
 * This catalogue is intentionally explicit. An image folder can supply art to
 * a class, but cannot create a playable or raider class by itself.
 */
const canonicalClasses: readonly RaiderClassDef[] = raiderProfiles.map(profile => {
  const sheet = raiderSheetFor(profile.id);
  if (!sheet) throw new Error(`Raider class ${profile.id} has no character sheet in the métier catalogue.`);
  return { id: profile.id, profile, sheet, selectableForRaids: true };
});

/** Historical ordering used by saves that persisted only catalogue indexes. */
export const HISTORICAL_RAIDER_CLASS_IDS = [
  'hunter', 'sorcerer', 'knight', 'warrior', 'priestess', 'thief', 'alchemist', 'witch', 'dancer', 'brawler',
  // These classes were appended by the former image-folder discovery order.
  // They are retained solely so old raid snapshots can finish unchanged.
  'archer', 'beastmaster', 'cultivatrice', 'garde', 'healer', 'mage', 'pandora', 'sniper', 'sorceress', 'taimanin', 'villageois',
] as const;

const migrationOnlyClasses: readonly RaiderClassDef[] = HISTORICAL_RAIDER_CLASS_IDS.slice(canonicalClasses.length).map(id => ({
  id,
  profile: {
    id,
    title: id.replace(/[-_]+/g, ' ').replace(/\b\p{L}/gu, letter => letter.toLocaleUpperCase()),
    image: `/images/classes/${encodeURIComponent(id)}/0/calm/0_00001_.webp`,
    hp: 85,
    damage: 8,
    traits: ['adaptable'],
    resistances: { damage: 0, lust: 0, control: 0 },
  },
  sheet: {
    archetypeId: 'skirmisher', level: 1, experience: 0,
    stats: { might: 5, agility: 5, wits: 5, will: 5, charm: 5, presence: 5 },
    physicalTraits: ['athletic-build'], kinks: ['dominance'], turnOffs: ['humiliation'], skills: {},
  },
  selectableForRaids: false,
}));

export const raiderClassCatalog: readonly RaiderClassDef[] = [...canonicalClasses, ...migrationOnlyClasses];
export const raiderRoster: readonly RaiderClassDef[] = raiderClassCatalog.filter(definition => definition.selectableForRaids);
const classById = new Map(raiderClassCatalog.map(definition => [definition.id, definition]));
if (classById.size !== raiderClassCatalog.length) throw new Error('Duplicate raider class id in métier catalogue.');
if (raiderRoster.length !== canonicalClasses.length) throw new Error('Invalid playable raider class roster.');

export function raiderClassFor(profileId: string): RaiderClassDef | undefined {
  return classById.get(profileId);
}

export function migrateLegacyRaiderProfileIndexes(indexes: readonly number[]): string[] {
  return indexes.map(index => {
    const profileId = HISTORICAL_RAIDER_CLASS_IDS[index];
    if (!profileId) throw new TypeError(`Unknown legacy raider class index ${index}.`);
    return profileId;
  });
}
