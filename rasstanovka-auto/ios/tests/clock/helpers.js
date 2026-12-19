const [clockState,smSetClock]=_.useState({key:``,rows:[],error:null});
const clockKey=(n?.user.id||`demo`)+`:`+o+`:`+(Ee||`owner`);
const clockVisible=!!w&&(u===`clock`||u===`mine`||[`Моя смена`,`Уточнить время`,`Проверить отметки`].includes(f));
function smDemoClocks(){
 try{const x=JSON.parse(eg.smenloClocks||`{}`);return x&&typeof x===`object`?x:{};}catch{return {}}
}
async function smClockRPC(op,p){
 const {data,error}=await Eh.rpc(`smenlo_clock`,{op,p:{site:o,...p}});
 if(error){if([`PGRST202`,`42883`].includes(error.code))throw Error(`Отметки времени ещё не подключены к серверу.`);throw error;}
 return data;
}
function smClockRows(){
 if(clockState.key!==clockKey)return [];
 return clockState.rows.filter(x=>w?.shifts?.[x.shiftId]?.person===x.person&&(T||Ee===x.person));
}
function smClockRecord(id){return smClockRows().find(x=>x.shiftId===id);}
function smClockUnavailable(){return clockState.key!==clockKey||!!clockState.error;}
_.useEffect(()=>{
 if(!clockVisible)return;
 let active=true;
 const read=async()=>{
  if(document.hidden)return;
  try{
   const rows=e?(smDemoClocks()[o]||[]):await smClockRPC(`list`,{});
   if(!Array.isArray(rows))throw Error(`Не удалось прочитать отметки времени.`);
   if(active)smSetClock({key:clockKey,rows,error:null});
  }catch(error){if(active)smSetClock({key:clockKey,rows:[],error:error.message||`Не удалось прочитать отметки времени.`});}
 };
 read();const timer=setInterval(read,18000);
 return()=>{active=false;clearInterval(timer)};
},[clockKey,clockVisible,c?.rev]);
async function smClockWrite(op,payload){
 if(!clockVisible||smClockUnavailable())throw Error(`Сначала загрузите отметки этой локации.`);
 if(e){
   const store=smDemoClocks(),state=SmClock.localClockTransition({op,site:o,...payload},{doc:w,records:store[o]||[],person:Ee,manager:T,now:Date.now()});
   eg.smenloClocks=JSON.stringify({...store,[o]:state.records});
   eg.sample=JSON.stringify({...we(),[o]:state.doc});
   smSetClock({key:clockKey,rows:state.records,error:null});
 }else{
   await smClockRPC(op,payload);
   try{const rows=await smClockRPC(`list`,{});if(Array.isArray(rows))smSetClock({key:clockKey,rows,error:null});}catch{}
 }
 p(``);await Te();
 be(op===`start`?`Начало смены отмечено`:op===`end`?`Конец смены отмечен. Часы отправлены управляющему`:op===`request`?`Запрос отправлен`:op===`approve`?`Часы подтверждены`:`Запрос возвращён на уточнение`);
}
function smClockDetails(x,record){
 if(!record)return null;
 return W.jsxs(`div`,{className:`sm-clock-details`,children:[
  W.jsx(`p`,{children:SmClock.clockStatus[record.status]||`Отметки времени`}),
  record.startAt&&W.jsx(`p`,{children:`Начало: `+SmClock.clockText(record.startAt,w.zone)}),
  record.endAt&&W.jsx(`p`,{children:`Конец: `+SmClock.clockText(record.endAt,w.zone)}),
  Number.isInteger(record.requestedMinutes)&&W.jsx(`p`,{children:`Отправлено: `+vh(record.requestedMinutes/60)}),
  record.note&&W.jsx(`p`,{children:`Комментарий сотрудника: `+record.note}),
  record.decisionNote&&W.jsx(`p`,{children:`Комментарий управляющего: `+record.decisionNote}),
  Sm12.actualMinutes(x)!==null&&W.jsx(`p`,{children:`В расчёте сейчас: `+vh(Sm12.actualMinutes(x)/60)})
 ]});
}
function smEmployeeClock(x){
 const r=smClockRecord(x.k),state=SmClock.clockActions(x,r,w.zone,Date.now());
 return W.jsxs(`section`,{className:`sm-clock`,children:[
  W.jsx(`h3`,{children:`Отметки времени`}),
  smClockUnavailable()?W.jsx(`p`,{children:clockState.error||`Загружаем отметки…`}):null,
  smClockDetails(x,r),
  !smClockUnavailable()&&state.start&&k(`Начать смену`,()=>smClockWrite(`start`,{shiftId:x.k})),
  !smClockUnavailable()&&state.end&&k(`Закончить смену`,()=>smClockWrite(`end`,{shiftId:x.k})),
  !smClockUnavailable()&&state.request&&W.jsx(`button`,{className:`soft`,onClick:()=>C(`Уточнить время`,{...x,minutes:String(SmClock.defaultClockMinutes(x,r)),note:r?.note||``}),children:`Уточнить часы`}),
  !r&&!state.start&&!state.request&&!smClockUnavailable()&&W.jsx(`small`,{children:`Отметку можно поставить не раньше чем за два часа до начала.`})
 ]});
}
function smClockScreen(){
 const rows=smClockRows().slice().sort((x,y)=>Number(y.status===`pending`)-Number(x.status===`pending`)||String(y.updatedAt).localeCompare(String(x.updatedAt)));
 return W.jsxs(W.Fragment,{children:[
  A(T?`Учёт времени`:`Мои отметки`),
  W.jsx(`p`,{children:T?`Фактические часы попадут в расчёт только после подтверждения.`:`Отметьте начало и конец в карточке смены. Здесь видны отправленные часы.`}),
  smClockUnavailable()&&W.jsx(`p`,{role:`status`,children:clockState.error||`Загружаем отметки…`}),
  !smClockUnavailable()&&!rows.length&&an(`Отметок пока нет`),
  ...rows.map(r=>{const x=w.shifts[r.shiftId];const title=uh(x.date)+` · `+(T?(et[x.person]?.name||x.role):ig(x));
   return W.jsx(`section`,{children:W.jsx(G,{tip:(SmClock.clockStatus[r.status]||`Отметки`)+(Number.isInteger(r.requestedMinutes)?` · `+vh(r.requestedMinutes/60):``),children:title,click:()=>C(T?`Проверить отметки`:`Моя смена`,{...x,k:r.shiftId,minutes:String(SmClock.defaultClockMinutes(x,r)),clockVersion:r.version,note:``})})},r.shiftId);
  })
 ]});
}
