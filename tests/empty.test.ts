import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_SEED, Practice } from '../src/practice.ts';
import { sevenBag } from '../src/rules.ts';

const zero={doubles:0,buried:0,peak:0};

test('seeded queue is a deterministic sequence of complete 7-bags, including across Hold and refill',()=>{
  const a=sevenBag(EMPTY_SEED), b=sevenBag(EMPTY_SEED), c=sevenBag(42);
  const first=a();
  assert.deepEqual(first,b());
  assert.notDeepEqual(first,c());
  for(let i=0;i<6;i++){
    const bag=a();
    assert.deepEqual(bag,b());
    assert.deepEqual([...bag].sort(),['I','J','L','O','S','T','Z']);
  }
  const stream=sevenBag(EMPTY_SEED), order=[...stream(),...stream()];
  const p=new Practice('empty');
  p.act('hold');p.act('hold');
  assert.equal(p.snapshot().held,order[0]);
  assert.equal(p.snapshot().active?.kind,order[1]);
  for(let i=1;i<=8;i++){
    // Shift some landings away from spawn so the queue can cross the bag boundary.
    for(let j=0;j<3;j++)p.act(i%2?'left':'right');
    assert.equal(p.snapshot().active?.kind,order[i]);
    p.act('hard');
  }
  assert.equal(p.snapshot().active?.kind,order[9]);
});

test('real full Double from empty counts once and the next piece builds on its remains',()=>{
  const p=new Practice('empty');
  for(const [kind,x] of [['I',1],['O',8],['J',1],['L',6],['S',5],['Z',1]] as const){
    assert.equal(p.snapshot().active?.kind,kind);
    if(kind==='S')p.act('cw');
    for(let n=4;n!==x;n+=x>n?1:-1)p.act(x>n?'right':'left');
    p.act('hard');
  }
  assert.deepEqual(p.snapshot().run?.metrics,{doubles:0,buried:1,peak:4});
  p.act('left');p.act('cw');for(let i=0;i<17;i++)p.act('soft');p.act('cw');p.act('hard');
  const cleared=p.snapshot();
  assert.equal(cleared.lastLock?.spin,'full');
  assert.deepEqual(cleared.lastLock?.rows,[18,19]);
  assert.deepEqual(cleared.run?.metrics,{doubles:1,buried:1,peak:4});
  assert.equal(cleared.result,null);
  assert.equal(cleared.active?.kind,'L');
  assert.ok(cleared.board.at(-1)?.some(Boolean));
  p.act('left');p.act('hard');
  assert.equal(p.snapshot().locks,8);
  assert.equal(p.snapshot().run?.metrics.doubles,1);
  assert.notDeepEqual(p.snapshot().board,cleared.board);
  assert.deepEqual(p.snapshot().board.at(-1),cleared.board.at(-1));
});

test('manual same/new queue restarts finalize the old run and clear the field, Hold, timing and metrics',()=>{
  const p=new Practice('empty'), start=p.snapshot();
  p.act('hold');p.act('hard');p.tick();
  const first=p.snapshot();
  p.retry();
  assert.deepEqual({...p.snapshot(),run:start.run},start);
  assert.deepEqual(p.snapshot().run?.metrics,zero);
  assert.deepEqual(p.snapshot().run?.last,{seed:EMPTY_SEED,metrics:first.run?.metrics,reason:'Restarted'});
  p.act('hard');
  const second=p.snapshot();
  p.newQueue(42);
  assert.equal(p.snapshot().run?.seed,42);
  assert.deepEqual(p.snapshot().board,start.board);
  assert.notDeepEqual(p.snapshot().queue,start.queue);
  assert.deepEqual(p.snapshot().run?.metrics,zero);
  assert.deepEqual(p.snapshot().run?.last,{seed:EMPTY_SEED,metrics:second.run?.metrics,reason:'New queue'});
});

test('spawn top-out finalizes once, stops input, and Retry Queue preserves the ended summary',()=>{
  const p=new Practice('empty');
  for(let i=0;i<60&&!p.result;i++)p.act('hard');
  const ended=p.snapshot();
  assert.equal(ended.result?.reason,'Top-out');
  assert.equal(ended.active,null);
  assert.deepEqual(ended.run?.last,{seed:EMPTY_SEED,metrics:ended.run?.metrics,reason:'Top-out'});
  assert.ok(ended.run!.metrics.peak>=20);
  p.act('hold');p.tick();assert.deepEqual(p.snapshot(),ended);
  p.retry();assert.deepEqual(p.snapshot().run?.metrics,zero);assert.deepEqual(p.snapshot().run?.last,ended.run?.last);
  assert.ok(p.snapshot().board.flat().every(cell=>cell===null));
});
