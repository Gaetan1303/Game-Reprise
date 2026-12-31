export const professions = [
  'collector', 'explorer', 'builder', 'technician', 'artisan', 'alchemist',
  'healer', 'steward', 'service', 'guard', 'trainer',
] as const;
export type Profession = typeof professions[number];
export type Activity = Profession | 'auto' | 'rest' | 'personal' | 'travel';

export interface Order {
  id: string;
  kind: 'building' | 'cell' | 'floor' | 'amenity' | 'tier' | 'craft' | 'core-repair';
  target: string;
  level: number;
  job: Profession;
  gold: bigint;
  inputs: import('./crafting.js').CraftingIngredient[];
  quantity: number;
  produced: number;
  priority: number;
  work: number;
  progress: number;
  status: 'ready' | 'running' | 'paused' | 'done' | 'cancelled';
  history: { status: Order['status']; at: number }[];
}

export interface Workforce {
  version: 1;
  resolved: number;
  budget: number;
  produced: number;
  priorities: Partial<Record<Profession, number>>;
  orders: Order[];
}

export interface Shift {
  start: number;
  end: number;
  activity: Activity;
  day?: number;
  priority: number;
  subject?: Profession;
}

export interface Mastery {
  xp: number;
  points: number;
  spent: number;
}

export interface Career {
  shifts: Shift[];
  skills: Partial<Record<Profession, Mastery>>;
  resting: boolean;
  guardDay?: number;
  assignmentDay?: number;
  fatigueUnits: number;
  progress: Partial<Record<Profession, number>>;
  current?: { activity: Activity; reason: string; target?: string };
}

export function newCareer(): Career {
  return { shifts: [], skills: {}, resting: false, fatigueUnits: 0, progress: {} };
}

export function shiftAt(shifts: readonly Shift[], day: number, minute: number): Shift | undefined {
  return shifts.filter(s => (s.day === undefined || s.day === day) && s.start <= minute && minute < s.end)
    .sort((a, b) => b.priority - a.priority || Number(b.day !== undefined) - Number(a.day !== undefined))[0];
}

export function validateShift(shift: Shift, opening: number, closing: number): void {
  if (!Number.isInteger(shift.start) || !Number.isInteger(shift.end) || shift.start < opening ||
      shift.end > closing || shift.start >= shift.end || !Number.isInteger(shift.priority) ||
      shift.priority < 0 || shift.priority > 9 || (shift.day !== undefined && (!Number.isSafeInteger(shift.day) || shift.day < 1)) ||
      ![...professions, 'rest', 'travel', 'personal', 'auto'].includes(shift.activity) ||
      (shift.subject !== undefined && (shift.activity !== 'trainer' || !professions.includes(shift.subject)))) {
    throw new Error('Plage horaire invalide.');
  }
}

export function grantMastery(career: Career, job: Profession, xp: number, thresholds: readonly number[]) {
  const skill = career.skills[job] ??= { xp: 0, points: 0, spent: 0 };
  const earned = thresholds.filter(t => t > skill.xp && t <= skill.xp + xp).length;
  skill.xp += xp;
  skill.points += earned;
  return earned;
}
