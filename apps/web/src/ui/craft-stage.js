import { calm } from './motion.js';
import { createElement } from './dom.js';

function node(tag, cls, text) { return createElement(tag, cls, text); }
function discipline(id) { return id.startsWith('alchemy-') ? 'a' : id.startsWith('trapwork-') ? 't' : 'f'; }
export function createCraftStage(forge, selection) {
  const element = node('section', 'craft-stage');
  const title = node('h4');
  const toggle = node('button', 'forge-filter', 'Calmer les animations');
  toggle.type = 'button';
  toggle.setAttribute('aria-pressed', String(Boolean(selection.reduced)));
  toggle.addEventListener('click', () => {
    selection.reduced = !selection.reduced;
    toggle.setAttribute('aria-pressed', String(selection.reduced));
    if (selection.reduced) finish();
  });
  const scene = node('div', 'scene');
  const chips = node('div', 'chips');
  const result = node('div', 'result'); result.setAttribute('role', 'status');
  const stage = node('div', 'stage');
  const f = node('div', 'st st-f'); f.append(node('div','anvil'),node('div','metal'),node('div','hammer'));
  for(let i=0;i<10;i++){ const s=node('span','sp'); s.style.setProperty('--dx',`${(i-5)*15}px`);s.style.setProperty('--dy',`${-35-i*4}px`);f.append(s); }
  const a = node('div','st st-a'); a.append(node('div','cauldron'),node('div','liq'),node('div','spoon'));
  for(let i=0;i<7;i++){const b=node('span','bub');b.style.left=`${70+i*15}px`;b.style.animationDelay=`${i*.17}s`;a.append(b);}
  const t = node('div','st st-t');t.append(node('div','bench'),node('span','gear g1','✥'),node('span','gear g2','✥'),node('span','part pl','▰'),node('span','part pr','◆'));
  stage.append(f,a,t);scene.append(chips,stage,result);
  const progress=node('progress');progress.max=1;progress.value=0;progress.setAttribute('aria-label','Animation de fabrication');
  element.append(title,toggle,scene,progress);
  let active;
  function preview(recipe, quantity = 1, batch) {
    finish();
    selection.recipe = recipe.id;
    title.textContent = recipe.name + ' · ' + (batch?.gold ?? BigInt(recipe.goldCost) * BigInt(quantity)) + ' or';
    scene.className = 'scene m-' + discipline(recipe.id);
    result.textContent = '';
    progress.value = 0;
    chips.replaceChildren(...recipe.inputs.map(input => {
      const total = batch?.consumed.find(part => part.itemId === input.itemId)?.quantity ?? input.quantity * quantity;
      return node('span', 'chip', total + ' × ' + input.itemName);
    }));
  }

  function finish() {
    if (!active) return;
    scene.classList.remove('run');
    progress.value = 1;
    result.textContent = '✓ +' + active.produced + ' ' + active.outputName;
    active = null;
  }

  const recipe = forge.recipes.find(item => item.id === selection.recipe) ?? forge.recipes[0];
  const batch = selection.confirmed;
  selection.confirmed = null;
  if (recipe) preview(recipe, batch?.quantity, batch);
  else title.textContent = 'Aucune recette disponible';
  function motionChanged() { if (calm()) finish(); }
  if (batch && recipe?.id === batch.recipeId && forge.history[0]?.id === batch.id) {
    active = batch;
    if (selection.reduced || calm()) finish();
    else {
      scene.classList.add('run');
      progress.removeAttribute('value');
      scene.addEventListener('animationend', event => {
        if (event.animationName === 'workshop-cycle') finish();
      });
      globalThis.addEventListener('realm-motion', motionChanged);
    }
  }
  function dispose() {
    globalThis.removeEventListener('realm-motion', motionChanged);
    active = null;
    scene.classList.remove('run');
  }
  return { element, preview, dispose };
}
