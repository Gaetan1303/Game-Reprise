import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { raiderProfiles as builtInProfiles, type RaiderProfileDef } from '../../../../../packages/content/src/raiders.js';
import type { RaiderSheetDef } from '../../../../../packages/content/src/characters.js';
import { classImageRoot, classProfileFolder, classImageVariants } from '../assets/classes.js';
import { raiderSheetFor } from '../../../../../packages/content/src/characters.js';

const portraitPath = (classId: string, variant: string) => {
  const folder = join(classImageRoot, classProfileFolder(classId), variant);
  const candidates = [join(folder, 'calm', '0_00001_.webp'), join(folder, 'portrait_00001_.webp')];
  return candidates.find(existsSync);
};

function discoveredProfiles(): RaiderProfileDef[] {
  let folders: string[];
  try { folders = readdirSync(classImageRoot, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name); }
  catch { return []; }
  const known = new Set(builtInProfiles.map(profile => profile.id));
  return folders.flatMap(id => {
    if (known.has(id)) return [];
    const variant = classImageVariants(id).find(candidate => portraitPath(id, candidate));
    const image = variant && portraitPath(id, variant);
    if (!variant || !image) return [];
    return [{
      id, title: id.replace(/[-_]+/g, ' ').replace(/\b\p{L}/gu, letter => letter.toLocaleUpperCase()),
      image: `/images/classes/${encodeURIComponent(id)}/${encodeURIComponent(variant)}/calm/0_00001_.webp`,
      hp: 85, damage: 8, traits: ['adaptable'],
      resistances: { damage: 0, lust: 0, control: 0 },
    }];
  });
}

/** Raider roster follows class folders that contain a usable calm portrait. */
export const gameRaiderProfiles: readonly RaiderProfileDef[] = [...builtInProfiles, ...discoveredProfiles()];

export function gameRaiderSheet(profileId: string): RaiderSheetDef | undefined {
  if (!gameRaiderProfiles.some(profile => profile.id === profileId)) return;
  const existing = raiderSheetFor(profileId);
  if (existing) return existing;
  return {
    archetypeId: 'skirmisher', level: 1, experience: 0,
    stats: { might: 5, agility: 5, wits: 5, will: 5, charm: 5, presence: 5 },
    physicalTraits: ['adaptable'], kinks: [], turnOffs: [], skills: {},
  };
}
