import { sinPayment } from '../sins/payment.js';
import { spellPayment } from '../soul/spellbook.js';
import { spellClock, spellRequiresTargetMana } from '../../../../../packages/content/src/spells.js';
import { effectiveResistance } from '../../../../../packages/domain/src/models.js';
import { Lust } from '../../../../../packages/lust/src/stages.js';
import { SHADOW_STRIKE_ENERGY_COST } from '../state/definitions.js';
import type { GameState } from '../state/types.js';
import type { RaidViewDto, DungeonAction } from '../../../../../packages/contracts/src/rooms.js';
import { raiderStatusImage, trapResultImage } from '../raid/images.js';
import { raiderCharacterSheetDto } from './characters.js';
import { battleDto } from './battle.js';
import { roomOccupantDto } from './rooms.js';
import { MASTER_DOMINATION_ACTS } from '../raid/dominationActs.js';
import { makeDungeonAction } from './actions.js';
import { ACT_LABELS } from '../../../../../packages/lust/src/domination.js';
import { monsters, traps } from '../../../../../packages/content/src/index.js';
import { combatSpellBonusPercent } from '../soul/spellbook.js';
import { sinCorrectionDamage, sinCombatDamagePercent } from '../sins/engine.js';
import { shadowStrikeDamage } from '../systems/hero.js';
import { lustImpulseProfile, simpleAttackProfile } from '../systems/universalAttacks.js';

export function raidView(state: GameState): RaidViewDto {
  const active = state.activeRaid;
  if (active === null) {
    throw new Error('There is no active raid to display.');
  }
  const roomId = active.raid.enteredRoomId;
  const room = roomId == null ? undefined : state.dungeon.rooms.get(roomId);
  return {
    id: active.id,
    day: active.day,
    raiderNumber: Math.min(active.raiderIndex + 1, active.raiderCount),
    raiderCount: active.raiderCount,
    roomNumber: active.raid.roomIndex + 1,
    roomCount: active.raid.roomIds.length,
    currentRaider: {
      id: active.raid.raider.id ?? `${active.id}-raider-${active.raiderIndex + 1}`,
      name: active.raid.raider.name ?? `Raider ${active.raiderIndex + 1}`,
      image: active.raid.trapPhase === 'result'
        ? trapResultImage(active, traps.find(item => item.id === (room?.occupants.find(occupant => occupant.id === active.raid.selectedTrapId && occupant.kind === 'trap') as Extract<NonNullable<typeof room>['occupants'][number], { kind: 'trap' }> | undefined)?.trapId)?.visualTags ?? [])
        : raiderStatusImage(active, active.raid.raider.lust, active.raid.raider.maxLust),
      lustStage: Lust.of(active.raid.raider.lust, active.raid.raider.maxLust).stage,
      level: active.raiderLevel,
      damage: active.raid.raider.damage,
      mana: active.raid.raider.mana ?? 0,
      maxMana: active.raid.raider.maxMana ?? active.raid.raider.mana ?? 0,
      traits: [...active.raid.raider.traits],
      resistances: {
        damage: effectiveResistance(active.raid.raider, 'damage', active.world.tick),
        lust: effectiveResistance(active.raid.raider, 'lust', active.world.tick),
        control: effectiveResistance(active.raid.raider, 'control', active.world.tick),
      },
      sheet: raiderCharacterSheetDto(active.raiderProfileId, active.raiderLevel, state.player.level),
    },
    raiderHp: active.raid.raider.hp,
    maxRaiderHp: active.raid.maxRaiderHp,
    raiderMana: active.raid.raider.mana ?? 0,
    maxRaiderMana: active.raid.raider.maxMana ?? active.raid.raider.mana ?? 0,
    round: active.raid.round,
    roundWinner: active.raid.roundWinner,
    violation: active.raid.violation,
    captureCause: active.raid.captureCause,
    playerActionUsed: active.raid.playerActionUsed,
    raiderLust: active.raid.raider.lust,
    maxRaiderLust: active.raid.raider.maxLust,
    raiderStatuses: active.raid.raider.statuses
      .filter((status) => status.endsAt > active.world.tick)
      .map((status) => ({
        id: status.id,
        magnitude: status.magnitude,
        ...(status.remainingLordTurns === undefined ? { remainingTicks: status.endsAt - active.world.tick } : { remainingLordTurns: status.remainingLordTurns }),
      })),
    battle: battleDto(state),
    trapEncounter: active.raid.trapEncounter,
    trapPhase: active.raid.trapEncounter === null ? null : active.raid.trapPhase ?? 'selection',
    selectedTrapId: active.raid.selectedTrapId ?? null,
    trapArsenal: active.raid.trapEncounter === null ? [] : (room?.occupants ?? [])
      .filter((occupant) => occupant.kind === 'trap')
      .map((occupant) => {
        const definition = traps.find(item => item.id === occupant.trapId);
        const reason = !occupant.armed ? 'Piège désarmé.'
          : occupant.cooldownUntilTick > active.world.tick ? 'Piège en recharge.'
          : occupant.lastTriggeredRaiderId === active.raid.raider.id ? 'Déjà déclenché contre ce Raider.' : '';
        return { id: occupant.id, definitionId: occupant.trapId, title: definition?.title ?? occupant.trapId,
          family: definition?.family ?? 'physical', image: definition?.image ?? '/images/icons/trap_icon.webp',
          effect: occupant.effect, magnitude: occupant.magnitude, armed: occupant.armed,
          enabled: reason === '', disabledReason: reason };
      }),
    steps: active.raid.steps,
    currentRoom:
      room === undefined
        ? null
        : {
            id: room.id,
            title: room.title,
            occupant: roomOccupantDto(state, room.occupants[0] ?? null, room.tier),
            occupants: room.occupants.map((occupant) => roomOccupantDto(state, occupant, room.tier)!),
            ...(room.occupants.find((occupant) => occupant.kind === 'monster')?.kind === 'monster'
              ? { monsterHp: room.occupants.find((occupant) => occupant.kind === 'monster')!.hp }
              : {}),
          },
    demonAlly:
      active.raid.demonAlly === null
        ? null
        : {
            name: active.raid.demonAlly.name,
            hp: active.raid.demonAlly.hp,
            maxHp: active.raid.demonAlly.maxHp,
            attack: active.raid.demonAlly.attack,
            lustAttack: active.raid.demonAlly.lustAttack ?? 0,
          },
    blockedReason: active.world.blocked?.reason ?? null,
    complete: active.complete,
    report:
      active.report === null
        ? null
        : {
            defeated: active.report.defeated,
            captured: active.report.captured,
            goldStolen: active.report.goldStolen,
          },
    defeatedRaiders: [...active.defeatedRaiders],
    events: [...active.world.events],
  };
}

export function raidActions(state: GameState): DungeonAction[] {
  const active = state.activeRaid;
  if (active === null) {
    return [];
  }
  if (active.raid.trapEncounter !== null && active.raid.trapPhase === 'result' && active.raid.complete) {
    return [makeDungeonAction('end-battle-turn', 'Valider le résultat', true, '')];
  }
  if (active.pendingCapture !== null) {
    const scene = active.dominationResult;
    if (scene && scene.currentStep < scene.acts.length - 1) {
      return [makeDungeonAction('continue-domination', 'Continue', true, '', {
        sceneId: scene.sceneId, step: scene.currentStep,
      })];
    }
    const captureActions: DungeonAction[] = [];
    if (
      active.raid.captureCause === 'lust' &&
      active.domination !== null &&
      active.dominationResult === null
    ) {
      for (const act of MASTER_DOMINATION_ACTS) {
        captureActions.push(
          makeDungeonAction(
            'perform-domination',
            `Dominate · ${ACT_LABELS[act] ?? act}`,
            true,
            '',
            { act },
          ),
        );
      }
    }
    if (active.raid.captureCause !== 'lust') captureActions.push(
      makeDungeonAction('resolve-capture', 'Kiss · +75 Gold, +20 XP', true, '', { choice: 'kiss' }),
      makeDungeonAction('resolve-capture', 'Enslave · +30 XP', true, '', { choice: 'enslave' }),
    );
    if (active.raid.captureCause === 'lust') captureActions.push(
      makeDungeonAction('resolve-capture', 'Complete LUST Sequence', true, '', { choice: 'enslave' }),
    );
    if (active.raid.captureCause === 'health') {
      captureActions.push(
        makeDungeonAction(
          'resolve-capture',
          'Resurrect · +15 XP, joins your troops',
          true,
          '',
          { choice: 'resurrect' },
        ),
      );
    }
    return captureActions;
  }
  if (active.complete) {
    return [makeDungeonAction('return-to-dungeon', 'Return to Dungeon', true, '')];
  }
  if (active.world.blocked !== null) {
    return [makeDungeonAction('continue-raid', 'Continue Raid', true, '')];
  }

  const startsAtEntrance =
    active.raiderIndex === 0 &&
    active.raid.enteredRoomId === null &&
    active.raid.steps === 0;
  const roomId = active.raid.enteredRoomId;
  const room = roomId === null ? undefined : state.dungeon.rooms.get(roomId);
  const lordActive =
    active.raid.battle === null ||
    active.raid.battle.activeActorId === active.raid.battle.lord.id;
  const canTakeBonusAction = !active.raid.lordAway && !active.raid.playerActionUsed && lordActive &&
    (active.raid.trapEncounter === null || active.raid.trapPhase === 'hero');
  const hasRoom = room !== undefined;
  const encounterActive = active.raid.battle !== null || active.raid.trapEncounter !== null;
  const actions = [
    makeDungeonAction(
      'advance-raid',
      startsAtEntrance ? 'Start Raid' : 'Advance Raiders',
      !encounterActive,
      'Resolve the current encounter before advancing.',
    ),
  ];
  const shadowEnabled = encounterActive && hasRoom && canTakeBonusAction && state.player.energy >= SHADOW_STRIKE_ENERGY_COST;
  const strikeTarget = active.raid.battle?.actors.find(actor => actor.kind === 'raider') ?? active.raid.raider;
  const strikeDamage = Math.floor(shadowStrikeDamage(state) * (1 + (active.raid.battle ? sinCombatDamagePercent(state, strikeTarget, active.world.tick) : 0) / 100));
  // Attaque simple : première position du menu Attaque, gratuite (0 ressource),
  // disponible aussi pendant la phase « héros » d'une rencontre de piège.
  const simpleProfile = simpleAttackProfile(state);
  const simpleStyleLabel = simpleProfile.style === 'physical' ? 'physique' : 'magique';
  const simpleHeritage = simpleProfile.heritagePercent !== 0
    ? ` · héritage ${simpleProfile.heritagePercent > 0 ? '+' : ''}${simpleProfile.heritagePercent} %`
    : '';
  const simpleEnabled = encounterActive && hasRoom && canTakeBonusAction;
  actions.push(
    makeDungeonAction(
      'simple-strike',
      `Attaque simple · ${simpleProfile.power} PV de base · ${simpleStyleLabel} (${simpleProfile.statLabel})${simpleHeritage} · ${strikeTarget.name ?? 'Adversaire'} · 0 ressource`,
      simpleEnabled,
      !hasRoom
        ? 'Advance the raider into a room first.'
        : !canTakeBonusAction
          ? 'Your bonus action is already spent this round.'
          : '',
    ),
  );
  // Impulsion LUST : première position du menu LUST, gratuite (0 ressource).
  const lustProfile = lustImpulseProfile(state);
  const lustTargetFull = strikeTarget.lust >= strikeTarget.maxLust;
  actions.push(
    makeDungeonAction(
      'lust-impulse',
      `Impulsion LUST · ${lustProfile.power} Luxure · ${lustProfile.statLabel} · ${strikeTarget.name ?? 'Adversaire'} · 0 ressource`,
      simpleEnabled && !lustTargetFull,
      !hasRoom
        ? 'Advance the raider into a room first.'
        : !canTakeBonusAction
          ? 'Your bonus action is already spent this round.'
          : lustTargetFull
            ? 'La cible a atteint sa limite de luxure.'
            : '',
    ),
  );
  actions.push(
    makeDungeonAction(
      'shadow-strike',
      `Frappe de l’ombre · ${strikeDamage} PV de base · ${strikeTarget.name ?? 'Adversaire'} · 1 énergie`,
      shadowEnabled,
      !hasRoom
        ? 'Advance the raider into a room first.'
        : !canTakeBonusAction
          ? 'Your bonus action is already spent this round.'
          : 'Not enough Energy.',
    ),
  );
  if (active.raid.trapEncounter !== null && sinCorrectionDamage(state) > 0) {
    const target = active.raid.raider;
    const correction = sinPayment(state, 'correction');
    const reason = !canTakeBonusAction ? 'Attendez la phase du héros.' : correction.reason ?? '';
    const damage = sinCorrectionDamage(state);
    actions.push(makeDungeonAction('sin-lust-act', `Correction · ${damage} PV · −8 pp CTRL · 2 tours · ${correction.label}`,
      !reason && target.hp > 0, reason || 'Cible invalide.', { act: 'correction', targetId: target.id ?? 'raider' }));
  }
  for (const spell of active.raid.spells) {
    if (spell.tags.includes('soul') && !(active.raid.trapEncounter ? state.player.soul.trapPrepared : state.player.soul.prepared).includes(spell.id)) continue;
    if (!spell.tags.includes('soul') && !spell.id.startsWith('tutorial-') && !state.preparedSpellIds.has(spell.id)) continue;
    const lastCastAt = active.raid.lastSpellAt.get(spell.id) ?? -spell.cooldownTicks;
    const clock = spellClock(spell,active.world.tick,active.raid.lordTurn);
    const coolingDown = clock - lastCastAt < spell.cooldownTicks;
    const battleDefender = active.raid.battle?.actors.find(
      (actor) => actor.side === 'dungeon' && actor.hp > 0,
    );
    const target = active.raid.battle?.actors.find(actor => actor.kind === 'raider') ?? active.raid.raider;
    const monster = room?.occupants.find((occupant) => occupant.kind === 'monster');
    const needsMonster =
      (spell.effect === 'heal' || spell.effect === 'buff') &&
      (battleDefender !== undefined
        ? spell.effect === 'heal' && battleDefender.hp >= battleDefender.maxHp
        : (monster?.kind !== 'monster' ||
          (spell.effect === 'heal' &&
            monster.hp >= (monsters.find((definition) => definition.id === monster.monsterId)?.hp ?? 0))));
    const battleOnly = active.raid.trapEncounter !== null && (spell.soulEffect === 'dispel' || spell.soulEffect === 'mirage');
    const needsManaToSteal =
      spellRequiresTargetMana(spell) && (active.raid.raider.mana ?? 0) <= 0;
    const noDispelTarget = spell.soulEffect === 'dispel' && !active.raid.raider.mana &&
      !active.raid.raider.statuses.some(status => status.id === 'buff' && status.endsAt > active.world.tick);
    const needsPartner = spell.soulEffect==='linked' && (active.raid.battle?.actors.filter(a=>a.side==='dungeon' && a.hp>0).length ?? 0)<2;
    const payment = spellPayment(state, spell, active.raid.trapEncounter ? 'trap' : 'battle');
    const enabled =
      !needsPartner && !noDispelTarget && !battleOnly && encounterActive && room !== undefined &&
      !payment.quote.reason &&
      !coolingDown &&
      canTakeBonusAction &&
      !needsMonster &&
      !needsManaToSteal;
    const disabledReason = needsPartner ? 'Deux alliés vivants sont nécessaires.' : noDispelTarget ? 'Aucun effet ou Mana à dissiper.' : battleOnly ? 'Ce pouvoir exige un combat de monstres.' :
      room === undefined
        ? 'Advance the raiders into a room first.'
        : payment.quote.reason
          ? payment.quote.reason
          : coolingDown
            ? 'This spell is still on cooldown.'
            : !canTakeBonusAction
              ? 'Your bonus action is already spent this round.'
            : needsMonster
              ? 'This spell needs an injured monster in the current room.'
              : needsManaToSteal
                ? 'The raider has no Mana left to steal.'
              : '';
    actions.push(
      makeDungeonAction(
        'cast-spell',
        `${spell.title} · ${payment.label}`,
        enabled,
        disabledReason,
        {
          spellId: spell.id,
          category: spell.tags.includes('soul') ? 'heritage' : spell.effect === 'lust' ? 'lust' : 'magic',
          spellTitle: spell.title,
          image: spell.image,
          manaCost: payment.quote.mana, costLabel: payment.label,
          effect: spell.effect,
            magnitude: Math.floor(spell.magnitude * (100 + combatSpellBonusPercent(state, spell, { ...target, mana: active.raid.raider.mana }, active.world.tick, active.raid.battle !== null)) / 100),
          durationTicks: spell.durationTicks,
            cooldownTicks: spell.cooldownTicks,
            target: spell.effect === 'heal' || spell.effect === 'buff' ? battleDefender?.name ?? 'Allié' : (target.name ?? 'Adversaire'),
            ...(spell.effect === 'heal' || spell.effect === 'buff' ? (battleDefender ? { targetId: battleDefender.id } : {}) : { targetId: target.id ?? 'raider' }),
          ...(spell.manaSteal === undefined ? {} : { manaSteal: spell.manaSteal }),
          ...(spell.soulEffect === undefined ? {} : { soulEffect: spell.soulEffect }),
        },
      ),
    );
  }
  if (active.raid.trapEncounter !== null && (active.raid.trapPhase ?? 'selection') === 'selection') {
    const trapRoom = state.dungeon.rooms.get(active.raid.trapEncounter);
    for (const occupant of trapRoom?.occupants ?? []) {
      if (occupant.kind !== 'trap') continue;
      const definition = traps.find(item => item.id === occupant.trapId);
      const reason = !occupant.armed ? 'Piège désarmé.'
        : occupant.cooldownUntilTick > active.world.tick ? 'Piège en recharge.'
        : occupant.lastTriggeredRaiderId === active.raid.raider.id ? 'Déjà déclenché.' : '';
      actions.push(makeDungeonAction('trigger-trap', `Déclencher · ${definition?.title ?? occupant.trapId}`, !reason, reason, { trapId: occupant.id }));
    }
  } else if (active.raid.trapEncounter !== null && active.raid.trapPhase === 'trap') {
    actions.push(makeDungeonAction('continue-trap', `Intervention de ${state.player.name}`, true, ''));
  } else if (encounterActive) {
    actions.push(makeDungeonAction('end-battle-turn', active.raid.trapEncounter !== null
      ? active.raid.trapPhase === 'result' ? 'Poursuivre' : 'Voir le résultat'
      : 'End Turn', true, ''));
  }
  return actions;
}
