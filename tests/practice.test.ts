import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Practice, buildDemo } from '../src/practice.ts';
import { buildSetup, buildEntry } from '../src/fixtures.ts';
import { candidates, Rules, emptyBoard, HIDDEN, type Action } from '../src/rules.ts';

const play = (p: Practice, actions: Action[]) => actions.forEach(a => p.act(a));

for (const variant of [0,1]) {
  test(`Build ${variant+1}: setup from spawn, first valid kick, real Double and exhaustion`, () => {
    const p = new Practice('build',variant);
    const start = p.snapshot();
    assert.equal(start.active?.kind,'O');
    assert.deepEqual(start.queue,['T']);
    const setup = buildSetup(variant);
    play(p,setup.slice(0,1));
    assert.equal(p.snapshot().active?.x,variant===0?3:5);
    play(p,setup.slice(1));
    assert.equal(p.snapshot().lastLock?.piece.x,variant===0?0:8);
    assert.deepEqual(p.snapshot().active,{kind:'T',x:4,y:0,r:0});
    assert.equal(p.result,null);
    const entry = buildEntry(variant);
    play(p,entry.slice(0,-1));
    const before = p.snapshot();
    const legality = new Rules({board:before.board,first:'T',queue:[]});
    const turn = variant===0?'cw':'ccw';
    const kick = candidates(before.active!,turn).findIndex(piece => legality.fits(piece));
    assert.equal(kick,2);
    play(p,[turn,'hard']);
    assert.equal(p.result?.passed,true);
    assert.deepEqual(p.result?.event?.rows,[18,19]);
    assert.equal(p.result?.event?.kick,kick);
    p.retry(); assert.deepEqual(p.snapshot(),start);
    play(p,['hard','hard']);
    assert.equal(p.result?.reason,'Queue exhausted');
    assert.equal(p.result?.passed,false);
  });
}

test('Build opt-in tiers neither touch the live board nor tick it; demo locks separately', () => {
  const p = new Practice('build');
  const start = p.snapshot();
  for (const tier of [1,2,3]) {
    p.reveal();
    assert.deepEqual(p.snapshot(),{...start,hint:tier});
  }
  for (const variant of [0,1]) {
    const demo = buildDemo(variant);
    assert.equal(demo[2].active?.r,variant===0?1:3);
    assert.deepEqual(demo[3].active,{kind:'T',x:variant===0?4:5,y:18,r:2});
    assert.equal(demo[3].rotation,2);
    assert.equal(demo[4].active,null);
    assert.equal(demo[4].board.flat().filter(Boolean).length,2);
  }
  assert.deepEqual(p.snapshot(),{...start,hint:3});
  p.retry(); assert.deepEqual(p.snapshot(),start);
});

for (const variant of [0,1]) {
  test(`Find stack ${variant+1}: legal solution, exhaustion, independent observation and navigation`, () => {
    const p = new Practice('find',variant), initial=p.snapshot();
    p.reveal(); assert.equal(p.snapshot().hint,0);
    const dir=variant===0?'right':'left';
    play(p,[dir,dir,dir,dir,'hard']);
    const first=p.snapshot().lastLock!;
    assert.deepEqual(first.piece,{kind:'O',x:variant===0?8:0,y:19,r:0});
    assert.equal(p.snapshot().firstPlacement,null);
    assert.equal(p.result,null);
    play(p,[...buildEntry(variant),'hard']);
    assert.equal(p.result?.passed,true);
    assert.deepEqual(p.result?.event?.rows,[18,19]);
    assert.deepEqual(p.snapshot().firstPlacement?.landed,first.landed);
    p.retry(); assert.deepEqual(p.snapshot(),initial);
    play(p,['hard','hard']);
    assert.equal(p.result?.reason,'Queue exhausted');
    assert.equal(p.snapshot().firstPlacement?.piece.x,4);
    p.advance(); assert.notDeepEqual(p.snapshot().board,initial.board);
    assert.equal(p.snapshot().firstPlacement,null);
  });
}

const moves = (action:Action,n:number):Action[] => Array<Action>(n).fill(action);
const wellPasses:Action[][] = [
  ['right','right','hard','cw',...moves('left',5),'hard','hard'],
  ['right','right','right','hard','cw','right','hard','hard'],
];
test('Well: two distinct legal successes are judged only at exhaustion', () => {
  const boards=[];
  for(const trace of wellPasses){
    const p=new Practice('well');
    play(p,trace.slice(0,-1));
    assert.equal(p.snapshot().locks,2);
    assert.equal(p.result,null);
    p.act('hard');
    assert.equal(p.snapshot().locks,3);
    assert.equal(p.result?.passed,true);
    const board=p.snapshot().board;
    assert.ok(board.every(row=>row[9]===null));
    boards.push(board);
  }
  assert.notDeepEqual(boards[0],boards[1]);
});

test('Well: a well obstruction and a burial are separate failures with earliest placement feedback', () => {
  const p=new Practice('well'), start=p.snapshot();
  play(p,[...moves('right',4),'hard']);
  assert.deepEqual(p.snapshot().lastLock?.buried,[]);
  assert.equal(p.result,null);
  play(p,['hard','hard']);
  assert.equal(p.result?.passed,false);
  assert.match(p.result?.reason??'',/^Placement 1 \(O\) blocked the right well/);
  p.retry(); assert.deepEqual(p.snapshot(),start);
  play(p,['right','hard']);
  assert.deepEqual(p.snapshot().lastLock?.buried,[[6,19]]);
  play(p,['hard','hard']);
  assert.equal(p.result?.passed,false);
  assert.match(p.result?.reason??'',/^Placement 1 \(O\) buried 1 new cell$/);
  assert.ok(p.snapshot().board.every(row=>row[9]===null));
});

test('a committed lock reports the cell it buried even when its covering row clears', () => {
  const board=emptyBoard();
  board[18+HIDDEN].fill('stack').fill(null,4,6);
  board[19+HIDDEN][4]='stack';
  const rules=new Rules({board,first:'O',queue:[]});
  const event=rules.act('hard')!;
  assert.deepEqual(event.rows,[18]);
  assert.deepEqual(event.buried,[[5,19]]);
  assert.ok(event.landed.some(([x,y])=>x===5&&y===18));
});
