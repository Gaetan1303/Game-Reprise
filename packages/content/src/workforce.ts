import type { Profession } from '../../domain/src/workforce.js';
import type { CharacterStatId } from './characters.js';

export const occupations: Record<Profession, { name: string; stats: CharacterStatId[] }> = {
  collector: { name: 'Collecte', stats: ['wits', 'will'] },
  explorer: { name: 'Exploration', stats: ['wits', 'agility'] },
  builder: { name: 'Construction', stats: ['might', 'will'] },
  technician: { name: 'Maintenance', stats: ['agility', 'wits'] },
  artisan: { name: 'Artisanat', stats: ['agility', 'might'] },
  alchemist: { name: 'Alchimie', stats: ['wits', 'will'] },
  healer: { name: 'Soins', stats: ['wits', 'presence'] },
  steward: { name: 'Intendance', stats: ['wits', 'presence'] },
  service: { name: 'Service', stats: ['charm', 'presence'] },
  guard: { name: 'Garde', stats: ['might', 'agility'] },
  trainer: { name: 'Formation', stats: ['presence', 'will'] },
};

// Hypothèses d’équilibrage V1.1.
export const ranks = [
  { name: 'Novice', xp: 0, bonus: 0 },
  { name: 'Apprenti', xp: 10, bonus: 5 },
  { name: 'Ouvrier', xp: 30, bonus: 10 },
  { name: 'Spécialiste', xp: 60, bonus: 15 },
  { name: 'Expert', xp: 100, bonus: 20 },
  { name: 'Maître', xp: 150, bonus: 25 },
];
export const tuning = {
  fatigueStop: 80, fatigueResume: 40, fatiguePerHour: 6, recoveryPerHour: 12,
  aptitudePercent: 2, pointPercent: 3, maxShifts: 24,
  craftHours: 2, historyLimit: 30, orderPriority: 5, constructionHours: 4, maintenanceMaterials: 1, maintenanceGold: 5,
  serviceRecovery: 10, careHp: 10, urgentPriority: 10, infrastructurePercent: 5,
  workUnit: 6000, trainingXp: 2, mentorXp: 2,
};
