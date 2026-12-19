from pathlib import Path
root=Path(__file__).resolve().parents[1]
bundle=root/'Smenlo/Web/assets/index-DDMVCfqZ.js'
s=bundle.read_text();a,b=s.split('),eg=localStorage;',1)
def sub(old,new):
 global b
 assert b.count(old)==1,(old,b.count(old))
 b=b.replace(old,new,1)
sub('function smStatus(offer){',(root/'tests/operations/helpers.js').read_text()+'function smStatus(offer){')
sub('case`handoff`:return twHandoff();','case`handoff`:return twHandoff();case`respond`:return opsShiftScreen();case`tasks`:return opsTaskScreen();case`payroll`:return opsPayrollScreen();')
sub('children:twHandoffTitle}),T&&W.jsx','children:twHandoffTitle}),W.jsx(G,{icon:cp,click:()=>Se(`respond`),children:opsShiftTitle}),W.jsx(G,{icon:ip,click:()=>Se(`tasks`),children:opsTaskTitle}),T&&W.jsx(G,{icon:ym,click:()=>Se(`payroll`),children:opsPayrollTitle}),T&&W.jsx')
sub('case`Моя доступность`:return Cn(',(root/'tests/operations/dialogs.js').read_text()+'case`Моя доступность`:return Cn(')
sub('W.jsx(`p`,{children:r[k]})]},k))','W.jsx(`p`,{children:r[k]}),opsTaskAction(r,k)]},k))')
sub('case`Моя смена`:return W.jsxs(W.Fragment,{children:[smEmployeeClock(j),','case`Моя смена`:return W.jsxs(W.Fragment,{children:[opsShiftQuick(j),smEmployeeClock(j),')
bundle.write_text('import * as SmOps from "./operations.js";\n'+a+'),eg=localStorage;'+b)
