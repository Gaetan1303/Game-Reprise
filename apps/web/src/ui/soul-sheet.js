import { createElement } from './dom.js';

function field(label, input) {
  const wrapper = createElement('label', 'field-label', label);
  wrapper.append(input);
  return wrapper;
}

export function awakeningFields(hero, previous = null, originId = null) {
  const panel = createElement('section', 'hero-profile-card');
  panel.append(createElement('h3', undefined, 'Premier Éveil'));
  const path = createElement('select', 'text-input');
  const signature = createElement('select', 'text-input');
  signature.id = 'hero-signature';
  const description = createElement('p');
  const paths = originId === null ? hero.soul.paths : hero.soul.paths.filter((p) => p.id === originId);
  for (const p of paths) path.add(new globalThis.Option(p.title, p.id));
  function selectPath() {
    const current = hero.soul.paths.find(p => p.id === path.value);
    signature.replaceChildren();
    for (const item of hero.soul.signatures.filter(s => s.id.startsWith(path.value + '.'))) {
      signature.add(new globalThis.Option(item.essence + ' · ' + item.title, item.id));
    }
    const starters = hero.soul.powers.filter(p => p.rank === 'I' && p.id.startsWith(path.value + '.'));
    description.textContent = current.origin + ' · Charge ' + current.load + '/40 · ' + starters.map(p => p.title).join(' / ');
  }
  if (previous) path.value = previous.split('.')[0];
  path.addEventListener('change', selectPath);
  selectPath();
  if (previous) signature.value=previous;
  panel.append(field('Première voie', path), field('Signature', signature), description);
  return { panel, signature };
}

export function soulTabs(dungeon, submit, { quoteArchitecture, wound, signal } = {}) {
  const soul = dungeon.hero.soul;
  const name = id => soul.signatures.find(s => s.id === id)?.title ?? id;
  function button(label, operation, disabled = false) {
    const control = createElement('button', 'action-button', label);
    control.type = 'button';
    control.disabled = disabled;
    control.addEventListener('click', async () => {
      control.disabled = true;
      try { await submit({ ...operation(), version: dungeon.version, commandId: globalThis.crypto.randomUUID() }); }
      finally { control.disabled = disabled; }
    });
    return control;
  }
  if (!soul.origin) {
    const {panel, signature} = awakeningFields(dungeon.hero);
    panel.append(button('Confirmer le Premier Éveil', () => ({mode:'awaken', id:signature.value})));
    return [['Premier Éveil', panel, 'awakening']];
  }
  const legacy = createElement('section','hero-profile-card');
  legacy.append(createElement('h3',undefined,'Résonance souveraine'));
  const milestoneLabels = {prologue:'Souvenir de la Brèche-Sèche',conquest:'Reconnaissance de la cité'};
  if (!soul.resonance.length) legacy.append(createElement('p',undefined,'Aucun jalon narratif découvert.'));
  for (const id of soul.resonance) legacy.append(createElement('p',undefined,milestoneLabels[id]));
  const extra = [];
  if (soul.pacts?.length) {
    const panel = createElement('section', 'hero-profile-card');
    panel.append(createElement('h3', undefined, 'Pactes'));
    const statuses = { available: 'Disponible', discovered: 'Découvert', active: 'Conclu',
      difficulty: 'En difficulté', suspended: 'Suspendu', broken: 'Rompu' };
    for (const pact of soul.pacts) {
      const row = createElement('article', 'info-card');
      const line = text => row.append(createElement('p', undefined, text));
      row.append(createElement('h4', undefined, pact.title));
      line([pact.patron, statuses[pact.status], pact.degree && `Degré ${pact.degree}`].filter(Boolean).join(' · '));
      if (pact.effects) line(pact.effects);
      if (pact.obligations) line(pact.obligations);
      const command = operation => ({ mode: 'contract', operation, id: pact.id });
      function showPrice(costs) {
        const price = [costs.supplies && `${costs.supplies} matériaux`, costs.coherence && `${costs.coherence} COH`, costs.resonance && `${costs.resonance} Résonance`,
          costs.mana && `${costs.mana} mana`, costs.gold !== '0' && `${costs.gold} or`, costs.minutes && `${costs.minutes} min`,
          ...[...costs.items, ...costs.materials].map(([id, count]) => `${count} × ${id}`)].filter(Boolean);
        if (price.length) line(price.join(' · '));
      }
      if (pact.activate) {
        showPrice(pact.activate.costs);
        row.append(button(pact.activate.label, () => command('activate'), Boolean(pact.activate.reason)));
        if (pact.activate.reason) line(pact.activate.reason);
      }
      if (pact.proposed && pact.status !== 'broken') {
        const { proposed, costs } = pact;
        line(`Après confirmation · Charge ${proposed.used}/${proposed.capacity} · Résonance max. ${proposed.resonanceResource.maximum}`);
        line(pact.nextEffects);
        line(pact.nextObligations);
        showPrice(costs);
        row.append(button(pact.degree ? 'Confirmer l’approfondissement' : 'Confirmer le pacte',
          () => command(pact.operation), Boolean(pact.reason)));
      }
      if (pact.reason) line(pact.reason);
      for (const talent of pact.talents) {
        if (talent.learned) line(`${talent.title} · ${talent.active ? 'Actif' : 'Dormant'}`);
        else {
          row.append(button(`${talent.title} · ${talent.pg} PG et ${talent.ps} PS ${talent.path ?? ''}`,
            () => ({ ...command('learn'), talentId: talent.id }), Boolean(talent.reason)));
          if (talent.reason) line(talent.reason);
        }
      }
      if (pact.rupture && pact.degree && pact.status !== 'broken') {
        const details = createElement('details');
        details.append(createElement('summary', undefined, 'Rompre le pacte'), createElement('p', undefined, pact.rupture),
          button('Confirmer la rupture', () => command('break'), Boolean(pact.breakReason)));
        if (pact.breakReason) details.append(createElement('p', undefined, pact.breakReason));
        row.append(details);
      }
      panel.append(row);
    }
    extra.push(['Pactes', panel, 'pacts']);
  }
  if (dungeon.view !== 'sanctuary') return [['Résonance souveraine', legacy, 'heritage'], ...extra];
  const sanctuary = createElement('section','hero-profile-card');
  sanctuary.append(createElement('h3',undefined,'Sanctuaire de l’Âme'));
  if (!soul.sanctuary) sanctuary.append(createElement('p', undefined, soul.sanctuaryReason));
  else {
    const busy = Boolean(soul.operation || soul.ritual);
    const levels = ['Autel','Sanctuaire','Chambre des Échos','Nexus','Cœur abyssal'];
    sanctuary.append(createElement('p',undefined,levels[soul.sanctuaryLevel-1]+' · qualité maximale '+(soul.sanctuaryLevel+1)+'/6'));
    if (soul.sanctuaryLevel<5) sanctuary.append(button('Construire '+levels[soul.sanctuaryLevel]+' · '+(soul.sanctuaryLevel*10)+' matériaux',()=>({mode:'upgrade-sanctuary'}),busy || dungeon.materials<soul.sanctuaryLevel*10));
    if (soul.ritual) {
      const labels = {configure:'Reconfiguration',stabilize:'Stabilisation',pact:'Pacte','analyze-mutation':'Analyse de mutation',treat:'Traitement'};
      const due = soul.ritual.due;
      sanctuary.append(createElement('p',undefined,labels[soul.ritual.mode]+' en cours · fin au jour '+(1+Math.floor(due/1440))+' à '+Math.floor(due%1440/60)+' h '+String(due%60).padStart(2,'0')));
    }
    if (soul.fragmentation) sanctuary.append(createElement('p',undefined,'Fragmentation · ramenez la charge sous la capacité puis stabilisez la Cicatrice.'));
    if (soul.prepared.includes('void.overload-pact')) sanctuary.append(button('Pacte · +20 charge pendant 6 h · 1 h et 10 cohérence · risque d’ancrage irréversible à 30 de cohérence ou moins',()=>({mode:'pact'}),busy || !!soul.pactUntil));
    for (const h of soul.hybrids) sanctuary.append(button(h.title,()=>({mode:'title',id:h.id})));
    soul.mutations.forEach((title,index)=>{
      const unknown = title==='Altération inconnue';
      const record=soul.mutationRecords[index];
      if(record) {
        const causes={pact:'pacte',assimilation:'assimilation',evolution:'évolution',fragmentation:'fragmentation'};
        sanctuary.append(createElement('small',undefined,'Origine · '+causes[record.source]+(record.expires===null?'':' · expiration au jour '+(1+Math.floor(record.expires/1440)))));
      }
      if (soul.irreversible[index]) { sanctuary.append(createElement('p',undefined,title+' · irréversible')); return; }
      sanctuary.append(button(title + (unknown?' · analyser (1 h)':' · traiter (6 h)'),()=>({mode:unknown?'analyze-mutation':'treat',index}),busy));
    });
    if (soul.report) sanctuary.append(createElement('p',undefined,soul.report));
    if (soul.dialogue?.length) {
      const talk = createElement('div','spoken-lines');
      for (const line of soul.dialogue) {
        const row = createElement('p','spoken-line');
        row.append(createElement('strong',undefined,line.speaker+' · '), document.createTextNode(line.text));
        talk.append(row);
      }
      sanctuary.append(talk);
    }
    if (soul.analysis) sanctuary.append(createElement('p',undefined,'Analyse en cours · '+name(soul.analysis.signature)));
    if (soul.operation) sanctuary.append(createElement('p',undefined,(soul.operation.kind === 'evolve'?'Évolution en cours · ':'Assimilation en cours · ') + name(soul.operation.signature) + ' · fin au jour ' + (1 + Math.floor(soul.operation.due / 1440)) + ' à ' + Math.floor((soul.operation.due % 1440) / 60) + ' h'));
    const inputs = new Map();
    for (const id of soul.assimilated) {
      const input = createElement('input');
      input.type = 'checkbox'; input.checked = soul.active.includes(id);
      inputs.set(id, input);
      const label = field(`${name(id)} · qualité ${soul.quality[id] ?? 1} · ${soul.effectiveLoads[id]} charge`, input);
      sanctuary.append(label);
      label.addEventListener('pointerenter', () => inspect(id));
      label.addEventListener('pointerleave', () => { if (!input.matches(':focus')) inspect(); });
      input.addEventListener('focus', () => inspect(id));
      input.addEventListener('blur', () => inspect());
      if ((soul.instanceMastery[id] ?? 0)>=100 && (soul.quality[id] ?? 1)<=soul.sanctuaryLevel) sanctuary.append(button('Évoluer · 12 h, 2 Mana'+(id.startsWith('surface.') && soul.quality[id]===3?' · mutation irréversible au rang IV':''),()=>({mode:'evolve',id}),busy));
    }
    const selected = () => [...inputs].filter(([,i]) => i.checked).map(([id]) => id);
    const preview = createElement('p', 'sanctuary-quote');
    preview.setAttribute('role', 'status');
    let draftQuote;
    let quoteVersion = 0;
    let hoverVersion = 0;
    const confirm = button('Confirmer la reconfiguration', () => ({ mode: 'configure', signatures: selected() }), true);
    function showQuote(quote) {
      draftQuote = quote;
      confirm.disabled = Boolean(quote.reason);
      const minutes = quote.minutes;
      const duration = minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`;
      preview.textContent = [
        quote.proposed && `Charge ${quote.current.used} → ${quote.proposed.used} / ${quote.proposed.capacity}`,
        minutes > 0 && `Durée · ${duration}`,
        quote.gained.length && `Disponibles · ${quote.gained.join(', ')}`,
        quote.lost.length && `Indisponibles · ${quote.lost.join(', ')}`,
        quote.reason,
        ...quote.risks,
      ].filter(Boolean).join(' · ');
      const proposed = minutes > 0 ? quote.proposed : null;
      wound.setPreview(proposed, null, proposed ? quote.reason : undefined);
    }
    async function previewLoad() {
      const current = ++quoteVersion;
      hoverVersion++;
      draftQuote = null;
      confirm.disabled = true;
      preview.textContent = 'Calcul du devis…';
      try {
        const quote = await quoteArchitecture(selected(), signal);
        if (!signal.aborted && current === quoteVersion) showQuote(quote);
      } catch {
        if (!signal.aborted && current === quoteVersion) preview.textContent = 'Le devis du Sanctuaire est indisponible.';
      }
    }
    async function inspect(id) {
      if (!draftQuote || signal.aborted) return;
      const current = ++hoverVersion;
      if (!id) {
        showQuote(draftQuote);
        return;
      }
      const ids = selected();
      const entry = { id, title: name(id), cost: soul.effectiveLoads[id], category: 'signature' };
      if (ids.includes(id)) {
        wound.setPreview(draftQuote.minutes > 0 ? draftQuote.proposed : null, entry);
        return;
      }
      try {
        const quote = await quoteArchitecture([...ids, id], signal);
        if (!signal.aborted && current === hoverVersion) wound.setPreview(quote.proposed, entry, quote.reason);
      } catch {
        if (!signal.aborted && current === hoverVersion) wound.setPreview(null, entry, 'Aperçu indisponible.');
      }
    }
    sanctuary.addEventListener('change', event => {
      if ([...inputs.values()].includes(event.target)) void previewLoad();
    });
    void previewLoad();
    const preset = createElement('input','text-input'); preset.maxLength=32;
    sanctuary.append(preview, confirm,
      field('Nom de configuration',preset),button('Mémoriser',()=>({mode:'preset',id:preset.value,signatures:selected()})));
    for (const [label, ids] of Object.entries(soul.presets)) {
      const load = createElement('button','action-button',label);
      load.type='button'; load.onclick=()=>{ for(const [id,input] of inputs) input.checked=ids.includes(id); previewLoad(); };
      sanctuary.append(load,button('Renommer '+label,()=>({mode:'rename-preset',id:label,name:preset.value})),
        button('Supprimer '+label,()=>({mode:'remove-preset',id:label})));

    }
    if (soul.fragments.length) sanctuary.append(createElement('p',undefined,'En cas d’échec, le fragment est conservé. Une perte de cohérence et une mutation permanente sont possibles.'));
    for (const id of soul.fragments) {
      sanctuary.append(createElement('h4',undefined,name(id)));
      if (!soul.analyzed.includes(id)) sanctuary.append(button('Analyser · 1 h',()=>({mode:'analyze',id}),!!soul.analysis));
      if (soul.pactUntil && soul.sanctuaryLevel>=2) sanctuary.append(button('Par pacte · 3 h, 1 Mana et 10 cohérence',()=>({mode:'assimilate',id,method:'pact'}),busy || dungeon.mana<1 || soul.coherence<10));
      for(const [method,label] of [['prudent','Prudente · 8 h'],['accelerated','Accélérée · 4 h']]) sanctuary.append(
        button(label+' · 1 Mana',()=>({mode:'assimilate',id,method}),busy || dungeon.mana<1));
    }
    sanctuary.append(button('Stabiliser · 2 h',()=>({mode:'stabilize'}),(soul.coherence>=100 && !soul.fragmentation) || busy));
  }
  return [['Sanctuaire', sanctuary, 'sanctuary'], ['Héritage', legacy, 'heritage'], ...extra];
}
