import { acquireMutation, removeMutation, expireMutations } from './mutations.js';
import { powerContext, slotLimits, fitsTrap } from '../../../../../packages/content/src/soulContexts.js';
import type { GameState } from '../state/types.js';
import { soulSignatures, soulPowers } from '../../../../../packages/content/src/soul.js';
import { consumeDayMinutes } from '../city/state.js';
import type { SoulState } from './architecture.js';
import { CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';
import { rankCosts, trainablePowers } from './progression.js';
import { capacity, architectureLoad, awaken, availablePowers, gainMastery, pathOf, activeHybrids, mutations, prepared } from './architecture.js';

export const soulMinute = (state: GameState) => (state.day - 1) * 1440 + state.city.minuteOfDay;

export function pendingAtInvasion(state: GameState) {
  const operation = state.player.soul.operation ?? state.player.soul.ritual;
  return operation && operation.due > (state.day - 1)*1440 + CITY_CLOCK_CLOSE_MINUTE ? operation : null;
}

type Ritual = NonNullable<SoulState['ritual']>;
function commitRitual(state: GameState, mode: Ritual['mode'], minutes: number, ids: string[] = [], target: string | null = null) {
  state.player.soul.ritual = {mode,ids:[...ids],target,due:soulMinute(state)+minutes,attending:false};
  consumeDayMinutes(state,Math.min(minutes,CITY_CLOCK_CLOSE_MINUTE-state.city.minuteOfDay));
  state.city.revision++;
  resolveSoulOperation(state);
  if (state.player.soul.ritual) state.activeView='main-menu';
}

function finishRitual(state: GameState, ritual: Ritual) {
  const soul=state.player.soul;
  switch (ritual.mode) {
    case 'configure': {
      const limit=capacity(state.player.level)+(soul.pactUntil && soul.pactUntil>ritual.due?20:0);
      if (architectureLoad(ritual.ids, soul.instanceMastery)>limit) {
        soul.report='Reconfiguration interrompue : le pacte a expiré.';
        return;
      }
      soul.active=ritual.ids;
      if (soul.active.includes('laws.dimensional-shard')) soul.coherence=Math.min(100,soul.coherence+1);
      const available=new Set(availablePowers(soul).map(p=>String(p.id)));
      soul.prepared=soul.prepared.filter(p=>available.has(p));
      soul.trapPrepared=soul.trapPrepared.filter(p=>available.has(p));
      for(const h of activeHybrids(soul)) if(!soul.hybridsSeen.includes(h.id)) soul.hybridsSeen.push(h.id);
      break;
    }
    case 'stabilize':
      soul.debt=null;
      soul.coherence=Math.min(100,soul.coherence+20);
      break;
    case 'pact':
      soul.coherence=Math.max(0,soul.coherence-10);
      soul.pactUntil=ritual.due+360;
      if (soul.coherence<=30) acquireMutation(soul,'void-anchor','pact',ritual.due);
      break;
    case 'analyze-mutation':
      if (ritual.target && soul.mutations.includes(ritual.target)) soul.knownMutations.push(ritual.target);
      break;
    case 'treat':
      if (ritual.target) removeMutation(soul,ritual.target,ritual.due);
      break;
  }
  soul.report='Rituel accompli.';
}

export function discoverFragment(state: GameState) {
  const soul = state.player.soul;
  if (!soul.origin) return;
  const next = soulSignatures.find(s => !soul.assimilated.includes(s.id) && !soul.fragments.includes(s.id) &&
    !soul.assimilated.some(id => pathOf(id) === pathOf(s.id))) ??
    soulSignatures.find(s => !soul.assimilated.includes(s.id) && !soul.fragments.includes(s.id));
  if (next) soul.fragments.push(next.id);
}
export function settleSoulClock(state: GameState, minute = soulMinute(state)) {
  const soul = state.player.soul;
  if (soul.pactUntil !== null && soul.pactUntil <= minute) {
    const expiry = soul.pactUntil;
    soul.pactUntil = null;
    const deficit = architectureLoad(soul.active, soul.instanceMastery) - capacity(state.player.level);
    if (deficit > 0 && !soul.debt) {
      soul.debt = {nextLoss:expiry};
      if (soul.coherence<=40) acquireMutation(soul,'parasite-memory','fragmentation',expiry);
    }
  }
  if (soul.debt && minute >= soul.debt.nextLoss) {
    const steps = 1 + Math.floor((minute-soul.debt.nextLoss)/60);
    const deficit = Math.max(0, architectureLoad(soul.active, soul.instanceMastery) - capacity(state.player.level) - (soul.pactUntil ? 20 : 0));
    soul.coherence = Math.max(0,soul.coherence - steps * Math.ceil(deficit * 0.2));
    soul.debt.nextLoss += steps * 60;
  }
  expireMutations(soul,minute);
}
export function resolveSoulOperation(state: GameState) {
  const soul = state.player.soul;
  const now = soulMinute(state);
  const deadlines = [soul.analysis?.due, soul.ritual?.due, soul.operation?.due];
  const due = deadlines.filter((minute): minute is number => minute !== undefined && minute <= now);
  for (const minute of [...new Set(due)].sort((a,b) => a-b)) {
    settleSoulClock(state,minute);
    finishDueOperations(state,minute);
  }
  settleSoulClock(state,now);
}

function finishDueOperations(state: GameState, minute: number) {
  const soul = state.player.soul;
  if (soul.analysis?.due === minute) {
    soul.analyzed.push(soul.analysis.signature);
    soul.report = 'Analyse terminée · ' + soul.analysis.signature;
    soul.analysis = null;
  }
  if (soul.ritual?.due === minute) {
    finishRitual(state,soul.ritual);
    soul.ritual=null;
  }
  const op = soul.operation;
  if (op?.due !== minute) return;
  if (op.kind === 'evolve') {
    soul.quality[op.signature] = Math.min(6,(soul.quality[op.signature] ?? 1)+1);
    if (soul.quality[op.signature]===4 && pathOf(op.signature)==='surface') acquireMutation(soul,'neural-circuit','evolution',op.due);
    soul.report = 'Évolution accomplie · ' + op.signature;
  } else if (op.roll < op.score) {
    soul.quality[op.signature] = 1;
    delete soul.partial[op.signature];
    soul.assimilated.push(op.signature);
    soul.fragments = soul.fragments.filter(id => id !== op.signature);
    gainMastery(soul, pathOf(op.signature), 30);
    if (soul.active.includes('void.extinct-echo')) soul.coherence = Math.min(100,soul.coherence+3);
    soul.report = 'Assimilation réussie · ' + op.signature;
  } else if (op.roll < op.score + Math.round((100-op.score)*0.6)) {
    soul.partial[op.signature]=Math.min(3,(soul.partial[op.signature] ?? 0)+1);
    soul.report='Assimilation partielle · une reprise bénéficie de la progression acquise.';
  } else {
    const anchored = prepared(soul,'void.existential-anchor') || prepared(soul,'souls.spirit-anchor') || soul.mutations.includes('void-anchor');
    soul.coherence = Math.max(0, soul.coherence - (anchored || soul.active.includes('void.fundamental-shard') ? 2 : 5));
    const mutation = mutations[op.roll % mutations.length]!;
    if (op.roll>=90) acquireMutation(soul,mutation.id,'assimilation',op.due);
    soul.report = 'Assimilation incomplète · fragment conservé, cohérence '+soul.coherence+'/100.';
  }
  soul.operation = null;
}
export function soulCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const soul = state.player.soul;
  if (state.activeRaid || state.city.pendingEvent) throw new Error('Terminez la rencontre en cours.');
  if (payload.version !== state.dungeon.version) throw new Error('Actualisez la fiche avant de confirmer.');
  const id = payload.id;
  switch (payload.mode) {
    case 'awaken':
      awaken(soul, id);
      return;
    case 'title':
      if (id !== null && !activeHybrids(soul).some(h => h.id === id)) throw new Error('Titre indisponible.');
      soul.title = typeof id === 'string' ? id : null;
      return;
    case 'prepare': {
      if (!availablePowers(soul).some(p => p.id === id) || typeof id !== 'string') throw new Error('Pouvoir indisponible.');
      const trap = payload.context === 'trap' && powerContext(id)!=='trap';
      if (trap && !fitsTrap(id)) throw new Error('Pouvoir incompatible avec les pièges.');
      const list = trap ? soul.trapPrepared : soul.prepared;
      const context = trap ? 'trap' : powerContext(id);
      const index = list.indexOf(id);
      if (index >= 0) list.splice(index,1);
      else {
        const used = trap ? list.length : list.filter(other=>powerContext(other)===context).length;
        if (used>=slotLimits[context]) throw new Error('Les emplacements de ce contexte sont pleins.');
        list.push(id);
      }
      return;
    }
    case 'learn': {
      const power = soulPowers.find(p => p.id === id && !p.id.startsWith('hybrid.'));
      if (!power || power.rank==='I' || !trainablePowers.has(power.id)) throw new Error('Talent inconnu.');
      const path = pathOf(power.id);
      const cost = rankCosts[power.rank];
      if (power.rank==='III' && (!soul.analyzed.some(id=>pathOf(id)===path) || !soul.learned.some(id=>pathOf(id)===path))) throw new Error('Analysez un fragment de cette voie et apprenez un talent intermédiaire.');
      if (soul.learned.includes(power.id) || !soul.active.some(s => pathOf(s) === path) ||
          (soul.mastery[path] ?? 0) < cost.mastery || (soul.specialization[path] ?? 0) < cost.ps || state.player.skillPoints < cost.pg) {
        throw new Error('Voie active, maîtrise, PG ou PS insuffisants.');
      }
      state.player.skillPoints-=cost.pg;
      soul.specialization[path]!-=cost.ps;
      soul.learned.push(power.id);
      return;
    }
  }
  if (!soul.origin || !state.storyFlags.PROLOGUE_DONE || state.activeView !== 'hero' || state.surface.position !== 'helliyard') throw new Error('Rendez-vous au Sanctuaire après le prologue.');
  if (payload.mode === 'remove-preset' || payload.mode === 'rename-preset') {
    if (typeof id!=='string' || !Object.hasOwn(soul.presets,id)) throw new Error('Configuration inconnue.');
    if (payload.mode === 'rename-preset') {
      const label = payload.name;
      if (typeof label !== 'string' || !/^[\p{L}\p{N} _-]{1,32}$/u.test(label) || label in soul.presets) throw new Error('Nom indisponible.');
      soul.presets[label]=soul.presets[id]!;
    }
    delete soul.presets[id];
    return;
  }
  if (payload.mode === 'analyze') {
    if (typeof id !== 'string' || !soul.fragments.includes(id) || soul.analyzed.includes(id) || soul.analysis) throw new Error('Analyse indisponible.');
    soul.analysis={signature:id,due:soulMinute(state)+60};
    return;
  }
  if ((soul.operation || soul.ritual) && payload.mode !== 'preset') throw new Error('L’autel est occupé.');
  if (payload.mode === 'upgrade-sanctuary') {
    const cost=soul.sanctuaryLevel*10;
    if (soul.sanctuaryLevel>=5 || (state.dungeon.materials ?? 0)<cost) throw new Error('Matériaux insuffisants ou Sanctuaire au maximum.');
    state.dungeon.materials=(state.dungeon.materials ?? 0)-cost;
    soul.sanctuaryLevel++;
    return;
  }
  if (payload.mode === 'pact') {
    if (!prepared(soul,'void.overload-pact') || soul.pactUntil !== null || soul.coherence < 15) throw new Error('Pacte indisponible.');
    commitRitual(state,'pact',60);
    return;
  }
  if (payload.mode === 'analyze-mutation' || payload.mode === 'treat') {
    const index = payload.index;
    if (typeof index !== 'number' || !Number.isInteger(index)) throw new Error('Altération inconnue.');
    const mutation = mutations.find(m=>m.id === soul.mutations[index]);
    if (!mutation) throw new Error('Altération inconnue.');
    if (payload.mode === 'treat') {
      if (!soul.knownMutations.includes(mutation.id) || mutation.permanent) throw new Error('Traitement impossible.');
      commitRitual(state,'treat',360,[],mutation.id);
    } else {
      if (soul.knownMutations.includes(mutation.id)) throw new Error('Analyse déjà effectuée.');
      commitRitual(state,'analyze-mutation',60,[],mutation.id);
    }
    return;
  }
  if (payload.mode === 'evolve') {
    if (typeof id !== 'string' || !soul.assimilated.includes(id) || (soul.quality[id] ?? 1)>=soul.sanctuaryLevel+1 ||
        (soul.instanceMastery[id] ?? 0)<100 || state.player.mana<2) throw new Error('Évolution : 100 maîtrise, 2 Mana et niveau de Sanctuaire suffisant requis.');
    state.player.mana-=2;
    soul.operation={kind:'evolve', signature:id, due:soulMinute(state)+720,attending:false,score:98,roll:0};
    return;
  }
  if (payload.mode === 'assimilate') {
    if (typeof id !== 'string' || !soul.fragments.includes(id) || state.player.mana < 1) throw new Error('Un fragment et 1 Mana sont nécessaires.');
    const pact = payload.method === 'pact';
    if (pact && (soul.sanctuaryLevel<2 || !soul.pactUntil || soulMinute(state)>=soul.pactUntil || soul.coherence<10)) throw new Error('Un Sanctuaire de niveau II, un pacte actif et 10 de cohérence sont nécessaires.');
    if (!pact && payload.method !== 'prudent' && payload.method !== 'accelerated') throw new Error('Méthode inconnue.');
    const prudent = payload.method === 'prudent';
    const seed = (Math.imul(soul.seed, 1664525) + 1013904223) >>> 0;
    state.player.mana--;
    soul.seed = seed;
    if (pact) soul.coherence-=10;
    soul.operation = {kind:'assimilate', signature: id, attending:false, due: soulMinute(state) + (prudent ? 480 : pact ? 180 : 240),
      score: Math.max(5, Math.min(98, Math.round(25 + (soul.partial[id] ?? 0)*5 + (soul.analyzed.includes(id)?5:0) + soul.coherence / 2 + (prepared(soul,'blood.blood-analysis') ? 10 : 0) + (soul.active.includes('surface.synthetic-trace') ? 5 : 0) - 5 + (prudent ? 20 : pact ? 10 : -10)))),
      roll: Math.floor(seed / 0x100000000 * 100)};
    return;
  }
  if (payload.mode === 'stabilize') {
    if (soul.debt && architectureLoad(soul.active, soul.instanceMastery) > capacity(state.player.level)) throw new Error('Ramenez la charge sous la capacité.');
    if (soul.coherence >= 100 && !soul.debt) throw new Error('La cohérence est complète.');
    commitRitual(state,'stabilize',120);
  } else if (payload.mode === 'configure' || payload.mode === 'preset') {
    const ids = payload.signatures;
    if (!Array.isArray(ids) || !ids.every((key): key is string => typeof key === 'string' && soul.assimilated.includes(key)) ||
        new Set(ids).size !== ids.length || architectureLoad(ids, soul.instanceMastery) > capacity(state.player.level) + (soul.pactUntil !== null && soul.pactUntil > soulMinute(state) ? 20 : 0)) throw new Error('Architecture incompatible avec la capacité.');
    if (payload.mode === 'preset') {
      if (typeof id !== 'string' || !/^[\p{L}\p{N} _-]{1,32}$/u.test(id) || id in Object.prototype) throw new Error('Nom de configuration invalide.');
      soul.presets[id] = [...ids];
      return;
    }
    const changes = ids.filter(k => !soul.active.includes(k)).length + soul.active.filter(k => !ids.includes(k)).length;
    if (!changes) throw new Error('Architecture déjà active.');
    const minutes = changes === 1 ? 60 : (changes + 1) * 60;
    if (soul.pactUntil !== null && soulMinute(state) + minutes >= soul.pactUntil && architectureLoad(ids, soul.instanceMastery)>capacity(state.player.level)) {
      throw new Error('Le pacte expire avant la fin de la reconfiguration.');
    }
    commitRitual(state,'configure',minutes,ids);
  } else throw new Error('Opération inconnue.');
}
