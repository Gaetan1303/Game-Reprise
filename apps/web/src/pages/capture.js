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
  const section = createElement('article', 'domination-scene');
  section.append(createElement('p', 'eyebrow', 'Domination Scene'));
  section.append(createElement('h3', undefined, `Domination · ${DOMINATION_ACT_TITLES[domination.tag] ?? domination.tag}`));
  const gallery = createElement('div', 'domination-gallery');
  const acts = domination.acts.length > 0
    ? domination.acts
    : [{ tag: domination.tag, text: domination.beat ?? '', asset: domination.asset, assetSource: domination.assetSource }];
  for (const act of acts) {
    const figure = createElement('figure', 'domination-act');
    figure.append(createArtwork(
      act.asset,
      `${domination.tag} scene`,
      'domination-act-art',
      fallbackImage,
    ));
    const caption = createElement('figcaption', 'domination-act-copy');
    caption.append(createElement('span', 'tag-chip', DOMINATION_ACT_TITLES[act.tag] ?? act.tag));
    if (act.text !== '') {
      caption.append(createElement('p', undefined, act.text));
    }
    figure.append(caption);
    gallery.append(figure);
  }
  section.append(gallery);
  return section;
}

export function renderCaptureResolution(capture) {
  if (capture === null) {
    throw new Error('The capture resolution view has no captured raider.');
  }
  const section = createElement('section', 'game-section capture-resolution');
  section.append(createHeading(
    'Capture Resolution',
    capture.captureCause === 'lust' ? 'Broken by LUST · dominate her before deciding' : 'Choose the raider’s fate',
  ));
  if (capture.domination) {
    section.append(renderDominationScene(capture.domination, capture.image));
  }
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
    capture.domination
      ? 'She has been dominated. Choose a resolution: kissing grants Gold and experience; enslavement adds her to your roster.'
      : capture.captureCause === 'lust'
        ? 'Broken by LUST in this very room. Use a domination on her, then choose a resolution.'
        : 'Choose a resolution: kissing grants Gold and experience; enslavement adds her to your roster.',
  ));
  card.append(details);
  section.append(card);
  return section;
}
