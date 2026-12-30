import { createElement, createHeading } from '../ui/dom.js';

function time(minute) {
  return String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
}

function action(data, id, label, payload = {}) {
  return { id: 'workforce-' + id, label, enabled: data.canManage, disabledReason: 'Disponible à Helliyard en gestion',
    payload: { version: data.version, ...payload } };
}

function number(value, min, max, label) {
  const input = createElement('input', 'text-input');
  input.type = 'number';
  input.min = min;
  input.max = max;
  input.value = value;
  input.setAttribute('aria-label', label);
  return input;
}

function select(options, label) {
  const input = createElement('select', 'text-input');
  input.setAttribute('aria-label', label);
  for (const option of options) input.append(new globalThis.Option(option.label, option.id));
  return input;
}

export function renderIntendance(data, createAction) {
  const section = createElement('section', 'game-section workforce');
  if (!data.enabled) {
    if (data.canManage) {
      section.append(createHeading('Intendance', 'Les résidents prennent en charge la collecte, les chantiers et les commandes de forge.'));
      section.append(createAction(action(data, 'enable', 'Activer l’intendance')));
    }
    return section;
  }
  section.append(createHeading('Intendance', 'Jour ' + data.day + ' · ' + time(data.minute)));
  const summary = createElement('div', 'domain-balance');
  for (const [label, value] of [
    ['Population', data.population], ['Disponibles', data.available], ['Au travail', data.working],
    ['Au repos', data.resting], ['En mission', data.missions], ['Postes de collecte', String(data.posts)],
    ['Postes de chantier', String(data.construction)], ['Postes de forge', String(data.workshop)],
    ['Matériaux produits', data.produced], ['Réservés', data.reserved],
  ]) {
    const row = createElement('div');
    row.append(createElement('small', undefined, label), createElement('strong', undefined, String(value)));
    summary.append(row);
  }
  section.append(summary);
  if (data.minute < data.closing) section.append(createAction(action(data, 'wait', 'Avancer d’une heure')));
  const settings = createElement('details', 'forge-panel');
  settings.append(createElement('summary', undefined, 'Priorités et budget des expéditions'));
  const fields = createElement('div', 'forge-craft-controls');
  const jobs = data.activities.filter(a => !['auto', 'rest', 'travel', 'personal'].includes(a.id));
  const job = select(jobs, 'Activité prioritaire');
  const priority = number(jobs[0].priority, 0, 9, 'Priorité');
  const budget = number(data.budget, 0, Number.MAX_SAFE_INTEGER, 'Budget en or');
  const policy = action(data, 'policy', 'Enregistrer la priorité et le budget');
  const sync = () => Object.assign(policy.payload, { job: job.value, priority: priority.valueAsNumber, budget: budget.valueAsNumber });
  job.onchange = () => {
    priority.value = jobs.find(a => a.id === job.value).priority;
    sync();
  };
  priority.oninput = budget.oninput = sync;
  sync();
  fields.append(job, priority, createElement('span', undefined, 'Budget en or'), budget, createAction(policy));
  settings.append(fields);
  section.append(settings);
  const history = createElement('details', 'forge-panel');
  history.append(createElement('summary', undefined, 'Journal de l’intendance'));
  for (const entry of data.log) history.append(createElement('p', 'room-meta', 'J' + entry.day + ' · ' + time(entry.minute) + ' · ' + entry.message));
  section.append(history);
  return section;
}

export function renderCareer(data, resident, createAction) {
  const section = createElement('details', 'forge-panel');
  section.append(createElement('summary', undefined, resident.name + ' · ' + resident.activity + ' · ' + resident.reason));
  section.append(createElement('p', 'room-meta', resident.home + ' · Fatigue ' + resident.fatigue + '/100'));
  const skills = createElement('ul', 'building-effects');
  for (const skill of resident.skills) {
    const item = createElement('li', undefined, skill.name + ' · ' + skill.rank + ' · ' + skill.xp + ' XP · ' + skill.rate + ' %');
    if (skill.points) item.append(createAction(action(data, 'point', 'Investir un point (' + skill.points + ')', { slaveId: resident.id, job: skill.job })));
    skills.append(item);
  }
  section.append(skills);
  const shifts = resident.shifts.map(s => ({ ...s }));
  const schedule = action(data, 'schedule', 'Enregistrer le planning', { slaveId: resident.id, shifts });
  const list = createElement('div', 'workforce-shifts');
  const draw = () => {
    list.replaceChildren();
    for (const shift of shifts) {
      const row = createElement('div', 'forge-craft-controls');
      const activity = select(data.activities, 'Activité');
      activity.value = shift.activity;
      const start = createElement('input', 'text-input');
      const end = createElement('input', 'text-input');
      for (const [input, key, label] of [[start, 'start', 'Début'], [end, 'end', 'Fin']]) {
        input.type = 'time';
        input.min = time(data.opening);
        input.max = time(data.closing);
        input.value = time(shift[key]);
        input.setAttribute('aria-label', label);
        input.oninput = () => { shift[key] = input.valueAsNumber / 60000; };
      }
      const priority = number(shift.priority, 0, 9, 'Priorité');
      priority.oninput = () => { shift.priority = priority.valueAsNumber; };
      const day = number(shift.day ?? '', data.day, Number.MAX_SAFE_INTEGER, 'Jour ponctuel');
      day.placeholder = 'Chaque jour';
      day.oninput = () => { shift.day = day.value ? day.valueAsNumber : undefined; };
      const subject = select(data.activities.filter(a => resident.skills.some(s => s.job === a.id)), 'Formation');
      subject.value = shift.subject ?? 'collector';
      subject.hidden = activity.value !== 'trainer';
      subject.onchange = () => { shift.subject = subject.value; };
      activity.onchange = () => {
        shift.activity = activity.value;
        subject.hidden = activity.value !== 'trainer';
        shift.subject = subject.hidden ? undefined : subject.value;
      };
      const remove = createElement('button', 'forge-filter', 'Retirer');
      remove.onclick = () => {
        shifts.splice(shifts.indexOf(shift), 1);
        draw();
      };
      row.append(activity, subject, start, end, createElement('span', undefined, 'Priorité'), priority, day, remove);
      list.append(row);
    }
  };
  draw();
  const add = createElement('button', 'forge-filter', 'Ajouter une plage');
  add.onclick = () => {
    shifts.push({ start: data.opening, end: data.closing, priority: 1, activity: 'auto' });
    draw();
  };
  section.append(createElement('h4', undefined, 'Planning'), list, add, createAction(schedule));
  return section;
}

export function renderOrders(data, createAction) {
  const section = createElement('section', 'game-section workforce-orders');
  for (const order of data.orders) {
    const row = createElement('article', 'forge-panel');
    row.append(createElement('h3', undefined, order.name + ' · ' + order.status));
    const progress = createElement('progress');
    progress.max = 100;
    progress.value = order.percent;
    row.append(progress, createElement('p', 'room-meta', order.percent + ' % · ' + order.produced + '/' + order.quantity));
    if (order.workers.length) row.append(createElement('p', undefined, order.workers.join(', ') + ' · Estimation ' + order.estimate + ' min'));
    if (order.blocked) row.append(createElement('p', 'forge-muted', order.blocked));
    if (order.status !== 'Terminé' && order.status !== 'Annulé') {
      row.append(createElement('p', 'room-meta', 'Réservés · ' + [order.gold + ' or', ...order.inputs].join(' · ')));
      const controls = createElement('div', 'forge-craft-controls');
      const paused = order.status === 'Suspendu';
      for (const [operation, label] of [[paused ? 'resume' : 'pause', paused ? 'Reprendre' : 'Suspendre'], ['cancel', 'Annuler']]) {
        controls.append(createAction(action(data, 'order', label, { operation, orderId: order.id })));
      }
      const priority = number(order.priority, 0, 9, 'Priorité de l’ordre');
      const change = action(data, 'order', 'Modifier la priorité', { operation: 'priority', orderId: order.id, priority: order.priority });
      priority.oninput = () => { change.payload.priority = priority.valueAsNumber; };
      controls.append(priority, createAction(change));
      row.append(controls);
    }
    section.append(row);
  }
  return section;
}
