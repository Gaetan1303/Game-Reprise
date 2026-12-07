import { describe, expect, it } from 'vitest';
import { raiderStageAsset } from './domination.js';

const raider = (lust: number) => ({
  id: 'raid-1-raider-1',
  name: 'Cassandra',
  classId: 'knight',
  lust,
  maxLust: 100,
});

describe('raiderStageAsset', () => {
  it('une raider calme affiche son profil', () => {
    expect(raiderStageAsset(raider(0))).toEqual({
      stage: 'calm',
      url: '/images/raiders/knight/profile.webm',
      source: 'convention',
    });
  });

  it('les stades excitée puis brisée pointent vers leur dossier', () => {
    expect(raiderStageAsset(raider(60)).url).toBe('/images/raiders/knight/horny/0.webp');
    expect(raiderStageAsset(raider(80)).url).toBe('/images/raiders/knight/edging/0.webp');
    expect(raiderStageAsset(raider(100)).url).toBe('/images/raiders/knight/broken/0.webp');
  });

  it('retombe sur l’id sans classId', () => {
    expect(raiderStageAsset({ id: 'cassandra', name: 'Cassandra', lust: 60, maxLust: 100 }).url)
      .toBe('/images/raiders/cassandra/horny/0.webp');
  });

  it('un asset épinglé gagne', () => {
    const pinned = {
      ...raider(60),
      stageAssets: { horny: ['/x/horny-a.webp', '/x/horny-b.webp'] },
    };
    expect(raiderStageAsset(pinned)).toEqual({
      stage: 'horny',
      url: '/x/horny-a.webp',
      source: 'authored',
    });
    expect(raiderStageAsset(pinned, 0.999).url).toBe('/x/horny-b.webp');
  });
});
