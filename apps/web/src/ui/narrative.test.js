import { describe, expect, it } from 'vitest';

import { createNarrativeOverlay } from './narrative.js';

function fakeElement(tag = 'div') {
  const element = {
    tag,
    children: [],
    listeners: {},
    hidden: false,
    classList: {
      add() {},
      toggle() {},
    },
    append(...children) {
      element.children.push(...children);
    },
    replaceChildren(...children) {
      element.children = children;
    },
    addEventListener(type, handler) {
      element.listeners[type] = handler;
    },
  };
  return element;
}

function setup() {
  globalThis.localStorage?.clear();
  const elements = [];
  const createElement = (tag, className, text) => {
    const element = fakeElement(tag);
    element.className = className;
    element.textContent = text;
    elements.push(element);
    return element;
  };
  const overlay = createNarrativeOverlay({ createElement });
  const panel = overlay.root.children[0];
  const continueButton = panel.children[3].children[0];
  const skipButton = panel.children[3].children[1];
  return { overlay, panel, continueButton, skipButton };
}

describe('narrative overlay', () => {
  it('opens the prologue on the starter setup screen', () => {
    const { overlay } = setup();
    overlay.update({ view: 'starter-setup', day: 0, battle: null, trapEncounter: null, capturePending: null });
    expect(overlay.root.hidden).toBe(false);
    expect(overlay.root.children[0].children[0].textContent).toBe('Kael');
  });

  it('advances through the beats and stays hidden once seen', () => {
    const { overlay, continueButton } = setup();
    overlay.update({ view: 'starter-setup', day: 0, battle: null, trapEncounter: null, capturePending: null });
    continueButton.listeners.click?.();

    overlay.update({ view: 'starter-setup', day: 0, battle: null, trapEncounter: null, capturePending: null });
    expect(overlay.root.hidden).toBe(false);
    expect(overlay.root.children[0].children[0].textContent).toBe('Kael');
    continueButton.listeners.click?.();

    overlay.update({ view: 'starter-setup', day: 0, battle: null, trapEncounter: null, capturePending: null });
    expect(overlay.root.hidden).toBe(false);
    expect(overlay.root.children[0].children[0].textContent).toBe('Vaelen');
    continueButton.listeners.click?.();

    overlay.update({ view: 'starter-setup', day: 0, battle: null, trapEncounter: null, capturePending: null });
    expect(overlay.root.hidden).toBe(true);
  });

  it('shows the battle beat during a tactical encounter', () => {
    const { overlay } = setup();
    overlay.update({ view: 'raid', day: 1, battle: { round: 1 }, trapEncounter: null, capturePending: null });
    expect(overlay.root.hidden).toBe(false);
    expect(overlay.root.children[0].children[0].textContent).toBe('Kael');
  });

  it('skips every beat at once and never comes back', () => {
    const { overlay, skipButton } = setup();
    skipButton.listeners.click?.();
    for (const context of [
      { view: 'starter-setup', day: 0, battle: null, trapEncounter: null, capturePending: null },
      { view: 'main-menu', day: 1, battle: null, trapEncounter: null, capturePending: null },
      { view: 'raid', day: 1, battle: { round: 2 }, trapEncounter: null, capturePending: null },
      { view: 'raid', day: 1, battle: null, trapEncounter: null, capturePending: { id: 'raider' } },
    ]) {
      overlay.update(context);
      expect(overlay.root.hidden).toBe(true);
    }
  });
});
