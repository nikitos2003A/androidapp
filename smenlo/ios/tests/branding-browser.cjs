const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {create}=require('./next-harness.cjs');
function rgb(hex){return (hex.match(/[a-f\d]{2}/gi)||[]).map(h=>parseInt(h,16));}
function ratio(a,b){const l=c=>c.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,v,i)=>s+[.2126,.7152,.0722][i]*v,0)+.05;return Math.max(l(a),l(b))/Math.min(l(a),l(b));}
(async()=>{
 const {browser,page,origin,calls,errors}=await create();
 const viewport=page.viewportSize();
 const click=async n=>page.getByText(n,{exact:true}).first().click();
 const view=async dark=>{
  const wanted=dark?{bg:'#171B21',accent:'#F4B74A'}:{bg:'#F3F0E7',accent:'#235448'};
  const a=await page.evaluate(()=>{
   const app=document.querySelector('.app'),cs=getComputedStyle(app),g=getComputedStyle(document.documentElement);
   const get=k=>cs.getPropertyValue(k).trim().toUpperCase();
   const selected=document.querySelector('.card.blue');
   const hero=document.querySelector('.hero');
   const nav=document.querySelector('nav').getBoundingClientRect();
   const width=document.documentElement.clientWidth;
   const bad=[...document.querySelectorAll('main,header,.grid .card,.hero,nav,nav button,article,article input,.week button')].filter(e=>{
    const r=e.getBoundingClientRect();return r.width>0&&(r.left<-.75||r.right>width+.75);
   }).map(e=>[e.tagName,e.className]);
   return {
    active:app.classList.contains('dark'),bg:get('--bg'),accent:get('--accent'),on:get('--on-brand'),
    muted:get('--muted'),paper:get('--paper'),actual:cs.backgroundColor,html:g.backgroundColor,
    c:selected?getComputedStyle(selected).color:null,cs:selected?getComputedStyle(selected).backgroundColor:null,
    hero:hero?getComputedStyle(hero).backgroundImage:null,bird:!!document.querySelector('.hero img'),
    trace:!!hero?.querySelector('.ras-trace'),width,scroll:document.documentElement.scrollWidth,bad,h:innerHeight,nav:nav.bottom,
    meta:document.querySelector('meta[name=theme-color]')?.content?.toUpperCase(),name:document.title};
  });
  assert.equal(a.name,'Расстановка');
  assert.equal(a.active,dark);assert.equal(a.bg,wanted.bg);assert.equal(a.accent,wanted.accent);assert.equal(a.meta,wanted.bg);
  for(const g of [a.actual,a.html])assert.deepEqual(g.match(/\d+/g).map(Number),rgb(wanted.bg));
  assert.deepEqual(a.cs.match(/\d+/g).map(Number),rgb(wanted.accent));
  assert.deepEqual(a.c.match(/\d+/g).map(Number),rgb(a.on));
  assert.equal(a.hero,'none');assert.equal(a.bird,false);assert.equal(a.trace,true);
  assert.ok(a.scroll<=a.width+1);assert.deepEqual(a.bad,[]);
  assert.ok(a.nav<=a.h+.7);assert.ok(ratio(rgb(a.on),rgb(a.accent))>=4.5);assert.ok(ratio(rgb(a.muted),rgb(a.paper))>=4.5);
  if(process.env.RAS_SHOTS){
   fs.mkdirSync(process.env.RAS_SHOTS,{recursive:true});
   await page.screenshot({path:path.join(process.env.RAS_SHOTS,(dark?'Dark':'Light')+'-'+viewport.width+'x'+viewport.height+'.png'),animations:'disabled'});
  }
 };
 try{
  await page.goto(origin);await page.getByRole('heading',{name:'Расстановка'}).waitFor();
  await click('Открыть демо-кофейню');
  await page.locator('header').getByText('Расстановка',{exact:true}).waitFor();
  await view(false);
  await click('Ещё');await click('Тёмная тема');await click('Обзор');
  await view(true);
  await page.reload();await page.locator('header').getByText('Расстановка',{exact:true}).waitFor();
  await view(true);
  await click('Ещё');await click('Светлая тема');await click('Обзор');
  await view(false);
  assert.deepEqual(errors,[]);assert.deepEqual(calls,[]);
  console.log(viewport.width+'×'+viewport.height+': both chosen palettes, contrast, persisted setting, label and no overflow passed');
 }finally{await browser.close();}
})().catch(err=>{console.error(err.stack);process.exitCode=1;});
