const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require(process.env.SMENLO_PLAYWRIGHT_MODULE || 'playwright');
const origin = 'https://appassets.androidplatform.net';
const web = path.resolve(__dirname,'../Smenlo/Web');
const tests = [
 ['История графика',['Ещё','История графика']], ['Допуски к сменам',['Ещё','Допуски к сменам','Анна Смирнова']], ['Сверка начислений',['Ещё','Сверка начислений']], ['Мои начисления',['Ещё','Демо · Сменить роль','Анна Смирнова','Ещё','Мои начисления']],
 ['Подтверждение',['Ещё','Подтверждение смен']], ['Задачи смены',['Ещё','Задачи смены']], ['Расчётные периоды',['Ещё','Расчётные периоды']],
 ['Учёт времени',['Ещё','Учёт времени']], ['Мои отметки',['Ещё','Демо · Сменить роль','Анна Смирнова','Мои отметки']],
 ['Отпуска',['Ещё','Отпуска и отгулы']], ['Передача',['Ещё','Передача смены','Новый чек-лист']],
 ['Обзор',[]], ['Панель',['Панель']], ['Бюджет',['Бюджет']],
 ['Итоги',['Итоги']], ['Меню',['Ещё']], ['График',['График смен']],
 ['Черновик недели',['График смен','Черновик недели']], ['Предпросмотр недели',['График смен','Черновик недели','Показать черновик']],
 ['Новая смена',['Смена']], ['SOS',['SOS']], ['Новый сотрудник',['Сотрудник']],
 ['Команда',['Ещё','Команда']], ['Биржа',['Ещё','Биржа']],
 ['Укомплектованность',['Ещё','Укомплектованность']],
 ['Шаблоны',['Ещё','Шаблоны смен']], ['Обучение',['Ещё','Обучение']],
 ['Локации',['Ещё','Локации']], ['Настройки',['Ещё','Настройки локации']],
 ['Тёмная тема',['Ещё','Тёмная тема']], ['Сотрудник',['Ещё','Демо · Сменить роль','Анна Смирнова']],
 ['Доступность',['Ещё','Демо · Сменить роль','Анна Смирнова','Указать']]
];
const sizes = process.env.SMENLO_LAYOUT_SIZE ? [process.env.SMENLO_LAYOUT_SIZE.split('x').map(Number)] : [[320,568],[375,667],[393,852],[430,932],[667,375]];
(async()=>{
 const portable=process.env.SMENLO_CHROMIUM_MODULE ? (await import(process.env.SMENLO_CHROMIUM_MODULE)).default : null;
 const engine=process.env.SMENLO_ENGINE==='webkit' ? webkit : chromium;
 const b=await engine.launch(portable ? {executablePath:await portable.executablePath(),args:portable.args,headless:true} : {headless:true,executablePath:process.env.SMENLO_CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
 const results=[];
 try {
  for (const [width,height] of sizes) {
   const context=await b.newContext({viewport:{width,height},isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'});
   const errors=[];
   await context.route('**/*',async r=>{
    const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();
    const res=u.pathname.slice(1)||'index.html';
    if(res.includes('..'))return r.abort();
    const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};
    try {return r.fulfill({body:fs.readFileSync(path.join(web,res)),contentType:mime[path.extname(res)]});}catch {return r.fulfill({status:404});}
   });
   const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
   const click=async n=>p.getByText(n,{exact:true}).first().click({timeout:2200});
   for (const [name,steps] of [['Вход'],['Регистрация'],...tests]) {
    await p.goto(origin);await p.evaluate(()=>localStorage.clear());await p.reload();
    await p.getByText('Открыть демо-кофейню',{exact:true}).waitFor();
    if(steps){
     await click('Открыть демо-кофейню');
     for(const step of steps)await click(step);
    }else if(name==='Регистрация')await click('Создать аккаунт');
    const g=await p.evaluate(()=>{
      const view=document.documentElement.clientWidth;
      const nav=document.querySelector('nav');
      const sheet=document.querySelector('.shade article');
      const r=e=>{const x=e.getBoundingClientRect();return [x.left,x.top,x.right,x.bottom]};
      const bad=[...document.querySelectorAll('main,nav,nav button,article,article input,article select,.sm-ops-date input,.sm-ops .row,.grid .card,.actions button,.week button,.line button,.line .right')].filter(e=>{
       const b=e.getBoundingClientRect();return b.width>0&&(b.left<-.6||b.right>view+.6)
      }).map(e=>[e.tagName,e.className,e.textContent.trim().slice(0,35),r(e)]);
      return {view,scroll:document.documentElement.scrollWidth,bad,nav:nav&&r(nav),sheet:sheet&&r(sheet), h:innerHeight};
    });
    const issue=g.scroll>g.view+1||g.bad.length||(g.nav&&g.nav[3]>g.h+.6)||(g.sheet&&(g.sheet[1]<-.6||g.sheet[3]>g.h+.6));
    results.push({name,width,height,pass:!issue,details:issue?g:undefined});
   }
   assert.deepEqual(errors,[]);
   await context.close();
  }
 } finally {await b.close()}
 const failures=results.filter(r=>!r.pass);
 console.log(JSON.stringify({scenarios:results.length,passed:results.length-failures.length,failures},null,2));
 if(failures.length)process.exitCode=2;
})().catch(err=>{console.error(err.message);process.exitCode=1;});
