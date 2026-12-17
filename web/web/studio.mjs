const $=id=>document.getElementById(id);
const pages=[['dashboard','Обзор','▥'],['studio','Студия','◈'],['gallery','Галерея','▧'],['prompts','Промпты','≡'],['quota','Пакеты','◍'],['payments','Оплаты','▤'],['profile','Профиль','◎'],['settings','Настройки','⚙'],['admin','Управление','▣']];
const styles=[['Авто',''],['Фото','Фотореализм, естественный свет'],['Плёнка','Мягкое плёночное зерно'],['Кино','Кинематографический свет и глубина'],['Журнальная','Редакционная съёмка, чистая композиция'],['Макро','Макросъёмка, выборочный фокус'],['Нуар','Монохромный нуар, контраст'],['Акварель','Воздушная акварель на бумаге'],['Масло','Масляная живопись, заметный мазок'],['Гуашь','Матовая гуашь, плотный цвет'],['Карандаш','Карандашная графика'],['Тушь','Линии тушью и негативное пространство'],['Линогравюра','Фактура линогравюры'],['Аниме','Рисованная аниме-иллюстрация'],['Комикс','Комиксная графика, смелые контуры'],['Вектор','Чистая векторная иллюстрация'],['3D','3D-рендер с мягким светом'],['Пластилин','Пластилиновый стоп-моушен'],['Изометрия','Изометрическая композиция'],['Пиксель-арт','Пиксельная графика'],['Ретро-плакат','Ретро-плакат с тёплой палитрой'],['Минимализм','Минималистичная композиция'],['Киберпанк','Киберпанк, цветовой контраст'],['Фэнтези','Живописное фэнтези'],['Коллаж','Бумажный коллаж']];
const idea=[
 ['Архитектура','Тихий павильон','Павильон из тёмного дерева на альпийском лугу. Вечерний туман, спокойный рассеянный свет, широкая композиция.','3:2'],
 ['Предметная съёмка','Флакон на камне','Стеклянный флакон на тёмном травертине, матовые блики, спокойная редакционная композиция, без надписей.','2:3'],
 ['Пейзаж','Ночной берег','Безлюдный морской берег в синий час. Длинная выдержка, лунный свет на воде, тонкая дымка.','16:9'],
 ['Иллюстрация','Город в миниатюре','Изометрическая миниатюра города на маленьком острове, пастельные фасады и тихая гавань.','1:1'],
 ['Портрет','Мягкий свет','Редакционный портрет вымышленного персонажа у окна, спокойная поза, мягкие тени, естественные цвета.','2:3'],
 ['Графика','Ботанический плакат','Геометрическая композиция из ботанических форм, тёплый белый фон, глубокий зелёный, без надписей.','9:16']
];
const ttl=48*3600000;
const state={page:'studio',mode:'generate',reference:'',example:'',busy:false,config:{demo:true},account:null,adminTab:'payments',cache:[],studioToken:'',accountTicket:0};
const el=(tag,text,klass)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;if(klass)a.className=klass;return a;};
const btn=(text,action,klass='secondary')=>{const b=el('button',text,klass);b.type='button';b.onclick=action;return b;};
const showError=text=>{$('form-error').textContent=text||'';};
const displayStatus=s=>({pending:'На проверке',approved:'Подтверждена',rejected:'Отклонена',reserved:'В процессе',complete:'Завершено',failed:'Ошибка',refunded:'Возврат'}[s]||s||'');
const money=(n,c='RUB')=>new Intl.NumberFormat('ru',{style:'currency',currency:c}).format(Number(n)||0);
const buildNavigation=()=>{const links=pages.filter(([id])=>id!=='admin'||state.config.isAdmin).map(([id,title,icon])=>{const a=el('a');a.href='#'+id;a.dataset.jump=id;a.append(el('span',icon,'nav-icon'),el('span',title));return a;});$('nav').replaceChildren(...links);};
const pane=id=>{if(location.hash==='#'+id){void route();return;}location.hash=id;};
const db=new Promise((ok,fail)=>{
 const req=indexedDB.open('luma-frame-studio',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('shots',{keyPath:'id'});
 req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
});db.catch(()=>{});
async function store(mode,change){const d=await db;return await new Promise((ok,fail)=>{const t=d.transaction('shots',mode);const r=change(t.objectStore('shots'));t.oncomplete=()=>ok(r?.result);t.onabort=()=>fail(t.error);t.onerror=()=>fail(t.error);});}
async function fresh(){
 try{
  const all=await store('readonly',s=>s.getAll());const now=Date.now();const expired=all.filter(x=>x.createdAt>now||now-x.createdAt>=ttl);
  if(expired.length)await store('readwrite',s=>{for(const x of expired)s.delete(x.id);});
  state.cache=all.filter(x=>x.createdAt<=now&&now-x.createdAt<ttl).sort((a,b)=>b.createdAt-a.createdAt);
 }catch{}
 return state.cache;
}
function image(source,alt='Кадр Luma'){const im=el('img');im.alt=alt;im.referrerPolicy='no-referrer';im.src=source;return im;}
function safeImage(u){return typeof u==='string'&&(/^https:\/\//.test(u)||/^data:image\/(jpeg|png|webp);base64,/.test(u)||u==='/hero.jpg');}
function saveLink(uri){const a=el('a','Открыть / сохранить','secondary');a.href=uri;a.target='_blank';a.rel='noopener noreferrer';if(uri.startsWith('data:')||uri.startsWith('/'))a.download='luma-frame';return a;}
function setMode(mode){
 state.mode=mode;$('reference').hidden=mode!=='edit';$('mode-generate').setAttribute('aria-pressed',mode==='generate');$('mode-edit').setAttribute('aria-pressed',mode==='edit');$('form-title').textContent=mode==='edit'?'Работа по фото':'Создание';$('generate').textContent=mode==='edit'?'Создать по фото':'Создать изображение';showError('');
}
for(let i=0;i<styles.length;i++)$('style').append(new Option(styles[i][0],String(i)));
for(const ratio of ['3:4','4:5','4:3','5:4'])$('ratio').append(new Option(ratio,ratio));
$('mode-generate').onclick=()=>setMode('generate');$('mode-edit').onclick=()=>setMode('edit');
document.addEventListener('click',e=>{const a=e.target.closest('[data-jump]');if(a){e.preventDefault();pane(a.dataset.jump);}});
async function toJpeg(file){
 if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20*1024*1024)throw Error('Выбери JPG, PNG или WebP до 20 МБ.');
 const src=URL.createObjectURL(file);
 try{
  const im=new Image();im.src=src;await im.decode();
  if(Math.max(im.width,im.height)>12000)throw Error('Изображение слишком большое.');
  const scale=Math.min(1,1500/Math.max(im.width,im.height));const canvas=el('canvas');canvas.width=Math.max(1,Math.round(im.width*scale));canvas.height=Math.max(1,Math.round(im.height*scale));
  const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(im,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/jpeg',.88);
 }finally{URL.revokeObjectURL(src);}
}
for(const [input,preview,key] of [['reference-file','reference-preview','reference'],['example-file','example-preview','example']]){
 let version=0;
 $(input).onchange=async e=>{
  const ticket=++version;state[key]='';$(preview).hidden=true;showError('');
  if(!e.target.files[0])return;
  try{const jpg=await toJpeg(e.target.files[0]);if(ticket!==version)return;state[key]=jpg;$(preview).src=jpg;$(preview).hidden=false;}
  catch(ex){if(ticket===version)showError(ex.message||'Не удалось открыть фото.');}
 };
}
for(const [label,hint] of [['Объект','Главный объект: '],['Фон','Окружение: '],['Стиль','Визуальный стиль: '],['Свет','Освещение: ']]){
 $('guide-chips').append(btn(label,()=>{const p=$('prompt');const t=(p.value?p.value+'\n':'')+hint;if(t.length<=2000)p.value=t;p.focus();}));
}
function usePrompt(prompt,ratio,style='0'){
 $('prompt').value=prompt;$('ratio').value=ratio;$('style').value=style;setMode('generate');pane('studio');$('prompt').focus();
}
function renderResult(item){
 const output=$('output');output.replaceChildren(image(item.url));
 let actions=[saveLink(item.url),btn('Повторить настройки',()=>usePrompt(item.prompt,item.ratio,item.style))];
 $('result-actions').replaceChildren(...actions);
}
async function api(path,body){
 const key=state.config.accessTokenRequired?(state.studioToken ||= window.prompt('Код доступа к студии')||''):'';
 const headers={...(body?{'Content-Type':'application/json'}:{}),...(key?{'X-Studio-Token':key}:{})};
 const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,credentials:'same-origin',cache:'no-store'});
 const data=await r.json().catch(()=>({}));
 if(!r.ok){if(r.status===401)state.studioToken='';throw Error(data.error||'Сервис временно недоступен.');}
 return data;
}
$('compose').onsubmit=async e=>{
 e.preventDefault();if(state.busy)return;showError('');
 const prompt=$('prompt').value.trim(),ratio=$('ratio').value,style=$('style').value,mode=state.mode,reference=state.reference,example=state.example;
 if(!prompt&&!(mode==='edit'&&reference&&example)){showError('Добавь описание кадра.');$('prompt').focus();return;}
 if(mode==='edit'&&!reference){showError('Выбери исходное изображение.');return;}
 state.busy=true;$('generate').disabled=true;$('generate').textContent='Готовлю кадр…';
 try{
  const data=state.config.demo?{images:[{url:'/hero.jpg'}]}:await api('image',{mode,prompt,ratio,style:styles[Number(style)]?.[1]||'',...(mode==='edit'?{reference,...(example?{example}:{})}:{})});
  const u=data.images?.[0]?.url;
  if(!safeImage(u))throw Error('Сервис не вернул изображение.');
  const item={id:crypto.randomUUID(),url:u,prompt,ratio,style,mode,createdAt:Date.now(),demo:state.config.demo};
  renderResult(item);
  if(state.config.demo)$('result-actions').append(el('span','Демонстрационный кадр','muted'));
  try{const rows=await fresh();await store('readwrite',s=>{for(const x of rows.slice(23))s.delete(x.id);s.put(item);});}
  catch{showError('Кадр готов, но браузер не сохранил его в истории.');}
  void loadAccount();
 }catch(ex){showError(ex.message);}
 finally{state.busy=false;$('generate').disabled=false;$('generate').textContent=state.mode==='edit'?'Создать по фото':'Создать изображение';}
};
function shotCard(x,remove=true){
 const a=el('article',undefined,'tile');
 if(safeImage(x.url))a.append(image(x.url,x.prompt));
 a.append(el('span',x.ratio+' · '+new Date(x.createdAt).toLocaleDateString('ru')+(x.demo?' · демо':''),'tag'),el('p',x.prompt));
 const b=el('div',undefined,'tile-actions');b.append(btn('Настройки',()=>usePrompt(x.prompt,x.ratio,x.style)));
 if(safeImage(x.url))b.append(saveLink(x.url));
 if(remove)b.append(btn('Удалить',async()=>{try{await store('readwrite',s=>s.delete(x.id));await renderGallery();}catch{}}));
 a.append(b);return a;
}
async function renderGallery(){
 const items=await fresh(),q=$('gallery-search').value.trim().toLowerCase();if(state.page!=='gallery')return;
 const view=items.filter(x=>x.prompt.toLowerCase().includes(q));
 $('shots').replaceChildren(...(view.length?view.map(x=>shotCard(x)):[el('p',q?'Ничего не найдено.':'Здесь пока нет изображений.','muted')]));
}
function renderIdeas(){
 const q=$('prompt-search').value.trim().toLowerCase();
 const cards=idea.filter(x=>x.join(' ').toLowerCase().includes(q)).map(([tag,title,text,ratio])=>{
  const a=el('article',undefined,'tile');a.append(el('span',tag,'tag'),el('strong',title),el('p',text),btn('Использовать',()=>usePrompt(text,ratio)));return a;
 });$('prompt-cards').replaceChildren(...(cards.length?cards:[el('p','Ничего не найдено.')]));
}
$('gallery-search').oninput=renderGallery;$('prompt-search').oninput=renderIdeas;
function record(title,note,actions=[]){const row=el('div',undefined,'record'),left=el('div');left.append(el('strong',title));if(note)left.append(el('p',note));row.append(left,...actions);return row;}
function metric(title,value){const a=el('article',undefined,'tile');a.append(el('span',title,'tag'),el('strong',String(value),'metric'));return a;}
function empty(id,msg){$(id).replaceChildren(el('p',msg,'muted'));}
function amount(v){return v.priceMinor!==undefined?Number(v.priceMinor)/100:v.price_minor!==undefined?Number(v.price_minor)/100:Number(v.price)||0;}
const units=x=>x.credits??x.amount??x.images??0;
async function loadAccount(){
 const ticket=++state.accountTicket;
 try{const data=await api('account');if(ticket!==state.accountTicket)return;state.account=data;}
 catch{if(ticket!==state.accountTicket)return;state.account=null;}
 refreshAccountPages();
}
async function refreshAccountPages(){
 const a=state.account, pack=a?.packages||[];
 $('profile-name').textContent=state.config.email||'Локальная студия';
 $('profile-balance').textContent=a?'Доступно кредитов: '+a.balance:'Кредиты не подключены.';
 $('signout').hidden=state.config.local;
 if(state.page==='dashboard'){
  const recent=await fresh();if(state.page!=='dashboard')return;
  $('overview').replaceChildren(metric('Доступные кредиты',a?.balance??'—'),metric('Кадры в браузере',recent.length),metric('Заявки на проверке',(a?.payments||[]).filter(x=>x.status==='pending').length));
  $('recent').replaceChildren(...(recent.length?recent.slice(0,4).map(x=>shotCard(x,false)):[el('p','Первые кадры появятся после работы в студии.','muted')]));
 }
 if(state.page==='quota'){
  const d=pack.length?pack:[{id:'demo5',credits:5,priceMinor:5000},{id:'demo10',credits:10,priceMinor:10000},{id:'demo20',credits:20,priceMinor:20000}];
  $('packages').replaceChildren(...d.map(x=>{const node=el('article',undefined,'tile');
   const b=btn('Оставить заявку',async()=>{b.disabled=true;try{await api('payments',{packageId:x.id});$('quota-note').textContent='Заявка на проверке. Оплата не списана.';await loadAccount();}catch(e){$('quota-note').textContent=e.message;}finally{b.disabled=false;}});
   if(!pack.length)b.disabled=true;
   node.append(el('span','ПАКЕТ','tag'),el('strong',units(x)+' изображений','metric'),el('p',money(amount(x),x.currency||'RUB')),b);return node;
  }));
 }
 if(state.page==='payments'){
  $('payments-list').replaceChildren(...(a?.payments?.length?a.payments.map(x=>record(x.title??units(x)+' изображений',displayStatus(x.status)+' · '+money(amount(x),x.currency||'RUB'))):[el('p','Заявок пока нет.','muted')]));
  $('ledger').replaceChildren(...(a?.transactions?.length?a.transactions.map(x=>record(String(x.delta??x.amount??'')+' кредитов',x.label??x.reason??({welcome:'Стартовый баланс',payment:'Пополнение',adjustment:'Ручное изменение',generation:'Генерация',refund:'Возврат'}[x.kind]||displayStatus(x.status)))):[el('p','Движений пока нет.','muted')]));
 }
}
async function renderAdmin(){
 if(!state.config.isAdmin||state.page!=='admin')return;
 const tab=state.adminTab;
 try{
  const obj=await api('admin');if(state.page!=='admin'||tab!==state.adminTab)return;
  const rows=obj[tab]||[];
  const result=rows.map(x=>{
   if(tab==='packages'){
    const toggle=btn(x.active?'Скрыть':'Включить',async()=>{try{await api('admin/packages',{id:x.id,title:x.title,price:x.price,credits:x.credits,active:!x.active});await renderAdmin();}catch(e){$('admin-note').textContent=e.message;}});
    const edit=btn('Изменить',()=>editPackage(x));
    return record(x.title||units(x)+' изображений',money(amount(x),x.currency||'RUB'),[edit,toggle]);
   }
   if(tab==='users'){
    const input=el('input');input.type='number';input.min='-10000';input.max='10000';input.placeholder='± кредиты';input.setAttribute('aria-label','Изменение числа кредитов');
    const apply=btn('Изменить',async()=>{const n=Number(input.value);if(!Number.isInteger(n)||!n)return;try{await api('admin/credits',{id:x.id,amount:n});await renderAdmin();}catch(e){$('admin-note').textContent=e.message;}});
    return record(x.email||x.id,'Кредиты: '+x.balance,[input,apply]);
   }
   const decide=d=>async()=>{try{await api('admin/payments',{id:x.id,decision:d});await renderAdmin();}catch(e){$('admin-note').textContent=e.message;}};
   return record(x.email||x.user_id||x.userId||x.id,displayStatus(x.status)+' · '+units(x)+' изображений',x.status==='pending'?[btn('Подтвердить',decide('approve')),btn('Отклонить',decide('reject'))]:[]);
  });
  $('admin-list').replaceChildren(...(result.length?result:[el('p','Пока нет записей.','muted')]));
  if(tab==='packages')$('admin-list').append(btn('Добавить пакет',()=>editPackage()));
 }catch(e){empty('admin-list',e.message);}
}
async function editPackage(x={}){
 const title=window.prompt('Название пакета',x.title||'');if(title===null)return;
 const credits=window.prompt('Сколько изображений?',String(x.credits??''));if(credits===null)return;
 const price=window.prompt('Цена в рублях',String(x.price??''));if(price===null)return;
 try{await api('admin/packages',{...(x.id?{id:x.id}:{}),title,credits:Number(credits),price:Number(price),active:x.active??true});await renderAdmin();}
 catch(e){$('admin-note').textContent=e.message;}
}
$('admin-switch').onclick=e=>{const tab=e.target.dataset.admin;if(tab){state.adminTab=tab;void renderAdmin();}};
async function route(){
 const requested=location.hash.slice(1);
 const selected=pages.find(([id])=>id===requested&&(id!=='admin'||state.config.isAdmin))||pages[1];
 state.page=selected[0];$('where').textContent=selected[1];document.querySelectorAll('.screen').forEach(x=>{x.hidden=x.id!==state.page;});
 document.querySelectorAll('#nav a').forEach(a=>{if(a.dataset.jump===state.page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 if(state.page==='gallery')await renderGallery();
 if(state.page==='prompts')renderIdeas();
 if(['dashboard','profile','quota','payments'].includes(state.page))await loadAccount();
 if(state.page==='admin')await renderAdmin();
}
try{state.config=await api('config');}catch{}
buildNavigation();
$('service').textContent=state.config.demo?'Демо-режим':'Nyxos подключён';
$('key-state').textContent=state.config.demo?'Ключ не настроен. Демо показывает образец без списания.':'Ключ сохранён на сервере.';
window.addEventListener('hashchange',()=>void route());
window.addEventListener('pageshow',()=>void fresh());
setInterval(()=>void (state.page==='gallery'?renderGallery():fresh()),60000);
void fresh();void route();
