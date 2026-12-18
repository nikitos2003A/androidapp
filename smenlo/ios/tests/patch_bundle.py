from pathlib import Path
root=Path(__file__).resolve().parents[1]
assets=root/'Smenlo/Web/assets'
original=assets/'index-DDMVCfqZ.js'
src=original.read_bytes()
# Integrity of the supplied APK and its entries is checked by prepare_assets and verify_source.
s=src.decode()
cut=s.index('),eg=localStorage;')
a,b=s[:cut],s[cut:]
def sub(old,new):
 global b
 if b.count(old)!=1: raise ValueError(f'Expected one target, found {b.count(old)}: {old[:125]}')
 b=b.replace(old,new,1)
sub('[ge,_e]=_.useState(``)', '[ge,_e]=_.useState(()=>eg.demo===`1`?(eg.smenloDemoRole||``):``)')
sub('_e(``),p(``)', 'eg.smenloDemoRole=``,_e(``),p(``)')
sub('_e(e),p(``)', 'eg.smenloDemoRole=e,_e(e),p(``)')
sub('eg.demo=``,eg.site=``,location.reload()', 'delete eg.smenloDemoRole,eg.demo=``,eg.site=``,location.reload()')
sub('let O=(e,t,n,r={})', '''const [otherSites,smSetSites]=_.useState({key:``,docs:[],partial:false}),smPrev=_.useRef(null);
function smStatus(offer){return Sm12.replacementLabel(offer,Ee,Date.now(),w?.zone)}
_.useEffect(()=>{
 if(!w||!o){smPrev.current=null;return}
 const key=(n?.user.id||`demo`)+`:`+o+`:`+(Ee||`manager`);
 const next=ng(w.offers||{});
 if(smPrev.current?.key===key){
   const count=Sm12.replacementUpdate(smPrev.current.offers,next,Ee,T,w.zone);
   if(count)be(`Замены: есть обновления. Откройте «Биржа → Замены».`);
 }
 smPrev.current={key,offers:next};
},[o,n?.user.id,Ee,T,w?.offers]);
_.useEffect(()=>{
 if(!w||!T||![`Новая смена`,`Подготовить неделю`,`Отклики сотрудников`,`Черновик недели`,`Проверить черновик`].includes(f))return;
 let live=true;
 const subset=i.filter(x=>x.id!==o&&x.company===w.company);
 const key=(n?.user.id||`demo`)+`:`+o;
 smSetSites({key,docs:[],partial:subset.length>0});
 if(e){smSetSites({key,docs:subset.map(x=>we()[x.id]).filter(Boolean),partial:false});return}
 (async()=>{
  const results=[];
  for(let ix=0;ix<Math.min(16,subset.length);ix+=4){
   results.push(...await Promise.allSettled(subset.slice(ix,Math.min(ix+4,16)).map(x=>tg(`read`,{site:x.id}))));
   if(!live)return;
  }
  if(live)smSetSites({key,docs:results.filter(x=>x.status===`fulfilled`&&x.value?.manager&&x.value?.doc).map(x=>x.value.doc),partial:subset.length!==results.length||results.some(x=>x.status!==`fulfilled`||!x.value?.manager)});
 })();
 return()=>{live=false};
},[o,n?.user.id,e,T,f]);
function smIssues(doc,draft,id){return Sm12.scheduleIssues(doc,draft,id,otherSites.key===(n?.user.id||`demo`)+`:`+o?otherSites.docs:[])}
function smCopyPreview(doc,apply=false){
 const copy=apply?doc:ng(doc), candidates=mt.filter(x=>rt.includes(ch(x.date,7)));
 let assigned=0,skipped=0,possible=0;
 for(const x of candidates){
  const next={person:x.person,date:ch(x.date,7),start:x.start,end:x.end};
  const problems=smIssues(copy,next);
  if(problems.errors.length){skipped++;continue}
  try{Sh(copy,next);assigned++;if(problems.warnings.length)possible++;}catch{skipped++;}
 }
 return {assigned,skipped,possible};
}
function smFile(text){
 if(window.Device)return window.Device.exportCSV(text);
 const url=URL.createObjectURL(new Blob([String.fromCharCode(65279)+text],{type:`text/csv`}));
 const link=document.createElement(`a`);link.href=url;link.download=`Сменло-факт-`+D.slice(0,7)+`.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function smActualSummary(rows,manage){
 const past=rows.filter(x=>hh(x)<=E);const confirmed=past.filter(x=>Sm12.actualMinutes(x)!==null);
 return W.jsxs(`section`,{className:`sm-fact`,children:[
  W.jsx(`h3`,{children:`План и факт`}),
  W.jsx(`p`,{children:`Подтверждено смен: `+confirmed.length+` из `+past.length}),
  W.jsx(`p`,{children:`По подтверждённым часам: `+yh(confirmed.reduce((n,x)=>n+(Sm12.payoutKopecks(x)||0),0)/100)}),
  ...past.slice(-160).reverse().map(x=>W.jsx(G,{tip:`План `+vh(Sm12.planMinutes(x)/60)+` · `+(Sm12.actualMinutes(x)===null?`Факт не подтверждён`:`Факт `+vh(Sm12.actualMinutes(x)/60)),after:Sm12.payoutKopecks(x)===null?undefined:yh(Sm12.payoutKopecks(x)/100),click:manage?()=>C(`Подтвердить часы`,{...x,minutes:String(Sm12.actualMinutes(x)??Sm12.planMinutes(x))}):undefined,children:uh(x.date)+` · `+(et[x.person]?.name||x.role)},x.k)),
  past.length>160&&W.jsx(`small`,{children:`Показаны последние 160 смен. CSV содержит весь период.`}),
  manage&&W.jsx(`button`,{className:`soft`,onClick:()=>xe(()=>smFile(Sm12.actualCSV(past,et))),children:`Скачать CSV по факту`})
 ]});
}
let O=(e,t,n,r={})''')
sub('let e=f===`Предложить смену`;return dt.length?', 'let e=f===`Предложить смену`,sm=e?{errors:[],warnings:[]}:smIssues(w,j,M);return dt.length?')
sub('e&&W.jsx(G,{tip:`Срочное предложение на 30 минут или до начала смены`','...sm.errors.map((line,key)=>W.jsx(`p`,{className:`sm-error`,role:`alert`,children:line},`er`+key)),...sm.warnings.map((line,key)=>W.jsx(`p`,{className:`sm-warning`,children:line},`wa`+key)),!e&&otherSites.partial&&W.jsx(`small`,{children:`Не все локации доступны для проверки.`}),e&&W.jsx(G,{tip:`Срочное предложение на 30 минут или до начала смены`')
sub('A(`График смен`),W.jsxs(`div`,{className:`line`','A(`График смен`),W.jsx(`section`,{children:W.jsx(G,{icon:cp,tip:`Распределение без публикации`,click:()=>C(`Черновик недели`,{week:SmDraft.monday(D),start:w.templates[0]?.start||`10:00`,end:w.templates[0]?.end||`18:00`,limit:`40`,strict:false,copyNeeds:false}),children:`Черновик недели`})}),W.jsxs(`div`,{className:`line`')
sub('}else{Sh(t,{date:n,start:r,end:i,person:a,rate:M&&w.shifts[M].person===a?w.shifts[M].rate:void 0},M);','''}else{const check=smIssues(t,j,M);if(check.errors.length)throw Error(check.errors[0]);const prev=M?t.shifts[M]:null;Sh(t,{date:n,start:r,end:i,person:a,rate:prev&&prev.person===a?prev.rate:void 0},M);if(prev&&prev.person===a&&prev.date===n&&prev.start===r&&prev.end===i&&Sm12.actualMinutes(prev)!==null)t.shifts[M].actualMinutes=prev.actualMinutes;''')
sub('M&&W.jsxs(W.Fragment,{children:[W.jsx(G,{icon:pm,click:()=>xe(()=>Tn(j)),children:`Найти замену`})','M&&W.jsxs(W.Fragment,{children:[T&&hh(j)<=E&&W.jsx(G,{click:()=>C(`Подтвердить часы`,{...j,minutes:String(Sm12.actualMinutes(j)??Sm12.planMinutes(j))}),children:`Подтвердить часы`}),W.jsx(G,{icon:pm,click:()=>xe(()=>Tn(j)),children:`Найти замену`})')
start=b.index('case`Подготовить неделю`:')
end=b.index('case`Моя смена`:',start)
b=b[:start]+'''case`Подтвердить часы`:{if(!T||!w.shifts[M]||hh(w.shifts[M])>E)return an(`Часы может подтвердить управляющий после смены`);return Cn(W.jsxs(W.Fragment,{children:[W.jsx(`p`,{children:`План: `+Sm12.planMinutes(w.shifts[M])+` мин`}),O(`minutes`,`Фактически отработано, мин`,null,{type:`number`,min:0,max:1440,step:1})]}),`Подтвердить часы`,()=>ot(doc=>{const x=doc.shifts[M];if(!x||hh(x)>E)throw Error(`Смена ещё не завершена`);x.actualMinutes=Sm12.parseActual(j.minutes)},`Подтверждены часы · `+uh(j.date)));}case`Черновик недели`:{
 if(!T)return an(`Черновик доступен управляющему`);
 return Cn(W.jsxs(W.Fragment,{children:[
 W.jsx(`p`,{children:`Смены подбираются по плану укомплектованности выбранной недели. Уже назначенные смены сохранятся.`}),
 O(`week`,`Любой день нужной недели`,null,{type:`date`}),
 O(`start`,`Начало смены`,null,{type:`time`}),O(`end`,`Окончание смены`,null,{type:`time`}),
 O(`limit`,`Лимит часов на сотрудника за неделю`,null,{type:`number`,min:1,max:80,step:1}),
 W.jsxs(`label`,{className:`sm-option`,children:[W.jsx(`input`,{type:`checkbox`,checked:!!j.strict,onChange:e=>h({...j,strict:e.target.checked})}),`Брать только тех, кто отметил «Могу»`]}),
 W.jsxs(`label`,{className:`sm-option`,children:[W.jsx(`input`,{type:`checkbox`,checked:!!j.copyNeeds,onChange:e=>h({...j,copyNeeds:e.target.checked})}),`Если нет плана на день, взять потребность предыдущей недели`]}),
 otherSites.partial&&W.jsx(`small`,{children:`Другие локации ещё проверяются или недоступны. Учитывается график выбранной локации.`})
 ]}),`Показать черновик`,()=>{const v=SmDraft.buildWeeklyDraft(w,j,{sites:otherSites.docs});C(`Проверить черновик`,{...j,preview:v,mark:SmDraft.draftFingerprint(v)})});
}case`Проверить черновик`:{
 if(!T||!j.preview)return an(`Частный черновик доступен управляющему`);
 const pv=j.preview,unfilled=pv.gaps.reduce((n,x)=>n+x.count,0);
 return W.jsxs(W.Fragment,{children:[
 W.jsx(`p`,{children:w.name+` · `+uh(pv.first)+`–`+uh(pv.until)}),
 W.jsx(`p`,{children:`Предложено смен: `+pv.additions.length+` · Незаполненных мест: `+unfilled}),
 W.jsx(`p`,{children:`Пока ничего не назначено. Публикация добавит только перечисленные смены.`}),
 otherSites.partial&&W.jsx(`small`,{children:`Не все локации доступны для проверки.`}),
 ...pv.additions.map((row,key)=>W.jsx(G,{tip:uh(row.date)+` · `+ig(row)+` · `+row.role+(row.marked?``:` · Нет отметки доступности`)+(row.warnings.length?` · `+row.warnings[0]:``),children:row.name},`auto-`+key)),
 ...pv.gaps.map((row,key)=>W.jsx(`p`,{className:`sm-warning`,children:uh(row.date)+` · `+row.role+`: `+row.count+` · `+SmDraft.formatGap(row.reasons)},`gap-`+key)),
 pv.noPlan.length>0&&W.jsx(`small`,{children:`Нет плана на `+pv.noPlan.map(x=>uh(x)).join(`, `)+`. Укажите потребность в «Укомплектованности».`}),
 pv.additions.length>0&&k(`Опубликовать предложенные смены`,()=>ot(doc=>{
   const live=SmDraft.buildWeeklyDraft(doc,j,{sites:otherSites.docs});
   if(!live.additions.length||SmDraft.draftFingerprint(live)!==j.mark)throw Error(`Условия изменились. Перестройте черновик перед публикацией.`);
   for(const {date,start,end,person} of live.additions)Sh(doc,{date,start,end,person});
 },`Опубликован черновик недельного графика`)),
 W.jsx(`button`,{className:`soft`,onClick:()=>C(`Черновик недели`,j),children:`Изменить параметры`})
 ]});
}case`Подготовить неделю`:{const preview=smCopyPreview(w);return W.jsxs(W.Fragment,{children:[W.jsx(`p`,{children:`Скопировать смены прошлой недели? Существующие смены сохранятся. Пересечения и недоступные дни будут пропущены.`}),W.jsx(`p`,{children:`Будет добавлено: `+preview.assigned+`. Пропущено: `+preview.skipped+`.`}),preview.possible>0&&W.jsx(`p`,{className:`sm-warning`,children:`В других локациях есть возможные совпадения по имени: `+preview.possible+`. Проверьте расписание перед копированием.`}),otherSites.partial&&W.jsx(`small`,{children:`Не все локации доступны для проверки.`}),k(`Скопировать`,()=>ot(doc=>{const r=smCopyPreview(doc,true);if(!r.assigned)throw Error(`Нет подходящих смен. Пропущено: `+r.skipped);be(`Добавлено: `+r.assigned+`. Пропущено: `+r.skipped)},`График скопирован`))]});}'''+b[end:]
sub('hh(j)>E&&k(`Найти замену`,()=>Tn(j))','''Sm12.actualMinutes(j)!==null&&W.jsx(`p`,{children:`Подтверждено: `+vh(Sm12.actualMinutes(j)/60)+` · `+yh((Sm12.payoutKopecks(j)||0)/100)}),(()=>{const active=Ct.find(([,x])=>x.shift===j.k&&x.person===Ee&&x.status===`open`);return active?W.jsx(`p`,{children:smStatus(active[1])}):hh(j)>E&&k(`Найти замену`,()=>Tn(j))})()''')
sub('t.name}),W.jsx(`progress`,{max:bt(n)||1,value:bt(r)})]},e)})})]})}function yn()', 't.name}),W.jsx(`progress`,{max:bt(n)||1,value:bt(r)})]},e)})}),smActualSummary(n,T)]})}function yn()')
sub('after:T?t.replies.length+` откл.`:t.replies.includes(Ee)?W.jsx(H,{}):W.jsx(gp,{})','after:t.shift?(T?t.replies.length+` откл. · Открыта`:smStatus(t)):T?t.replies.length+` откл.`:t.replies.includes(Ee)?W.jsx(H,{}):W.jsx(gp,{})')
sub('!e.length&&an(ue?`Запросов на замену нет`:`Пока нет свободных смен`)]}),W.jsx(`h3`,{children:`Последние действия`})', '''!e.length&&an(ue?`Открытых запросов на замену нет`:`Пока нет свободных смен`)]}),ue&&W.jsxs(`section`,{children:[W.jsx(`h3`,{children:T?`История замен`:`Мои замены`}),...Ct.filter(([,x])=>x.shift&&(T?x.status!==`open`:x.person===Ee||x.selected===Ee||x.replies?.includes(Ee))).slice(-50).reverse().map(([key,x])=>W.jsx(G,{tip:uh(x.date)+` · `+ig(x),children:smStatus(x)},key))]}),W.jsx(`h3`,{children:`Последние действия`})''')
sub('j.person===Ee?`Вы запросили замену`:k(', 'j.shift&&W.jsx(`p`,{children:smStatus(j)}),j.person===Ee?`Вы запросили замену`:k(')
sub('click:()=>xe(()=>ot(t=>Ch(t,M,e),`Назначен сотрудник · `+et[e].name)),children:et[e]?.name', '''click:()=>C(`Подтвердить отклик`,{...j,candidate:e}),children:et[e]?.name''')
sub('case`Материал`:return', '''case`Подтвердить отклик`:{const check=smIssues(w,{...j,person:j.candidate},j.shift);return W.jsxs(W.Fragment,{children:[W.jsx(`p`,{children:`Назначить: `+(et[j.candidate]?.name||``)+` · `+uh(j.date)+` `+ig(j)}),...check.errors.map((msg,ix)=>W.jsx(`p`,{className:`sm-error`,children:msg},ix)),...check.warnings.map((msg,ix)=>W.jsx(`p`,{className:`sm-warning`,children:msg},ix)),!check.errors.length&&k(`Подтвердить назначение`,()=>ot(t=>Ch(t,M,j.candidate),`Назначен сотрудник · `+et[j.candidate]?.name))]});}case`Материал`:return''')
a='import * as Sm12 from "./schedule-v12.js";\nimport * as SmDraft from "./weekly-draft.js";\n'+a
# Preserve the original entrypoint basename for lazy chunk back-imports.
original.write_text(a+b,encoding='utf-8')
