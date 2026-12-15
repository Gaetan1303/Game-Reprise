import { createElement } from './dom.js';
import { resolveApiAssetUrl } from '../game-api.js';

/**
 * Portrait réutilisable : résout l'URL de l'asset et retombe sur un
 * placeholder générique si l'image est absente (assets personnels optionnels).
 */
export function createPortrait({ src, alt, className = 'portrait', placeholder = 'Portrait indisponible' }) {
  if (!src) {
    return createElement('span', `${className} portrait-missing`, placeholder);
  }
  const image = createElement('img', className);
  image.src = resolveApiAssetUrl(src);
  image.alt = alt;
  image.loading = 'lazy';
  image.addEventListener('error', () => {
    const fallback = createElement('span', `${className} portrait-missing`, placeholder);
    image.replaceWith(fallback);
  });
  return image;
}
