const { chromium } = require('playwright');
(async()=>{
 const browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:1440,height:810},deviceScaleFactor:1});
 const logs=[];
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning') logs.push(m.type()+': '+m.text());});
 page.on('pageerror',e=>logs.push('PAGEERROR: '+e.message));
 const t0=Date.now();
 await page.goto('http://127.0.0.1:3000/index.html',{waitUntil:'load'});
 await page.waitForFunction(()=>document.getElementById('loader').classList.contains('done'),null,{timeout:9000});
 console.log('loader done after ms',Date.now()-t0);
 await page.waitForTimeout(700);
 console.log('debug init',JSON.stringify(await page.evaluate(()=>window.KavoraScene.getDebug())));
 await page.screenshot({path:'work/shots/d-m1.png'});
 const info=await page.evaluate(()=>{
   const s=document.getElementById('scene');
   return {H:s.offsetHeight, vh:innerHeight, scrollW:document.documentElement.scrollWidth, clientW:document.documentElement.clientWidth, bodyH:document.body.scrollHeight, header:document.getElementById('siteHeader').getBoundingClientRect().height};
 });
 console.log('info',JSON.stringify(info));
 // moments
 const moments=await page.evaluate(()=>window.KAVORA_FRAMES.moments);
 for(const m of moments){
   const S=(m.start+m.end)/2;
   await page.evaluate((S)=>{const s=document.getElementById('scene'); const max=s.offsetHeight-innerHeight; window.scrollTo(0,S/8.9*max);},S);
   await page.waitForTimeout(1500);
   const d=await page.evaluate(()=>window.KavoraScene.getDebug());
   console.log('moment',m.id,'S',S,'frame',d.fDraw.toFixed(2),'s2',d.s2.toFixed(3),'rest',d.restMode,d.restTarget,'cached',d.cached,'decoded',d.decoded,'layout',JSON.stringify(d.layout));
   await page.screenshot({path:`work/shots/d-m${m.id}.png`});
 }
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
 await page.waitForTimeout(1300);
 await page.screenshot({path:'work/shots/d-full.png',fullPage:true});
 console.log('LOGS',JSON.stringify(logs,null,1));
 await browser.close();
})();
