import { createElement, createArtwork } from './dom.js';
import { renderTalentGraph } from './talent-graph.js';

const FAMILIES = [
  ['essence', 'Magie / Essence', '◇', '/images/icons/families/essence.webp'],
  ['transfuge', 'Transfuge', '⌘', '/images/icons/families/transfuge.webp'],
  ['spirit', 'Esprit', '✧', '/images/icons/families/esprit.webp'],
  ['lust', 'LUST', '◈'],
  ['general', 'Général', '✦'],
];
const SIN_ICONS = {
  Luxure: '/images/icons/lust_icon.webp', Gourmandise: '/images/icons/grow_icon.webp',
  Avarice: '/images/icons/treasure_icon.webp', Orgueil: '/images/icons/trophy_icon.webp',
  Envie: '/images/icons/perception.webp', Colère: '/images/icons/fiery.webp',
  Paresse: '/images/icons/drowsy_icon.webp',
};

const FILTERS = [
  ['all', 'Tous les états'],
  ['owned', 'Acquis'],
  ['available', 'À apprendre ou améliorer'],
  ['locked', 'Verrouillés'],
  ['prepared', 'Préparés ou équipés'],
  ['declared', 'Capacités à développer'],
];

const UPGRADE_ACTIONS = new Set(['unlock-skill', 'upgrade-skill', 'upgrade-spell', 'purchase-spell', 'sin-learn']);
const isUpgrade = action => UPGRADE_ACTIONS.has(action.id) || action.payload?.mode === 'learn';
const obtainable = entry => entry.actions.some(action => isUpgrade(action) && action.enabled);
const normalized = text => text.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu, '');

function status(entry) {
  if (entry.owned) {
    if (entry.rank !== undefined && entry.rank === entry.maxRank) return 'Rang maximal';
    if (obtainable(entry)) return 'Améliorable';
    return 'Acquis';
  }
  if (obtainable(entry)) return 'Disponible';
  return 'Verrouillé';
}

function selectField(label, items, value, onChange) {
  const field = createElement('label', 'progression-field', label);
  const select = createElement('select', 'progression-input');
  for (const [id, title] of items) {
    const option = createElement('option', undefined, title);
    option.value = id;
    select.append(option);
  }
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  field.append(select);
  return field;
}

function appendList(container, title, values) {
  if (!values?.length) return;
  const list = createElement('ul');
  list.append(...values.map(value => createElement('li', undefined, value)));
  container.append(createElement('h4', undefined, title), list);
}

export function renderHeroProgression(dungeon, selection, createAction, { tree = false, openTalent, magic = false, prepare = false } = {}) {
  const hero = dungeon.hero;
  const heading = tree ? 'Arbres de talents' : prepare ? 'Compétences et grimoire' : magic ? 'Magie et grimoire' : 'Skills';
  const section = createElement('section', 'hero-progression-view');
  const header = createElement('header', 'progression-heading');
  header.append(createElement('h2', undefined, heading),
    createElement('p', undefined, `${hero.name} · Niveau ${hero.level} · ${hero.skillPoints} PG · ${dungeon.mana} mana`));
  if (!tree) header.append(createElement('p', 'muted', prepare ? 'Apprenez ou améliorez vos compétences, préparez vos pouvoirs et équipez vos talents.' : magic ?
    'Consultez les sorts connus et leurs restrictions. La préparation se fait au Sanctuaire.' :
    'Parcourez les capacités du héros, leurs effets et les conditions pour les utiliser.'));
  section.append(header);
  if (!hero.progression) {
    section.append(createElement('p', 'info-card', 'La progression du héros est indisponible. Actualisez la partie pour réessayer.'));
    return { section };
  }

  const { invested, ledger } = hero.progression;
  if (!tree && !magic && !prepare) {
    const summary = createElement('div', 'progression-ledger');
    if (invested) {
      summary.append(createElement('p', 'muted',
        `PG investis · talents ${invested.general} · péchés ${invested.sins} · pouvoirs ${invested.powersPg} PG / ${invested.powersPs} PS`));
    }
    if (ledger?.recent?.length) {
      const title = createElement('h3', undefined, 'Dernières récompenses');
      const list = createElement('ul', 'progression-rewards');
      for (const record of ledger.recent.slice(0, 5)) {
        const amount = [
          record.generalPoints ? `${record.generalPoints} PG` : null,
          record.specializationPoints ? `${record.specializationPoints} PS` : null,
          record.statPoints ? `${record.statPoints} points de caractéristiques` : null,
        ].filter(Boolean).join(' + ');
        list.append(createElement('li', undefined, `Jour ${record.day} · ${record.sourceType || 'jalon'} · +${amount || '0'}`));
      }
      summary.append(title, list);
    }
    if (ledger?.experience?.length) {
      const list = createElement('ul', 'progression-rewards');
      for (const record of ledger.experience.slice(0, 5)) {
        list.append(createElement('li', undefined, `Jour ${record.day} · ${record.sourceType} · +${record.amount} XP`));
      }
      summary.append(createElement('h3', undefined, 'Expérience récente'), list);
    }
    if (ledger?.spending?.length) {
      const list = createElement('ul', 'progression-rewards');
      for (const record of ledger.spending.slice(0, 5)) {
        const label = hero.progression.entries.find(entry => entry.id === record.sourceId)?.title ?? record.sourceId;
        const costs = [
          [record.generalPoints, 'PG'], [record.specializationPoints, 'PS'], [record.statPoints, 'carac.'],
        ].filter(([value]) => value !== 0).map(([value, unit]) => `${value > 0 ? '−' : '+'}${Math.abs(value)} ${unit}`);
        list.append(createElement('li', undefined, `Jour ${record.day} · ${label} · ${costs.join(' / ')}`));
      }
      summary.append(createElement('h3', undefined, 'Dernières dépenses et remboursements'), list);
    }
    if (summary.childNodes.length) section.append(summary);
  }

  const sanctuaryAction = action => isUpgrade(action) || ['toggle-prepared-spell', 'equip-skill', 'unequip-skill'].includes(action.id) ||
    ['prepare', 'reset-talent'].includes(action.payload?.mode);
  const entries = hero.progression.entries.filter(entry => (!tree || entry.talent) && (!magic || entry.magic) &&
    (!prepare || entry.actions.some(sanctuaryAction)));
  const families = (magic || prepare) ? FAMILIES.filter(([id]) => entries.some(entry => entry.family === id)) : FAMILIES;
  selection.family ??= tree ? 'general' : families[0]?.[0] ?? 'general';
  selection.query ??= '';
  selection.filter ??= 'all';
  const familyBar = createElement('div', 'progression-families');
  const sinWheel = createElement('nav', 'sin-tree-roulette');
  sinWheel.setAttribute('aria-label', 'Arbres des Péchés');
  familyBar.setAttribute('role', 'group');
  familyBar.setAttribute('aria-label', 'Famille');
  const toolbar = createElement('div', 'progression-toolbar');
  const groupFilters = createElement('div', 'progression-group-filters');
  const searchLabel = createElement('label', 'progression-field', 'Rechercher');
  const search = createElement('input', 'progression-input');
  search.type = 'search';
  search.value = selection.query;
  searchLabel.append(search);
  const stateField = selectField('État', FILTERS, selection.filter, value => { selection.filter = value; renderResults(); });
  const contextField = createElement('div', 'progression-group-filters');
  toolbar.append(groupFilters, searchLabel, stateField, contextField);
  if (tree) toolbar.append(selectField('Présentation', [['graph', 'Graphe'], ['list', 'Liste']], selection.mode ?? 'graph',
    value => { selection.mode = value; renderResults(); }));
  const summary = createElement('p', 'progression-path-summary');
  summary.setAttribute('role', 'status');
  const pathDescription = createElement('p', 'progression-path-summary');
  const layout = createElement('div', 'progression-layout');
  const catalog = createElement('div', 'progression-results');
  const details = createElement('aside', 'progression-detail');
  details.setAttribute('aria-label', 'Détails de la sélection');
  layout.append(catalog, details);
  section.append(familyBar, sinWheel, toolbar, summary, pathDescription, layout);

  function renderDetails(entry) {
    details.replaceChildren();
    if (!entry) {
      details.append(createElement('p', 'muted', 'Aucun résultat pour cette sélection.'));
      return;
    }
    const meta = [entry.group, entry.branch, entry.kind, entry.tier].filter(Boolean).join(' · ');
    const title = createElement('h3', undefined, entry.title);
    title.tabIndex = -1;
    details.append(createElement('p', 'progression-meta', meta), title);
    if (entry.description) details.append(createElement('p', undefined, entry.description));
    const facts = [
      status(entry), entry.rank === undefined ? undefined : `Rang ${entry.rank}/${entry.maxRank}`,
      entry.preparation, entry.active ? 'Actif selon le contexte' : entry.owned && entry.active === false ? 'Inactif' : undefined,
    ];
    details.append(createElement('p', 'progression-state', facts.filter(Boolean).join(' · ')));
    if (entry.availability === 'declared') {
      const reason = entry.actions.find(action => action.disabledReason)?.disabledReason ??
        'Cette capacité n’a pas encore de commande jouable.';
      details.append(createElement('p', 'progression-notice', reason));
    }
    if (entry.cost) details.append(createElement('p', 'progression-cost', `Coût · ${entry.cost}`));
    appendList(details, entry.active ? 'Effets en jeu' : entry.owned ? 'Effets du rang acquis' : 'Effets en jeu après activation', entry.currentEffects);
    appendList(details, 'Effets au prochain rang', entry.nextEffects);
    if (entry.requirements?.length) {
      const list = createElement('ul');
      for (const requirement of entry.requirements) {
        const word = requirement.met ? 'Satisfait' : 'Requis';
        const item = createElement('li', undefined, `${word} · ${requirement.label}`);
        const target = entries.find(candidate => candidate.id === requirement.talentId);
        if (target) {
          const jump = createElement('button', 'progression-link', 'Voir le talent');
          jump.type = 'button';
          jump.addEventListener('click', () => focusEntry(target));
          item.append(jump);
        }
        list.append(item);
      }
      details.append(createElement('h4', undefined, 'Prérequis'), list);
    }
    appendList(details, 'Conditions d’utilisation', entry.restrictions);
    const actions = createElement('div', 'progression-actions');
    actions.append(...entry.actions.filter(action => !prepare || sanctuaryAction(action)).map(createAction));
    if (openTalent && entry.talent) {
      const jump = createElement('button', 'action-button', 'Voir dans les arbres de talents');
      jump.type = 'button';
      jump.addEventListener('click', () => openTalent(entry));
      actions.append(jump);
    }
    details.append(actions);
  }

  function renderNode(entry, node = false, expandable = false) {
    const button = createElement(expandable ? 'summary' : 'button', `progression-card${node ? ' talent-node' : ''}`);
    if (expandable) button.setAttribute('role', 'button');
    else button.type = 'button';
    button.dataset.entry = entry.id;
    button.dataset.state = entry.owned ? 'owned' : obtainable(entry) ? 'available' : 'locked';
    const selected = selection.id === entry.id;
    button.setAttribute('aria-pressed', String(selected));
    const icon = entry.image ?
      createArtwork(entry.image, '', 'progression-icon', '/images/icons/spell_icon.webp') :
      createElement('span', 'progression-icon', selectedFamily()[2]);
    icon.setAttribute('aria-hidden', 'true');
    const text = createElement('span', 'progression-card-copy');
    text.append(createElement('strong', undefined, entry.title),
      createElement('small', 'progression-meta', [entry.tier ?? entry.kind, entry.rank === undefined ? undefined : `Rang ${entry.rank}/${entry.maxRank}`].filter(Boolean).join(' · ')),
      createElement('small', 'progression-state', [status(entry), node ? undefined : entry.preparation, node ? undefined : entry.cost].filter(Boolean).join(' · ')));
    button.append(icon, text);
    button.addEventListener('click', () => {
      selection.id = entry.id;
      for (const card of catalog.querySelectorAll('[data-entry]')) {
        card.setAttribute('aria-pressed', String(card === button));
      }
      renderDetails(entry);
    });
    return button;
  }

  function selectedFamily() {
    return FAMILIES.find(([id]) => id === selection.family) ?? FAMILIES[0];
  }

  function renderResults() {
    const query = normalized(search.value.trim());
    const matching = entries.filter(entry => entry.family === selection.family &&
      (!selection.group || entry.group === selection.group) &&
      (!selection.branch || entry.branch === selection.branch) &&
      (!selection.context || entry.contexts?.includes(selection.context)) &&
      (!query || normalized([entry.title, entry.description, entry.group, entry.branch].filter(Boolean).join(' ')).includes(query)) &&
      ({
        owned: entry.owned,
        available: obtainable(entry),
        locked: !entry.owned && !obtainable(entry),
        prepared: entry.prepared === true,
        declared: entry.availability !== 'functional',
      }[selection.filter] ?? true));
    const entry = matching.find(item => item.id === selection.id) ?? matching[0];
    selection.id = entry?.id;
    const path = hero.progression.paths[selection.group];
    pathDescription.textContent = path?.description ?? '';
    pathDescription.hidden = !path?.description;
    const count = `${matching.length} ${tree ? 'talents' : 'compétences'}`;
    summary.textContent = path ? `${path.active ? 'Voie active' : 'Voie inactive'} · ${path.mastery} maîtrise · ${path.specialization} PS · ${count}` : count;
    const visibleIds = new Set(matching.map(item => item.id));
    const connected = matching.some(item => item.requirements?.some(req => visibleIds.has(req.talentId)));
    if (matching.length && tree && selection.mode !== 'list' && !connected) summary.textContent += ' · Aucun lien de prérequis individuel dans cette sélection.';
    if (matching.length && tree && selection.mode !== 'list' && connected) {
      catalog.replaceChildren(renderTalentGraph(matching, renderNode));
    } else {
      const cards = createElement('div', 'progression-cards');
      cards.append(...matching.map(item => {
        if (tree || !item.description) return renderNode(item);
        const card = createElement('details', 'progression-fold');
        card.append(renderNode(item, false, true), createElement('p', 'progression-excerpt', item.description));
        return card;
      }));
      catalog.replaceChildren(cards);
    }
    renderDetails(entry);
  }

  function refreshFilters() {
    for (const button of familyBar.children) button.setAttribute('aria-pressed', String(button.dataset.family === selection.family));
    const matching = entries.filter(entry => entry.family === selection.family);
    const groups = [...new Set(matching.map(entry => entry.group))];
    sinWheel.hidden = !tree || selection.family !== 'lust';
    sinWheel.replaceChildren();
    if (!sinWheel.hidden) for (const group of groups) {
      const option = createElement('button', 'sin-tree-choice');
      option.type = 'button';
      option.setAttribute('aria-pressed', String(group === selection.group));
      option.setAttribute('aria-label', `Arbre ${group}`);
      const symbol = createElement('img');
      symbol.src = SIN_ICONS[group] ?? '/images/icons/lust_icon.webp';
      symbol.alt = '';
      option.append(symbol, createElement('span', undefined, group));
      option.addEventListener('click', () => { selection.group = group; refreshFilters(); });
      sinWheel.append(option);
    }
    if (!groups.includes(selection.group)) selection.group = tree ? groups[0] ?? '' : '';
    const branches = [...new Set(matching.filter(entry => !selection.group || entry.group === selection.group)
      .map(entry => entry.branch).filter(Boolean))];
    if (!branches.includes(selection.branch)) selection.branch = '';
    const groupOptions = groups.map(group => [group, group]);
    if (!tree) groupOptions.unshift(['', 'Toutes']);
    groupFilters.replaceChildren(selectField(tree ? 'Arbre ou voie' : 'Origine', groupOptions, selection.group, value => {
      selection.group = value;
      selection.branch = '';
      refreshFilters();
      groupFilters.querySelector('select')?.focus();
    }));
    const availableContexts = [...new Set(matching.flatMap(entry => entry.contexts ?? []))];
    if (!availableContexts.includes(selection.context)) selection.context = '';
    contextField.replaceChildren();
    contextField.hidden = availableContexts.length === 0;
    if (availableContexts.length) contextField.append(selectField('Contexte', [['', 'Tous'], ...availableContexts.map(context => [context, context])],
      selection.context, value => { selection.context = value; renderResults(); }));
    if (branches.length) groupFilters.append(selectField('Branche ou spécialisation', [['', 'Toutes'], ...branches.map(branch => [branch, branch])],
      selection.branch, value => { selection.branch = value; renderResults(); }));
    renderResults();
  }

  function focusEntry(entry) {
    Object.assign(selection, { family: entry.family, group: entry.group, branch: '', context: '', query: '', filter: 'all', id: entry.id });
    search.value = '';
    stateField.querySelector('select').value = 'all';
    refreshFilters();
    [...catalog.querySelectorAll('[data-entry]')].find(card => card.dataset.entry === entry.id)?.focus();
  }

  for (const [id, label, icon, image] of families) {
    const button = createElement('button', 'progression-family');
    button.type = 'button';
    button.dataset.family = id;
    const symbol = image ? createArtwork(image, '', 'progression-family-icon') : createElement('span', undefined, icon);
    symbol.setAttribute('aria-hidden', 'true');
    button.append(symbol, createElement('span', undefined, label));
    button.addEventListener('click', () => {
      if (id === selection.family) return;
      Object.assign(selection, { family: id, group: undefined, branch: '', context: '', id: undefined });
      refreshFilters();
    });
    familyBar.append(button);
  }
  search.addEventListener('input', () => { selection.query = search.value; renderResults(); });
  refreshFilters();
  return { section, focusEntry };
}
