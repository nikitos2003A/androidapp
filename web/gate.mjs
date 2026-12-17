import {handleImage} from './engine.mjs';
import {handleAccount,reserveCredit,settleCredit} from './accounts.mjs';

const limits=new Map();
const json=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const content={'/':'text/html; charset=utf-8','/studio.css':'text/css; charset=utf-8','/studio.mjs':'text/javascript; charset=utf-8','/hero.jpg':'image/jpeg'};
const security={'x-content-type-options':'nosniff','referrer-policy':'no-referrer','permissions-policy':'camera=(), microphone=(), geolocation=()','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https: data: blob:; connect-src 'self' https:; form-action 'none'; base-uri 'none'; object-src 'none'"};
const same=(a,b)=>{if(!a||!b||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;};

export function createHandler(assets,{local=false}={}){
 return async function(request,env={}){
  const u=new URL(request.url);
  const id=local?'local':request.headers.get('oai-authenticated-user-id');
  const email=local?'':request.headers.get('oai-authenticated-user-email')||'';
  const isAdmin=local||Boolean(id&&email&&env.STUDIO_ADMIN_EMAIL&&email.toLowerCase()===env.STUDIO_ADMIN_EMAIL.trim().toLowerCase());
  if(u.pathname==='/api/config'&&request.method==='GET'){
   return json({demo:!env.NYXOS_API_KEY?.trim(),accessTokenRequired:local&&!!env.STUDIO_ACCESS_TOKEN,local,isAdmin,email,configured:!!env.NYXOS_API_KEY?.trim()});
  }
  if(['/api/account','/api/payments','/api/admin','/api/admin/payments','/api/admin/credits','/api/admin/packages'].includes(u.pathname)){
   if(local&&env.STUDIO_ACCESS_TOKEN&&!same(request.headers.get('x-studio-token'),env.STUDIO_ACCESS_TOKEN))return json({error:'Нужен код доступа к студии.'},401);
   return handleAccount(request,env,{id,email,isAdmin});
  }
  if(u.pathname==='/api/image'){
   if(request.method!=='POST')return json({error:'Метод не поддерживается.'},405);
   const from=request.headers.get('sec-fetch-site');
   const origin=request.headers.get('origin');
   if((from&&from!=='same-origin')||(!from&&origin&&origin!==u.origin))return json({error:'Запрос с другой страницы не разрешён.'},403);
   const identity=id;
   if(!identity)return json({error:'Войди, чтобы продолжить.'},401);
   if(local&&env.STUDIO_ACCESS_TOKEN&&!same(request.headers.get('x-studio-token'),env.STUDIO_ACCESS_TOKEN))return json({error:'Нужен код доступа к студии.'},401);
   if(!env.NYXOS_API_KEY?.trim())return json({error:'Подключи Nyxos в настройках.'},503);
   const now=Date.now();
   if(limits.size>1000)for(const[k,v]of limits)if(!v.active&&(now-v.start>60000||limits.size>1000))limits.delete(k);
   let v=limits.get(identity);
   if(v?.active)return json({error:'Подожди завершения текущего запроса.'},429);
   if(!v||now-v.start>=60000){v={start:now,count:0,active:false};limits.set(identity,v);}
   if(v.count>=4)return json({error:'Слишком много запросов. Попробуй через минуту.'},429);
   v.active=true;v.count++;
   let reservation;
   try{
    if(!env.DB)return json({error:'Хранилище кредитов не подключено.'},503);
    reservation=await reserveCredit(env,identity);
    if(!reservation)return json({error:'Нет кредитов на изображение. Открой «Пакеты».'},402);
    const out=await handleImage(request,env);
    try{await settleCredit(env,identity,reservation,out.ok);}catch{if(!out.ok)return json({error:'Установка баланса не подтверждена. Проверь историю кредитов.'},502);}
    return out;
   }catch{
    if(reservation)await settleCredit(env,identity,reservation,false).catch(()=>{});
    return json({error:'Сервис изображений временно недоступен.'},502);
   }finally{v.active=false;}
  }
  if(!['GET','HEAD'].includes(request.method))return json({error:'Метод не поддерживается.'},405);
  if(!Object.hasOwn(content,u.pathname))return json({error:'Страница не найдена.'},404);
  const bytes=assets[u.pathname];
  if(bytes===undefined)return json({error:'Файл не найден.'},404);
  return new Response(request.method==='HEAD'?null:bytes,{headers:{...security,'content-type':content[u.pathname],'cache-control':u.pathname==='/'?'no-store':'public, max-age=120'}});
 };
}
