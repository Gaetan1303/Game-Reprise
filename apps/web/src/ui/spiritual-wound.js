import { createElement } from './dom.js';

const TYPES = {
  signature: { label: 'Signatures', color: '#71b9c9' },
  skill: { label: 'Skills', color: '#e9c46a' },
  spell: { label: 'Sorts', color: '#b58cff' },
  pact: { label: 'Pactes', color: '#cf9474' },
  heritage: { label: 'Héritages', color: '#5fa890' },
  talent: { label: 'Talents', color: '#edb9df' },
  npc: { label: 'PNJ', color: '#78a4d4' },
  entity: { label: 'Entités', color: '#abc8d1' },
  temporary: { label: 'Temporaires', color: '#ade589' },
  sin: { label: 'Péchés', color: '#ff5d6c' },
};

export function createSpiritualWound(architecture) {
  const panel = createElement('section', 'spiritual-wound wound-canvas-panel');
  const head = createElement('header', 'wound-label');
  const value = createElement('strong');
  head.append(createElement('h2', 'wound-caption', 'Blessure spirituelle'), value);
  const canvas = createElement('canvas', 'wound-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const meta = createElement('p', 'wound-canvas-meta');
  const detail = createElement('p', 'wound-canvas-detail');
  detail.setAttribute('role', 'status');
  const legend = createElement('ul', 'wound-canvas-legend');
  const resonance = createElement('progress', 'spirit-reserve');
  resonance.hidden = true;
  resonance.setAttribute('aria-label', 'Résonance disponible');
  panel.append(head, canvas, meta, resonance, legend, detail);
  if (!architecture) {
    canvas.hidden = true;
    detail.textContent = 'Charge spirituelle indisponible.';
    return { panel, setPreview() {}, destroy() {} };
  }

  const context = canvas.getContext('2d');
  const listeners = new globalThis.AbortController();
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  const cells = Array.from({ length: architecture.capacity }, (_, index) => ({
    amp: (index % 2 ? 1 : -1) * (4 + ((index * 7919) % 11)),
    lit: 0, flash: 1, entry: null,
  }));
  let index = 0;
  for (const entry of architecture.entries) {
    for (let count = 0; count < entry.cost && index < cells.length; count++) cells[index++].entry = entry;
  }
  const particles = [];
  let frameId;
  let width = 0;
  let height = 0;
  let started;
  let pointer = -1;
  let focused = null;
  let preview = null;
  let invalid = false;

  function setPreview(next = null, entry = null, reason = '') {
    preview = next;
    focused = entry;
    invalid = next?.excess > 0;
    const shortage = next?.excess ?? architecture.excess;
    const load = next ?? architecture;
    const bonus = load.temporaryBonus;
    const reserve = load.resonanceResource;
    resonance.hidden = !reserve?.maximum;
    if (reserve?.maximum) {
      resonance.max = reserve.maximum;
      resonance.value = reserve.current;
    }
    const warning = preview?.warning ?? architecture.warning;
    value.textContent = preview ? `${preview.used} / ${preview.capacity}` : `${architecture.used} / ${architecture.capacity}`;
    panel.classList.toggle('wound-over', Boolean(shortage || warning));
    const remaining = preview?.available ?? architecture.available;
    meta.textContent = [
      shortage ? `Excédent de ${shortage}` : `${remaining} libres`,
      `Base ${load.baseCapacity}`,
      load.permanentBonus ? `Bonus permanent ${load.permanentBonus}` : '',
      bonus ? `+${bonus} de surcharge autorisée` : '',
      reserve?.maximum ? `Résonance spirituelle ${reserve.current}/${reserve.maximum}` : 'Résonance spirituelle inactive',
      reserve?.maximum && !reserve.current ? 'Pouvoirs payants indisponibles' : '',
      `Cohérence ${architecture.coherence}/100`,
    ].filter(Boolean).join(' · ');
    detail.textContent = [entry ? `${entry.title} · ${entry.cost} charge spirituelle` : '',
      reason, warning ? 'Occupation supérieure à 80 %.' : ''].filter(Boolean).join(' · ');
    schedule();
  }

  for (const [category, style] of Object.entries(TYPES)) {
    const entries = architecture.entries.filter(entry => entry.category === category);
    if (!entries.length) continue;
    const group = createElement('li');
    group.style.setProperty('--wound-category', style.color);
    group.append(createElement('span', undefined, `${style.label} · ${architecture.categories[category]}`));
    for (const entry of entries) {
      const label = createElement('span', 'wound-load-entry', [
        entry.title, entry.cost ? `${entry.cost} charge` : '',
        entry.reduction ? `−${entry.reduction} par maîtrise ou réduction` : '',
        entry.capacity ? `Capacité ${entry.capacity}` : '',
        entry.resonanceMax ? `Résonance max. ${entry.resonanceMax}` : '',
        entry.until ? `Fin J${1 + Math.floor(entry.until / 1440)} à ${Math.floor(entry.until % 1440 / 60)} h ${String(entry.until % 60).padStart(2, '0')}` : '',
      ].filter(Boolean).join(' · '));
      label.tabIndex = 0;
      label.addEventListener('focus', () => setPreview(preview, entry), { signal: listeners.signal });
      label.addEventListener('blur', () => setPreview(preview), { signal: listeners.signal });
      group.append(label);
    }
    legend.append(group);
  }

  function schedule() {
    if (context && frameId === undefined) frameId = globalThis.requestAnimationFrame(draw);
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const scale = Math.min(globalThis.devicePixelRatio || 1, 2);
    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context?.setTransform(scale, 0, 0, scale, 0, 0);
    particles.length = 0;
    schedule();
  }

  function move(event) {
    pointer = event.clientX - canvas.getBoundingClientRect().left;
    schedule();
  }

  function leave() {
    pointer = -1;
    schedule();
  }

  function draw(timestamp) {
    frameId = undefined;
    if (!width || !height || !cells.length) return;
    started ??= timestamp;
    const reduced = motion.matches || globalThis.document.documentElement.hasAttribute('data-calm');
    const time = reduced ? 0 : timestamp / 1000;
    const pad = 16;
    const step = (width - 2 * pad) / cells.length;
    const center = height * .58;
    const top = center - 15;
    const instability = 1 - architecture.coherence / 100;
    const hot = architecture.warning || invalid;
    const glow = hot ? '#ff3b3b' : '#f08a7a';
    const x = i => pad + i * step;
    const points = cells.map((cell, i) => [
      x(i) + step / 2,
      center + cell.amp + Math.sin(time * .9 + i) * 1.5 + Math.cos(time * 3 + i * 2) * instability * 6,
    ]);
    const drawLine = points => {
      context.beginPath();
      points.forEach(([px, py], i) => i ? context.lineTo(px, py) : context.moveTo(px, py));
    };
    const cellWidth = Math.max(.5, step - Math.min(1.6, step / 2));
    const skew = Math.min(3, step * .7);
    function cellPath(i) {
      const left = x(i);
      context.beginPath();
      context.moveTo(left + skew, top);
      context.lineTo(left + cellWidth + skew, top);
      context.lineTo(left + cellWidth, top + 30);
      context.lineTo(left, top + 30);
      context.closePath();
    }

    context.clearRect(0, 0, width, height);
    let litCount = 0;
    cells.forEach((cell, i) => {
      if (!cell.entry || !reduced && timestamp - started < i * 28) return;
      cell.lit += (1 - cell.lit) * (reduced ? 1 : .2);
      cell.flash = reduced ? 0 : cell.flash * .9;
      litCount += cell.lit;
    });
    drawLine([[pad - 8, center], ...points, [width - pad + 8, center]]);
    context.strokeStyle = 'rgba(168,132,210,.3)';
    context.lineWidth = 1.4;
    context.stroke();
    if (litCount > .2) {
      const last = Math.min(cells.length - 1, Math.floor(litCount));
      const lit = [[pad - 8, center], ...points.slice(0, last + 1)];
      if (last < points.length - 1) {
        const [ax, ay] = points[last];
        const [bx, by] = points[last + 1];
        const fraction = litCount - last;
        lit.push([ax + (bx - ax) * fraction, ay + (by - ay) * fraction]);
      }
      const gradient = context.createLinearGradient(pad, 0, lit.at(-1)[0] + 1, 0);
      gradient.addColorStop(0, '#c9a14a');
      gradient.addColorStop(.6, hot ? '#ff6b6b' : '#e9958a');
      gradient.addColorStop(1, hot ? '#ff3b3b' : '#c77dff');
      context.save();
      context.globalAlpha = reduced ? 1 : 1 - instability * .45 * Math.random();
      context.shadowBlur = 18;
      context.shadowColor = glow;
      context.strokeStyle = gradient;
      context.lineWidth = 2.6;
      drawLine(lit);
      context.stroke();
      context.shadowBlur = 0;
      context.strokeStyle = 'rgba(255,240,215,.85)';
      context.lineWidth = 1;
      context.stroke();
      context.restore();
      if (!reduced) {
        context.globalCompositeOperation = 'lighter';
        const start = ((time * .5) % 1) * (lit.length - 1);
        for (let spark = 0; spark < 9; spark++) {
          const position = start - spark * .3;
          if (position < 0) continue;
          const i = Math.min(lit.length - 2, Math.floor(position));
          const f = position - i;
          context.fillStyle = `rgba(255,226,176,${(1 - spark / 9) * .7})`;
          context.beginPath();
          context.arc(lit[i][0] + (lit[i + 1][0] - lit[i][0]) * f,
            lit[i][1] + (lit[i + 1][1] - lit[i][1]) * f, 5.5 - spark * .45, 0, Math.PI * 2);
          context.fill();
        }
        context.globalCompositeOperation = 'source-over';
      }
    }

    const hover = cells[Math.floor((pointer - pad) / step)]?.entry;
    const focus = focused ?? hover;
    cells.forEach((cell, i) => {
      cellPath(i);
      context.fillStyle = 'rgba(255,255,255,.035)';
      context.fill();
      context.strokeStyle = 'rgba(200,170,235,.28)';
      context.lineWidth = 1;
      context.stroke();
      if (cell.lit <= .03) return;
      context.save();
      const color = TYPES[cell.entry.category].color;
      const emphasis = focus && focus.id !== cell.entry.id ? .45 : 1;
      const alternating = architecture.entries.indexOf(cell.entry) % 2 ? .78 : 1;
      context.shadowBlur = 8 * cell.lit;
      context.shadowColor = color;
      context.globalAlpha = cell.lit * emphasis * alternating * (hot ? .9 + .1 * Math.sin(time * 6) : 1);
      context.fillStyle = color;
      context.fill();
      if (cell.flash > .05) {
        context.globalAlpha = cell.flash * .8;
        context.fillStyle = '#fff';
        context.fill();
      }
      context.restore();
    });

    if (preview && (invalid || preview.used > architecture.used)) {
      const from = invalid && architecture.used >= cells.length ? Math.max(0, cells.length - preview.excess) : architecture.used;
      const until = Math.min(cells.length, invalid ? cells.length : preview.used);
      context.setLineDash([3, 2]);
      context.lineWidth = 1.3;
      for (let i = from; i < until; i++) {
        cellPath(i);
        if (invalid) {
          context.fillStyle = `rgba(255,59,59,${.25 + .22 * Math.sin(time * 10 + i)})`;
          context.fill();
        }
        context.strokeStyle = invalid ? '#ff5d6c' : `rgba(127,231,255,${.65 + .3 * Math.sin(time * 6)})`;
        context.stroke();
      }
      context.setLineDash([]);
    }

    if (!reduced && litCount >= 1 && particles.length < 130 &&
        Math.random() < architecture.used / architecture.capacity * .5 + .05) {
      const i = Math.floor(Math.random() * Math.ceil(litCount));
      particles.push({ x: x(i) + step / 2, y: top, vx: (Math.random() - .5) * .3, vy: -.25 - Math.random() * .5,
        life: 1, size: 1 + Math.random() * 1.6 });
    }
    context.globalCompositeOperation = 'lighter';
    for (let i = particles.length - 1; i >= 0; i--) {
      const spark = particles[i];
      spark.x += spark.vx + Math.sin(time * 2 + spark.y * .05) * .1;
      spark.y += spark.vy;
      spark.life -= .014;
      if (spark.life <= 0 || reduced) {
        particles.splice(i, 1);
        continue;
      }
      context.fillStyle = `rgba(255,${hot ? 110 : Math.floor(170 + spark.life * 50)},120,${spark.life * .8})`;
      context.beginPath();
      context.arc(spark.x, spark.y, spark.size * spark.life + .3, 0, Math.PI * 2);
      context.fill();
    }
    context.globalCompositeOperation = 'source-over';

    if (focus) {
      const text = `${focus.title} · ${focus.cost}`;
      context.font = '600 12px system-ui, sans-serif';
      const box = Math.min(width - 2 * pad, context.measureText(text).width + 16);
      const left = Math.max(pad, Math.min(width - pad - box, (hover && !focused ? pointer : x(Math.min(architecture.used, cells.length - 1))) - box / 2));
      context.beginPath();
      context.roundRect(left, top - 34, box, 22, 5);
      context.fillStyle = 'rgba(10,5,9,.92)';
      context.fill();
      context.strokeStyle = TYPES[focus.category].color;
      context.lineWidth = 1;
      context.stroke();
      context.fillStyle = '#eadfd6';
      context.fillText(text, left + 8, top - 19, box - 16);
    }
    if (!reduced) schedule();
  }

  const observer = new globalThis.ResizeObserver(resize);
  observer.observe(canvas);
  globalThis.addEventListener('realm-motion', schedule, { signal: listeners.signal });
  motion.addEventListener('change', schedule);
  canvas.addEventListener('pointermove', move, { signal: listeners.signal });
  canvas.addEventListener('pointerleave', leave, { signal: listeners.signal });
  setPreview();

  return {
    panel,
    setPreview,
    destroy() {
      if (frameId !== undefined) globalThis.cancelAnimationFrame(frameId);
      observer.disconnect();
      motion.removeEventListener('change', schedule);
      listeners.abort();
    },
  };
}
