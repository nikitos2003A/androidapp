const acctJson=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const acctError=(status,error)=>acctJson({error},status);
const acctQuery=(db,sql,...params)=>params.length?db.prepare(sql).bind(...params):db.prepare(sql);
const acctId=value=>typeof value==='string'&&value.length>0&&value.length<=256&&!/[\s\x00-\x1f]/.test(value);
const acctBalance='COALESCE((SELECT SUM(l.amount) FROM studio_ledger l WHERE l.user_id=u.id),0)';
const acctPayments='SELECT p.id,p.user_id userId,u.email,p.package_id packageId,p.title,p.price,p.credits,p.status,p.created_at createdAt,p.decided_at decidedAt FROM studio_payments p JOIN studio_users u ON p.user_id=u.id';
const acctPackages='SELECT id,title,credits,price,active FROM studio_packages';
const acctPackage=row=>({...row,active:!!row.active});
function acctCreate(env,id,email=''){
 const db=env.DB;
 const initial=Number(env.INITIAL_CREDITS||0);
 const now=Date.now();
 const credit=Number.isSafeInteger(initial)&&initial>0&&initial<=100000?initial:0;
 return [
  acctQuery(db,"INSERT INTO studio_users(id,email,created_at) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email WHERE excluded.email<>'' AND excluded.email<>studio_users.email",id,email,now),
  acctQuery(db,"INSERT INTO studio_ledger(id,user_id,amount,kind,created_at) VALUES(?,?,?,'welcome',?) ON CONFLICT(id) DO NOTHING",'welcome:'+id,id,credit,now)
 ];
}

export async function reserveCredit(env,id){
 if(!env?.DB||!acctId(id))return false;
 const db=env.DB;
 const key=crypto.randomUUID();
 const result=await db.batch([...acctCreate(env,id),acctQuery(db,"INSERT INTO studio_ledger(id,user_id,amount,kind,state,created_at) SELECT ?,u.id,-1,'generation','held',? FROM studio_users u WHERE u.id=? AND "+acctBalance+">=1",key,Date.now(),id)]);
 return result.at(-1).meta.changes===1?key:false;
}

export async function settleCredit(env,id,reservation,success){
 if(!env?.DB||!acctId(id)||!acctId(reservation)||typeof success!=='boolean')return false;
 const db=env.DB;
 const held=" WHERE user_id=? AND id=? AND kind='generation' AND state='held'";
 const stmts=[];
 if(!success)stmts.push(acctQuery(db,"INSERT INTO studio_ledger(id,user_id,amount,kind,created_at) SELECT ?,user_id,1,'refund',? FROM studio_ledger"+held,'refund:'+reservation,Date.now(),id,reservation));
 stmts.push(acctQuery(db,"UPDATE studio_ledger SET state=?"+held,success?'settled':'refunded',id,reservation));
 return (await db.batch(stmts)).at(-1).meta.changes===1;
}

async function acctBody(request){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||!request.body||Number(request.headers.get('content-length'))>8192)return null;
 const reader=request.body.getReader();
 const bytes=new Uint8Array(8192);
 let n=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(n+value.length>bytes.length){await reader.cancel();return null}
   bytes.set(value,n);n+=value.length;
  }
  const parsed=JSON.parse(new TextDecoder().decode(bytes.subarray(0,n)));
  return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:null;
 }catch{return null}
 finally{reader.releaseLock()}
}

export async function handleAccount(request,env,user){
 const {id,email,isAdmin}=user||{};
 if(!acctId(id))return acctError(401,'Войди, чтобы продолжить.');
 const url=new URL(request.url);
 const path=url.pathname;
 const admin=path==='/api/admin'||path.startsWith('/api/admin/');
 if(admin&&isAdmin!==true)return acctError(403,'Нужны права администратора.');
 const gets=['/api/account','/api/admin'];
 const posts=['/api/payments','/api/admin/payments','/api/admin/credits','/api/admin/packages'];
 if(!gets.includes(path)&&!posts.includes(path))return acctError(404,'Страница не найдена.');
 if(request.method!==(gets.includes(path)?'GET':'POST'))return acctError(405,'Метод не поддерживается.');
 const origin=request.headers.get('origin');
 const site=request.headers.get('sec-fetch-site');
 if((site&&site!=='same-origin'&&site!=='none')||(site!=='same-origin'&&origin&&origin!==url.origin))return acctError(403,'Запрос с другой страницы не разрешён.');
 const db=env?.DB;
 if(!db)return acctError(503,'Хранилище аккаунтов не подключено.');
 try{
  const body=request.method==='POST'?await acctBody(request):{};
  const key=request.headers.get('idempotency-key');
  if(!body||(key!==null&&!acctId(key)))return acctError(400,'Проверь данные запроса.');
  const q=(sql,...args)=>acctQuery(db,sql,...args);
  const init=[...acctCreate(env,id,typeof email==='string'?email.slice(0,320):''),q("INSERT INTO studio_packages(id,title,credits,price,active) VALUES ('p5','5 изображений',5,50,1),('p10','10 изображений',10,100,1),('p20','20 изображений',20,200,1) ON CONFLICT(id) DO NOTHING")];
  const batch=async(...stmts)=>(await db.batch([...init,...stmts])).slice(init.length);
  const now=Date.now();
  if(request.method==='GET'){
   const [users,payments,packages,transactions]=await batch(
    q('SELECT u.id,u.email,u.created_at createdAt,'+acctBalance+' balance FROM studio_users u'+(admin?' ORDER BY u.created_at DESC LIMIT 1000':' WHERE u.id=?'),...admin?[]:[id]),
    q(acctPayments+(admin?" ORDER BY (p.status='pending') DESC,p.created_at DESC LIMIT 1000":' WHERE p.user_id=? ORDER BY p.created_at DESC LIMIT 100'),...admin?[]:[id]),
    q(acctPackages+(admin?'':' WHERE active=1')+' ORDER BY price,id'),
    q('SELECT id,amount,kind,state,created_at createdAt FROM studio_ledger WHERE user_id=? AND amount<>0 ORDER BY created_at DESC,rowid DESC LIMIT 100',id)
   );
   const common={payments:payments.results,packages:packages.results.map(acctPackage)};
   if(admin)return acctJson({...common,users:users.results});
   return acctJson({...common,balance:users.results[0].balance,transactions:transactions.results});
  }
  if(path==='/api/payments'){
   if(!acctId(body.packageId))return acctError(400,'Выбери пакет.');
   const [added,found]=await batch(
    q("INSERT INTO studio_payments(id,user_id,package_id,title,price,credits,created_at,request_key) SELECT ?,?,id,title,price,credits,?,? FROM studio_packages WHERE id=? AND active=1 AND (SELECT COUNT(*) FROM studio_payments WHERE user_id=? AND status='pending')<10 ON CONFLICT DO NOTHING",crypto.randomUUID(),id,now,key,body.packageId,id),
    q(acctPayments+" WHERE p.user_id=? AND (p.request_key=? OR (p.package_id=? AND p.status='pending')) ORDER BY (p.request_key=?) DESC LIMIT 1",id,key,body.packageId,key)
   );
   const payment=found.results[0];
   if(!payment)return acctError(409,'Пакет недоступен или достигнут лимит заявок.');
   if(payment.packageId!==body.packageId)return acctError(409,'Идентификатор запроса уже использован.');
   return acctJson({payment},added.meta.changes?201:200);
  }
  if(path==='/api/admin/payments'){
   if(!acctId(body.id)||!['approve','reject'].includes(body.decision))return acctError(400,'Проверь номер заявки и решение.');
   const approve=body.decision==='approve';
   const status=approve?'approved':'rejected';
   const ops=[];
   if(approve)ops.push(q("INSERT INTO studio_ledger(id,user_id,amount,kind,actor,created_at) SELECT ?,user_id,credits,'payment',?,? FROM studio_payments WHERE id=? AND status='pending'",'payment:'+body.id,id,now,body.id));
   const result=await batch(...ops,q("UPDATE studio_payments SET status=?,decided_at=?,decided_by=? WHERE id=? AND status='pending'",status,now,id,body.id),q(acctPayments+' WHERE p.id=?',body.id));
   const payment=result.at(-1).results[0];
   if(!payment)return acctError(404,'Заявка не найдена.');
   if(payment.status!==status)return acctError(409,'По заявке уже принято другое решение.');
   return acctJson({payment});
  }
  if(path==='/api/admin/credits'){
   const target=body.id;
   const amount=body.amount;
   if(!acctId(target)||!Number.isSafeInteger(amount)||!amount||Math.abs(amount)>100000)return acctError(400,'Проверь пользователя и количество изображений.');
   const token=key||crypto.randomUUID();
   const [,transaction,users]=await batch(
    q("INSERT INTO studio_ledger(id,user_id,amount,kind,actor,request_key,created_at) SELECT ?,u.id,?,'adjustment',?,?,? FROM studio_users u WHERE u.id=? AND "+acctBalance+"+?>=0 ON CONFLICT(actor,request_key) DO NOTHING",crypto.randomUUID(),amount,id,token,now,target,amount),
    q('SELECT id,user_id userId,amount,kind,created_at createdAt FROM studio_ledger WHERE actor=? AND request_key=?',id,token),
    q('SELECT u.id,u.email,u.created_at createdAt,'+acctBalance+' balance FROM studio_users u WHERE u.id=?',target)
   );
   const tx=transaction.results[0];
   if(!users.results[0])return acctError(404,'Пользователь не найден.');
   if(!tx)return acctError(409,'Недостаточно изображений на балансе.');
   if(tx.userId!==target||tx.amount!==amount)return acctError(409,'Идентификатор запроса уже использован.');
   return acctJson({user:users.results[0],transaction:tx,balance:users.results[0].balance});
  }
  const {title,price,credits,active=true}=body;
  const packageId=body.id??crypto.randomUUID();
  if(!acctId(packageId)||!/^[-a-zA-Z0-9_]{1,64}$/.test(packageId)||typeof title!=='string'||!title.trim()||title.length>80||typeof active!=='boolean'||!Number.isSafeInteger(price)||price<1||price>10000000||!Number.isSafeInteger(credits)||credits<1||credits>100000)return acctError(400,'Проверь параметры пакета.');
  const [,packages]=await batch(q('INSERT INTO studio_packages(id,title,price,credits,active) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,price=excluded.price,credits=excluded.credits,active=excluded.active',packageId,title.trim(),price,credits,+active),q(acctPackages+' WHERE id=?',packageId));
  return acctJson({package:acctPackage(packages.results[0])});
 }catch{return acctError(503,'Данные аккаунта временно недоступны.')}
}

export function sqliteD1(database){
 const prepare=sql=>{
  const statement=database.prepare(sql);
  const bound=args=>{
   const invoke=()=>{
    if(statement.columns?statement.columns().length:/^\s*SELECT\b/i.test(sql))return {results:statement.all(...args),meta:{changes:0},success:true};
    return {results:[],meta:{changes:Number(statement.run(...args).changes)},success:true};
   };
   return {bind:(...params)=>bound(params),invoke,run:async()=>invoke(),all:async()=>invoke(),first:async column=>{const row=statement.get(...args);return column?row?.[column]??null:row??null}};
  };
  return bound([]);
 };
 return {prepare,async batch(stmts){
  database.exec('BEGIN IMMEDIATE');
  try{const results=stmts.map(stmt=>stmt.invoke());database.exec('COMMIT');return results}
  catch(error){database.exec('ROLLBACK');throw error}
 }};
}
