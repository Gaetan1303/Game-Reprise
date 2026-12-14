import { createElement } from '../ui/dom.js';

export const FACTIONS = [
  ['Malakor & Garde d’Obsidienne','Abysse','CANON','Pouvoir par la terreur et régence du Trône Cendré.'],
  ['Conclave des Neuf Lignées','Abysse','CANON','Aristocratie démoniaque liée aux Bêtes Mythiques.'],
  ['Confédération des Marches','Marches','CANON','Neuvième Siège, clans indépendants et frontière de la campagne.'],
  ['Garde Silencieuse','Marches','CANON · SPOILER','Réseau clandestin lié aux Antres et à la mémoire effacée.'],
  ['Tisseurs d’Ombre','Surface','CANON','Clan Kurogane, guerriers pactisés et maîtres du Voile.'],
  ['ASU & Division Aegis','Surface','CANON','Superpuissance technologique opposée à l’occulte.'],
  ['Ouroboros & Kuro-Eden','Surface','CANON','Mégacorporation qui prépare l’Âge du Léviathan.'],
  ['Les Transfuges','Frontière','CANON','Parias, déserteurs et hybrides sans chef.'],
  ['Guilde des Invoqués','Frontière','PROPOSITION','Aventuriers arrachés aux mondes de surface par les failles.'],
  ['Clans barbares','Frontière / Abysse','PROPOSITION','Razzias, duels et mercenaires indépendants.'],
  ['Hameaux corrompus','Partout','PROPOSITION','Foyers de contamination et ressources dangereuses.'],
  ['Église de l’Aube Blanche','Ville','PROPOSITION','Clergé humain : soins, bénédictions et purification.'],
  ['La Couronne','Ville','PROPOSITION','Autorité locale protégée par la garnison.'],
  ['Ordre du Heaume Gris','Ville','PROPOSITION','Chevaliers fidèles à la Couronne et à leur foi.'],
  ['Compagnie du Sablier Brisé','Externe','PROPOSITION','Mercenaires-banquiers, contrats et crédit.'],
];

export const VILLAGES = [
  ['Hameau des Passeurs','Transfuges','Village frontalier · information, contrebande et recrues.'],
  ['Pierre-Muette','Confédération des Marches','Village de clan · alliance, défense et vivres.'],
  ['Comptoir des Invoqués','Guilde','Quêtes, arrivées isekai et futurs raiders.'],
  ['Hameau de la Bête','Conclave','Élevage, marché et évolution de monstres.'],
  ['Ruines de Yozakura','Tisseurs d’Ombre','Mémoire, revenants et recrues transfuges.'],
  ['Poste de l’ASU','ASU','Avant-poste de répression et déserteurs.'],
  ['Fief de lignée','Conclave','Diplomatie, serments et Bêtes Mythiques.'],
  ['Camp des Crocs Brisés','Clans barbares','Razzias, duels et mercenaires.'],
  ['Val-Putride','Hameaux corrompus','Corruption, ressources dangereuses et purification.'],
  ['Station d’interférence','Ouroboros','Camp de recherche qui cherche à percer le brouillard.'],
];

export const NPCS = [
  ['Kael','Gardienne du Foyer','Donjon et survie de la Brèche-Sèche.'],
  ['Vaelen','Défense militaire','Remparts, garnison et journal des raids.'],
  ['Miri','Artisanat et technique','Atelier, bâtiments et fabrication.'],
  ['Frère Sylas','Mémoire et archives','Lore, archives et secrets de la Brèche.'],
  ['Mère Séraphine','Haute Prêtresse','Bénédictions et services de l’Église.'],
  ['Le Courtier','Marché noir','Portails, esclaves, classes et contrebande.'],
];

function makeCard(className, title, subtitle, text) {
  const card = createElement('article', className);
  card.append(createElement('h3', undefined, title), createElement('small', 'muted', subtitle), createElement('p', undefined, text));
  return card;
}

export function renderWorldCodex({ town, dungeon, createActionButton, actions }) {
  const section = createElement('section', 'world-codex');
  const tabs = createElement('nav', 'world-codex-tabs');
  const body = createElement('div', 'world-codex-body');
  const pages = {};

  function show(id) {
    for (const [key, page] of Object.entries(pages)) page.hidden = key !== id;
    for (const button of tabs.children) button.setAttribute('aria-current', button.dataset.page === id ? 'page' : 'false');
  }
  function addTab(id, label, page) {
    const button = createElement('button', undefined, label); button.type = 'button'; button.dataset.page = id; button.onclick = () => show(id); tabs.append(button); pages[id] = page; body.append(page);
  }

  const city = createElement('div', 'codex-page');
  city.append(createElement('div', 'eyebrow', 'Données du moteur'), createElement('h2', undefined, 'État du domaine et de la ville'));
  const resources = createElement('div', 'codex-metrics');
  const values = [['Or', dungeon?.gold ?? '—'], ['Matériaux', dungeon ? `${dungeon.materials}/${dungeon.materialsCap}` : '—'], ['Énergie', dungeon?.energy ?? '—'], ['Mana', dungeon?.mana ?? '—'], ['Réputation', dungeon ? `${dungeon.reputation}/${dungeon.reputationGoal}` : '—']];
  values.forEach(([label,value]) => resources.append(createElement('div','codex-metric',`${label} · ${value}`))); city.append(resources);
  if (town?.city) city.append(createElement('p','muted',`Ville · ${town.city.mode} · ${town.city.stage} · Chaos ${town.city.indicators.chaos.toFixed(2)} · Défense ${town.city.indicators.defense}% · Stabilité ${town.city.indicators.stability}%`));
  city.append(createElement('p',undefined,'Les valeurs ci-dessus proviennent du DTO de jeu et se mettent à jour après chaque action.'));
  if (actions?.length) { const actionRow=createElement('div','codex-actions'); actions.forEach(action=>actionRow.append(createActionButton(action, ()=>{}))); city.append(actionRow); }
  addTab('city','État réel',city);

  const factionPage=createElement('div','codex-page'); factionPage.append(createElement('div','eyebrow','Workflow · factions.md'),createElement('h2',undefined,'Factions')); const fg=createElement('div','codex-grid'); FACTIONS.forEach(([name,world,status,desc])=>fg.append(makeCard('codex-card',name,`${world} · ${status}`,desc))); factionPage.append(fg); addTab('factions','Factions',factionPage);
  const villagePage=createElement('div','codex-page'); villagePage.append(createElement('div','eyebrow','Workflow · lore.md'),createElement('h2',undefined,'Villages et lieux rattachés')); const vg=createElement('div','codex-grid'); VILLAGES.forEach(([name,faction,desc])=>vg.append(makeCard('codex-card',name,faction,desc))); villagePage.append(vg); addTab('villages','Villages',villagePage);
  const npcPage=createElement('div','codex-page'); npcPage.append(createElement('div','eyebrow','Personnages du lore'),createElement('h2',undefined,'PNJ et interlocuteurs')); const ng=createElement('div','codex-grid'); NPCS.forEach(([name,role,desc])=>ng.append(makeCard('codex-card',name,role,desc))); npcPage.append(ng); addTab('npcs','PNJ',npcPage);
  const church=makeCard('codex-feature','Église de l’Aube Blanche','Ville · services proposés dans le lore','Mère Séraphine, Sœur Liane, Père Anselme et Frère Aldous représentent les soins, bénédictions, confessions et purifications. Les commandes de service ne sont pas encore présentes dans le contrat API.'); addTab('church','Église',church);
  const merchants=makeCard('codex-feature','Marchands','Données de commerce actuellement jouables','Les lieux et offres actifs sont ceux retournés par town-location : marché aux esclaves, boutique aux trésors et emporium arcanique.'); addTab('merchants','Marchands',merchants);
  const sewer=makeCard('codex-feature','L’Égout','Tutoriel de corruption · proposition du lore','Le lore décrit l’égout comme refuge et première étape de conquête de la ville. Le moteur actuel ne publie pas encore son état ni ses commandes.'); addTab('sewer','Égout',sewer);
  const budget=createElement('div','codex-page'); budget.append(createElement('div','eyebrow','Workflow · budget-points.md'),createElement('h2',undefined,'Budgets de progression')); const bg=createElement('div','codex-grid'); bg.append(makeCard('codex-card','PG disponibles',`${dungeon?.hero?.skillPoints ?? '—'} points`,`Points généraux exposés par le héros actuel.`),makeCard('codex-card','PS disponibles',`${dungeon?.hero?.soul?.specialization ? Object.values(dungeon.hero.soul.specialization).reduce((sum,value)=>sum+value,0) : '—'} points`,`Spécialisation calculée depuis les voies actives du héros.`),makeCard('codex-card','Règle de référence','30 PG + 30 PS proposés','Le document budget précise que plusieurs récompenses restent à valider et ne doivent pas être confondues avec une économie déjà simulée.')); budget.append(bg); addTab('budget','Budgets',budget);
  section.append(tabs,body); show('city'); return section;
}
