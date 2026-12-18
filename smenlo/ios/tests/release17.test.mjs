import test from 'node:test';
import assert from 'node:assert/strict';
import * as X from '../Smenlo/Web/assets/release17.js';
import {buildWeeklyDraft,draftFingerprint} from '../Smenlo/Web/assets/weekly-draft.js';
const date='2030-01-08', now=Date.parse('2030-01-01T10:00:00Z');
const roster={people:{a:{name:'Аня',role:'Официант',rate:300},b:{name:'Борис',role:'Официант',rate:300}},shifts:{},zone:'UTC',needs:{[date]:{Официант:1}},availability:{}};
const cfg={week:date,start:'10:00',end:'18:00',limit:40},rule={requirements:{Официант:['closing']},qualifications:{b:['closing']},now};
test('draft prioritizes qualified staff; personal availability and workload remain in force',()=>{
 assert.equal(buildWeeklyDraft(roster,cfg,rule).additions[0].person,'b');
 const x=buildWeeklyDraft({...roster,availability:{b:{[date]:'Не могу'}}},cfg,rule);
 assert.equal(x.additions.length,0);
 assert.deepEqual(x.coverage,[{date,role:'Официант',skills:['closing']}]);
 assert.ok(x.gaps[0].reasons.includes('skills'));
});
test('existing complete but unqualified shift is not overwritten; flags explain the gap',()=>{
 const x=buildWeeklyDraft({...roster,shifts:{a:{date,person:'a',role:'Официант',start:'10:00',end:'18:00'}}},cfg,rule);
 assert.equal(x.additions.length,0);
 assert.equal(x.coverage.length,1);
});
test('qualified existing coverage makes other seats flexible; qualification affects fingerprint',()=>{
 const updated={...roster,needs:{[date]:{Официант:2}},shifts:{b:{date,person:'b',role:'Официант',start:'10:00',end:'18:00'}}};
 const ok=buildWeeklyDraft(updated,cfg,rule),no=buildWeeklyDraft(updated,cfg,{...rule,qualifications:{}});
 assert.equal(ok.additions[0].person,'a');
 assert.equal(ok.coverage.length,0);
 assert.notEqual(draftFingerprint(ok),draftFingerprint(no));
});
test('audit snapshots real assignment changes only, preserving historical names',()=>{
 const r={date,person:'a',role:'Официант',start:'10:00',end:'18:00'};
 const initial={...roster,shifts:{x:r}};
 const updated={...roster,shifts:{x:{...r,date:'2030-01-09',person:'b'}}};
 const d=X.demoHistory(initial,updated,[],'Администратор',date)[0];
 assert.equal(d.kind,'updated');assert.equal(d.before.name,'Аня');assert.equal(d.after.name,'Борис');
 assert.equal(X.demoHistory(initial,{...roster,shifts:{x:{...r,actualMinutes:30,rate:450}}},[],'Администратор',date).length,0);
 assert.equal(X.demoHistory(initial,roster,[],'Администратор',date)[0].kind,'deleted');
});
const closed={id:'p',from:date,to:date,people:[{person:'a',payoutKopecks:15000,minutes:30,shifts:1},{person:'b',payoutKopecks:30000,minutes:60,shifts:1}]};
const ops={periods:[closed],reviewLines:{p:[{person:'a',payoutKopecks:15000,minutes:30},{person:'b',payoutKopecks:30000,minutes:60}]}};
test('employee gets only own frozen payroll rows; older periods without details stay private',()=>{
 const own=X.demoReviewList({},ops,'a',false);
 assert.deepEqual(own.periods[0].rows,[{payoutKopecks:15000,minutes:30}]);
 assert.equal(X.demoReviewList({},{periods:[closed]},'a',false).periods.length,0);
 assert.equal(X.demoReviewList({},ops,'foreign',false).periods.length,0);
});
test('one reconciliation and versioned resolution; response does not change snapshots',()=>{
 const st=X.demoReviewWrite('request',{period:'p',note:'Проверьте часы.'},{},ops,roster,'a',false,date);
 assert.equal(X.demoReviewList(st,ops,'b',false).periods[0].review,null);
 const r=st.reviews[0];assert.equal(X.demoReviewList(st,ops,null,true).reviews[0].id,r.id);
 assert.throws(()=>X.demoReviewWrite('request',{period:'p',note:'Повтор'},st,ops,roster,'a',false,date));
 assert.throws(()=>X.demoReviewWrite('resolve',{id:r.id,version:2,reply:'Ответ'},st,ops,roster,null,true,date));
 const next=X.demoReviewWrite('resolve',{id:r.id,version:1,reply:'Проверено'},st,ops,roster,null,true,date);
 const a=X.demoReviewList(next,ops,'a',false).periods[0];
 assert.equal(a.review.reply,'Проверено');assert.equal(a.totals.payoutKopecks,15000);
});
