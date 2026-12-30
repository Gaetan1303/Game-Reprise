import { createElement } from './dom.js';
import { calm } from './motion.js';

export function targetOptions(actions, actors) {
  const targets = new Map();
  for (const { payload, enabled } of actions) {
    if (!enabled || !payload?.targetId) continue;
    const label = actors.find(actor => actor.id === payload.targetId)?.name ?? payload.target;
    if (label) targets.set(payload.targetId, label);
  }
  return targets;
}

export function targetPicker(actions, actors, host) {
  const targets = targetOptions(actions, actors);
  if (!targets.size) return;
  const select = createElement('select', 'text-input');
  select.setAttribute('aria-label', 'Cible autorisée');
  select.append(new globalThis.Option('Toutes les cibles', ''));
  for (const [id, label] of targets) select.append(new globalThis.Option(label, id));
  const controls = [...host.children];
  for (const [index, control] of controls.entries()) {
    const id = actions[index]?.payload?.targetId;
    if (!id) continue;
    control.dataset.target = id;
    const name = targets.get(id) ?? actors.find(actor => actor.id === id)?.name;
    if (name && !actions[index].payload.target) control.append(createElement('small', 'target-name', 'Cible · ' + name));
  }
  if (targets.size > 1) {
    select.addEventListener('change', () => {
      for (const control of controls) control.hidden = Boolean(select.value && control.dataset.target && control.dataset.target !== select.value);
    });
    host.prepend(select);
  }
}

export function readBattle(screen) {
  const meters = new Map();
  for (const actor of screen.querySelectorAll('[data-actor-id]')) {
    meters.set(actor.dataset.actorId, [...actor.querySelectorAll('progress')].map(bar => bar.value));
  }
  return { meters, turn: screen.querySelector('.battle-turn-order')?.textContent,
    key: screen.dataset.battle };
}

export function animateBattle(screen, dungeon, previous) {
  const battle = dungeon.raid?.battle ?? dungeon.urbanBattle?.battle;
  const key = battle ? [dungeon.view, dungeon.day, dungeon.raid?.raiderNumber, battle.roomId,
    dungeon.urbanBattle?.npcId, dungeon.urbanBattle?.monsterId].join('/') : '';
  screen.dataset.battle = key;
  if (!key || previous.key !== key || calm()) return;
  const order = screen.querySelector('.battle-turn-order');
  if (order && order.textContent !== previous.turn) order.classList.add('new-turn');
  for (const actor of screen.querySelectorAll('[data-actor-id]')) {
    const old = previous.meters.get(actor.dataset.actorId);
    if (!old) continue;
    for (const [index, bar] of [...actor.querySelectorAll('progress')].entries()) {
      if (old[index] === undefined || bar.value === old[index]) continue;
      const delta = bar.value - old[index];
      if (!index) {
        actor.classList.add(delta < 0 ? 'impact' : 'recovery');
        actor.append(createElement('strong', 'battle-delta', (delta > 0 ? '+' : '') + delta + ' PV'));
      }
      bar.style.setProperty('--from', old[index] / bar.max);
      bar.style.setProperty('--to', bar.value / bar.max);
      bar.classList.add('meter-change');
    }
  }
}
