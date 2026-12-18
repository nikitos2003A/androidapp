import test from 'node:test';
import assert from 'node:assert/strict';
import * as op from '../Smenlo/Web/assets/operations.js';

const today='2026-12-18', past='2026-12-17';
const doc={people:{a:{name:'Аня'},b:{name:'Борис'}},shifts:{
 p:{date:past,person:'a',start:'10:00',end:'18:00',actualMinutes:30,rate:101.01},
 a:{date:today,person:'a',start:'15:00',end:'23:00'},
 b:{date:today,person:'b',start:'15:00',end:'23:00'}
}};
const form={state:{},doc,person:'a',manager:false,today,handoffs:[{id:'one',person:'a',tasks:'Молоко',checked:{tasks:false,watch:true},watch:'Готово'}]};
test('staff sees own assignments only; response resets on reschedule',()=>{
 const row=op.demoList({},doc,'a',false,today).shifts[0];
 assert.equal(row.id,'a');
 assert.equal(op.demoList({},doc,'b',false,today).shifts[0].id,'b');
 const state=op.demoWrite('respond',{id:'a',status:'declined',expected:row},form);
 assert.equal(op.demoList(state,doc,null,true,today).shifts[0].status,'declined');
 const changed=structuredClone(doc);changed.shifts.a.start='16:00';
 assert.equal(op.demoList(state,changed,'a',false,today).shifts[0].status,'pending');
 assert.throws(()=>op.demoWrite('respond',{id:'a',status:'confirmed',expected:row},{...form,doc:changed}));
 assert.throws(()=>op.demoWrite('respond',{id:'b',status:'confirmed',expected:row},form));
});
test('unfinished checklist produces one assigned task; only assignee or manager changes status',()=>{
 const input={handoff:'one',field:'tasks',assignee:'b',due:today};
 assert.throws(()=>op.demoWrite('task_create',{...input,field:'watch'},form));
 assert.throws(()=>op.demoWrite('task_create',{...input,assignee:'other'},form));
 const state=op.demoWrite('task_create',input,form),task=state.tasks[0];
 assert.equal(task.title,'Молоко');
 assert.throws(()=>op.demoWrite('task_create',input,{...form,state}));
 assert.throws(()=>op.demoWrite('task_update',{...task,status:'done'},{...form,state}));
 assert.equal(op.demoWrite('task_update',{...task,status:'done'},{...form,state,person:'b'}).tasks[0].status,'done');
});
test('payroll detects pending correction and sums confirmed minutes to kopecks',()=>{
 const ready=op.demoPayroll({},doc,[],past,past,today);
 assert.equal(ready.canClose,true);
 assert.equal(ready.totals.payoutKopecks,5051);
 const pending=op.demoPayroll({},doc,[{shiftId:'p',person:'a',status:'pending'}],past,past,today);
 assert.equal(pending.canClose,false);
 assert.equal(pending.issues[0].code,'pendingCorrection');
 assert.throws(()=>op.periodRange('2026-02-29','2026-03-01'));
});
test('closed check remains frozen when shift is changed, and overlap is rejected',()=>{
 const initial={...op.demoPayroll({},doc,[],past,past,today),status:'closed'};
 const changed=structuredClone(doc);changed.shifts.p.actualMinutes=240;
 assert.deepEqual(op.demoPayroll({periods:[initial]},changed,[],past,past,today),initial);
 assert.ok(op.demoPayroll({periods:[initial]},changed,[],'2026-12-16',past,today).issues.some(i=>i.code==='overlap'));
});
test('export requires closure and encodes formula-like names as text',()=>{
 const x=op.demoPayroll({},doc,[],past,past,today);
 assert.throws(()=>op.payrollCSV(x));
 x.status='closed';x.people[0].name=' =2+2;"тест"';
 assert.match(op.payrollCSV(x),/"' =2\+2;""тест"""/);
 assert.match(op.payrollCSV(x),/"50,51"/);
});
