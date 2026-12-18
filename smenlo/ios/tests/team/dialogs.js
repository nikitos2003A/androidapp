case`Запросить отсутствие`:{
 if(!Ee||!twData)return an(`Заявку может подать сотрудник локации.`);
 return Cn(W.jsxs(W.Fragment,{children:[
  O(`kind`,`Вид отсутствия`,[`Отпуск`,`Отгул`]),
  O(`from`,`Начало отсутствия`,null,{type:`date`,min:nt}),
  j.kind===`Отпуск`&&O(`to`,`Последний день отсутствия`,null,{type:`date`,min:j.from}),
  W.jsx(`textarea`,{maxLength:400,placeholder:`Комментарий управляющему (необязательно)`,value:j.note||``,onChange:x=>h({...j,note:x.target.value})})
 ]}),`Отправить заявку`,()=>twWrite(`leave_request`,SmTeam.validateLeave({kind:j.kind===`Отпуск`?`vacation`:`dayoff`,from:j.from,to:j.kind===`Отпуск`?j.to:j.from,note:j.note},nt)));
}case`Заявка на отсутствие`:{
 const r=twData?.leaves.find(x=>x.id===j.id);
 if(!r||(r.person!==Ee&&!T))return an(`Заявка недоступна.`);
 if(r.version!==j.twVersion)return an(`Статус заявки изменился. Откройте её заново.`);
 const action=op=>twWrite(op,{id:r.id,version:j.twVersion,note:j.note||``});
 return W.jsxs(W.Fragment,{children:[
  W.jsx(`h3`,{children:twLeaveLabel(r.kind)+` · `+twAuthor(r.person)}),
  W.jsx(`p`,{children:uh(r.from)+(r.to===r.from?``:`–`+uh(r.to))+` · `+SmTeam.leaveStatus(r.status)}),
  r.note&&W.jsx(`p`,{children:`Комментарий сотрудника: `+r.note}),
  r.decisionNote&&W.jsx(`p`,{children:`Комментарий к решению: `+r.decisionNote}),
  T&&(r.status===`pending`||r.status===`approved`)&&W.jsx(`textarea`,{maxLength:400,placeholder:`Комментарий к решению`,value:j.note||``,onChange:x=>h({...j,note:x.target.value})}),
  T&&r.status===`pending`&&k(`Одобрить отсутствие`,()=>action(`leave_approve`)),
  T&&r.status===`pending`&&Sn(`Отклонить заявку`,()=>action(`leave_reject`)),
  (r.status===`pending`&&(T||r.person===Ee)||T&&r.status===`approved`)&&Sn(r.status===`approved`?`Отменить одобренное отсутствие`:`Отозвать заявку`,()=>action(`leave_cancel`))
 ]});
}case`Чек-лист смены`:{
 if(!twData)return an(`Запись недоступна.`);
 return Cn(W.jsxs(W.Fragment,{children:[
  j.id?W.jsx(`p`,{children:uh(j.date)}):O(`date`,`Дата передачи смены`,null,{type:`date`,min:SmDraft.plusDays(nt,-1),max:SmDraft.plusDays(nt,1)}),
  ...SmTeam.handoffFields.map(k=>W.jsxs(`div`,{className:`sm-handoff`,children:[
   W.jsx(`label`,{children:SmTeam.handoffLabel(k)}),
   W.jsx(`textarea`,{maxLength:300,placeholder:SmTeam.handoffLabel(k),value:j[k]||``,onChange:x=>h({...j,[k]:x.target.value})}),
   W.jsxs(`label`,{className:`sm-option`,children:[W.jsx(`input`,{type:`checkbox`,checked:j.checked?.[k]===true,onChange:x=>h({...j,checked:{...j.checked,[k]:x.target.checked}})}),`Выполнено`]})
  ]},k))
 ]}),`Передать команде`,()=>twWrite(`handoff_save`,{...SmTeam.validateHandoff(j,nt),...(j.id?{id:j.id,version:j.version}:{})}));
}
