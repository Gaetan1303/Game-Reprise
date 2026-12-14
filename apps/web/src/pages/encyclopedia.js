/**
 * Encyclopédie : interface de consultation.
 *
 * Les données reçues ne contiennent que les entrées découvertes (filtrage
 * serveur) : la recherche locale ne peut donc pas révéler d'entrée secrète.
 * La page ne gère aucun état de jeu, elle ne fait que lire et mettre en forme.
 */
export function createEncyclopediaView({ createElement, createArtwork, createHeading }) {
  let currentRerender = null;
  const selection = { categoryId: null, entryId: null, query: '' };

  function allEntries(data) {
    return data.categories.flatMap((category) => category.entries);
  }

  function entryById(data, id) {
    return allEntries(data).find((entry) => entry.id === id) ?? null;
  }

  function matchesQuery(entry, query) {
    if (query === '') return true;
    const haystack = [
      entry.title,
      ...entry.facts.map((fact) => `${fact.label} ${fact.value}`),
      ...entry.sections.map((section) => `${section.heading} ${section.paragraphs.join(' ')}`),
    ].join(' ').toLowerCase();
    return haystack.includes(query);
  }

  function renderEncyclopedia(data) {
    const section = createElement('section', 'game-section');
    section.append(createHeading('Encyclopédie', `Codex et aide du jeu — uniquement ce que vous avez découvert · jour ${data.currentDay}`));

    if (selection.categoryId === null || !data.categories.some((category) => category.id === selection.categoryId && category.entries.length > 0)) {
      const firstFilled = data.categories.find((category) => category.entries.length > 0);
      selection.categoryId = firstFilled ? firstFilled.id : null;
    }
    const category = data.categories.find((item) => item.id === selection.categoryId) ?? null;
    const query = selection.query.trim().toLowerCase();

    const layout = createElement('div', 'encyclopedia-layout');
    layout.append(renderSidebar(data, category));
    layout.append(renderContent(data, category, query));
    section.append(layout);
    return section;
  }

  function renderSidebar(data, category) {
    const sidebar = createElement('aside', 'encyclopedia-sidebar');

    const search = createElement('input', 'encyclopedia-search');
    search.type = 'search';
    search.placeholder = 'Search discovered entries…';
    search.value = selection.query;
    search.setAttribute('aria-label', 'Search the encyclopedia');
    search.addEventListener('input', () => {
      selection.query = search.value;
      rerender();
    });
    sidebar.append(search);

    const nav = createElement('nav', 'encyclopedia-categories');
    nav.setAttribute('aria-label', 'Encyclopedia categories');
    for (const item of data.categories) {
      if (item.entries.length === 0) continue;
      const button = createElement('button', 'encyclopedia-category', item.label);
      button.type = 'button';
      button.classList.toggle('is-active', category !== null && item.id === category.id);
      button.append(createElement('span', 'encyclopedia-count', String(item.entries.length)));
      button.addEventListener('click', () => {
        selection.categoryId = item.id;
        selection.entryId = null;
        rerender();
      });
      nav.append(button);
    }
    sidebar.append(nav);

    if (data.recent.length > 0) {
      const recent = createElement('div', 'encyclopedia-recent');
      recent.append(createElement('h3', undefined, 'Recent discoveries'));
      const list = createElement('ul', 'encyclopedia-recent-list');
      for (const item of data.recent.slice(0, 6)) {
        const row = createElement('li');
        const button = createElement('button', 'encyclopedia-recent-item', item.title);
        button.type = 'button';
        button.classList.toggle('is-new', item.isNew);
        button.title = `Découvert au jour ${item.day}`;
        button.addEventListener('click', () => openEntry(data, item.id));
        row.append(button);
        if (item.isNew) {
          row.append(createElement('span', 'encyclopedia-new-badge', 'New'));
        }
        list.append(row);
      }
      recent.append(list);
      sidebar.append(recent);
    }
    return sidebar;
  }

  function renderContent(data, category, query) {
    const content = createElement('div', 'encyclopedia-content');
    if (category === null) {
      content.append(createElement('p', 'encyclopedia-empty', 'Nothing has been discovered yet. Explore, fight and talk to fill this codex.'));
      return content;
    }
    const entries = category.entries.filter((entry) => matchesQuery(entry, query));
    if (entries.length === 0) {
      content.append(createElement('p', 'encyclopedia-empty', 'No discovered entry matches your search.'));
      return content;
    }

    if (selection.entryId === null || !entries.some((entry) => entry.id === selection.entryId)) {
      selection.entryId = entries[0].id;
    }
    const selected = entryById(data, selection.entryId) ?? entries[0];

    const list = createElement('div', 'encyclopedia-entry-list');
    for (const entry of entries) {
      const card = createElement('button', 'encyclopedia-entry-card');
      card.type = 'button';
      card.classList.toggle('is-active', entry.id === selected.id);
      if (entry.emblem !== null) {
        card.append(createArtwork(entry.emblem, `${entry.title} illustration`, 'encyclopedia-entry-emblem'));
      }
      const label = createElement('span', 'encyclopedia-entry-title', entry.title);
      card.append(label);
      card.addEventListener('click', () => {
        selection.entryId = entry.id;
        rerender();
      });
      list.append(card);
    }
    content.append(list);
    content.append(renderEntryDetail(data, selected));
    return content;
  }

  function renderEntryDetail(data, entry) {
    const detail = createElement('article', 'encyclopedia-detail info-card');
    const header = createElement('header', 'encyclopedia-detail-header');
    if (entry.emblem !== null) {
      header.append(createArtwork(entry.emblem, `${entry.title} illustration`, 'encyclopedia-detail-emblem'));
    }
    const titles = createElement('div');
    titles.append(createElement('h3', undefined, entry.title));
    titles.append(createElement('p', 'encyclopedia-detail-category', categoryLabel(data, entry.category)));
    header.append(titles);
    detail.append(header);

    if (entry.facts.length > 0) {
      const facts = createElement('dl', 'encyclopedia-facts');
      for (const fact of entry.facts) {
        facts.append(createElement('dt', undefined, fact.label));
        facts.append(createElement('dd', undefined, fact.value));
      }
      detail.append(facts);
    }

    for (const sectionData of entry.sections) {
      const block = createElement('section', 'encyclopedia-section');
      block.append(createElement('h4', undefined, sectionData.heading));
      for (const paragraph of sectionData.paragraphs) {
        block.append(createElement('p', undefined, paragraph));
      }
      if (sectionData.links.length > 0) {
        const links = createElement('div', 'encyclopedia-links');
        for (const linkId of sectionData.links) {
          const target = entryById(data, linkId);
          if (target === null) continue;
          const link = createElement('button', 'encyclopedia-link', target.title);
          link.type = 'button';
          link.addEventListener('click', () => openEntry(data, linkId));
          links.append(link);
        }
        if (links.children.length > 0) {
          block.append(links);
        }
      }
      detail.append(block);
    }
    return detail;
  }

  function categoryLabel(data, categoryId) {
    const category = data.categories.find((item) => item.id === categoryId);
    return category ? category.label : categoryId;
  }

  function openEntry(data, id) {
    const entry = entryById(data, id);
    if (entry === null) return;
    selection.categoryId = entry.category;
    selection.entryId = id;
    rerender();
  }

  function rerender() {
    if (currentRerender === null) return;
    currentRerender();
  }

  function bindRerender(callback) {
    currentRerender = callback;
  }

  return { renderEncyclopedia, bindRerender };
}
