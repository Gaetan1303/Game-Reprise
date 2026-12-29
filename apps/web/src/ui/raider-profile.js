import { renderStatGrid } from './stat-grid.js';
import { renderEquipmentSheet } from './equipment-card.js';
import { renderProfileTabs } from './profile-tabs.js';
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
    row.append(createElement('span', 'chip chip-empty', 'À découvrir'));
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
      `Raider capturé · ${slave.charmed ? 'charmé par la luxure' : 'pris par la force'}`,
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
  const stats = (slave.statTrainings ?? []).map(stat => ({
    ...stat, description: stat.effectSummary, action: stat.trainAction,
  }));
  const grid = renderStatGrid(stats, createDungeonAction);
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

function renderLustPanel(createElement, createDungeonAction, slave) {
  const panel = createElement('div', 'lust-room-panel');
  const heading = createElement('div', 'lust-room-heading');
  heading.append(
    createElement('div', 'eyebrow', 'Commande LUST'),
    createElement('strong', undefined, `${slave.lust ?? 0} / 100`),
    createElement('small', 'muted', `État : ${slave.lustStage ?? 'calme'}`),
  );
  panel.append(heading);
  const acts = createElement('div', 'lust-act-grid');
  for (const act of slave.lustActs ?? []) {
    const card = createElement('article', 'lust-act-card');
    if (act.image) {
      const image = createElement('img');
      image.src = act.image;
      image.alt = act.title;
      image.loading = 'lazy';
      card.append(image);
    }
    card.append(createElement('h5', undefined, act.title));
    card.append(createElement('p', undefined, 'Acte LUST disponible pour cette résidente.'));
    card.append(createDungeonAction(act.action));
    acts.append(card);
  }
  if (acts.childElementCount === 0) acts.append(createElement('p', 'raider-panel-empty', 'Aucun acte LUST disponible pour cette résidente.'));
  panel.append(acts);
  if ((slave.scenes ?? []).length > 0) {
    panel.append(createElement('h4', 'lust-scenes-title', 'Scènes de domination'));
    const scenes = createElement('div', 'lust-scene-grid');
    for (const scene of slave.scenes) {
      const card = createElement('article', 'lust-scene-card');
      if (scene.image) {
        const image = createElement('img'); image.src = scene.image; image.alt = scene.title; card.append(image);
      }
      card.append(createElement('strong', undefined, scene.title), createElement('small', 'muted', scene.description ?? scene.tags?.join(' · ') ?? ''), createDungeonAction(scene.action));
      scenes.append(card);
    }
    panel.append(scenes);
  }
  return panel;
}

function renderEquipmentPanel(createDungeonAction, slave) {
  const actions = slave.actions ?? [];
  const worn = (slave.equippedItems ?? []).map(item => ({
    ...item, equipped: true,
    action: actions.find(action => action.id === 'remove-slave-item' && action.payload?.itemId === item.id),
  }));
  const available = actions.filter(action => action.id === 'give-slave-item').map(action => ({
    ...action.payload, title: action.payload?.title ?? action.label, action,
  }));
  return renderEquipmentSheet({ name: slave.name, portrait: slave.portrait, items: [...worn, ...available] }, createDungeonAction);
}

export function createRaiderProfileRenderer({ createElement, createDungeonAction }) {
  const selections = new Map();
  function renderRaiderProfileSheet(slave) {
    const sheet = createElement('article', 'raider-profile');
    sheet.append(renderHead(createElement, slave));

    if (!selections.has(slave.id)) selections.set(slave.id, {});
    sheet.append(renderProfileTabs(slave.name, [
      ['Perso', renderPersoPanel(createElement, slave)],
      ['Stats', renderStatsPanel(createElement, createDungeonAction, slave)],
      ['Pouvoirs', renderPouvoirsPanel(createElement, createDungeonAction, slave)],
      ['LUST', renderLustPanel(createElement, createDungeonAction, slave)],
      ['Équipement', renderEquipmentPanel(createDungeonAction, slave)],
    ], selections.get(slave.id)));
    const summary = createElement('aside', 'sheet-summary');
    summary.append(createElement('h4', 'sheet-title', 'État'),
      createElement('p', undefined, slave.roomId ? 'Affecté : ' + slave.roomId : 'Non affecté'),
      createElement('p', undefined, 'Duty: ' + slave.job));
    if (slave.task) summary.append(createElement('p', undefined, 'Task: ' + slave.task.replaceAll('-', ' ')));
    if (slave.lustStage) summary.append(createElement('p', undefined, 'Lust stage: ' + slave.lustStage));
    summary.append(renderStatGrid([
      { label: 'Charm', value: slave.charm }, { label: 'Obedience', value: slave.obedience },
      { label: 'Corruption', value: slave.corruption }, { label: 'Fatigue', value: slave.fatigue },
    ]));
    sheet.append(summary);
    return sheet;
  }

  return { renderRaiderProfileSheet };
}
