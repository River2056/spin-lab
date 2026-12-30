import { Rules, emptyBoard, HIDDEN, type Action, type Lock, type Setup } from './rules.ts';

export function fixture(): Setup {
  const board = emptyBoard();
  for (const [y, stencil] of [[17,'..#..#....'],[18,'###...####'],[19,'####.#####']] as const) {
    board[y+HIDDEN]=[...stencil].map(c=>c==='#'?'stack':null);
  }
  return {board,first:'T',queue:['I','O','S','Z','J','L']};
}
export const score = (event: Lock) => ({passed:event.kind==='T'&&event.spin==='full'&&event.rows.length===2,event});
export class Practice {
  private rules = new Rules(fixture());
  result: ReturnType<typeof score> | null = null;
  retry() { this.rules=new Rules(fixture()); this.result=null; }
  act(action: Action) { if (!this.result) this.observe(this.rules.act(action)); }
  tick() { if (!this.result) this.observe(this.rules.tick()); }
  private observe(event:Lock|null) { if (event) this.result=score(event); }
  snapshot() { return {...this.rules.snapshot(),result:this.result}; }
}
