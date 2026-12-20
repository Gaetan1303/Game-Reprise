import { raiderActImage } from '../raid/images.js';
import { MASTER_DOMINATION_ACTS } from '../raid/dominationActs.js';
import type { GameState } from '../state/types.js';
import { heroCaptureExperienceBonusPercent, addPlayerExperience } from '../systems/hero.js';
import { createCapturedCharacter, createCapturedSlave } from '../raid/captives.js';
import { registerCharacter } from '../systems/characterRegistry.js';
import { getAvailableSlaveRoom } from '../state/rooms.js';
import type { RaidDefeatedRaiderDto } from '../../../../../packages/contracts/src/rooms.js';
import { DEFEAT_IMAGE } from '../state/definitions.js';
import { emitRaidEvent } from '../raid/events.js';
import { advanceRaider } from '../raid/raiders.js';
import { dungeonDto } from '../dto/dungeon.js';
import type { ActTag } from '../../../../../packages/lust/src/domination.js';
import { SIN_TAINT_GAINS, sinOfLustAct } from '../../../../../packages/content/src/index.js';
import { grantTaint } from '../sins/engine.js';
import { runInTransaction } from '../state/rollback.js';

export function resolveCapture(state: GameState, choice: unknown) {
  return runInTransaction(state, () => resolveCaptureUnsafe(state, choice));
}

function resolveCaptureUnsafe(state: GameState, choice: unknown) {
  const active = state.activeRaid;
  const pending = active?.pendingCapture;
  if (
    active === null ||
    pending == null ||
    (choice !== 'kiss' && choice !== 'enslave' && choice !== 'resurrect')
  ) {
    throw new Error('Choose a valid resolution for the captured raider.');
  }
  const scene = active.dominationResult;
  if (scene && scene.currentStep < scene.acts.length - 1) {
    throw new Error('Continue the current scene first.');
  }
  const baseExperienceReward = choice === 'kiss' ? 20 : choice === 'resurrect' ? 15 : 30;
  const experienceReward = Math.floor(
    baseExperienceReward * (100 + heroCaptureExperienceBonusPercent(state)) / 100,
  );
  const goldReward = choice === 'kiss' ? 75n : 0n;
  const warnings: string[] = [];
  let capturedRoomId: string | null = null;
  if (choice === 'enslave') {
    // Valide l'identité dérivée avant toute création : une collision ne doit
    // laisser aucun captif à moitié créé derrière elle.
    const originId = active.raid.raider.id ?? pending.id ?? active.id;
    const characterId = `raider-${originId}`;
    if (state.dungeon.characters.has(characterId)) {
      throw new Error(`Character ${characterId} already exists; refusing to overwrite it.`);
    }
    const slave = createCapturedSlave(state, active);
    if (state.dungeon.slaves.has(slave.id)) {
      throw new Error(`Slave ${slave.id} already exists; refusing to overwrite it.`);
    }
    const character = createCapturedCharacter(state, active, slave, state.day);
    try {
      registerCharacter(state.dungeon, character);
      state.dungeon.slaves.set(slave.id, slave);
      const room = getAvailableSlaveRoom(state);
      if (room !== undefined) {
        state.services.assignment.assign(state.dungeon, slave.id, room.roomId);
        capturedRoomId = room.roomId;
      } else {
        warnings.push('no-free-room');
      }
    } catch (error) {
      // Rollback des deux registres : aucun captif orphelin sans salle ni
      // esclave enregistré sans personnage.
      state.dungeon.characters.delete(character.id);
      state.dungeon.slaves.delete(slave.id);
      throw error;
    }
    active.enslaved += 1;
  } else if (choice === 'resurrect') {
    const raider = active.raid.raider;
    const originId = raider.id ?? pending.id ?? 'raider';
    active.allies.push({
      ...raider,
      id: `ally-${originId}`,
      hp: raider.maxHp,
      lust: 0,
      statuses: [],
    });
  } else {
    active.kissed += 1;
  }
  // La Souillure de Luxure suit la capture (cause lust), pas le choix de
  // résolution : un seul octroi par capture, clé dédupliquée par acte.
  if (active.raid.captureCause === 'lust') {
    grantTaint(state, 'lust', SIN_TAINT_GAINS.captureService, `capture:${active.id}:${pending.id}`);
  }
  if (goldReward > 0n) {
    state.services.ledger.apply(state.dungeon, goldReward, 'raid-capture-reward');
    active.goldEarned += goldReward;
  }
  active.captured += 1;
  active.experienceEarned += experienceReward;
  addPlayerExperience(state, experienceReward, { id: `raid:${active.id}:${pending.id}`, sourceType: 'raid' });
  const resolvedCapture: RaidDefeatedRaiderDto = {
    ...pending,
    image: choice === 'kiss' ? raiderActImage(active, 'kiss') : DEFEAT_IMAGE,
    status: 'defeat',
    capturedRoomId,
    captureMethod: choice,
    goldReward: goldReward.toString(),
    experienceReward,
    domination: active.dominationResult,
  };
  active.defeatedRaiders.push(resolvedCapture);
  active.pendingCapture = null;
  active.domination = null;
  active.dominationResult = null;
  emitRaidEvent(state, active, 'CAPTURE_RESOLVED', {
    choice,
    gold: goldReward.toString(),
    experience: experienceReward,
    capturedRoomId: capturedRoomId ?? 'unassigned',
  });
  advanceRaider(state, active);
  state.dungeon.version += 1;
  return {
    dungeon: dungeonDto(state),
    ...(warnings.length > 0 ? { warnings } : {}),
    ...(choice === 'kiss' ? { actionScene: { image: resolvedCapture.image, label: 'Kiss · ' + pending.name } } : {}),
  };
}


/**
 * Le maître domine la raider brisée par la LUST, dans la salle de sa capture :
 * la scène fetch les assets de la raider pour chaque tag réalisé.
 */
export function performDomination(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const active = state.activeRaid;
  if (active === null || active.pendingCapture === null) {
    throw new Error('There is no captured raider to dominate.');
  }
  if (active.raid.captureCause !== 'lust' || active.domination === null) {
    throw new Error('Only a raider broken by LUST can be dominated.');
  }
  if (active.dominationResult !== null) {
    throw new Error('She has already been dominated.');
  }
  const act = payload.act;
  if (
    typeof act !== 'string' ||
    !MASTER_DOMINATION_ACTS.includes(act as ActTag)
  ) {
    throw new Error('Choose a valid domination act.');
  }
  const result = active.domination.open({
    dominator: {
      id: `lord-${state.dungeon.id}`,
      name: state.player.name,
      kind: 'master',
    },
    outcome: 'raider-captured',
    act: act as ActTag,
    roll: active.rng.next(),
  });
  const record = active.domination.records.at(-1);
  active.dominationResult = {
    currentStep: 0,
    sceneId: result.sceneId,
    tag: result.tag,
    tags: [...result.tags],
    asset: result.asset,
    assetSource: result.assetSource,
    beat: result.beat,
    acts: (record?.acts ?? []).map((act) => ({
      tag: act.tag,
      text: act.text,
      asset: act.asset,
      assetSource: act.assetSource,
    })),
  };
  const sinId = sinOfLustAct(act);
  if (sinId !== null) {
    grantTaint(state, sinId, SIN_TAINT_GAINS.lustAct, `domination:${active.id}:${active.pendingCapture.id}:${result.sceneId}`);
  }
  emitRaidEvent(state, active, 'MASTER_DOMINATION', {
    tag: result.tag,
    asset: result.asset,
  });
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

export function continueDomination(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const scene = state.activeRaid?.dominationResult;
  if (!scene || !state.activeRaid?.pendingCapture || scene.sceneId !== payload.sceneId ||
      scene.currentStep !== payload.step || scene.currentStep >= scene.acts.length - 1) {
    throw new Error('This scene step is no longer active.');
  }
  scene.currentStep += 1;
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}
