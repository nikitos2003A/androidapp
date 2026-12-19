from pathlib import Path
root=Path(__file__).resolve().parents[1]
bundle=root/'Smenlo/Web/assets/index-DDMVCfqZ.js'
s=bundle.read_text()
a,b=s.split('),eg=localStorage;',1)
def sub(old,new):
 global b
 assert b.count(old)==1,(old,b.count(old))
 b=b.replace(old,new,1)
sub('function smStatus(offer){',(root/'tests/clock/helpers.js').read_text()+'function smStatus(offer){')
sub('case`market`:return yn();case`stats`','case`market`:return yn();case`clock`:return smClockScreen();case`stats`')
sub('T&&W.jsx(G,{icon:ym,click:()=>C(`Настройки`','W.jsx(G,{icon:cp,click:()=>Se(`clock`),children:T?`Учёт времени`:`Мои отметки`}),T&&W.jsx(G,{icon:ym,click:()=>C(`Настройки`')
sub('A(`Мои смены`),W.jsx(`p`,{children:`Расписание и ближайшие выходы.`})','A(`Мои смены`,`Мои отметки`,()=>Se(`clock`)),W.jsx(`p`,{children:`Расписание и ближайшие выходы.`})')
sub('case`Моя смена`:return W.jsxs(W.Fragment,{children:[','case`Моя смена`:return W.jsxs(W.Fragment,{children:[smEmployeeClock(j),')
sub('case`Моя доступность`:return Cn(',(root/'tests/clock/dialogs.js').read_text()+'case`Моя доступность`:return Cn(')
bundle.write_text('import * as SmClock from "./shift-clock.js";\n'+a+'),eg=localStorage;'+b)
