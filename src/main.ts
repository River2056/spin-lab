import './style.css';
import { Practice } from './practice.ts';
import { cells, HIDDEN, HEIGHT, WIDTH, HZ, type Cell, type Kind, type Piece } from './rules.ts';
import { Input, keyboard, padButtons } from './input.ts';

const get = <T extends HTMLElement>(id:string) => document.getElementById(id) as T;
const arena=get('arena'), result=get('result'), menu=get('menu'), status=get('padStatus');
const buttons=[get<HTMLButtonElement>('resume'),get<HTMLButtonElement>('menuRetry')];
const practice=new Practice(), input=new Input();
const paint=(c:HTMLCanvasElement)=>c.getContext('2d')!;
const field=paint(arena.querySelector('canvas')!), hold=paint(get<HTMLCanvasElement>('hold')), next=paint(get<HTMLCanvasElement>('next'));
const colors: Record<NonNullable<Cell>,string>={T:'#be76ff', I:'#58dff2', O:'#f6d66c', J:'#628ef5', L:'#ffa95c', S:'#69d696', Z:'#f37683', stack:'#8796ab'};
function tile(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,kind:NonNullable<Cell>,ghost=false) {
  x*=size; y*=size;
  if(ghost){ctx.strokeStyle=colors[kind];ctx.lineWidth=2;ctx.strokeRect(x+4,y+4,size-8,size-8);return;}
  ctx.fillStyle=colors[kind];ctx.fillRect(x+1,y+1,size-2,size-2);
  ctx.fillStyle='#ffffff40';ctx.fillRect(x+2,y+2,size-4,3);
}
function piece(ctx:CanvasRenderingContext2D,p:Piece,ghost=false){
  for(const [x,y] of cells(p)) if(y>=0) tile(ctx,x,y,32,p.kind,ghost);
}
function preview(ctx:CanvasRenderingContext2D,kind:Kind|null){
  ctx.clearRect(0,0,96,56); if(!kind) return;
  for(const [x,y] of cells({kind,x:1,y:1,r:0})) tile(ctx,x+.45,y+.55,19,kind);
}
function draw(s:ReturnType<Practice['snapshot']>){
  field.fillStyle='#141a27';field.fillRect(0,0,320,640);
  for(let y=0;y<HEIGHT;y++) for(let x=0;x<WIDTH;x++){
    field.strokeStyle='#242e40'; field.lineWidth=1; field.strokeRect(x*32+.5,y*32+.5,31,31);
    const c=s.board[y+HIDDEN][x]; if(c) tile(field,x,y,32,c);
  }
  if(!s.result && s.ghost) piece(field,s.ghost,true);
  if(!s.result && s.active) piece(field,s.active);
  preview(hold,s.held); preview(next,s.result?s.active?.kind??null:s.next);
  const e=s.result?.event;
  const clear=e ? (['No clear','Single','Double','Triple','Quad'][e.rows.length]??`${e.rows.length} lines`) : '';
  const name=e?.spin==='full'?'Full T-Spin':e?.spin==='mini'?'T-Spin Mini':'';
  const text=s.result?`${s.result.passed?'Pass':'Not a pass'} — ${[name,clear].filter(Boolean).join(' · ')}. Retry to play again.`:paused?'Paused':'In play';
  if(result.textContent!==text)result.textContent=text;
}

let paused=false, selected=0, last=0, carry=0, clockReset=true;
let focused=document.hasFocus()&&!document.hidden;
let padIndex:number | null=null;
let baselinePad=false;
const padDown=new Set<number>(), padBlocked=new Set<number>();
function clearControls(){
  input.reset();
  for(const n of padDown) padBlocked.add(n);
  clockReset=true;
}
function focusChoice(i:number){
  selected=i; buttons.forEach((b,j)=>b.dataset.selected=String(j===i)); buttons[i].focus({preventScroll:true});
}
function setPause(value:boolean){
  paused=value; clearControls(); menu.hidden=!value;
  if(value) focusChoice(practice.result?1:0); else arena.focus({preventScroll:true});
}
function retry(){practice.retry();setPause(false);}
buttons[0].onclick=()=>setPause(false); buttons[1].onclick=retry;
get<HTMLButtonElement>('pause').onclick=()=>setPause(!paused);
get<HTMLButtonElement>('retry').onclick=retry;

window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  const action=keyboard[e.code];
  const onArena=e.target===arena;
  if(e.code==='KeyR'||e.code==='Escape'){
    e.preventDefault(); if(!e.repeat) {if(e.code==='KeyR')retry();else setPause(!paused);} return;
  }
  if(paused && (e.code==='ArrowUp'||e.code==='ArrowDown')){
    e.preventDefault(); if(!e.repeat)focusChoice(1-selected); return;
  }
  if(!onArena||!action)return;
  e.preventDefault(); if(!e.repeat&&!paused&&!practice.result)input.press(`key:${e.code}`,action);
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
  if(edges.includes(9)){setPause(!paused);return;}
  if(paused){
    if(edges.includes(12)||edges.includes(13))focusChoice(1-selected);
    if(edges.includes(0))buttons[selected].click();
  }else if(!practice.result){
    for(const n of edges)if(padButtons[n])input.press(`pad:${n}`,padButtons[n]);
  }
}
function frame(now:number){
  if(focused)pollPad();
  if(clockReset){last=now;carry=0;clockReset=false;}
  if(focused&&!paused&&!practice.result){
    const dt=1000/HZ;
    carry+=Math.min(100,now-last);
    while(carry>=dt&&!practice.result){
      carry-=dt;for(const action of input.read()) practice.act(action);practice.tick();
    }
  }
  last=now;draw(practice.snapshot());requestAnimationFrame(frame);
}
arena.focus({preventScroll:true});requestAnimationFrame(frame);
