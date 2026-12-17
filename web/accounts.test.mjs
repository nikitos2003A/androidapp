import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleAccount,reserveCredit,settleCredit,sqliteD1} from './accounts.mjs';

const schema=readFileSync(new URL('./drizzle/0001_studio.sql',import.meta.url),'utf8');
const admin={id:'a',email:'admin@example.invalid',isAdmin:true};
const alice={id:'b',email:'alice@example.invalid'};
const bob={id:'c',email:'bob@example.invalid'};
function setup(t,initial=0){
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec(schema);
 const env={DB:sqliteD1(db),INITIAL_CREDITS:String(initial)};
 async function api(actor,path='/account',body,key,extra={}){
  const headers={'content-type':'application/json',...extra};
  if(key)headers['idempotency-key']=key;
  const r=await handleAccount(new Request('https://studio.example/api'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined}),env,actor);
  return {status:r.status,...await r.json()};
 }
 return {db,env,api};
}

test('welcome allowance is created once and not added retroactively',async t=>{
 const {env,api}=setup(t,2);
 assert.equal((await api(alice)).balance,2);
 assert.equal((await api(alice)).balance,2);
 const reservation=await reserveCredit(env,alice.id);
 assert.ok(reservation);
 assert.equal((await api(alice)).balance,1);
 env.INITIAL_CREDITS='0';
 assert.equal((await api(bob)).balance,0);
 env.INITIAL_CREDITS='5';
 assert.equal((await api(bob)).balance,0);
 assert.equal((await api(alice)).balance,1);
});

test('reservation cannot overdraw; refunds and settlements are owner-only and final',async t=>{
 const {env,api}=setup(t,1);
 const results=await Promise.all(Array.from({length:6},()=>reserveCredit(env,alice.id)));
 const active=results.filter(Boolean);
 assert.equal(active.length,1);
 assert.equal((await api(alice)).balance,0);
 assert.equal(await settleCredit(env,bob.id,active[0],false),false);
 assert.equal(await settleCredit(env,alice.id,active[0],false),true);
 assert.equal(await settleCredit(env,alice.id,active[0],false),false);
 assert.equal(await settleCredit(env,alice.id,active[0],true),false);
 assert.equal((await api(alice)).balance,1);
 const next=await reserveCredit(env,alice.id);
 assert.equal(await settleCredit(env,alice.id,next,true),true);
 assert.equal(await settleCredit(env,alice.id,next,false),false);
 const final=await api(alice);
 assert.equal(final.balance,0);
 assert.deepEqual(final.transactions.map(tx=>tx.amount),[-1,1,-1,1]);
 assert.equal((await api(admin,'/admin')).users.find(u=>u.id===alice.id).email,alice.email);
});

test('hosted identities isolate accounts and admin routes',async t=>{
 const {api,env}=setup(t);
 assert.equal((await api(null)).status,401);
 assert.equal((await api({...alice,isAdmin:'true'},'/admin')).status,403);
 assert.equal((await api(bob,'/admin/credits',{amount:500,id:bob.id})).status,403);
 assert.equal((await api(alice,'/payments',{packageId:'p5'},null,{origin:'https://other.invalid'})).status,403);
 assert.equal((await api(alice,'/payments',{packageId:'p5',value:'x'.repeat(8192)})).status,400);
 assert.equal((await api(alice,'/payments',{packageId:'unknown'})).status,409);
 const {payment}=await api(alice,'/payments',{packageId:'p10',userId:bob.id,credits:9999,price:0,status:'approved'});
 assert.equal(payment.userId,alice.id);
 assert.equal(payment.credits,10);
 assert.equal(payment.price,100);
 assert.equal(payment.status,'pending');
 assert.equal((await api(bob)).payments.length,0);
 assert.equal((await api(alice)).balance,0);
 assert.equal(await reserveCredit(env,alice.id),false);
 assert.equal((await api(bob,'/admin/payments',{id:payment.id,decision:'approve'})).status,403);
});

test('payment snapshot survives package edits; manual approval credits exactly once',async t=>{
 const {api}=setup(t);
 const first=await api(alice,'/payments',{packageId:'p5'},'request1');
 const {id}=first.payment;
 assert.equal(first.status,201);
 assert.equal((await api(alice,'/payments',{packageId:'p5'})).payment.id,id);
 assert.equal((await api(alice,'/payments',{packageId:'p10'},'request1')).status,409);
 assert.equal((await api(admin,'/admin/packages',{id:'p5',title:'Новый пакет',price:120,credits:8,active:false})).status,200);
 assert.equal((await api(alice)).packages.some(p=>p.id==='p5'),false);
 const decisions=await Promise.all(Array.from({length:5},()=>api(admin,'/admin/payments',{id,decision:'approve'})));
 assert.ok(decisions.every(d=>d.payment.status==='approved'));
 assert.equal((await api(admin,'/admin/payments',{id,decision:'reject'})).status,409);
 assert.equal((await api(alice,'/payments',{packageId:'p5'},'request1')).payment.id,id);
 assert.equal((await api(alice,'/payments',{packageId:'p5'})).status,409);
 const account=await api(alice);
 assert.equal(account.balance,5);
 assert.equal(account.transactions.length,1);
 assert.equal(account.payments.length,1);
 const second=await api(alice,'/payments',{packageId:'p20'});
 const reject={id:second.payment.id,decision:'reject'};
 assert.equal((await api(admin,'/admin/payments',reject)).payment.status,'rejected');
 assert.equal((await api(admin,'/admin/payments',{...reject,decision:'approve'})).status,409);
 assert.equal((await api(alice)).balance,5);
});

test('signed adjustments enforce idempotence, validation and nonnegative balances',async t=>{
 const {api}=setup(t);
 await api(alice);
 const adjust=(amount,key,id=alice.id)=>api(admin,'/admin/credits',{id,amount},key);
 assert.equal((await adjust(-10)).status,409);
 assert.equal((await adjust(3,'one')).balance,3);
 assert.equal((await adjust(3,'one')).balance,3);
 assert.equal((await adjust(4,'one')).status,409);
 assert.equal((await adjust(-2,'two')).balance,1);
 assert.equal((await adjust(-2,'two')).balance,1);
 assert.equal((await adjust(2,'three',bob.id)).status,404);
 for(const amount of [0,1.5,100001,'5',null])assert.equal((await adjust(amount)).status,400);
 assert.equal((await api(alice)).balance,1);
});

test('database unavailable or failed decision rolls back cleanly',async t=>{
 const {api,db}=setup(t);
 const empty=await handleAccount(new Request('https://studio.example/api/account'),{},alice);
 assert.equal(empty.status,503);
 const {payment}=await api(alice,'/payments',{packageId:'p10'});
 db.exec("CREATE TRIGGER reject_update BEFORE UPDATE ON studio_payments BEGIN SELECT RAISE(ABORT,'PRIVATE INFO'); END");
 const rejected=await api(admin,'/admin/payments',{id:payment.id,decision:'approve'});
 assert.equal(rejected.status,503);
 assert.ok(!rejected.error.includes('PRIVATE INFO'));
 const account=await api(alice);
 assert.equal(account.balance,0);
 assert.equal(account.payments[0].status,'pending');
});
