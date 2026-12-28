import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState, dungeonDto, exportSave, restoreSave } from '../../gameState.js';
import { soulSignatures, soulPaths, soulPowers } from '../../../../../packages/content/src/soul.js';
import { architectureLoad, gainMastery, activeHybrids } from './architecture.js';
import { resolveSoulOperation, settleSoulClock } from './sanctuary.js';
import { architectureQuote, soulMinute, spiritualLoad } from './charge.js';
import { raidSpellbook } from './spellbook.js';
import { addMaterials } from '../systems/materials.js';

function setup() {
  const state=createGameState();
  applyRoomAction(state,'floor-1','place-trap',{occupantId:'snare'});
  applyRoomAction(state,'floor-2','place-monster',{occupantId:'goblin-guard'});
  return state;
}
function start(id='blood.vital-trace') {
  const state=setup();
  applyGlobalAction(state,'start-game',{signatureId:id});
  applyGlobalAction(state,'skip-tutorial');
  applyGlobalAction(state,'open-hero');
  return state;
}
function command(state: ReturnType<typeof setup>,payload:Record<string,unknown>) {
  const version=state.dungeon.version;
  return applyGlobalAction(state,'soul-action',{commandId:'command-'+version,version,...payload});
}
describe('Soul architecture',()=>{
  it('calcule la charge sans doublon et prévisualise un refus sans modifier la partie', () => {
    const state = start('beasts.frost-trace');
    const soul = state.player.soul;
    soul.assimilated.push('shadows.umbral-trace', 'laws.runic-matrix');
    applyGlobalAction(state, 'open-sanctuary');

    const atCapacity = ['beasts.frost-trace', 'shadows.umbral-trace'];
    const before = exportSave(state);
    const quote = architectureQuote(state, atCapacity);
    expect(quote).toMatchObject({ current: { used: 26, capacity: 40 }, proposed: { used: 40, available: 0 }, minutes: 60, reason: null });
    expect(quote.proposed?.entries.map(entry => entry.cost)).toEqual([26, 14]);
    expect(architectureQuote(state, [...atCapacity, atCapacity[0]]).proposed).toBeNull();
    expect(spiritualLoad(state, [...atCapacity, atCapacity[0]!]).used).toBe(40);
    expect(exportSave(state)).toBe(before);
    command(state, { mode: 'configure', signatures: atCapacity });
    expect(spiritualLoad(state)).toMatchObject({ used: 40, capacity: 40, warning: true });

    const overload = [...atCapacity, 'laws.runic-matrix'];
    const full = exportSave(state);
    expect(architectureQuote(state, overload).proposed?.excess).toBe(16);
    expect(() => command(state, { mode: 'configure', signatures: overload })).toThrow(/capacité/);
    expect(exportSave(state)).toBe(full);

    soul.pactUntil = soulMinute(state) + 60;
    expect(architectureQuote(state, overload).reason).toMatch(/expire/);
    soul.pactUntil = soulMinute(state) + 120;
    expect(architectureQuote(state, overload)).toMatchObject({ proposed: { used: 56, capacity: 60, bonusCapacity: 20 }, reason: null });
    command(state, { mode: 'configure', signatures: overload });
    soul.coherence = 21;
    expect(spiritualLoad(state)).toMatchObject({ coherence: 21, capacity: 60, used: 56 });
    const copy = restoreSave(createGameState(), exportSave(state));
    expect(spiritualLoad(copy)).toEqual(spiritualLoad(state));
  });

  it('réinitialise une acquisition et ses dépendances en rendant exactement les PG et les PS', () => {
    const state = start();
    const soul = state.player.soul;
    gainMastery(soul, 'blood', 300);
    soul.analyzed.push('blood.vital-trace');
    state.player.skillPoints = 3;
    command(state, { mode: 'learn', id: 'blood.blood-fracture' });
    command(state, { mode: 'learn', id: 'blood.crimson-pact' });
    expect(state.player.skillPoints).toBe(0);
    expect(() => command(state, { mode: 'reset-talent', id: 'blood.blood-fracture' })).toThrow(/Sanctuaire/);
    applyGlobalAction(state, 'open-sanctuary');
    command(state, { mode: 'prepare', id: 'blood.blood-fracture' });
    command(state, { mode: 'prepare', id: 'blood.crimson-pact' });
    const before = soulMinute(state);
    const reset = dungeonDto(state).hero.progression!.entries.find(entry => entry.id === 'blood.blood-fracture')!
      .actions.find(action => action.payload?.mode === 'reset-talent')!;
    expect(reset.confirm).toMatch(/Pacte écarlate.*3 PG et 3 PS/);
    command(state, { mode: 'reset-talent', id: 'blood.blood-fracture' });
    expect(soul.learned).toEqual([]);
    expect(soul.prepared).toEqual(['blood.crimson-mark', 'blood.vital-transfer']);
    expect(soul.mastery.blood).toBe(300);
    expect(soul.specialization.blood).toBe(6);
    expect(soulMinute(state)).toBe(before);
    expect(() => command(state, { mode: 'reset-talent', id: 'blood.blood-fracture' })).toThrow(/acquis/);
    expect(state.player.skillPoints).toBe(3);
  });

  it('has eight paths, fourteen essences and forty-eight path powers',()=>{
    expect(soulPaths).toHaveLength(8);
    expect(new Set(soulSignatures.map(s=>s.essence)).size).toBe(14);
    expect(soulPowers.filter(p=>!p.id.startsWith('hybrid.'))).toHaveLength(48);
    for(const p of soulPaths) expect(soulSignatures.filter(s=>s.id.startsWith(p.id+'.')).length).toBeGreaterThanOrEqual(2);
  });
  it.each(soulSignatures)('awakens $id through setup and round-trips the chosen signature',({id})=>{
    const state=start(id);
    expect(state.player.soul.origin).toBe(id);
    expect(state.player.soul.prepared).toHaveLength(2);
    expect(restoreSave(createGameState(),exportSave(state)).player).toEqual(state.player);
    expect(()=>command(state,{mode:'awaken',id})).toThrow(/Éveil/);
  });
  it('rejects unknown signature before editing player identity',()=>{
    const s=setup();const before=structuredClone(s.player);
    expect(()=>applyGlobalAction(s,'start-game',{signatureId:'missing',name:'Changed'})).toThrow();
    expect(s.player).toEqual(before);expect(s.setupComplete).toBe(false);
  });
  it.each(['warden','arcanist','tactician'])('migrates %s, preserves level, portrait and equipment, and refunds retired ranks once',classId=>{
    const s=start(), raw=JSON.parse(exportSave(s));
    raw.version=1;delete raw.player.soul;Object.assign(raw.player,{classId,level:32,skills:{'iron-logistics':2,retired:2},skillPoints:4,portraitId:'arcanist',equippedEquipmentId:'arcanist-focus'});
    const restored=restoreSave(s,JSON.stringify(raw));
    expect(restored.activeView).toBe('hero');
    expect(restored.player).toMatchObject({level:32,skills:{'general.management.iron-logistics':2},skillPoints:6,portraitId:null,equippedEquipmentId:null,retiredClassId:classId,retiredPortraitId:'arcanist',retiredEquipmentId:'arcanist-focus',soul:{origin:null}});
    expect(restoreSave(restored,exportSave(restored)).player).toEqual(restored.player);
  });
  it('replays a command once and rejects collisions',()=>{
    const s=start();
    applyGlobalAction(s, 'open-sanctuary');
    const p={commandId:'a',version:s.dungeon.version,mode:'prepare',id:'blood.vital-transfer'};
    applyGlobalAction(s,'soul-action',p);const after=exportSave(s);
    applyGlobalAction(s,'soul-action',p);expect(exportSave(s)).toBe(after);
    expect(()=>applyGlobalAction(s,'soul-action',{...p,id:'blood.crimson-mark'})).toThrow();
    expect(exportSave(s)).toBe(after);
  });
  it('resolves scheduled assimilation identically after load and charges once',()=>{
    const s=start();s.player.soul.fragments.push('laws.runic-matrix');
    command(s,{mode:'analyze',id:'laws.runic-matrix'});
    command(s,{mode:'assimilate',id:'laws.runic-matrix',method:'prudent'});
    const copy=restoreSave(s,exportSave(s));
    for(const state of [s,copy]){
      state.city.minuteOfDay+=480;resolveSoulOperation(state);resolveSoulOperation(state);
      expect(state.player.mana).toBe(2);expect(state.player.soul.analysis).toBeNull();expect(state.player.soul.operation).toBeNull();
    }
    expect(copy.player.soul).toEqual(s.player.soul);
  });
  it('derives hybrid powers and removes their preparation on deactivation',()=>{
    const s=start();const soul=s.player.soul;
    soul.assimilated.push('laws.runic-matrix');
    gainMastery(soul,'laws',100);gainMastery(soul,'blood',100);
    command(s,{mode:'configure',signatures:[...soul.assimilated]});
    expect(activeHybrids(soul).map(h=>h.id)).toContain('scarlet-architect');
    expect(() => command(s, { mode: 'prepare', id: 'hybrid.vital-seal' })).toThrow(/Sanctuaire/);
    applyGlobalAction(s, 'open-sanctuary');
    command(s,{mode:'prepare',id:'hybrid.vital-seal'});
    expect(raidSpellbook(s).some(p=>p.id==='hybrid.vital-seal')).toBe(true);
    command(s,{mode:'configure',signatures:['blood.vital-trace']});
    expect(soul.prepared).not.toContain('hybrid.vital-seal');
    expect(soul.report).toContain('Sceau vital');
    expect(() => command(s, { mode: 'prepare', id: 'hybrid.vital-seal' })).toThrow(/indisponible/);
    expect(soul.assimilated).toHaveLength(2);
  });
  it('keeps signatures and fragmentation debt on expiry, and regularizes only at sanctuary',()=>{
    const s=start('void.extinct-echo'), soul=s.player.soul;
    soul.assimilated.push('laws.runic-matrix');soul.pactUntil=600;
    command(s,{mode:'configure',signatures:[...soul.assimilated]});
    s.city.minuteOfDay=600;settleSoulClock(s);
    expect(soul.debt).not.toBeNull();expect(soul.active).toHaveLength(2);expect(soul.coherence).toBe(98);
    const copy=restoreSave(s,exportSave(s));expect(copy.player.soul).toEqual(soul);
    command(s,{mode:'configure',signatures:['void.extinct-echo']});expect(soul.debt).not.toBeNull();
    command(s,{mode:'stabilize'});expect(soul.debt).toBeNull();
  });
  it.each(['continue','interrupt'])('handles %s at the invasion boundary and settles the operation once', decision=>{
    const s=start();
    s.city.minuteOfDay=1100;
    s.player.soul.fragments.push('laws.runic-matrix');
    command(s,{mode:'assimilate',id:'laws.runic-matrix',method:'prudent'});
    const due=s.player.soul.operation!.due;
    const before=exportSave(s);
    expect(()=>applyGlobalAction(s,'end-day')).toThrow(/rituel/);
    expect(exportSave(s)).toEqual(before);
    applyGlobalAction(s,'end-day',{ritual:decision});
    const raid=s.activeRaid!;
    expect(raid.raid.lordAway).toBe(decision==='continue');
    if (decision==='continue') expect(()=>applyGlobalAction(s,'shadow-strike')).toThrow(/Sanctuaire/);
    for(let i=0;i<512 && !raid.complete;i++){
      if (raid.pendingCapture) applyGlobalAction(s,'resolve-capture',{choice:'enslave'});
      else if (raid.world.blocked) applyGlobalAction(s,'continue-raid');
      else if (raid.raid.trapPhase === 'selection') {
        const trap = s.dungeon.rooms.get(raid.raid.trapEncounter!)?.occupants.find(item => item.kind === 'trap' && item.armed);
        if (!trap) throw new Error('Missing prepared trap.');
        applyGlobalAction(s,'trigger-trap',{trapId:trap.id});
      }
      else if (raid.raid.trapPhase === 'trap') applyGlobalAction(s,'continue-trap');
      else if (raid.raid.battle || raid.raid.trapEncounter) applyGlobalAction(s,'end-battle-turn');
      else applyGlobalAction(s,'advance-raid');
    }
    expect(raid.complete).toBe(true);
    if(decision==='continue') expect(s.player.soul.operation).toBeNull();
    else expect(s.player.soul.operation?.due).toBeGreaterThan(due);
  });
  it('does not expose the seed or a committed outcome in the public profile',()=>{
    const s=start();s.player.soul.fragments.push('laws.runic-matrix');
    command(s,{mode:'assimilate',id:'laws.runic-matrix',method:'prudent'});
    const dto=dungeonDto(s).hero.soul;
    expect(dto).not.toHaveProperty('seed');expect(dto.operation).not.toHaveProperty('roll');
    expect(dto).not.toHaveProperty('receipts');
  });
});

it('discounts each signature by its own mastery and caps the discount at 30%',()=>{
  const ids=soulSignatures.slice(0,2).map(signature=>signature.id);
  const base=ids.map(id=>architectureLoad([id],{}));
  expect(architectureLoad(ids,{[ids[0]!]:10000})).toBe(Math.ceil(base[0]!*0.7)+base[1]!);
});

it('charges construction once and unlocks assimilation under a live pact',()=>{
  const state=start(), soul=state.player.soul;
  state.domainInventory.stacks = [];
  state.dungeon.materials = 0;
  addMaterials(state, 10);
  command(state,{mode:'upgrade-sanctuary'});
  expect(state.dungeon.materials).toBe(0);
  expect(soul.sanctuaryLevel).toBe(2);
  soul.fragments.push('laws.runic-matrix');
  expect(()=>command(state,{mode:'assimilate',id:'laws.runic-matrix',method:'pact'})).toThrow(/pacte/);
  soul.pactUntil=800;
  command(state,{mode:'assimilate',id:'laws.runic-matrix',method:'pact'});
  expect(soul.coherence).toBe(90);
  expect(soul.operation?.due).toBe(state.city.minuteOfDay+180);
});

it('requires a prior talent and analysis for rank III and deducts its exact price',()=>{
  const state=start(), soul=state.player.soul;
  gainMastery(soul,'blood',300); state.player.skillPoints=4;
  command(state,{mode:'learn',id:'blood.blood-analysis'});
  expect(()=>command(state,{mode:'learn',id:'blood.crimson-pact'})).toThrow(/Analysez/);
  soul.analyzed.push('blood.vampiric-trace');
  command(state,{mode:'learn',id:'blood.crimson-pact'});
  expect(state.player.skillPoints).toBe(1);
  expect(soul.specialization.blood).toBe(3);
  expect(soul.learned).toContain('blood.crimson-pact');
});
it('expires a temporary fragmentation mutation exactly once and preserves its history',()=>{
  const state=start('void.extinct-echo'), soul=state.player.soul;
  soul.coherence=35; soul.active.push('laws.runic-matrix');soul.assimilated.push('laws.runic-matrix');
  soul.pactUntil=600;
  settleSoulClock(state,600);
  expect(soul.mutations).toContain('parasite-memory');
  settleSoulClock(state,2040);settleSoulClock(state,2041);
  expect(soul.mutations).not.toContain('parasite-memory');
  expect(soul.mutationHistory).toEqual([{id:'parasite-memory',source:'fragmentation',acquired:600,expires:2040,removed:2040}]);
});
