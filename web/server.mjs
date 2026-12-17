import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {createHandler} from './gate.mjs';
import {DatabaseSync} from 'node:sqlite';
import {sqliteD1} from './accounts.mjs';

const paths={'/':'index.html','/studio.css':'studio.css','/studio.mjs':'studio.mjs','/hero.jpg':'hero.jpg'};
const assets=Object.fromEntries(await Promise.all(Object.entries(paths).map(async([k,v])=>[k,await readFile(new URL('./web/'+v,import.meta.url))])));
const database=new DatabaseSync(process.env.STUDIO_DB_PATH||'studio.sqlite');
database.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
if(!database.prepare("SELECT name FROM sqlite_master WHERE name='studio_users' AND type='table'").get()){
 const sql=await readFile(new URL('./drizzle/0001_studio.sql',import.meta.url),'utf8');
 database.exec('BEGIN IMMEDIATE;\n'+sql+'\nCOMMIT;');
}
const env={...process.env,DB:sqliteD1(database)};
const serve=createHandler(assets,{local:true});
const host=process.env.HOST||'127.0.0.1';
const port=Number(process.env.PORT||8787);
if(!['127.0.0.1','::1','localhost'].includes(host)&&!(process.env.STUDIO_ACCESS_TOKEN&&process.env.STUDIO_ACCESS_TOKEN.length>=24))throw Error('Для внешнего доступа установите STUDIO_ACCESS_TOKEN (24 символа или больше) и HTTPS.');
createServer({requestTimeout:30000,headersTimeout:12000},async(req,res)=>{
 try{
  const args={method:req.method,headers:req.headers};
  if(!['GET','HEAD'].includes(req.method)){args.body=Readable.toWeb(req);args.duplex='half';}
  const parsed=new URL(req.url,'http://127.0.0.1:'+port);
  const request=new Request('http://'+(req.headers.host||'127.0.0.1:'+port)+parsed.pathname+parsed.search,args);
  const result=await serve(request,env);
  res.writeHead(result.status,Object.fromEntries(result.headers));
  if(!result.body)res.end();else Readable.fromWeb(result.body).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(500);res.end();}
}).listen(port,host,()=>console.log('Luma Frame Studio: http://'+host+':'+port));
