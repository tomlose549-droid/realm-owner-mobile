const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const fs=require('node:fs');
const {withMapAccess}=require('./progression-fixture.cjs');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/mobile-workbench');
const items=['1号亮片','1号亮片','2号亮片','3号亮片','4号亮片-中体型吸引','5号假饵']
  .map((name,i)=>({id:String(i+1),name,quantity:5,x:i%5,y:Math.floor(i/5)}));
const box=['6号鱼线','2号渔轮-常规级'].map((name,i)=>({id:String(i+7),name,x:2*i,y:0}));
const seed=withMapAccess({version:1,items,storage:{version:1,coins:129,boxes:[{unlocked:true,items:box}]}});

async function exercise(browser,url){
  const portrait={width:390,height:844},landscape={width:844,height:390};
  const p=await browser.newPage({viewport:portrait,isMobile:true,hasTouch:true});
  p.setDefaultTimeout(30000);
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await p.addInitScript(saved=>{
    if(!localStorage.getItem('realm-owner-mobile-save-slots-v1'))localStorage.setItem('realm-owner-mobile-inventory-v1',JSON.stringify(saved));
    const play=HTMLMediaElement.prototype.play;
    window.music=new Set();
    HTMLMediaElement.prototype.play=function(){
      if(this.src.includes('lowkey-lofi.mp3'))music.add(this);
      return play.call(this);
    };
  },seed);
  const cdp=await p.context().newCDPSession(p);
  const loc=s=>p.locator(s),tap=s=>loc(s).tap(),state=()=>p.evaluate(()=>lakeside.getState());
  const shot=name=>p.screenshot({path:path.join(out,name+'.png')});
  const bench=async()=>{
    await loc('#workbench').waitFor();
    await p.waitForFunction(()=>[...document.querySelectorAll('.wb-item img')].every(img=>img.naturalWidth));
    assert.equal(await p.evaluate(()=>visualViewport.scale),1);
  };
  async function center(s){
    const {x,y,width,height}=await loc(s).first().boundingBox();
    return {x:x+width/2,y:y+height/2};
  }
  async function drag(s,dest){
    const a=await center(s),b=typeof dest==='string'?await center(dest):dest;
    const dispatch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await dispatch('touchStart',[a]);
    for(let i=1;i<=12;i++)await dispatch('touchMove',[{x:a.x+(b.x-a.x)*i/12,y:a.y+(b.y-a.y)*i/12}]);
    await dispatch('touchEnd',[]);
  }
  const done=()=>loc('#workbench').waitFor({state:'detached'});
  const equip=async id=>{await tap('[data-equipment-id="'+id+'"] .refit-equip');await bench();};
  await p.goto(url);
  await p.waitForFunction(()=>window.worldMap?.getState().ready);
  const cave='#world-sac-actun-point';
  await tap(cave);
  assert.match(await loc('#world-entry-fee').textContent(),/116 金币/);
  await tap(cave);await bench();
  assert.equal(await loc('.wb-item').count(),5);
  await shot('lures');
  await drag('.wb-item','#wb-title');
  assert.equal(await loc('.wb-item:disabled').count(),0);
  await drag('.wb-item','.wb-target');
  assert.equal(await loc('.wb-item:disabled').count(),1);
  await tap('.wb-cancel');await done();
  assert.equal((await state()).storage.coins,129);
  await tap(cave);await bench();
  await loc('.wb-item').first().tap();await tap('.wb-target');
  assert.equal(await loc('.wb-item:disabled').count(),1);
  await p.setViewportSize(landscape);await shot('lures-landscape');
  for(let i=0;i<4;i++)await drag('.wb-item:enabled','.wb-target');
  await done();await p.waitForFunction(()=>lakeside.getState().screen==='lake');
  assert.equal((await state()).storage.coins,13);
  assert.ok((await state()).inventory.items.every(i=>i.quantity===5));
  await loc('#mobile-action').waitFor({state:'visible'});
  const beforeRefit=(await state()).storage;
  await tap('#shop-toggle');await tap('#shop-refit-tab');await equip(7);
  await drag('.wb-item','.wb-target');await shot('line-landscape');
  await tap('.wb-cancel');await done();
  assert.deepEqual((await state()).storage,beforeRefit);
  await p.setViewportSize(portrait);await equip(7);
  await drag('.wb-item','.wb-target');await shot('line');
  const rect=await loc('.wb-stage').boundingBox();
  const onRod=(x,y)=>({x:rect.x+rect.width*y/360,y:rect.y+rect.height*(1-x/1100)});
  await drag('.wb-end',onRod(597,170));
  assert.match(await loc('.wb-progress').innerText(),/2\s*\/\s*6/);
  await shot('thread');
  await p.setViewportSize(landscape);
  await loc('#workbench:not(.wb-upright)').waitFor();
  const horizontal=await loc('.wb-stage').boundingBox();
  await drag('.wb-end',{x:horizontal.x+horizontal.width*.95,y:horizontal.y+horizontal.height*.42});
  await done();
  assert.equal((await state()).storage.equipment.line.name,'6号鱼线');
  await tap('#refit-slot-reel');await equip(8);await p.setViewportSize(portrait);
  await loc('#workbench.wb-upright').waitFor();
  await shot('reel');await drag('.wb-item','.wb-target');await done();
  assert.equal((await state()).storage.equipment.reel.name,'2号渔轮-常规级');
  await tap('#shop-close');await p.waitForFunction(()=>!lakeside.getState().paused);
  for(let n=1;n<=3;n++){
    await tap('#mobile-action');
    await p.waitForFunction(n=>lakeside.getState().fishing.rods.length===n&&lakeside.getState().fishing.state==='waiting',n);
  }
  const playing=await state();
  assert.equal(playing.inventory.items.find(i=>i.name==='5号假饵').quantity,4);
  assert.ok(playing.fishing.rods.every(r=>r.lure==='5号假饵'));
  await p.waitForFunction(()=>[...music][0]?.currentTime>.2);
  assert.ok(await p.evaluate(()=>music.size===1&&[...music][0].loop&&![...music][0].paused));
  await p.reload();await p.waitForFunction(()=>window.worldMap?.getState().ready);
  assert.match(await loc('#world-coins').textContent(),/^13 金币$/);
  await tap(cave);await tap(cave);
  await p.waitForFunction(()=>document.querySelector('#world-status').textContent.includes('金币不足'));
  assert.equal(await loc('#workbench').count(),0);
  assert.equal((await state()).storage.equipment.reel.name,'2号渔轮-常规级');
  assert.deepEqual(errors,[]);
  console.log('Passed touch, rotation, entry fee, equipment, music, three casts, saved progress');
}

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const server=spawn(process.execPath,['server.cjs'],{cwd:root,env:{...process.env,PORT:'15739'},windowsHide:true});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
    await exercise(browser,'http://127.0.0.1:15739/');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
