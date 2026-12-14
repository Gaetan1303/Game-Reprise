import { resolveApiAssetUrl } from '../game-api.js';
import { createElement } from './dom.js';

export function playerPortraitUrl(hero) {
  const url = hero?.portrait?.url ?? hero?.portraits?.[0]?.url;
  return url ? resolveApiAssetUrl(url) : null;
}

export function renderPlayerResources({ mana, energy, le }) {
  const list = createElement('dl', 'player-resources');
  for (const [label, value] of [['Mana', mana], ['Énergie', energy], ['Essence', le]]) {
    const entry = createElement('div');
    entry.append(createElement('dt', undefined, label), createElement('dd', undefined, String(value)));
    list.append(entry);
  }
  return list;
}
