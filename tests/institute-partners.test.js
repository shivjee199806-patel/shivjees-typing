'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),vm=require('node:vm');
const {DatabaseSync}=require('node:sqlite');
const mod=require('../institute-partners');
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT,active INTEGER);
 CREATE TABLE exams(id INTEGER PRIMARY KEY,name TEXT,language TEXT,active INTEGER);
 CREATE TABLE results(id INTEGER PRIMARY KEY,user_id INTEGER,exam_id INTEGER,mode TEXT,net_wpm REAL,accuracy REAL,live_test_id INTEGER,attempt_status TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
 INSERT INTO users VALUES(1,'Owner','owner@example.test','admin',1),(2,'Ordinary admin','admin@example.test','admin',1),(3,'Alice','alice@example.test','student',1),(4,'Bob','bob@example.test','student',1),(5,'Carol','carol@example.test','student',1);
 INSERT INTO exams VALUES(1,'English exam','English',1);
 INSERT INTO results(user_id,mode,net_wpm,accuracy,attempt_status) VALUES(3,'practice',99,99,'submitted');`);
 const db={exec:s=>sqlite.exec(s),prepare:s=>sqlite.prepare(s),transaction(fn){function txn(...args){sqlite.exec('BEGIN IMMEDIATE');try{const result=fn(...args);sqlite.exec('COMMIT');return result}catch(err){sqlite.exec('ROLLBACK');throw err}}txn.immediate=txn;return txn}};
 const routes=new Map(),app={};for(const method of ['get','post','put','delete'])app[method]=(path,...handlers)=>routes.set(method+' '+path,handlers);
 const auth=(req,res,next)=>req.user?next():res.status(401).json({error:'auth required'});
 const ownerOnly=(req,res,next)=>req.user?.id===1?next():res.status(403).json({error:'owner only'});
 const bcrypt={hashSync:v=>crypto.createHash('sha256').update(v).digest('hex'),compareSync:(v,h)=>bcrypt.hashSync(v)===h};
 mod.install(app,{db,bcrypt,auth,ownerOnly,authRateLimit:(r,s,n)=>n(),audit:()=>{}});
 function call(method,path,{user,token,body={},params={}}={}){
  const handlers=routes.get(method+' '+path);assert.ok(handlers,'registered '+method+path);
  let status=200,out;const req={user,headers:token?{authorization:'Institute '+token}:{},body,params};
  const res={set(){return this},status(n){status=n;return this},json(v){out=v;return this}};let ix=0;
  const next=()=>handlers[ix++]?.(req,res,next);next();return {status,body:out};
 }
 const owner={id:1,role:'admin'},alice={id:3,email:'alice@example.test',role:'student'},bob={id:4,email:'bob@example.test',role:'student'},carol={id:5,email:'carol@example.test',role:'student'};
 const add=(name,email,seat=2)=>call('post','/api/owner/institutes',{user:owner,body:{name,email,seat_limit:seat,valid_until:'2099-12-31',monthly_fee:999}}).body;
 const sign=x=>call('post','/api/institute/login',{body:{email:x.institute.email,password:x.temporary_password}}).body.token;
 const invite=(t,u,batch='A')=>call('post','/api/institute/invite',{token:t,body:{email:u.email,batch}}).body.code;
 const join=(u,code,consent=true)=>call('post','/api/institute/student/join',{user:u,body:{code,consent}});
 const report=t=>call('get','/api/institute/dashboard',{token:t});
 return {db,call,owner,alice,bob,carol,add,sign,invite,join,report,sqlite};
}
test('owner only manages institutes; partner login is independent and secrets never returned in list/dashboard',()=>{
 const f=fixture();
 assert.equal(f.call('get','/api/owner/institutes',{user:{id:2,role:'admin'}}).status,403);
 const x=f.add('Alpha Institute','alpha@example.test'),t=f.sign(x);assert.equal(t.length,32);
 assert.equal(f.call('get','/api/owner/institutes',{token:t}).status,401);
 assert.equal(f.call('get','/api/institute/dashboard',{user:f.owner}).status,401);
 const rows=f.call('get','/api/owner/institutes',{user:f.owner}).body;assert.equal(rows.length,1);assert.ok(!JSON.stringify(rows).includes('password'));
 assert.ok(!JSON.stringify(f.report(t).body).includes('password_hash'));assert.equal(f.report(t).body.institute.id,x.institute.id);
 f.sqlite.close();
});
test('invites bound to account email, consent, single use, seats and one membership; no old result changes',()=>{
 const f=fixture(),x=f.add('Alpha Institute','alpha@example.test',1),y=f.add('Beta Institute','beta@example.test'),tx=f.sign(x),ty=f.sign(y);
 const code=f.invite(tx,f.alice);
 assert.equal(f.join(f.bob,code).status,409);
 assert.equal(f.join(f.alice,code,false).status,400);
 assert.equal(f.join(f.alice,code).status,200);assert.equal(f.join(f.alice,code).status,409);
 assert.equal(f.call('post','/api/institute/invite',{token:tx,body:{email:f.bob.email}}).status,409);
 assert.equal(f.join(f.alice,f.invite(ty,f.alice)).status,409);
 assert.equal(f.report(tx).body.students[0].attempts,0);
 assert.equal(f.db.prepare('SELECT net_wpm FROM results WHERE id=1').get().net_wpm,99);
 assert.equal(mod.activeInstituteAccess(f.db,f.alice.id).institute_id,x.institute.id);
 assert.equal(mod.activeInstituteAccess(f.db,f.bob.id),null);
 f.sqlite.close();
});
test('isolation: only results after enrollment, no live or ended results; cross-institute mutation denied',()=>{
 const f=fixture(),x=f.add('Alpha Institute','alpha@example.test'),y=f.add('Beta Institute','beta@example.test'),tx=f.sign(x),ty=f.sign(y);
 assert.equal(f.join(f.alice,f.invite(tx,f.alice)).status,200);
 assert.equal(f.join(f.bob,f.invite(ty,f.bob)).status,200);
 f.db.exec("INSERT INTO results(user_id,mode,net_wpm,accuracy,attempt_status) VALUES(3,'practice',42,90,'submitted'),(3,'practice',55,99,'ended'),(4,'practice',82,100,'submitted'); INSERT INTO results(user_id,mode,net_wpm,accuracy,live_test_id,attempt_status) VALUES(3,'live',100,100,22,'submitted')");
 const a=f.report(tx).body.students,b=f.report(ty).body.students;
 assert.equal(a.length,1);assert.equal(a[0].best_wpm,42);assert.equal(a[0].attempts,1);assert.equal(b[0].best_wpm,82);
 assert.equal(f.call('delete','/api/institute/members/:id',{token:ty,params:{id:a[0].id}}).status,404);
 assert.equal(f.call('put','/api/institute/members/:id/batch',{token:ty,params:{id:a[0].id},body:{batch:'Other'}}).status,404);
 assert.equal(f.call('post','/api/institute/student/leave',{user:f.alice}).status,200);
 assert.equal(f.report(tx).body.students.length,0);assert.equal(mod.activeInstituteAccess(f.db,f.alice.id),null);
 assert.equal(f.db.prepare('SELECT COUNT(*) n FROM results WHERE user_id=3').get().n,4);f.sqlite.close();
});
test('blocking, expiry, reset and receipt controls; existing candidate records preserved',()=>{
 const f=fixture(),x=f.add('Alpha Institute','alpha@example.test'),t=f.sign(x),id=x.institute.id;f.join(f.alice,f.invite(t,f.alice));
 assert.equal(f.call('put','/api/owner/institutes/:id',{user:f.owner,params:{id},body:{active:false}}).status,200);
 assert.equal(f.report(t).status,401);assert.equal(mod.activeInstituteAccess(f.db,f.alice.id),null);
 assert.equal(f.call('put','/api/owner/institutes/:id',{user:f.owner,params:{id},body:{active:true,valid_until:'2000-01-01'}}).status,200);
 assert.equal(f.call('post','/api/institute/login',{body:{email:x.institute.email,password:x.temporary_password}}).status,403);
 assert.equal(f.call('post','/api/owner/institutes/:id/receipt',{user:f.owner,params:{id},body:{amount:999,valid_until:'2099-12-31'}}).status,200);
 assert.equal(f.call('get','/api/owner/institutes',{user:f.owner}).body[0].received,999);
 const t2=f.sign(x),reset=f.call('post','/api/owner/institutes/:id/reset-password',{user:f.owner,params:{id}}).body;
 assert.equal(f.report(t2).status,401);assert.equal(f.call('post','/api/institute/login',{body:{email:x.institute.email,password:x.temporary_password}}).status,401);
 assert.ok(f.sign({...x,temporary_password:reset.temporary_password}));assert.equal(f.db.prepare('SELECT COUNT(*) n FROM users').get().n,5);f.sqlite.close();
});
test('assign tests by batch; count completion only after assignment and enrollment; tenant mutation denied',()=>{
 const f=fixture(),x=f.add('Alpha Institute','alpha@example.test'),y=f.add('Beta Institute','beta@example.test'),tx=f.sign(x),ty=f.sign(y);
 f.join(f.alice,f.invite(tx,f.alice,'Morning'));f.join(f.bob,f.invite(tx,f.bob,'Evening'));
 assert.equal(f.call('post','/api/institute/assignments',{token:tx,body:{title:'Morning practice',batch:'Morning',due_date:'2099-12-31',exam_id:''}}).status,200);
 const view=u=>f.call('get','/api/institute/student',{user:u}).body.assignments;
 assert.equal(view(f.alice).length,1);assert.equal(view(f.bob).length,0);assert.equal(view(f.alice)[0].completed,0);
 f.db.exec("INSERT INTO results(user_id,mode,net_wpm,accuracy,attempt_status) VALUES(3,'practice',35,95,'submitted')");
 assert.equal(view(f.alice)[0].completed,1);const a=f.report(tx).body.assignments[0];assert.equal(a.completed,1);
 assert.equal(f.call('delete','/api/institute/assignments/:id',{token:ty,params:{id:a.id}}).status,404);f.sqlite.close();
});
test('isolated UI and server integration; no regression on official exam algorithms or personal access',()=>{
 const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8'),src=fs.readFileSync(require.resolve('../server.js'),'utf8');
 assert.match(html,/ownerTab\('institutes',this\)/);assert.match(html,/href="#institute-join"/);
 assert.match(src,/institutePartners.install\(app,\{db,bcrypt,auth,ownerOnly,authRateLimit,audit,marketplace:/);
 assert.match(src,/if\(blocked\)return[^\n]*\n const partner=institutePartners.activeInstituteAccess/);
 assert.match(src,/const access=activeOverallAccess\(req.user.id\);res.json/);
 for(const [,attrs,script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/\bsrc\s*=|type=["']application\//i.test(attrs))assert.doesNotThrow(()=>new vm.Script(script));
 assert.doesNotThrow(()=>new vm.Script(fs.readFileSync(require.resolve('../public/institute-ui.js'),'utf8')));
});
