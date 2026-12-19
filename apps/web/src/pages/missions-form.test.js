import { describe, expect, it, vi } from 'vitest';
import { renderMissions } from './missions.js';

vi.mock('../ui/dom.js', () => {
  function createElement(tag, className, text = '') {
    return {
      tag, className, textContent: text, children: [], value: '', selectedOptions: [],
      append(...children) { this.children.push(...children); if (tag === 'select' && !this.value) this.value = children[0]?.value ?? ''; },
      setAttribute() {}, addEventListener() {},
    };
  }
  return { createElement, createHeading: () => createElement('h2') };
});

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
});
