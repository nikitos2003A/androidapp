case 'Допуски сотрудника':{
 if(!T||!rosterData||!et[j.id]||!Array.isArray(j.skills))return an('Сотрудник недоступен.');
 return Cn(W.jsxs(W.Fragment,{children:[W.jsx('b',{children:twAuthor(j.id)}),...rosterChecks()]}),'Сохранить допуски',()=>rosterWrite('qualify',{person:j.id,skills:j.skills}));
}case 'Правило допуска':{
 if(!T||!rosterData||!j.role||!Array.isArray(j.skills))return an('Правило недоступно.');
 return Cn(W.jsxs(W.Fragment,{children:[
  W.jsx('b',{children:j.role}),
  W.jsx('p',{children:'В день с потребностью по этой роли нужен хотя бы один человек со всеми выбранными допусками.'}),...rosterChecks()
 ]}),'Сохранить требование',()=>rosterWrite('require',{role:j.role,skills:j.skills}));
}case 'Начисления за период':{
 const r=reviewData?.periods.find(x=>x.id===j.id);
 if(!r)return an('Период недоступен.');
 return W.jsxs(W.Fragment,{children:[
  W.jsx('b',{children:reviewDates(r)+' · '+yh(r.totals.payoutKopecks/100)+' · '+vh(r.totals.minutes/60)}),
  W.jsx('p',{children:'Показано время смены по графику, ниже подтверждённые часы и сумма.'}),
  ...(r.rows||[]).map(x=>W.jsxs('section',{className:'sm-ops',children:[
   W.jsx('b',{children:uh(x.date)+' · '+ig(x)}),
   W.jsx('p',{children:vh(x.minutes/60)+' · '+yh(x.payoutKopecks/100)})
  ]},x.shiftId)),
  r.review?reviewMessage(r.review):k('Сообщить о расхождении',()=>C('Комментарий к начислению',{id:r.id,text:''}))
 ]});
}case 'Комментарий к начислению':{
 const r=reviewData?.periods.find(x=>x.id===j.id);
 if(!r||r.review)return an('Период недоступен или запрос уже отправлен.');
 return Cn(W.jsxs(W.Fragment,{children:[
  W.jsx('p',{children:'Комментарий увидит управляющий. Итог за закрытый период не изменится автоматически.'}),
  W.jsx('textarea',{placeholder:'Что не совпало?',value:j.text||'',maxLength:400,required:true,onChange:e=>h({...j,text:e.target.value})})
 ]}),'Отправить на сверку',()=>reviewWrite('request',{period:r.id,note:j.text}));
}case 'Запрос сотрудника':{
 const r=T&&reviewData?.reviews.find(x=>x.id===j.id);
 if(!r)return an('Запрос недоступен.');
 return W.jsxs(W.Fragment,{children:[
  W.jsx('b',{children:(r.name||twAuthor(r.person))+' · '+reviewDates(r)}),reviewMessage(r),
  r.status==='pending'&&j.version===r.version&&Cn(W.jsx('textarea',{placeholder:'Ответ сотруднику',value:j.text||'',maxLength:400,required:true,onChange:e=>h({...j,text:e.target.value})}),'Ответить и завершить сверку',()=>reviewWrite('resolve',{id:r.id,version:j.version,reply:j.text}))
 ]});
}
