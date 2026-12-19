const rosterHistoryTitle='История графика',rosterSkillsTitle='Допуски к сменам',reviewTitle=T?'Сверка начислений':'Мои начисления';
const [rosterState,rosterSet]=_.useState({key:'',data:null,error:''});
const [reviewState,reviewSet]=_.useState({key:'',data:null,error:''});
const rosterData=rosterState.key===opsKey&&T?rosterState.data:null;
const reviewData=reviewState.key===opsKey?reviewState.data:null;
const rosterActive=!!w&&T&&(['rosterHistory','rosterSkills'].includes(u)||['Допуски сотрудника','Правило допуска'].includes(f));
const reviewActive=!!w&&u==='payReview';
function release17Store(){try{return JSON.parse(eg.smenloRelease17||'{}')||{}}catch{return {}}}
function release17Save(state){
 const all=release17Store();eg.smenloRelease17=JSON.stringify({...all,[o]:state});
}
function rosterLocal(){return {history:[],qualifications:{},requirements:{},...release17Store()[o]};}
async function rosterRead(){
 if(!T)throw Error('Раздел доступен управляющему.');
 return Sm17.normalizeRoster(e?rosterLocal():await opsRpc('smenlo_roster',{op:'list',p:{site:o}}));
}
async function reviewRead(){
 const x=e?Sm17.demoReviewList(rosterLocal(),opsStore()[o]||{},Ee,T):await opsRpc('smenlo_review',{op:'list',p:{site:o}});
 if(!Array.isArray(x?.periods)||!Array.isArray(x?.reviews))throw Error('Не удалось прочитать сверку начислений.');
 return x;
}
function release17Set(set,data,error=''){
 if(opsKeyRef.current===opsKey)set({key:opsKey,data,error});
}
async function release17Refresh(read,set){
 try{release17Set(set,await read());}catch(err){release17Set(set,null,err.message||'Не удалось загрузить данные.');}
}
_.useEffect(()=>{
 if(!rosterActive)return;
 let active=true;
 const read=async()=>{if(document.hidden)return;try{const x=await rosterRead();if(active)release17Set(rosterSet,x);}catch(err){if(active)release17Set(rosterSet,null,err.message);}};
 read();const t=setInterval(read,18000);return()=>{active=false;clearInterval(t)};
},[opsKey,rosterActive,w,c?.rev]);
_.useEffect(()=>{
 if(!reviewActive)return;
 let active=true;
 const read=async()=>{if(document.hidden)return;try{const x=await reviewRead();if(active)release17Set(reviewSet,x);}catch(err){if(active)release17Set(reviewSet,null,err.message);}};
 read();const t=setInterval(read,18000);return()=>{active=false;clearInterval(t)};
},[opsKey,reviewActive,w,c?.rev]);
_.useEffect(()=>{
 if(ie&&f)document.querySelector('.shade .sm-notice')?.scrollIntoView({block:'nearest'});
},[ie,f]);
function notice17(){
 return W.jsx('div',{className:'sm-notice',role:'status','aria-live':'polite',children:ie||null});
}
function rosterDemoSaved(before,after){
 const next=rosterLocal(),actor=Ee?twAuthor(Ee):'Владелец';
 next.history=Sm17.demoHistory(before,after,next.history,actor,new Date().toISOString());
 release17Save(next);
}
async function rosterWrite(op,fields){
 if(!T||!rosterData)throw Error('Сначала загрузите раздел.');
 if(e)release17Save(Sm17.demoRoster(op,fields,rosterLocal(),w));
 else await opsRpc('smenlo_roster',{op,p:{site:o,...fields}});
 await release17Refresh(rosterRead,rosterSet);
 if(opsKeyRef.current===opsKey){p('');be('Допуски сохранены');}
}
async function reviewWrite(op,fields){
 if(!reviewData)throw Error('Сначала загрузите раздел.');
 if(e)release17Save(Sm17.demoReviewWrite(op,fields,rosterLocal(),opsStore()[o]||{},w,Ee,T,new Date().toISOString()));
 else await opsRpc('smenlo_review',{op,p:{site:o,...fields}});
 await release17Refresh(reviewRead,reviewSet);
 if(opsKeyRef.current===opsKey){p('');be(op==='request'?'Запрос на сверку отправлен':'Ответ сохранён');}
}
async function rosterDraftExtra(){
 const x=await rosterRead();
 return {sites:otherSites.docs,qualifications:x.qualifications,requirements:x.requirements};
}
function relLoading(state,read,set){
 const error=state.key===opsKey&&state.error;
 return W.jsxs('section',{children:[
  W.jsx('p',{role:'status',children:error||'Загружаем данные…'}),
  error&&opsBtn('Повторить',()=>xe(()=>release17Refresh(read,set)))
 ]});
}
function relDate(v){
 try{return new Intl.DateTimeFormat('ru-RU',{timeZone:w?.zone||'UTC',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(v));}catch{return '';}
}
function rosterShiftRow(label,q){
 if(!q)return null;
 return W.jsx('p',{children:label+': '+(q.name||twAuthor(q.person))+' · '+uh(q.date)+' · '+ig(q)+(q.role?' · '+q.role:'')});
}
function rosterHistory(){
 if(!T)return an('История доступна управляющему.');
 return W.jsxs(W.Fragment,{children:[
  A(rosterHistoryTitle),
  W.jsx('p',{children:'Последние 100 добавлений, переносов и удалений смен этой локации. История ведётся с запуска функции.'}),
  !rosterData?relLoading(rosterState,rosterRead,rosterSet):W.jsxs(W.Fragment,{children:[
   opsBtn('Обновить',()=>xe(()=>release17Refresh(rosterRead,rosterSet))),
   !rosterData.history.length&&an('Изменений графика пока нет'),
   ...rosterData.history.map(r=>W.jsxs('section',{className:'sm-ops',children:[
    W.jsx('b',{children:Sm17.eventLabels[r.kind]||'Изменение графика'}),
    W.jsx('p',{children:[relDate(r.at),r.actor].filter(Boolean).join(' · ')}),
    rosterShiftRow(r.kind==='deleted'?'Удалено':'Было',r.before),
    rosterShiftRow(r.kind==='created'?'Назначено':'Стало',r.after)
   ]},r.id))
  ]})
 ]});
}
function rosterSkills(){
 if(!T)return an('Допуски доступны управляющему.');
 const people=Object.entries(et).filter(([,x])=>x?.name);
 const roles=[...new Set([...people.map(([,x])=>x.role),...Object.keys(rosterData?.requirements||{})])].filter(Boolean).sort((a,b)=>a.localeCompare(b,'ru'));
 return W.jsxs(W.Fragment,{children:[
  A(rosterSkillsTitle),W.jsx('p',{children:'Укажите, кто умеет открывать точку, закрывать кассу или обучать коллег. Черновик проверит, чтобы на каждый день с планом был хотя бы один сотрудник нужной роли со всеми указанными допусками.'}),
  !rosterData?relLoading(rosterState,rosterRead,rosterSet):W.jsxs(W.Fragment,{children:[
   W.jsx('h3',{children:'У сотрудников'}),
   !people.length&&an('В локации пока нет сотрудников'),
   ...people.map(([id,x])=>W.jsx(G,{icon:cp,tip:Sm17.skillNames(rosterData.qualifications[id])||'Без допусков',children:x.name,click:()=>C('Допуски сотрудника',{id,skills:rosterData.qualifications[id]||[]})},id)),
   W.jsx('h3',{children:'Требования к ролям'}),
   ...roles.map(role=>W.jsx(G,{icon:ip,tip:Sm17.skillNames(rosterData.requirements[role])||'Без требований',children:'Требования: '+role,click:()=>C('Правило допуска',{role,skills:rosterData.requirements[role]||[]})},role))
  ]})
 ]});
}
function rosterChecks(){
 return Sm17.skills.map(id=>W.jsxs('label',{className:'sm-option',children:[
  W.jsx('input',{type:'checkbox',checked:j.skills.includes(id),onChange:e=>h({...j,skills:e.target.checked?[...j.skills,id]:j.skills.filter(x=>x!==id)})}),Sm17.label(id)
 ]},id));
}
const reviewDates=r=>uh(r.from)+(r.to===r.from?'':'–'+uh(r.to));
const reviewStatus=r=>r?.status==='resolved'?'Ответ получен':r?.status==='pending'?'На сверке':'Можно проверить';
function payReviewScreen(){
 return W.jsxs(W.Fragment,{children:[
  A(reviewTitle),W.jsx('p',{children:T?'Комментарии по зафиксированным начислениям сотрудников. Ответ не изменяет закрытый расчёт.':'Видны только ваши смены и начисления по периодам, закрытым после запуска сверки. Поздние правки графика не меняют эти суммы.'}),
  !reviewData?relLoading(reviewState,reviewRead,reviewSet):W.jsxs(W.Fragment,{children:[
   opsBtn('Обновить',()=>xe(()=>release17Refresh(reviewRead,reviewSet))),
   T&&W.jsx('h3',{children:'Запросы сотрудников'}),
   T&&!reviewData.reviews.length&&an('Запросов на сверку пока нет'),
   ...reviewData.reviews.map(r=>W.jsx(G,{icon:ip,children:r.name||twAuthor(r.person),tip:reviewDates(r)+' · '+reviewStatus(r),click:()=>C('Запрос сотрудника',{id:r.id,version:r.version,text:''})},r.id)),
   T&&reviewData.periods.length>0&&W.jsx('h3',{children:'Мои начисления'}),
   !T&&!reviewData.periods.length&&an('Пока нет доступных закрытых периодов'),
   ...reviewData.periods.map(r=>W.jsx(G,{icon:cp,children:'Период: '+reviewDates(r),tip:yh(r.totals.payoutKopecks/100)+' · '+reviewStatus(r.review),click:()=>C('Начисления за период',{id:r.id})},r.id))
  ]})
 ]});
}
function reviewMessage(r){
 if(!r)return null;
 return W.jsxs('section',{className:'sm-ops',children:[
  W.jsx('b',{children:reviewStatus(r)}),
  W.jsx('p',{children:'Комментарий сотрудника: '+r.note}),
  r.reply&&W.jsx('p',{children:'Ответ управляющего: '+r.reply})
 ]});
}
