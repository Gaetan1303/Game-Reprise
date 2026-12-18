import { describe, expect, it } from 'vitest';
import {
  CORRUPTION_TAINT,
  SIN_DAILY_TAINT_CAP,
  SIN_IDS,
  SIN_LABELS,
  cityEventById,
} from '../../../../../packages/content/src/index.js';
import { ACTION_EVENT_DEFINITIONS } from '../../../../../packages/content/src/city/actionEvents.js';
import { normalizeNpcChainSnapshot } from '../../../../../packages/lust/src/index.js';
import { applyCityEffects } from '../city/lifecycle.js';
import { ensureCityState } from '../city/state.js';
import { applyCityCommand } from '../city/commands.js';
import { npcCorruptCommand } from '../commands/npc.js';
import { runPerkService } from '../npc/perks.js';
import { applyGlobalAction, applyRoomAction, createGameState, type GameState } from '../../gameState.js';
import { ensureSinState } from './engine.js';

function startedState(): GameState {
  const state = createGameState();
  applyGlobalAction(state, 'set-difficulty', { difficulty: 'normal' });
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', { signatureId: 'blood.vital-trace' });
  state.dungeon.gold = 100_000n;
  state.dungeon.materials = 1_000;
  state.player.mana = 50;
  state.player.energy = 50;
  return state;
}

const taint = (state: GameState, sinId: (typeof SIN_IDS)[number]) => ensureSinState(state.player).taint[sinId];

function stageNpc(state: GameState, npcId: string, patch: Record<string, unknown>): void {
  const base = normalizeNpcChainSnapshot(state.npcs, state.day);
  state.npcs = {
    ...base,
    states: [
      ...base.states.filter((entry) => entry.npcId !== npcId),
      {
        npcId, attachment: 0, convoitise: 0, allegiance: 'holder', holderId: null, hypnoUntilTick: 0,
        infiltrated: false, discretion: 100, suspicion: 0, geassed: false, brokenAtDay: null, stolenAtDay: null,
        ...patch,
      },
    ],
  };
}

describe('effet de ville « taint »', () => {
  it('accorde la Souillure du péché indiqué et la journalise', () => {
    const state = startedState();
    const city = ensureCityState(state);
    applyCityEffects(state, city, [{ type: 'taint', sinId: 'wrath', amount: 2 }], 'event:test:choice');
    expect(taint(state, 'wrath')).toBe(2);
    expect(city.history.some((entry) => entry.message.includes(`Souillure · ${SIN_LABELS.wrath} +2`))).toBe(true);
  });

  it('franchir un palier verse les PG de palier, une seule fois', () => {
    const state = startedState();
    state.player.level = 2;
    const sin = ensureSinState(state.player);
    sin.taint.pride = 8;
    const city = ensureCityState(state);
    const pg = state.player.skillPoints;
    applyCityEffects(state, city, [{ type: 'taint', sinId: 'pride', amount: 2 }], 'event:a:b');
    expect(sin.palierReached.pride).toBe(1);
    expect(state.player.skillPoints - pg).toBe(2);
    // Même acte, même jour : compté une seule fois.
    applyCityEffects(state, city, [{ type: 'taint', sinId: 'pride', amount: 2 }], 'event:a:b');
    expect(taint(state, 'pride')).toBe(10);
    expect(state.player.skillPoints - pg).toBe(2);
  });

  it('respecte le plafond quotidien de Souillure, tous péchés confondus', () => {
    const state = startedState();
    const city = ensureCityState(state);
    for (let index = 0; index < 20; index += 1) {
      const sinId = SIN_IDS[index % SIN_IDS.length]!;
      applyCityEffects(state, city, [{ type: 'taint', sinId, amount: 2 }], `event:cap:${index}`);
    }
    const total = SIN_IDS.reduce((sum, sinId) => sum + taint(state, sinId), 0);
    expect(total).toBe(SIN_DAILY_TAINT_CAP);
  });

  it('est atomique : un effet qui échoue annule aussi la Souillure et les PG', () => {
    const state = startedState();
    state.player.level = 2;
    const sin = ensureSinState(state.player);
    sin.taint.greed = 8;
    state.dungeon.gold = 5n;
    const city = ensureCityState(state);
    const pg = state.player.skillPoints;
    expect(() =>
      applyCityEffects(state, city, [
        { type: 'taint', sinId: 'greed', amount: 2 },
        { type: 'gold', amount: -1_000n },
      ], 'event:atomic:x'),
    ).toThrow();
    expect(taint(state, 'greed')).toBe(8);
    expect(ensureSinState(state.player).palierReached.greed).toBe(0);
    expect(state.player.skillPoints).toBe(pg);
    expect(ensureSinState(state.player).grantedActs).toHaveLength(0);
  });

  it('refuse un péché inconnu sans rien accorder', () => {
    const state = startedState();
    const city = ensureCityState(state);
    expect(() => applyCityEffects(state, city, [{ type: 'taint', sinId: 'vanity', amount: 3 }], 'event:x:y')).toThrow(/Unknown sin/);
  });

  it('ne crée jamais plus que les 42 PG de paliers, même en corrompant à volonté', () => {
    const state = startedState();
    state.player.level = 16;
    const city = ensureCityState(state);
    const pg = state.player.skillPoints;
    for (let day = 1; day <= 120; day += 1) {
      state.day = day;
      // L'ordre tourne chaque jour : le plafond de 12 ne favorise pas toujours les mêmes péchés.
      for (let offset = 0; offset < SIN_IDS.length; offset += 1) {
        const sinId = SIN_IDS[(offset + day) % SIN_IDS.length]!;
        applyCityEffects(state, city, [{ type: 'taint', sinId, amount: 2 }], `event:farm:${sinId}`);
      }
    }
    expect(state.player.skillPoints - pg).toBe(SIN_IDS.length * 6);
  });
});

describe('actes de corruption du héros', () => {
  it('semer une graine de chaos donne de la Souillure d’Orgueil', () => {
    const state = startedState();
    applyCityCommand(state, 'city-plant-chaos-seed', { requestId: 'seed-1' });
    expect(taint(state, CORRUPTION_TAINT.plantSeed.sinId)).toBe(CORRUPTION_TAINT.plantSeed.amount);
    // Une seconde graine le même jour est un autre acte.
    applyCityCommand(state, 'city-plant-chaos-seed', { requestId: 'seed-2' });
    expect(taint(state, CORRUPTION_TAINT.plantSeed.sinId)).toBe(2 * CORRUPTION_TAINT.plantSeed.amount);
  });

  it('corrompre une PNJ du clergé donne de la Souillure de Luxure, seulement en cas de succès', () => {
    let granted = false;
    for (let day = 1; day <= 60 && !granted; day += 1) {
      const state = startedState();
      state.day = day;
      stageNpc(state, 'pretresse', { psyche: 100, psycheBrokenAtDay: 1 });
      const before = taint(state, 'lust');
      const result = npcCorruptCommand(state, { npcId: 'pretresse' });
      if (result.corrupted) {
        granted = true;
        expect(taint(state, 'lust') - before).toBe(CORRUPTION_TAINT.corruptClergy.amount);
      } else {
        expect(taint(state, 'lust')).toBe(before);
      }
    }
    expect(granted).toBe(true);
  });

  it('une nuit où l’aubergiste s’est glissée dans la chambre donne de la Luxure, pas une nuit ordinaire', () => {
    let slipped = false;
    for (let night = 1; night <= 200 && !slipped; night += 1) {
      const state = startedState();
      state.day = night;
      stageNpc(state, 'ysolt', { attachment: 100, brokenAtDay: 1 });
      state.player.soul.coherence = 10;
      const line = runPerkService(state, 'ysolt', 'sleep-over');
      const lust = taint(state, 'lust');
      if (/se glisse/.test(line)) {
        slipped = true;
        expect(lust).toBe(CORRUPTION_TAINT.slipIn.amount);
      } else {
        expect(lust).toBe(0);
      }
    }
    expect(slipped).toBe(true);
  });

  it('influencer les alentours avec un garde conquis donne de l’Orgueil', () => {
    const state = startedState();
    stageNpc(state, 'olivier', { attachment: 80 });
    runPerkService(state, 'olivier', 'influence-surroundings');
    expect(taint(state, 'pride')).toBe(CORRUPTION_TAINT.influenceSurroundings.amount);
  });
});

describe('contenu : choix d’events qui nourrissent la corruption', () => {
  it('chaque effet taint cible un péché valide avec le montant des événements', () => {
    let count = 0;
    for (const event of ACTION_EVENT_DEFINITIONS) {
      for (const choice of event.choices) {
        for (const effect of choice.effects) {
          if (effect.type !== 'taint') continue;
          count += 1;
          expect((SIN_IDS as readonly string[]).includes(effect.sinId), `${event.id}/${choice.id}`).toBe(true);
          expect(effect.amount, `${event.id}/${choice.id}`).toBe(CORRUPTION_TAINT.event);
          expect(cityEventById(event.id)).toBeDefined();
        }
      }
    }
    expect(count).toBeGreaterThanOrEqual(10);
  });

  it('les choix prudents ou protecteurs ne donnent aucune Souillure', () => {
    const calm = [
      ['dip-foi-vacillante', 'comfort'],
      ['dip-delegation-acquise', 'stay-discreet'],
      ['cor-graine-nourrie', 'hold-back'],
      ['dun-pelerins-corrompus', 'send-away'],
    ] as const;
    for (const [eventId, choiceId] of calm) {
      const choice = cityEventById(eventId)!.choices.find((entry) => entry.id === choiceId)!;
      expect(choice.effects.some((effect) => effect.type === 'taint'), `${eventId}/${choiceId}`).toBe(false);
    }
  });
});
