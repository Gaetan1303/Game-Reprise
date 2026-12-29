import type { HeroProgressionDto, HeroProgressionEntry } from '../../../../../packages/contracts/src/hero-progression.js';
import type { HeroSkillDto } from '../../../../../packages/contracts/src/rooms.js';
import { rankCostOf, skillById, spells } from '../../../../../packages/content/src/index.js';
import { SIN_LABELS, SIN_RANK_PG_COST, SIN_TIER_LEVEL, sinCrossovers, sinTalentPgCost, sinTalents } from '../../../../../packages/content/src/sins.js';
import { soulPaths, soulPowers } from '../../../../../packages/content/src/soul.js';
import { fitsTrap, powerContext } from '../../../../../packages/content/src/soulContexts.js';
import { soulSpells } from '../../../../../packages/content/src/soulSpells.js';
import type { GameState } from '../state/types.js';
import { BLACK_MARKET_SPELL_IDS, MAX_SPELL_RANK, SPELL_COSTS, SPELL_UPGRADE_COST } from '../state/definitions.js';
import { spellRankBonusPercent, spellRankFor, talentFeatureReason, talentRequirements } from '../systems/hero.js';
import { availablePowers, hybrids, pathOf } from '../soul/architecture.js';
import { rankCosts } from '../soul/progression.js';
import { classicSpellPreparation, soulLearning, soulPreparation, soulTalentReset } from '../soul/powerRules.js';
import { ensureSinState, sinCrossoverBlockers, sinQuestIvGreedUnlocked, sinTalentActiveRank, sinTalentPurchaseBlockers, sinTalentRequirements } from '../sins/engine.js';
import { makeDungeonAction } from './actions.js';
import { serviceReason } from '../world/rules.js';

const contextLabels = { C: 'Combat de raid', P: 'Pièges', V: 'Ville', A: 'Exploration', D: 'Domaine', S: 'Rituel', X: 'Réaction' } as const;

const talentKinds: Record<string, string> = {
  passive: 'Passif', active: 'Actif', reaction: 'Réaction', knowledge: 'Connaissance', ritual: 'Rituel',
};
const contexts: Record<string, string> = {
  combat: 'Combat de raid', trap: 'Pièges', city: 'Ville', adventure: 'Exploration',
  ritual: 'Rituel', reaction: 'Réaction',
};
const soulFamily = { ESE: 'essence', ESP: 'spirit', TRA: 'transfuge' } as const;

const generalEffects: Record<string, [string, string]> = {
  upkeepDiscountPercent: ['Réduction de l’entretien', ' %'],
  energyPerNight: ['Énergie récupérée après la nuit', ''],
  manaPerNight: ['Mana récupéré après la nuit', ''],
  captureExperienceBonusPercent: ['Expérience de capture', ' %'],
  shadowStrikeDamagePercent: ['Dégâts de Frappe Ombre', ' %'],
  spellMagnitudePercent: ['Puissance des sorts', ' %'],
  preparedSpellSlots: ['Emplacements de sorts classiques', ''],
  materialsCapacityPercent: ['Capacité de stockage', ' %'],
};

function encounterReason(state: GameState) {
  return state.city.pendingEvent || state.surface.travel ? 'Terminez la rencontre ou le voyage en cours.' : undefined;
}

function progressionAction(
  state: GameState,
  id: Parameters<typeof makeDungeonAction>[0],
  label: string,
  reason: string | undefined,
  payload: Parameters<typeof makeDungeonAction>[4],
) {
  return makeDungeonAction(id, label, !reason, reason ?? '', { ...payload, version: state.dungeon.version });
}

function readableEffects(effects: Record<string, number> | undefined) {
  return Object.entries(effects ?? {}).flatMap(([axis, value]) => {
    const effect = generalEffects[axis];
    return effect ? [`${effect[0]} · +${value}${effect[1]}`] : [];
  });
}

function generalEntries(state: GameState, general: HeroSkillDto[]): HeroProgressionEntry[] {
  return general.flatMap(entry => {
    const skill = skillById(entry.id);
    if (!skill) return [];
    const requirements = [
      { label: `Niveau ${skill.requiredLevel}`, met: state.player.level >= skill.requiredLevel },
      ...talentRequirements(state, skill).map(({ label, met, talentId }) => ({ label, met, talentId })),
    ];
    const available = entry.status !== 'feature-unavailable';
    const active = available && entry.unlocked && entry.equipped;
    const next = entry.rank < entry.maxRank;
    return [{
      id: entry.id, title: entry.title, description: entry.description, image: entry.image,
      family: 'general', group: entry.tree, branch: entry.branchLabel, kind: talentKinds[skill.kind],
      tier: entry.tierLabel, rank: entry.rank, maxRank: entry.maxRank, owned: entry.unlocked,
      availability: available ? 'functional' : 'declared', active,
      prepared: entry.equipped,
      preparation: entry.equipped ? 'Équipé' : entry.unlocked ? 'Non équipé' : undefined,
      contexts: skill.contexts.map(context => contextLabels[context]),
      requirements, restrictions: available ? ['Le bonus s’applique quand le talent est équipé.'] : undefined,
      currentEffects: entry.unlocked && available ? readableEffects(entry.currentEffects) : undefined,
      nextEffects: next && available ? readableEffects(entry.nextEffects) : undefined,
      cost: next ? `${entry.nextCost} PG` : undefined,
      actions: entry.actions.filter(action => next || action.id !== 'upgrade-skill').map(action => {
        const encounter = encounterReason(state);
        const requirement = requirements.find(item => !item.met);
        let reason = action.disabledReason;
        if (action.id === 'unlock-skill' || action.id === 'upgrade-skill') {
          if (!available) reason = talentFeatureReason(skill) ?? 'Capacité indisponible.';
          else if (requirement) reason = `Prérequis · ${requirement.label}`;
          else if (!action.enabled) reason = 'Points généraux insuffisants.';
        }
        return progressionAction(state, action.id, action.label, encounter ?? reason, action.payload);
      }),
      talent: true,
    }];
  });
}

// Description du comportement observé dans les consommateurs, indépendamment du texte de tuning.
const contextualPowerEffects: Record<string, string> = {
  'blood.blood-analysis': 'Améliore les chances d’assimilation au Sanctuaire.',
  'beasts.primordial-incubation': 'Ajoute 3 à l’attaque des monstres défenseurs en raid.',
  'souls.read-remnants': 'Accorde des indices en résolvant une rencontre urbaine.',
  'souls.spirit-anchor': 'Réduit la perte de cohérence lors d’une assimilation ratée.',
  'souls.soul-library': 'Accorde des indices et de la maîtrise en améliorant la recherche.',
  'mind.emotional-reading': 'Réduit l’infamie en résolvant une rencontre urbaine.',
  'mind.memory-scramble': 'Réduit l’infamie en résolvant une rencontre urbaine.',
  'mind.collective-resonance': 'Augmente la stabilité en résolvant une rencontre urbaine.',
  'laws.rune-enhancement': 'Renforce les pièges pendant le raid.',
  'laws.seal-network': 'Renforce les pièges si au moins deux salles ont un piège armé.',
  'shadows.shadow-step': 'Réduit la durée d’une exploration urbaine.',
  'shadows.mirror-gaze': 'Réduit la pression de recherche en explorant la ville.',
  'shadows.shadow-network': 'Accorde un indice et de la maîtrise lors d’une infiltration.',
  'surface.structural-diagnostics': 'Accorde des indices et de la maîtrise à la construction ou à l’amélioration.',
  'surface.synthetic-interface': 'Récupère de l’énergie et donne de la maîtrise lors de la fabrication.',
  'surface.advanced-automation': 'Donne des matériaux lors de la fabrication.',
  'void.existential-anchor': 'Protège la cohérence après un raid et lors d’une assimilation ratée.',
  'void.overload-pact': 'Ouvre le rituel de surcharge temporaire au Sanctuaire.',
  'hybrid.passage': 'Réduit la durée d’une exploration urbaine.',
};

const spellKinds = { damage: 'Dégâts', heal: 'Soin', lust: 'Luxure', control: 'Entrave', buff: 'Soutien', debuff: 'Affaiblissement' };
const soulSpellEffects: Record<string, string> = {
  marked: 'Marque de vulnérabilité', roar: 'Renforcement offensif', shell: 'Protection',
  slow: 'Ralentissement', mirage: 'Réduction de la précision', summon: 'Invocation',
  dispel: 'Dissipation', linked: 'Partage des dégâts',
};

function spellDetails(spell: (typeof spells)[number], soul = false) {
  const effects = [soulSpellEffects[spell.soulEffect ?? ''] ?? spellKinds[spell.effect]];
  if (spell.effect === 'damage' || spell.effect === 'heal' || spell.effect === 'lust') {
    effects[0] += ` · valeur de base ${spell.magnitude}`;
  }
  if (spell.manaSteal !== undefined) effects.push(`Vol de mana · jusqu’à ${spell.manaSteal}`);
  if (spell.id === 'spank') effects.push('Magnitude ×2 si la cible n’a plus de mana ; aucun mana volé dans ce cas.');
  const restrictions = [
    `Coût de base · ${spell.manaCost} mana`,
    `Recharge · ${spell.cooldownTicks} ${soul ? 'tours du héros' : 'ticks du raid'}`,
    'Lancement en raid, selon la rencontre et l’action disponible.',
  ];
  if (spell.durationTicks > 0) restrictions.push(`Durée de base · ${spell.durationTicks} ${soul ? 'tours du héros' : 'ticks du raid'}`);
  if (spell.soulEffect === 'linked') restrictions.push('Cibles · deux défenseurs vivants, en combat de monstres.');
  else if (spell.soulEffect === 'summon' || spell.effect === 'heal' || spell.effect === 'buff') {
    restrictions.push('Cible · défenseur vivant, en combat de monstres.');
  } else restrictions.push('Cible · envahisseur.');
  if (spell.soulEffect === 'dispel' || spell.soulEffect === 'mirage') restrictions.push('Combat de monstres requis.');
  return { effects, restrictions };
}

function soulEntries(state: GameState): HeroProgressionEntry[] {
  const soul = state.player.soul;
  const available = availablePowers(soul);
  return soulPowers.map(power => {
    const hybrid = hybrids.find(entry => entry.power === power.id);
    const path = soulPaths.find(entry => entry.id === (hybrid?.paths[0] ?? pathOf(power.id)))!;
    const ready = available.some(entry => entry.id === power.id);
    const owned = hybrid ? soul.hybridsSeen.includes(hybrid.id) || ready :
      power.rank === 'I' ? soul.assimilated.some(signature => pathOf(signature) === path.id) || ready :
      soul.learned.includes(power.id);
    const spell = soulSpells.find(entry => entry.id === power.id);
    const liveEffect = contextualPowerEffects[power.id];
    const implemented = !!(spell || liveEffect);
    const availability = !implemented ? 'declared' :
      [
        'blood.blood-fracture', 'beasts.primordial-incubation', 'souls.soul-library', 'mind.emotional-reading',
        'mind.memory-scramble', 'mind.collective-resonance', 'laws.prohibition-seal', 'surface.structural-diagnostics',
        'surface.synthetic-interface', 'surface.advanced-automation', 'surface.aegis-jammer', 'void.conceptual-rupture',
      ].includes(power.id)
        ? 'partial' : 'functional';
    const context = powerContext(power.id);
    const effects = spell ? spellDetails(spell, true) : undefined;
    const prepared = soul.prepared.includes(power.id);
    const trap = soul.trapPrepared.includes(power.id);
    const learning = soulLearning(state, power.id);
    const actions = [];
    const encounter = encounterReason(state);
    if (learning && !owned) {
      const { pg, ps, mastery } = learning.cost;
      const reason = encounter ?? learning.reason;
      actions.push(makeDungeonAction('soul-action', `Apprendre · ${pg} PG + ${ps} PS · ${mastery} maîtrise`,
        !reason, reason ?? '', { mode: 'learn', id: power.id, version: state.dungeon.version }));
    }
    if (ready && implemented) {
      const normal = soulPreparation(state, power.id, undefined, available);
      const reason = encounter ?? normal.reason;
      actions.push(makeDungeonAction('soul-action', prepared ? 'Retirer de la préparation' : 'Préparer',
        !reason, reason ?? '', { mode: 'prepare', id: power.id, version: state.dungeon.version }));
      if (fitsTrap(power.id)) {
        const trapReason = encounter ?? soulPreparation(state, power.id, 'trap', available).reason;
        actions.push(makeDungeonAction('soul-action', trap ? 'Retirer des pièges' : 'Préparer pour les pièges',
          !trapReason, trapReason ?? '', { mode: 'prepare', id: power.id, context: 'trap', version: state.dungeon.version }));
      }
    }
    const reset = owned ? soulTalentReset(state, power.id) : null;
    if (reset) {
      const action = progressionAction(state, 'soul-action', 'Réinitialiser le talent', reset.reason, { mode: 'reset-talent', id: power.id });
      actions.push({ ...action, confirm: `Retirer ${reset.removed.map(entry => entry.title).join(', ')} et récupérer ${reset.refund.pg} PG et ${reset.refund.ps} PS de la voie ? Ces pouvoirs seront retirés du grimoire.` });
    }
    const requirements = hybrid ? hybrid.paths.flatMap(id => {
      const title = soulPaths.find(entry => entry.id === id)!.title;
      return [
        { label: `${title} · voie active`, met: soul.active.some(signature => pathOf(signature) === id) },
        { label: `${title} · 100 de maîtrise`, met: (soul.mastery[id] ?? 0) >= 100 },
      ];
    }) : learning?.requirements ?? (implemented ? [{ label: 'Une signature active de cette voie', met: ready }] : undefined);
    const restrictions = [contexts[context]!, ...(effects?.restrictions ?? [])];
    if (implemented) restrictions.push('Préparation au Sanctuaire.');
    if (implemented && ready && soul.coherence <= 0) restrictions.push('Cohérence insuffisante.');
    return {
      id: power.id, title: power.title, description: power.effect, image: spell?.image ?? `/images/icons/${hybrid ? 'hybrids' : 'paths'}/${hybrid?.id ?? path.id}.webp`,
      family: soulFamily[path.axis], group: hybrid ? 'Hybridations' : path.title,
      branch: hybrid?.title, kind: spell ? 'Sort d’âme' : 'Pouvoir de voie', tier: `Palier ${power.rank}`,
      owned, availability, requirements, restrictions, magic: spell !== undefined,
      contexts: [contexts[context]!, ...(fitsTrap(power.id) ? [contexts.trap!] : [])],
      active: implemented && ready && soul.coherence > 0 && (prepared || trap),
      prepared: implemented && (prepared || trap),
      preparation: ready && implemented ? [prepared && 'Préparé', trap && 'Préparé pour les pièges'].filter(Boolean).join(' · ') || 'Non préparé' : undefined,
      currentEffects: effects?.effects ?? (liveEffect ? [liveEffect] : undefined),
      actions, talent: true,
    };
  });
}

function classicSpellEntries(state: GameState): HeroProgressionEntry[] {
  return spells.filter(spell => !BLACK_MARKET_SPELL_IDS.has(spell.id) ||
    state.knownSpellIds.has(spell.id) || state.storyFlags.NPC_SERVICE_OLGA_BLACK_MARKET_SPELLS === true).map(spell => {
    const owned = state.knownSpellIds.has(spell.id);
    const prepared = state.preparedSpellIds.has(spell.id);
    const rank = owned ? spellRankFor(state, spell.id) : 0;
    const levelOk = state.player.level >= spell.requiredLevel;
    const next = owned && rank < MAX_SPELL_RANK;
    const cost = owned ? next ? SPELL_UPGRADE_COST : undefined : SPELL_COSTS[spell.id];
    const { effects, restrictions } = spellDetails(spell);
    const encounter = encounterReason(state);
    const actions = [];
    if (!owned && cost !== undefined) {
      restrictions.push('Apprentissage au Comptoir arcanique.');
      if (state.surface.service === 'arcane-emporium') {
        const reason = encounter ?? serviceReason(state, 'arcane-emporium') ??
          (!levelOk ? `Niveau ${spell.requiredLevel} requis.` : state.dungeon.gold < cost ? 'Or insuffisant.' : undefined);
        actions.push(progressionAction(state, 'purchase-spell', `Apprendre · ${cost} or`, reason, { spellId: spell.id }));
      }
    }
    if (owned) {
      restrictions.push('Préparation au Sanctuaire.');
      const { reason } = classicSpellPreparation(state, spell.id);
      actions.push(progressionAction(state, 'toggle-prepared-spell', prepared ? 'Retirer de la préparation' : 'Préparer', reason, { spellId: spell.id }));
    }
    if (next) {
      const reason = encounter ?? (!levelOk ? `Niveau ${spell.requiredLevel} requis.` : state.dungeon.gold < SPELL_UPGRADE_COST ? 'Or insuffisant.' : undefined);
      actions.push(progressionAction(state, 'upgrade-spell', `Améliorer au rang ${rank + 1} · ${SPELL_UPGRADE_COST} or`, reason, { spellId: spell.id }));
    }
    return {
      id: spell.id, title: spell.title, image: spell.image, group: 'Grimoire classique',
      family: spell.effect === 'lust' ? 'lust' : 'essence', kind: spellKinds[spell.effect],
      owned, rank, maxRank: MAX_SPELL_RANK, availability: 'functional', active: owned && prepared,
      magic: true, contexts: ['Combat de raid'],
      prepared, preparation: owned ? prepared ? 'Préparé' : 'Non préparé' : undefined,
      restrictions, requirements: [{ label: `Niveau ${spell.requiredLevel}`, met: levelOk }],
      currentEffects: owned ? [...effects, `Puissance liée au rang · +${spellRankBonusPercent(rank)} %`] : effects,
      nextEffects: next ? [`Puissance liée au rang · +${spellRankBonusPercent(rank + 1)} %`] : undefined,
      cost: cost === undefined ? undefined : `${cost} or`, actions, talent: false,
    };
  });
}

const sinEffects: Record<string, [string, string]> = {
  throatDamagePercent: ['LUST appliquée par les actes oraux', ' %'],
  presenceReputationPoints: ['Présence et réputation', ' points'],
  lustMagnitudePercent: ['Puissance des sorts de Luxure', ' %'],
  lustDamage: ['Luxure appliquée par l’acte', ''],
  lustDefer: ['Luxure différée par l’acte', ''],
  moldQualityBonus: ['Qualité du moule', ''],
  onaholeUses: ['Utilisations de l’objet fabriqué', ''],
  coherenceRecovery: ['Cohérence récupérée', ''],
  coherenceRestored: ['Cohérence restaurée par la sieste', ''],
  restrainedDamagePercent: ['Dégâts sur cible entravée', ' %'],
  correctionDamage: ['Dégâts de Correction', ' PV'],
  markPenalty: ['Marque · résistance CTRL et dégâts subis', ' %'],
  resistanceBreak: ['Réduction de la résistance choisie', ' pp'],
  concurrentContracts: ['Contrats simultanés', ''],
  lustRagePercent: ['Bonus de dégâts par seuil de 25 de jauge', ' %'],
};

function sinEntries(state: GameState): HeroProgressionEntry[] {
  const sin = ensureSinState(state.player);
  const encounter = encounterReason(state);
  const talents: HeroProgressionEntry[] = sinTalents.map(talent => {
    const rank = sin.learned[talent.id] ?? 0;
    const active = sinTalentActiveRank(state, talent.id) > 0;
    const cost = rank < talent.maxRank ? sinTalentPgCost(talent, rank + 1) : undefined;
    const effects = (at: number) => talent.effects.flatMap(effect => {
      const label = sinEffects[effect.axis];
      const value = effect.values[at - 1];
      return label && value !== undefined ? [`${label[0]} · ${value}${label[1]}`] : [];
    });
    const gaze = talent.id === 'envy.trunk.gaze';
    // Banquier de chair has no lease/auction executor to consume this axis
    // yet. Keep the talent visible as declared instead of claiming a live
    // effect merely because the Avarice quest has been completed.
    const greedBankerUnimplemented = talent.id === 'greed.crown.banker';
    const declared = talent.featureFlag !== undefined &&
      !(talent.sinId === 'greed' && talent.branchId === 'crown' && sinQuestIvGreedUnlocked(state)) || greedBankerUnimplemented;
    const currentEffects = effects(rank);
    if (gaze && rank > 0) currentEffects.push('Ouvre le Geass quand ses autres conditions sont réunies.');
    const reason = encounter ?? sinTalentPurchaseBlockers(state, talent.id)[0];
    const branch = { trunk: 'Tronc', crown: 'Couronnement' }[talent.branchId] ??
      sinTalents.find(entry => entry.sinId === talent.sinId && entry.branchId === talent.branchId)?.title;
    return {
      id: talent.id, title: talent.title, description: talent.description,
      family: 'lust', group: SIN_LABELS[talent.sinId], branch, kind: talentKinds[talent.kind], tier: `Palier ${talent.sinTier}`,
      rank, maxRank: talent.maxRank, owned: rank > 0, active: active && !greedBankerUnimplemented,
      contexts: talent.contexts.map(context => contextLabels[context]),
      availability: declared ? 'declared' : gaze || talent.id === 'wrath.break.break' ? 'partial' : effects(1).length ? 'functional' : 'declared',
      requirements: [
        { label: `Souillure · ${sin.taint[talent.sinId]}/${talent.taintRequired}`, met: sin.taint[talent.sinId] >= talent.taintRequired },
        { label: `Niveau ${SIN_TIER_LEVEL[talent.sinTier]}`, met: state.player.level >= SIN_TIER_LEVEL[talent.sinTier] },
        ...sinTalentRequirements(state, talent),
      ],
      restrictions: rank > 0 && !active ? ['Rang appris, actuellement inactif.'] : undefined,
      currentEffects: declared ? undefined : currentEffects,
      nextEffects: cost !== undefined && !declared ? effects(rank + 1) : undefined,
      cost: cost === undefined ? undefined : `${cost} PG`,
      actions: cost === undefined ? [] : [
        progressionAction(state, 'sin-learn', `${rank ? 'Améliorer' : 'Apprendre'} · rang ${rank + 1} · ${cost} PG`, reason, { id: talent.id, rank: rank + 1 }),
      ],
      talent: true,
    };
  });
  const crossovers: HeroProgressionEntry[] = sinCrossovers.map(entry => {
    const owned = sin.crossovers.includes(entry.id);
    const cost = SIN_RANK_PG_COST.crossover;
    const reason = encounter ?? sinCrossoverBlockers(state, entry.id)[0];
    return {
      id: entry.id, title: entry.title, description: entry.effect, family: 'lust', group: 'Croisements',
      owned, availability: 'declared', cost: owned ? undefined : `${cost} PG`, talent: true,
      requirements: entry.sinIds.map(id => ({ label: `${SIN_LABELS[id]} · palier III atteint`, met: sin.palierReached[id] >= 3 })),
      actions: owned ? [] : [progressionAction(state, 'sin-learn', `Découvrir · ${cost} PG`, reason, { id: entry.id })],
    };
  });
  return [...talents, ...crossovers];
}

/** PG déjà payés par famille : rangs possédés × coûts cumulés (PROG-09). */
function investedTotals(state: GameState) {
  const sin = ensureSinState(state.player);
  let general = 0;
  for (const [skillId, rank] of Object.entries(state.player.skills)) {
    const skill = skillById(skillId);
    if (!skill) continue;
    for (let current = 1; current <= rank; current += 1) general += rankCostOf(skill, current);
  }
  let sins = 0;
  for (const talent of sinTalents) {
    const rank = sin.learned[talent.id] ?? 0;
    for (let current = 1; current <= rank; current += 1) sins += sinTalentPgCost(talent, current);
  }
  sins += sin.crossovers.length * SIN_RANK_PG_COST.crossover;
  const powerById = new Map<string, (typeof soulPowers)[number]>(soulPowers.map(power => [power.id, power]));
  let powersPg = 0;
  let powersPs = 0;
  for (const id of state.player.soul.learned) {
    const power = powerById.get(id);
    const cost = power ? (rankCosts as Record<string, { pg: number; ps: number }>)[power.rank] : undefined;
    if (!cost) continue;
    powersPg += cost.pg;
    powersPs += cost.ps;
  }
  return { general, sins, powersPg, powersPs };
}

export function heroProgressionDto(state: GameState, general: HeroSkillDto[]): HeroProgressionDto {
  const soul = state.player.soul;
  const ledger = state.progression;
  return {
    entries: [...generalEntries(state, general), ...classicSpellEntries(state), ...soulEntries(state), ...sinEntries(state)],
    paths: Object.fromEntries(soulPaths.map(path => [path.title, {
      description: path.origin,
      mastery: soul.mastery[path.id] ?? 0,
      specialization: soul.specialization[path.id] ?? 0,
      active: soul.active.some(signature => pathOf(signature) === path.id),
    }])),
    invested: investedTotals(state),
    ledger: ledger ? {
      totalGeneral: ledger.totalGeneral,
      totalSpecialization: ledger.totalSpecialization,
      recent: ledger.recent.map(record => ({
        id: record.id,
        sourceType: record.sourceType,
        sourceId: record.sourceId,
        budgetId: record.budgetId,
        generalPoints: record.generalPoints,
        specializationPoints: record.specializationPoints,
        ...(record.statPoints ? { statPoints: record.statPoints } : {}),
        targetPathId: record.targetPathId,
        day: record.day,
      })),
      ...(ledger.spending ? { spending: ledger.spending.slice(-50).reverse().map(record => ({ ...record })) } : {}),
      ...(ledger.experience ? { experience: ledger.experience.slice(-50).reverse().map(record => ({ ...record })) } : {}),
    } : undefined,
  };
}
