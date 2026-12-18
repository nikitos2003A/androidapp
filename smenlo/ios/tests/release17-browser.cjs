const {create}=require('./next-harness.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const {browser,page,origin,calls,errors}=await create();
 page.setDefaultTimeout(5000);
 const click=async n=>page.getByText(n,{exact:true}).first().click();
 const visible=async n=>page.getByText(n,{exact:true}).first().waitFor();
 const seq=async(...steps)=>{for(const t of steps)await click(t)};
 const role=async name=>seq('Ещё','Демо · Сменить роль',name);
 const field=n=>page.locator('article label').filter({hasText:n}).first().locator('input,select');
 try{
  await page.clock.install({time:new Date('2026-12-18T07:15:00Z')});
  await page.goto(origin);
  await click('Открыть демо-кофейню');
  await visible('График смен');
  await page.evaluate(()=>{
   const store=JSON.parse(localStorage.sample),doc=store[localStorage.site];
   const p=n=>Object.entries(doc.people).find(([,x])=>x.name===n)[0];
   doc.shifts={
    qaAnna:{person:p('Анна Смирнова'),date:'2026-12-17',start:'10:00',end:'18:00',role:'Официант',rate:300,actualMinutes:480},
    qaOther:{person:p('Андрей Каримов'),date:'2026-12-17',start:'10:00',end:'18:00',role:'Повар',rate:500,actualMinutes:240}
   };
   doc.needs={'2026-12-27':{Официант:1}};
   localStorage.sample=JSON.stringify(store);
  });
  await page.reload();
  await seq('Ещё','Допуски к сменам','Анна Смирнова');
  await page.getByLabel('Закрытие кассы',{exact:true}).check();
  await seq('Сохранить допуски','Требования: Официант');
  await page.getByLabel('Закрытие кассы',{exact:true}).check();
  await seq('Сохранить требование','Ещё','График смен','Черновик недели');
  await field('Любой день нужной недели').fill('2026-12-27');
  await click('Показать черновик');
  await page.locator('article').getByText('Анна Смирнова',{exact:true}).waitFor();
  assert.equal(await page.locator('article').getByText('Алина Тухватуллина',{exact:true}).count(),0);
  await click('Опубликовать предложенные смены');
  await page.getByRole('dialog',{name:'Проверить черновик'}).waitFor({state:'hidden'});
  await seq('Ещё','История графика');
  await visible('Смена добавлена');
  await page.getByText(/Назначено: Анна Смирнова/).waitFor();
  await seq('Ещё','Расчётные периоды');
  await page.getByLabel('Начало периода').fill('2026-12-17');
  await page.getByLabel('Конец периода').fill('2026-12-17');
  await seq('Проверить расчёт','Закрыть период','Зафиксировать итог');
  await visible('Расчёт зафиксирован');
  await page.evaluate(()=>window.scrollTo(0,0));
  const notice=await page.evaluate(()=>{
   const a=document.querySelector('main .sm-notice'),b=a.getBoundingClientRect(),h=document.querySelector('header').getBoundingClientRect();
   const hit=[...document.querySelectorAll('header button')].every(e=>{const x=e.getBoundingClientRect();return e.contains(document.elementFromPoint(x.x+x.width/2,x.y+x.height/2));});
   return {inline:b.top>=h.bottom,hit,oldToast:!!document.querySelector('aside')};
  });
  assert.deepEqual(notice,{inline:true,hit:true,oldToast:false});
  await role('Анна Смирнова');
  await click('Ещё');
  assert.equal(await page.getByText('История графика',{exact:true}).count(),0);
  assert.equal(await page.getByText('Допуски к сменам',{exact:true}).count(),0);
  await click('Мои начисления');
  await seq('Период: 17 декабря');
  const text=await page.locator('article').innerText();
  assert.match(text,/2\s400\s₽/);
  assert.doesNotMatch(text,/2\s000\s₽|Каримов/);
  await click('Сообщить о расхождении');
  await page.getByPlaceholder('Что не совпало?').fill('Проверьте часы 17 декабря.');
  await click('Отправить на сверку');
  await visible('Запрос на сверку отправлен');
  await role('Владелец');
  await seq('Ещё','Сверка начислений','Анна Смирнова');
  await page.getByPlaceholder('Ответ сотруднику').fill('Часы проверены.');
  await click('Ответить и завершить сверку');
  await visible('Ответ сохранён');
  await role('Анна Смирнова');
  await seq('Ещё','Мои начисления','Период: 17 декабря');
  await visible('Ответ управляющего: Часы проверены.');
  assert.match(await page.locator('article').innerText(),/2\s400\s₽/);
  assert.deepEqual(errors,[]);assert.deepEqual(calls,[]);
  console.log('Qualified draft → publish → audit; frozen own payroll → review → manager answer; inline notice leaves header interactive: PASS');
 }finally{await browser.close()}
})().catch(err=>{console.error(err.stack);process.exitCode=1});
