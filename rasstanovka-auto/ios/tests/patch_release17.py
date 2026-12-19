from pathlib import Path
root=Path(__file__).resolve().parents[1]
bundle=root/'Smenlo/Web/assets/index-DDMVCfqZ.js'
s=bundle.read_text();a,b=s.split('),eg=localStorage;',1)
def sub(old,new):
 global b
 assert b.count(old)==1,(old,b.count(old))
 b=b.replace(old,new,1)
sub('function smStatus(offer){',(root/'tests/release17/helpers.js').read_text()+'function smStatus(offer){')
sub('case`payroll`:return opsPayrollScreen();','case`payroll`:return opsPayrollScreen();case`rosterHistory`:return rosterHistory();case`rosterSkills`:return rosterSkills();case`payReview`:return payReviewScreen();')
sub('children:opsPayrollTitle}),T&&W.jsx','children:opsPayrollTitle}),T&&W.jsx(G,{icon:ip,click:()=>Se(`rosterHistory`),children:rosterHistoryTitle}),T&&W.jsx(G,{icon:cp,click:()=>Se(`rosterSkills`),children:rosterSkillsTitle}),W.jsx(G,{icon:ym,click:()=>Se(`payReview`),children:reviewTitle}),T&&W.jsx')
sub('case`Моя доступность`:return Cn(',(root/'tests/release17/dialogs.js').read_text()+'case`Моя доступность`:return Cn(')
sub('e?eg.sample=JSON.stringify({...we(),[o]:a}):await at','e?(rosterDemoSaved(w,a),eg.sample=JSON.stringify({...we(),[o]:a})):await at')
sub("periods:[...(state.periods||[]),closed]","periods:[...(state.periods||[]),closed],reviewLines:{...state.reviewLines,[closed.id]:Sm17.demoCapturePayroll(closed,w)}")
sub(']}),`Показать черновик`,()=>{const v=SmDraft.buildWeeklyDraft(twSchedule(w),j,{sites:otherSites.docs});',']}),`Показать черновик`,async()=>{const extra=await rosterDraftExtra();const v=SmDraft.buildWeeklyDraft(twSchedule(w),j,extra);')
sub('pv.noPlan.length>0&&W.jsx',"""...(pv.coverage||[]).map((row,idx)=>W.jsx('p',{className:'sm-warning',children:uh(row.date)+' · '+row.role+' — нужен: '+Sm17.skillNames(row.skills)},'skill-'+idx)),
 pv.noPlan.length>0&&W.jsx""")
sub('k(`Опубликовать предложенные смены`,()=>ot(doc=>{\n   const live=SmDraft.buildWeeklyDraft(twSchedule(doc),j,{sites:otherSites.docs});','k(`Опубликовать предложенные смены`,async()=>{const extra=await rosterDraftExtra();return ot(doc=>{\n   const live=SmDraft.buildWeeklyDraft(twSchedule(doc),j,extra);')
sub('},`Опубликован черновик недельного графика`)),','},`Опубликован черновик недельного графика`);}),')
sub('T&&W.jsx(`button`,{className:`round selected`,onClick:()=>u===`team`','T&&W.jsx(`button`,{className:`round selected`,\'aria-label\':u===\'team\'?\'Добавить сотрудника\':\'Добавить смену\',onClick:()=>u===`team`')
sub('W.jsxs(`button`,{className:`round`,onClick:()=>Se(`events`)','W.jsxs(`button`,{className:`round`,\'aria-label\':\'События\',onClick:()=>Se(`events`)')
sub('className:`profile`,onClick:()=>e?C(`Сменить роль`)','className:`profile`,"aria-label":e?"Сменить роль":"Открыть профиль",onClick:()=>e?C(`Сменить роль`)')
sub('W.jsx(`button`,{onClick:()=>p(``),children:W.jsx(eh,{})})]}),function(){switch(f)',"W.jsx(`button`,{onClick:()=>p(``),'aria-label':'Закрыть окно',children:W.jsx(eh,{})})]}),notice17(),function(){switch(f)")
sub('})]}),function(){switch(u)', '})]}),!f&&notice17(),function(){switch(u)')
sub('ie&&W.jsx(`aside`,{children:ie}),','!w&&!f&&notice17(),')
bundle.write_text('import * as Sm17 from "./release17.js";\n'+a+'),eg=localStorage;'+b)
