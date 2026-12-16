import { createElement } from './dom.js';

export function layoutTalents(entries) {
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const depths = new Map();
  function depth(entry, chain = new Set()) {
    if (depths.has(entry.id)) return depths.get(entry.id);
    if (chain.has(entry.id)) return 0;
    const parents = (entry.requirements ?? []).flatMap(requirement => {
      const parent = byId.get(requirement.talentId);
      return parent ? [parent] : [];
    });
    const visiting = new Set(chain).add(entry.id);
    const value = parents.length ? 1 + Math.max(...parents.map(parent => depth(parent, visiting))) : 0;
    depths.set(entry.id, value);
    return value;
  }
  const columns = [];
  for (const entry of entries) {
    const index = depth(entry);
    (columns[index] ??= []).push(entry);
  }
  return columns.filter(Boolean);
}

export function renderTalentGraph(entries, renderNode) {
  const viewport = createElement('div', 'talent-viewport');
  viewport.tabIndex = 0;
  viewport.setAttribute('role', 'region');
  viewport.setAttribute('aria-label', 'Graphe des talents défilable');
  const graph = createElement('div', 'talent-graph');
  const columns = layoutTalents(entries);
  const namespace = 'http://www.w3.org/2000/svg';
  const lines = globalThis.document.createElementNS(namespace, 'svg');
  lines.setAttribute('aria-hidden', 'true');
  graph.append(lines);
  const positions = new Map();
  const width = 186;
  const height = 94;
  const gap = 38;
  const maxRows = Math.max(...columns.map(column => column.length));
  graph.style.width = `${columns.length * (width + gap)}px`;
  graph.style.height = `${maxRows * (height + 14) + 10}px`;
  columns.forEach((column, col) => column.forEach((entry, row) => {
    const x = 14 + col * (width + gap);
    const y = 10 + (row + (maxRows - column.length) / 2) * (height + 14);
    positions.set(entry.id, { x, y });
    const node = renderNode(entry, true);
    Object.assign(node.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, minHeight: `${height}px` });
    graph.append(node);
  }));
  for (const entry of entries) {
    const target = positions.get(entry.id);
    for (const requirement of entry.requirements ?? []) {
      const source = positions.get(requirement.talentId);
      if (!source) continue;
      const start = source.x + width;
      const mid = start + gap / 2;
      const y1 = source.y + height / 2;
      const y2 = target.y + height / 2;
      const edge = globalThis.document.createElementNS(namespace, 'path');
      edge.setAttribute('d', `M${start} ${y1} C${mid} ${y1}, ${target.x - gap / 2} ${y2}, ${target.x} ${y2}`);
      if (requirement.met) edge.classList.add('is-met');
      lines.append(edge);
    }
  }
  viewport.append(graph);
  return viewport;
}
