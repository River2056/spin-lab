import { Rules, emptyBoard, sevenBag, type Action, type Lock } from './rules.ts';
import { fixture, buildFixture, buildSetup, buildEntry, findFixture, wellFixture, WELL } from './fixtures.ts';

export { fixture } from './fixtures.ts';
export type Mode = 'finish'|'build'|'find'|'well'|'empty';
export type Result = {passed:boolean; event:Lock|null; reason?:string};
export const EMPTY_SEED = 9844;
const zero = () => ({doubles:0,buried:0,peak:0});
type RunEnd = {seed:number; metrics:ReturnType<typeof zero>; reason:'Top-out'|'Restarted'|'New queue'};
export const score = (event: Lock) => ({passed:event.kind==='T'&&event.spin==='full'&&event.rows.length===2,event});
export const hasVariants = (mode:Mode) => mode==='build'||mode==='find';

// Keep the owners of cells still obstructing the intended shaft after each clear.
class WellJudge {
  private obstruction = new Map<number,{number:number; lock:Lock}>();
  private firstBurial: {number:number; lock:Lock}|null = null;
  observe(lock:Lock, number:number) {
    if(lock.buried.length&&!this.firstBurial)this.firstBurial={number,lock};
    for(const [x,y] of lock.landed)if(x===WELL.x)this.obstruction.set(y,{number,lock});
    this.obstruction=new Map([...this.obstruction].flatMap(([y,owner])=>lock.rows.includes(y)?[]:
      [[y+lock.rows.filter(row=>row>y).length,owner]] as const));
  }
  verdict(event:Lock, topOut:boolean):Result {
    const blocked=[...this.obstruction].filter(([y])=>y<=WELL.depth)
      .sort((a,b)=>a[1].number-b[1].number||a[0]-b[0])[0];
    const burial=this.firstBurial;
    const first=Math.min(blocked?.[1].number??Infinity,burial?.number??Infinity);
    const details:string[]=[];
    if(blocked&&blocked[1].number===first)details.push(`blocked the right well at row ${blocked[0]+1}`);
    if(burial&&burial.number===first)details.push(`buried ${burial.lock.buried.length} new ${burial.lock.buried.length===1?'cell':'cells'}`);
    const offender=burial?.number===first?burial.lock:blocked?.[1].lock;
    const reason=details.length?`Placement ${first} (${offender!.kind}) ${details.join(' and ')}`:
      topOut?'Top-out':'Right well open to the floor; no newly buried cells';
    return {passed:!details.length&&!topOut,event,reason};
  }
}

export function buildDemo(variant: number) {
  const demo = new Rules(buildFixture(variant));
  for (const action of buildSetup(variant)) demo.act(action);
  const frames = [{...demo.snapshot(),label:'T spawns after the setup placement.'}];
  const trace = buildEntry(variant);
  const approach = trace.indexOf('soft');
  for (const action of trace.slice(0,approach)) demo.act(action);
  frames.push({...demo.snapshot(),label:'Move toward the entry and turn the T sideways.'});
  for (const action of trace.slice(approach,-1)) demo.act(action);
  frames.push({...demo.snapshot(),label:'Lower the sideways T to the ledge.'});
  demo.act(trace.at(-1)!);
  frames.push({...demo.snapshot(),label:'Turn again. The first legal kick tucks the T into the pocket.'});
  demo.act('hard');
  frames.push({...demo.snapshot(),label:'Lock the grounded T to clear two rows.'});
  return frames;
}

export class Practice {
  private rules: Rules;
  result: Result | null = null;
  hint = 0;
  lastLock: Lock|null = null;
  locks = 0;
  private firstLock: Lock|null = null;
  private well = new WellJudge();
  seed: number;
  private metrics=zero();
  private lastRun:RunEnd|null=null;
  readonly mode: Mode;
  variant: number;
  constructor(mode: Mode = 'finish', variant = 0, seed=EMPTY_SEED) {
    this.mode=mode;this.variant=variant;this.seed=seed>>>0;this.rules=this.start();
  }
  private start() {
    if(this.mode==='empty'){
      const refill=sevenBag(this.seed), [first,...queue]=refill();
      return new Rules({board:emptyBoard(),first,queue},refill);
    }
    return new Rules(this.mode==='build'?buildFixture(this.variant):this.mode==='find'?findFixture(this.variant):
      this.mode==='well'?wellFixture():fixture());
  }
  retry() {
    this.finishRun('Restarted');this.reset();
  }
  newQueue(seed:number) {
    if(this.mode!=='empty')return;
    this.finishRun('New queue');
    const first=sevenBag(this.seed)().join('');
    seed=seed>>>0;
    while(sevenBag(seed)().join('')===first)seed=(seed+1)>>>0;
    this.seed=seed;this.reset();
  }
  private finishRun(reason:RunEnd['reason']) {
    if(this.mode==='empty'&&!this.result)this.lastRun={seed:this.seed,metrics:{...this.metrics},reason};
  }
  private reset() {
    this.rules=this.start(); this.result=null; this.hint=0; this.lastLock=this.firstLock=null; this.locks=0;
    this.well=new WellJudge();this.metrics=zero();
  }
  advance() { if(hasVariants(this.mode)) this.variant=1-this.variant; this.retry(); }
  reveal() { if(this.mode==='build'&&!this.result) this.hint=Math.min(3,this.hint+1); }
  act(action: Action) { if (!this.result && (this.mode==='finish'||this.mode==='empty'||action!=='hold')) this.observe(this.rules.act(action)); }
  tick() { if (!this.result) this.observe(this.rules.tick()); }
  private observe(event:Lock|null) {
    if(this.mode==='empty'){
      if(event){
        this.lastLock=event;this.locks++;
        if(score(event).passed)this.metrics.doubles++;
        this.metrics.buried+=event.buried.length;
        this.metrics.peak=Math.max(this.metrics.peak,event.height);
      }
      if(this.rules.ended()==='top-out'){
        this.finishRun('Top-out');this.result={passed:false,event,reason:'Top-out'};
      }
      return;
    }
    if (!event) return;
    this.lastLock=event; this.locks++;
    if(this.mode==='find'&&!this.firstLock)this.firstLock=event;
    const end=this.rules.ended();
    if(this.mode==='well'){
      this.well.observe(event,this.locks);
      if(end)this.result=this.well.verdict(event,end==='top-out');
      return;
    }
    const spin=score(event);
    if(this.mode==='finish'||spin.passed) this.result=spin;
    else if(end) this.result={...spin,reason:end==='top-out'?'Top-out':'Queue exhausted'};
  }
  snapshot() { return {...this.rules.snapshot(),result:this.result,hint:this.hint,lastLock:this.lastLock,locks:this.locks,
    firstPlacement:this.result?this.firstLock:null,
    run:this.mode==='empty'?{seed:this.seed,metrics:{...this.metrics},last:this.lastRun}:null}; }
}
