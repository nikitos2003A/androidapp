import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teamDemo,filterTeamwork,shiftHitsLeave,withLeave,validateLeave,validateHandoff} from '../Smenlo/Web/assets/teamwork.js';
import {buildWeeklyDraft} from '../Smenlo/Web/assets/weekly-draft.js';
const today='2026-12-18';
const doc={zone:'UTC',name:'A',company:'A',shifts:{},people:{a:{name:'А',role:'Повар'},b:{name:'Б',role:'Бармен'}},availability:{a:{[today]:'Могу'}},needs:{'2026-12-21':{Повар:1}}};
const params={doc,today,person:'a',manager:false,now:Date.parse(today+'T01:00Z'),makeId:()=> 'test'};
const leave={kind:'dayoff',from:'2026-12-21',to:'2026-12-21',note:'Личное'};
const handoff={date:today,stock:'Дозаказать молоко',tasks:'',watch:'Касса закрыта',checked:{stock:true,tasks:true,watch:false}};
test('request validates duration, past dates and upcoming day',()=>{
 assert.equal(validateLeave(leave,today).kind,'dayoff');
 assert.throws(()=>validateLeave({...leave,to:'2026-12-22'},today));
 assert.throws(()=>validateLeave({...leave,from:'2026-12-10'},today));
 assert.throws(()=>validateLeave({...leave,kind:'vacation',to:'2027-03-20'},today));
});
test('leave requests are private and same-date duplicates are blocked',()=>{
 const state=teamDemo('leave_request',leave,params);
 assert.equal(state.leaves[0].status,'pending');
 assert.deepEqual(filterTeamwork(state,'b',false).leaves,[]);
 assert.equal(filterTeamwork(state,'',true).leaves[0].note,'Личное');
 assert.throws(()=>teamDemo('leave_request',leave,{...params,state}),/уже есть/);
 assert.throws(()=>teamDemo('leave_approve',{id:'test',version:1},{...params,state}),/Нет доступа/);
});
test('leave approval rejects allocated overnight shifts but midnight endpoint is allowed',()=>{
 const state=teamDemo('leave_request',leave,params);
 const shift={date:'2026-12-20',start:'22:00',end:'02:00',person:'a'};
 assert.equal(shiftHitsLeave(shift,{...leave,person:'a'}),true);
 assert.equal(shiftHitsLeave({...shift,end:'00:00'},{...leave,person:'a'}),false);
 assert.throws(()=>teamDemo('leave_approve',{id:'test',version:1},{...params,state,manager:true,doc:{...doc,shifts:{one:shift}}}),/есть смены/);
});
test('only agreed leave is excluded from draft; revocation restores eligibility',()=>{
 const state=teamDemo('leave_request',leave,params);
 const opts={week:'2026-12-21',start:'10:00',end:'18:00',limit:40};
 const env={now:Date.parse(today+'T01:00Z')};
 assert.equal(buildWeeklyDraft(withLeave(doc,filterTeamwork(state,'',true).blocked),opts,env).additions.length,1);
 const approved=teamDemo('leave_approve',{id:'test',version:1},{...params,state,manager:true});
 assert.equal(buildWeeklyDraft(withLeave(doc,filterTeamwork(approved,'',true).blocked),opts,env).additions.length,0);
 const cancel=teamDemo('leave_cancel',{id:'test',version:2},{...params,state:approved,manager:true});
 assert.equal(buildWeeklyDraft(withLeave(doc,filterTeamwork(cancel,'',true).blocked),opts,env).additions.length,1);
 assert.equal(doc.availability.a[today],'Могу');
});
test('handoff shared only in location state and preserves unchecked empty slots',()=>{
 const state=teamDemo('handoff_save',handoff,params),r=state.handoffs[0];
 assert.equal(filterTeamwork(state,'b',false).handoffs[0].stock,'Дозаказать молоко');
 assert.equal(filterTeamwork(undefined,'b',false).handoffs.length,0);
 assert.equal(validateHandoff(handoff,today).checked.tasks,false);
 assert.throws(()=>teamDemo('handoff_save',{...handoff,id:r.id,version:1},{...params,state,person:'b'}),/недоступна/);
 assert.throws(()=>teamDemo('handoff_save',handoff,{...params,state}),/уже есть/);
 const revised=teamDemo('handoff_save',{...handoff,id:r.id,version:1,stock:'Молоко заказано'},{...params,state});
 assert.equal(revised.handoffs[0].version,2);
});
