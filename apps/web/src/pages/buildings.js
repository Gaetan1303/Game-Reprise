import { createElement, createArtwork, createHeading } from '../ui/dom.js';
import { createCraftStage } from '../ui/craft-stage.js';

// Onglets Types de la réserve (matériaux bruts, composants, consommables).
const FORGE_TYPE_TABS = [
  { id: 'material', label: 'Matériaux' },
  { id: 'component', label: 'Composants' },
  { id: 'consumable', label: 'Consommables' },
  { id: 'trap', label: 'Pièges' },
];

// Onglets Disciplines du catalogue (préfixe d'id des recettes).
const FORGE_DISCIPLINE_TABS = [
  { id: 'all', label: 'Toutes' },
  { id: 'forge', label: 'Forge' },
  { id: 'alchemy', label: 'Alchimie' },
  { id: 'trapwork', label: 'Pièges' },
];

function forgeDisciplineOf(recipe) {
  return FORGE_DISCIPLINE_TABS.some((tab) => tab.id !== 'all' && recipe.id.startsWith(`${tab.id}-`))
    ? recipe.id.split('-')[0]
    : 'all';
}

/** Groupe d'onglets : un seul actif, les lignes portant data-* visibles ou masquées. */
function createForgeTabs(tabs, rows, attribute, emptyMessage, emptyHost, selection, selectFirst) {
  const bar = createElement('div', 'forge-filters forge-tabs');
  const empty = createElement('p', 'forge-empty', emptyMessage);
  empty.hidden = true;
  for (const tab of tabs) {
    const button = createElement('button', 'forge-filter', tab.label);
    button.type = 'button';
    button.dataset.filter = tab.id;
    button.setAttribute('aria-pressed', tab.id === tabs[0].id ? 'true' : 'false');
    button.addEventListener('click', () => {
      for (const candidate of bar.querySelectorAll('button')) {
        candidate.setAttribute('aria-pressed', String(candidate.dataset.filter === tab.id));
      }
      selection[attribute] = tab.id;
      let visible = 0;
      for (const row of rows) {
        const show = tab.id === 'all' || row.dataset[attribute] === tab.id;
        row.hidden = !show;
        if (show) visible += 1;
      }
      empty.hidden = visible > 0;
      selectFirst?.(rows.find(row => !row.hidden));
    });
    bar.append(button);
  }
  emptyHost.append(empty);
  const initial = selection[attribute] ?? tabs[0].id;
  bar.querySelector('[data-filter="' + initial + '"]').click();
  return bar;
}

function renderForge(dungeon, createActionButton, DUNGEON_ACTION_HANDLERS, selection, events) {
  const forge = dungeon.forge ?? { items: [], recipes: [], history: [] };
  const section = createElement('section', 'game-section forge-section');
  section.append(createHeading(
    'Forge du domaine',
    'Matériaux, composants et consommables · fabrication déterministe',
  ));

  const columns = createElement('div', 'forge-layout');
  const stockPanel = createElement('section', 'forge-panel forge-stock');
  stockPanel.append(createElement('h3', undefined, 'Réserve du domaine'));
  stockPanel.append(createElement('p', 'forge-muted', 'Stock indépendant de l’inventaire du héros et de l’équipement historique des résidents.'));

  const itemList = createElement('div', 'forge-item-list');
  const itemRows = [];
  for (const item of forge.items) {
    const row = createElement('article', 'forge-item-row');
    if (item.image) row.append(createArtwork(item.image, item.name, 'forge-item-art', '/images/icons/craft_icon.webp'));
    row.dataset.kind = item.kind;
    row.append(createElement('span', 'forge-item-kind', item.kind === 'trap' ? 'Piège' : item.kind === 'material' ? 'Matériau' : item.kind === 'component' ? 'Composant' : 'Consommable'));
    const copy = createElement('div', 'forge-item-copy');
    copy.append(createElement('strong', undefined, item.name));
    copy.append(createElement('p', undefined, item.description));
    if (item.kind === 'consumable') {
      const users = item.usableBy.map((user) => user === 'hero' ? 'Héros' : 'Résidents').join(' · ');
      copy.append(createElement('small', 'forge-muted', `Utilisable par : ${users || 'aucun utilisateur défini'}`));
    }
    row.append(copy, createElement('strong', 'forge-quantity', `× ${item.quantity}`));
    // Potions de la forge : bouton « Boire » porté par l'action serveur (coût nul, succès autorité API).
    if (item.action) {
      row.append(createActionButton(item.action, (selected) => DUNGEON_ACTION_HANDLERS[selected.id](selected), 'primary-button'));
    }
    itemRows.push(row);
    itemList.append(row);
  }
  // Onglets Types de la réserve : Matériaux / Composants / Consommables.
  const typeTabs = createForgeTabs(FORGE_TYPE_TABS, itemRows, 'kind',
    'Aucun objet de ce type dans la réserve du domaine.', itemList, selection);
  stockPanel.append(typeTabs, itemList);

  const recipePanel = createElement('section', 'forge-panel forge-recipes');
  recipePanel.append(createElement('h3', undefined, 'Catalogue de fabrication'));
  recipePanel.append(createElement('p', 'forge-muted', 'Chaque recette affiche ses ingrédients, son poste et son coût fixe. Aucune fabrication aléatoire.'));
  const stage = createCraftStage(forge, selection);
  selection.dispose = stage.dispose;
  const picker = createElement('select', 'text-input forge-picker');
  picker.setAttribute('aria-label', 'Recette au poste');
  function choose(id) {
    picker.value = id;
    recipeList.scrollTop = 0;
    for (const card of recipeCards) card.classList.toggle('selected', card.dataset.recipe === id);
    const recipe = forge.recipes.find(item => item.id === id);
    if (recipe) stage.preview(recipe, craftQuantityByRecipe.get(id));
  }
  picker.addEventListener('change', () => choose(picker.value));
  recipePanel.append(picker);
  recipePanel.append(stage.element);
  const recipeList = createElement('div', 'forge-recipe-list');
  const recipeCards = [];
  const craftQuantityByRecipe = new Map();
  for (const recipe of forge.recipes) {
    const card = createElement('article', 'forge-recipe-card');
    card.dataset.recipe = recipe.id;
    card.classList.toggle('selected', recipe.id === selection.recipe);
    card.dataset.discipline = forgeDisciplineOf(recipe);
    const header = createElement('div', 'forge-recipe-heading');
    if (recipe.output.image) header.append(createArtwork(recipe.output.image, recipe.output.itemName, 'forge-recipe-art', '/images/icons/craft_icon.webp'));
    header.append(createElement('h4', undefined, recipe.name));
    header.append(createElement('span', recipe.available ? 'forge-status' : 'forge-status is-locked', recipe.available ? 'Disponible' : 'Indisponible'));
    card.append(header, createElement('p', undefined, recipe.description));
    const inputs = createElement('ul', 'forge-recipe-inputs');
    for (const input of recipe.inputs) inputs.append(createElement('li', undefined, `${input.quantity} × ${input.itemName}`));
    card.append(inputs);
    card.append(createElement('p', 'forge-output', `Produit : ${recipe.output.quantity} × ${recipe.output.itemName}`));
    card.append(createElement('p', 'forge-muted', `Atelier niveau ${recipe.requiredStationLevel} · ${recipe.goldCost} or · coût total = or × quantité`));

    // Sélecteur de quantité : MAX autorité serveur (maxQuantity), fabrication multiple atomique.
    const maxQuantity = Number(recipe.maxQuantity ?? 1);
    craftQuantityByRecipe.set(recipe.id, 1);
    const craftControls = createElement('div', 'forge-craft-controls');
    if (recipe.available && maxQuantity > 1) {
      const quantityInput = createElement('input', 'forge-quantity-input');
      quantityInput.type = 'number';
      quantityInput.min = '1';
      quantityInput.max = String(maxQuantity);
      quantityInput.value = '1';
      quantityInput.setAttribute('aria-label', `Quantité pour ${recipe.name} (maximum ${maxQuantity})`);
      quantityInput.addEventListener('change', () => {
        const parsed = Math.floor(Number(quantityInput.value));
        const clamped = Math.min(Math.max(Number.isFinite(parsed) ? parsed : 1, 1), maxQuantity);
        quantityInput.value = String(clamped);
        craftQuantityByRecipe.set(recipe.id, clamped);
        choose(recipe.id);
      });
      const maxButton = createElement('button', 'forge-filter forge-max', `MAX (${maxQuantity})`);
      maxButton.type = 'button';
      maxButton.addEventListener('click', () => {
        quantityInput.value = String(maxQuantity);
        craftQuantityByRecipe.set(recipe.id, maxQuantity);
        choose(recipe.id);
      });
      craftControls.append(createElement('span', 'forge-muted', 'Quantité'), quantityInput, maxButton);
      card.append(craftControls);
    }

    const preview = createElement('button', 'forge-filter', 'Voir le poste');
    preview.type = 'button';
    preview.addEventListener('click', () => choose(recipe.id));
    const action = createActionButton(recipe.action, async (selected) => {
      const quantity = craftQuantityByRecipe.get(recipe.id) ?? 1;
      choose(recipe.id);
      const payloadAction = quantity > 1
        ? { ...selected, payload: { ...selected.payload, quantity } }
        : selected;
      const response = await DUNGEON_ACTION_HANDLERS[payloadAction.id](payloadAction);
      const batch = response?.batch;
      const latest = response?.dungeon?.forge?.history[0];
      if (section.isConnected && batch && latest?.id === batch.id && batch.id !== forge.history[0]?.id) {
        selection.confirmed = { ...batch, outputName: latest.outputName };
        selection.recipe = recipe.id;
        events.report('Fabrication · +' + batch.produced + ' ' + latest.outputName + ' · ' + batch.gold + ' or', { id: batch.id });
      }
      return response;
    }, 'primary-button');
    card.append(preview, action);
    const resident = recipe.residentAction;
    if (resident) {
      const field = createElement('input', 'forge-quantity-input');
      field.type = 'number';
      field.min = '1';
      field.max = String(resident.maxQuantity);
      field.value = '1';
      field.disabled = !resident.enabled;
      field.setAttribute('aria-label', 'Quantité à commander · ' + recipe.name);
      const ingredients = resident.inputs.map(part => part.name + ' × ' + part.quantity).join(' · ');
      card.append(createElement('p', 'forge-muted', 'Par résident · ' + ingredients));
      card.append(field, createActionButton(resident, selected => DUNGEON_ACTION_HANDLERS[selected.id]({
        ...selected, payload: { ...selected.payload, quantity: field.valueAsNumber },
      })));
    }
    recipeCards.push(card);
    recipeList.append(card);
  }
  // Onglets Disciplines du catalogue : Forge / Alchimie / Pièges (plus Toutes).
  const disciplineTabs = createForgeTabs(FORGE_DISCIPLINE_TABS, recipeCards, 'discipline',
    'Aucune recette dans cette discipline.', recipeList, selection, first => {
      const visible = recipeCards.filter(card => !card.hidden);
      picker.replaceChildren(...visible.map(card => new globalThis.Option(card.querySelector('h4').textContent, card.dataset.recipe)));
      if (visible.some(card => card.dataset.recipe === selection.recipe)) picker.value = selection.recipe;
      else if (first) choose(first.dataset.recipe);
    });
  recipePanel.prepend(disciplineTabs);
  recipePanel.append(recipeList);

  const journal = createElement('section', 'forge-panel forge-journal');
  journal.append(createElement('h3', undefined, 'Journal des fabrications'));
  if (forge.latestComment) {
    const bubble = createElement('p', 'spoken-line spoken-bubble');
    bubble.append(createElement('strong', undefined, `${forge.latestComment.speaker} · `), forge.latestComment.text);
    journal.append(bubble);
  }
  const historyList = createElement('ol', 'forge-history');
  for (const entry of forge.history) {
    const item = createElement('li', undefined, `Jour ${entry.day} · ${entry.outputQuantity} × ${entry.outputName} · ${entry.goldCost} or`);
    if (entry.comment) item.append(createElement('small', 'forge-sister', `${entry.comment.speaker} : ${entry.comment.text}`));
    historyList.append(item);
  }
  if (forge.history.length === 0) historyList.append(createElement('li', 'forge-muted', 'Aucune fabrication enregistrée.'));
  journal.append(historyList);
  columns.append(stockPanel, recipePanel, journal);
  section.append(columns);
  return section;
}

export function createBuildingsView({ createActionButton, DUNGEON_ACTION_HANDLERS, events }) {
  let selection = {};
  function disposeBuildings(reset) {
    selection.dispose?.();
    if (reset) selection = {};
  }
  function renderBuildings(dungeon) {
    const section = createElement('section', 'game-section');
    section.append(createHeading(
      'Bâtiments et atelier',
      `Stock de matériaux ${dungeon.materials ?? 0}/${dungeon.materialsCap ?? 0} · entretien payé à la fin de journée`,
    ));

    const upkeep = (dungeon.buildings ?? []).reduce((total, building) =>
      total + (building.built ? BigInt(building.upkeep) : 0n), 0n);
    const summary = createElement('div', 'domain-balance');
    for (const [label, value] of [['Matériaux', dungeon.materials + ' / ' + dungeon.materialsCap],
      ['Trésor', dungeon.gold + ' or'], ['Entretien des bâtiments', upkeep + ' or / jour']]) {
      const row = createElement('div');
      row.append(createElement('small', undefined, label), createElement('strong', undefined, value));
      summary.append(row);
    }
    section.append(summary);
    const buildingsGrid = createElement('div', 'amenity-grid building-grid');
    for (const building of dungeon.buildings ?? []) {
      const card = createElement('article', 'amenity-card building-card');
      card.dataset.buildingId = building.id;
      const image = createElement('img');
      image.src = building.image;
      image.alt = building.title;
      image.loading = 'lazy';
      card.append(image);
      const details = createElement('div', 'amenity-card-content');
      details.append(createElement('h3', undefined, building.title));
      details.append(createElement('p', 'building-level', building.built ? `Niveau ${building.level} / ${building.maxLevel}` : 'Non construit'));
      details.append(createElement('p', undefined, building.description));
      const effects = createElement('ul', 'building-effects');
      for (const effect of building.effects) effects.append(createElement('li', undefined, effect));
      details.append(effects);
      if (building.built) details.append(createElement('p', 'room-meta', `Entretien : ${building.upkeep} or/jour`));
      details.append(createActionButton(building.action, (action) => DUNGEON_ACTION_HANDLERS[action.id](action), 'primary-button'));
      card.append(details);
      buildingsGrid.append(card);
    }
    section.append(buildingsGrid);
    section.append(renderForge(dungeon, createActionButton, DUNGEON_ACTION_HANDLERS, selection, events));

    // Legacy resident equipment crafting remains operational and intentionally separate.
    const workshop = createElement('div', 'game-section workshop-section');
    workshop.append(createHeading('Atelier historique · équipement des résidents', 'Ce stock reste distinct de la nouvelle réserve de matériaux et consommables.'));
    const craftGrid = createElement('div', 'craft-grid');
    for (const recipe of dungeon.crafting ?? []) {
      const card = createElement('article', 'craft-card');
      card.append(createArtwork(recipe.image, `${recipe.title} icon`, 'hero-content-icon', '/images/icons/craft_icon.webp'));
      const details = createElement('div', 'craft-card-content');
      details.append(createElement('h3', undefined, recipe.title));
      details.append(createElement('p', undefined, recipe.description));
      details.append(createElement('p', 'room-meta', `${recipe.goldCost} or + ${recipe.materialCost} matériaux · Atelier niveau ${recipe.requiredWorkshopLevel}` +
        (recipe.inStock > 0 ? ` · ${recipe.inStock} en stock` : '')));
      details.append(createActionButton(recipe.action, (action) => DUNGEON_ACTION_HANDLERS[action.id](action), 'action-button'));
      card.append(details);
      craftGrid.append(card);
    }
    workshop.append(craftGrid);
    section.append(workshop);
    return section;
  }

  return { renderBuildings, disposeBuildings };
}
