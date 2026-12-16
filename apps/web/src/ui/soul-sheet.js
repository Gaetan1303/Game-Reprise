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

export function soulTabs(dungeon, submit) {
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
  const sanctuary = createElement('section','hero-profile-card');
  sanctuary.append(createElement('h3',undefined,'Sanctuaire de l’Âme'));
  if (!soul.sanctuary) sanctuary.append(createElement('p',undefined,dungeon.world.position === 'helliyard' ? 'Terminez le prologue pour accéder à l’autel.' : 'Revenez à Helliyard pour accéder à l’autel.'));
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
    if (soul.analysis) sanctuary.append(createElement('p',undefined,'Analyse en cours · '+name(soul.analysis.signature)));
    if (soul.operation) sanctuary.append(createElement('p',undefined,(soul.operation.kind === 'evolve'?'Évolution en cours · ':'Assimilation en cours · ') + name(soul.operation.signature) + ' · fin au jour ' + (1 + Math.floor(soul.operation.due / 1440)) + ' à ' + Math.floor((soul.operation.due % 1440) / 60) + ' h'));
    const inputs = new Map();
    for (const id of soul.assimilated) {
      const input = createElement('input');
      input.type = 'checkbox'; input.checked = soul.active.includes(id);
      inputs.set(id,input); sanctuary.append(field(name(id)+' · qualité '+(soul.quality[id] ?? 1),input));
      if ((soul.instanceMastery[id] ?? 0)>=100 && (soul.quality[id] ?? 1)<=soul.sanctuaryLevel) sanctuary.append(button('Évoluer · 12 h, 2 Mana'+(id.startsWith('surface.') && soul.quality[id]===3?' · mutation irréversible au rang IV':''),()=>({mode:'evolve',id}),busy));
    }
    const selected = () => [...inputs].filter(([,i]) => i.checked).map(([id]) => id);
    const preview = createElement('p');
    const confirm=button('Confirmer la reconfiguration', () => ({mode:'configure',signatures:selected()}), busy);
    function previewLoad() {
      const ids = selected();
      const changes = ids.filter(k=>!soul.active.includes(k)).length + soul.active.filter(k=>!ids.includes(k)).length;
      const load = ids.reduce((n,id)=>n+soul.effectiveLoads[id],0);
      const limit=soul.capacity+(soul.pactUntil ? 20 : 0);
      confirm.disabled=busy || changes===0 || load>limit;
      const activePaths=new Set(ids.map(id=>id.split('.')[0]));
      const lost=soul.powers.filter(p=>soul.available.includes(p.id) && !p.id.startsWith('hybrid.') && !activePaths.has(p.id.split('.')[0]));
      const gained=soul.powers.filter(p=>!soul.available.includes(p.id) && activePaths.has(p.id.split('.')[0]) && (p.rank==='I'||soul.learned.includes(p.id)));
      preview.textContent = 'Charge ' + load + '/' + (soul.capacity + (soul.pactUntil ? 20 : 0)) + ' · durée ' + (changes <= 1 ? changes : changes+1) + ' h' + (gained.length?' · débloqués : '+gained.map(p=>p.title).join(', '):'') + (lost.length?' · en sommeil : '+lost.map(p=>p.title).join(', '):'');
    }
    sanctuary.addEventListener('change',previewLoad); previewLoad();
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
  return [['Sanctuaire', sanctuary, 'sanctuary'], ['Héritage', legacy, 'heritage']];
}
