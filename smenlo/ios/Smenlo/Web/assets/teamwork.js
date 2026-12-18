import {plusDays} from './weekly-draft.js';
import {minutesOf} from './schedule-v12.js';

export function demoId(){
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
 return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}
const fields=['stock','tasks','watch'];
const labels={stock:'Запасы и заказ',tasks:'Незавершённые задачи',watch:'Важно для следующей смены'};
const states={pending:'На рассмотрении',approved:'Одобрено',rejected:'Отклонено',cancelled:'Отменено'};
export const leaveStatus=s=>states[s]||'';
export const handoffLabel=s=>labels[s]||'';
export const handoffFields=Object.freeze(fields);
const audienceWhole=(d,n)=>d<=n.to&&n.from<=d;
const valid=d=>typeof d==='string'&&d.length===10&&plusDays(d,0)===d;
export function validateLeave({kind,from,to,note},today){
 if(kind!=='vacation'&&kind!=='dayoff')throw Error('Выберите отпуск или отгул.');
 if(!valid(from)||!valid(to)||from<today||from>plusDays(today,548)||from>to||to>plusDays(from,59))throw Error('Укажите период от 1 до 60 дней, начиная не раньше сегодняшнего дня.');
 if(kind==='dayoff'&&from!==to)throw Error('Отгул оформляется на один день.');
 return {kind,from,to,note:validateNote(note,400)};
}
const validateNote=(s,n)=>{
 if(s!==undefined&&typeof s!=='string')throw Error('Проверьте текст.');
 const value=(s||'').trim();
 if([...value].length>n)throw Error('Сократите текст до '+n+' символов.');
 return value;
};
export function validateHandoff(d,today){
 if(!valid(d.date)||d.date<plusDays(today,-1)||d.date>plusDays(today,1))throw Error('Выберите вчерашний, сегодняшний или завтрашний день.');
 const body=Object.fromEntries(fields.map(k=>[k,validateNote(d[k],300)]));
 if(!fields.some(k=>body[k]))throw Error('Заполните хотя бы один пункт.');
 const checked=Object.fromEntries(fields.map(k=>[k,!!body[k]&&d.checked?.[k]===true]));
 return {...body,checked,date:d.date};
}
export function shiftHitsLeave(shift,range){
 if(!shift||shift.person!==range?.person||!valid(shift.date))return false;
 if(audienceWhole(shift.date,range))return true;
 const start=minutesOf(shift.start),end=minutesOf(shift.end);
 return start!==null&&end!==null&&end>0&&end<start&&audienceWhole(plusDays(shift.date,1),range);
}
export function withLeave(doc,blocked){
 if(!blocked?.length)return doc;
 const availability=Object.assign(Object.create(null),doc.availability);
 for(const x of blocked){
  if(!Object.prototype.hasOwnProperty.call(doc.people||{},x.person)||!valid(x.from)||!valid(x.to)||x.from>x.to)continue;
  const person=availability[x.person]=Object.assign(Object.create(null),availability[x.person]||{});
  for(let d=x.from,i=0;d&&d<=x.to&&i<61;d=plusDays(d,1),i++)person[d]='Не могу';
 }
 return {...doc,availability};
}
export function filterTeamwork(state,person,manager){
 const owner=person||'owner';
 const records=(state?.leaves||[]).filter(x=>manager||x.person===owner);
 return {leaves:records.slice(0,200),blocked:records.filter(x=>x.status==='approved').map(({person,from,to})=>({person,from,to})),handoffs:(state?.handoffs||[]).slice(0,80)};
}
export function teamDemo(op,p,{doc,state={},person,manager,today,now=Date.now(),makeId=demoId}){
 const actor=person||'owner', updatedAt=new Date(now).toISOString();
 let leaves=[...(state.leaves||[])],handoffs=[...(state.handoffs||[])];
 const open=l=>l.status==='pending'||l.status==='approved';
 if(op==='leave_request'){
  if(!person||!Object.prototype.hasOwnProperty.call(doc.people,person))throw Error('Заявку может подать сотрудник локации.');
  const input=validateLeave(p,today);
  if(leaves.some(l=>l.person===person&&open(l)&&l.from<=input.to&&input.from<=l.to))throw Error('Заявка на этот период уже есть.');
  leaves=[{...input,id:makeId(),person,status:'pending',decisionNote:null,version:1,updatedAt},...leaves];
 }else if(['leave_approve','leave_reject','leave_cancel'].includes(op)){
  const r=leaves.find(l=>l.id===p.id);
  if(!r||(!manager&&(op!=='leave_cancel'||r.person!==person)))throw Error('Нет доступа к заявке.');
  if(r.version!==p.version)throw Error('Заявка изменилась. Откройте её заново.');
  if(r.status!=='pending'&&!(manager&&op==='leave_cancel'&&r.status==='approved'))throw Error('Решение уже принято.');
  if(op==='leave_approve'&&Object.values(doc.shifts||{}).some(s=>shiftHitsLeave(s,r)))throw Error('На этот период есть смены. Сначала перенесите или переназначьте их.');
  const status=op==='leave_approve'?'approved':op==='leave_reject'?'rejected':'cancelled';
  leaves=leaves.map(l=>l.id===r.id?{...l,status,decisionNote:validateNote(p.note,400),version:l.version+1,updatedAt}:l);
 }else if(op==='handoff_save'){
  if(!manager&&!Object.prototype.hasOwnProperty.call(doc.people,person))throw Error('Передача доступна участникам локации.');
  const body=validateHandoff(p,today);
  const old=handoffs.find(h=>h.id===p.id);
  if(!p.id&&handoffs.some(h=>h.person===actor&&h.date===body.date))throw Error('На эту дату уже есть ваша передача смены.');
  if(p.id&&(!old||old.person!==actor||old.date!==body.date||old.version!==p.version||old.date<plusDays(today,-1)||old.date>plusDays(today,1)))throw Error('Запись недоступна или уже изменилась.');
  handoffs=[{...body,id:old?.id||makeId(),person:actor,version:(old?.version||0)+1,updatedAt},...handoffs.filter(h=>h.id!==old?.id)];
 }else throw Error('Неизвестное действие.');
 return {leaves,handoffs};
}
