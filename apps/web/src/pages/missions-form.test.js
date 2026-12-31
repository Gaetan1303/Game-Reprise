import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderMissions } from './missions.js';

beforeEach(() => {
  vi.stubGlobal('document', { createElement: tag => ({
    tag, textContent: '', children: [], value: '', selectedOptions: [], disabled: false, listeners: {},
    append(...children) { this.children.push(...children); if (tag === 'select' && !this.value) this.value = children[0]?.value ?? ''; },
    setAttribute() {}, removeAttribute() {}, addEventListener(name, fn) { this.listeners[name] = fn; },
  }) });
});
afterEach(() => vi.unstubAllGlobals());

function texts(node) {
  return [node.textContent, ...node.children.flatMap(texts)];
}

describe('mission form', () => {
  it('renders the effective server odds rather than a hardcoded base rate', () => {
    const section = renderMissions({ gold: '100', version: 1, missions: {
      activeCount: 0, agents: [], missions: [], catalogue: [
        { kind: 'urban-steal', minutes: 210, cost: 10, reward: 40, success: 60, event: 30 },
      ],
    } }, vi.fn());
    expect(texts(section).some(text => text.includes('Réussite : 60%'))).toBe(true);
    expect(texts(section).some(text => text.includes('Réussite : 50%'))).toBe(false);
  });

  it('disables launch at capacity three with a reason and reenables it after completion', () => {
    const data = { activeCount: 3, capacity: 3, agents: [{ id: 'a', name: 'A' }], missions: [],
      catalogue: [{ kind: 'gather', minutes: 240, cost: 0, reward: 10, success: 75, event: 20 }] };
    const walk = node => [node, ...node.children.flatMap(walk)];
    const section = renderMissions({ gold: '100', version: 1, missions: data }, vi.fn());
    const elements = walk(section);
    const start = elements.find(node => node.tag === 'button' && node.textContent === 'Envoyer en mission');
    const reason = elements.find(node => node.className === 'disabled-reason');
    expect(start.disabled).toBe(true);
    expect(reason.hidden).toBe(true);
    elements.find(node => node.children.includes(start)).listeners.click();
    expect(reason.hidden).toBe(false);
    expect(reason.textContent).toContain('3/3');
    const checkbox = elements.find(node => node.tag === 'input');
    checkbox.checked = true;
    checkbox.listeners.change();
    data.activeCount = 2;
    const refreshed = walk(renderMissions({ gold: '100', version: 2, missions: data }, vi.fn()));
    const ready = refreshed.find(node => node.tag === 'button' && node.textContent === 'Envoyer en mission');
    expect(ready.disabled).toBe(true);
    const availableAgent = refreshed.find(node => node.tag === 'input');
    availableAgent.checked = true;
    availableAgent.listeners.change();
    expect(ready.disabled).toBe(false);  });
});
