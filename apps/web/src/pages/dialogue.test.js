import { afterEach, describe, expect, it } from 'vitest';
import { dialogueActionGroup, renderDialogueOverlay } from './dialogue.js';

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.events = {}; }
  append(...children) { this.children.push(...children); }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, callback) { this.events[name] = callback; }
  get classList() { return { add() {} }; }
}
const walk = root => [root, ...root.children.flatMap(walk)];
const action = (id, enabled = true) => ({ id, label: id, category: 'social', enabled, disabledReason: enabled ? '' : 'Ressource insuffisante', chance: null, cost: '', minutes: 0 });
function render(actions) {
  globalThis.document = { documentElement: { hasAttribute: () => true }, createElement: tag => new Element(tag), createTextNode: text => ({ text, children: [] }) };
  return walk(renderDialogueOverlay({ target: { name: 'PNJ', portrait: null }, you: { name: 'You', portrait: null }, context: { label: 'Public', witnesses: 0 }, relation: { familiarity: 0, trust: 0, affinity: 0, suspicion: 40, suspicionLabel: 'Méfiant', topics: [], encounterCount: 1 }, text: 'Bonjour', history: [], actions }, { onClose() {}, onAction() {} }));
}

describe('dialogue presentation', () => {
  afterEach(() => { delete globalThis.document; });
  it('classifies by identifier and metadata, independently of translated labels', () => {
    expect(dialogueActionGroup({ id: 'turnin:accept', label: 'Autre texte' })).toBe('Quêtes et aventures');
    expect(dialogueActionGroup({ id: 'hypnotize', label: 'Offrir' })).toBe('Pouvoirs');
    expect(dialogueActionGroup({ id: 'private-meeting' })).toBe('Relations');
  });
  it('keeps disabled social controls disabled and explains the refusal', () => {
    const elements = render([action('greet'), action('hypnotize', false)]);
    const button = elements.find(el => el.dataset?.actionId === 'hypnotize');
    expect(button.disabled).toBe(true);
    const reason = elements.find(el => el.textContent === 'Ressource insuffisante');
    expect(reason.hidden).toBe(true);
    const control = elements.find(el => el.children.includes(button));
    control.events.click();
    expect(reason.hidden).toBe(false);
    control.events.click();
    expect(reason.hidden).toBe(true);
  });
  it('prioritizes narrative choices and hides unavailable branches and social commands', () => {
    const elements = render([action('tsunade-quest-choice-continue'), action('tsunade-quest-choice-secret', false), action('seduce'), action('end')]);
    expect(elements.filter(el => el.dataset?.actionId).map(el => el.dataset.actionId)).toEqual(['tsunade-quest-choice-continue', 'end']);
  });
});
