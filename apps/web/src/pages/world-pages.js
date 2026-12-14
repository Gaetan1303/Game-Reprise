import { createElement, createHeading } from '../ui/dom.js';
import { FACTIONS, VILLAGES, NPCS } from './world-codex.js';

const PAGE_META = {
  villages: ['Villages', 'Lieux rattachés aux factions et aux failles'],
  church: ['Église de l’Aube Blanche', 'Soins, bénédictions, confession et purification'],
  merchants: ['Marchands', 'Commerce de la ville, des failles et des frontières'],
  factions: ['Fiches des factions', 'Géopolitique du Royaume Déchu'],
  'faction-war': ['Guerre des factions', 'Relations, influence et camps de la ville'],
  npcs: ['Personnages', 'Interlocuteurs connus et figures du lore'],
  sewer: ['L’Égout', 'Refuge, corruption et première étape de conquête'],
  'world-map': ['Carte du monde', 'Trois couches reliées par les failles'],
};

const CHURCH = [
  ['Mère Séraphine', 'Haute Prêtresse', 'Bénédictions et direction du clergé.'],
  ['Sœur Liane', 'Prêtresse guérisseuse', 'Soins et accueil des blessés.'],
  ['Père Anselme', 'Prêtre confesseur', 'Confession, offrandes et écoute.'],
  ['Frère Aldous', 'Exorciste', 'Purification et lutte contre la corruption.'],
];

const MERCHANTS = [
  ['Place des marchands', 'Commerce local', 'Les offres réelles sont exposées par la boutique de la ville.'],
  ['Marché aux esclaves', 'Marché actif', 'Les offres et prix sont fournis par marketStock.'],
  ['Emporium arcanique', 'Magie', 'Les sorts disponibles et leurs coûts proviennent du DTO de localisation.'],
  ['Marché noir des portails', 'Lore', 'Contrebande, classes et passages entre les mondes.'],
];

function cards(items, className = 'world-page-grid') {
  const grid = createElement('div', className);
  for (const [title, subtitle, text] of items) {
    const card = createElement('article', 'world-page-card');
    card.append(createElement('h3', undefined, title), createElement('small', 'muted', subtitle), createElement('p', undefined, text));
    grid.append(card);
  }
  return grid;
}

export function renderWorldPage(view, town, dungeon) {
  const [title, subtitle] = PAGE_META[view];
  const section = createElement('section', `game-section world-page world-page-${view}`);
  section.append(createHeading(title, subtitle));
  const context = createElement('div', 'world-page-context');
  context.append(createElement('span', 'eyebrow', 'État de campagne'), createElement('span', undefined, `Jour ${dungeon.day} · ${dungeon.name} · Menace ${dungeon.threat}`));
  section.append(context);
  if (view === 'factions') section.append(cards(FACTIONS));
  else if (view === 'villages') section.append(cards(VILLAGES));
  else if (view === 'npcs') section.append(cards(NPCS));
  else if (view === 'church') section.append(cards(CHURCH));
  else if (view === 'merchants') section.append(cards(MERCHANTS));
  else if (view === 'sewer') {
    section.append(cards([
      ['Refuge', 'État actuel', 'Le lore décrit l’égout comme le refuge initial du protagoniste.'],
      ['Corruption', 'Ville', town?.city ? `Chaos actuel : ${town.city.indicators.chaos.toFixed(2)} · Infamie : ${town.city.indicators.infamy}%` : 'Données de ville indisponibles.'],
      ['Progression', 'Tutoriel', 'Les étapes de conquête de la ville restent à connecter au scheduler du moteur.'],
    ]));
  } else if (view === 'faction-war') {
    section.append(cards([
      ['Camps de la ville', 'Couronne · Église · Chevaliers · Compagnie', 'Les relations et actions de guerre sont décrites dans factions.md.'],
      ['Influence', 'Données disponibles', town?.city ? `Influence ${town.city.indicators.influence}% · Stabilité ${town.city.indicators.stability}%` : 'Données indisponibles.'],
      ['Actions', 'À connecter', 'Financer, saboter et corrompre nécessitent encore un état de guerre persistant côté API.'],
    ]));
  } else {
    section.append(cards([
      ['Brèche-Sèche', 'Marches Sauvages', 'Domaine de départ, protégé par un masque d’interférences arcaniques.'],
      ['Surface', 'Tisseurs · ASU · Ouroboros', 'Monde humain traversé par les failles, les technologies et les pactes.'],
      ['Abysse', 'Conclave · Malakor', 'Dimension démoniaque, lignées, Bêtes Mythiques et Trône Cendré.'],
      ['Failles', 'Connexions', 'Les routes intermondes servent aux raiders, aux marchés et aux conflits.'],
    ]));
  }
  return section;
}
