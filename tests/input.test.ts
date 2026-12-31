import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Input, DAS, ARR, padButtons, keyboard } from '../src/input.ts';

test('Up rotates clockwise, X is unbound, and controller Up still hard drops', () => {
  assert.equal(keyboard.ArrowUp,'cw');
  assert.equal(keyboard.KeyX,undefined);
  assert.equal(keyboard.KeyZ,'ccw');
  assert.equal(keyboard.Space,'hard');
  assert.equal(padButtons[12],'hard');
});

test('keyboard and gamepad share tap and repeat ticks', () => {
  for(const [source,action] of [['key:ArrowLeft',keyboard.ArrowLeft],['pad:14',padButtons[14]]] as const) {
    const input = new Input();
    input.press(source,action); assert.deepEqual(input.read(),['left']);
    for(let i=1;i<DAS;i++) assert.deepEqual(input.read(),[]);
    assert.deepEqual(input.read(),['left']);
    for(let i=1;i<ARR;i++) assert.deepEqual(input.read(),[]);
    assert.deepEqual(input.read(),['left']);
    input.release(source); assert.deepEqual(input.read(),[]);
    input.press(source,action); input.release(source);
    assert.deepEqual(input.read(),['left']); assert.deepEqual(input.read(),[]);
  }
});

test('rotate, hard drop, and Hold are one-shot; reset requires release', () => {
  const i = new Input();
  for(const index of [0,12,5]) i.press(`pad:${index}`,padButtons[index]);
  assert.deepEqual(i.read(),['cw','hard','hold']);
  for(let t=0;t<40;t++) assert.deepEqual(i.read(),[]);
  i.press('key:ArrowLeft','left'); i.reset();
  i.press('key:ArrowLeft','left'); i.press('pad:0','cw');
  assert.deepEqual(i.read(),[]);
  i.release('key:ArrowLeft'); i.release('pad:0');
  i.press('key:ArrowLeft','left'); i.press('pad:0','cw');
  assert.deepEqual(i.read(),['left','cw']);
});

test('disconnect clears pad only; focus reset discards queued and held input', () => {
  const i = new Input();
  i.press('pad:13','soft'); i.press('key:ArrowRight','right');
  i.forget('pad:'); assert.deepEqual(i.read(),['right']);
  i.reset(); i.forget('key:'); assert.deepEqual(i.read(),[]);
  i.press('key:ArrowRight','right'); assert.deepEqual(i.read(),['right']);
});
