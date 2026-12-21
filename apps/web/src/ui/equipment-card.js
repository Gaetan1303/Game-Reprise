import { createArtwork, createElement } from './dom.js';

const SLOT_LABELS = {
  helm: 'Heaume',
  shoulders: 'Épaulières',
  chest: 'Plastron',
  leggings: 'Jambières',
  boots: 'Bottes',
  weapon: 'Arme',
  relic: 'Relique',
  seal: 'Sceau',
};

const EFFECT_LABELS = {
  shadowStrikeDamage: 'Dégâts Frappe Ombre',
  defenseHp: 'PV supplémentaires en combat urbain solo',
  spellMagnitudePercent: 'Puissance des sorts',
  captureExperienceBonusPercent: 'Bonus XP de capture',
};

export function renderEquipmentSheet({
  name,
  portrait,
  items,
  loadouts = [],
  createLoadoutAction,
}, renderAction) {
  const sheet = createElement('section', 'gear-sheet');
  sheet.setAttribute('aria-label', name + ' · Equipment');
  const figure = createElement('div', 'gear-figure');
  const art = createElement('figure', 'gear-portrait');
  if (portrait) art.append(createArtwork(portrait, name, 'gear-character'));
  art.append(createElement('figcaption', undefined, name));
  figure.append(art);
  const inventory = createElement('div', 'gear-inventory');
  const loadoutBar = createElement('div', 'gear-loadouts');
  for (const loadout of loadouts) {
    const control = renderAction(loadout.activateAction);
    if (loadout.active) control.querySelector('button')?.setAttribute('aria-current', 'true');
    const rename = createElement('button', 'action-button', 'Renommer');
    rename.type = 'button';
    rename.addEventListener('click', () => {
      const name = globalThis.prompt('Nom de la configuration', loadout.name);
      if (name === null || name.trim() === '') return;
      const action = {
        ...loadout.renameAction,
        payload: { loadoutId: loadout.id, name: name.trim() },
      };
      const execute = renderAction(action);
      execute.querySelector('button')?.click();
    });
    loadoutBar.append(control, rename, renderAction(loadout.deleteAction));
  }
  if (createLoadoutAction) loadoutBar.append(renderAction(createLoadoutAction));
  const filters = createElement('div', 'gear-filters');
  const search = createElement('input', 'gear-search');
  search.type = 'search';
  search.placeholder = 'Rechercher un objet';
  search.setAttribute('aria-label', 'Rechercher un objet');
  const rarity = createElement('select', 'gear-rarity');
  rarity.setAttribute('aria-label', 'Filtrer par rareté');
  rarity.append(new globalThis.Option('Toutes les raretés', ''));
  for (const value of ['N', 'R', 'SR', 'SSR', 'UR', 'EX']) {
    rarity.append(new globalThis.Option(value, value));
  }
  filters.append(search, rarity);
  const tiles = createElement('div', 'gear-grid');
  const detail = createElement('section', 'gear-detail');
  const pagination = createElement('div', 'gear-pagination');
  const buttons = [];
  let page = 0;
  function select(item) {
    for (const [button, candidate] of buttons) button.setAttribute('aria-pressed', String(candidate === item));
    const heading = createElement('div', 'gear-detail-heading');
    if (item.image) heading.append(createArtwork(item.image, '', 'gear-detail-art'));
    const title = createElement('div');
    title.append(createElement('h4', undefined, item.title),
      createElement('span', 'gear-meta', `${item.rarity ?? 'Équipement'} · ${item.slot ?? ''}`));
    heading.append(title);
    detail.replaceChildren(heading);
    if (item.description) detail.append(createElement('p', undefined, item.description));
    const current = items.find(candidate =>
      candidate.equipped && candidate.slot === item.slot && candidate.id !== item.id);
    const effectList = createElement('dl', 'gear-effects');
    for (const [key, label] of Object.entries(EFFECT_LABELS)) {
      const next = item.effects?.[key] ?? 0;
      const before = current?.effects?.[key] ?? 0;
      if (next === 0 && before === 0) continue;
      effectList.append(createElement('dt', undefined, label));
      effectList.append(createElement('dd', undefined,
        current ? `${before} → ${next} (${next - before >= 0 ? '+' : ''}${next - before})` : `${next}`));
    }
    if (effectList.children.length) detail.append(effectList);
    if (item.action) detail.append(renderAction(item.action));
  }
  function itemButton(item, style) {
    const button = createElement('button', style);
    button.type = 'button';
    button.setAttribute('aria-label', item.title);
    button.dataset.rarity = item.rarity ?? 'Commun';
    button.title = item.title;
    if (item.image) button.append(createArtwork(item.image, '', 'gear-item-art'));
    button.append(createElement('span', undefined, item.title));
    button.addEventListener('click', () => select(item));
    buttons.push([button, item]);
    return button;
  }
  const slotIds = ['helm', 'shoulders', 'chest', 'leggings', 'boots', 'weapon', 'relic', 'seal'];
  for (const [index, slotId] of slotIds.entries()) {
    const item = items.find(candidate => candidate.equipped && candidate.slot === slotId);
    const slot = item
      ? itemButton(item, 'gear-slot is-equipped')
      : createElement('span', 'gear-slot', SLOT_LABELS[slotId]);
    slot.style.gridArea = 's' + index;
    if (!item) slot.setAttribute('aria-hidden', 'true');
    figure.append(slot);
  }
  function renderItems() {
    tiles.replaceChildren();
    const query = search.value.trim().toLowerCase();
    const rarityValue = rarity.value;
    const filtered = items.filter(item =>
      (!query || item.title.toLowerCase().includes(query)) &&
      (!rarityValue || item.rarityTier === rarityValue));
    const pageSize = 15;
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    page = Math.min(page, pages - 1);
    const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
    for (const item of visible) {
      tiles.append(itemButton(item, 'gear-tile' + (item.equipped ? ' is-equipped' : '')));
    }
    pagination.replaceChildren();
    if (pages > 1) {
      const previous = createElement('button', 'action-button', 'Précédent');
      previous.type = 'button';
      previous.disabled = page === 0;
      previous.addEventListener('click', () => { page -= 1; renderItems(); });
      const next = createElement('button', 'action-button', 'Suivant');
      next.type = 'button';
      next.disabled = page >= pages - 1;
      next.addEventListener('click', () => { page += 1; renderItems(); });
      pagination.append(previous, createElement('span', undefined, `${page + 1}/${pages}`), next);
    }
  }
  search.addEventListener('input', () => { page = 0; renderItems(); });
  rarity.addEventListener('change', () => { page = 0; renderItems(); });
  renderItems();
  if (items.length) select(items.find(item => item.equipped) ?? items[0]);
  else detail.append(createElement('p', undefined, 'No equipment available.'));
  inventory.append(loadoutBar, filters, tiles, pagination, detail);
  sheet.append(figure, inventory);
  return sheet;
}
