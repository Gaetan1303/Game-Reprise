import type { BattleState, BattleActor } from './battleSim.js';
import type { SpellDef } from '../../content/src/spells.js';
import { effectiveControlResistance } from '../../domain/src/models.js';

export function spellExpiry(spell: SpellDef, tick: number) {
  return spell.tags.includes('soul')
    ? {endsAt: Number.MAX_SAFE_INTEGER, remainingLordTurns: spell.durationTicks}
    : {endsAt: tick + spell.durationTicks};
}

export function advanceSoulDurations(battle: BattleState) {
  for (const actor of battle.actors) {
    actor.statuses = actor.statuses.filter(status=>{
      if (status.remainingLordTurns === undefined) return true;
      status.remainingLordTurns--;
      if (status.remainingLordTurns > 0) return true;
      if (status.id === 'summoned') actor.hp = 0;
      return false;
    });
  }
}

export function applySoulEffect(
  battle: BattleState,
  target: BattleActor,
  spell: SpellDef,
  tick: number,
  options: Readonly<{ summonAttackBonusPercent?: number }> = {},
) {
  const effect = spell.soulEffect;
  if (!effect) return false;
  const ally = battle.actors.find(a => a.side === 'dungeon' && a.hp > 0);
  if (effect === 'dispel') {
    const removable = target.statuses.filter(s => s.id === 'buff' && s.endsAt > tick).slice(0, spell.magnitude);
    if (!removable.length) {
      if (!target.mana) throw new Error('Aucun effet ou Mana à dissiper.');
      target.mana = Math.max(0,target.mana - Math.ceil(spell.magnitude));
    }
    target.statuses = target.statuses.filter(s => !removable.includes(s));
  } else if (effect === 'linked') {
    const partners=battle.actors.filter(a=>a.side==='dungeon' && a.hp>0).slice(0,2);
    if (partners.length<2) throw new Error('Deux alliés vivants sont nécessaires.');
    for(const partner of partners) partner.statuses.push({id:'linked',magnitude:spell.magnitude,...spellExpiry(spell,tick)});
  } else if (effect === 'summon') {
    if (!ally) throw new Error('Invocation impossible sans défenseur.');
    const id = 'echo-' + tick + '-' + battle.round;
    // Héritage Nécromancien : +15 % aux dégâts des invocations spectrales.
    const summonBonus = options.summonAttackBonusPercent ?? 0;
    battle.actors.push({ ...ally, id, name: spell.title, kind: 'ally', combatStyle: 'physical',
      hp: 12, maxHp: 12, attack: Math.max(1, Math.round(spell.magnitude * (100 + summonBonus) / 100)), attackInterval: 1, lustAttack: 0,
      statuses: [{id:'summoned', magnitude:1, ...spellExpiry(spell,tick)}], tags:[], commandedTargetId:null });
    battle.turnOrder.push(id);
  } else {
    const allied = effect === 'shell' || effect === 'roar';
    const actor = allied ? ally : target;
    if (!actor) throw new Error('Un allié vivant est nécessaire.');
    const magnitude = spell.magnitude * (allied ? 1 : (100-effectiveControlResistance(target, tick))/100);
    if (magnitude > 0) actor.statuses.push({id:effect, magnitude, ...spellExpiry(spell,tick)});
  }
  return true;
}
