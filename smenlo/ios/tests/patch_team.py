from pathlib import Path
root=Path(__file__).resolve().parents[1]
bundle=root/'Smenlo/Web/assets/index-DDMVCfqZ.js'
s=bundle.read_text();a,b=s.split('),eg=localStorage;',1)
def sub(old,new):
 global b
 assert b.count(old)==1,(old,b.count(old))
 b=b.replace(old,new,1)
sub('function smStatus(offer){',(root/'tests/team/helpers.js').read_text()+'function smStatus(offer){')
sub('case`clock`:return smClockScreen();','case`clock`:return smClockScreen();case`leave`:return twLeave();case`handoff`:return twHandoff();')
sub('children:T?`Учёт времени`:`Мои отметки`}),T&&W.jsx','children:T?`Учёт времени`:`Мои отметки`}),W.jsx(G,{icon:cp,click:()=>Se(`leave`),children:twLeaveTitle}),W.jsx(G,{icon:ip,click:()=>Se(`handoff`),children:twHandoffTitle}),T&&W.jsx')
sub('case`Моя доступность`:return Cn(',(root/'tests/team/dialogs.js').read_text()+'case`Моя доступность`:return Cn(')
sub('function smIssues(doc,draft,id){return Sm12.scheduleIssues(doc,draft,id,otherSites.key===(n?.user.id||`demo`)+`:`+o?otherSites.docs:[])}','function smIssues(doc,draft,id){const t=Sm12.scheduleIssues(twSchedule(doc),draft,id,otherSites.key===(n?.user.id||`demo`)+`:`+o?otherSites.docs:[]);if(twWarn(draft))t.errors.unshift(`У сотрудника уже согласовано отсутствие в эти даты`);return t;}')
sub('SmDraft.buildWeeklyDraft(w,j,{sites:otherSites.docs})','SmDraft.buildWeeklyDraft(twSchedule(w),j,{sites:otherSites.docs})')
sub('SmDraft.buildWeeklyDraft(doc,j,{sites:otherSites.docs})','SmDraft.buildWeeklyDraft(twSchedule(doc),j,{sites:otherSites.docs})')
bundle.write_text('import * as SmTeam from "./teamwork.js";\n'+a+'),eg=localStorage;'+b)
