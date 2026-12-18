import { hybrids, availablePowers, gainMastery, pathOf } from './architecture.js';
import type { GameState } from '../state/types.js';
import { fitsTrap } from '../../../../../packages/content/src/soulContexts.js';
import { applyGlobalAction, applyRoomAction, createGameState, resolveEndDay } from '../../gameState.js';
import { soulSignatures } from '../../../../../packages/content/src/soul.js';
import { raidActions } from '../dto/raid.js';

// Replay the same defenses and action policy for every origin. Seeds vary the
// starting dungeon version, an input to the existing nightly raid RNG.
export function simulateOrigin(signatureId: string, seed: number, days: number, strategy: 'origin' | 'combined' | 'fortified' = 'origin') {
  const state = createGameState();
  const fortified=strategy==='fortified';
  applyRoomAction(state,'floor-1','place-trap',{occupantId:fortified?'fire-rune':'snare'});
  applyRoomAction(state,'floor-2','place-monster',{occupantId:'goblin-guard'});
  applyGlobalAction(state,'start-game',{signatureId});
  applyGlobalAction(state,'skip-tutorial');
  if (fortified) {
    for (const roomId of state.floorRoomIds) {
      if(roomId!=='floor-1') applyRoomAction(state,roomId,'place-trap',{occupantId:'snare'});
      if(roomId!=='floor-2') applyRoomAction(state,roomId,'place-monster',{occupantId:'goblin-guard'});
    }
  }
  return runCampaign(state,signatureId,seed,days,strategy);
}

function runCampaign(state: GameState, signatureId: string, seed: number, days: number, strategy: string) {
  state.dungeon.version += seed;
  let defeated = 0;
  let raiders = 0;
  let casts = 0;
  for (let day=0;day<days;day++) {
    resolveEndDay(state);
    const raid = state.activeRaid!;
    for (let turn=0;turn<4096 && !raid.complete;turn++) {
      if (raid.pendingCapture) applyGlobalAction(state,'resolve-capture',{choice:'enslave'});
      else if (raid.world.blocked) applyGlobalAction(state,'continue-raid');
      else if (raid.raid.battle || raid.raid.trapEncounter) {
        const actions = raidActions(state);
        if (raid.raid.trapPhase === 'selection') {
          const trigger = actions.find(a => a.id === 'trigger-trap' && a.enabled);
          if (!trigger) throw new Error('No prepared trap available.');
          applyGlobalAction(state, trigger.id, trigger.payload);
          continue;
        }
        if (raid.raid.trapPhase === 'trap') {
          applyGlobalAction(state, 'continue-trap');
          continue;
        }
        const hybridAction = strategy==='hybrid' ? actions.find(a=>a.enabled && a.id==='cast-spell' && String(a.payload?.spellId).startsWith('hybrid.')) : undefined;
        const action = hybridAction ?? actions.find(a=>a.enabled && a.id==='cast-spell' &&
          state.player.soul.prepared.includes(String(a.payload?.spellId))) ?? (strategy !== 'origin' ? actions.find(a=>a.enabled && (a.id==='cast-spell' || a.id==='shadow-strike')) : undefined);
        if (action) {applyGlobalAction(state,action.id,action.payload); if(state.player.soul.prepared.includes(String(action.payload?.spellId))) casts++;}
        else applyGlobalAction(state,'end-battle-turn');
      } else applyGlobalAction(state,'advance-raid');
    }
    if (!raid.complete) throw new Error('Unresolved raid at day '+day);
    raiders+=raid.raiderCount;
    defeated+=raid.defeated;
    applyGlobalAction(state,'return-to-dungeon');
  }
  return {signatureId,seed,days,raiders,defeated,casts,gold:Number(state.dungeon.gold),level:state.player.level};
}

export function balanceSamples(days: number, seeds: number[], strategy: 'origin' | 'combined' | 'fortified' = 'origin') {
  return soulSignatures.flatMap(s=>seeds.map(seed=>simulateOrigin(s.id,seed,days,strategy)));
}

export function hybridSamples(days: number,seeds: number[]) {
  return hybrids.flatMap(h=>seeds.flatMap(seed=>[false,true].map(mixed=>{
    const state=createGameState();
    const ids=h.paths.map(path=>soulSignatures.find(s=>pathOf(s.id)===path)!.id);
    applyRoomAction(state,'floor-1','place-trap',{occupantId:'fire-rune'});
    applyRoomAction(state,'floor-2','place-monster',{occupantId:'goblin-guard'});
    applyGlobalAction(state,'start-game',{signatureId:ids[0]});
    applyGlobalAction(state,'skip-tutorial');
    applyRoomAction(state,'floor-3','place-monster',{occupantId:'goblin-guard'});
    applyRoomAction(state,'floor-3','place-trap',{occupantId:'dart-wall'});
    const soul=state.player.soul;
    state.player.level=12;
    if(mixed) {
      soul.assimilated.push(ids[1]!);
      soul.active.push(ids[1]!);
      soul.quality[ids[1]!]=1;
      for(const path of h.paths) gainMastery(soul,path,100);
    } else gainMastery(soul,h.paths[0]!,200);
    soul.prepared=availablePowers(soul).map(p=>p.id);
    soul.trapPrepared=soul.prepared.filter(fitsTrap).slice(0,3);
    return {...runCampaign(state,ids[0]!,seed,days,mixed?'hybrid':'combined'),mixed,title:h.title};
  })));
}
