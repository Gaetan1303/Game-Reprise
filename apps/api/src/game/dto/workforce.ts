import type { WorkforceDto } from '../../../../../packages/contracts/src/workforce.js';
import { CITY_CLOCK_OPEN_MINUTE, CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';
import { professions } from '../../../../../packages/domain/src/workforce.js';
import { occupations } from '../../../../../packages/content/src/workforce.js';
import { buildingFor } from '../../../../../packages/content/src/crafting.js';
import { craftingRecipeFor, craftingItemFor } from '../../../../../packages/content/src/craftingCatalog.js';
import type { GameState } from '../state/types.js';
import { residentProfile, aptitude } from '../workforce/residents.js';
import { collectionPosts } from '../workforce/activities.js';
import { constructionCapacity } from '../workforce/orders.js';
import { buildingLevel, reservedRaw } from '../systems/materials.js';

export const orderStatusLabels = {
  ready: 'En attente', running: 'En cours', paused: 'Suspendu', done: 'Terminé', cancelled: 'Annulé',
};

export function workforceDto(state: GameState): WorkforceDto {
  const { workforce, slaves, version } = state.dungeon;
  const canManage = state.setupComplete && !state.activeRaid && !state.city.pendingEvent && !state.surface.travel &&
    !state.urbanBattle && state.surface.position === 'helliyard' &&
    (!state.storyFlags.PROLOGUE_V04 || state.onboardingStage === 'day-one');
  const activities = [
    { id: 'auto', label: 'Automatique', priority: 0 },
    ...professions.map(id => ({ id, label: occupations[id].name, priority: workforce?.priorities[id] ?? 0 })),
    { id: 'rest', label: 'Repos', priority: 0 },
    { id: 'personal', label: 'Temps personnel', priority: 0 },
    { id: 'travel', label: 'Déplacement', priority: 0 },
  ];
  const workers = [...slaves.values()];
  const residents = workforce ? workers.map(slave => {
    const profile = residentProfile(state, slave);
    const current = slave.career?.current;
    const activity = current && activities.find(a => a.id === current.activity)?.label;
    return {
      ...profile, home: slave.roomId ? state.dungeon.rooms.get(slave.roomId)?.title ?? slave.roomId : 'Sans chambre',
      reason: profile.reason ?? current?.reason ?? 'Disponible',
      activity: profile.reason ? 'Indisponible' : activity ?? 'Automatique',
      shifts: slave.career?.shifts ?? [],
    };
  }) : [];
  const availableIds = new Set(residents.filter(r => r.activity !== 'Indisponible').map(r => r.id));
  const orders = (workforce?.orders ?? []).map(order => {
    const active = ['running', 'ready'].includes(order.status);
    const team = active ? workers.filter(s => s.career?.current?.target === order.id &&
      availableIds.has(s.id)) : [];
    const amount = (order.produced * order.work + (order.status === 'done' ? 0 : order.progress));
    const remaining = order.quantity - order.produced;
    const name = buildingFor(order.target)?.title ?? craftingRecipeFor(order.target)?.name ??
      [...state.slaveRooms, ...state.floorSlots].find(s => s.roomId === order.target)?.title ?? order.target;
    return {
      id: order.id, name, kind: order.kind, priority: order.priority, quantity: order.quantity, produced: order.produced,
      status: orderStatusLabels[order.status],
      blocked: active && !team.length ? 'En attente de personnel ou de poste' : '',
      percent: Math.floor(100 * amount / (order.work * order.quantity)),
      estimate: team.length ? Math.ceil((order.work * order.quantity - amount) / team.reduce((sum, worker) => sum + aptitude(worker, order.job).rate, 0)) : null,
      workers: team.map(s => s.name),
      gold: active || order.status === 'paused' ? String(order.gold * BigInt(remaining) / BigInt(order.quantity)) : '0',
      inputs: active || order.status === 'paused' ? order.inputs.map(p =>
        (craftingItemFor(p.itemId)?.name ?? p.itemId) + ' × ' + p.quantity * remaining) : [],
    };
  });
  return {
    enabled: !!workforce, canManage, day: state.day, version, minute: state.city.minuteOfDay,
    opening: CITY_CLOCK_OPEN_MINUTE, closing: CITY_CLOCK_CLOSE_MINUTE, population: workers.length,
    available: availableIds.size,
    working: residents.filter(r => r.activity !== 'Indisponible' && !['Repos', 'Automatique', 'Temps personnel', 'Déplacement'].includes(r.activity)).length,
    resting: residents.filter(r => r.activity === 'Repos').length,
    missions: residents.filter(r => r.reason === 'En mission').length,
    posts: collectionPosts(state), construction: constructionCapacity(state), workshop: buildingLevel(state, 'workshop'),
    produced: workforce?.produced ?? 0, reserved: reservedRaw(state), budget: workforce?.budget ?? 0,
    activities, residents, orders, log: state.city.history.filter(e => e.type === 'workforce').slice(-8).reverse(),
  };
}
