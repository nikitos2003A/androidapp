from pathlib import Path
import re
root=Path(__file__).resolve().parents[1]
web=root/'Smenlo/Web'
f=web/'assets/index-DDMVCfqZ.js'
s=f.read_text()
a,b=s.split(',eg=localStorage;',1)
# Replace bundled network configuration completely. The original code paths are
# retained as a base for later server integration, but cannot open a connection.
a,n=re.subn(r'Eh=md\(`https://[^\x60]+`,`[^\x60]+`\)$','Eh={rpc:async()=>({data:null,error:new Error("В этой версии нет подключения к серверу.")})}',a)
assert n==1
def once(old,new):
 global b
 assert b.count(old)==1,(old,b.count(old))
 b=b.replace(old,new,1)
start=b.index('_.useEffect(()=>{Eh.auth.getSession()')
end=b.index('_.useEffect(()=>{window.goBack=',start)
b=b[:start]+'''_.useEffect(()=>{let t=setInterval(()=>x(Date.now()),15e3);return()=>clearInterval(t)},[]),'''+b[end:]
start=b.index('!e&&!n?W.jsxs(`div`,{className:`auth`')
end=b.index(':w?W.jsxs(W.Fragment',start)
landing="""!e&&!n?W.jsxs('div',{className:'auth auto-intro',children:[W.jsx('img',{src:'/icon.png',alt:''}),W.jsx('h1',{children:'Расстановка Авто'}),W.jsxs('section',{children:[W.jsx('p',{className:'auto-tag',children:'ЛОКАЛЬНАЯ ДЕМОВЕРСИЯ'}),W.jsx('h2',{children:'График и команда'}),W.jsx('p',{children:'Два рабочих сценария: автосервис и магазин запчастей. Данные хранятся на этом устройстве и не синхронизируются.'}),...[[ 'a','Открыть демо-автосервис'],['b','Открыть демо-магазин запчастей']].map(([key,label])=>W.jsx('button',{className:key==='a'?'primary':'soft',onClick:()=>{if(!eg.sample){eg.sample=JSON.stringify({a:wh(),b:wh('Отдел запчастей')});let days={a:oh(dh('Asia/Vladivostok')),b:oh(dh('Asia/Vladivostok'))};eg.smenloTeamwork=JSON.stringify({a:{leaves:[],handoffs:[{id:'auto-shop-demo',date:days.a,person:'2',stock:'Проверить наличие масляных фильтров перед утренними работами.',tasks:'Передать следующей смене согласованные работы по заказ-наряду.',watch:'Сообщить приёмщику о готовности автомобиля.',checked:{stock:false,tasks:false,watch:false},version:1}]},b:{leaves:[],handoffs:[{id:'auto-parts-demo',date:days.b,person:'2',stock:'Пересчитать остаток ходовых фильтров.',tasks:'Подготовить комплект деталей к выдаче.',watch:'Передать следующей смене список ожидаемых поставок.',checked:{stock:false,tasks:false,watch:false},version:1}]}})}eg.site=key;s(key);eg.demo='1';t(true)},children:label},key))]})]})"""
b=b[:start]+landing+b[end:]
b=b.replace('Расстановка.csv','Расстановка-Авто.csv')
b=re.sub(r'([\x60\x27])Расстановка\1',lambda m:m.group(1)+'Расстановка Авто'+m.group(1),b)
b=b.replace('smenloteam://invite/','rasstanovkaautodemo://invite/')
# Demo-only invite flow always opens the existing role picker.
f.write_text(a+',eg=localStorage;'+b)
# Fixture builder lives before the application UI.
s=f.read_text()
start=s.index('function wh(e=')
end=s.index('var Th=',start)
w=s[start:end]
w=w.replace('На площади','Посты ремонта').replace('Кофейня «Зёрна»','Демо-автосервис').replace('Europe/Moscow','Asia/Vladivostok')
w=w.replace('xh(`Демо-автосервис`,e','xh(e===`Посты ремонта`?`Демо-автосервис`:`Демо-магазин запчастей`,e')
w=w.replace('r?`Бариста`:[`Официант`,`Повар`,`Официант`,`Бармен`][n]','r?[`Продавец запчастей`,`Кладовщик`,`Продавец запчастей`][n]:[`Автомеханик`,`Мастер-приёмщик`,`Автомеханик`,`Автоэлектрик`][n]')
w=w.replace('r?{Бариста:2}:{Официант:2,Повар:1,Бармен:1}','r?{["Продавец запчастей"]:2,Кладовщик:1}:{Автомеханик:2,["Мастер-приёмщик"]:1,Автоэлектрик:1}')
w=w.replace('Проверьте чистоту рабочей зоны и запасы. Включите оборудование и сообщите управляющему о недостаче.', '${r?"Сверьте заявки на выдачу, проверьте остатки и передайте информацию о поставках.":"Проверьте готовность постов и ознакомьтесь с работами, которые передала предыдущая смена."}')
assert 'Посты ремонта' in w and 'Кофейня' not in w and '${r?' in w
f.write_text(s[:start]+w+s[end:])
s=f.read_text()
for old,new in {'Официант':'Автомеханик','Повар':'Мастер-приёмщик','Бариста':'Продавец запчастей','Бармен':'Автоэлектрик'}.items():s=s.replace(old,new)
f.write_text(s)
f=web/'assets/release17.js';s=f.read_text().replace('Открытие точки','Открытие поста или точки').replace('Закрытие кассы','Закрытие смены');f.write_text(s)
f=web/'index.html';s=f.read_text().replace('<title>Расстановка</title>','<title>Расстановка Авто</title>');s=s.replace('<meta charset="utf-8" />','<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; form-action \'none\'">');f.write_text(s)
f=web/'rasstanovka.css'
# Repeated build starts from the original tracked stylesheet.
f.write_text(f.read_text()+"""
.auto-intro{max-width:440px;margin-inline:auto}
.auto-intro h1{font-size:clamp(24px,6.2vw,34px);line-height:1.12}
.auto-intro section button{display:block;width:100%;margin-top:12px;min-height:44px}
.auto-intro section p{line-height:1.48}
.auto-tag{letter-spacing:.08em;font-size:11px;font-weight:700;color:var(--accent)}
.ras-header-copy>b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
""")
