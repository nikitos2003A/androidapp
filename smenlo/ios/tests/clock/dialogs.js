case`Уточнить время`:{
 if(T||!j.k||w.shifts[j.k]?.person!==Ee)return an(`Смена недоступна.`);
 return Cn(W.jsxs(W.Fragment,{children:[O(`minutes`,`Фактически отработано, мин`,null,{type:`number`,min:0,max:1440,step:1}),W.jsx(`textarea`,{required:true,maxLength:400,placeholder:`Причина уточнения`,value:j.note||``,onChange:x=>h({...j,note:x.target.value})})]}),`Отправить управляющему`,()=>{if(!j.note?.trim())throw Error(`Укажите причину.`);return smClockWrite(`request`,{shiftId:j.k,minutes:Sm12.parseActual(j.minutes),note:j.note.trim()})});
}case`Проверить отметки`:{
 const r=smClockRecord(j.k),x=w.shifts[j.k];if(!T||!x||!r)return an(`Запрос недоступен.`);if(r.version!==j.clockVersion)return an(`Запрос изменился. Закройте и откройте его заново.`);
 return W.jsxs(W.Fragment,{children:[
  W.jsx(`h3`,{children:(et[x.person]?.name||x.role)+` · `+uh(x.date)}),smClockDetails(x,r),
  r.status===`pending`&&Cn(W.jsxs(W.Fragment,{children:[O(`minutes`,`Подтверждённое время, мин`,null,{type:`number`,min:0,max:1440,step:1}),W.jsx(`textarea`,{maxLength:400,placeholder:`Комментарий управляющего`,value:j.note||``,onChange:x=>h({...j,note:x.target.value})})]}),`Подтвердить отметки`,()=>smClockWrite(`approve`,{shiftId:j.k,version:j.clockVersion,minutes:Sm12.parseActual(j.minutes),note:j.note||``})),
  r.status===`pending`&&Sn(`Вернуть на уточнение`,()=>{if(!j.note?.trim())throw Error(`Добавьте комментарий для сотрудника.`);return smClockWrite(`reject`,{shiftId:j.k,version:j.clockVersion,note:j.note.trim()})})
 ]});
}
