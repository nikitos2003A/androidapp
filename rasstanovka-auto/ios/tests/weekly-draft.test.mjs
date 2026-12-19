import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWeeklyDraft,draftFingerprint,monday,plusDays} from '../Smenlo/Web/assets/weekly-draft.js';
const doc=()=>({zone:'Europe/Moscow',company:'Кофе',name:'Центр',people:{a:{name:'Аня',role:'Повар'},b:{name:'Борис',role:'Повар'},c:{name:'Вера',role:'Бармен'},d:{name:'Даня',role:'Повар',type:'Управляющий'}},shifts:{},availability:{},needs:{}});
const settings={week:'2026-12-22',start:'10:00',end:'18:00',limit:40};
const now=Date.parse('2026-12-20T00:00:00Z');
const run=(d,c={},e={})=>buildWeeklyDraft(d,{...settings,...c},{now,...e});
test('Monday and previous week across the year boundary',()=>{
 assert.equal(monday('2027-01-03'),'2026-12-28');
 assert.equal(plusDays('2026-12-28',7),'2027-01-04');
 assert.equal(monday('2026-02-31'),'');
});
test('does not modify data and does not duplicate existing shifts',()=>{
 const d=doc();d.needs['2026-12-21']={Повар:2};d.shifts.old={date:'2026-12-21',person:'a',role:'Повар',start:'10:00',end:'18:00'};
 const original=JSON.stringify(d),r=run(d);
 assert.equal(JSON.stringify(d),original);assert.equal(r.additions.length,1);assert.equal(r.additions[0].person,'b');assert.equal(r.noPlan.length,6);
});
test('fills eligible roles and gives an explicit gap if demand exceeds staff',()=>{
 const d=doc();d.needs['2026-12-21']={Повар:3,Бармен:1,Официант:1};const r=run(d);
 assert.deepEqual(new Set(r.additions.map(x=>x.person)),new Set(['a','b','c']));
 assert.deepEqual(r.gaps.map(x=>[x.role,x.count]),[['Официант',1],['Повар',1]]);
});
test('prefers explicit availability and never assigns unavailable staff',()=>{
 const d=doc();d.needs['2026-12-21']={Повар:2};d.availability.a={'2026-12-21':'Не могу'};d.availability.b={'2026-12-21':'Могу'};
 const r=run(d);assert.deepEqual(r.additions.map(x=>x.person),['b']);assert.equal(r.additions[0].marked,true);assert.ok(r.gaps[0].reasons.includes('unavailable'));
});
test('strict mode leaves candidates without availability signals unassigned',()=>{
 const d=doc();d.needs['2026-12-21']={Повар:1};
 const r=run(d,{strict:true});assert.equal(r.additions.length,0);assert.deepEqual(r.gaps[0].reasons,['unknown']);
});
test('limit counts already assigned and draft hours; balances across the week',()=>{
 const d=doc();d.shifts.old={date:'2026-12-21',person:'a',role:'Повар',start:'10:00',end:'18:00'};
 d.needs['2026-12-22']={Повар:1};d.needs['2026-12-23']={Повар:1};
 const r=run(d,{limit:8});assert.deepEqual(r.additions.map(x=>x.person),['b']);assert.deepEqual(r.gaps[0].reasons,['limit']);
});
test('no-plan carry-forward is explicit, never overwrites set plan',()=>{
 const d=doc();d.needs['2026-12-14']={Бармен:1};d.needs['2026-12-15']={Повар:1};d.needs['2026-12-22']={Повар:0};
 assert.equal(run(d).additions.length,0);
 const r=run(d,{copyNeeds:true});assert.equal(r.additions.length,1);assert.equal(r.additions[0].date,'2026-12-21');assert.equal(r.additions[0].person,'c');
});
test('past days are not offered, even if a plan exists',()=>{
 const d=doc();d.needs['2026-12-21']={Повар:1};const r=run(d,{}, {now:Date.parse('2026-12-21T08:00:00Z')});
 assert.equal(r.additions.length,0);assert.deepEqual(r.gaps[0].reasons,['time']);
});
test('a different accessible location produces an advisory and clean matches are preferred',()=>{
 const d=doc(),o=doc();o.name='Вторая';o.shifts.old={date:'2026-12-21',person:'a',role:'Повар',start:'10:00',end:'18:00'};d.needs['2026-12-21']={Повар:2};
 const r=run(d,{}, {sites:[o]});assert.equal(r.additions[0].person,'b');assert.equal(r.additions[1].warnings.length,1);assert.match(r.additions[1].warnings[0],/Вторая/);
});
test('changed schedule changes the preview fingerprint',()=>{
 const d=doc();d.needs['2026-12-21']={Повар:1};const a=run(d);d.availability[a.additions[0].person]={'2026-12-21':'Не могу'};
 assert.notEqual(draftFingerprint(a),draftFingerprint(run(d)));
 assert.throws(()=>run(d,{limit:81}));
});
