'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {DatabaseSync}=require('node:sqlite');
const market=require('../course-marketplace');
function fixture(config={}){
 const db=new DatabaseSync(':memory:');
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE institutes(id INTEGER PRIMARY KEY,name TEXT,logo TEXT DEFAULT '',active INTEGER,valid_until TEXT);
 CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT);
 INSERT INTO institutes VALUES(1,'Alpha','',1,'2099-12-31'),(2,'Beta','',1,'2099-12-31');
 INSERT INTO users VALUES(1,'Owner','owner@example.test','admin'),(2,'Alice','alice@example.test','student'),(3,'Bob','bob@example.test','student');`);
 const routes=new Map(),app={};for(const m of ['get','post','put','delete'])app[m]=(p,...h)=>routes.set(m+' '+p,h);
 const auth=(req,res,next)=>req.user?next():res.status(401).json({error:'login'});
 const ownerOnly=(req,res,next)=>req.user?.id===1?next():res.status(403).json({error:'owner'});
 const scoped=(req,res,next)=>req.institute?next():res.status(401).json({error:'institute'});
 const student=(req,res,next)=>req.user?.role==='student'?next():res.status(403).json({error:'candidate'});
 market.install(app,{db,auth,ownerOnly,scoped,student,...config});
 const owner={id:1,role:'admin'},alice={id:2,role:'student'},bob={id:3,role:'student'},a={id:1},b={id:2};
 async function call(m,path,{user,institute,body={},params={},query={}}={}){
  const hs=routes.get(m+' '+path);assert.ok(hs,m+' '+path);
  const req={user,institute,body,params,query};let status=200,out,ix=0;
  const res={set(){return this},status(v){status=v;return this},json(v){out=v;return this}};
  let pending;const next=()=>{const result=hs[ix++]?.(req,res,next);if(result&&typeof result.then==='function')pending=result;return result};await next();if(pending)await pending;return {status,body:out};
 }
 const profile=async(inst)=>call('put','/api/institute/marketplace/profile',{institute:inst,body:{city:'Lucknow',about:'Computer training institute',address:'Lucknow'}});
 const approve=async(inst,extra={})=>call('put','/api/owner/marketplace/profiles/:id',{user:owner,params:{id:inst.id},body:{status:'approved',commission_percent:'15',...extra}});
 const courseBody={title:'ADCA',category:'Diploma',description:'Computer applications training',syllabus:'Word, Excel, keyboard practice',duration:'12 months',mode:'Offline',fee:'6000'};
 const add=async(inst,extra={})=>call('post','/api/institute/marketplace/courses',{institute:inst,body:{...courseBody,...extra}});
 const approveCourse=async(id)=>call('put','/api/owner/marketplace/courses/:id',{user:owner,params:{id},body:{status:'approved'}});
 const apply=async(id,u=alice)=>call('post','/api/marketplace/apply/:id',{user:u,params:{id},body:{consent:true}});
 const accept=async(id,inst=a)=>call('put','/api/institute/marketplace/admissions/:id',{institute:inst,params:{id},body:{decision:'accepted'}});
 async function ready(extra={},price={}){await profile(a);await approve(a,extra);const id=(await add(a,price)).body.id;await approveCourse(id);const adm=(await apply(id)).body.id;await accept(adm);return {id,adm}}
 return {db,call,owner,alice,bob,a,b,profile,approve,add,approveCourse,apply,accept,ready,courseBody};
}
test('precise commission, money integer arithmetic and invalid inputs',()=>{
 assert.equal(market.paise('6000'),600000);assert.equal(market.paise('15.25'),1525);assert.equal(market.paise('0'),0);
 for(const v of ['-1','2.001','1e3','',Infinity])assert.equal(market.paise(v),null);
 assert.deepEqual(market.split(600000,1500),{commission:90000,partner:510000});
 assert.deepEqual(market.split(101,1500),{commission:15,partner:86});
});
test('public listing requires profile/course approval, hides expired/blocked institutes and edited pending courses',async()=>{
 const f=fixture();await f.profile(f.a);const c=(await f.add(f.a)).body.id;
 const list=()=>f.call('get','/api/marketplace/courses');
 assert.equal((await list()).body.length,0);assert.equal((await f.approveCourse(c)).status,409);
 assert.equal((await f.call('put','/api/owner/marketplace/profiles/:id',{user:f.alice,params:{id:1},body:{status:'approved'}})).status,403);
 await f.approve(f.a);await f.approveCourse(c);assert.equal((await list()).body.length,1);
 assert.equal((await f.call('get','/api/marketplace/courses',{query:{q:'Lucknow'}})).body.length,1);
 assert.equal((await f.call('get','/api/marketplace/courses',{query:{q:'Other City'}})).body.length,0);
 f.db.exec('UPDATE institutes SET active=0 WHERE id=1');assert.equal((await list()).body.length,0);
 f.db.exec('UPDATE institutes SET active=1 WHERE id=1');
 assert.equal((await f.call('put','/api/institute/marketplace/courses/:id',{institute:f.b,params:{id:c},body:{archive:true}})).status,404);
 await f.call('put','/api/institute/marketplace/courses/:id',{institute:f.a,params:{id:c},body:{...f.courseBody,fee:'6500'}});
 assert.equal((await list()).body.length,0);f.db.close();
});
test('admission consent, tenant isolation, price/commission snapshots and free enrollment',async()=>{
 const f=fixture();await f.profile(f.a);await f.approve(f.a);
 const c=(await f.add(f.a)).body.id;await f.approveCourse(c);
 assert.equal((await f.call('post','/api/marketplace/apply/:id',{user:f.alice,params:{id:c},body:{consent:false}})).status,400);
 const a=(await f.apply(c)).body.id;assert.equal((await f.apply(c)).status,409);
 assert.equal((await f.accept(a,f.b)).status,404);
 await f.approve(f.a,{commission_percent:20});assert.equal((await f.accept(a)).status,200);
 const me=(await f.call('get','/api/marketplace/mine',{user:f.alice})).body[0];
 assert.equal(me.fee_paise,600000);assert.equal(me.commission_paise,90000);assert.equal(me.can_checkout,false);
 assert.equal((await f.call('get','/api/marketplace/mine',{user:f.bob})).body.length,0);
 assert.equal((await f.call('get','/api/institute/marketplace',{institute:f.b})).body.admissions.length,0);
 const free=(await f.add(f.a,{fee:0,title:'Free course'})).body.id;await f.approveCourse(free);const app=(await f.apply(free)).body.id;await f.accept(app);
 assert.equal(f.db.prepare('SELECT status,paid_paise FROM marketplace_admissions WHERE id=?').get(app).status,'enrolled');f.db.close();
});
test('manual direct verification and actual commission ledger; unpaid applications do not count',async()=>{
 const f=fixture(),{adm}=await f.ready();const receipt={user:f.owner,params:{id:adm},body:{amount:'6000',reference:'actual-ref-1',verified:true}};
 const dashboard=()=>f.call('get','/api/owner/marketplace',{user:f.owner});
 assert.equal((await dashboard()).body.summary.commission_paise,0);
 assert.equal((await f.call('post','/api/owner/marketplace/admissions/:id/receipt',{...receipt,user:f.alice})).status,403);
 assert.equal((await f.call('post','/api/owner/marketplace/admissions/:id/receipt',{...receipt,body:{...receipt.body,amount:'5000'}})).status,409);
 assert.equal((await f.call('post','/api/owner/marketplace/admissions/:id/receipt',receipt)).status,200);
 assert.equal((await f.call('post','/api/owner/marketplace/admissions/:id/receipt',receipt)).status,409);
 let s=(await dashboard()).body.summary;assert.equal(s.commission_paise,90000);assert.equal(s.commission_received_paise,0);
 assert.equal((await f.call('post','/api/owner/marketplace/admissions/:id/commission',{user:f.owner,params:{id:adm},body:{amount:'900',reference:'actual-commission-ref',verified:true}})).status,200);
 s=(await dashboard()).body.summary;assert.equal(s.commission_received_paise,90000);assert.equal(s.partner_paise,510000);f.db.close();
});
test('checkout disabled by default even when an account was configured',async()=>{
 let called=0;const f=fixture({gatewayReady:()=>true,gatewayApi:async()=>{called++}});
 const {adm}=await f.ready({linked_account:'acc_Test123',payout_approved:true});
 assert.equal((await f.call('post','/api/marketplace/admissions/:id/order',{user:f.alice,params:{id:adm}})).status,403);assert.equal(called,0);f.db.close();
});
test('Route checkout server price split, order reuse, capture verification, partial and full refund ledger',async()=>{
 let create=0,refund=0,captured=false;
 const f=fixture({checkoutEnabled:()=>true,gatewayReady:()=>true,keyId:()=> 'rzp_test_example',gatewayApi:async(p,o)=>{
  if(p==='/orders'){create++;const v=JSON.parse(o.body);assert.equal(v.amount,600000);assert.deepEqual(v.transfers,[{account:'acc_Test123',amount:510000,currency:'INR'}]);return {id:'order_Test123',amount:600000,currency:'INR'}}
  if(p==='/orders/order_Test123')return {id:'order_Test123',amount:600000,currency:'INR'};
  if(p==='/orders/order_Test123/payments')return {items:captured?[{id:'pay_Test123',order_id:'order_Test123',currency:'INR',amount:600000,amount_refunded:refund,status:refund===600000?'refunded':'captured'}]:[]};
  throw Error('unexpected gateway call');
 }});
 const {adm}=await f.ready({linked_account:'acc_Test123',payout_approved:true});
 const order=()=>f.call('post','/api/marketplace/admissions/:id/order',{user:f.alice,params:{id:adm},body:{amount:1,account:'acc_Attacker'}});
 assert.equal((await order()).body.amount,600000);assert.equal((await order()).body.order_id,'order_Test123');assert.equal(create,1);
 assert.equal((await f.call('post','/api/marketplace/admissions/:id/order',{user:f.bob,params:{id:adm}})).status,404);
 const sync=()=>f.call('post','/api/marketplace/admissions/:id/sync',{user:f.alice,params:{id:adm},body:{status:'paid'}});
 assert.equal((await sync()).status,409);captured=true;assert.equal((await sync()).body.status,'enrolled');
 assert.equal((await sync()).body.status,'enrolled');refund=100000;assert.equal((await sync()).body.status,'refund_review');
 let s=(await f.call('get','/api/owner/marketplace',{user:f.owner})).body.summary;assert.equal(s.net_paise,500000);assert.equal(s.commission_paise,75000);
 assert.equal(s.commission_received_paise,0);refund=600000;assert.equal((await sync()).body.status,'refunded');
 s=(await f.call('get','/api/owner/marketplace',{user:f.owner})).body.summary;assert.equal(s.net_paise,0);f.db.close();
});
test('uncertain order creation must never retry automatically or enable manual recording',async()=>{
 let count=0;const f=fixture({checkoutEnabled:()=>true,gatewayReady:()=>true,gatewayApi:async()=>{count++;throw Error('timeout')}});
 const {adm}=await f.ready({linked_account:'acc_Test123',payout_approved:true});
 const order=()=>f.call('post','/api/marketplace/admissions/:id/order',{user:f.alice,params:{id:adm}});
 assert.equal((await order()).status,503);assert.equal((await order()).status,409);assert.equal(count,1);
 assert.equal((await f.call('post','/api/owner/marketplace/admissions/:id/receipt',{user:f.owner,params:{id:adm},body:{amount:'6000',reference:'ref123',verified:true}})).status,409);f.db.close();
});
test('new catalog and admin portal scripts parse and checkout requires explicit env flag',()=>{
 const src=fs.readFileSync(require.resolve('../server.js'),'utf8'),html=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
 assert.match(src,/MARKETPLACE_CHECKOUT_ENABLED==='true'/);assert.match(html,/href="#courses"/);assert.match(html,/ownerTab\('marketplace',this\)/);
 assert.doesNotThrow(()=>new vm.Script(fs.readFileSync(require.resolve('../public/course-marketplace-ui.js'),'utf8')));
 for(const [,attrs,script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/\bsrc\s*=|type=["']application\//i.test(attrs))assert.doesNotThrow(()=>new vm.Script(script));
});
