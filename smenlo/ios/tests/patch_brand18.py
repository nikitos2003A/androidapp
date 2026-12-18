from pathlib import Path
root=Path(__file__).resolve().parents[1]
p=root/'Smenlo/Web/assets/index-DDMVCfqZ.js'
s=p.read_text()
a,b=s.split('),eg=localStorage;',1)
def sub(old,new):
 global b
 assert b.count(old)==1,(old,b.count(old))
 b=b.replace(old,new,1)
assert b.count('Сменло')==4
b=b.replace('Сменло','Расстановка')
sub('path:`Smenlo.csv`','path:`Расстановка.csv`')
sub('W.jsx(`img`,{src:`/bird.png`})',"""W.jsxs('svg',{className:'ras-trace',viewBox:'0 0 124 39','aria-hidden':true,children:[W.jsx('path',{d:'M7 29L36 16L61 25L88 8L117 16',fill:'none',stroke:'currentColor',strokeWidth:1.75,strokeLinecap:'round',strokeLinejoin:'round'}),...[['7','29'],['36','16'],['61','25'],['88','8'],['117','16']].map(([cx,cy],i)=>W.jsx('circle',{cx,cy,r:i===3?4.7:3.3,fill:'currentColor'},i))]})""")
sub('W.jsxs(`div`,{children:[W.jsx(`b`,{children:T?w.company:`Привет, `+tt?.name.split(` `)[0]}),W.jsx(`small`,{children:w.name})]})',"""W.jsxs('div',{className:'ras-header-copy',children:[W.jsx('b',{children:T?'Расстановка':'Привет, '+tt?.name.split(' ')[0]}),W.jsx('small',{title:T?w.company+' · '+w.name:w.name,children:T?w.company+' · '+w.name:w.name})]})""")
p.write_text(a+'),eg=localStorage;'+b)
