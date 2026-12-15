import { createElement, createArtwork, createHeading } from '../ui/dom.js';

export function createTownView({ createActionButton, DUNGEON_ACTION_HANDLERS }) {
  function renderTownLocation(location) {
    const section = createElement('section', 'game-section jrpg-town-location');
    section.append(createHeading(location.title, 'La ville'));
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
        offerCard.append(createElement('p', 'room-meta', `${offer.action.id === 'sell-slave' ? 'Valeur de reprise' : 'Prix'} : ${offer.cost} or`));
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

  return { renderTownLocation };
}
