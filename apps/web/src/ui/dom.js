const ICON_PATHS = {
  trap: 'M4 20 12 4l8 16H4Zm8-11v5m0 3h.01',
  monster: 'M5 8 3 5l5 1 4-2 4 2 5-1-2 3v8l-7 4-7-4V8Zm3 4h.01M16 12h.01',
  slave: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0',
};

export function createElement(tag, className, text) {
  const element = globalThis.document.createElement(tag);
  if (className !== undefined) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

// Le bouton reste désactivé. Son conteneur ouvre l’explication au clic ou au clavier.
export function attachDisabledReason(wrapper, button, reason) {
  const hint = createElement('small', 'disabled-reason');
  hint.hidden = true;
  wrapper.append(hint);
  const toggle = () => {
    if (!button.disabled || !hint.textContent) return;
    hint.hidden = !hint.hidden;
    wrapper.setAttribute('aria-expanded', String(!hint.hidden));
  };
  wrapper.addEventListener('click', toggle);
  wrapper.addEventListener('keydown', event => {
    if (event.target !== wrapper || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    toggle();
  });
  const update = text => {
    hint.textContent = text;
    hint.hidden = true;
    wrapper.tabIndex = text ? 0 : -1;
    wrapper.setAttribute('aria-expanded', 'false');
    if (text) {
      wrapper.setAttribute('role', 'button');
      wrapper.setAttribute('aria-label', 'Afficher le motif');
      wrapper.setAttribute('aria-description', button.textContent);
    } else {
      wrapper.removeAttribute('role');
      wrapper.removeAttribute('aria-label');
      wrapper.removeAttribute('aria-description');
    }
  };
  update(reason ?? '');
  return update;
}

export function createHeading(title, subtitle) {
  const header = createElement('header', 'screen-heading');
  if (subtitle !== undefined) {
    header.append(createElement('p', 'eyebrow', subtitle));
  }
  header.append(createElement('h2', undefined, title));
  return header;
}

export function createOccupantIcon(occupant) {
  const svg = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-label', occupant.label);
  svg.setAttribute('role', 'img');
  const path = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICON_PATHS[occupant.icon] ?? ICON_PATHS.monster);
  svg.append(path);
  return svg;
}

export function createArtwork(source, alt, className, fallback) {
  const image = createElement('img', className);
  image.src = source;
  image.alt = alt;
  image.loading = 'lazy';
  image.decoding = 'async';
  if (fallback !== undefined) {
    image.dataset.fallback = fallback;
  }
  image.addEventListener('error', () => {
    const currentSource = image.getAttribute('src');
    if (image.dataset.fallback !== undefined && currentSource !== image.dataset.fallback) {
      image.src = image.dataset.fallback;
    } else {
      image.replaceWith(createElement('span', 'artwork-missing', `${alt} artwork unavailable`));
    }
  });
  return image;
}

export function createMedia(media) {
  const box = createElement('div', 'media-box');
  if (media === null) {
    box.append(createElement('div', 'media-empty', 'No media'));
    return box;
  }

  if (media.kind === 'image') {
    const image = createElement('img');
    image.src = media.url;
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    box.append(image);
  } else {
    const video = createElement('video');
    video.src = media.url;
    video.autoplay = false;
    video.controls = true;
    video.preload = 'none';
    video.muted = true;
    video.playsInline = true;
    if (media.poster !== undefined) {
      video.poster = media.poster;
    }
    box.append(video);
  }
  return box;
}

export function renderChips(items, className) {
  const wrap = createElement('div', className);
  for (const item of items) {
    const chip = createElement('span', 'tag-chip');
    chip.title = `${item.description}${item.effectSummary ? ` (${item.effectSummary})` : ''}`;
    chip.append(createElement('strong', undefined, item.label));
    if (item.effectSummary && item.effectSummary !== 'No mechanical effect') {
      chip.append(createElement('em', undefined, ` ${item.effectSummary}`));
    }
    wrap.append(chip);
  }
  if (items.length === 0) {
    wrap.append(createElement('span', 'tag-chip tag-chip-empty', 'None'));
  }
  return wrap;
}
