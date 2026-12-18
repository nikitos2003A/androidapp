import {demoId} from './teamwork.js';
const get=(o,k)=>o&&Object.prototype.hasOwnProperty.call(o,k)?o[k]:undefined;
const labels={opening:'Открытие точки',closing:'Закрытие кассы',mentor:'Наставник'};
export const skills=Object.freeze(Object.keys(labels));
export const label=s=>get(labels,s)||'';
export const skillNames=s=>Array.isArray(s)?s.map(label).filter(Boolean).join(', '):'';
export const eventLabels=Object.freeze({created:'Смена добавлена',updated:'Смена изменена',deleted:'Смена удалена'});
const compact=(r,doc)=>r?{person:r.person,date:r.date,start:r.start,end:r.end,role:r.role,name:get(doc.people,r.person)?.name||''}:null;
const key=r=>r?JSON.stringify([r.person,r.date,r.start,r.end]):null;
export function demoHistory(before,after,items,actor,at){
 const oldShifts=before.shifts||{},newShifts=after.shifts||{};
 const found=[];
 for(const id of new Set([...Object.keys(oldShifts),...Object.keys(newShifts)])){
  const a=compact(get(oldShifts,id),before),b=compact(get(newShifts,id),after);
  if(key(a)===key(b))continue;
  found.push({id:demoId(),kind:a?(b?'updated':'deleted'):'created',shiftId:id,before:a,after:b,actor,at});
 }
 return [...found,...(items||[])].slice(0,100);
}
export function normalizeRoster(data){
 if(!data||!Array.isArray(data.history)||!data.qualifications||Array.isArray(data.qualifications)||!data.requirements||Array.isArray(data.requirements))throw Error('Не удалось прочитать допуски и историю.');
 return data;
}
export function demoRoster(op,p,state,doc){
 const clean=Array.isArray(p.skills)?p.skills.filter(x=>skills.includes(x)):[];
 if(!Array.isArray(p.skills)||new Set(clean).size!==p.skills.length)throw Error('Некорректные допуски.');
 if(op==='qualify'&&get(doc.people,p.person)){
  return {...state,qualifications:{...state.qualifications,[p.person]:clean}};
 }
 if(op==='require'&&(Object.values(doc.people).some(r=>r.role===p.role)||get(state.requirements,p.role))){
  return {...state,requirements:{...state.requirements,[p.role]:clean}};
 }
 throw Error('Запись недоступна.');
}
export function demoCapturePayroll(snapshot,doc){
 return Object.entries(doc.shifts||{}).filter(([,s])=>s.date>=snapshot.from&&s.date<=snapshot.to&&Number.isInteger(s.actualMinutes)).map(([shiftId,s])=>({
  person:s.person,shiftId,date:s.date,start:s.start,end:s.end,minutes:s.actualMinutes,payoutKopecks:Math.round(Math.round(Number(s.rate)*100)*s.actualMinutes/60)
 })).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
}
export function demoReviewList(state,ops,person,manager){
 const all=state.reviews||[];
 const periods=(ops.periods||[]).flatMap(p=>{
  const own=p.people.find(x=>x.person===person);
  if(!own||!own.shifts)return [];
  const {shifts,minutes,payoutKopecks}=own;
  const detail=get(ops.reviewLines,p.id);
  if(!Array.isArray(detail)||!detail.some(r=>r.person===person))return [];
  return [{id:p.id,from:p.from,to:p.to,totals:{shifts,minutes,payoutKopecks},rows:detail.filter(r=>r.person===person).map(({person,...row})=>row),review:all.find(r=>r.period===p.id&&r.person===person)||null}];
 }).reverse();
 return {periods,reviews:manager?[...all].reverse():[]};
}
export function demoReviewWrite(op,p,state,ops,doc,person,manager,now){
 const all=[...(state.reviews||[])];
 const msg=v=>typeof v==='string'&&v.trim().length>0&&[...v.trim()].length<=400?v.trim():null;
 if(op==='request'){
  const period=demoReviewList(state,ops,person,false).periods.find(x=>x.id===p.period),note=msg(p.note);
  if(!period||period.review||!note)throw Error('Укажите комментарий. По периоду доступна одна сверка.');
  all.push({id:demoId(),period:p.period,person,name:get(doc.people,person)?.name,from:period.from,to:period.to,note,status:'pending',version:1,updatedAt:now});
 }else if(op==='resolve'&&manager){
  const i=all.findIndex(r=>r.id===p.id&&r.version===p.version&&r.status==='pending'),reply=msg(p.reply);
  if(i<0||!reply)throw Error('Запись обновилась или комментарий пуст.');
  all[i]={...all[i],reply,status:'resolved',version:all[i].version+1,updatedAt:now};
 }else throw Error('Запись недоступна.');
 return {...state,reviews:all};
}
