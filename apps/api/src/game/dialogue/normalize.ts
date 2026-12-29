import type { DialogueSession, DialogueTurnIn, DialogueTurnInChoice, DialogueTurnInLine } from './state.js';
import { canonicalNpcId } from '../../../../../packages/content/src/npcs.js';

const STATUSES = new Set(['ACTIVE', 'SUSPENDED', 'CLOSED']);
const SPEAKERS = new Set(['receptionist', 'you', 'narration']);

function normalizeTurnIn(raw: unknown): DialogueTurnIn | null {
  if (raw === null || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  if (typeof candidate.contractId !== 'string' || !Array.isArray(candidate.choices)) return null;
  const choices: DialogueTurnInChoice[] = [];
  for (const entry of candidate.choices) {
    if (entry === null || typeof entry !== 'object') continue;
    const choice = entry as Record<string, unknown>;
    if (typeof choice.id !== 'string' || typeof choice.label !== 'string' || !Array.isArray(choice.lines)) continue;
    const effects = choice.effects !== null && typeof choice.effects === 'object' ? choice.effects as Record<string, unknown> : {};
    choices.push({
      id: choice.id,
      label: choice.label,
      effects: Object.fromEntries((['trust', 'affinity', 'knowledge'] as const)
        .flatMap((key) => typeof effects[key] === 'number' ? [[key, effects[key] as number]] : [])),
      lines: choice.lines.flatMap((line) => {
        const item = line as Record<string, unknown> | null;
        return item !== null && typeof item === 'object' && SPEAKERS.has(String(item.speaker)) && typeof item.text === 'string'
          ? [{ speaker: item.speaker as DialogueTurnInChoice['lines'][number]['speaker'], text: item.text }] : [];
      }),
    });
  }
  const farewell = Array.isArray(candidate.farewell)
    ? candidate.farewell.flatMap((line) => {
        const item = line as Record<string, unknown> | null;
        return item !== null && typeof item === 'object' && SPEAKERS.has(String(item.speaker)) && typeof item.text === 'string'
          ? [{ speaker: item.speaker as DialogueTurnInLine['speaker'], text: item.text }] : [];
      })
    : [];
  return choices.length > 0 ? { contractId: candidate.contractId, choices, ...(farewell.length > 0 ? { farewell } : {}) } : null;
}

/**
 * Normalise la session de dialogue d'une sauvegarde : une session ACTIVE est
 * rechargée en SUSPENDED (le contexte du monde a pu changer) ; les sessions
 * absentes ou corrompues disparaissent sans lever.
 */
export function normalizeDialogueSession(raw: unknown): DialogueSession | null {
  if (raw === undefined || raw === null || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const dialogueId = typeof candidate.dialogueId === 'string' ? candidate.dialogueId : '';
  const rawTargetNpcId = typeof candidate.targetNpcId === 'string' ? candidate.targetNpcId : '';
  const targetNpcId = canonicalNpcId(rawTargetNpcId);
  const rawTargetCharacterId = typeof candidate.targetCharacterId === 'string' ? candidate.targetCharacterId : `npc-${rawTargetNpcId}`;
  const targetCharacterId = rawTargetNpcId.toLowerCase() === 'kuroba_marraine' && rawTargetCharacterId.toLowerCase() === 'npc-kuroba_marraine'
    ? 'npc-marraine' : rawTargetCharacterId;
  if (!dialogueId || !targetNpcId) return null;
  const status = STATUSES.has(String(candidate.status)) ? String(candidate.status) : 'SUSPENDED';
  const session: DialogueSession = {
    dialogueId,
    playerCharacterId: typeof candidate.playerCharacterId === 'string' ? candidate.playerCharacterId : 'you',
    targetCharacterId,
    targetNpcId,
    locationId: typeof candidate.locationId === 'string' ? candidate.locationId : 'helliyard',
    contextType: candidate.contextType === 'SEMI_PRIVATE' || candidate.contextType === 'PRIVATE' ? candidate.contextType : 'PUBLIC',
    currentNodeId: typeof candidate.currentNodeId === 'string' ? candidate.currentNodeId : 'opening',
    revision: typeof candidate.revision === 'number' && candidate.revision > 0 ? Math.floor(candidate.revision) : 1,
    startedDay: typeof candidate.startedDay === 'number' ? candidate.startedDay : 1,
    startedMinute: typeof candidate.startedMinute === 'number' ? candidate.startedMinute : 0,
    lastActionDay: typeof candidate.lastActionDay === 'number' ? candidate.lastActionDay : 1,
    lastActionMinute: typeof candidate.lastActionMinute === 'number' ? candidate.lastActionMinute : 0,
    history: Array.isArray(candidate.history) ? candidate.history.filter((entry): entry is DialogueSession['history'][number] =>
      entry !== null && typeof entry === 'object' && typeof (entry as Record<string, unknown>).id === 'string') : [],
    effects: Array.isArray(candidate.effects) ? candidate.effects.filter((entry): entry is DialogueSession['effects'][number] =>
      entry !== null && typeof entry === 'object' && typeof (entry as Record<string, unknown>).id === 'string') : [],
    attemptsToday: candidate.attemptsToday !== undefined && typeof candidate.attemptsToday === 'object' && candidate.attemptsToday !== null
      ? Object.fromEntries(Object.entries(candidate.attemptsToday as Record<string, unknown>).filter(([, value]) => typeof value === 'number')) as DialogueSession['attemptsToday']
      : {},
    attemptsDay: typeof candidate.attemptsDay === 'number' ? candidate.attemptsDay : 1,
    pendingIncident: candidate.pendingIncident !== null && typeof candidate.pendingIncident === 'object' && candidate.pendingIncident !== null
      ? {
          line: String((candidate.pendingIncident as Record<string, unknown>).line ?? ''),
          closesDialogue: Boolean((candidate.pendingIncident as Record<string, unknown>).closesDialogue),
        }
      : null,
    status: status === 'ACTIVE' ? 'SUSPENDED' : (status as DialogueSession['status']),
  };
  const turnIn = normalizeTurnIn(candidate.turnIn);
  if (turnIn !== null) session.turnIn = turnIn;
  return session;
}
