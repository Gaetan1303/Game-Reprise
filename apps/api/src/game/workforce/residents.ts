import type { Slave } from '../../../../../packages/domain/src/models.js';
import { professions, type Profession } from '../../../../../packages/domain/src/workforce.js';
import { occupations, ranks, tuning } from '../../../../../packages/content/src/workforce.js';
import type { GameState } from '../state/types.js';
import { isSlaveOnMission } from '../missions/runtime.js';
import { slaveCharacterStats } from '../systems/characters.js';

export function residentBlock(state: GameState, slave: Slave): string | undefined {
  const person = state.dungeon.characters.get(slave.characterId ?? '');
  const room = slave.roomId ? state.dungeon.rooms.get(slave.roomId) : undefined;
  if (!person || !person.adult || person.essential) return 'Identité indisponible';
  if (slave.mobilized) return 'Mobilisation militaire';
  if (isSlaveOnMission(state, slave.id)) return 'En mission';
  if (person.status === 'enslaved' && (!slave.originRaiderId || room?.kind !== 'slave_room')) {
    return 'En attente d’accueil';
  }
  if (!['resident', 'employed', 'recruited', 'enslaved'].includes(person.status)) return 'Statut incompatible';
  if (slave.roomId && (room?.kind !== 'slave_room' || !room.occupants.some(o => o.kind === 'slave' && o.slaveId === slave.id))) {
    return 'Poste en salle';
  }
  if (slave.raidEquipped || state.urbanCompanionId === slave.id) return 'Défense ou escorte';
  if (state.dialogue?.status === 'ACTIVE' && state.dialogue.targetCharacterId === person.id) return 'Dialogue';
  if ((slave.job !== 'idle' || slave.task) && !(slave.job === 'maintenance' && slave.task === 'repair-traps')) return 'Affectation historique';
  if (state.urbanRegistry?.resolutions.some(e => e.personId === person.id && e.transfer)) {
    const contract = state.urbanRegistry.contracts.find(c => c.personId === person.id);
    if (!contract?.active || contract.sin || contract.primary !== 'company') return 'Contrat réservé';
  }
  return undefined;
}

export function aptitude(slave: Slave, job: Profession) {
  const stats = slaveCharacterStats(slave);
  const natural = occupations[job].stats.reduce((sum, id) => sum + (stats[id] ?? 0), 0);
  const skill = slave.career?.skills[job];
  const rank = ranks.filter(r => r.xp <= (skill?.xp ?? 0)).at(-1)!;
  const rate = 100 + natural * tuning.aptitudePercent + rank.bonus + (skill?.spent ?? 0) * tuning.pointPercent;
  return { job, name: occupations[job].name, natural, rank: rank.name, rate, xp: skill?.xp ?? 0, points: skill?.points ?? 0 };
}

export function residentProfile(state: GameState, slave: Slave) {
  return {
    id: slave.id, characterId: slave.characterId, name: slave.name, roomId: slave.roomId,
    reason: residentBlock(state, slave), fatigue: slave.fatigue,
    skills: professions.map(job => aptitude(slave, job)),
  };
}
