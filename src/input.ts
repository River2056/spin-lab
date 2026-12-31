import type { Action } from './rules.ts';
export const DAS=10, ARR=3, SOFT_REPEAT=2;
export const keyboard: Partial<Record<string,Action>> = {
  ArrowLeft:'left',ArrowRight:'right',ArrowDown:'soft',ArrowUp:'cw',Space:'hard',KeyZ:'ccw',KeyC:'hold',
};
export const padButtons: Record<number,Action> = {0:'cw',2:'ccw',5:'hold',12:'hard',13:'soft',14:'left',15:'right'};
interface Held { action:Action; age:number }
export class Input {
  private held = new Map<string,Held>();
  private blocked = new Set<string>();
  private pending: {id:string; action:Action}[]=[];
  press(id:string,action:Action) {
    if (this.blocked.has(id)||this.held.has(id)) return;
    this.pending.push({id,action}); this.held.set(id,{action,age:0});
  }
  release(id:string) { this.held.delete(id); this.blocked.delete(id); }
  reset() {
    for (const id of this.held.keys()) this.blocked.add(id);
    this.held.clear(); this.pending=[];
  }
  forget(prefix:string) {
    for (const id of [...this.held.keys(),...this.blocked]) if (id.startsWith(prefix)) this.release(id);
    this.pending=this.pending.filter(({id})=>!id.startsWith(prefix));
  }
  read() {
    const actions = this.pending.map(({action})=>action); this.pending=[];
    // Prefer the most recently pressed horizontal direction if both are held.
    const keys=[...this.held.values()];
    const horizontal=keys.findLast(k=>k.action==='left'||k.action==='right');
    const repeated=new Set<Action>();
    for (const k of keys) {
      const t=k.age++;
      if ((k===horizontal && t>=DAS && (t-DAS)%ARR===0) ||
          (k.action==='soft' && t>0 && t%SOFT_REPEAT===0)) repeated.add(k.action);
    }
    return [...actions,...[...repeated].filter(a=>!actions.includes(a))];
  }
}
