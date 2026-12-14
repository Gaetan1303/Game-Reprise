import { createDefeatedRaiderList } from '../ui/defeated-raiders.js';
import { createElement, createHeading } from '../ui/dom.js';

export function renderRaidDiary(reports) {
  const section = createElement('section', 'game-section');
  section.append(createHeading('Journal des raids', 'Rapports des raids nocturnes'));
  if (reports.length === 0) {
    section.append(createElement('article', 'info-card', 'No completed raids yet.'));
    return section;
  }
  const entries = createElement('div', 'raid-report-list');
  for (const report of reports) {
    const card = createElement('article', 'raid-report-card');
    card.append(createElement('h3', undefined, `Jour ${report.day}`));
    card.append(createElement(
      'p',
      undefined,
      `${report.defeated} defeated · ${report.kissed} kissed · ${report.enslaved} enslaved · ` +
        `+${report.goldEarned} Gold · -${report.goldStolen} Gold · +${report.experienceEarned} XP · ` +
        `${report.reputationChange >= 0 ? '+' : ''}${report.reputationChange} reputation`,
    ));
    if (report.defeatedRaiders.length > 0) {
      card.append(createDefeatedRaiderList(report.defeatedRaiders, 'No raiders were defeated.'));
    } else {
      card.append(createElement('p', 'room-meta', 'No raiders were defeated.'));
    }
    entries.append(card);
  }
  section.append(entries);
  return section;
}
