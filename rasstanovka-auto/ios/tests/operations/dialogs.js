case 'Ответ на смену':{
 const r=opsData?.shifts.find(x=>x.id===j.id&&x.person===Ee);
 if(!r)return an('Эта смена уже недоступна.');
 return W.jsxs(W.Fragment,{children:[
  W.jsx('p',{children:uh(r.date)+' · '+r.start+'–'+r.end+' · '+opsStatus(r)}),
  k('Выйду',()=>opsRespondAction(r,'confirmed')),
  Sn('Не могу выйти',()=>opsRespondAction(r,'declined'))
 ]});
}case 'Передать задачу':{
 const labels=Object.entries(et).filter(([,x])=>x?.name).map(([id,x])=>[id,x.name+' · '+(x.role||x.type||'Сотрудник')]);
 const counts=Object.fromEntries(labels.map(([,label])=>[label,labels.filter(([,a])=>a===label).length]));
 const choices=labels.map(([id,label],i)=>[id,counts[label]>1?label+' ('+(i+1)+')':label]);
 if(!choices.length)return an('В этой локации нет сотрудников для назначения.');
 return Cn(W.jsxs(W.Fragment,{children:[
  W.jsx('p',{className:'sm-ops',children:j.title}),
  O('assigneeLabel','Ответственный',choices.map(x=>x[1])),
  O('due','Выполнить до',null,{type:'date',min:nt,max:SmDraft.plusDays(nt,90)})
 ]}),'Назначить задачу',()=>{
  const assignee=choices.find(x=>x[1]===j.assigneeLabel)?.[0];
  if(!assignee)throw Error('Выберите ответственного.');
  return opsWrite('task_create',{handoff:j.handoff,version:j.version,field:j.field,assignee,due:j.due});
 });
}case 'Задача смены':{
 const r=opsData?.tasks.find(x=>x.id===j.id);
 if(!r)return an('Задача недоступна.');
 return W.jsxs(W.Fragment,{children:[
  W.jsx('p',{className:'sm-ops',children:r.title}),W.jsx('p',{children:'Ответственный: '+twAuthor(r.assignee)+' · до '+uh(r.due)}),
  W.jsx('p',{children:r.status==='done'?'Выполнено':'Открыто'}),
  (T||Ee===r.assignee)&&k(r.status==='done'?'Вернуть в работу':'Отметить выполненной',()=>opsWrite('task_update',{id:r.id,version:r.version,status:r.status==='done'?'open':'done'}))
 ]});
}case 'Закрытие периода':{
 const r=j.period;
 if(!T||!r?.canClose||pay.data?.token!==r.token)return an('Проверьте расчёт снова.');
 return W.jsxs(W.Fragment,{children:[
  W.jsx('p',{children:uh(r.from)+'–'+uh(r.to)+' · '+yh(r.totals.payoutKopecks/100)}),
  W.jsx('p',{children:'Итог будет зафиксирован. Последующие изменения графика и времени не изменят этот расчёт.'}),
  k('Зафиксировать итог',()=>payClose(r))
 ]});
}
