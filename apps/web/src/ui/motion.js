import { createElement } from './dom.js';

export function calm() {
  return globalThis.document.documentElement.hasAttribute('data-calm');
}

export function installMotionPreference(host) {
  const system = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = createElement('input');
  toggle.type = 'checkbox';
  try { toggle.checked = globalThis.localStorage.getItem('helliyard:calm') === '1'; } catch { /* Session privée. */ }
  const label = createElement('label');
  label.append(toggle, ' Réduire les animations');
  host.prepend(label);
  function update() {
    globalThis.document.documentElement.toggleAttribute('data-calm', system.matches || toggle.checked);
    globalThis.dispatchEvent(new globalThis.Event('realm-motion'));
  }
  toggle.addEventListener('change', () => {
    try { globalThis.localStorage.setItem('helliyard:calm', toggle.checked ? '1' : '0'); } catch { /* Session privée. */ }
    update();
  });
  system.addEventListener('change', update);
  update();
}
