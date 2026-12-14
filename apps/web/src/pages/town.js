import { createElement, createArtwork, createHeading } from '../ui/dom.js';

export function createTownView({ createActionButton, DUNGEON_ACTION_HANDLERS, renderCityPanel, renderGuildBoard, renderWorldCodex }) {
  function renderTown(town, dungeon) {
    const section = createElement('section', 'game-section town-command');
    const heading = createHeading('La Ville', 'Domaine extérieur · services, commerce et rumeurs');
    heading.classList.add('town-command-heading');
    section.append(heading);
    if (renderCityPanel !== undefined && town.city !== undefined && town.city !== null) {
      section.append(renderCityPanel(town.city));
    }
    const mapSection = createElement('section', 'town-map-section');
    const mapHead = createElement('div', 'town-section-head');
    mapHead.append(createElement('div', 'eyebrow', 'Quartiers accessibles'), createElement('small', 'muted', `${town.locations.length} lieux recensés dans la ville`));
    mapSection.append(mapHead);
    const mapShell = createElement('div', 'town-interactive-map');
    const mapSvg = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    mapSvg.setAttribute('viewBox', '0 0 1000 560');
    mapSvg.setAttribute('role', 'group');
    mapSvg.setAttribute('aria-label', 'Carte interactive de la ville');
    const mapImage = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'image');
    mapImage.setAttribute('href', '/images/town/town.webp'); mapImage.setAttribute('x', '0'); mapImage.setAttribute('y', '0'); mapImage.setAttribute('width', '1000'); mapImage.setAttribute('height', '560'); mapImage.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    mapSvg.append(mapImage);
    const roads = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'g'); roads.classList.add('town-map-roads');
    for (const [from, to] of [[0, 1], [1, 2], [1, 3], [0, 4], [2, 5], [3, 6], [4, 6]]) {
      const line = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'line');
      const positions = [[150,170],[500,135],[760,120],[500,340],[180,420],[790,340],[440,470]];
      line.setAttribute('x1', positions[from][0]); line.setAttribute('y1', positions[from][1]); line.setAttribute('x2', positions[to][0]); line.setAttribute('y2', positions[to][1]); roads.append(line);
    }
    mapSvg.append(roads);
    const positions = [[150,170],[500,135],[760,120],[500,340],[180,420],[790,340],[440,470]];
    const mapNodes = [];
    town.locations.forEach((location, index) => {
      const [x, y] = positions[index % positions.length];
      const group = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'g');
      group.classList.add('town-map-node'); if (!location.enabled) group.classList.add('is-locked'); group.setAttribute('tabindex', '0'); group.setAttribute('role', 'button'); group.setAttribute('aria-label', `${location.title}${location.enabled ? '' : ' · verrouillé'}`);
      const halo = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'circle'); halo.setAttribute('class', 'town-map-node-halo'); halo.setAttribute('cx', x); halo.setAttribute('cy', y); halo.setAttribute('r', '25');
      const dot = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'circle'); dot.setAttribute('class', 'town-map-node-dot'); dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.setAttribute('r', '12');
      const label = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'text'); label.setAttribute('x', x); label.setAttribute('y', y + 45); label.setAttribute('text-anchor', 'middle'); label.textContent = location.title;
      group.append(halo, dot, label); mapSvg.append(group); mapNodes.push(group);
    });
    const mapHint = createElement('p', 'town-map-hint', 'Cliquez sur un point de la carte pour sélectionner un lieu.');
    mapShell.append(mapSvg, mapHint); mapSection.append(mapShell);
    const grid = createElement('div', 'town-map-grid');
    const cards = [];
    for (const location of town.locations) {
      const card = createElement('article', `town-map-card${location.enabled ? '' : ' is-locked'}`);
      const image = createElement('img');
      image.src = location.image;
      image.alt = location.title;
      image.loading = 'lazy';
      card.append(image);
      const content = createElement('div', 'town-map-copy');
      content.append(createElement('span', 'town-location-status', location.enabled ? 'Ouvert' : 'Verrouillé'));
      content.append(createElement('h3', undefined, location.title));
      content.append(createElement('p', undefined, location.description));
      content.append(createActionButton(
        location.action,
        (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
        'primary-button',
      ));
      card.append(content);
      grid.append(card);
      cards.push(card);
    }
    const selectLocation = (index) => {
      cards.forEach((card, cardIndex) => card.classList.toggle('is-selected', cardIndex === index));
      mapNodes.forEach((node, nodeIndex) => node.classList.toggle('is-selected', nodeIndex === index));
      if (cards[index]) cards[index].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    mapNodes.forEach((node, index) => { node.addEventListener('click', () => selectLocation(index)); node.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectLocation(index); } }); });
    mapSection.append(grid);
    section.append(mapSection);
    if (renderWorldCodex !== undefined) section.append(renderWorldCodex({ town, dungeon }));
    return section;
  }

  function renderTownLocation(location, city) {
    const section = createElement('section', 'game-section');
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

  return { renderTown, renderTownLocation };
}
