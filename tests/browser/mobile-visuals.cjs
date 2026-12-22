const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{mapProgress}=require('./progression-fixture.cjs');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/mobile-visuals'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav'};
const server=http.createServer((q,r)=>{try{const f=path.resolve(root,decodeURIComponent(new URL(q.url,'http://localhost').pathname.slice(1))||'index.html');if(path.relative(root,f).startsWith('..'))return r.writeHead(403).end();r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'}).end(fs.readFileSync(f));}catch{r.writeHead(404).end();}});
fs.mkdirSync(out,{recursive:true});
const maps={'summer-pond':['okeechobee',0],'amazon-confluence':['amazon',28],'amazon-flooded-forest':['flooded-forest',43],'sac-actun':['sac-actun',116],'bynoe-harbour':['bynoe',0],'indian-island':['indian-island',0]};
async function review(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-webgl','--ignore-gpu-blocklist']});
 try{
  const p=await browser.newPage({viewport:{width:960,height:540},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  const cdp=await p.context().newCDPSession(p),errors=[],stats=[];
  p.setDefaultTimeout(90000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error'&&!/favicon/.test(m.text()))errors.push(m.text().slice(0,300));});
  p.on('dialog',d=>d.accept());
  await p.addInitScript(progress=>{
   localStorage.setItem('realm-owner-mobile-render-settings-v1',JSON.stringify({quality:'high',maxFps:25,automatic:false}));
   localStorage.setItem('realm-owner-mobile-inventory-v1',JSON.stringify({version:1,items:[],storage:{version:1,coins:1000,quests:{version:1,mainCompleted:0,counts:[0,0],side1Done:false,shop:progress}}}));
  },mapProgress);
  // Test-only entry to exercise the same weather lifecycle at a fixed fishing position.
  await p.route('**/main.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'main.js'),'utf8')
   .replace('window.lakeside={',`window.reviewWeather=async id=>{await map.setWeather(id);showWeather();dismissWelcome();};
    window.rigs=()=>camera.getObjectsByProperty('name','lake-tackle').length;
    window.lakeside={`)}));
  await p.goto('http://127.0.0.1:'+server.address().port+'/');
  await p.waitForFunction(()=>window.worldMap?.getState().ready);
  const state=()=>p.evaluate(()=>lakeside.getState());
  const device=await p.evaluate(()=>{
   const gl=document.createElement('canvas').getContext('webgl2');
   const ext=gl.getExtension('WEBGL_debug_renderer_info');
   return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  });
  let balance=1000;
  for(const [id,[name,fee]] of Object.entries(maps)){
   const marker=p.locator('[data-map-id="'+id+'"]');
   await marker.tap();await marker.tap();await require('./finish-workbench.cjs')(p);
   await p.waitForFunction(id=>window.lakeside?.getState().scene===id&&lakeside.getState().screen==='lake',id);
   balance-=fee;
   assert.equal((await state()).quality,'high',id+' on entry');
   for(const tier of ['high','medium']){
    if(tier==='medium')await p.evaluate(()=>lakeside.setQuality('medium'));
    const s=await state();
    assert.equal(s.quality,tier);assert.equal(s.storage.coins,balance);
    assert.equal(s.map.lakeFilm,true);assert.equal(s.map.ambientFish,tier==='high'?12:6);
    assert.equal(s.map.waterMeshes,1);assert.equal(s.mapSession.liveMaps,1);
    assert.equal(await p.evaluate(()=>rigs()),1);
    if(id==='sac-actun'){
     assert.equal(s.map.treeHeight,42);assert.equal(s.map.treeForm,'banyan');
     assert.equal(s.map.landmarks.includes('submerged-wood'),false);
    }
    for(const weather of ['day','dusk','rain','night']){
     await p.evaluate(w=>reviewWeather(w),weather);
     await p.waitForTimeout(450);
     assert.equal((await state()).map.weather.id,weather);
     await p.screenshot({path:path.join(out,name+'-'+tier+'-'+weather+'.png'),scale:'css'});
     if(weather==='day'&&tier==='high'){
      const style=await p.addStyleTag({content:'body *:not(#scene){visibility:hidden!important} #scene{visibility:visible!important}'});
      await p.waitForTimeout(250);
      const capture=await cdp.send('Page.captureScreenshot',{format:'webp',quality:90,clip:{x:0,y:0,width:960,height:540,scale:1}});
      fs.writeFileSync(path.join(out,name+'-preview.webp'),Buffer.from(capture.data,'base64'));
      await style.evaluate(el=>el.remove());
     }
    }
    await p.waitForTimeout(1000);
    const start=await state(),t0=performance.now();await p.waitForTimeout(3200);
    const end=await state();
    const fps=(end.frames-start.frames)*1000/(performance.now()-t0);
    console.log(id,tier,fps.toFixed(2),errors.slice(0,1));
    assert.ok(end.frames>start.frames);assert.equal(end.storage.coins,balance);
    stats.push({id,tier,fps});
   }
   await p.locator('#mobile-action').tap();
   await p.waitForFunction(()=>lakeside.getState().fishing.rods.length===1);
   const before=await state();
   await p.evaluate(()=>lakeside.setQuality('high'));
   const after=await state();
   assert.equal(after.quality,'high');assert.equal(after.mapSession.created,before.mapSession.created);
   assert.equal(after.fishing.rods[0].id,before.fishing.rods[0].id);
   assert.equal(after.fishing.rods[0].biteAt,before.fishing.rods[0].biteAt);
   assert.equal(after.storage.coins,balance);
   await p.locator('#warehouse-toggle').tap();await p.locator('#warehouse-dialog').waitFor();
   assert.equal((await state()).mapSession.liveMaps,0);assert.equal(await p.evaluate(()=>rigs()),0);
   await p.locator('#warehouse-close').tap();
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({browser:browser.version(),device,stats},null,2));
 }finally{await browser.close();}
}
review().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
