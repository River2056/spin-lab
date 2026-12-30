export const WIDTH = 10, HEIGHT = 20, HIDDEN = 2;
export const HZ = 60, GRAVITY_TICKS = 60, LOCK_TICKS = 30, RESET_LIMIT = 15;
export type Kind = 'T'|'I'|'O'|'J'|'L'|'S'|'Z';
export type Cell = Kind | 'stack' | null;
export type Board = Cell[][];
export type Action = 'left'|'right'|'soft'|'hard'|'cw'|'ccw'|'hold';
export type Turn = 'cw'|'ccw';
export interface Piece { kind: Kind; x: number; y: number; r: number }
export interface Setup { board: Board; first: Kind; queue: Kind[] }
export interface Lock { kind: Kind; spin: 'none'|'mini'|'full'; rows: number[]; kick: number | null; corners: boolean[] }
type XY = readonly [number,number];
const BASE: Record<Kind, readonly XY[]> = {
  T: [[-1,0],[0,0],[1,0],[0,-1]], J: [[-1,-1],[-1,0],[0,0],[1,0]],
  L: [[1,-1],[-1,0],[0,0],[1,0]], S: [[0,-1],[1,-1],[-1,0],[0,0]],
  Z: [[-1,-1],[0,-1],[0,0],[1,0]], O: [[0,-1],[1,-1],[0,0],[1,0]],
  I: [[-1,0],[0,0],[1,0],[2,0]],
};
export function cells(p: Piece): XY[] {
  return BASE[p.kind].map(([x,y]) => {
    // I rotates around (+0.5,+0.5); O keeps the same occupied cells.
    for (let i=0; i<p.r && p.kind!=='O'; i++) [x,y] = [(p.kind==='I'?1:0)-y,x];
    return [p.x+x,p.y+y];
  });
}
// SRS offsets in field coordinates (positive y is down); order is significant.
const JLSTZ: Record<string, XY[]> = {
  '01': [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]], '10': [[0,0],[1,0],[1,1],[0,-2],[1,-2]],
  '12': [[0,0],[1,0],[1,1],[0,-2],[1,-2]], '21': [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],
  '23': [[0,0],[1,0],[1,-1],[0,2],[1,2]], '32': [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],
  '30': [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]], '03': [[0,0],[1,0],[1,-1],[0,2],[1,2]],
};
const I: Record<string, XY[]> = {
  '01': [[0,0],[-2,0],[1,0],[-2,1],[1,-2]], '10': [[0,0],[2,0],[-1,0],[2,-1],[-1,2]],
  '12': [[0,0],[-1,0],[2,0],[-1,-2],[2,1]], '21': [[0,0],[1,0],[-2,0],[1,2],[-2,-1]],
  '23': [[0,0],[2,0],[-1,0],[2,-1],[-1,2]], '32': [[0,0],[-2,0],[1,0],[-2,1],[1,-2]],
  '30': [[0,0],[1,0],[-2,0],[1,2],[-2,-1]], '03': [[0,0],[-1,0],[2,0],[-1,-2],[2,1]],
};
export function candidates(p: Piece, turn: Turn): Piece[] {
  const r = (p.r+(turn==='cw'?1:3))%4;
  const offsets: XY[] = p.kind==='O' ? [[0,0]] : (p.kind==='I'?I:JLSTZ)[`${p.r}${r}`];
  return offsets.map(([dx,dy]) => ({...p,r,x:p.x+dx,y:p.y+dy}));
}
const row = (): Cell[] => Array<Cell>(WIDTH).fill(null);
export const emptyBoard = (): Board => Array.from({length:HEIGHT+HIDDEN},row);

export class Rules {
  private board: Board;
  private active: Piece | null = null;
  private queue: Kind[];
  private held: Kind | null = null;
  private holdUsed = false;
  private gravityTicks = 0;
  private lockTicks = 0;
  private resets = 0;
  private rotation: number | null = null;
  constructor(setup: Setup) {
    this.board = setup.board.map(r => [...r]); this.queue = [...setup.queue];
    this.spawn(setup.first);
  }
  private spawn(kind: Kind | undefined) {
    const p: Piece | null = kind ? {kind,x:4,y:0,r:0} : null;
    this.active = p && this.fits(p) ? p : null;
    this.gravityTicks = this.lockTicks = this.resets = 0; this.rotation = null;
  }
  private blocked(x:number,y:number) {
    return x<0 || x>=WIDTH || y< -HIDDEN || y>=HEIGHT || this.board[y+HIDDEN][x]!==null;
  }
  fits(p: Piece) { return cells(p).every(([x,y]) => !this.blocked(x,y)); }
  private below(p: Piece) { return {...p,y:p.y+1}; }
  private ghost(p: Piece) {
    while (this.fits(this.below(p))) p = this.below(p);
    return p;
  }
  private slide(dx:number,dy:number) {
    if (!this.active) return false;
    const p = {...this.active,x:this.active.x+dx,y:this.active.y+dy};
    if (!this.fits(p)) return false;
    if (dx) this.refreshLock(this.active);
    this.active=p; this.rotation=null;
    return true;
  }
  private refreshLock(before: Piece) {
    if (this.resets<RESET_LIMIT && !this.fits(this.below(before))) {
      this.resets++; this.lockTicks=0;
    }
  }
  act(action: Action): Lock | null {
    const p = this.active;
    if (!p) return null;
    switch(action) {
      case 'left': this.slide(-1,0); break;
      case 'right': this.slide(1,0); break;
      case 'soft': this.slide(0,1); break;
      case 'hard': {
        const q = this.ghost(p);
        if (q.y!==p.y) this.rotation=null;
        this.active=q; return this.lock(q);
      }
      case 'hold': {
        if (!this.holdUsed) {
          const next = this.held ?? this.queue.shift();
          this.held=p.kind; this.holdUsed=true; this.spawn(next);
        }
        break;
      }
      case 'cw': case 'ccw': {
        const options = candidates(p,action);
        const kick = options.findIndex(q => this.fits(q));
        if (kick>=0) {
          this.refreshLock(p); this.active=options[kick]; this.rotation=kick;
        }
        break;
      }
    }
    return null;
  }
  tick(): Lock | null {
    if (!this.active) return null;
    if (++this.gravityTicks>=GRAVITY_TICKS) { this.gravityTicks=0; this.slide(0,1); }
    const p=this.active;
    if (!this.fits(this.below(p)) && ++this.lockTicks>=LOCK_TICKS) return this.lock(p);
    return null;
  }
  private lock(p:Piece): Lock {
    const corners = p.kind==='T' ? [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y]) => this.blocked(p.x+x,p.y+y)) : [];
    const fronts = [p.r,(p.r+1)%4];
    const spin = this.rotation!==null && corners.filter(Boolean).length>=3
      ? (fronts.every(i=>corners[i]) || this.rotation===4 ? 'full' : 'mini') : 'none';
    for (const [x,y] of cells(p)) this.board[y+HIDDEN][x]=p.kind;
    const rows = this.board.flatMap((r,i)=>r.every(Boolean)?[i-HIDDEN]:[]);
    this.board=this.board.filter((_,i)=>!rows.includes(i-HIDDEN));
    this.board.unshift(...rows.map(row));
    const event: Lock = {kind:p.kind,spin,rows,kick:this.rotation,corners};
    this.holdUsed=false; this.spawn(this.queue.shift());
    return event;
  }
  snapshot() {
    return {board:this.board.map(r=>[...r]),active:this.active&&{...this.active},ghost:this.active&&{...this.ghost(this.active)},
      queue:[...this.queue],next:this.queue[0]??null,held:this.held,holdUsed:this.holdUsed,rotation:this.rotation,
      gravityTicks:this.gravityTicks,lockTicks:this.lockTicks,resets:this.resets};
  }
}
