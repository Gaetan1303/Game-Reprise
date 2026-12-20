import { describe, expect, it } from 'vitest';
import { actImages, trapResultImage } from './images.js';
import { imageTagsForAct } from '../assets/actTags.js';
import type { ActiveRaid } from '../state/types.js';

function raid(image: string): ActiveRaid {
  return { raiderProfileId: 'cultivatrice', raid: { raider: { image, lust: 0, maxLust: 100 } } } as ActiveRaid;
}

describe('trap result assets', () => {
  it('retrouve les préliminaires et les tags voisins d’une raider', () => {
    expect(actImages('priestess', 'tease', '0')[0]).toContain('/acts/tease/scene_');
    expect(actImages('priestess', 'kiss', '0')[0]).toContain('/acts/kiss/scene_');
    expect(imageTagsForAct('bondage')).toContain('restraint');
    expect(actImages('priestess', 'bondage', '0')[0]).toContain('/acts/bondage/scene_');
  });
  it('uses the selected class, variant and first compatible tag deterministically', () => {
    const active = raid('/images/classes/cultivatrice/0/calm/0_00001_.webp');
    const result = trapResultImage(active, ['absent', 'tentacle']);
    expect(result).toBe('/images/classes/cultivatrice/0/acts/tentacle/scene_00001_.webp');
    expect(trapResultImage(active, ['absent', 'tentacle'])).toBe(result);
  });

  it('rejects unsafe tags and does not borrow art from another variant', () => {
    const portrait = '/images/classes/cultivatrice/99/calm/portrait.webp';
    expect(trapResultImage(raid(portrait), ['../tentacle', 'tentacle'])).toBe(portrait);
  });
});
