import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNarrativeOverlay } from './narrative.js';

class Element {
  constructor(tag, className = '', text = '') {
    this.tag = tag;
    this.className = className;
    this.textContent = text;
    this.children = [];
    this.dataset = {};
    this.events = {};
    this.disabled = false;
  }
  append(...children) { this.children.push(...children); }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, callback) { this.events[name] = callback; }
  get classList() { return { add() {} }; }
}

const walk = root => [root, ...root.children.flatMap(walk)];

describe('overlay des instances narratives', () => {
  afterEach(() => { delete globalThis.document; });

  it('affiche les choix autorisés et les commandes de reprise sans état secret', () => {
    globalThis.document = { createElement: (tag, className, text) => new Element(tag, className, text) };
    const { renderNarrativeInstanceOverlay } = createNarrativeOverlay({
      createElement: (tag, className, text) => new Element(tag, className, text),
    });
    const onChoice = vi.fn();
    const onClose = vi.fn();
    const overlay = renderNarrativeInstanceOverlay({
      instanceId: 'instance-1', scenarioId: 'scenario-1', title: 'Aventure', revision: 1,
      status: 'active', mode: 'choice', presentation: 'Scène connue',
      choices: [
        { id: 'allowed', label: 'Choix autorisé', minutes: 5, enabled: true },
        { id: 'blocked', label: 'Choix bloqué', minutes: 0, enabled: false },
      ],
      waiting: null, canAdvance: false, canChoose: true, canInterrupt: true,
      canResume: false, checkpointId: null,
    }, { onChoice, onClose, onAdvance() {}, onInterrupt() {}, onResume() {}, onCheckpoint() {} });
    const elements = walk(overlay);
    const allowed = elements.find(element => element.textContent?.startsWith('Choix autorisé'));
    const blocked = elements.find(element => element.textContent?.startsWith('Choix bloqué'));
    expect(allowed.disabled).toBe(false);
    expect(blocked.disabled).toBe(true);
    allowed.events.click();
    expect(onChoice).toHaveBeenCalledWith('allowed');
    expect(elements.some(element => element.textContent === 'Créer un checkpoint')).toBe(true);
    expect(JSON.stringify(overlay)).not.toContain('correlationId');
    const close = elements.find(element => element.textContent === 'Fermer la présentation');
    close.events.click();
    expect(onClose).toHaveBeenCalled();
  });
});
