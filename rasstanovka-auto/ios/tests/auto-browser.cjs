const assert=require('node:assert/strict');
const {create}=require('./next-harness.cjs');
(async()=>{
 const {browser,page,origin,calls,errors}=await create();
 const click=async n=>page.getByText(n,{exact:true}).first().click({timeout:5000});
 const label=async n=>page.getByText(n,{exact:true}).first().waitFor({timeout:5000});
 const header=t=>page.locator('header').getByText(t,{exact:false}).first().waitFor({timeout:5000});
 const menu=()=>page.locator('nav').getByText('Ещё',{exact:true}).click({timeout:5000});
 try{
  await page.goto(origin);
  assert.equal(await page.title(),'Расстановка Авто');
  assert.equal(await page.locator('form').count(),0);
  await click('Открыть демо-автосервис');
  await header('Демо-автосервис');
  await menu();await click('Команда');await page.getByText(/Автомеханик/).first().waitFor({timeout:5000});
  await menu();await click('Передача смены');
  await page.getByText(/заказ-наряду/).first().waitFor({timeout:5000});
  await menu();await click('Локации');await click('Отдел запчастей');
  await header('Демо-магазин запчастей');
  await menu();await click('Команда');await page.getByText(/Продавец запчастей/).first().waitFor({timeout:5000});
  await menu();await click('Передача смены');await page.getByText(/комплект деталей/).first().waitFor({timeout:5000});
  await page.reload();await header('Демо-магазин запчастей');
  await menu();await click('График смен');await label('Черновик недели');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);assert.deepEqual(calls,[]);
  console.log('Both scenarios, local persistence, independent locations, schedule and handoff verified; zero network requests.');
 }catch(e){console.error((await page.locator('body').innerText()).slice(0,1000));throw e}
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
