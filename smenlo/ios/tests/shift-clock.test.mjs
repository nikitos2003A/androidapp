import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clockActions,localClockTransition,defaultClockMinutes} from '../Smenlo/Web/assets/shift-clock.js';
const shift={date:'2026-12-18',start:'10:00',end:'18:00',person:'worker',rate:360};
const doc={zone:'UTC',shifts:{s:shift}};
const stamp=h=>Date.parse('2026-12-18T'+h+'Z');
const perform=(op,ctx={},p={})=>localClockTransition({op,site:'site',shiftId:'s',...p},{doc,records:[],person:'worker',manager:false,now:stamp('10:20'),...ctx});
test('start is guarded; start by someone else, early or duplicate rejects',()=>{
 assert.equal(clockActions(shift,null,'UTC',stamp('07:59')).start,false);
 assert.throws(()=>perform('start',{person:'other'}),/недоступна/);
 const first=perform('start');
 assert.equal(first.records[0].status,'working');
 assert.throws(()=>perform('start',{records:first.records}),/недоступно/);
});
test('ending creates a minute-accurate request without changing charges',()=>{
 const first=perform('start'), ended=perform('end',{records:first.records,now:stamp('18:00')});
 assert.equal(ended.records[0].requestedMinutes,460);
 assert.equal(ended.records[0].status,'pending');
 assert.equal(ended.doc.shifts.s.actualMinutes,undefined);
 assert.throws(()=>perform('approve',{records:ended.records},{version:2,minutes:460}),/недоступен/);
});
test('requested change preserves existing fact until manager approval',()=>{
 const old={zone:'UTC',shifts:{s:{...shift,actualMinutes:480}}};
 const req=perform('request',{doc:old,now:stamp('18:01')},{minutes:445,note:'Забыл отметку'});
 assert.equal(req.doc.shifts.s.actualMinutes,480);
 const approved=perform('approve',{doc:old,records:req.records,person:'',manager:true,now:stamp('18:03')},{version:1,minutes:445});
 assert.equal(approved.doc.shifts.s.actualMinutes,445);
 assert.equal(approved.records[0].status,'approved');
 assert.equal(defaultClockMinutes(approved.doc.shifts.s,approved.records[0]),445);
 assert.throws(()=>perform('approve',{doc:old,records:req.records,person:'',manager:true},{version:0,minutes:445}),/изменился/);
});
test('rejection gives reason, closes request and preserves earlier approved hours',()=>{
 const old={zone:'UTC',shifts:{s:{...shift,actualMinutes:480}}};
 const req=perform('request',{doc:old,now:stamp('18:01')},{minutes:445,note:'Причина'});
 const rejected=perform('reject',{doc:old,records:req.records,person:'',manager:true},{version:1,note:'Уточните'});
 assert.equal(rejected.doc.shifts.s.actualMinutes,480);
 assert.equal(rejected.records[0].decisionNote,'Уточните');
 assert.equal(rejected.records[0].status,'rejected');
});
