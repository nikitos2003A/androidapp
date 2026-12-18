import {interval, planMinutes, scheduleIssues} from './schedule-v12.js';

const MS_DAY=86400000, MAX_SHIFTS=140;
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
const parseDay=s=>{
 const d=Date.parse(s+'T00:00:00Z');
 return datePattern.test(s)&&Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===s?d:NaN;
};
const dayString=n=>new Date(n).toISOString().slice(0,10);
export function plusDays(date,days) {
 const d=parseDay(date);
 return Number.isFinite(d)?dayString(d+days*MS_DAY):'';
}
export function monday(date){
 const d=parseDay(date);
 if(!Number.isFinite(d))return '';
 return dayString(d-((new Date(d).getUTCDay()+6)%7)*MS_DAY);
}
const isObject=x=>x&&typeof x==='object'&&!Array.isArray(x);
const safeSet=(o,k)=>Object.prototype.hasOwnProperty.call(o,k)?o[k]:undefined;
const compare=(a,b)=>a===b?0:a<b?-1:1;
const reasons={none:'нет подходящих сотрудников',unavailable:'сотрудники недоступны',busy:'есть смена или пересечение',limit:'достигнут лимит часов',unknown:'нет отметки «Могу»',time:'время уже прошло или некорректно',mixed:'разные ограничения',cap:'достигнут предел размера черновика',skills:'нет доступного сотрудника со всеми допусками'};
export function formatGap(codes){ return codes.map(c=>reasons[c]||c).join('; '); }

// Count paid planned minutes on the assigned shift's start day, matching the existing calendar.
function weekLoad(doc,first,last){
 const totals=new Map();
 for(const [,s] of Object.entries(doc.shifts||{})){
  if(s.date<first||s.date>last)continue;
  totals.set(s.person,(totals.get(s.person)||0)+planMinutes(s));
 }
 return totals;
}

export function buildWeeklyDraft(doc,config,extra={}) {
 if(!isObject(doc)||!isObject(doc.people)||!isObject(doc.shifts))throw Error('Не удалось прочитать график локации.');
 const first=monday(String(config.week||''));
 const {start,end}=config;
 if(!first||!planMinutes({start,end}))throw Error('Укажите неделю и разное время начала и окончания.');
 const limit=Number(config.limit);
 if(!/^\d{1,2}$/.test(String(config.limit))||!Number.isInteger(limit)||limit<1||limit>80)throw Error('Лимит должен быть от 1 до 80 часов в неделю.');
 const until=plusDays(first,6),days=Array.from({length:7},(_,i)=>plusDays(first,i));
 const now=extra.now??Date.now(), weekly=weekLoad(doc,first,until), peopleList=Object.entries(doc.people)
  .filter(([id,p])=>id&&isObject(p)&&p.type!=='Управляющий'&&typeof p.role==='string');
 const existing=Object.entries(doc.shifts), additions=[], gaps=[], noPlan=[], coverage=[];
 const working={...doc,shifts:{...doc.shifts}};
 const max=limit*60;
 let dense=false;
 for(const date of days){
  const own=safeSet(doc.needs||{},date);
  const old=config.copyNeeds?safeSet(doc.needs||{},plusDays(date,-7)):null;
  const needs=isObject(own)?own:isObject(old)?old:null;
  if(!needs||!Object.values(needs).some(n=>Number.isInteger(n)&&n>0)){ noPlan.push(date);continue; }
  const inDate=existing.filter(([,s])=>s.date===date);
  const assignedOnDate=new Set(inDate.map(([,s])=>s.person));
  const group=Object.entries(needs).filter(([role,n])=>role.trim()&&Number.isInteger(n)&&n>0)
    .sort(([x],[y])=>compare(x,y));
  for(const [role,count] of group){
   const roleShifts=inDate.filter(([,s])=>s.role===role);
   const initial=new Set(roleShifts.map(([,s])=>s.person)).size;
   const needed=Math.max(0,count-initial);
   const raw=safeSet(extra.requirements||{},role);
   const required=Array.isArray(raw)?[...new Set(raw.filter(x=>['opening','closing','mentor'].includes(x)))].sort(compare):[];
   const hasSkills=id=>{const assigned=safeSet(extra.qualifications||{},id);return !required.length||Array.isArray(assigned)&&required.every(x=>assigned.includes(x));};
   let satisfied=!required.length||roleShifts.some(([,s])=>Object.prototype.hasOwnProperty.call(doc.people,s.person)&&hasSkills(s.person));
   const shape={date,start,end,role};
   const range=interval(shape,doc.zone);
   const noteMissing=()=>{if(!satisfied&&range&&range[0]>now)coverage.push({date,role,skills:required});};
   if(!needed){noteMissing();continue;}
   if(group.length>25||count>500){throw Error('Проверьте размер плана: не больше 25 должностей и 500 мест в день на должность.');}
   if(!range||range[0]<=now){gaps.push({date,role,count:needed,reasons:['time']});noteMissing();continue;}
   const matching=peopleList.filter(([,p])=>p.role===role);
   let filled=0;const why=new Set();
   for(let j=0;j<needed;j++){
    if(additions.length>=MAX_SHIFTS){why.add('cap');dense=true;break;}
    if(!matching.length){why.add('none');break}
    const options=[];
    for(const [id,p] of matching){
     const day=safeSet(safeSet(doc.availability||{},id)||{},date);
     if(day==='Не могу'){why.add('unavailable');continue;}
     if(assignedOnDate.has(id)){why.add('busy');continue;}
     if(config.strict&&day!=='Могу'){why.add('unknown');continue;}
     const item={...shape,person:id};
     const check=scheduleIssues(working,item,undefined,extra.sites||[]);
     if(check.errors.length){why.add(check.errors.some(m=>m.includes('недоступность'))?'unavailable':'busy');continue;}
     const load=weekly.get(id)||0, duration=planMinutes(item);
     if(load+duration>max){why.add('limit');continue;}
     options.push({item,name:String(p.name||role),load,duration,marked:day==='Могу',warning:check.warnings,qualified:hasSkills(id)});
    }
    options.sort((a,b)=>(satisfied?0:Number(b.qualified)-Number(a.qualified))||a.warning.length-b.warning.length || Number(b.marked)-Number(a.marked) || a.load-b.load || compare(a.name,b.name) || compare(a.item.person,b.item.person));
    if(!options.length)break;
    const picked=options[0];
    if(!satisfied&&!picked.qualified&&j===needed-1){why.add('skills');break;}
    if(picked.qualified)satisfied=true;
    additions.push({...picked.item,name:picked.name,marked:picked.marked,warnings:picked.warning});
    let temp='draft-'+additions.length;
    while(Object.prototype.hasOwnProperty.call(working.shifts,temp))temp+='x';
    working.shifts[temp]=picked.item;
    weekly.set(picked.item.person,picked.load+picked.duration);
    assignedOnDate.add(picked.item.person);
    filled++;
   }
   noteMissing();
   if(filled<needed)gaps.push({date,role,count:needed-filled,reasons:[...why].sort(compare)});
  }
 }
 return {first,until,additions,gaps,noPlan,dense,coverage};
}
export function draftFingerprint(draft){
 return JSON.stringify([draft.first,draft.until,draft.additions.map(x=>[x.date,x.start,x.end,x.person,x.role,x.marked,x.warnings]),draft.gaps,draft.noPlan,draft.coverage||[]]);
}
