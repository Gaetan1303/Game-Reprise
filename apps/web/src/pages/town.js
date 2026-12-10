import { createElement, createArtwork, createHeading } from '../ui/dom.js';

export function createTownView({ createActionButton, DUNGEON_ACTION_HANDLERS, renderCityPanel, renderGuildBoard }) {
  function renderTown(town) {
    const section = createElement('section', 'game-section');
    const heading = createHeading('The Town');
    heading.classList.add('town-panorama');
    section.append(heading);
    if (renderCityPanel !== undefined && town.city !== undefined && town.city !== null) {
      section.append(renderCityPanel(town.city));
    }
    section.append(createElement('h3', undefined, 'Shops and services'));
    const grid = createElement('div', 'town-grid');
    for (const location of town.locations) {
      const card = createElement('article', 'town-card');
      const image = createElement('img');
      image.src = location.image;
      image.alt = location.title;
      image.loading = 'lazy';
      card.append(image);
      const content = createElement('div', 'town-card-content');
      content.append(createElement('h3', undefined, location.title));
      content.append(createElement('p', undefined, location.description));
      content.append(createActionButton(
        location.action,
        (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
        'primary-button',
      ));
      card.append(content);
      grid.append(card);
    }
    section.append(grid);
    return section;
  }

  function renderTownLocation(location, city) {
    const section = createElement('section', 'game-section');
    section.append(createHeading(location.title, 'The Town'));
    const card = createElement('article', 'location-detail');
    const image = createElement('img');
    image.src = location.image;
    image.alt = location.title;
    card.append(image);
    const details = createElement('div', 'location-copy');
    details.append(createElement('p', undefined, location.description));
    details.append(createElement('p', 'location-message', location.message));
    card.append(details);
    section.append(card);
    if (location.id === 'adventurers-guild' && city) section.append(renderGuildBoard(city));
    if (location.offers?.length > 0) {
      const offers = createElement('div', 'market-offer-grid');
      for (const offer of location.offers) {
        const offerCard = createElement('article', 'info-card');
        if (offer.image !== undefined) {
          offerCard.append(createArtwork(
            offer.image,
            `${offer.title} icon`,
            'hero-content-icon',
            '/images/icons/spell_icon.webp',
          ));
        }
        offerCard.append(createElement('h3', undefined, offer.title));
        offerCard.append(createElement('p', undefined, offer.description));
        offerCard.append(createElement('p', 'room-meta', `Price: ${offer.cost} Gold`));
        offerCard.append(createActionButton(
          offer.action,
          (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
          'primary-button',
        ));
        offers.append(offerCard);
      }
      section.append(offers);
    }
    return section;
  }

  return { renderTown, renderTownLocation };
}
