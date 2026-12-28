import { changePact } from './pacts.js';
import { acquireMutation, removeMutation, expireMutations } from './mutations.js';
import type { GameState } from '../state/types.js';
import { soulPowers, soulSignatures } from '../../../../../packages/content/src/soul.js';
import { consumeDayMinutes } from '../city/state.js';
import type { SoulState } from './architecture.js';
import { CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';
import { soulLearning, soulPreparation, soulTalentReset } from './powerRules.js';
import { awaken, availablePowers, gainMastery, pathOf, activeHybrids, mutations, prepared } from './architecture.js';

import { beginFragmentation, architectureQuote, configurationIds, spiritualLoad, soulMinute } from './charge.js';
import { sanctuaryReason } from './access.js';
import { spendProgressionPoints } from '../progression/spending.js';
import { dungeonMaterials, spendMaterials } from '../systems/materials.js';

export { soulMinute } from './charge.js';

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
      const quote = spiritualLoad(state, ritual.ids, ritual.due);
      if (quote.excess || quote.violations.length) {
        soul.report='Reconfiguration interrompue : le pacte a expiré.';
        return;
      }
      soul.active=ritual.ids;
      soul.resonanceResource = quote.resonanceResource.current;
      if (soul.active.includes('laws.dimensional-shard')) soul.coherence=Math.min(100,soul.coherence+1);
      const available=new Set(availablePowers(soul).map(p=>String(p.id)));
      const removed = new Set([...soul.prepared, ...soul.trapPrepared].filter(id => !available.has(id)));
      soul.prepared=soul.prepared.filter(p=>available.has(p));
      soul.trapPrepared=soul.trapPrepared.filter(p=>available.has(p));
      for(const h of activeHybrids(soul)) if(!soul.hybridsSeen.includes(h.id)) soul.hybridsSeen.push(h.id);
      const titles = soulPowers.filter(power => removed.has(power.id)).map(power => power.title);
      soul.report = titles.length ? `Reconfiguration accomplie · Retirés du grimoire · ${titles.join(', ')}.` : 'Reconfiguration accomplie.';
      return;
    }
    case 'stabilize':
      if (spiritualLoad(state, soul.active, ritual.due).excess) {
        soul.report = 'Stabilisation interrompue · ramenez la charge sous la capacité.';
        return;
      }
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
    const deficit = spiritualLoad(state, soul.active, minute).excess;
    if (deficit > 0) beginFragmentation(state, expiry);
  }
  if (soul.debt && minute >= soul.debt.nextLoss) {
    const steps = 1 + Math.floor((minute-soul.debt.nextLoss)/60);
    const deficit = spiritualLoad(state, soul.active, minute).excess;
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
    gainMastery(state, pathOf(op.signature), 30);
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
      if (typeof id !== 'string') throw new Error('Pouvoir indisponible.');
      const { list, index, reason } = soulPreparation(state, id, payload.context);
      if (reason) throw new Error(reason);
      if (index >= 0) list.splice(index, 1);
      else list.push(id);
      return;
    }
    case 'reset-talent': {
      const reset = soulTalentReset(state, id);
      if (!reset) throw new Error('Choisissez un talent de voie acquis.');
      if (reset.reason) throw new Error(reset.reason);
      const removed = new Set<string>(reset.removed.map(power => power.id));
      soul.learned = soul.learned.filter(id => !removed.has(id));
      soul.prepared = soul.prepared.filter(id => !removed.has(id));
      soul.trapPrepared = soul.trapPrepared.filter(id => !removed.has(id));
      spendProgressionPoints(state, {
        sourceId: String(id), category: 'power', generalPoints: -reset.refund.pg,
        specializationPoints: -reset.refund.ps, statPoints: 0, targetPathId: reset.path,
      });
      soul.report = `Talents réinitialisés · ${reset.removed.map(power => power.title).join(', ')}.`;
      return;
    }
    case 'learn': {
      const learning = soulLearning(state, id);
      if (!learning) throw new Error('Talent inconnu.');
      const { power, path, cost, reason, rankThreeBlocked } = learning;
      if (reason) throw new Error(rankThreeBlocked ? reason : 'Voie active, maîtrise, PG ou PS insuffisants.');
      spendProgressionPoints(state, {
        sourceId: power.id, category: 'power', generalPoints: cost.pg,
        specializationPoints: cost.ps, statPoints: 0, targetPathId: path,
      });
      soul.learned.push(power.id);
      return;
    }
  }
  const reason = sanctuaryReason(state);
  if (reason) throw new Error(reason);
  if (state.activeView !== 'hero' && state.activeView !== 'sanctuary') throw new Error('Ouvrez la fiche du Sanctuaire.');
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
  if (payload.mode === 'contract') return changePact(state, id, payload.operation, payload.talentId);
  if (payload.mode === 'upgrade-sanctuary') {
    const cost=soul.sanctuaryLevel*10;
    if (soul.sanctuaryLevel>=5 || dungeonMaterials(state)<cost) throw new Error('Matériaux insuffisants ou Sanctuaire au maximum.');
    spendMaterials(state, cost);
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
    if (soul.debt && spiritualLoad(state, soul.active, Infinity).excess) throw new Error('Ramenez la charge sous la capacité.');
    if (soul.coherence >= 100 && !soul.debt) throw new Error('La cohérence est complète.');
    commitRitual(state,'stabilize',120);
  } else if (payload.mode === 'configure' || payload.mode === 'preset') {
    const ids = configurationIds(state, payload.signatures);
    if (!ids) throw new Error('Architecture incompatible avec la capacité.');
    if (payload.mode === 'preset') {
      const load = spiritualLoad(state, ids);
      if (load.excess || load.violations.length) {
        throw new Error('Architecture incompatible avec la capacité.');
      }
      if (typeof id !== 'string' || !/^[\p{L}\p{N} _-]{1,32}$/u.test(id) || id in Object.prototype) throw new Error('Nom de configuration invalide.');
      soul.presets[id] = [...ids];
      return;
    }
    const quote = architectureQuote(state, ids);
    if (quote.reason) throw new Error(quote.reason);
    commitRitual(state, 'configure', quote.minutes, ids);
  } else throw new Error('Opération inconnue.');
}
