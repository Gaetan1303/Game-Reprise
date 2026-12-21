import { createElement, createHeading } from './dom.js';

export function renderAttackSummary(combat) {
  const panel = createElement('section', 'hero-profile-card');
  panel.append(createHeading('Attaques et Signal'));
  if (!combat) {
    panel.append(createElement('p', 'muted', 'Données d’attaque indisponibles.'));
    return panel;
  }
  panel.append(createElement('h3', undefined, 'Frappe Ombre'),
    createElement('p', undefined, `${combat.shadowStrike.damage} dégâts avant les résistances · ${combat.shadowStrike.energy} énergie`),
    createElement('h3', undefined, 'Commande en combat'),
    createElement('p', undefined, `Attaque, magie, technique de famille, acte de LUST ou Limit Break. Magie · ${combat.monsterMagicMana} mana. Limit Break · jauge commune de ${combat.limitBreakMax} points.`),
    createElement('p', 'muted', 'Les cibles et les actes disponibles s’affichent pendant une rencontre. Les héritages et les teintes restent à raccorder au Signal.'));
  return panel;
}

export function renderHeritages(soul) {
  const panel = createElement('section', 'hero-profile-card');
  panel.append(createHeading('Héritages'), createElement('p', 'muted', 'Le registre des héritages reste indisponible.'));
  const active = new Set(soul.active);
  panel.append(createElement('h3', undefined, 'Signatures assimilées'));
  const list = createElement('ul', 'hero-ultimate-list');
  for (const signature of soul.signatures.filter(entry => soul.assimilated.includes(entry.id))) {
    list.append(createElement('li', undefined, `${signature.essence} · ${signature.title} · ${active.has(signature.id) ? 'Active' : 'En réserve'} · ${soul.effectiveLoads[signature.id]} charge`));
  }
  panel.append(list.children.length ? list : createElement('p', 'muted', 'Aucune signature assimilée.'));
  panel.append(createElement('h3', undefined, 'Hybridations découvertes'));
  const hybrids = createElement('ul', 'hero-ultimate-list');
  for (const hybrid of soul.hybridRegistry ?? []) {
    hybrids.append(createElement('li', undefined, `${hybrid.title} · ${hybrid.active ? 'Sources actives' : 'Sources inactives'}${hybrid.selected ? ' · Titre affiché' : ''}`));
  }
  panel.append(hybrids.children.length ? hybrids : createElement('p', 'muted', 'Aucune hybridation découverte.'));
  return panel;
}

export function renderSinSummary(sin, progression) {
  const panel = createElement('section', 'hero-profile-card');
  panel.append(createHeading('LUST et les sept Péchés'));
  const grid = createElement('div', 'hero-sin-summary');
  const byId = new Map((progression?.entries ?? []).map(entry => [entry.id, entry]));
  const chooser = createElement('nav', 'sin-tree-roulette');
  chooser.setAttribute('aria-label', 'Choisir un arbre des Péchés');
  const cards = new Map();
  for (const [index, [id, label]] of Object.entries(sin.labels).entries()) {
    const card = createElement('article', 'info-card');
    const experience = sin.experience?.[id];
    if (experience) card.append(createElement('p', undefined,
      `${experience.xp} XP · Activités ${experience.activity} · Missions ${experience.mission} · ${experience.mastered ? 'Maîtrise acquise' : 'Maîtrise à 100 XP'}`));
    card.hidden = index !== 0;
    cards.set(id, card);
    const choice = createElement('button', 'sin-tree-choice');
    choice.type = 'button';
    choice.setAttribute('aria-label', `Arbre ${label}`);
    choice.setAttribute('aria-pressed', String(index === 0));
    const icon = createElement('img');
    icon.src = `/images/icons/${id.toLowerCase()}_icon.webp`;
    icon.alt = '';
    icon.addEventListener('error', () => { icon.hidden = true; });
    choice.append(icon, createElement('span', undefined, label));
    choice.addEventListener('click', () => {
      for (const [sinId, sinCard] of cards) sinCard.hidden = sinId !== id;
      for (const button of chooser.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button === choice));
      }
    });
    chooser.append(choice);
    card.append(createElement('h3', undefined, label),
      createElement('p', undefined, `Souillure ${sin.taint[id]} · Palier atteint ${sin.palierReached[id]}`));
    const talents = sin.catalog.filter(talent => talent.sinId === id && sin.learned[talent.id]);
    if (talents.length) {
      const list = createElement('ul');
      for (const talent of talents) {
        const learned = sin.learned[talent.id];
        const item = createElement('li', undefined, `${talent.title} · Rang ${learned.rank} · ${learned.active > 0 ? 'Actif' : 'Inactif'}`);
        const effects = byId.get(talent.id)?.currentEffects;
        if (learned.active > 0 && effects?.length) item.append(createElement('small', 'muted', ` · ${effects.join(' · ')}`));
        list.append(item);
      }
      card.append(list);
    } else card.append(createElement('p', 'muted', 'Aucun talent appris.'));
    grid.append(card);
  }
  panel.append(chooser, grid, createElement('p', 'muted', 'Les degrés de pacte et la sélection des teintes restent indisponibles.'));
  return panel;
}
