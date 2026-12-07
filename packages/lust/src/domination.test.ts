import { describe, expect, it } from 'vitest';
import { Domination, isVictory, type Raider } from './domination.js';
import { BROKEN, CALM, EDGING, HORNY } from './stages.js';

const cassandra: Raider = {
  id: 'cassandra',
  name: 'Cassandra',
  classId: 'knight',
  lust: 0,
  maxLust: 100,
};

const master = { kind: 'master', name: 'Loki' } as const;
const spider = { kind: 'monster', monsterId: 'spider', name: 'Spider' } as const;

describe('condition de victoire', () => {
  it.each(['raider-down', 'raider-captured'])('%s autorise', (outcome) => {
    expect(isVictory(outcome)).toBe(true);
    expect(Domination.canOpen(outcome)).toBe(true);
  });

  it.each(['room-cleared', 'stalemate', '', 'n-importe'])('%s refuse', (outcome) => {
    expect(isVictory(outcome)).toBe(false);
    expect(Domination.canOpen(outcome)).toBe(false);
  });

  it('open lève hors victoire', () => {
    const scene = Domination.forRaider(cassandra);
    expect(() => scene.open({ dominator: master, outcome: 'room-cleared' as never })).toThrow(
      /victoire de combat/,
    );
  });
});

describe('tag principal', () => {
  it('le maître fait de l’anal par défaut', () => {
    const result = Domination.forRaider(cassandra).open({ dominator: master, outcome: 'raider-down' });
    expect(result.tag).toBe('anal');
    expect(result.tags[0]).toBe('anal');
  });

  it('un monstre part sur les tentacules', () => {
    const result = Domination.forRaider(cassandra).open({ dominator: spider, outcome: 'raider-down' });
    expect(result.tag).toBe('tentacle');
  });

  it('un acte explicite prime', () => {
    const result = Domination.forRaider(cassandra).open({
      dominator: master,
      outcome: 'raider-captured',
      act: 'oral',
    });
    expect(result.tag).toBe('oral');
  });
});

describe('assets', () => {
  it('la convention pointe sur l’id et le tag', () => {
    const result = Domination.forRaider(cassandra).open({ dominator: master, outcome: 'raider-down' });
    expect(result.asset).toBe('/images/raiders/cassandra/anal/0.webp');
    expect(result.assetSource).toBe('convention');
  });

  it('borne l’index de convention', () => {
    const scene = Domination.forRaider(cassandra);
    expect(scene.open({ dominator: master, outcome: 'raider-down', roll: 0.999 }).asset)
      .toBe('/images/raiders/cassandra/anal/5.webp');
  });

  it('un asset épinglé gagne', () => {
    const pinned: Raider = { ...cassandra, assets: { anal: ['/x/anal-a.webp', '/x/anal-b.webp'] } };
    const result = Domination.forRaider(pinned).open({ dominator: master, outcome: 'raider-down' });
    expect(result.asset).toBe('/x/anal-a.webp');
    expect(result.assetSource).toBe('authored');
  });

  it('borne l’index épinglé', () => {
    const pinned: Raider = { ...cassandra, assets: { anal: ['/x/anal-a.webp', '/x/anal-b.webp'] } };
    const result = Domination.forRaider(pinned).open({
      dominator: master,
      outcome: 'raider-down',
      roll: 0.9,
    });
    expect(result.asset).toBe('/x/anal-b.webp');
  });

  it('un tableau vide retombe sur la convention', () => {
    const pinned: Raider = { ...cassandra, assets: { anal: [] } };
    expect(Domination.forRaider(pinned).open({ dominator: master, outcome: 'raider-down' }).assetSource)
      .toBe('convention');
  });
});

describe('escalade par l’état', () => {
  const at = (lust: number) => Domination.forRaider({ ...cassandra, lust });

  it.each([
    [0, CALM, 1], [50, HORNY, 2], [80, EDGING, 3], [100, BROKEN, 4],
  ])('%i de lust → %i tags', (lust, state, count) => {
    const scene = at(lust);
    expect(scene.state).toBe(state);
    expect(scene.open({ dominator: master, outcome: 'raider-down' }).tags).toHaveLength(count);
  });

  it('l’état brisé ajoute cum', () => {
    expect(at(100).open({ dominator: master, outcome: 'raider-down' }).tags).toContain('cum');
  });

  it('le beat suit l’état', () => {
    expect(at(100).open({ dominator: master, outcome: 'raider-down' }).beat?.stage).toBe('broken');
  });
});

describe('déterminisme', () => {
  it('même entrée, même sortie', () => {
    const scene = Domination.forRaider(cassandra);
    const a = scene.open({ dominator: master, outcome: 'raider-down', roll: 0.4 });
    const b = scene.open({ dominator: master, outcome: 'raider-down', roll: 0.4 });
    expect(a).toEqual(b);
  });

  it('sceneId est stable et discriminant', () => {
    const scene = Domination.forRaider(cassandra);
    expect(scene.open({ dominator: master, outcome: 'raider-down' }).sceneId).toBe('cassandra:master:anal');
    expect(scene.open({ dominator: spider, outcome: 'raider-down' }).sceneId).toBe('cassandra:monster:tentacle');
  });
});