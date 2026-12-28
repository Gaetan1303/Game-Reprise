/* global document, requestAnimationFrame, matchMedia, setTimeout, performance */
// Visual-only workshop animation. The server journal is the success authority.
import { createElement } from './dom.js';
let pending = null;
let selectedId = null;
let reduced = false;
const style = document.createElement('style');
style.textContent = ` .craft-stage { margin: 12px 0; padding: 10px; border: 1px solid currentColor; border-radius: 12px; } .craft-stage .scene {position:relative;height:290px;overflow:hidden;border-radius:10px;background:linear-gradient(transparent,rgba(0,0,0,.25));} .craft-stage .stage {position:absolute;left:50%;bottom:20px;width:230px;height:200px;margin-left:-115px;} .craft-stage .chips {position:absolute;top:10px;left:10px;display:grid;gap:4px;z-index:3;} .craft-stage .chip {padding:3px 8px;border:1px solid currentColor;border-radius:8px;font-size:.85rem;} .craft-stage .result {position:absolute;right:10px;top:10px;z-index:4;font-weight:bold;} .craft-stage progress {width:100%;} .craft-stage .st{display:none;position:absolute;inset:0}
.craft-stage .m-f .st-f,.craft-stage .m-a .st-a,.craft-stage .m-t .st-t{display:block}
.craft-stage .anvil{position:absolute;bottom:0;left:35px;width:160px;height:56px;background:#4a4f5c;clip-path:polygon(0 0,100% 0,88% 55%,70% 55%,76% 100%,24% 100%,30% 55%,12% 55%)}
.craft-stage .metal{position:absolute;bottom:56px;left:90px;width:52px;height:14px;border-radius:4px;background:#8a8f9b}
.craft-stage .hammer{position:absolute;bottom:62px;left:108px;font-size:58px;transform-origin:85% 85%;transform:rotate(-55deg)}
.craft-stage .sp{position:absolute;bottom:70px;left:112px;width:5px;height:5px;border-radius:50%;background:#ffd36a;opacity:0}
.craft-stage .run .metal{animation:craft-glow 2.3s forwards}
.craft-stage .run .hammer{animation:craft-hit .575s ease-in 4}
.craft-stage .run .sp{animation:craft-spark .575s ease-out 4}
@keyframes craft-glow{0%{background:#8a8f9b}35%{background:#ff9d3c;box-shadow:0 0 20px #ff7a18}100%{background:#ffb24d;box-shadow:0 0 32px #ff7a18}}
@keyframes craft-hit{0%,55%{transform:rotate(-55deg)}75%{transform:rotate(14deg)}100%{transform:rotate(-55deg)}}
@keyframes craft-spark{0%,62%{opacity:0;transform:translate(0,0)}64%{opacity:1}100%{opacity:0;transform:translate(var(--dx),var(--dy))}}
.craft-stage .cauldron{position:absolute;bottom:0;left:45px;width:140px;height:92px;background:#2d2a35;border-radius:10px 10px 70px 70px}
.craft-stage .liq{position:absolute;bottom:80px;left:51px;width:128px;height:22px;border-radius:50%;background:var(--liq,#4fb59b);filter:saturate(1.2)}
.craft-stage .bub{position:absolute;bottom:88px;width:9px;height:9px;border-radius:50%;background:var(--liq,#4fb59b);opacity:0}
.craft-stage .spoon{position:absolute;bottom:84px;left:112px;width:6px;height:84px;background:#b9884f;border-radius:3px;transform-origin:50% 100%}
.craft-stage .run .bub{animation:craft-bub 1.1s ease-out infinite}
.craft-stage .run .spoon{animation:craft-stir 1.3s ease-in-out infinite}
@keyframes craft-bub{0%{opacity:.9;transform:translateY(0) scale(.6)}100%{opacity:0;transform:translateY(-62px) scale(1.2)}}
@keyframes craft-stir{0%,100%{transform:rotate(-24deg)}50%{transform:rotate(24deg)}}
.craft-stage .bench{position:absolute;bottom:0;left:15px;width:200px;height:30px;background:#7a5a3a;border-radius:6px}
.craft-stage .gear{position:absolute;bottom:34px;font-size:56px}
.craft-stage .g1{left:36px}
.craft-stage .g2{left:132px}
.craft-stage .part{position:absolute;bottom:44px;font-size:36px}
.craft-stage .pl{left:92px}
.craft-stage .pr{left:112px}
.craft-stage .run .g1{animation:craft-spin 1.2s linear infinite}
.craft-stage .run .g2{animation:craft-spin 1.2s linear infinite reverse}
.craft-stage .run .pl{animation:craft-snapl .8s ease-in-out 3}
.craft-stage .run .pr{animation:craft-snapr .8s ease-in-out 3}
@keyframes craft-spin{to{transform:rotate(360deg)}}
@keyframes craft-snapl{0%{transform:translateX(-70px)}60%,100%{transform:translateX(-6px)}}
@keyframes craft-snapr{0%{transform:translateX(70px)}60%,100%{transform:translateX(6px)}}

@media (prefers-reduced-motion: reduce){.craft-stage *{animation:none!important;}}
`;
function node(tag, cls, text) { return createElement(tag, cls, text); }
function discipline(id) { return id.startsWith('alchemy-') ? 'a' : id.startsWith('trapwork-') ? 't' : 'f'; }
export function createCraftStage(forge) {
  if (!style.isConnected) document.head.append(style);
  const element = node('section', 'craft-stage');
  const title = node('h4');
  const toggle = node('button', 'forge-filter', 'Calmer les animations');
  toggle.type = 'button';
  toggle.setAttribute('aria-pressed', String(reduced));
  toggle.addEventListener('click', () => { reduced = !reduced; toggle.setAttribute('aria-pressed', String(reduced)); });
  const scene = node('div', 'scene');
  const chips = node('div', 'chips');
  const result = node('div', 'result'); result.setAttribute('role', 'status');
  const stage = node('div', 'stage');
  const f = node('div', 'st st-f'); f.append(node('div','anvil'),node('div','metal'),node('div','hammer','🔨'));
  for(let i=0;i<10;i++){ const s=node('span','sp'); s.style.setProperty('--dx',`${(i-5)*15}px`);s.style.setProperty('--dy',`${-35-i*4}px`);f.append(s); }
  const a = node('div','st st-a'); a.append(node('div','cauldron'),node('div','liq'),node('div','spoon'));
  for(let i=0;i<7;i++){const b=node('span','bub');b.style.left=`${70+i*15}px`;b.style.animationDelay=`${i*.17}s`;a.append(b);}
  const t = node('div','st st-t');t.append(node('div','bench'),node('span','gear g1','⚙️'),node('span','gear g2','⚙️'),node('span','part pl','🪵'),node('span','part pr','🔩'));
  stage.append(f,a,t);scene.append(chips,stage,result);
  const progress=node('progress');progress.max=1;progress.value=0;progress.setAttribute('aria-label','Animation de fabrication');
  element.append(title,toggle,scene,progress);
  let generation=0;
  function preview(recipe, quantity = 1){generation++;selectedId=recipe.id;title.textContent=recipe.name;scene.className=`scene m-${discipline(recipe.id)}`;result.textContent='';progress.value=0;chips.replaceChildren(...recipe.inputs.map(input=>node('span','chip',`${input.quantity * quantity} × ${input.itemName}`)));}
  function request(recipe, quantity){preview(recipe, quantity);pending={quantity,recipeId:recipe.id,previous:forge.history[0]?.id};}
  const recipe=forge.recipes.find(r=>r.id===selectedId)??forge.recipes[0];
  if(recipe)preview(recipe);else title.textContent='Aucune recette disponible';
  const entry=forge.history[0];
  if(pending && entry && entry.id!==pending.previous && entry.recipeId===pending.recipeId){
    const quantity = pending.quantity;
    const completed=forge.recipes.find(r=>r.id===entry.recipeId);pending=null;
    if(completed){preview(completed, quantity);const token=generation;const finish=()=>{if(token!==generation||!element.isConnected)return;scene.classList.remove('run');chips.getAnimations({subtree:true}).forEach(animation=>animation.cancel());progress.value=1;result.textContent=`✓ +${entry.outputQuantity * quantity} ${entry.outputName}`;};
      requestAnimationFrame(()=>{if(!element.isConnected||token!==generation)return;if(reduced||matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
        const target=stage.getBoundingClientRect();for(const [i,chip] of [...chips.children].entries()){const r=chip.getBoundingClientRect();chip.animate([{transform:'none',opacity:1},{transform:`translate(${target.left+target.width/2-r.left-r.width/2}px,${target.bottom-70-r.top}px) scale(.25)`,opacity:0}],{duration:650,delay:i*110,fill:'forwards'});}
        setTimeout(()=>{if(!element.isConnected||token!==generation)return;scene.classList.add('run');const duration={f:2300,a:2600,t:2400}[discipline(completed.id)];const start=performance.now();function tick(now){if(!element.isConnected||token!==generation)return;progress.value=Math.min(1,(now-start)/duration);if(progress.value<1)requestAnimationFrame(tick);else finish();}requestAnimationFrame(tick);},650+chips.children.length*110);
      });
    }
  }
  return {element,preview,request};
}
