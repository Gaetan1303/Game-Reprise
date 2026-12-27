import { spendProgressionPoints } from '../progression/spending.js';
import type { GameState } from '../state/types.js';
import { runInTransaction } from '../state/rollback.js';
import { activeDegree, pactCatalog, talentActive, type Contract, type PactDefinition } from './catalog.js';
import { beginFragmentation, soulMinute, spiritualLoad } from './charge.js';
import { quotePower, usePower, recoverResonance, recoveryReason } from './resources.js';
import { sanctuaryReason } from './access.js';

function validateStructure(state: GameState) {
  const load = spiritualLoad(state);
  if (load.excess || load.violations.length) throw new Error(load.violations[0] ?? 'Capacité spirituelle insuffisante.');
  state.player.soul.resonanceResource = load.resonanceResource.current;
}

function offer(state: GameState, pact: PactDefinition) {
  const soul = state.player.soul;
  const record = soul.contracts.find(c => c.id === pact.id);
  const current = pact.renewable && record?.status === 'broken' ? undefined : record;
  const next = pact.degrees.at(current?.degree ?? 0);
  const operation = current ? 'deepen' : 'conclude';
  const contract: Contract = { id: pact.id, degree: current?.degree === 1 ? 2 : current ? 3 : 1,
    talents: current?.talents ?? [], lastUpkeep: record?.lastUpkeep ?? 0, status: 'active' };
  const contracts = [...soul.contracts.filter(c => c.id !== pact.id), contract];
  const projected = { ...state, player: { ...state.player, soul: { ...soul, contracts } } };
  const proposed = next && (!current || current.status === 'active') ? spiritualLoad(projected) : null;
  const action = `pact:${pact.id}:${operation}`;
  const costs = quotePower(state, action, next?.costs ?? []);
  const blocked = sanctuaryReason(state) ?? (state.activeView !== 'hero' && state.activeView !== 'sanctuary' ?
    'Ouvrez la fiche de You.' : soul.ritual || soul.operation ? 'L’autel est occupé.' : undefined);
  const reason = blocked ?? (current && current.status !== 'active' ? 'Contrat indisponible.' :
    !next ? 'Degré maximal.' : next.requirement(state) ?? costs.reason ?? proposed?.violations[0] ??
    (proposed?.excess ? 'Capacité spirituelle insuffisante.' : undefined));
  const activation = current && activeDegree(current)?.activation;
  const activateId = `pact:${pact.id}:activate`;
  const price = activation && quotePower(state, activateId, activation.costs);
  const activateReason = activation && (blocked ?? activation.reason(state) ?? price?.reason ??
    (activation.recovery && recoveryReason(state, activation.recovery)));
  const talents = (pact.talents ?? []).map(t => {
    const learned = current?.talents.includes(t.id) ?? false;
    const active = current && talentActive(state, current, t);
    const reason = blocked ?? (!current || !activeDegree(current) || current.degree < t.degree ?
      `Contrat actif de degré ${t.degree} requis.` : t.requirement(state) ??
      (state.player.skillPoints < t.pg || (t.path ? soul.specialization[t.path] ?? 0 : 0) < t.ps ?
        'Points insuffisants.' : undefined));
    return { id: t.id, title: t.title, pg: t.pg, ps: t.ps, path: t.path, reason, learned, active };
  });
  const remainingTalents = current?.talents.filter(id => pact.talents?.find(t => t.id === id)?.afterBreak !== 'removed') ?? [];
  let breakReason = blocked ?? (!current || current.status === 'broken' || !pact.rupture ?
    'Rupture indisponible.' : pact.rupture.reason(state));
  if (current && !breakReason) {
    const broken: Contract = { ...current, status: 'broken', talents: remainingTalents };
    const after = spiritualLoad({ ...state, player: { ...state.player, soul: {
      ...soul, contracts: soul.contracts.map(c => c === current ? broken : c),
    } } });
    breakReason = after.violations[0] ?? (after.excess ?
      'Capacité insuffisante après rupture. Libérez ' + after.excess + ' points de charge au Sanctuaire.' : undefined);
  }
  return { current, remainingTalents, contracts, next, action, activation, activateId, dto: {
    activate: activation && { label: activation.label, costs: price, reason: activateReason },
    talents, id: pact.id, title: pact.title, patron: pact.patron, anchor: pact.anchor,
    degree: current?.degree ?? 0, status: current?.status ?? (reason ? 'discovered' : 'available'),
    effects: current && activeDegree(current)?.effects, obligations: current && activeDegree(current)?.obligations,
    operation, costs, reason, proposed, nextEffects: next?.effects, nextObligations: next?.obligations,
    rupture: pact.rupture?.description, breakReason,
  } };
}

export function pactOffers(state: GameState) {
  return pactCatalog.filter(p => p.discovered(state) || state.player.soul.contracts.some(c => c.id === p.id))
    .map(p => offer(state, p).dto);
}

export function changePact(state: GameState, id: unknown, operation: unknown, talentId?: unknown) {
  const pact = pactCatalog.find(p => p.id === id);
  if (!pact || !(pact.discovered(state) || state.player.soul.contracts.some(c => c.id === id))) throw new Error('Pacte inconnu.');
  const { current, remainingTalents, contracts, action, next, activation, activateId, dto } = offer(state, pact);
  if (operation === 'activate') {
    if (!activation || dto.activate?.reason) throw new Error(dto.activate?.reason ?? 'Pouvoir indisponible.');
    return usePower(state, activateId, activation.costs, () => {
      activation.apply(state);
      if (activation.recovery) recoverResonance(state, activation.recovery);
      validateStructure(state);
    });
  }
  if (operation === 'learn') {
    const talent = dto.talents.find(t => t.id === talentId);
    if (!current || !talent || talent.learned || talent.reason) throw new Error(talent?.reason ?? 'Talent indisponible.');
    if (talent.pg < 0 || talent.ps < 0) throw new Error('Coût de talent invalide.');
    return runInTransaction(state, () => {
      spendProgressionPoints(state, { category: 'talent', sourceId: talent.id, generalPoints: talent.pg,
        specializationPoints: talent.ps, statPoints: 0, targetPathId: talent.path });
      current.talents.push(talent.id);
      validateStructure(state);
    });
  }
  if (operation === 'break') {
    if (dto.breakReason || !current || !pact.rupture) throw new Error(dto.breakReason);
    const rupture = pact.rupture;
    return runInTransaction(state, () => {
      current.status = 'broken';
      current.talents = remainingTalents;
      rupture.apply(state);
      validateStructure(state);
    });
  }
  if (operation !== dto.operation || !next || dto.reason) throw new Error(dto.reason ?? 'Opération indisponible.');
  usePower(state, action, next.costs, () => {
    state.player.soul.contracts = contracts;
    validateStructure(state);
  });
}

export function settlePacts(state: GameState) {
  if (!state.player.soul.contracts.length) return;
  runInTransaction(state, () => {
    for (const pact of pactCatalog) {
      const contract = state.player.soul.contracts.find(c => c.id === pact.id);
      if (!contract) continue;
      const upkeep = activeDegree(contract)?.upkeep;
      if (!upkeep || contract.lastUpkeep >= state.day) continue;
      contract.lastUpkeep = state.day;
      upkeep(state, contract);
    }
    const load = spiritualLoad(state);
    if (load.violations.length) throw new Error(load.violations[0]);
    if (load.excess && !state.player.soul.debt) {
      beginFragmentation(state, soulMinute(state));
      state.player.soul.report = 'Fragmentation après entretien · libérez ' + load.excess +
        ' points de charge au Sanctuaire puis stabilisez votre âme.';
    }
    state.player.soul.resonanceResource = load.resonanceResource.current;
  });
}
