import { sinPayment } from '../sins/payment.js';
import { spellPayment } from '../soul/spellbook.js';
import { spellClock, spellRequiresTargetMana } from '../../../../../packages/content/src/spells.js';
import { SHADOW_STRIKE_ENERGY_COST } from '../state/definitions.js';
import type { GameState } from '../state/types.js';
import type {
  BattleDto,
  BattleActorDto,
  DungeonAction,
} from '../../../../../packages/contracts/src/rooms.js';
import {
  MONSTER_COMMAND_FAMILIES,
  MONSTER_LIMIT_BREAK_MAX,
  MONSTER_MAGIC_MANA_COST,
  monsterCommandFamily,
  monsters,
} from '../../../../../packages/content/src/index.js';
import { raiderActImage, raiderStatusImage } from '../raid/images.js';
import { makeDungeonAction } from './actions.js';
import { sinEdgeDeferLust, sinFingersLust, sinCorrectionDamage, sinCorrectionMarks, sinCombatDamagePercent } from '../sins/engine.js';
import { effectiveResistance } from '../../../../../packages/domain/src/models.js';
import { sinBreakMagnitude } from '../sins/engine.js';
import { combatSpellBonusPercent } from '../soul/spellbook.js';
import { shadowStrikeDamage } from '../systems/hero.js';
import { lustImpulseProfile, simpleAttackProfile } from '../systems/universalAttacks.js';

export function battleDto(state: GameState): BattleDto | null {
  const active = state.activeRaid;
  if (active === null || active.raid.battle === null) {
    return null;
  }
  const battle = active.raid.battle;
  const room = state.dungeon.rooms.get(battle.roomId);
  const actors: BattleActorDto[] = battle.actors.map((actor) => ({
    id: actor.id,
    name: actor.name,
    kind: actor.kind,
    side: actor.side,
    image: actor.kind === 'raider'
      ? raiderStatusImage(active, actor.lust, actor.maxLust)
      : actor.image ?? null,
    hp: actor.hp,
    maxHp: actor.maxHp,
    mana: actor.kind === 'raider' ? active.raid.raider.mana ?? 0 : actor.mana ?? 0,
    maxMana: actor.kind === 'raider'
      ? active.raid.raider.maxMana ?? active.raid.raider.mana ?? 0
      : actor.maxMana ?? actor.mana ?? 0,
    attack: actor.attack,
    combatStyle: actor.combatStyle,
    lust: actor.lust,
    maxLust: actor.maxLust,
    resistances: {
      damage: effectiveResistance(actor, 'damage', active.world.tick),
      lust: effectiveResistance(actor, 'lust', active.world.tick),
      control: effectiveResistance(actor, 'control', active.world.tick),
    },
    statuses: actor.statuses
      .filter((status) => status.endsAt > active.world.tick)
      .map((status) => ({
        id: status.id,
        magnitude: status.magnitude,
        ...(status.remainingLordTurns === undefined ? {remainingTicks:status.endsAt-active.world.tick} : {remainingLordTurns:status.remainingLordTurns}),
      })),
    initiative: actor.initiative,
  }));
  const raider = actors.find((actor) => actor.kind === 'raider');
  const actions: DungeonAction[] = [];
  if (battle.outcome === null && active.pendingCapture === null && !active.complete) {
    const lordActive = battle.activeActorId === battle.lord.id;
    const canAct = lordActive && !battle.playerActionUsed && !active.raid.lordAway;
    const shadowEnabled = canAct && state.player.energy >= SHADOW_STRIKE_ENERGY_COST;
    const strikeTarget = battle.actors.find(actor => actor.kind === 'raider' && actor.hp > 0);
    const simpleProfile = simpleAttackProfile(state);
    const simpleStyleLabel = simpleProfile.style === 'physical' ? 'physique' : 'magique';
    const simpleHeritage = simpleProfile.heritagePercent !== 0
      ? ` · héritage ${simpleProfile.heritagePercent > 0 ? '+' : ''}${simpleProfile.heritagePercent} %`
      : '';
    const simpleReason = !lordActive
      ? `${state.player.name} n’est pas le personnage actif.`
      : !canAct
        ? `L’action de ${state.player.name} est déjà utilisée pour cette activation.`
        : '';
    // Attaque simple : première position du menu Attaque, gratuite (0 ressource).
    actions.push(
      makeDungeonAction(
        'simple-strike',
        `Attaque simple · ${simpleProfile.power} PV de base · ${simpleStyleLabel} (${simpleProfile.statLabel})${simpleHeritage} · ${strikeTarget?.name ?? 'Adversaire'} · 0 ressource`,
        simpleReason === '' && strikeTarget !== undefined,
        strikeTarget === undefined ? 'Aucun adversaire présent.' : simpleReason,
      ),
    );
    // Impulsion LUST : première position du menu LUST, gratuite (0 ressource).
    const lustProfile = lustImpulseProfile(state);
    const lustTarget = battle.actors.find(actor => actor.kind === 'raider' && actor.hp > 0);
    const lustFull = lustTarget !== undefined && lustTarget.lust >= lustTarget.maxLust;
    const lustReason = !lordActive
      ? `${state.player.name} n’est pas le personnage actif.`
      : !canAct
        ? `L’action de ${state.player.name} est déjà utilisée pour cette activation.`
        : lustTarget === undefined
          ? 'Aucun adversaire présent.'
          : lustFull
            ? 'La cible a atteint sa limite de luxure.'
            : '';
    actions.push(
      makeDungeonAction(
        'lust-impulse',
        `Impulsion LUST · ${lustProfile.power} Luxure · ${lustProfile.statLabel} · ${lustTarget?.name ?? 'Adversaire'} · 0 ressource`,
        lustReason === '',
        lustReason,
      ),
    );
    const strikeDamage = Math.floor(shadowStrikeDamage(state) * (1 + (strikeTarget ? sinCombatDamagePercent(state, strikeTarget, active.world.tick) : 0) / 100));
    actions.push(
      makeDungeonAction(
        'shadow-strike',
        `Frappe de l’ombre · ${strikeDamage} PV de base · ${strikeTarget?.name ?? 'Adversaire'} · 1 énergie`,
        shadowEnabled,
        !lordActive
          ? `${state.player.name} n’est pas le personnage actif.`
          : !canAct
            ? `L’action de ${state.player.name} est déjà utilisée pour cette activation.`
            : 'Pas assez d’énergie.',
      ),
    );
    const correction = sinPayment(state, 'correction');
    const breaking = sinPayment(state, 'break');
    const fingers = sinPayment(state, 'fingers');
    const edge = sinPayment(state, 'edge');
    const sinTarget = battle.actors.find((actor) => actor.kind === 'raider' && actor.hp > 0);
    const correctionDamage = sinCorrectionDamage(state);
    if (sinTarget && correctionDamage > 0) {
      const damage = Math.floor(correctionDamage * (1 + sinCombatDamagePercent(state, sinTarget, active.world.tick) / 100));
      const reason = !canAct ? 'Attendez votre activation.' : correction.reason ?? '';
      actions.push(makeDungeonAction('sin-lust-act',
        `Correction · ${damage} PV · −8 pp CTRL${sinCorrectionMarks(state) ? ' · marque' : ''} · 2 tours · ${correction.label}`,
        !reason, reason, { act: 'correction', targetId: sinTarget.id }));
    }
    const breakMagnitude = sinBreakMagnitude(state);
    if (sinTarget && breakMagnitude > 0) {
      for (const [axis, label] of [['damage', 'PV'], ['lust', 'Luxure'], ['control', 'CTRL']] as const) {
        const reason = !canAct ? 'Attendez votre activation.' : breaking.reason ? breaking.reason :
          sinTarget.resistances[axis] <= 0 ? 'La cible ne possède pas cette résistance.' : '';
        actions.push(makeDungeonAction('sin-lust-act', `Bris · ${label} −${breakMagnitude} pp · 2 tours · ${breaking.label}`,
          !reason, reason, { act: 'break', targetId: sinTarget.id, resistance: axis }));
      }
    }
    const fingersLust = sinFingersLust(state);
    const edgeDefer = sinEdgeDeferLust(state);
    const fingersEnabled = canAct && !fingers.reason && fingersLust > 0 &&
      sinTarget !== undefined && sinTarget.lust < sinTarget.maxLust;
    actions.push(
      makeDungeonAction(
        'sin-lust-act',
        `Doigts experts · ${fingers.label}`,
        fingersEnabled,
        fingersLust <= 0
          ? 'Talent de Luxure « lust.hands.fingers » requis.'
          : !lordActive
            ? `${state.player.name} n’est pas le personnage actif.`
            : !canAct
              ? `L’action de ${state.player.name} est déjà utilisée pour cette activation.`
              : fingers.reason
                ? fingers.reason
                : 'La cible a atteint sa limite de luxure.',
        { act: 'fingers' },
      ),
    );
    const edgeEnabled = canAct && !edge.reason && edgeDefer > 0 &&
      sinTarget !== undefined && sinTarget.lust > 0;
    actions.push(
      makeDungeonAction(
        'sin-lust-act',
        `Bord · ${edge.label}`,
        edgeEnabled,
        edgeDefer <= 0
          ? 'Talent de Luxure « lust.hands.edge » requis.'
          : !lordActive
            ? `${state.player.name} n’est pas le personnage actif.`
            : !canAct
              ? `L’action de ${state.player.name} est déjà utilisée pour cette activation.`
              : edge.reason
                ? edge.reason
                : 'La cible n’a pas de luxure à différer.',
        { act: 'edge' },
      ),
    );
    for (const spell of active.raid.spells) {
      if (spell.tags.includes('soul') && !state.player.soul.prepared.includes(spell.id)) continue;
      if (!spell.tags.includes('soul') && !spell.id.startsWith('tutorial-') && !state.preparedSpellIds.has(spell.id)) continue;
      const lastCastAt = active.raid.lastSpellAt.get(spell.id) ?? -spell.cooldownTicks;
      const coolingDown = spellClock(spell,active.world.tick,active.raid.lordTurn) - lastCastAt < spell.cooldownTicks;
      const defender = battle.actors.find(
        (actor) => actor.side === 'dungeon' && actor.hp > 0,
      );
      const needsDefender =
        (spell.effect === 'heal' || spell.effect === 'buff') &&
        (defender === undefined ||
          (spell.effect === 'heal' && defender.hp >= defender.maxHp));
      const needsManaToSteal =
        spellRequiresTargetMana(spell) && (active.raid.raider.mana ?? 0) <= 0;
      const noDispelTarget = spell.soulEffect === 'dispel' && !raider?.mana && !raider?.statuses.some(s=>s.id==='buff');
      const needsPartner=spell.soulEffect==='linked' && battle.actors.filter(a=>a.side==='dungeon' && a.hp>0).length<2;
      const payment = spellPayment(state, spell, active.raid.trapEncounter ? 'trap' : 'battle');
      const enabled = !needsPartner && !noDispelTarget &&
        !payment.quote.reason &&
        !coolingDown &&
        canAct &&
        !needsDefender &&
        !needsManaToSteal;
      const disabledReason = needsPartner ? 'Deux alliés vivants sont nécessaires.' : noDispelTarget ? 'Aucun effet dissipable.' :
        payment.quote.reason
          ? payment.quote.reason
          : coolingDown
            ? 'Ce sort est encore en recharge.'
            : !canAct
              ? `L’action de ${state.player.name} est déjà utilisée pour ce tour.`
              : needsDefender
                ? 'Ce sort nécessite un défenseur vivant dans le combat.'
                : needsManaToSteal
                  ? 'Le Raider n’a plus de mana à voler.'
                : '';
      actions.push(
        makeDungeonAction(
          'cast-spell',
          `${spell.title} · ${payment.label}`,
          enabled,
          disabledReason,
          {
            spellId: spell.id,
            spellTitle: spell.title,
            image: spell.image,
            manaCost: payment.quote.mana, costLabel: payment.label,
            effect: spell.effect,
            magnitude: Math.floor(spell.magnitude * (100 + combatSpellBonusPercent(state, spell, { ...(sinTarget ?? active.raid.raider), mana: active.raid.raider.mana }, active.world.tick)) / 100),
            durationTicks: spell.durationTicks,
            cooldownTicks: spell.cooldownTicks,
            target: spell.effect === 'heal' || spell.effect === 'buff' ? defender?.name ?? 'Allié' : sinTarget?.name ?? 'Adversaire',
            ...(spell.effect === 'heal' || spell.effect === 'buff' ? (defender ? { targetId: defender.id } : {}) : { targetId: sinTarget?.id ?? 'raider' }),
            ...(spell.manaSteal === undefined ? {} : { manaSteal: spell.manaSteal }),
            ...(spell.soulEffect === undefined ? {} : { soulEffect: spell.soulEffect }),
          },
        ),
      );
    }
    if (raider !== undefined) {
      for (const actor of battle.actors) {
        if (actor.side !== 'dungeon' || actor.kind !== 'monster' || actor.hp <= 0) {
          continue;
        }
        const monster = monsters.find((item) => item.title === actor.name);
        const family = monster === undefined ? 'transfuge' : monsterCommandFamily(monster);
        const familyDef = MONSTER_COMMAND_FAMILIES[family];
        const targetOk =
          raider.hp > 0 && !(raider.lust >= raider.maxLust) && !battle.outcome;
        const commandable = canAct && targetOk;
        const commandActs: Array<{
          act: 'attack' | 'magic' | 'special' | 'lust' | 'limit';
          label: string;
          enabled: boolean;
          reason: string;
        }> = [
          {
            act: 'attack',
            label: `Ordonner à ${actor.name} : attaquer ${raider.name}`,
            enabled: commandable,
            reason: commandable ? '' : battle.playerActionUsed ? `L’action de ${state.player.name} est déjà utilisée pour ce tour.` : `${state.player.name} n’est pas le personnage actif.`,
          },
          {
            act: 'magic',
            label: `Ordonner à ${actor.name} : magie (${MONSTER_MAGIC_MANA_COST} mana) sur ${raider.name}`,
            enabled: commandable && state.player.mana >= MONSTER_MAGIC_MANA_COST,
            reason: !commandable
              ? battle.playerActionUsed
                ? `L’action de ${state.player.name} est déjà utilisée pour ce tour.`
                : `${state.player.name} n’est pas le personnage actif.`
              : state.player.mana < MONSTER_MAGIC_MANA_COST
                ? 'Pas assez de mana.'
                : '',
          },
          {
            act: 'special',
            label: `Ordonner à ${actor.name} : ${familyDef.specialTitle} (${familyDef.specialLustCost} luxure) sur ${raider.name}`,
            enabled: commandable && actor.lust >= familyDef.specialLustCost,
            reason: !commandable
              ? battle.playerActionUsed
                ? `L’action de ${state.player.name} est déjà utilisée pour ce tour.`
                : `${state.player.name} n’est pas le personnage actif.`
              : actor.lust < familyDef.specialLustCost
                ? 'Pas assez de luxure pour cette capacité.'
                : '',
          },
          {
            act: 'lust',
            label: `Ordonner à ${actor.name} : action de luxure sur ${raider.name}`,
            enabled: commandable,
            reason: commandable ? '' : battle.playerActionUsed ? `L’action de ${state.player.name} est déjà utilisée pour ce tour.` : `${state.player.name} n’est pas le personnage actif.`,
          },
          {
            act: 'limit',
            label: `Limite : ${actor.name} et ${state.player.name} → ${raider.name}`,
            enabled: commandable && battle.limitBreak >= MONSTER_LIMIT_BREAK_MAX,
            reason: !commandable
              ? battle.playerActionUsed
                ? `L’action de ${state.player.name} est déjà utilisée pour ce tour.`
                : `${state.player.name} n’est pas le personnage actif.`
              : battle.limitBreak < MONSTER_LIMIT_BREAK_MAX
                ? 'La jauge de Limite n’est pas encore pleine.'
                : '',
          },
        ];
        for (const entry of commandActs) {
          actions.push(
            makeDungeonAction(
              'battle-command',
              entry.label,
              entry.enabled,
              entry.reason,
              { actorId: actor.id, targetId: raider.id, act: entry.act },
            ),
          );
        }
      }
    }
    actions.push(makeDungeonAction('end-battle-turn', 'Terminer le tour', true, ''));
  }
  const source = battle.actors.find(actor => actor.id === battle.violation?.actorId);
  const actByTag: Record<string, string> = {
    tentacle: 'tentacle', spider: 'restraint', arcane: 'hypnosis', demon: 'overstim',
  };
  const act = source?.tags.map(tag => actByTag[tag]).find(Boolean) ?? 'tease';
  return {
    id: battle.id,
    roomId: battle.roomId,
    roomTitle: room?.title ?? '',
    round: battle.round,
    turnOrder: [...battle.turnOrder],
    turnIndex: battle.turnIndex,
    activeActorId: battle.activeActorId,
    lord: active.raid.lordAway ? null : { id: battle.lord.id, name: battle.lord.name },
    actors,
    playerActionUsed: battle.playerActionUsed,
    limitBreak: battle.limitBreak,
    violation: battle.violation === null ? null : { ...battle.violation, image: raiderActImage(active, act) },
    outcome: battle.outcome === null ? null : { ...battle.outcome },
    actions,
  };
}
