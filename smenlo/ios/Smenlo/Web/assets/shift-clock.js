import {actualMinutes,interval,parseActual,planMinutes} from './schedule-v12.js';

const H=3600000, DAY=24*H;
export const clockStatus={
 working:'Смена начата',pending:'Ожидает подтверждения',approved:'Часы подтверждены',rejected:'Нужно уточнить часы'
};
const dateValue=v=>{const t=Date.parse(v);return Number.isFinite(t)?t:null};
export function clockActions(shift,record,zone,now){
 const range=interval(shift,zone);
 if(!range)return {start:false,end:false,request:false};
 const started=dateValue(record?.startAt),ended=dateValue(record?.endAt);
 const withinAfter=now<=range[1]+90*DAY;
 return {
  start:(!record||!record.status)&&now>=range[0]-2*H&&now<range[1],
  end:record?.status==='working'&&started!==null&&now>=started+60000&&now<=started+DAY,
  request:withinAfter&&(ended!==null||now>=range[1])
 };
}
export function localClockTransition({op,site,shiftId,minutes,note,version},{doc,records,person,manager,now}){
 const shift=doc?.shifts?.[shiftId];
 if(!shift||(!manager&&shift.person!==person))throw Error('Смена недоступна.');
 const all=records.filter(x=>x.shiftId!==shiftId||x.person!==shift.person);
 const previous=records.find(x=>x.shiftId===shiftId&&x.person===shift.person);
 const stamp=new Date(now).toISOString();
 const entry={...previous,shiftId,person:shift.person,updatedAt:stamp,version:(previous?.version??0)+1};
 const edit={...doc,shifts:{...doc.shifts}};
 const action=clockActions(shift,previous,doc.zone,now);
 const reason=typeof note==='string'?note.trim():'';
 if(reason.length>400)throw Error('Комментарий не должен быть длиннее 400 символов.');
 if(op==='approve'||op==='reject'){
   if(!manager||previous?.status!=='pending')throw Error('Запрос недоступен для решения.');
   if(previous.version!==version)throw Error('Запрос изменился. Откройте его заново.');
   if(op==='reject')Object.assign(entry,{status:'rejected',decisionNote:reason||null});
   else{
     const approvedMinutes=parseActual(minutes);
     Object.assign(entry,{status:'approved',approvedMinutes,decisionNote:reason||null});
     edit.shifts[shiftId]={...shift,actualMinutes:approvedMinutes};
   }
 }else{
   if(!person||shift.person!==person||manager)throw Error('Отметка доступна сотруднику своей смены.');
   if(op==='start'&&action.start)Object.assign(entry,{status:'working',startAt:stamp});
   else if(op==='end'&&action.end){
    Object.assign(entry,{status:'pending',endAt:stamp,requestedMinutes:Math.min(1440,Math.floor((now-dateValue(previous.startAt))/60000)),note:null,decisionNote:null});
   }else if(op==='request'&&action.request&&reason){
    Object.assign(entry,{status:'pending',requestedMinutes:parseActual(minutes),note:reason,decisionNote:null});
   }else throw Error('Действие недоступно для этой смены.');
 }
 return {doc:edit,records:[entry,...all].slice(0,250)};
}
export function defaultClockMinutes(shift,record){
 return record?.requestedMinutes??actualMinutes(shift)??planMinutes(shift);
}
export function clockText(value,zone){
 const t=dateValue(value);
 if(t===null)return null;
 try{return new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t);}
 catch{return null}
}
