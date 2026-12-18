const dates=/^\d{4}-\d{2}-\d{2}$/, times=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
export function minutesOf(value){return times.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):null}
export function planMinutes(shift){
 const a=minutesOf(shift.start),b=minutesOf(shift.end);
 return a===null||b===null||a===b?0:(b-a+1440)%1440;
}
const formatters=new Map();
function localTime(zone,stamp){
 let f=formatters.get(zone);
 if(!f){f=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});formatters.set(zone,f);}
 const fields=Object.fromEntries(f.formatToParts(stamp).map(x=>[x.type,x.value]));
 return Date.UTC(+fields.year,+fields.month-1,+fields.day,+fields.hour,+fields.minute);
}
function epoch(zone,local){
 try{
   let result=local;
   for(let i=0;i<4;i++){const delta=local-localTime(zone,result); if(!delta)return result;result+=delta;}
 }catch{}
 return null;
}
export function interval(shift,zone){
 const a=minutesOf(shift.start),b=minutesOf(shift.end);
 if(a===null||b===null||a===b||!dates.test(shift.date))return null;
 const day=Date.parse(shift.date+'T00:00:00Z');
 if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==shift.date)return null;
 const start=epoch(zone,day+a*60000),end=epoch(zone,day+(b+(b<a?1440:0))*60000);
 return start===null||end===null||end<=start?null:[start,end];
}
const overlaps=(a,b)=>a&&b&&a[0]<b[1]&&b[0]<a[1];
const normalize=value=>String(value??'').trim().normalize('NFKC').replace(/\s+/gu,' ').toLocaleLowerCase('ru').replaceAll('ё','е');
export function scheduleIssues(doc, draft, id, other=[]){
 const intervalA=interval(draft,doc.zone);
 const errors=[], warnings=[];
 if(!intervalA||!doc.people?.[draft.person]) return {errors:['Укажите сотрудника, дату и разное время начала и окончания.'],warnings};
 for(const [key,shift] of Object.entries(doc.shifts||{})){
  if(key!==id&&shift.person===draft.person&&overlaps(intervalA,interval(shift,doc.zone))){
   errors.push('У сотрудника уже есть смена '+shift.start+'–'+shift.end+' ('+shift.date+').');break;
  }
 }
 const dayAfter=new Date(Date.parse(draft.date+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 const available=doc.availability?.[draft.person];
 if(available?.[draft.date]==='Не могу'||(draft.end<'24:00'&&draft.end<draft.start&&draft.end!=='00:00'&&available?.[dayAfter]==='Не могу'))errors.push('Сотрудник отметил недоступность в этот день.');
 const name=normalize(doc.people[draft.person]?.name);
 const used=new Set();
 if(name)for(const d of other){
  if(normalize(d.company)!==normalize(doc.company))continue;
  const matching=new Set(Object.entries(d.people||{}).filter(([,p])=>normalize(p.name)===name).map(([k])=>k));
  for(const shift of Object.values(d.shifts||{})){
   if(matching.has(shift.person)&&overlaps(intervalA,interval(shift,d.zone))){
    const line='Возможное совпадение по имени: '+d.name+', '+shift.date+' '+shift.start+'–'+shift.end+' ('+d.zone+').';
    if(!used.has(line)){used.add(line);warnings.push(line);}
    if(warnings.length>=4)return {errors,warnings};
   }
  }
 }
 return {errors,warnings};
}
export function actualMinutes(shift){
 const n=shift?.actualMinutes;
 return Number.isInteger(n)&&n>=0&&n<=1440 ? n : null;
}
export function parseActual(value){
 if(!/^\d{1,4}$/.test(String(value)))throw Error('Введите целое число минут от 0 до 1440.');
 const n=Number(value);
 if(n<0||n>1440)throw Error('Введите целое число минут от 0 до 1440.');
 return n;
}
export function payoutKopecks(shift){
 const min=actualMinutes(shift), rate=Number(shift.rate);
 if(min===null||!Number.isFinite(rate)||rate<0||rate>1000000)return null;
 return Math.round(Math.round(rate*100)*min/60);
}
export function replacementLabel(offer, person, now=Date.now(), zone){
 if(offer.status==='approved')return offer.selected===person?'Вам назначена смена':'Замена подтверждена';
 if(offer.status==='closed')return 'Запрос закрыт';
 if(zone&&(interval(offer,zone)?.[1]??Infinity)<=now)return 'Смена уже завершилась';
 if(offer.replies?.includes(person))return 'Отклик отправлен';
 return 'Ожидает откликов и решения';
}
export function replacementUpdate(before,after,person,manager,zone,now=Date.now()){
 const matching=(a,b)=>!b||a.status!==b.status||(a.replies||[]).length!==(b.replies||[]).length;
 let total=0;
 for(const [id,offer] of Object.entries(after||{})){
  if(!offer.shift||!matching(offer,before?.[id]))continue;
  if(!manager && offer.person!==person && offer.selected!==person && !(offer.status==='open'&&(interval(offer,zone)?.[1]??0)>now&&!before?.[id]))continue;
  total++;
 }
 return total;
}
const esc = value => {
 const str=String(value??'');
 return '"'+str.replace(/^[\t\r\n ]*[=+@-]/u,"'$&").replaceAll('"','""')+'"';
};
export function actualCSV(rows, people) {
 const header=['Сотрудник','Дата','Начало','Окончание','План, мин','Факт, мин','Факт, статус','Ставка ₽/ч','Подтверждено ₽'];
 return [header,...rows.map(s=>[people[s.person]?.name||'',s.date,s.start,s.end,planMinutes(s),actualMinutes(s)??'',actualMinutes(s)===null?'Не подтверждено':'Подтверждено',s.rate,payoutKopecks(s)===null?'':(payoutKopecks(s)/100).toFixed(2).replace('.',',')])].map(r=>r.map(esc).join(';')).join('\r\n');
}
