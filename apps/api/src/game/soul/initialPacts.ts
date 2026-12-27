import { SIN_LABELS, SIN_TIER_LEVEL, SIN_TIER_TAINT, type SinId } from '../../../../../packages/content/src/sins.js';
import { pushCityLog } from '../city/state.js';
import { grantTaint } from '../sins/engine.js';
import { activeHeritagePaths, type HeritageEffectKey } from './heritages.js';
import type { Contract, PactDefinition, PactDegree } from './catalog.js';

type Series = readonly [number, number, number];
type Rule = {
  id: string;
  title: string;
  beast?: string;
  group?: 'desire' | 'beasts';
  effect: keyof NonNullable<PactDegree['social']> | HeritageEffectKey;
  label: string;
  values: Series;
  upkeep: Series;
  taint?: [SinId, Series];
};

const rules: Rule[] = [
  { id: 'pact.lust.desir-insatiable', title: 'Pacte du Désir insatiable', group: 'desire',
    effect: 'raid', label: 'Luxure générée en raid', values: [10,20,30], upkeep: [0,1,1], taint: ['lust',[1,2,3]] },
  { id: 'pact.lust.convoitise-liee', title: 'Pacte de la Convoitise liée', group: 'desire',
    effect: 'dailyCap', label: 'Plafond quotidien de LUST par PNJ', values: [4,8,12], upkeep: [1,1,2], taint: ['lust',[0,1,1]] },
  { id: 'pact.lust.voile-de-velours', title: 'Pacte du Voile de velours',
    effect: 'discount', label: 'Cohérence économisée en séduction, hypnose, infiltration et rupture (minimum 1 COH)',
    values: [1,1,2], upkeep: [0,0,1], taint: ['lust',[1,1,2]] },
  { id: 'pact.beasts.jormungandr', title: 'Pacte de Jörmungandr-Caëlith', beast: 'Jörmungandr-Caëlith · Givre', group: 'beasts',
    effect: 'heal-shield-power', label: 'Soins et boucliers', values: [8,12,16], upkeep: [1,1,2] },
  { id: 'pact.beasts.mammon', title: 'Pacte de Mammon-Aurenthas', beast: 'Mammon-Aurenthas · Or', group: 'beasts',
    effect: 'crafting-material-cost', label: 'Coût des matériaux', values: [-10,-15,-20], upkeep: [0,1,1], taint: ['greed',[1,1,2]] },
  { id: 'pact.beasts.surtur', title: 'Pacte de Surtur-Khorrath', beast: 'Surtur-Khorrath · Lave', group: 'beasts',
    effect: 'hero-physical-damage', label: 'Dégâts physiques du héros', values: [8,12,16], upkeep: [0,1,1], taint: ['wrath',[1,1,2]] },
];

function degree(rule: Rule, rank: Contract['degree']): PactDegree {
  const i = rank - 1;
  const amount = rule.values[i]!;
  const price = rule.upkeep[i]!;
  const taint = rule.taint?.[1][i] ?? 0;
  const excluded = rules.filter(other => rule.group && other.group === rule.group && other !== rule);
  const daily = [price && price + ' COH', taint && rule.taint && '+' + taint + ' Souillure · ' + SIN_LABELS[rule.taint[0]]];
  return {
    spirit: { load: 0, modifiers: excluded.map(({ id }) => ({ kind: 'excludes', category: 'pact', id })) },
    costs: [{ resource: 'coherence', amount: rank * 5 }],
    effects: rule.label + ' ' + (amount > 0 ? '+' : '') + amount + (rule.beast || rule.effect === 'raid' ? ' %' : ''),
    obligations: 'Chaque jour avant récupération · ' + daily.filter(Boolean).join(' et ') +
      (price ? '. Impayé · perte d’un degré ou rupture au degré I.' : ''),
    ...(rule.beast ? { bonuses: { [rule.effect]: amount } } : { social: { [rule.effect]: amount } }),
    requirement(state) {
      if (rule.beast && !activeHeritagePaths(state).includes('beasts')) return 'Héritage Dominateur draconique actif requis.';
      if (!rule.beast && (state.player.sin?.taint.lust ?? 0) < SIN_TIER_TAINT[rank]) return 'Souillure de Luxure requise · ' + SIN_TIER_TAINT[rank];
      if (state.player.level < SIN_TIER_LEVEL[rank]) return 'Niveau requis · ' + SIN_TIER_LEVEL[rank];
      const conflict = excluded.find(other => state.player.soul.contracts.some(c => c.id === other.id && c.status !== 'broken'));
      if (conflict) return 'Incompatible avec « ' + conflict.title + ' ».';
    },
    upkeep(state, contract) {
      if (rule.taint && taint) grantTaint(state, rule.taint[0], taint, 'pact:' + rule.id + ':' + state.day);
      if (state.player.soul.coherence >= price) {
        state.player.soul.coherence -= price;
        return;
      }
      if (rank === 1) contract.status = 'broken';
      else contract.degree = rank === 3 ? 2 : 1;
      pushCityLog(state.city, state.day, 'sin-pact', rule.title + ' · entretien impayé, ' +
        (rank === 1 ? 'pacte rompu.' : 'retour au degré ' + contract.degree + '.'), state.nextId);
    },
  };
}

export const initialPacts: PactDefinition[] = rules.map(rule => ({
  id: rule.id, title: rule.title, patron: rule.beast ?? 'Le Démon de la Luxure',
  anchor: rule.beast ? 'heritage' : 'sin', discovered: () => true,
  degrees: [degree(rule, 1), degree(rule, 2), degree(rule, 3)],
  renewable: true,
  rupture: { description: 'Perte des effets et des degrés sans remboursement. Un nouveau rituel repart au degré I.',
    reason: () => undefined, apply: () => undefined },
}));
