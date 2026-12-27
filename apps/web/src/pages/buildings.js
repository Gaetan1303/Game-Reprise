import { createElement, createArtwork, createHeading } from '../ui/dom.js';
import { createCraftStage } from '../ui/craft-stage.js';

const FORGE_FILTERS = [
  { id: 'all', label: 'Tout' },
  { id: 'material', label: 'Matériaux' },
  { id: 'component', label: 'Composants' },
  { id: 'consumable', label: 'Consommables' },
];

function renderForge(dungeon, createActionButton, DUNGEON_ACTION_HANDLERS) {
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

  const filters = createElement('div', 'forge-filters');
  const itemList = createElement('div', 'forge-item-list');
  const itemRows = [];
  for (const filter of FORGE_FILTERS) {
    const button = createElement('button', 'forge-filter', filter.label);
    button.type = 'button';
    button.setAttribute('aria-pressed', filter.id === 'all' ? 'true' : 'false');
    button.addEventListener('click', () => {
      for (const candidate of filters.querySelectorAll('button')) {
        candidate.setAttribute('aria-pressed', String(candidate.dataset.filter === filter.id));
      }
      for (const row of itemRows) row.hidden = filter.id !== 'all' && row.dataset.kind !== filter.id;
    });
    button.dataset.filter = filter.id;
    filters.append(button);
  }
  for (const item of forge.items) {
    const row = createElement('article', 'forge-item-row');
    row.dataset.kind = item.kind;
    row.append(createElement('span', 'forge-item-kind', item.kind === 'material' ? 'Matériau' : item.kind === 'component' ? 'Composant' : 'Consommable'));
    const copy = createElement('div', 'forge-item-copy');
    copy.append(createElement('strong', undefined, item.name));
    copy.append(createElement('p', undefined, item.description));
    if (item.kind === 'consumable') {
      const users = item.usableBy.map((user) => user === 'hero' ? 'Héros' : 'Résidents').join(' · ');
      copy.append(createElement('small', 'forge-muted', `Utilisable par : ${users || 'aucun utilisateur défini'}`));
    }
    row.append(copy, createElement('strong', 'forge-quantity', `× ${item.quantity}`));
    itemRows.push(row);
    itemList.append(row);
  }
  if (forge.items.length === 0) {
    itemList.append(createElement('p', 'forge-empty', 'Le catalogue des matériaux, composants et consommables sera renseigné après validation des définitions d’objets.'));
  }
  stockPanel.append(filters, itemList);

  const recipePanel = createElement('section', 'forge-panel forge-recipes');
  recipePanel.append(createElement('h3', undefined, 'Catalogue de fabrication'));
  recipePanel.append(createElement('p', 'forge-muted', 'Chaque recette affiche ses ingrédients, son poste et son coût fixe. Aucune fabrication aléatoire.'));
  const stage = createCraftStage(forge);
  recipePanel.append(stage.element);
  const recipeList = createElement('div', 'forge-recipe-list');
  for (const recipe of forge.recipes) {
    const card = createElement('article', 'forge-recipe-card');
    const header = createElement('div', 'forge-recipe-heading');
    header.append(createElement('h4', undefined, recipe.name));
    header.append(createElement('span', recipe.enabled ? 'forge-status' : 'forge-status is-locked', recipe.enabled ? 'Validée' : 'En attente de validation'));
    card.append(header, createElement('p', undefined, recipe.description));
    const inputs = createElement('ul', 'forge-recipe-inputs');
    for (const input of recipe.inputs) inputs.append(createElement('li', undefined, `${input.quantity} × ${input.itemName}`));
    card.append(inputs);
    card.append(createElement('p', 'forge-output', `Produit : ${recipe.output.quantity} × ${recipe.output.itemName}`));
    card.append(createElement('p', 'forge-muted', `Atelier niveau ${recipe.requiredStationLevel} · ${recipe.goldCost} or`));
    const preview = createElement('button', 'forge-filter', 'Voir le poste');
    preview.type = 'button';
    preview.addEventListener('click', () => stage.preview(recipe));
    const action = createActionButton(recipe.action, (selected) => {
      stage.request(recipe);
      return DUNGEON_ACTION_HANDLERS[selected.id](selected);
    }, 'primary-button');
    card.append(preview, action);
    recipeList.append(card);
  }
  if (forge.recipes.length === 0) {
    recipeList.append(createElement('p', 'forge-empty', 'Aucune recette activée. Les quantités, coûts et rendements du prototype HTML ne sont pas des valeurs de jeu validées.'));
  }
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

export function createBuildingsView({ createActionButton, DUNGEON_ACTION_HANDLERS }) {
  function renderBuildings(dungeon) {
    const section = createElement('section', 'game-section');
    section.append(createHeading(
      'Bâtiments et atelier',
      `Matériaux historiques ${dungeon.materials ?? 0}/${dungeon.materialsCap ?? 0} · entretien payé à la fin de journée`,
    ));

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
    section.append(renderForge(dungeon, createActionButton, DUNGEON_ACTION_HANDLERS));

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

  return { renderBuildings };
}
