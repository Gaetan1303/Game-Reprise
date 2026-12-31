import { createElement, createHeading, createArtwork } from '../ui/dom.js';

const physicalLabels = {
  protected: 'Protégé', exposed: 'Exposé', reached: 'Atteint', contested: 'Contesté', occupied: 'Occupé',
  damaged: 'Endommagé', repairing: 'En réparation', restored: 'Restauré', destroyed: 'Détruit',
};
const spiritualLabels = { active: 'Lié', affaibli: 'Affaibli', conteste: 'Contesté', scelle: 'Scellé', rompu: 'Rompu', restauration: 'En restauration' };
const militaryLabels = {
  disponible: 'Disponible', mobilise: 'Mobilisé', deplacement: 'En déplacement', engage: 'Engagé', blesse: 'Blessé',
  recuperation: 'En récupération', retraite: 'En retraite', indisponible: 'Indisponible', disparu: 'Disparu', detenu: 'Detenu', mort: 'Mort',
};

export function renderVersus(data, createAction) {
  const panel = createElement('section', 'jrpg-page versus');
  panel.append(createHeading('Domaines des Marches', 'Reconnaissance, accords et campagnes'));
  if (data.start) {
    if (!data.start.enabled || !data.limit) return createElement('div');
    const form = createElement('div', 'jrpg-actions');
    const start = { ...data.start, payload: { ...data.start.payload, seed: 42, count: data.limit } };
    for (const [key, label] of [['seed', 'Graine'], ['count', 'Nombre de rivaux']]) {
      const field = createElement('input', 'text-input');
      field.type = 'number';
      field.value = start.payload[key];
      field.setAttribute('aria-label', label);
      if (key === 'count') {
        field.min = '1';
        field.max = data.limit;
      }
      field.oninput = () => { start.payload[key] = field.valueAsNumber; };
      form.append(createElement('label', undefined, label), field);
    }
    form.append(createAction(start));
    panel.append(form);
    return panel;
  }
  for (const action of [data.wait, data.rebuild]) if (action) panel.append(createAction(action));
  if (data.core) panel.append(createElement('p', 'room-meta',
    `Cœur de Helliyard · ${physicalLabels[data.core.physical] ?? data.core.physical} · ${spiritualLabels[data.core.link] ?? data.core.link}`));
  if (data.restoration) panel.append(createElement('p', 'room-meta',
    `Réparation du cœur · ${data.restoration.progress} / ${data.restoration.work} · ${data.restoration.status}`));
  for (const campaign of data.campaigns) {
    const card = createElement('article', 'jrpg-panel versus-campaign');
    card.append(createElement('h3', undefined, campaign.history.at(-1)));
    card.append(createElement('p', 'room-meta', [militaryLabels[campaign.status] ?? campaign.status,
      campaign.remaining ? 'Trajet · ' + campaign.remaining + ' min' :
        [campaign.room, campaign.round ? 'Tour ' + campaign.round : '', campaign.fighter, campaign.hp === undefined ? '' : campaign.hp + ' PV'].filter(Boolean).join(' · ')].filter(Boolean).join(' · ')));
    if (campaign.members?.length > 1) {
      for (const member of campaign.members) {
        card.append(createElement('p', 'room-meta', `${member.name} · ${member.hp}/${member.maxHp} PV`));
      }
    }
    if (campaign.result && campaign.lossReport) {
      const wounded = campaign.lossReport.units.filter(unit => unit.hpAfter < unit.hpBefore || unit.hpAfter <= 0).length +
        campaign.lossReport.defenders.filter(unit => unit.hpAfter < unit.hpBefore || unit.hpAfter <= 0).length;
      const monsters = campaign.lossReport.monsters.filter(monster => monster.hpAfter < monster.hpBefore).length;
      card.append(createElement('p', 'room-meta',
        `Bilan · ${wounded} unité(s) affectée(s) · ${monsters} monstre(s) · ${campaign.lossReport.resources[0]?.materialsLost ?? 0} matériau(x) de ravitaillement`));
    }
    const log = createElement('details');
    log.append(createElement('summary', undefined, 'Journal de campagne'));
    const [departure, arrival, ...outcomes] = campaign.history;
    for (const entry of [departure, arrival, ...campaign.battle ?? [], ...outcomes]) {
      if (entry) log.append(createElement('p', undefined, entry));
    }
    card.append(log, ...campaign.actions.map(createAction));
    panel.append(card);
  }
  if (data.paused) return panel;
  for (const convoy of data.convoys) {
    panel.append(createElement('p', 'room-meta', convoy.item + ' × ' + convoy.quantity + ' · ' +
      (convoy.delivered ? 'Livré' : 'Convoi · ' + convoy.remaining + ' min')));
  }
  const grid = createElement('div', 'amenity-grid');
  for (const place of data.locations) {
    const card = createElement('article', 'amenity-card');
    const details = createElement('div', 'amenity-card-content');
    details.append(createElement('h3', undefined, place.site));
    if (place.name) {
      card.append(createArtwork(place.portrait, place.master, 'jrpg-destination-art', '/images/rooms/empty_room.webp'));
      details.append(createElement('p', undefined, place.name + ' · ' + place.master),
        createElement('p', 'room-meta', [place.temperament, place.minutes + ' min', place.pact].filter(Boolean).join(' · ')));
    } else {
      details.append(createElement('p', 'room-meta', place.status));
      if (place.status === 'Zone à reconnaître' && !place.actions.length) {
        details.append(createElement('p', 'room-meta', 'Un agent disponible à Helliyard est requis.'));
      }
    }
    if (place.core) details.append(createElement('p', 'room-meta',
      `Cœur · ${physicalLabels[place.core.physical] ?? place.core.physical} · ${spiritualLabels[place.core.link] ?? place.core.link} · Autorité : ${place.core.authority}`));
    const admin = place.administration;
    if (admin) {
      details.append(createElement('p', undefined, admin.population + ' habitants · ' + admin.gold + ' or · ' +
        admin.stock + ' matériaux · ' + admin.produced + ' produits'));
      for (const message of [...admin.orders, ...admin.events]) details.append(createElement('p', 'room-meta', message));
    }
    details.append(...place.actions.map(createAction));
    card.append(details);
    grid.append(card);
  }
  panel.append(grid);
  return panel;
}
