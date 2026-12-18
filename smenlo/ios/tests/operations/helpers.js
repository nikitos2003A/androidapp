const opsShiftTitle='Подтверждение смен',opsTaskTitle='Задачи смены',opsPayrollTitle='Расчётные периоды';
const [opsState,opsSet]=_.useState({key:'',data:null,error:''});
const [payState,paySet]=_.useState({key:'',from:'',to:'',data:null,history:null,error:''});
const opsKey=twKey;
const opsKeyRef=_.useRef(opsKey);
opsKeyRef.current=opsKey;
const opsActive=!!w&&(['respond','tasks','handoff'].includes(u)||['Моя смена','Ответ на смену','Передать задачу','Задача смены'].includes(f));
const payActive=!!w&&T&&u==='payroll';
const opsData=opsState.key===opsKey?opsState.data:null;
const pay=payState.key===opsKey?payState:{from:SmDraft.plusDays(nt,-7),to:SmDraft.plusDays(nt,-1),data:null,history:null,error:''};
function opsStore(){try{return JSON.parse(eg.smenloOperations||'{}')||{}}catch{return {}}}
function opsSave(store,site,next){eg.smenloOperations=JSON.stringify({...store,[site]:next});}
async function opsRpc(name,params){
 const {data,error}=await Eh.rpc(name,params);
 if(error){if(['PGRST202','42883'].includes(error.code))throw Error('Раздел ещё недоступен на сервере.');throw error;}
 return data;
}
async function opsRead(){
 const x=e?SmOps.demoList(opsStore()[o]||{},w,Ee,T,nt):await opsRpc('smenlo_operations',{op:'list',p:{site:o}});
 if(!Array.isArray(x?.shifts)||!Array.isArray(x?.tasks))throw Error('Не удалось прочитать данные локации.');
 return x;
}
function opsLoaded(data,error=''){if(opsKeyRef.current===opsKey)opsSet({key:opsKey,data,error});}
_.useEffect(()=>{
 if(!opsActive)return;
 let active=true;
 const read=async()=>{if(document.hidden)return;try{const x=await opsRead();if(active)opsLoaded(x);}catch(err){if(active)opsLoaded(null,err.message||'Не удалось загрузить данные.');}};
 read();const timer=setInterval(read,18000);
 return()=>{active=false;clearInterval(timer)};
},[opsKey,opsActive,c?.rev,w,nt]);
async function opsWrite(op,payload){
 if(!opsData)throw Error('Сначала дождитесь загрузки данных.');
 if(e){
  const store=opsStore();
  opsSave(store,o,SmOps.demoWrite(op,payload,{state:store[o]||{},doc:w,person:Ee,manager:T,today:nt,handoffs:twStore()[o]?.handoffs||[]}));
 }else await opsRpc('smenlo_operations',{op,p:{site:o,...payload}});
 try{opsLoaded(await opsRead());}catch{opsLoaded(null,'Изменения сохранены. Обновите список.');}
 if(opsKeyRef.current===opsKey){p('');be(op==='respond'?'Ответ сохранён':op==='task_create'?'Задача передана':'Статус задачи обновлён');}
}
function opsBtn(label,action,opts={}){return W.jsx('button',{className:'soft',type:'button',onClick:action,disabled:!!oe||opts.disabled,children:label});}
function opsRefresh(){return opsBtn('Обновить',()=>xe(async()=>{try{opsLoaded(await opsRead());}catch(err){opsLoaded(null,err.message);}}));}
function opsWait(){return W.jsxs('div',{children:[W.jsx('p',{role:'status',children:opsState.key===opsKey&&opsState.error||'Загружаем данные…'}),opsState.key===opsKey&&opsState.error&&opsRefresh()]});}
function opsRespondAction(r,status){return opsWrite('respond',{id:r.id,status,date:r.date,start:r.start,end:r.end,expected:{person:r.person,date:r.date,start:r.start,end:r.end}});}
function opsStatus(r){return SmOps.shiftLabel[r.status]||SmOps.shiftLabel.pending;}
function opsShiftQuick(x){
 const r=opsData?.shifts.find(r=>r.id===x.k&&r.person===Ee);
 return r?W.jsxs('div',{className:'sm-ops',children:[W.jsx('p',{children:'Ответ на смену: '+opsStatus(r)}),opsBtn('Ответить на смену',()=>C('Ответ на смену',{id:r.id}))]}):null;
}
function opsShiftScreen(){
 const rows=opsData?.shifts||[];
 return W.jsxs(W.Fragment,{children:[
  A(opsShiftTitle),W.jsx('p',{children:T?'Ответы на назначенные смены на три недели. Отказ сам по себе не снимает сотрудника с графика.':'Ответьте на назначенную смену. Если не сможете выйти, управляющий увидит это, но смена не отменится автоматически.'}),
  !opsData?opsWait():W.jsxs(W.Fragment,{children:[
   T&&W.jsx('p',{children:'Не ответили: '+rows.filter(r=>r.status==='pending').length+' · Не смогут выйти: '+rows.filter(r=>r.status==='declined').length}),
   opsRefresh(),!rows.length&&an('Ближайших назначенных смен нет'),
   ...rows.map(r=>W.jsxs('section',{className:'sm-ops',children:[
    W.jsx('b',{children:uh(r.date)+' · '+r.start+'–'+r.end+(T?' · '+twAuthor(r.person):'')}),
    W.jsx('p',{children:r.person===Ee&&r.status==='confirmed'?'Вы подтвердили выход':opsStatus(r)}),
    r.person===Ee&&opsBtn('Ответить на смену',()=>C('Ответ на смену',{id:r.id}))
   ]},r.id))
  ]})
 ]});
}
function opsTaskAction(r,k){
 if(!opsData||r.checked?.[k]||(!T&&r.person!==Ee))return null;
 const existing=opsData.tasks.find(t=>t.handoff===r.id&&t.field===k);
 return existing?opsBtn('Открыть задачу',()=>C('Задача смены',{id:existing.id})):opsBtn('Передать как задачу',()=>C('Передать задачу',{handoff:r.id,version:r.version,field:k,title:r[k],assigneeLabel:'',due:nt}));
}
function opsTaskScreen(){
 const tasks=opsData?.tasks||[];
 return W.jsxs(W.Fragment,{children:[
  A(opsTaskTitle),W.jsx('p',{children:'Задачи из передачи смены видит команда локации. Отметить выполнение может ответственный или управляющий.'}),
  !opsData?opsWait():W.jsxs(W.Fragment,{children:[
   opsRefresh(),!tasks.length&&an('Задач пока нет. Создайте задачу из незакрытого пункта передачи смены.'),
   ...tasks.map(r=>W.jsx('section',{className:'sm-ops',children:W.jsx(G,{icon:ip,tip:(r.status==='done'?'Готово':r.due<nt?'Просрочено':'Открыто')+' · до '+uh(r.due)+' · '+twAuthor(r.assignee),children:r.title,click:()=>C('Задача смены',{id:r.id})})},r.id))
  ]})
 ]});
}
function payUpdate(update){
 if(opsKeyRef.current===opsKey)paySet(old=>({...((old.key===opsKey?old:pay)),...update,key:opsKey}));
}
async function payRpc(action,fields){
 if(!T)throw Error('Расчёт доступен управляющему.');
 if(!e)return opsRpc('smenlo_payroll',{p_action:action,p_payload:{locId:o,...fields}});
 const store=opsStore(),state=store[o]||{};
 if(action==='list')return [...(state.periods||[])].reverse();
 const x=SmOps.demoPayroll(state,w,smDemoClocks()[o]||[],fields.from,fields.to,nt);
 if(action==='preview'||x.status==='closed')return x;
 if(!x.canClose||x.token!==fields.token)throw Error('Расчёт изменился. Проверьте период ещё раз.');
 const closed={...x,status:'closed',closedAt:new Date().toISOString(),id:SmTeam.demoId(),canClose:false,token:null};
 opsSave(store,o,{...state,periods:[...(state.periods||[]),closed]});
 return closed;
}
async function payHistory(){
 try{const x=await payRpc('list',{});if(!Array.isArray(x))throw Error('Не удалось прочитать закрытые периоды.');payUpdate({history:x,error:''});}
 catch(err){payUpdate({error:err.message||'Не удалось прочитать закрытые периоды.'});}
}
_.useEffect(()=>{if(payActive)payHistory()},[opsKey,payActive]);
async function payPreview(){
 const range=SmOps.periodRange(pay.from,pay.to);
 const x=await payRpc('preview',range);if(!x?.totals||!Array.isArray(x.issues)||!Array.isArray(x.people))throw Error('Не удалось прочитать расчёт.');
 payUpdate({data:x});
}
async function payClose(x){
 const r=await payRpc('close',{from:x.from,to:x.to,token:x.token});if(r?.status!=='closed')throw Error('Период не закрыт.');
 if(opsKeyRef.current===opsKey){payUpdate({data:r});p('');be('Расчёт зафиксирован');await payHistory();}
}
function payDate(label,name){
 return W.jsxs('label',{className:'sm-ops-date',children:[W.jsx('span',{children:label}),W.jsx('input',{type:'date','aria-label':label,value:pay[name],max:SmDraft.plusDays(nt,-1),disabled:!!oe,onChange:x=>payUpdate({[name]:x.target.value,data:null})})]});
}
function paySummary(x){
 return W.jsxs('section',{className:'sm-ops',children:[
  W.jsx('h3',{children:(x.status==='closed'?'Закрыт: ':'Проверка: ')+uh(x.from)+'–'+uh(x.to)}),
  W.jsx('p',{children:(x.status==='closed'?'Зафиксировано: ':x.issueCount?'Частичный итог: ':'Итого: ')+yh(x.totals.payoutKopecks/100)+' · '+vh(x.totals.minutes/60)+' · смен: '+x.totals.shifts}),
  x.issueCount>0&&W.jsxs('div',{children:[W.jsx('b',{children:'Замечаний: '+x.issueCount}),W.jsx('ul',{children:x.issues.map((r,i)=>W.jsx('li',{children:[SmOps.issueLabel[r.code]||r.code,r.date?uh(r.date):'',r.name].filter(Boolean).join(' · ')},i))}),x.issueCount>x.issues.length&&W.jsx('small',{children:'Показаны только первые замечания. Выберите более короткий период.'})]}),
  x.people.map(r=>W.jsx('p',{children:r.name+' · '+vh(r.minutes/60)+' · '+yh(r.payoutKopecks/100)},r.person)),
  x.status==='closed'?opsBtn('Скачать итоговый CSV',()=>xe(()=>smFile(SmOps.payrollCSV(x)))):opsBtn('Закрыть период',()=>C('Закрытие периода',{period:x}),{disabled:!x.canClose})
 ]});
}
function opsPayrollScreen(){
 if(!T)return an('Расчёт доступен управляющему.');
 return W.jsxs(W.Fragment,{children:[
  A(opsPayrollTitle),W.jsx('p',{children:'Только подтверждённое время. После закрытия итог не изменится, даже если позже изменятся часы или ставки.'}),
  W.jsxs('section',{className:'sm-ops',children:[payDate('Начало периода','from'),payDate('Конец периода','to'),opsBtn('Проверить расчёт',()=>xe(payPreview))]}),
  pay.data&&paySummary(pay.data),
  W.jsx('h3',{children:'Закрытые периоды'}),
  pay.error?W.jsxs('div',{children:[W.jsx('p',{role:'status',children:pay.error}),opsBtn('Обновить список',()=>xe(payHistory))]}):!pay.history?W.jsx('p',{role:'status',children:'Загружаем список…'}):!pay.history.length?an('Закрытых периодов пока нет'):pay.history.map(r=>W.jsx(G,{icon:cp,tip:yh(r.totals.payoutKopecks/100),children:uh(r.from)+'–'+uh(r.to),click:()=>{payUpdate({from:r.from,to:r.to,data:r});window.scrollTo(0,0)}},r.id))
 ]});
}
