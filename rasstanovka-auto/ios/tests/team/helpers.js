const [twState,twSet]=_.useState({key:``,data:null,error:null});
const twKey=(n?.user.id||`demo`)+`:`+o+`:`+(Ee||`owner`);
const twData=twState.key===twKey?twState.data:null;
const twVisible=!!w&&([`leave`,`handoff`,`plan`,`market`,`need`].includes(u)||[`Новая смена`,`Подготовить неделю`,`Отклики сотрудников`,`Подтвердить отклик`,`Черновик недели`,`Проверить черновик`].includes(f));
function twStore(){try{return JSON.parse(eg.smenloTeamwork||`{}`)||{}}catch{return {}}}
async function twRPC(op,fields){
 const {data,error}=await Eh.rpc(`smenlo_teamwork`,{op,p:{site:o,...fields}});
 if(error){if([`PGRST202`,`42883`].includes(error.code))throw Error(`Отпуска и передача смены пока недоступны на сервере.`);throw error;}
 return data;
}
function twVerify(data){
 if(!data||![data.leaves,data.blocked,data.handoffs].every(Array.isArray))throw Error(`Не удалось загрузить данные команды.`);
 return data;
}
_.useEffect(()=>{
 if(!twVisible)return;
 let active=true;
 const read=async()=>{
  if(document.hidden)return;
  try{
   const data=e?SmTeam.filterTeamwork(twStore()[o],Ee,T):twVerify(await twRPC(`list`,{}));
   if(active)twSet({key:twKey,data,error:null});
  }catch(error){if(active)twSet({key:twKey,data:null,error:error.message||`Не удалось загрузить данные команды.`});}
 };
 read();const timer=setInterval(read,18000);
 return()=>{active=false;clearInterval(timer)};
},[twKey,twVisible,c?.rev]);
async function twWrite(op,payload){
 if(!twData)throw Error(`Подождите, идёт загрузка данных.`);
 if(e){
  const store=twStore();
  const state=SmTeam.teamDemo(op,payload,{doc:w,state:store[o],person:Ee,manager:T,today:nt});
  eg.smenloTeamwork=JSON.stringify({...store,[o]:state});
  twSet({key:twKey,data:SmTeam.filterTeamwork(state,Ee,T),error:null});
 }else{
  await twRPC(op,payload);
  try{twSet({key:twKey,data:twVerify(await twRPC(`list`,{})),error:null});}
  catch{twSet({key:twKey,data:null,error:`Действие сохранено. Обновите список, чтобы увидеть его.`});}
 }
 p(``);be(op===`handoff_save`?`Чек-лист передан команде`:op===`leave_request`?`Заявка отправлена`:op===`leave_approve`?`Отсутствие одобрено и учтено в графике`:`Статус заявки обновлён`);
}
function twWarn(draft){
 return (twData?.blocked||[]).some(x=>SmTeam.shiftHitsLeave(draft,x));
}
function twSchedule(doc){return SmTeam.withLeave(doc,twData?.blocked||[]);}
function twAuthor(person){return et[person]?.name||(person===`owner`?`Владелец`:`Участник команды`);}
function twLeaveLabel(kind){return kind===`vacation`?`Отпуск`:`Отгул`;}
const twLeaveTitle=`Отпуска и отгулы`,twHandoffTitle=`Передача смены`;
function twLoading(){return W.jsx(`p`,{role:`status`,children:twState.error||`Загружаем данные…`});}
function twLeave(){
 const x=twData?.leaves||[];
 return W.jsxs(W.Fragment,{children:[
  A(twLeaveTitle,Ee&&twData?`Новая заявка`:``,()=>C(`Запросить отсутствие`,{kind:`Отпуск`,from:nt,to:nt,note:``})),
  W.jsx(`p`,{children:T?`Одобренные даты исключаются из графика. Если смены уже стоят, перенесите их перед одобрением.`:`Подайте заявку и дождитесь решения управляющего. Заявка сама по себе не отменяет вашу смену.`}),
  !twData&&twLoading(),
  twData&&!x.length&&an(`Заявок пока нет`),
  ...x.map(r=>W.jsx(`section`,{children:W.jsx(G,{icon:cp,tip:uh(r.from)+(r.to===r.from?``:`–`+uh(r.to))+` · `+SmTeam.leaveStatus(r.status),children:twLeaveLabel(r.kind)+(T?` · `+twAuthor(r.person):``),click:()=>C(`Заявка на отсутствие`,{id:r.id,twVersion:r.version,note:``})})},r.id))
 ]});
}
function twHandoff(){
 const rows=twData?.handoffs||[];
 return W.jsxs(W.Fragment,{children:[
  A(twHandoffTitle,twData?`Новый чек-лист`:``,()=>{
   const fresh=rows.find(x=>x.person===(Ee||`owner`)&&x.date===nt);
   C(`Чек-лист смены`,fresh?{...fresh}:{date:nt,stock:``,tasks:``,watch:``,checked:{stock:false,tasks:false,watch:false}});
  }),
  W.jsx(`p`,{children:`Чек-листы видит команда локации «`+w.name+`». Редактировать запись может её автор.`}),
  !twData&&twLoading(),
  twData&&!rows.length&&an(`Передач смен пока нет`),
  ...rows.map(r=>W.jsxs(`section`,{className:`sm-handoff`,children:[
   A(uh(r.date)+` · `+twAuthor(r.person),r.person===(Ee||`owner`)&&r.date>=SmDraft.plusDays(nt,-1)&&r.date<=SmDraft.plusDays(nt,1)?`Изменить`:``,()=>C(`Чек-лист смены`,{...r})),
   ...SmTeam.handoffFields.filter(k=>r[k]).map(k=>W.jsxs(`div`,{children:[W.jsx(`b`,{children:(r.checked?.[k]?`✓ `:`○ `)+SmTeam.handoffLabel(k)}),W.jsx(`p`,{children:r[k]})]},k))
  ]},r.id))
 ]});
}
