/** Pure mission kernel. The caller owns persistence, clock and resource transactions. */
export const LOCAL_MISSIONS = {
  'local-recon': { minutes: 120, success: 80, event: 25 },
  gather: { minutes: 240, success: 75, event: 20 },
  ruins: { minutes: 480, success: 60, event: 40 },
  'road-watch': { minutes: 240, success: 70, event: 25 },
  survivors: { minutes: 360, success: 65, event: 35 },
  'deep-recon': { minutes: 720, success: 50, event: 45 },
  // Includes 45 minutes each way between Helliyard and the city.
  'urban-observe': { minutes: 120, success: 85, event: 15 },
  'urban-investigate': { minutes: 210, success: 65, event: 25 },
  'urban-infiltrate': { minutes: 210, success: 55, event: 35 },
  counterintel: { minutes: 180, success: 65, event: 25 },
  // Theft carries crime consequences (infamy, exposure); a takeover targets one underworld network.
  'urban-steal': { minutes: 210, success: 50, event: 30 },
  'underworld-takeover': { minutes: 720, success: 40, event: 0 },
} as const;
export type MissionKind = keyof typeof LOCAL_MISSIONS;
export interface MissionResult {
  missionId: string;
  agentId: string;
  completedAt: number;
  outcome: 'success' | 'failure';
  /** Absent in legacy saves: do not infer cancellation from failure. */
  attempted?: boolean;
  eventId: 'local-discovery' | null;
  archived: boolean;
  loot?: { materials: number; manaPhials: number };
}
export interface MissionParameters { minutes: number; success: number; event: number }
export interface Mission {
  id: string;
  kind: MissionKind;
  agentId: string;
  startedAt: number;
  dueAt: number;
  seed: string;
  parameters: MissionParameters;
  goldReward?: number;
  agentIds?: string[];
  /** Underworld network aimed by a takeover. */
  targetId?: string;
  result: MissionResult | null;
}
export interface MissionRegistry { missions: Mission[] }
export function missionMinute(day: number, minuteOfDay: number): number {
  if (!Number.isSafeInteger(day) || day < 1 || !Number.isInteger(minuteOfDay) || minuteOfDay < 0 || minuteOfDay >= 1440) throw new Error('Invalid world time.');
  return (day - 1) * 1440 + minuteOfDay;
}
function roll(seed: string, channel: string): number {
  let hash = 2166136261;
  for (const char of `${seed}:${channel}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) / 4294967296 * 100;
}
/** A bigger team is more likely to succeed: +5 points per extra member, up to +15. */
export const TEAM_SUCCESS_BONUS = { perMember: 5, max: 15 } as const;
export function teamSuccessBonus(size: number): number {
  return Math.min(TEAM_SUCCESS_BONUS.max, Math.max(0, size - 1) * TEAM_SUCCESS_BONUS.perMember);
}

/** Single source of the displayed and launched chance: base, controlled networks and team size. */
export function effectiveMissionSuccess(kind: MissionKind, bonus = 0, teamSize = 1): number {
  return Math.max(5, Math.min(95, LOCAL_MISSIONS[kind].success + bonus + teamSuccessBonus(teamSize)));
}

export function startMission(registry: MissionRegistry, input: { id: string; kind: MissionKind; agentId: string; agentIds?: string[]; now: number; seed: string; targetId?: string; successBonus?: number }, eligibleAgentIds: ReadonlySet<string>, capacity: number): Mission {
  if (!Object.hasOwn(LOCAL_MISSIONS, input.kind)) throw new Error('Unknown mission.');
  const ids = input.agentIds ?? [input.agentId];
  if (!ids.length || ids[0] !== input.agentId || new Set(ids).size !== ids.length || ids.some(id => !eligibleAgentIds.has(id))) throw new Error('Agent unavailable.');
  if (!Number.isSafeInteger(input.now) || input.now < 0 || !input.id || !input.seed) throw new Error('Invalid mission parameters.');
  if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Invalid mission capacity.');
  if (registry.missions.some(m => m.id === input.id)) throw new Error('Duplicate mission.');
  const active = registry.missions.filter(m => m.result === null);
  if (active.some(m => (m.agentIds ?? [m.agentId]).some(id => ids.includes(id)))) throw new Error('Agent already assigned.');
  if (active.length >= capacity) throw new Error('Mission capacity reached.');
  const parameters: MissionParameters = { ...LOCAL_MISSIONS[input.kind], success: effectiveMissionSuccess(input.kind, input.successBonus, ids.length) };
  if (!Number.isSafeInteger(input.now + parameters.minutes)) throw new Error('Invalid mission deadline.');
  const mission: Mission = { id: input.id, kind: input.kind, agentId: input.agentId, startedAt: input.now, dueAt: input.now + parameters.minutes, seed: input.seed, parameters, result: null };
  if (input.agentIds) mission.agentIds = [...ids];
  if (input.targetId !== undefined) mission.targetId = input.targetId;
  registry.missions.push(mission);
  return mission;
}
export function resolveDueMissions(registry: MissionRegistry, now: number, agentAvailable: (id: string) => boolean = () => true): MissionResult[] {
  if (!Number.isSafeInteger(now) || now < 0) throw new Error('Invalid world time.');
  const due = registry.missions.filter(m => m.result === null && m.dueAt <= now).sort((a,b) => a.dueAt - b.dueAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return due.map(m => {
    const def = m.parameters;
    const seed = `${m.seed}:${m.id}`;
    const available = (m.agentIds ?? [m.agentId]).every(agentAvailable);
    const result: MissionResult = { missionId: m.id, agentId: m.agentId, completedAt: m.dueAt, attempted: available, outcome: available && roll(seed, 'outcome') < def.success ? 'success' : 'failure', eventId: available && roll(seed, 'event') < def.event ? 'local-discovery' : null, archived: false };
    m.result = result;
    return result;
  });
}
export function archiveMission(registry: MissionRegistry, id: string): void {
  const result = registry.missions.find(m => m.id === id)?.result;
  if (!result) throw new Error('Mission result unavailable.');
  result.archived = true;
}
