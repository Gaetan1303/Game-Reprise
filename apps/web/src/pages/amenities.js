import { createElement, createArtwork, createHeading } from '../ui/dom.js';

export function createAmenitiesView({ createActionButton, createDungeonAction, DUNGEON_ACTION_HANDLERS }) {
  function renderAmenities(amenities) {
    const section = createElement('section', 'game-section');
    section.append(createHeading('Amenity Rooms', 'Facilities and quarters'));
    const grid = createElement('div', 'amenity-grid');
    for (const amenity of amenities) {
      const card = createElement('article', 'amenity-card');
      const image = createElement('img');
      image.src = amenity.image;
      image.alt = amenity.title;
      image.loading = 'lazy';
      card.append(image);
      const details = createElement('div', 'amenity-card-content');
      details.append(createElement('h3', undefined, amenity.title));
      details.append(createElement('p', undefined, amenity.description));
      if (!amenity.built && amenity.cost !== undefined) {
        details.append(createElement('p', 'room-meta', `Cost: ${amenity.cost} Gold`));
      }
      details.append(createActionButton(
        amenity.action,
        (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
        'primary-button',
      ));
      card.append(details);
      grid.append(card);
    }
    section.append(grid);
    return section;
  }

  function renderAmenityDetail(amenity) {
    const section = createElement('section', 'game-section');
    section.append(createHeading(amenity.title, 'Amenity room'));
    const card = createElement('article', 'location-detail');
    const image = createElement('img');
    image.src = amenity.image;
    image.alt = amenity.title;
    card.append(image, createElement('p', 'location-copy', amenity.description));
    section.append(card);
    if (amenity.spellbook !== undefined) {
      const spellbook = createElement('section', 'spellbook');
      spellbook.append(createHeading('Spellbook', 'Prepare spells for the next raid'));
      const grid = createElement('div', 'spellbook-grid');
      for (const spell of amenity.spellbook) {
        const spellCard = createElement('article', 'spell-card');
        spellCard.append(createArtwork(
          spell.image,
          `${spell.title} icon`,
          'hero-content-icon',
          '/images/icons/spell_icon.webp',
        ));
        spellCard.append(createElement('h3', undefined, spell.title));
        spellCard.append(createElement(
          'p',
          undefined,
          spell.known ? (spell.prepared ? 'Prepared' : 'Learned') : 'Not learned',
        ));
        if (spell.known) {
          spellCard.append(createElement(
            'p',
            'skill-status',
            `Rank ${spell.rank}/${spell.maxRank} · Requires level ${spell.requiredLevel}`,
          ));
        }
        spellCard.append(createDungeonAction(spell.action));
        if (spell.known) {
          spellCard.append(createDungeonAction(spell.upgradeAction));
        }
        grid.append(spellCard);
      }
      spellbook.append(grid);
      section.append(spellbook);
    }
    return section;
  }

  return { renderAmenities, renderAmenityDetail };
}
