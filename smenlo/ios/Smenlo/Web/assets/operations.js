import {plusDays} from './weekly-draft.js';
import {minutesOf} from './schedule-v12.js';
import {demoId} from './teamwork.js';
const iso=d=>typeof d==='string'&&d.length===10&&plusDays(d,0)===d;
export const fields=['stock','tasks','watch'];
export const shiftLabel={pending:'Нет ответа',confirmed:'Выйдет',declined:'Не может выйти'};
export const issueLabel={periodOpen:'Период ещё не закончился',overlap:'Период пересекается с уже закрытым',openShift:'Смена ещё не закрыта',pendingCorrection:'Время ждёт подтверждения',missingActual:'Подтверждённое время не указано',invalidShift:'Проверьте сотрудника, время и ставку',empty:'В периоде нет смен'};
export const fingerprint=s=>JSON.stringify([s.person,s.date,s.start,s.end]);
export function demoList(state,doc,person,manager,today){
 const shifts=Object.entries(doc.shifts||{}).filter(([,s])=>s.person&&iso(s.date)&&s.date>=today&&s.date<=plusDays(today,21)&&(manager||s.person===person)).map(([id,s])=>{
  const r=state.responses?.[id];return {id,person:s.person,date:s.date,start:s.start,end:s.end,status:r?.fingerprint===fingerprint(s)?r.status:'pending'};
 }).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
 return {shifts,tasks:[...(state.tasks||[])].sort((a,b)=>Number(a.status==='done')-Number(b.status==='done')||a.due.localeCompare(b.due))};
}
export function demoWrite(op,p,{state,doc,person,manager,today,handoffs}){
 const s=JSON.parse(JSON.stringify(state));
 if(op==='respond'){
  const row=demoList(s,doc,person,false,today).shifts.find(r=>r.id===p.id);
  if(!row||fingerprint(row)!==fingerprint(p.expected)||!['confirmed','declined'].includes(p.status))throw Error('Смена уже изменена или недоступна.');
  s.responses={...s.responses,[p.id]:{status:p.status,fingerprint:fingerprint(row)}};
 }else if(op==='task_create'){
  const h=handoffs.find(r=>r.id===p.handoff);
  if(!h||(!manager&&h.person!==person)||!fields.includes(p.field)||!h[p.field]?.trim()||h.checked?.[p.field]||!Object.prototype.hasOwnProperty.call(doc.people,p.assignee)||!iso(p.due)||p.due<today||p.due>plusDays(today,90))throw Error('Проверьте незавершённый пункт, сотрудника и срок.');
  if(s.tasks?.some(t=>t.handoff===h.id&&t.field===p.field))throw Error('Задача по этому пункту уже создана.');
  s.tasks=[...(s.tasks||[]),{id:demoId(),handoff:h.id,field:p.field,title:h[p.field],assignee:p.assignee,due:p.due,status:'open',author:person||'owner',version:1}];
 }else if(op==='task_update'){
  const task=s.tasks?.find(t=>t.id===p.id);
  if(!task||(!manager&&task.assignee!==person)||task.version!==p.version||!['done','open'].includes(p.status))throw Error('Задача изменилась или недоступна.');
  task.status=p.status;task.version++;
 }else throw Error('Неизвестное действие.');
 return s;
}
export function periodRange(from,to){
 if(!iso(from)||!iso(to)||to<from||to>plusDays(from,61))throw Error('Выберите период от 1 до 62 дней.');
 return {from,to};
}
export function demoPayroll(state,doc,clocks,from,to,today){
 periodRange(from,to);
 const saved=state.periods?.find(x=>x.from===from&&x.to===to);if(saved)return saved;
 const issues=[],totals={shifts:0,minutes:0,payoutKopecks:0}, people={};
 const flag=(code,fields={})=>issues.push({code,...fields});
 if(state.periods?.some(r=>r.from<=to&&r.to>=from))flag('overlap');
 if(to>=today)flag('periodOpen');
 const shifts=Object.entries(doc.shifts||{}).filter(([,x])=>x.date>=from&&x.date<=to);
 if(!shifts.length)flag('empty');
 for(const [shiftId,row] of shifts){
  const {person,date,actualMinutes:minutes}=row,name=doc.people?.[person]?.name||'',rate=Number(row.rate),detail={shiftId,person,name,date};
  const clock=clocks.find(x=>x.shiftId===shiftId&&x.person===person);
  if(!name||row.rate===null||row.rate===''||!Number.isFinite(rate)||rate<0||rate>1e6||minutesOf(row.start)===null||minutesOf(row.end)===null||row.start===row.end){flag('invalidShift',detail);continue;}
  if(clock?.status==='working'){flag('openShift',detail);continue;}
  if(clock?.status==='pending'){flag('pendingCorrection',detail);continue;}
  if(!Number.isInteger(minutes)||minutes<0||minutes>1440){flag('missingActual',detail);continue;}
  const item=people[person]??={person,name,shifts:0,minutes:0,payoutKopecks:0};
  const value=Math.round(Math.round(rate*100)*minutes/60);
  for(const entry of [item,totals]){entry.shifts++;entry.minutes+=minutes;entry.payoutKopecks+=value;}
 }
 const view={from,to,status:'preview',canClose:issues.length===0,totals,people:Object.values(people),issues:issues.slice(0,53),issueCount:issues.length};
 return {...view,token:JSON.stringify([view,shifts])};
}
const csv=v=>{
 let s=String(v??'');
 if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
};
export function payrollCSV(x){
 if(x.status!=='closed')throw Error('Сначала закройте расчётный период.');
 const rub=n=>(n/100).toFixed(2).replace('.',',');
 const data=[['Начало','Конец','Сотрудник','Смены','Минуты','Сумма, ₽'],...x.people.map(r=>[x.from,x.to,r.name,r.shifts,r.minutes,rub(r.payoutKopecks)]),[x.from,x.to,'ИТОГО',x.totals.shifts,x.totals.minutes,rub(x.totals.payoutKopecks)]];
 return data.map(r=>r.map(csv).join(';')).join('\r\n');
}
