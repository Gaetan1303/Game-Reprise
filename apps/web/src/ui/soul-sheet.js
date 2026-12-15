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
    return [['Premier Éveil', panel]];
  }
  const grimoire = createElement('section', 'hero-profile-card');
  grimoire.append(createElement('h3', undefined, 'Grimoire'));
  for (const p of soul.powers.filter(p => soul.available.includes(p.id))) {
    const row = createElement('article','info-card');
    const on = soul.prepared.includes(p.id);
    const context = soul.contexts[p.id];
    const used = soul.prepared.filter(id=>soul.contexts[id]===context).length;
    row.append(createElement('h4', undefined, p.title), createElement('p', undefined, p.effect),
      button(on ? 'Retirer' : 'Préparer', () => ({mode:'prepare', id:p.id}), !on && used >= soul.limits[context]));
    row.append(createElement('small',undefined,context+' · '+used+'/'+soul.limits[context]));
    if (soul.trapEligible.includes(p.id)) {
      const inTrap=soul.trapPrepared.includes(p.id);
      row.append(button(inTrap?'Retirer des pièges':'Préparer pour les pièges',()=>({mode:'prepare',id:p.id,context:'trap'}),!inTrap && soul.trapPrepared.length>=soul.limits.trap));
    }
    grimoire.append(row);
  }
  const legacyTalents = createElement('section','hero-profile-card');
  legacyTalents.append(createElement('h3',undefined,'Arbres de voie · '+dungeon.hero.skillPoints+' PG'));
  const map = createElement('div','soul-radial');
  const center = createElement('strong','soul-map-core','Architecte d’Âme');
  map.append(center);
  const toggle = createElement('button','action-button','Afficher le graphe radial');
  toggle.type='button'; toggle.setAttribute('aria-expanded','false'); map.hidden=true;
  toggle.onclick=()=>{
    map.hidden=!map.hidden; toggle.setAttribute('aria-expanded',String(!map.hidden));
    toggle.textContent=map.hidden?'Afficher le graphe radial':'Afficher la liste';
  };
  legacyTalents.append(toggle,map);
  for (const [index,path] of soul.paths.entries()) {
    const group = createElement('details','info-card');
    const mastery = soul.mastery[path.id] ?? 0;
    const ps = soul.specialization[path.id] ?? 0;
    group.open = soul.active.some(id=>id.startsWith(path.id+'.'));
    group.append(createElement('summary',undefined,path.title+' · '+mastery+' maîtrise · '+ps+' PS'));
    for (const power of soul.powers.filter(p=>p.id.startsWith(path.id+'.'))) {
      const row = createElement('p',undefined,power.rank+' · '+power.title+' · '+power.effect);
      if (power.rank!=='I' && !soul.learned.includes(power.id) && soul.trainable.includes(power.id)) {
        const cost=soul.rankCosts[power.rank];
        const ready=power.rank!=='III' || (soul.analyzed.some(id=>id.startsWith(path.id+'.')) && soul.learned.some(id=>id.startsWith(path.id+'.')));
        row.append(button('Apprendre · '+cost.mastery+' maîtrise, '+cost.pg+' PG + '+cost.ps+' PS',()=>({mode:'learn',id:power.id}),!group.open || !ready || mastery<cost.mastery || ps<cost.ps || dungeon.hero.skillPoints<cost.pg));
        if (!ready) row.append(createElement('small',undefined,'Nécessite un fragment analysé et un talent intermédiaire de cette voie.'));
      }
      group.append(row);
    }
    const node = createElement('button','soul-map-node',path.title);
    const angle = -Math.PI/2 + index*Math.PI/4;
    node.style.left = (50 + 35*Math.cos(angle))+'%';
    node.style.top = (50 + 39*Math.sin(angle))+'%';
    node.type='button'; node.dataset.active=String(group.open);
    node.onclick=()=>{group.open=true;group.querySelector('summary').focus();group.scrollIntoView({block:'nearest'});};
    map.append(node);
    legacyTalents.append(group);
  }
  const scar = createElement('section','scar-sheet');
  const scarState = { pathIndex: Math.max(0, soul.paths.findIndex(path => soul.active.some(id => id.startsWith(path.id + '.')))), branchIndex: 0, selectedPower: null };
  const familyColors = ['#d47a65','#71b9c9','#a88bde','#d5b577','#934965','#6ab88a','#c79a6a','#b37cff'];
  const familyIcons = ['◇','◈','✧','⌘','◌','◒','⚙','∿'];
  const detail = createElement('aside','scar-detail');
  const deck = createElement('section','scar-deck');
  const families = createElement('div','scar-families');
  const general = createElement('aside','scar-general');

  function showPower(power, path) {
    scarState.selectedPower = power?.id ?? null;
    detail.replaceChildren(createElement('div','eyebrow',power ? 'Compétence sélectionnée' : 'Voie sélectionnée'));
    detail.append(createElement('div','scar-detail-sigil',familyIcons[scarState.pathIndex % familyIcons.length]));
    detail.append(createElement('h3',undefined,power?.title ?? path.title), createElement('p','muted',power?.effect ?? path.origin));
    if (!power) { detail.append(createElement('p','scar-detail-note','Sélectionnez un talent pour consulter ses effets, son rang et les conditions d’apprentissage.')); return; }
    detail.append(createElement('hr'),createElement('small',undefined,`Rang ${power.rank} · ${soul.learned.includes(power.id) ? 'Appris' : 'À découvrir'}`));
    detail.append(createElement('div','scar-effect scar-effect-current',`Effet actuel · Rang ${power.rank}`),createElement('p',undefined,power.effect));
    if (power.rank !== 'I' && !soul.learned.includes(power.id) && soul.trainable.includes(power.id)) {
      const cost=soul.rankCosts[power.rank]; const mastery=soul.mastery[path.id] ?? 0; const ps=soul.specialization[path.id] ?? 0;
      const ready=power.rank!=='III' || (soul.analyzed.some(id=>id.startsWith(path.id+'.')) && soul.learned.some(id=>id.startsWith(path.id+'.')));
      detail.append(button(`Apprendre · ${cost.mastery} maîtrise, ${cost.pg} PG + ${cost.ps} PS`,()=>({mode:'learn',id:power.id}),!ready || mastery<cost.mastery || ps<cost.ps || dungeon.hero.skillPoints<cost.pg));
      if (!ready) detail.append(createElement('small','muted','Nécessite un fragment analysé et un talent intermédiaire de cette voie.'));
    }
  }

  function renderScar() {
    const path = soul.paths[scarState.pathIndex] ?? soul.paths[0];
    const powers = soul.powers.filter(power => power.id.startsWith(path.id + '.'));
    const mastery = soul.mastery[path.id] ?? 0; const ps = soul.specialization[path.id] ?? 0;
    families.replaceChildren();
    soul.paths.forEach((family,index)=>{ const card=createElement('button','scar-family'+(index===scarState.pathIndex?' active':'')); card.style.setProperty('--family-color',familyColors[index % familyColors.length]); card.append(createElement('span','scar-family-icon',familyIcons[index % familyIcons.length]),createElement('strong',family.title),createElement('small',`${family.load} charge · ${soul.mastery[family.id] ?? 0} maîtrise`)); card.onclick=()=>{scarState.pathIndex=index;scarState.branchIndex=0;scarState.selectedPower=null;renderScar();}; families.append(card); });
    deck.replaceChildren();
    const deckHead=createElement('div','scar-deck-head'); const title=createElement('div'); title.append(createElement('span','eyebrow',`Voie · ${path.origin}`),createElement('h2',undefined,'Les cartes de voie')); deckHead.append(title,createElement('small','muted',`${mastery} maîtrise · ${ps} PS · ${path.load} charge`));
    const cards=createElement('div','scar-path-cards');
    [-1,0,1].forEach(offset=>{const index=(scarState.pathIndex+offset+soul.paths.length)%soul.paths.length;const candidate=soul.paths[index];const card=createElement('button','scar-path-card'+(offset===0?' active':''));card.style.setProperty('--family-color',familyColors[index % familyColors.length]);card.append(createElement('span','scar-family-icon',familyIcons[index % familyIcons.length]),createElement('strong',candidate.title),createElement('small',candidate.origin));card.onclick=()=>{scarState.pathIndex=index;scarState.branchIndex=0;scarState.selectedPower=null;renderScar();};cards.append(card);});
    deck.append(deckHead,cards);
    const branchNames=path.branches.split(',').map(name=>name.trim());
    const branches=createElement('div','scar-branches'); branchNames.forEach((name,index)=>{const branch=createElement('button',index===scarState.branchIndex?'active':'',name);branch.onclick=()=>{scarState.branchIndex=index;scarState.selectedPower=null;renderScar();};branches.append(branch);}); deck.append(branches);
    const visiblePowers=powers.filter((_,index)=>index % Math.max(1,branchNames.length)===scarState.branchIndex);
    const talentGrid=createElement('div','scar-talents'); visiblePowers.forEach(power=>{const talent=createElement('button','scar-talent'+(power.id===scarState.selectedPower?' active':''));talent.append(createElement('small',undefined,`${power.rank} · ${soul.learned.includes(power.id)?'Appris':'Disponible'}`),createElement('strong',undefined,power.title),createElement('span','scar-rank',power.rank === 'I' ? '◆' : soul.learned.includes(power.id) ? '◆◆' : '◇'));talent.onclick=()=>{showPower(power,path);renderScar();};talentGrid.append(talent);}); deck.append(talentGrid);
    general.replaceChildren(createElement('div','eyebrow','Toujours accessible'),createElement('h2',undefined,'Fondations communes'),createElement('small','muted',`${dungeon.hero.skillPoints} points de compétence disponibles`));
    const activeList=createElement('div','scar-general-list'); for (const activeId of soul.active.slice(0,5)) { const power=soul.powers.find(item=>item.id===activeId); if(power) activeList.append(createElement('div','scar-general-item',power.title)); } if (!activeList.children.length) activeList.append(createElement('p','muted','Aucune voie active pour le moment.')); general.append(activeList);
    showPower(powers.find(power=>power.id===scarState.selectedPower),path);
  }
  const scarLayout=createElement('div','scar-layout'); scarLayout.append(general,deck,detail); scar.append(createElement('h2',undefined,`La Cicatrice · ${dungeon.hero.skillPoints} PG`),families,scarLayout); renderScar();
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
  return [['La Cicatrice',scar],['Grimoire',grimoire],['Sanctuaire',sanctuary],['Héritage',legacy]];
}
