import { describe, expect, it } from 'vitest';
import { actImages, raiderActImage, raiderStatusImage, resolveStagePortraitFromScenes, trapResultImage } from './images.js';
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

  it('keeps alchemist scenes on the variant selected when the raider appeared', () => {
    const active = { ...raid('/images/classes/alchemist/2/calm/0_00001_.webp'), raiderProfileId: 'alchemist', raiderVariantId: '2' };
    expect(raiderActImage(active, 'tease')).toBe('/images/classes/alchemist/2/acts/tease/scene_00001_.webp');
    expect(raiderStatusImage(active, 60, 100)).toBe('/images/classes/alchemist/2/horny/0_00001_.webp');
    expect(trapResultImage(active, ['vaginal'])).toBe('/images/classes/alchemist/2/acts/vaginal/scene_00001_.webp');
  });

  it('rejects unsafe tags and does not borrow art from another variant', () => {
    const portrait = '/images/classes/cultivatrice/99/calm/portrait.webp';
    expect(trapResultImage(raid(portrait), ['../tentacle', 'tentacle'])).toBe(portrait);
  });

  it('uses a class variant with only an alternate portrait and keeps it across missing states', () => {
    const onlyAlternatePortrait = new Map([
      ['test-class/7/horny', ['/images/classes/test-class/7/horny/portrait.webp']],
    ]);
    const selected = '/images/classes/test-class/7/horny/portrait.webp';
    expect(resolveStagePortraitFromScenes(onlyAlternatePortrait, 'test-class', '7', 'calm', '/fallback.webp')).toBe(selected);
    expect(resolveStagePortraitFromScenes(onlyAlternatePortrait, 'test-class', '7', 'broken', '/fallback.webp')).toBe(selected);
    expect(resolveStagePortraitFromScenes(onlyAlternatePortrait, 'test-class', '7', 'horny', '/fallback.webp')).toBe(selected);
  });
});
