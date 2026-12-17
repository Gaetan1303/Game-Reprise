import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../../../sim/src/rng/seeded.js';
import {
  DIALOGUE_LINES,
  DEFAULT_VOICE_ID,
  NPC_VOICES,
  type LineSelectionContext,
  lineMatches,
  pickNpcLine,
  pickServiceLine,
  validateDialogueLineCatalogue,
  voiceById,
} from './lines.js';
import { DISCUSSION_TOPICS } from './actions.js';
import { NPC_DEFINITIONS, type NpcServiceId } from '../npcs.js';

const KNOWN_SERVICES = [...new Set(NPC_DEFINITIONS.flatMap((npc) => npc.services ?? []))] as NpcServiceId[];

function context(overrides: Partial<LineSelectionContext> = {}): LineSelectionContext {
  return {
    priorEncounter: false,
    discoveredTopics: [],
    familiarity: 0,
    suspicion: 0,
    services: [],
    contextType: 'PUBLIC',
    minuteOfDay: 600,
    recentLineIds: [],
    ...overrides,
  };
}

describe('catalogue de répliques', () => {
  it('passe le validateur : ids uniques, textes non vides, voix connues, fallbacks non vides, services réels', () => {
    expect(validateDialogueLineCatalogue(DIALOGUE_LINES, DISCUSSION_TOPICS, KNOWN_SERVICES)).toEqual([]);
  });

  it('la première rencontre n\'utilise jamais une ouverture « Encore vous ? »', () => {
    const first = pickNpcLine('guild-clerk', context(), () => 0);
    expect(first.conditions?.priorEncounter).not.toBe(true);
    expect(first.text).not.toMatch(/Encore vous/i);
    const known = context({ priorEncounter: true });
    expect(lineMatches(DIALOGUE_LINES.find((line) => line.id === 'guild-clerk-return')!, known)).toBe(true);
    expect(lineMatches(DIALOGUE_LINES.find((line) => line.id === 'guild-clerk-return')!, context())).toBe(false);
  });

  it('même état et même graine → même réplique ; une graine différente varie quand des alternatives existent', () => {
    const known = context({ priorEncounter: true });
    const rngA = new SeededRandom(1234);
    const first = pickNpcLine('informant', known, () => rngA.next());
    const rngB = new SeededRandom(1234);
    const again = pickNpcLine('informant', known, () => rngB.next());
    expect(again.id).toBe(first.id);
    const others = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) {
      const rng = new SeededRandom(1000 + seed);
      others.add(pickNpcLine('informant', known, () => rng.next()).id);
    }
    expect(others.size).toBeGreaterThan(1);
  });

  it('l\'anti-répétition écarte la réplique récente s\'il reste une alternative, sinon repli assumé', () => {
    const known = context({ priorEncounter: true, discoveredTopics: ['rumors'], services: ['sell-information'] });
    const pool = DIALOGUE_LINES.filter((line) => line.voiceId === 'informant' && lineMatches(line, known));
    expect(pool.length).toBeGreaterThan(1);
    const recent = context({ ...known, recentLineIds: pool.map((line) => line.id).slice(0, pool.length - 1) });
    const picked = pickNpcLine('informant', recent, () => 0);
    expect(recent.recentLineIds).not.toContain(picked.id);
    const allRecent = context({ ...known, recentLineIds: pool.map((line) => line.id) });
    expect(pickNpcLine('informant', allRecent, () => 0).id).toBeDefined();
  });

  it('le repli est non vide et identifiable, même sans aucune ligne du catalogue', () => {
    const empty: typeof DIALOGUE_LINES = [];
    const line = pickNpcLine('unknown-voice', context(), () => 0.5, empty);
    expect(line.text.trim()).not.toBe('');
    expect(line.id.endsWith('-fallback')).toBe(true);
    expect(voiceById(DEFAULT_VOICE_ID)).toBeDefined();
    expect(NPC_VOICES.every((voice) => voice.fallbacks.length > 0)).toBe(true);
  });

  it('les conditions filtrnent vraiment : sujet, familiarité, nuit, service', () => {
    expect(lineMatches(DIALOGUE_LINES.find((line) => line.id === 'guild-clerk-topic-city')!, context({ priorEncounter: true }))).toBe(false);
    expect(lineMatches(DIALOGUE_LINES.find((line) => line.id === 'guild-clerk-topic-city')!, context({ priorEncounter: true, discoveredTopics: ['the-city'] }))).toBe(true);
    expect(lineMatches(DIALOGUE_LINES.find((line) => line.id === 'commoner-friend')!, context({ priorEncounter: true, familiarity: 39 }))).toBe(false);
    expect(lineMatches(DIALOGUE_LINES.find((line) => line.id === 'commoner-friend')!, context({ priorEncounter: true, familiarity: 40 }))).toBe(true);
    expect(lineMatches(DIALOGUE_LINES.find((line) => line.id === 'guard-night')!, context({ minuteOfDay: 200 }))).toBe(true);
    expect(lineMatches(DIALOGUE_LINES.find((line) => line.id === 'guard-night')!, context({ minuteOfDay: 720 }))).toBe(false);
    expect(lineMatches(DIALOGUE_LINES.find((line) => line.id === 'healer-debt-quest')!, context({ services: ['debt-quest'] }))).toBe(true);
  });

  it('pickServiceLine ne renvoie une réplique que si le service est réellement proposé', () => {
    const withService = context({ services: ['sell-information'] });
    expect(pickServiceLine('sell-information', withService, () => 0)?.id).toBe('informant-sell-information');
    expect(pickServiceLine('sell-information', context(), () => 0)).toBeUndefined();
    expect(pickServiceLine('knight-briefing', withService, () => 0)).toBeUndefined();
  });
});
