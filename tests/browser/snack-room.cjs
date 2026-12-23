'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

async function run(){
  const {PlayerStorage}=await import('../../storage-rules.js');
  const model=new PlayerStorage();
  assert.ok(model.redeemCode('67电竞不成').ok);
  for(const name of ['桶装乐事','袋装乐事'])assert.ok(model.addFish(name).ok);
  const port=15748;
  const server=spawn(process.execPath,['server.cjs'],{cwd:require('node:path').resolve(__dirname,'../..'),env:{...process.env,PORT:String(port)},windowsHide:true});
  let browser,page;
  try{
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Could not start test server');})]);
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
    page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const touch=await page.context().newCDPSession(page);
    page.setDefaultTimeout(35000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
    await page.addInitScript(saved=>{
      localStorage.setItem('realm-owner-mobile-inventory-v1',JSON.stringify(saved));
      localStorage.setItem('realm-owner-mobile-render-settings-v1',JSON.stringify({quality:'low'}));
    },model.serialize());
    await page.goto('http://127.0.0.1:'+port+'/');
    await page.waitForFunction(()=>window.worldMap?.getState().ready);
    assert.equal(await page.locator('[data-map-id="snack-room"]').count(),0);
    await page.tap('#world-warehouse');
    const hold=async(selector,move=false)=>{
      const card=page.locator(selector+' [data-item-kind="token"]');
      await card.scrollIntoViewIfNeeded();
      const rect=await card.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      if(move)await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+18,y}]});
      await page.waitForTimeout(1050);
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    const opened=()=>page.waitForFunction(()=>window.lakeside?.getState().scene==='snack-room');
    await page.tap('#warehouse-sale');
    await hold('#warehouse-grid');
    assert.ok(await page.isVisible('#warehouse-dialog'));
    await page.tap('#warehouse-sale');
    await hold('#warehouse-grid',true);
    assert.ok(await page.isVisible('#warehouse-dialog'));
    await hold('#warehouse-grid');
    await opened();
    await page.waitForFunction(()=>window.lakeside.getState().screen==='lake');
    const current=()=>page.evaluate(()=>window.lakeside.getState());
    const tier=async quality=>{
      await page.evaluate(q=>window.lakeside.setQuality(q),quality);
      const state=await current();
      assert.equal(state.quality,quality);
      assert.equal(state.map.backend,quality==='low'?'classic':'realistic');
      assert.equal(state.map.waterMeshes,0);
      assert.equal(state.map.reflectionTargetCount,0);
      assert.equal(state.map.ambientFish,0);
      assert.ok(state.map.pouches>=100&&state.map.tubes>=100);
      assert.equal(await page.isVisible('#welcome'),false);
      if(process.env.SNACK_PREVIEW)await page.screenshot({path:'.qa/snack-'+quality+'.jpg',quality:92});
    };
    await tier('low');
    const swipe=async (from,to)=>{
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:from,y:390}]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:to,y:390}]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    for(let i=0;i<2;i++)await swipe(55,340);
    await page.waitForFunction(()=>Math.abs(window.lakeside.getState().yaw)>1.35);
    await page.tap('#mobile-action');
    assert.equal((await current()).fishing.rods.length,0,'touch cast outside bag rejected');
    for(let i=0;i<2;i++)await swipe(340,55);
    await page.waitForFunction(()=>Math.abs(window.lakeside.getState().yaw)<.02);
    if(process.env.SNACK_PREVIEW)await page.waitForTimeout(2100);
    await tier('medium');
    await tier('high');
    await page.tap('#backpack-toggle');
    await page.waitForFunction(()=>document.querySelectorAll('#inventory-grid [data-item-kind="collectible"][data-image-state="ready"]').length===2);
    assert.ok(await page.locator('#inventory-grid [data-item-kind="collectible"]').evaluateAll(items=>items.every(el=>getComputedStyle(el).backgroundImage.includes('gradient')&&getComputedStyle(el.querySelector('img')).opacity==='1')));
    if(process.env.SNACK_PREVIEW)await page.screenshot({path:'.qa/room-bag.png'});
    await page.tap('#inventory-close');
    await page.waitForFunction(()=>!window.lakeside.getState().paused);
    for(let i=1;i<=3;i++){
      await page.tap('#mobile-action');
      await page.waitForFunction(n=>{
        const f=window.lakeside.getState().fishing;
        return f.rods.length===n&&f.state==='waiting';
      },i);
    }
    if(process.env.SNACK_PREVIEW)await page.screenshot({path:'.qa/room.png'});
    const state=await page.evaluate(()=>window.lakeside.getState());
    assert.equal(state.fishing.rods.length,3);
    assert.equal(state.mapSession.liveMaps,1);
    assert.equal(state.storage.coins,67);
    assert.equal(state.fishing.visuals.waves.poolSize,0);
    await page.evaluate(()=>window.lakeside.setQuality('low'));
    assert.equal((await current()).fishing.rods.length,3);
    await page.tap('#warehouse-toggle');
    await page.waitForSelector('#warehouse-dialog[open]');
    assert.equal(await page.evaluate(()=>window.lakeside.getState().mapSession.liveMaps),0);
    await page.tap('#warehouse-bag [data-item-name="袋装乐事"]');
    await page.tap('#warehouse-grid [data-x="5"][data-y="0"]');
    await page.tap('#warehouse-grid [data-item-kind="token"]');
    await page.tap('#warehouse-bag [data-x="2"][data-y="0"]');
    await page.waitForSelector('#warehouse-bag [data-item-kind="token"]');
    await page.tap('#warehouse-close');
    await page.tap('[data-map-id="summer-pond"]');
    await page.tap('[data-map-id="summer-pond"]');
    await page.waitForFunction(()=>window.lakeside.getState().screen==='lake');
    await page.tap('#backpack-toggle');
    await hold('#inventory-grid');
    await opened();
    await page.waitForFunction(()=>window.lakeside.getState().screen==='lake');
    assert.equal(await page.evaluate(()=>window.lakeside.getState().mapSession.liveMaps),1);
    await page.tap('#warehouse-toggle');
    await page.waitForSelector('#warehouse-bag [data-item-kind="token"]');
    await hold('#warehouse-bag');
    await opened();
    await page.waitForFunction(()=>window.lakeside.getState().screen==='lake');
    const baseline=(await current()).gpu;
    for(const q of ['high','medium','low','high','low']){
      await page.evaluate(q=>window.lakeside.setQuality(q),q);
      assert.equal((await current()).quality,q);
      if(q==='low')assert.deepEqual((await current()).gpu,baseline);
    }
    assert.deepEqual(errors,[]);
    console.log('Token entry, collectible thumbnails, 3 rods and free entry passed');
  }catch(error){
    if(page)console.log(await page.evaluate(()=>[document.querySelector('#world-status')?.textContent,window.lakeside?.getState().scene,document.querySelector('dialog[open]')?.id,document.activeElement.id,window.lakeside?.getState().fishing?.state,window.lakeside?.getState().fishing?.rods?.length]));
    throw error;
  }finally{await browser?.close();server.kill();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
