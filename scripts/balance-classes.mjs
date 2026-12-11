import { writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true } });
try {
  const { balanceSamples, hybridSamples } = await server.ssrLoadModule('/apps/api/src/game/soul/balance.ts');
  const { soulPaths } = await server.ssrLoadModule('/packages/content/src/soul.ts');
  const lines = [
    '# Simulation des voies', '',
    'Chaque stratégie joue les 18 signatures pendant 30 jours avec les graines 7, 73 et 137. Les deux premières stratégies commencent avec un piège et un garde gobelin. La troisième dépense une partie de l’or initial pour ajouter deux collets et deux gardes à une défense initiale composée d’une rune de feu et d’un gobelin. Les trois conservent leurs talents initiaux.', '',
    'La première stratégie lance le premier pouvoir de voie disponible. La seconde utilise aussi les sorts historiques et Frappe de l’ombre lorsque les pouvoirs de voie sont indisponibles. Les deux passent la main après épuisement des actions.', '',
    'Reproduire le rapport depuis la racine avec `node scripts/balance-classes.mjs`.', '',
  ];
  for (const strategy of ['origin','combined','fortified']) {
    const samples = balanceSamples(30,[7,73,137],strategy);
    lines.push(strategy === 'origin' ? '## Pouvoirs de voie seuls' : strategy === 'combined' ? '## Défense combinée' : '## Trois salles fortifiées','',
      '| Voie | Raiders vaincues / rencontrées | Sorts de voie lancés par partie (min.–max.) | Or final médian |',
      '|---|---:|---:|---:|');
    for (const path of soulPaths) {
      const rows = samples.filter(row=>row.signatureId.startsWith(path.id+'.'));
      const sum = key => rows.reduce((total,row)=>total+row[key],0);
      const casts = rows.map(row=>row.casts);
      const gold = rows.map(row=>row.gold).sort((a,b)=>a-b);
      const median = (gold[Math.floor((gold.length-1)/2)]+gold[Math.floor(gold.length/2)])/2;
      lines.push('| '+[path.title,sum('defeated')+' / '+sum('raiders'),Math.min(...casts)+'–'+Math.max(...casts),median].join(' | ')+' |');
    }
    lines.push('');
  }
  lines.push('## Comparaison pure et hybride','','Parties de niveau 12, même défense, mêmes graines et 200 points de maîtrise. La configuration pure place les 200 points dans la première voie. La configuration hybride en place 100 dans chaque voie, dispose des deux signatures et donne la priorité au sort hybride disponible. Le Passage dimensionnel agit en ville, hors de ce scénario.','',
    '| Configuration | Raiders vaincues / rencontrées · pure | Raiders vaincues / rencontrées · hybride |','|---|---:|---:|');
  const comparisons=hybridSamples(30,[7,73,137]);
  for(const title of new Set(comparisons.map(row=>row.title))) {
    const totals = [false,true].map(mixed=>{
      const rows=comparisons.filter(row=>row.title===title && row.mixed===mixed);
      return rows.reduce((sum,r)=>sum+r.defeated,0)+' / '+rows.reduce((sum,r)=>sum+r.raiders,0);
    });
    lines.push('| '+[title,...totals].join(' | ')+' |');
  }
  lines.push('');
  await writeFile('docs/classes-equilibrage.md',lines.join('\n'));
} finally {
  await server.close();
}
