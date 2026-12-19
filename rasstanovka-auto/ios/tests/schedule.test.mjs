import {test} from 'node:test';
import assert from 'node:assert/strict';
import {actualCSV,actualMinutes,interval,parseActual,payoutKopecks,planMinutes,replacementLabel,replacementUpdate,scheduleIssues} from '../Smenlo/Web/assets/schedule-v12.js';
const shift={date:'2026-12-18',start:'22:00',end:'06:00',person:'a',rate:300};
const doc={company:'Test',name:'A',zone:'Europe/Moscow',people:{a:{name:'Анна Орлова'}},shifts:{},availability:{}};
test('hours cover overnight; equal times are not a 24h shift',()=>{
 assert.equal(planMinutes(shift),480);
 assert.equal(planMinutes({...shift,end:'22:00'}),0);
 assert.equal(interval({...shift,date:'2026-02-31'},doc.zone),null);
 assert.deepEqual(interval(shift,doc.zone).map(t=>new Date(t).toISOString()),['2026-12-18T19:00:00.000Z','2026-12-19T03:00:00.000Z']);
});
test('overlap excludes adjacent slots and the edited shift, overnight availability checked',()=>{
 const data={...doc,shifts:{one:shift}};
 assert.equal(scheduleIssues(data,{...shift,date:'2026-12-19',start:'05:00',end:'07:00'}).errors.length,1);
 assert.equal(scheduleIssues(data,{...shift,date:'2026-12-19',start:'06:00',end:'07:00'}).errors.length,0);
 assert.equal(scheduleIssues(data,shift,'one').errors.length,0);
 assert.equal(scheduleIssues({...doc,availability:{a:{'2026-12-19':'Не могу'}}},shift).errors.length,1);
});
test('another site with a matching name is advisory and respects time zones',()=>{
 const other={...doc,name:'B',zone:'Asia/Vladivostok',people:{x:{name:' анна  ОРЛОВА '}},shifts:{x:{...shift,person:'x',date:'2026-12-19',start:'06:00',end:'07:00'}}};
 const a=scheduleIssues(doc,shift,undefined,[other]);
 assert.deepEqual(a.errors,[]);assert.equal(a.warnings.length,1);assert.match(a.warnings[0],/B/);
});
test('actual amount rounded to kopecks, with zero and unconfirmed distinct',()=>{
 assert.equal(payoutKopecks(shift),null);assert.equal(payoutKopecks({...shift,actualMinutes:0}),0);
 assert.equal(payoutKopecks({...shift,rate:299.99,actualMinutes:61}),30499);
 assert.equal(parseActual('0'),0);for(const n of ['',-1,1441,'1.2'])assert.throws(()=>parseActual(n));
 assert.equal(actualMinutes({...shift,actualMinutes:0}),0);
});
test('CSV distinguishes unconfirmed and neutralizes spreadsheet formulas',()=>{
 const a=actualCSV([shift,{...shift,actualMinutes:0}],{a:{name:'  =HYPERLINK("test")'}});
 assert.match(a,/Не подтверждено/);assert.match(a,/Подтверждено/);assert.match(a,/"'  =HYPERLINK\(""test""\)"/);assert.match(a,/"0,00"/);
});
test('replacement notifications only reflect relevant visible changes',()=>{
 const open={...shift,shift:'old',status:'open',replies:[]};
 const approved={...open,status:'approved',selected:'b'};
 assert.equal(replacementLabel(approved,'b'),'Вам назначена смена');
 assert.equal(replacementLabel(approved,'a'),'Замена подтверждена');
 assert.equal(replacementLabel({...open,replies:['b']},'b'),'Отклик отправлен');
 assert.equal(replacementUpdate({x:open},{x:approved},'a',false,doc.zone),1);
 assert.equal(replacementUpdate({x:open},{x:approved},'z',false,doc.zone),0);
 assert.equal(replacementUpdate({x:approved},{x:approved},'b',false,doc.zone),0);
});
