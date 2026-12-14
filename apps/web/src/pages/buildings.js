import { createElement, createArtwork, createHeading } from '../ui/dom.js';

export function createBuildingsView({ createActionButton, DUNGEON_ACTION_HANDLERS }) {
  function renderBuildings(dungeon) {
    const section = createElement('section', 'game-section');
    section.append(createHeading(
      'Bâtiments et atelier',
      `Materials ${dungeon.materials ?? 0}/${dungeon.materialsCap ?? 0} · buildings upkeep is paid every End Day`,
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
      for (const effect of building.effects) {
        effects.append(createElement('li', undefined, effect));
      }
      details.append(effects);
      if (building.built) {
        details.append(createElement('p', 'room-meta', `Entretien : ${building.upkeep} or/jour`));
      }
      details.append(createActionButton(
        building.action,
        (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
        'primary-button',
      ));
      card.append(details);
      buildingsGrid.append(card);
    }
    section.append(buildingsGrid);

    const workshop = createElement('div', 'game-section workshop-section');
    workshop.append(createHeading('Atelier', 'Dépensez de l’or et des matériaux pour fabriquer de l’équipement'));
    const craftGrid = createElement('div', 'craft-grid');
    for (const recipe of dungeon.crafting ?? []) {
      const card = createElement('article', 'craft-card');
      card.append(createArtwork(
        recipe.image,
        `${recipe.title} icon`,
        'hero-content-icon',
        '/images/icons/craft_icon.webp',
      ));
      const details = createElement('div', 'craft-card-content');
      details.append(createElement('h3', undefined, recipe.title));
      details.append(createElement('p', undefined, recipe.description));
      details.append(createElement(
        'p',
        'room-meta',
        `${recipe.goldCost} Gold + ${recipe.materialCost} Materials · Workshop level ${recipe.requiredWorkshopLevel}` +
          (recipe.inStock > 0 ? ` · ${recipe.inStock} in stock` : ''),
      ));
      details.append(createActionButton(
        recipe.action,
        (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
        'action-button',
      ));
      card.append(details);
      craftGrid.append(card);
    }
    workshop.append(craftGrid);
    section.append(workshop);
    return section;
  }

  return { renderBuildings };
}
