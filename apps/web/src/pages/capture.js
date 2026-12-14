import { createElement, createArtwork, createHeading } from '../ui/dom.js';

const DOMINATION_ACT_TITLES = {
  anal: 'Anal',
  vaginal: 'Vaginal',
  oral: 'Oral',
  breast: 'Breast',
  tentacle: 'Tentacles',
  bondage: 'Bondage',
  cum: 'Climax',
};

function renderDominationScene(domination, fallbackImage) {
  const act = domination.acts[domination.currentStep];
  const title = DOMINATION_ACT_TITLES[act.tag] ?? act.tag;
  const scene = createElement('div', 'domination-scene');
  scene.setAttribute('aria-live', 'polite');
  scene.append(
    createElement('span', 'tag-chip', title),
    createElement('p', undefined, act.text),
    createArtwork(act.asset, title, 'domination-act-art', fallbackImage),
  );
  return scene;
}

export function renderCaptureResolution(capture) {
  if (capture === null) {
    throw new Error('The capture resolution view has no captured raider.');
  }
  const section = createElement('section', 'game-section capture-resolution');
  if (capture.domination) {
    section.append(renderDominationScene(capture.domination, capture.image));
    return section;
  }
  section.append(createHeading(
    'Résolution de la capture',
    capture.captureCause === 'lust' ? 'Brisée par la LUXURE · dominez-la avant de décider' : 'Choisissez le destin du raider',
  ));
  const card = createElement('article', 'capture-card');
  card.append(createArtwork(
    capture.image,
    capture.name,
    'capture-portrait',
    '/images/descendant/mission/raider.webp',
  ));
  const details = createElement('div');
  details.append(createElement('h3', undefined, capture.name));
  details.append(createElement(
    'p',
    undefined,
    capture.captureCause === 'lust'
        ? 'Broken by LUST in this very room. Use a domination on her, then choose a resolution.'
        : 'Choisissez une résolution : embrasser rapporte de l’or et de l’expérience ; l’asservissement l’ajoute à votre registre.',
  ));
  card.append(details);
  section.append(card);
  return section;
}
