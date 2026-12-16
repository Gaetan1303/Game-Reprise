import { describe, expect, it } from 'vitest';
import { layoutTalents } from './talent-graph.js';

describe('Placement des arbres de talents', () => {
  it('donne des colonnes stables et conserve les ponts entre branches', () => {
    const node = (id, parents = []) => ({ id, requirements: parents.map(talentId => ({ talentId })) });
    const entries = [
      node('pont', ['droite', 'gauche']), node('tronc'),
      node('gauche', ['tronc']), node('droite', ['tronc']), node('indépendant'),
    ];
    expect(layoutTalents(entries).map(column => column.map(entry => entry.id))).toEqual([
      ['tronc', 'indépendant'], ['gauche', 'droite'], ['pont'],
    ]);
    expect(layoutTalents(entries.filter(entry => entry.id === 'pont'))).toEqual([[entries[0]]]);
  });
});
