import { describe, expect, it } from 'vitest';
import { Domination, isVictory, type Raider } from './domination.js';
import { BROKEN, CALM, EDGING, HORNY } from './stages.js';

const cassandra = (lust = 0): Raider => ({
  id: 'cassandra', name: 'Cassandra', classId: 'knight', lust, maxLust: 100,
});

const master = { id: 'lord', name: 'Loki', kind: 'master' } as const;
const spider = { id: 'spider-1', name: 'Spider', kind: 'monster', tags: ['spider'] } as const;

describe('condition de victoire', () => {
  it.each(['raider-down', 'raider-captured'])('%s autorise', (outcome) => {
    expect(isVictory(outcome)).toBe(true);
    expect(Domination.canOpen(outcome)).toBe(true);
  });

  it.each(['room-cleared', 'stalemate', ''])('%s refuse', (outcome) => {
    expect(isVictory(outcome)).toBe(false);
  });

  it('open lève hors victoire', () => {
    expect(() =>
      Domination.forRaider(cassandra()).open({
        dominator: master,
        outcome: 'room-cleared' as never,
      }),
    ).toThrow(/victoire de combat/);
  });
});

describe('qui peut dominer', () => {
  it('le maître domine une raider encore lucide', () => {
    expect(Domination.forRaider(cassandra()).open({ dominator: master, outcome: 'raider-down' }).tag)
      .toBe('anal');
  });

  it('le monstre exige le lust plein', () => {
    expect(Domination.forRaider(cassandra(40)).dominate({
      dominator: spider, raider: cassandra(40), outcome: 'raider-down',
    })).toBeNull();
  });

  it('le monstre domine une raider brisée', () => {
    const raider = cassandra(100);
    expect(Domination.forRaider(raider).open({ dominator: spider, outcome: 'raider-captured' }).tag)
      .toBe('spider');
  });
});

describe('acts', () => {
  it('un tag explicite prime', () => {
    const result = Domination.forRaider(cassandra()).open({
      dominator: master, outcome: 'raider-down', act: 'oral',
    });
    expect(result.tag).toBe('oral');
  });

  it('les tags déclarés sont tous joués', () => {
    const record = Domination.forRaider(cassandra(100)).dominate({
      dominator: { ...spider, tags: ['tentacle', 'slime'] },
      raider: cassandra(100),
      outcome: 'raider-captured',
    })!;
    expect(record.acts.map((act) => act.tag)).toEqual(['tentacle', 'slime']);
  });

  it('chaque acte a son asset', () => {
    const record = Domination.forRaider(cassandra(100)).dominate({
      dominator: { ...spider, tags: ['tentacle', 'slime'] },
      raider: cassandra(100),
      outcome: 'raider-captured',
    })!;
    expect(record.acts[0]!.asset).toContain('/tentacle/');
    expect(record.acts[1]!.asset).toContain('/slime/');
  });

  it('open refuse un tag de créature comme acte explicite (typage)', () => {
    // Refus au typecheck (`@ts-expect-error`) : à l'exécution, `open` ignore
    // l'acte explicite non conforme et retombe sur les tags déclarés.
    const record = Domination.forRaider(cassandra(100)).open({
      dominator: spider,
      outcome: 'raider-captured',
      // @ts-expect-error — `slime` est un CreatureTag, `act` exige un ActTag
      act: 'slime',
    });
    expect(record.tag).toBe('spider');
  });
});

describe('assets', () => {
  it('la convention pointe sur la classe, la variante et le tag', () => {
    const result = Domination.forRaider(cassandra()).open({ dominator: master, outcome: 'raider-down' });
    expect(result.asset).toBe('/images/classes/knight/0/acts/anal/scene_00001_.webp');
    expect(result.assetSource).toBe('convention');
  });

  it('retombe sur l’id sans classId', () => {
    expect(
      Domination.forRaider({ id: 'cassandra', name: 'Cassandra', lust: 0, maxLust: 100 }).open({
        dominator: master, outcome: 'raider-down',
      }).asset,
    ).toBe('/images/classes/cassandra/0/acts/anal/scene_00001_.webp');
  });

  it('un asset épinglé gagne', () => {
    const pinned = { ...cassandra(), assets: { anal: ['/x/a.webp', '/x/b.webp'] } };
    expect(Domination.forRaider(pinned).open({ dominator: master, outcome: 'raider-down' }).assetSource)
      .toBe('authored');
  });
});

describe('escalade et lignes', () => {
  it.each([[0, CALM, 1], [50, HORNY, 2], [80, EDGING, 3], [100, BROKEN, 4]])(
    '%i de lust → %i tags', (lust, state, count) => {
      const scene = Domination.forRaider(cassandra(lust));
      expect(scene.state).toBe(state);
      expect(scene.open({ dominator: master, outcome: 'raider-down' }).tags).toHaveLength(count);
    },
  );

  it('la ligne de la créature est utilisée', () => {
    const record = Domination.forRaider(cassandra(100)).dominate({
      dominator: spider, raider: cassandra(100), outcome: 'raider-captured',
    })!;
    expect(record.acts[0]!.text).toMatch(/soie|pattes/);
  });

  it('un tag inconnu retombe sur le pool par défaut', () => {
    const record = Domination.forRaider(cassandra(100)).dominate({
      dominator: { ...spider, tags: ['inconnu' as never] },
      raider: cassandra(100),
      outcome: 'raider-captured',
    })!;
    expect(record.acts[0]!.text).toContain('Cassandra');
  });

  it('substitue le dominator', () => {
    const record = Domination.forRaider(cassandra(100)).dominate({
      dominator: { ...spider, tags: ['inconnu' as never] },
      raider: cassandra(100),
      outcome: 'raider-captured',
    })!;
    expect(record.acts[0]!.text).toContain('Spider');
  });
});

describe('suivi', () => {
  it('une raider n’est dominée qu’une fois', () => {
    const scene = Domination.forRaider(cassandra());
    scene.open({ dominator: master, outcome: 'raider-down' });
    expect(scene.isDominated('cassandra')).toBe(true);
    expect(() => scene.open({ dominator: master, outcome: 'raider-down' })).toThrow(/déjà dominée/);
  });

  it('les records s’accumulent', () => {
    const scene = Domination.forRaider(cassandra());
    scene.open({ dominator: master, outcome: 'raider-down' });
    expect(scene.records).toHaveLength(1);
    expect(scene.dominatedIds).toEqual(['cassandra']);
  });
});
describe('assets conventionnels', () => {
  it('sans assets, le chemin cible l\u2019arborescence réelle des classes', () => {
    const result = Domination.forRaider({ ...cassandra(100), classId: 'knight', variantId: '2' }).open({
      dominator: spider,
      outcome: 'raider-captured',
    });
    expect(result.asset).toBe('/images/classes/knight/2/acts/spider/scene_00001_.webp');
    expect(result.assetSource).toBe('convention');
  });

  it('sans classId ni variante, retombe sur la variante 0', () => {
    const result = Domination.forRaider({ id: 'cassandra', name: 'Cassandra', lust: 100, maxLust: 100 }).open({
      dominator: spider,
      outcome: 'raider-captured',
    });
    expect(result.asset.startsWith('/images/classes/cassandra/0/acts/spider/')).toBe(true);
  });

  it('les actes du maître suivent la même convention', () => {
    const result = Domination.forRaider({ ...cassandra(), classId: 'knight', variantId: '2' }).open({
      dominator: master,
      outcome: 'raider-down',
      act: 'oral',
    });
    expect(result.asset).toBe('/images/classes/knight/2/acts/oral/scene_00001_.webp');
  });
});
