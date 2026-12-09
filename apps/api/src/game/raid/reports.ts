import type { GameState } from '../state/types.js';
import type { RaidReportDto } from '../../../../../packages/contracts/src/rooms.js';

export function getRaidEvents(state: Pick<GameState, 'raidEvents'>, raidId: string) {
  const events = state.raidEvents.get(raidId);
  if (events === undefined) {
    throw new Error('Raid not found.');
  }
  return events;
}

export function getRaidReport(state: Pick<GameState, 'raidReports'>, raidId: string): RaidReportDto {
  const report = state.raidReports.get(raidId);
  if (report === undefined) {
    throw new Error('Raid report not found.');
  }
  return report;
}

export function listRaidReports(state: Pick<GameState, 'raidReports'>): RaidReportDto[] {
  return [...state.raidReports.values()].sort((left, right) => right.day - left.day);
}
