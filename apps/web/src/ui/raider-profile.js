const TAB_DEFS = [
  { id: 'perso', label: 'Perso' },
  { id: 'stats', label: 'Stats' },
  { id: 'pouvoirs', label: 'Pouvoirs' },
  { id: 'equipement', label: 'Équipement' },
];

const EQUIPMENT_ACTION_IDS = new Set(['give-slave-item', 'remove-slave-item']);

export function isEquipmentAction(action) {
  return EQUIPMENT_ACTION_IDS.has(action.id);
}

function clampPercent(value, max) {
  if (max <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, (value / max) * 100));
}

function renderVitalBar(createElement, { label, value, max, kind }) {
  const row = createElement('div', 'raider-vital');
  const head = createElement('div', 'raider-vital-head');
  head.append(
    createElement('span', undefined, label),
    createElement('strong', undefined, `${value} / ${max}`),
  );
  const bar = createElement('div', 'raider-vital-bar');
  const fill = createElement('div', `raider-vital-fill raider-vital-${kind}`);
  fill.style.width = `${clampPercent(value, max)}%`;
  bar.append(fill);
  row.append(head, bar);
  return row;
}

function renderChips(createElement, entries, className) {
  const row = createElement('div', 'chip-row');
  for (const entry of entries) {
    row.append(createElement('span', `chip${className === undefined ? '' : ` ${className}`}`, entry.label));
  }
  if (entries.length === 0) {
    row.append(createElement('span', 'chip chip-empty', 'None'));
  }
  return row;
}

function renderEntryRow(createElement, label, content) {
  const row = createElement('div', 'raider-entry-row');
  row.append(createElement('span', 'raider-entry-label', label), content);
  return row;
}

function renderHead(createElement, slave) {
  const head = createElement('header', 'raider-profile-head');
  const portrait = createElement('figure', 'raider-portrait');
  if (slave.portrait) {
    const image = createElement('img', 'raider-portrait-image');
    image.src = slave.portrait;
    image.alt = `${slave.name} portrait`;
    portrait.append(image);
  } else {
    portrait.append(createElement('span', 'raider-portrait-fallback', '✦'));
  }
  portrait.append(createElement('span', 'raider-portrait-level', `Nv ${slave.level}`));
  head.append(portrait);

  const identity = createElement('div', 'raider-identity');
  identity.append(createElement('p', 'raider-kicker', slave.archetype ?? 'Unknown Archetype'));
  identity.append(createElement('h4', 'raider-name', slave.name));
  identity.append(createElement(
    'p',
    'raider-progression',
    `Level ${slave.level} · Experience ${slave.experience}/${slave.experienceToNextLevel}` +
      ` · ${slave.trainingPoints} Training Point${slave.trainingPoints === 1 ? '' : 's'}`,
  ));
  if (slave.originRaiderId) {
    identity.append(createElement(
      'p',
      'raider-origin',
      `Captured raider · ${slave.charmed ? 'charmed by lust' : 'taken by force'}`,
    ));
  }
  const vitals = createElement('div', 'raider-vitals');
  if (typeof slave.raidMaxHp === 'number') {
    vitals.append(renderVitalBar(createElement, {
      label: 'Defense HP',
      value: slave.raidHp ?? slave.raidMaxHp,
      max: slave.raidMaxHp,
      kind: 'hp',
    }));
  }
  if (typeof slave.lust === 'number') {
    vitals.append(renderVitalBar(createElement, {
      label: 'Lust',
      value: slave.lust,
      max: 100,
      kind: 'lust',
    }));
  }
  if (vitals.childElementCount > 0) {
    identity.append(vitals);
  }
  head.append(identity);
  return head;
}

function renderPersoPanel(createElement, slave) {
  const panel = createElement('div', 'raider-panel-entry-list');
  panel.append(renderEntryRow(
    createElement,
    'Traits',
    renderChips(createElement, slave.physicalTraits ?? []),
  ));
  panel.append(renderEntryRow(
    createElement,
    'Affinités',
    renderChips(createElement, slave.kinks ?? []),
  ));
  panel.append(renderEntryRow(
    createElement,
    'Répulsions',
    renderChips(createElement, slave.turnOffs ?? [], 'chip-off'),
  ));
  return panel;
}

function renderStatsPanel(createElement, createDungeonAction, slave) {
  const grid = createElement('div', 'raider-stat-grid');
  for (const stat of slave.statTrainings ?? []) {
    const card = createElement('article', 'raider-stat-card');
    const head = createElement('div', 'raider-stat-head');
    head.append(
      createElement('span', 'raider-stat-name', stat.label),
      createElement('strong', undefined, `${stat.value}/${stat.max}`),
    );
    const bar = createElement('div', 'raider-stat-bar');
    const fill = createElement('div', 'raider-stat-fill');
    fill.style.width = `${clampPercent(stat.value, stat.max)}%`;
    bar.append(fill);
    card.append(head, bar);
    card.append(createElement('p', 'raider-stat-effects', stat.effectSummary));
    if (stat.trainAction) {
      card.append(createDungeonAction(stat.trainAction));
    }
    grid.append(card);
  }
  if (grid.childElementCount === 0) {
    grid.append(createElement('p', 'raider-panel-empty', 'No characteristics are trainable yet.'));
  }
  return grid;
}

function renderPouvoirsPanel(createElement, createDungeonAction, slave) {
  const list = createElement('div', 'raider-skill-list');
  for (const skill of slave.skills ?? []) {
    const card = createElement('article', 'raider-skill-card');
    const head = createElement('h5', undefined, skill.title);
    head.append(createElement('span', undefined, `Rang ${skill.rank}/${skill.maxRank}`));
    card.append(head);
    card.append(createElement('p', undefined, skill.effectSummary));
    if (skill.trainAction) {
      card.append(createDungeonAction(skill.trainAction));
    }
    list.append(card);
  }
  for (const scene of slave.scenes ?? []) {
    const card = createElement('article', 'raider-skill-card raider-scene-card');
    card.append(createElement('h5', undefined, scene.title));
    card.append(createElement('p', undefined, `Tags: ${scene.tags.join(', ')}`));
    card.append(createDungeonAction(scene.action));
    list.append(card);
  }
  if (list.childElementCount === 0) {
    list.append(createElement('p', 'raider-panel-empty', 'No powers learned yet.'));
  }
  return list;
}

function renderEquipmentPanel(createElement, createDungeonAction, slave) {
  const layout = createElement('div', 'raider-equipment-layout');

  const equipped = createElement('div', 'raider-slot-list');
  equipped.append(createElement('h5', 'raider-equipment-title', 'Objets portés'));
  const equippedItems = slave.equippedItems ?? [];
  for (const item of equippedItems) {
    const removeAction = (slave.actions ?? []).find(
      (action) => action.id === 'remove-slave-item' && action.payload?.itemId === item.id,
    );
    const card = createElement('article', `raider-slot-card raider-rarity-${item.rarity}`);
    if (item.image) {
      const art = createElement('img', 'raider-slot-art');
      art.src = item.image;
      art.alt = item.title;
      card.append(art);
    }
    const body = createElement('div', 'raider-slot-body');
    body.append(createElement('span', 'raider-slot-name', item.title));
    body.append(createElement('span', 'raider-slot-rarity', item.rarity));
    body.append(createElement('span', 'raider-slot-effects', item.description));
    card.append(body);
    if (removeAction) {
      card.append(createDungeonAction(removeAction));
    }
    equipped.append(card);
  }
  if (equippedItems.length === 0) {
    equipped.append(createElement('p', 'raider-panel-empty', 'She carries no equipment yet.'));
  }
  layout.append(equipped);

  const available = createElement('div', 'raider-gift-list');
  available.append(createElement('h5', 'raider-equipment-title', 'Offrir depuis le donjon'));
  for (const action of (slave.actions ?? []).filter(isEquipmentAction)) {
    const card = createElement('article', 'raider-gift-card');
    card.append(createDungeonAction(action));
    if (!action.enabled && action.disabledReason) {
      card.append(createElement('span', 'disabled-reason', action.disabledReason));
    }
    available.append(card);
  }
  if (available.childElementCount === 1) {
    available.append(createElement('p', 'raider-panel-empty', 'Nothing to offer her right now.'));
  }
  layout.append(available);
  return layout;
}

export function createRaiderProfileRenderer({ createElement, createDungeonAction }) {
  function renderRaiderProfileSheet(slave) {
    const sheet = createElement('article', 'raider-profile');
    sheet.append(renderHead(createElement, slave));

    const tabStrip = createElement('nav', 'raider-tab-strip');
    tabStrip.setAttribute('role', 'tablist');
    const panels = createElement('div', 'raider-tab-panels');
    const panelRenderers = {
      perso: () => renderPersoPanel(createElement, slave),
      stats: () => renderStatsPanel(createElement, createDungeonAction, slave),
      pouvoirs: () => renderPouvoirsPanel(createElement, createDungeonAction, slave),
      equipement: () => renderEquipmentPanel(createElement, createDungeonAction, slave),
    };

    for (const [index, tab] of TAB_DEFS.entries()) {
      const button = createElement('button', 'raider-tab');
      button.type = 'button';
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
      button.append(createElement('span', undefined, tab.label));
      const panel = createElement('div', 'raider-tab-panel');
      panel.hidden = index !== 0;
      panel.dataset.tab = tab.id;
      panel.append(panelRenderers[tab.id]());
      button.addEventListener('click', () => {
        for (const other of tabStrip.querySelectorAll('.raider-tab')) {
          other.setAttribute('aria-selected', other === button ? 'true' : 'false');
        }
        for (const other of panels.querySelectorAll('.raider-tab-panel')) {
          other.hidden = other.dataset.tab !== tab.id;
        }
      });
      tabStrip.append(button);
      panels.append(panel);
    }

    sheet.append(tabStrip, panels);
    return sheet;
  }

  return { renderRaiderProfileSheet };
}
