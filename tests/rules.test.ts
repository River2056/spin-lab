import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rules, emptyBoard, HEIGHT, LOCK_TICKS, RESET_LIMIT, candidates } from '../src/rules.ts';
import { Practice, score, fixture } from '../src/practice.ts';

function entry(p: Practice) {
  p.act('left'); p.act('cw');
  for (let i = 0; i < 18; i++) p.act('soft');
}

test('legal spawn trace takes first legal kick and clears exact pre-clear rows', () => {
  const p = new Practice();
  assert.deepEqual(p.snapshot().active, { kind:'T', x:4, y:0, r:0 });
  entry(p);
  const q = p.snapshot().active!;
  assert.deepEqual(q, { kind:'T', x:3, y:17, r:1 });
  const rules = new Rules(fixture());
  assert.deepEqual(candidates(q,'cw').map(({x,y}) => [x,y]), [[3,17],[4,17],[4,18],[3,15],[4,15]]);
  assert.deepEqual(candidates(q,'cw').map(q => rules.fits(q)), [false,false,true,true,true]);
  p.act('cw');
  assert.deepEqual(p.snapshot().active, { kind:'T', x:4, y:18, r:2 });
  assert.equal(p.snapshot().rotation, 2);
  p.act('hard');
  assert.equal(p.result?.passed,true);
  const {kind,spin,rows,kick,corners} = p.result!.event!;
  assert.deepEqual({kind,spin,rows,kick,corners},{kind:'T',spin:'full',rows:[18,19],kick:2,corners:[false,true,true,true]});
});

test('real ordinary Double and Mini are rejected, even a two-row Mini event', () => {
  const board = emptyBoard();
  for (const row of board.slice(-2)) row.fill('stack').fill(null,4,6);
  const r = new Rules({board, queue:['O'], first:'O'});
  const ordinary = r.act('hard')!;
  assert.deepEqual(ordinary.rows,[18,19]); assert.equal(ordinary.spin,'none');
  assert.equal(score(ordinary).passed,false);
  const miniBoard = emptyBoard();
  for (const [x,y] of [[5,17],[3,19],[5,19]]) miniBoard[y+2][x] = 'stack';
  const mini = new Rules({board:miniBoard,queue:['O'],first:'T'});
  mini.act('ccw'); // Enter left-facing; a flat T cannot descend past the upper-right corner.
  for (let i=0; i<18; i++) mini.act('soft');
  assert.deepEqual(mini.snapshot().active,{kind:'T',x:4,y:18,r:3});
  mini.act('cw');
  assert.deepEqual(mini.snapshot().active,{kind:'T',x:4,y:18,r:0});
  assert.equal(mini.snapshot().rotation,0);
  const event = mini.act('hard')!;
  assert.equal(event.spin,'mini'); assert.deepEqual(event.corners,[false,true,true,true]);
  assert.equal(score(event).passed,false);
  assert.equal(score({...event, rows:[18,19]}).passed,false);
  assert.equal(score({...event, spin:'full',rows:[19]}).passed,false);
});

test('retry restores exact board, active piece, queue, Hold, result and timers', () => {
  const p = new Practice(); const initial = p.snapshot();
  p.tick(); p.act('hold'); p.act('hold');
  assert.equal(p.snapshot().active?.kind,'I'); assert.equal(p.snapshot().held,'T');
  assert.equal(p.snapshot().next,'O'); assert.equal(p.snapshot().holdUsed,true);
  p.act('hard'); assert.equal(p.result?.passed,false);
  p.retry(); assert.deepEqual(p.snapshot(),initial);
  entry(p); p.act('cw'); p.act('hard'); assert.equal(p.result?.passed,true);
  p.retry(); assert.deepEqual(p.snapshot(),initial);
});

test('ghost, gravity, and bounded lock delay are tick driven', () => {
  const r = new Rules({board:emptyBoard(),first:'T',queue:['O']});
  assert.equal(r.snapshot().ghost?.y,HEIGHT-1);
  for(let i=0;i<59;i++) assert.equal(r.tick(),null);
  assert.equal(r.snapshot().active?.y,0);
  r.tick(); assert.equal(r.snapshot().active?.y,1);
  for(let i=0;i<HEIGHT-1;i++) r.act('soft');
  for(let i=0;i<RESET_LIMIT;i++) {
    assert.equal(r.tick(),null);
    r.act(i%2?'right':'left'); assert.equal(r.snapshot().lockTicks,0);
  }
  for(let i=0;i<LOCK_TICKS-1;i++) assert.equal(r.tick(),null);
  r.act('right'); assert.equal(r.snapshot().lockTicks,LOCK_TICKS-1);
  assert.equal(r.tick()?.spin,'none');
});

test('grounded locking also passes without hard drop', () => {
  const p = new Practice(); entry(p); p.act('cw');
  for(let i=0;i<LOCK_TICKS-1;i++) p.tick();
  assert.equal(p.result,null);
  p.tick(); assert.equal(p.result?.passed,true);
});
