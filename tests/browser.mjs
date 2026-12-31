import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.env.SPIN_LAB_URL ?? 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 }, reducedMotion:'no-preference' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(()=>{Math.random=()=>42/2**32;});
  await page.goto(url);
  const activeAt = (x, y, rgb=[190,118,255]) => page.waitForFunction(([x,y,rgb]) => {
    const canvas = document.querySelector('#arena > canvas');
    const p = canvas.getContext('2d').getImageData(x*32+16,y*32+16,1,1).data;
    return rgb.every((channel,i)=>p[i]===channel);
  }, [x,y,rgb], { timeout: 3000 });
  const result = text => page.waitForFunction(text => document.querySelector('#result').textContent.includes(text), text, { timeout: 3000 });
  const shot = () => page.locator('#arena > canvas').evaluate(c => c.toDataURL());
  await activeAt(5,0);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'arena');
  const initial = await shot();
  await page.keyboard.press('ArrowLeft');
  await activeAt(2,0); // left end of the T shifted exactly one column from x=3
  const flat = await shot();
  await page.keyboard.press('x');
  await page.waitForTimeout(50);
  assert.equal(await shot(), flat, 'X is unbound');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.down('ArrowDown');
  await activeAt(3,18);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await result('Pass — Full T-Spin · Double');
  console.log(`Chromium ${browser.version()} (headless), ${url}: keyboard full Double passed`);
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.press('r');
  await result('In play');
  await activeAt(5,0);
  await page.waitForTimeout(280); // More than the horizontal repeat delay.
  assert.equal(await shot(), initial, 'retry redraws identical board and does not inherit the held arrow');
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await activeAt(2,0);
  await page.keyboard.press('Space');
  await result('Not a pass');
  await page.keyboard.press('r');
  await result('In play');
  await activeAt(5,0);
  assert.equal(await shot(), initial);
  console.log('Finish It: retry after pass and failure restored the initial Canvas; held arrow did not carry across retry.');

  const key = name => page.keyboard.press(name);
  const click = id => page.locator(`#${id}`).click();
  const focus = id => page.waitForFunction(id => document.activeElement.id===id,id,{timeout:3000});
  const nextIs = name => page.waitForFunction(name => document.querySelector('#next').getAttribute('aria-label')===`Next: ${name}`,name,{timeout:3000});
  const square = [246,214,108];
  await key('Escape');
  await focus('resume');
  await page.keyboard.down('ArrowUp'); // Wrap to Modes; it must not rotate on return to play.
  await focus('menuModes');
  await key('Enter');
  await focus('chooseFinish');
  await key('ArrowDown');
  await focus('chooseBuild');
  await key('Enter');
  await nextIs('T');
  await activeAt(5,0,square);
  await page.keyboard.up('ArrowUp');
  await focus('arena');
  assert.equal(await page.locator('#modeTitle').textContent(),'Build It');
  const original = await shot();
  assert.equal(await page.locator('#hints').isVisible(),false);

  async function queueDouble(mirror,find=false) {
    const wall=mirror!==find?9:0;
    const horizontal=mirror?'ArrowRight':'ArrowLeft', turn=mirror?'z':'ArrowUp';
    for(let i=0;i<4;i++)await key(wall===9?'ArrowRight':'ArrowLeft');
    await activeAt(wall,0,square);
    await key('Space');
    await activeAt(wall,19,square); // Committed setup, not the ghost.
    await activeAt(5,0);
    await nextIs('none');
    await result('In play');
    if(find)assert.equal(await page.locator('#firstPlacement').isVisible(),false);
    await key(horizontal);
    if(mirror)await key(horizontal);
    await key(turn);
    await page.keyboard.down('ArrowDown');
    await activeAt(mirror?6:3,18);
    await page.keyboard.up('ArrowDown');
    await key(turn);
    await key('Space');
    await result('Pass — Full T-Spin · Double');
  }
  await queueDouble(false);
  await click('retry');
  await result('In play');
  await activeAt(5,0,square);
  await nextIs('T');
  assert.equal(await shot(),original);
  await click('hint');
  await result('Paused');
  assert.match(await page.locator('#hintText').textContent(),/^Area:.*left/);
  assert.equal(await page.locator('#demo').isVisible(),false);
  await key('Enter');
  assert.match(await page.locator('#hintText').textContent(),/^Placement:.*1–2/);
  assert.equal(await page.locator('#demo').isVisible(),false);
  await key('Enter');
  assert.equal(await page.locator('#demoBoard').isVisible(),true);
  const demoStart=await page.locator('#demoBoard').evaluate(c=>c.toDataURL());
  for(let i=2;i<=5;i++){
    await key('Enter');
    assert.match(await page.locator('#demoStep').textContent(),new RegExp(`^${i} / 5`));
  }
  assert.notEqual(await page.locator('#demoBoard').evaluate(c=>c.toDataURL()),demoStart);
  assert.equal(await shot(),original,'the stepwise demo must not advance or alter the live board');
  if(process.env.SPIN_LAB_SCREENSHOT)await page.screenshot({path:process.env.SPIN_LAB_SCREENSHOT,fullPage:true});
  await key('r');
  await result('In play');
  await activeAt(5,0,square);
  await nextIs('T');
  assert.equal(await shot(),original);
  assert.equal(await page.locator('#hints').isVisible(),false);
  await click('hint');
  assert.match(await page.locator('#hintText').textContent(),/^Area:/);
  assert.equal(await page.locator('#demo').isVisible(),false);
  await click('leaveHints');
  await key('Space');
  await nextIs('none');
  await result('In play');
  await key('Space');
  await result('Queue exhausted');
  await click('advance');
  await result('In play');
  await activeAt(5,0,square);
  assert.match(await page.locator('#variant').textContent(),/Pocket 2 of 2/);
  assert.notEqual(await shot(),original);
  await queueDouble(true);
  await click('modes');
  await click('chooseFinish');
  await activeAt(5,0);
  assert.equal(await shot(),initial);
  console.log('Build It: both pockets cleared without hints, separate five-step demo, hint reset, exhaustion, and return to Finish It passed.');

  await click('modes'); await click('chooseFind');
  await activeAt(5,0,square);
  assert.equal(await page.locator('#hint').isVisible(),false);
  assert.equal(await page.locator('#firstPlacement').isVisible(),false);
  const findStart=await shot();
  await queueDouble(false,true);
  assert.match(await page.locator('#firstPlacement').textContent(),/^First placement: O.*\(9, 20\)/);
  await click('retry'); await result('In play'); await activeAt(5,0,square);
  assert.equal(await shot(),findStart);
  assert.equal(await page.locator('#firstPlacement').isVisible(),false);
  await key('Space'); await nextIs('none'); await key('Space'); await result('Queue exhausted');
  assert.match(await page.locator('#firstPlacement').textContent(),/^First placement: O.*\(5, /);
  await click('advance'); await result('In play'); await activeAt(5,0,square);
  assert.match(await page.locator('#variant').textContent(),/Stack 2 of 2/);
  assert.notEqual(await shot(),findStart);
  await queueDouble(true,true);
  console.log('Find It: both real solutions, separate first-placement feedback, exhaustion, retry and next stack passed.');

  await click('modes'); await click('chooseWell');
  await activeAt(5,0,square); await nextIs('I');
  const wellStart=await shot();
  const right=async n=>{for(let i=0;i<n;i++)await key('ArrowRight');};
  await right(4); await key('Space'); await nextIs('O');
  await result('In play');
  assert.equal(await page.locator('#firstPlacement').isVisible(),false);
  assert.equal(await page.locator('#hint').isVisible(),false);
  await key('Space'); await nextIs('none'); await result('In play');
  await key('Space'); await result('Placement 1 (O) blocked the right well');
  await click('retry'); await result('In play'); await activeAt(5,0,square); await nextIs('I');
  assert.equal(await shot(),wellStart);
  await right(1); await key('Space'); await nextIs('O');
  await key('Space'); await nextIs('none'); await key('Space'); await result('Placement 1 (O) buried 1 new cell');
  await key('r'); await result('In play'); await nextIs('I');
  await right(3); await key('Space'); await nextIs('O');
  await key('ArrowUp'); await right(1); await key('Space'); await nextIs('none');
  await key('Space'); await result('Pass — Right well open to the floor');
  console.log('Keep the Well Open: no mid-attempt coaching, two distinct failure reasons, exact retry and legal success passed.');

  const waitText = (id,text) => page.waitForFunction(([id,text])=>document.getElementById(id).textContent.includes(text),[id,text],{timeout:3000});
  const motionIs = expected => page.waitForFunction(expected=>{
    const reduced=document.documentElement.dataset.motion==='reduced';
    return reduced===expected && (getComputedStyle(document.querySelector('#aurora'),'::before').animationName==='none')===expected;
  },expected,{timeout:3000});
  const rippleRunning = () => page.locator('#ripple').evaluate(e=>e.getAnimations().some(a=>a.playState==='running'));
  await motionIs(false);
  await click('modes'); await click('chooseEmpty');
  await activeAt(6,0,[88,223,242]); await nextIs('O');
  const emptyStart=await shot();
  await waitText('runMetrics','Queue 9844 · Doubles: 0 · Buried cells: 0 · Peak height: 0');
  for(const [delta,nextKind,rotate] of [[-3,'J'],[4,'L'],[-3,'S'],[2,'Z'],[1,'T',true],[-3,'L']]){
    if(rotate)await key('ArrowUp');
    for(let i=0;i<Math.abs(delta);i++)await key(delta<0?'ArrowLeft':'ArrowRight');
    await key('Space'); await nextIs(nextKind);
  }
  await key('ArrowLeft'); await key('ArrowUp'); await page.keyboard.down('ArrowDown');
  await activeAt(3,18); await page.keyboard.up('ArrowDown');
  await key('ArrowUp'); await key('Space'); await result('Full T-Spin · Double — keep playing');
  assert.equal(await rippleRunning(),true);
  await page.keyboard.down('ArrowLeft'); await activeAt(2,0,[255,169,92]);
  await activeAt(0,0,[255,169,92]); await page.keyboard.up('ArrowLeft');
  assert.equal(await rippleRunning(),true,'the next piece must respond and repeat before the reaction ends');
  await activeAt(5,19,[105,214,150]); // An S cell left by the clear, not an empty reset.
  await waitText('runMetrics','Doubles: 1 · Buried cells: 1 · Peak height: 4');
  if(process.env.SPIN_LAB_MOTION_SCREENSHOTS)await page.screenshot({path:`${process.env.SPIN_LAB_MOTION_SCREENSHOTS}-full.png`});
  const cleared=await shot();
  await key('Space'); await result('In play'); assert.notEqual(await shot(),cleared);
  await click('retry'); await activeAt(6,0,[88,223,242]); await nextIs('O');
  await waitText('runMetrics','Queue 9844 · Doubles: 0 · Buried cells: 0 · Peak height: 0');
  await waitText('lastRun','Restarted, queue 9844) — Doubles: 1');
  assert.equal(await shot(),emptyStart);
  await key('c'); await nextIs('J'); await activeAt(5,0,square); await key('Space');
  await waitText('runMetrics','Peak height: 2');
  await click('advance');
  await waitText('runMetrics','Queue 42 · Doubles: 0 · Buried cells: 0 · Peak height: 0');
  await waitText('lastRun','New queue, queue 9844)');
  assert.notEqual(await shot(),emptyStart);
  assert.equal(await page.locator('#hold').evaluate(canvas=>canvas.getContext('2d').getImageData(0,0,96,56).data.some(Boolean)),false);
  console.log('Empty Board: real Double, continued stack and repeat during ripple, Hold, same and new queue restarts passed.');

  await page.emulateMedia({reducedMotion:'reduce'}); await page.reload();
  await motionIs(true);
  assert.equal(await page.locator('#motion').getAttribute('aria-pressed'),'true');
  await activeAt(5,17,[135,150,171]); // Pocket lip remains opaque and crisp.
  const ghostPixel=await page.locator('#arena > canvas').evaluate(c=>
    [...c.getContext('2d').getImageData(4*32+4,16*32+16,1,1).data]);
  assert.deepEqual(ghostPixel,[190,118,255,255]);
  await key('ArrowLeft'); await key('ArrowUp'); await page.keyboard.down('ArrowDown');
  await activeAt(3,18); await page.keyboard.up('ArrowDown');
  await key('ArrowUp'); await key('Space'); await result('Pass — Full T-Spin · Double');
  assert.equal(await rippleRunning(),false);
  if(process.env.SPIN_LAB_MOTION_SCREENSHOTS)await page.screenshot({path:`${process.env.SPIN_LAB_MOTION_SCREENSHOTS}-reduced.png`});
  await page.emulateMedia({reducedMotion:'no-preference'}); await motionIs(false);
  await click('motion'); await motionIs(true);
  await key('r'); await result('In play'); await activeAt(5,0);
  await key('ArrowLeft'); await activeAt(2,0);
  await click('motion'); await motionIs(false);
  console.log('Backdrop: OS preference and manual reduction, readable pocket/ghost, static clear feedback and retry passed.');

  const padPage=await browser.newPage();
  padPage.on('pageerror',error=>errors.push(error.message));
  await padPage.addInitScript(()=>{
    const buttons=Array.from({length:16},()=>({pressed:false}));
    Object.defineProperty(navigator,'getGamepads',{value:()=>[{index:0,connected:true,id:'Simulated standard gamepad',mapping:'standard',buttons}]});
    window.setTestPad=(n,pressed)=>{buttons[n].pressed=pressed;};
  });
  await padPage.goto(url);
  await padPage.waitForFunction(()=>document.querySelector('#padStatus').textContent.includes('Simulated standard gamepad'));
  const pad = n => padPage.evaluate(async n => {
    const settle=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    window.setTestPad(n,true);await settle();window.setTestPad(n,false);await settle();
  },n);
  const padFocus = id => padPage.waitForFunction(id => document.activeElement.id===id,id,{timeout:3000});
  await pad(12); // D-pad Up still hard drops in play.
  await padPage.waitForFunction(()=>document.querySelector('#result').textContent.includes('Not a pass'));
  await pad(9); await padFocus('menuRetry'); await pad(0); await padFocus('arena');
  await pad(9); await padFocus('resume'); await pad(12); await padFocus('menuModes');
  await pad(0); await padFocus('chooseFinish'); await pad(13); await padFocus('chooseBuild');
  await pad(0); await padFocus('arena');
  await padPage.waitForFunction(()=>document.querySelector('#result').textContent==='In play' && document.querySelector('#next').getAttribute('aria-label')==='Next: T');
  await pad(9); await pad(12); await padFocus('menuAdvance'); await pad(0); await padFocus('arena');
  assert.match(await padPage.locator('#variant').textContent(),/Pocket 2 of 2/);
  assert.deepEqual(errors, []);
  console.log('Simulated standard gamepad: hard drop, pause/retry, mode choice and next pocket passed; zero page errors.');
} finally {
  await browser.close();
}
