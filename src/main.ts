import './style.css';
import { Practice, buildDemo, hasVariants, score, type Mode } from './practice.ts';
import { cells, HIDDEN, HEIGHT, WIDTH, HZ, type Cell, type Kind, type Lock, type Piece } from './rules.ts';
import { Input, keyboard, padButtons } from './input.ts';

const get = <T extends HTMLElement>(id:string) => document.getElementById(id) as T;
const arena=get('arena'), result=get('result'), status=get('padStatus');
const panels={menu:get('menu'),chooser:get('chooser'),hints:get('hints')};
type Panel = keyof typeof panels;
const button=(id:string)=>get<HTMLButtonElement>(id);
let practice=new Practice();
const input=new Input();
const modeInfo={
  finish:{index:0,title:'Finish It',objective:'Lock a full T-Spin Double.'},
  build:{index:1,title:'Build It',objective:'Place the setup piece, then lock a full T-Spin Double before the queue runs out.'},
  find:{index:2,title:'Find It',objective:'Read the stack and queue. Lock a full T-Spin Double before the queue runs out.'},
  well:{index:3,title:'Keep the Well Open',objective:'Use the whole queue. Keep the rightmost well open to the floor without burying new cells.'},
  empty:{index:4,title:'Empty Board',objective:'Create full T-Spin Doubles and keep playing on the same stack.'},
};
const systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
let motionOverride:boolean|null=null, ripple:Animation|null=null, reacted:Lock|null=null;
const reduced=()=>motionOverride??systemMotion.matches;
function applyMotion(){
  document.documentElement.dataset.motion=reduced()?'reduced':'full';
  button('motion').setAttribute('aria-pressed',String(reduced()));
  if(reduced())ripple?.cancel();
}
systemMotion.addEventListener('change',applyMotion);
button('motion').onclick=()=>{motionOverride=!reduced();applyMotion();};
applyMotion();
function react(lock:Lock|null){
  if(lock===reacted)return;
  reacted=lock;
  if(!lock||!score(lock).passed||reduced())return;
  ripple?.cancel();
  ripple=get('ripple').animate([
    {transform:'scale(.25)',opacity:.75},{transform:'scale(2.8)',opacity:0},
  ],{duration:560,easing:'ease-out'});
}
const paint=(c:HTMLCanvasElement)=>c.getContext('2d')!;
const field=paint(arena.querySelector('canvas')!), hold=paint(get<HTMLCanvasElement>('hold')), next=paint(get<HTMLCanvasElement>('next'));
const demoBoard=paint(get<HTMLCanvasElement>('demoBoard'));
const colors: Record<NonNullable<Cell>,string>={T:'#be76ff', I:'#58dff2', O:'#f6d66c', J:'#628ef5', L:'#ffa95c', S:'#69d696', Z:'#f37683', stack:'#8796ab'};
function tile(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,kind:NonNullable<Cell>,ghost=false) {
  x*=size; y*=size;
  if(ghost){ctx.strokeStyle=colors[kind];ctx.lineWidth=2;ctx.strokeRect(x+4,y+4,size-8,size-8);return;}
  ctx.fillStyle=colors[kind];ctx.fillRect(x+1,y+1,size-2,size-2);
  ctx.fillStyle='#ffffff40';ctx.fillRect(x+2,y+2,size-4,3);
}
function piece(ctx:CanvasRenderingContext2D,p:Piece,size:number,ghost=false){
  for(const [x,y] of cells(p)) if(y>=0) tile(ctx,x,y,size,p.kind,ghost);
}
function preview(ctx:CanvasRenderingContext2D,kind:Kind|null){
  ctx.clearRect(0,0,96,56); if(!kind) return;
  for(const [x,y] of cells({kind,x:1,y:1,r:0})) tile(ctx,x+.45,y+.55,19,kind);
}
function drawBoard(ctx:CanvasRenderingContext2D, board:Cell[][], size:number){
  ctx.clearRect(0,0,WIDTH*size,HEIGHT*size);
  ctx.fillStyle=size===32?'#141a27e8':'#141a27';ctx.fillRect(0,0,WIDTH*size,HEIGHT*size);
  for(let y=0;y<HEIGHT;y++) for(let x=0;x<WIDTH;x++){
    ctx.strokeStyle='#242e40';ctx.lineWidth=1;ctx.strokeRect(x*size+.5,y*size+.5,size-1,size-1);
    const c=board[y+HIDDEN][x]; if(c) tile(ctx,x,y,size,c);
  }
}
function draw(s:ReturnType<Practice['snapshot']>){
  drawBoard(field,s.board,32);
  if(!s.result && s.ghost) piece(field,s.ghost,32,true);
  if(!s.result && s.active) piece(field,s.active,32);
  const upcoming=s.result?s.active?.kind??null:s.next;
  preview(hold,s.held); preview(next,upcoming);
  const nextLabel=`Next: ${upcoming??'none'}`;
  if(next.canvas.getAttribute('aria-label')!==nextLabel)next.canvas.setAttribute('aria-label',nextLabel);
  const e=s.result?.event;
  const clear=e ? (['No clear','Single','Double','Triple','Quad'][e.rows.length]??`${e.rows.length} lines`) : '';
  const name=e?.spin==='full'?'Full T-Spin':e?.spin==='mini'?'T-Spin Mini':'';
  const summary=practice.mode==='well'?s.result?.reason:[name,clear,s.result?.reason].filter(Boolean).join(' · ');
  const inPlay=s.run&&s.lastLock&&score(s.lastLock).passed?'Full T-Spin · Double — keep playing':'In play';
  const text=s.run&&s.result?'Top-out — run ended.':s.result?`${s.result.passed?'Pass':'Not a pass'} — ${summary}. Retry to play again.`:panel?'Paused':inPlay;
  if(result.textContent!==text){result.textContent=text;syncActions();}
  const recorded=get('firstPlacement'), placement=s.firstPlacement;
  const observation=placement?`First placement: ${placement.kind} — landed cells (column, row): ${placement.landed.map(([x,y])=>`(${x+1}, ${y+1})`).join(', ')}.`:'';
  if(recorded.textContent!==observation){recorded.textContent=observation;recorded.hidden=!observation;}
  react(s.lastLock);
  const metrics=(m:{doubles:number;buried:number;peak:number})=>`Doubles: ${m.doubles} · Buried cells: ${m.buried} · Peak height: ${m.peak}`;
  setNote('runMetrics',s.run?`Queue ${s.run.seed} · ${metrics(s.run.metrics)}`:'');
  const last=s.run?.last;
  setNote('lastRun',last?`Last run (${last.reason}, queue ${last.seed}) — ${metrics(last.metrics)}`:'');
}
function setNote(id:string,text:string){
  const node=get(id);
  if(node.textContent!==text){node.textContent=text;node.hidden=!text;}
}

let panel:Panel|null=null, selected=0, last=0, carry=0, clockReset=true;
let chooserBack:Panel|null=null;
let demoFrames:ReturnType<typeof buildDemo>=[], step=0;
let focused=document.hasFocus()&&!document.hidden;
let padIndex:number | null=null;
let baselinePad=false;
const padDown=new Set<number>(), padBlocked=new Set<number>();
function clearControls(){
  input.reset();
  for(const n of padDown) padBlocked.add(n);
  clockReset=true;
}
function choices(){
  return panel?[...panels[panel].querySelectorAll<HTMLButtonElement>('button:not([hidden])')]:[];
}
function markChoice(buttons:HTMLButtonElement[],i:number){
  selected=i;
  buttons.forEach((b,j)=>b.dataset.selected=String(j===i));
}
function focusChoice(i:number){
  const buttons=choices();
  i=(i+buttons.length)%buttons.length;
  markChoice(buttons,i);
  buttons[i].focus();
}
arena.addEventListener('focusin',event=>{
  const buttons=choices(), i=buttons.indexOf(event.target as HTMLButtonElement);
  if(i>=0)markChoice(buttons,i);
});
function setPanel(value:Panel|null,i=0){
  panel=value; clearControls();
  for(const [key,section] of Object.entries(panels))section.hidden=key!==value;
  get('tools').hidden=value!==null;
  if(value)focusChoice(i); else arena.focus({preventScroll:true});
}
function togglePause(){setPanel(panel?null:'menu',practice.result?1:0);}
function showModes(){chooserBack=panel;setPanel('chooser',modeInfo[practice.mode].index);}
function syncActions(){
  for(const id of ['hint','menuHint']) button(id).hidden=practice.mode!=='build'||!!practice.result;
  for(const id of ['advance','menuAdvance']) button(id).hidden=practice.mode!=='empty'&&!hasVariants(practice.mode);
}
function startView(){
  const info=modeInfo[practice.mode];
  get('modeTitle').textContent=info.title;
  get('variant').textContent=`/ 0${info.index+1}`+(hasVariants(practice.mode)?` · ${practice.mode==='build'?'Pocket':'Stack'} ${practice.variant+1} of 2`:'');
  get('objective').textContent=info.objective;
  get('holdPreview').hidden=practice.mode!=='finish'&&practice.mode!=='empty';
  for(const id of ['advance','menuAdvance'])button(id).textContent=practice.mode==='empty'?'New Queue':practice.mode==='find'?'Next stack':'Next pocket';
  for(const id of ['retry','menuRetry'])button(id).textContent=practice.mode==='empty'?'Retry Queue':'Retry';
  for(const id of ['hint','menuHint'])button(id).textContent='Show hint';
  get('hintText').textContent=get('demoStep').textContent='';
  get('demo').hidden=true;
  demoFrames=[];step=0;
  ripple?.cancel();reacted=null;
  syncActions();setPanel(null);
}
function showHint(){
  if(practice.mode!=='build'||practice.result)return;
  if(practice.hint===0)practice.reveal();
  renderHint();setPanel('hints');
}
function renderHint(){
  const tier=practice.hint, mirror=practice.variant===1, side=mirror?'right':'left';
  get('hintText').textContent=tier===1?`Area: Look along the lower ${side} edge for a gap in the setup.`:
    tier===2?`Placement: On the starting board, hard drop the O into columns ${mirror?'9–10':'1–2'} at the ${side} wall.`:
    'Rotation demo: This separate board starts after the O placement. Step through at your own pace.';
  for(const id of ['hint','menuHint'])button(id).textContent='Review hint';
  button('moreHint').hidden=tier===3;
  get('demo').hidden=tier!==3;
  button('stepDemo').hidden=tier!==3;
  if(tier!==3)return;
  if(demoFrames.length===0)demoFrames=buildDemo(practice.variant);
  const frame=demoFrames[step];
  drawBoard(demoBoard,frame.board,13);
  if(frame.active)piece(demoBoard,frame.active,13);
  get('demoStep').textContent=`${step+1} / ${demoFrames.length} · ${frame.label}`;
  button('stepDemo').textContent=step===demoFrames.length-1?'Replay demo':'Next demo step';
}
function retry(){practice.retry();startView();}
function advance(){
  if(practice.mode==='empty')practice.newQueue(Math.floor(Math.random()*2**32));
  else practice.advance();
  startView();
}
function choose(mode:Mode){
  if(practice.mode===mode){setPanel(null);return;}
  practice=new Practice(mode);startView();
}
button('resume').onclick=button('leaveHints').onclick=()=>setPanel(null);
button('retry').onclick=button('menuRetry').onclick=retry;
button('advance').onclick=button('menuAdvance').onclick=advance;
button('modes').onclick=button('menuModes').onclick=showModes;
button('hint').onclick=button('menuHint').onclick=showHint;
button('pause').onclick=togglePause;
button('chooseFinish').onclick=()=>choose('finish');
button('chooseBuild').onclick=()=>choose('build');
button('chooseFind').onclick=()=>choose('find');
button('chooseWell').onclick=()=>choose('well');
button('chooseEmpty').onclick=()=>choose('empty');
button('cancelMode').onclick=()=>setPanel(chooserBack,2);
button('moreHint').onclick=()=>{practice.reveal();renderHint();focusChoice(0);};
button('stepDemo').onclick=()=>{step=(step+1)%demoFrames.length;renderHint();};
field.canvas.onclick=()=>{if(!panel)arena.focus({preventScroll:true});};

window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  const action=keyboard[e.code];
  const onArena=e.target===arena;
  if(e.code==='KeyR'||e.code==='Escape'){
    e.preventDefault(); if(!e.repeat) {if(e.code==='KeyR')retry();else togglePause();} return;
  }
  if(panel && (e.code==='ArrowUp'||e.code==='ArrowDown')){
    e.preventDefault(); if(!e.repeat)focusChoice(selected+(e.code==='ArrowUp'?-1:1)); return;
  }
  if(!onArena||!action)return;
  e.preventDefault(); if(!e.repeat&&!panel&&!practice.result)input.press(`key:${e.code}`,action);
});
window.addEventListener('keyup',e=>input.release(`key:${e.code}`));
// A focus change, including leaving the playfield via Tab, drops queued gameplay.
arena.addEventListener('blur',()=>input.reset());
function suspend(){focused=false;clearControls();input.forget('key:');baselinePad=true;}
function wake(){if(document.hasFocus()&&!document.hidden){focused=true;clockReset=true;}}
window.addEventListener('blur',suspend);window.addEventListener('focus',wake);
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else wake();});
function dropPad(){padIndex=null;padDown.clear();padBlocked.clear();input.forget('pad:');}
window.addEventListener('gamepaddisconnected',e=>{if(e.gamepad.index===padIndex)dropPad();});
function pollPad(){
  const pads=Array.from(navigator.getGamepads?.()??[]);
  const eligible=(pad:Gamepad|null):pad is Gamepad=>!!pad?.connected&&pad.mapping==='standard';
  let pad=padIndex===null?null:pads[padIndex];
  if(!eligible(pad)){dropPad();pad=pads.find(eligible)??null;padIndex=pad?.index??null;}
  const message=pad?`Controller connected: ${pad.id}`:'Press a controller button to connect a standard-mapped controller.';
  if(status.textContent!==message)status.textContent=message;
  if(!pad)return;
  const down=new Set(pad.buttons.flatMap((b,i)=>b.pressed?[i]:[]));
  for(const n of padDown) if(!down.has(n)){padBlocked.delete(n);input.release(`pad:${n}`);}
  if(baselinePad){for(const n of down)padBlocked.add(n);baselinePad=false;}
  const edges=[...down].filter(n=>!padDown.has(n)&&!padBlocked.has(n));
  padDown.clear();for(const n of down)padDown.add(n);
  if(edges.includes(9)){togglePause();return;}
  if(panel){
    if(edges.includes(12)||edges.includes(13))focusChoice(selected+(edges.includes(12)?-1:1));
    else if(edges.includes(0))choices()[selected]?.click();
  }else if(!practice.result){
    for(const n of edges)if(padButtons[n])input.press(`pad:${n}`,padButtons[n]);
  }
}
function frame(now:number){
  if(focused)pollPad();
  if(clockReset){last=now;carry=0;clockReset=false;}
  if(focused&&!panel&&!practice.result){
    const dt=1000/HZ;
    carry+=Math.min(100,now-last);
    while(carry>=dt&&!practice.result){
      carry-=dt;for(const action of input.read()) practice.act(action);practice.tick();
    }
  }
  last=now;draw(practice.snapshot());requestAnimationFrame(frame);
}
startView();requestAnimationFrame(frame);
