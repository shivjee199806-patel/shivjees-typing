'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {DatabaseSync}=require('node:sqlite');
const mod=require('../institute-attendance');
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE institutes(id INTEGER PRIMARY KEY,name TEXT,active INTEGER,valid_until TEXT);
 CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT,role TEXT,active INTEGER);
 CREATE TABLE institute_members(institute_id INTEGER,user_id INTEGER,active INTEGER);
 CREATE TABLE marketplace_admissions(institute_id INTEGER,user_id INTEGER,status TEXT);
 INSERT INTO institutes VALUES(1,'Alpha',1,'2099-12-31'),(2,'Beta',1,'2099-12-31');
 INSERT INTO users VALUES(1,'Owner','o@example.test','admin',1),(2,'Alice','a@example.test','student',1),(3,'Bob','b@example.test','student',1),(4,'Carol','c@example.test','student',1);
 INSERT INTO institute_members VALUES(1,2,1),(2,3,1);INSERT INTO marketplace_admissions VALUES(1,4,'enrolled');`);
 const db={exec:s=>sqlite.exec(s),prepare:s=>sqlite.prepare(s),transaction(fn){const t=()=>{sqlite.exec('BEGIN IMMEDIATE');try{const r=fn();sqlite.exec('COMMIT');return r}catch(e){sqlite.exec('ROLLBACK');throw e}};t.immediate=t;return t}};
 const routes=new Map(),app={};for(const m of ['get','post','put'])app[m]=(p,...h)=>routes.set(m+' '+p,h);
 const auth=(q,r,n)=>q.user?n():r.status(401).json({error:'login'}),student=(q,r,n)=>q.user?.role==='student'?n():r.status(403).json({error:'student'}),ownerOnly=(q,r,n)=>q.user?.id===1?n():r.status(403).json({error:'owner'}),scoped=(q,r,n)=>q.institute?n():r.status(401).json({error:'institute login'});
 let now=Date.parse('2026-12-19T04:00:00Z');
 mod.install(app,{db,auth,student,ownerOnly,scoped,clock:()=>now,qrImage:async v=>v});
 const a={id:1},b={id:2},alice={id:2,role:'student'},bob={id:3,role:'student'},carol={id:4,role:'student'},owner={id:1,role:'admin'};
 async function call(m,p,{user,institute,body={},params={}}={}){
  const hs=routes.get(m+' '+p);assert.ok(hs,p);let status=200,out,ix=0,pending;
  const q={user,institute,body,params},r={set(){return this},status(v){status=v;return this},json(v){out=v;return this}};
  const next=()=>{const z=hs[ix++]?.(q,r,next);if(z?.then)pending=z;return z};await next();if(pending)await pending;return {status,body:out};
 }
 const cfg={latitude:26.85,longitude:80.95,radius:150,mode:'static',enabled:true};
 const setup=async(inst=a,kind='library',extra={})=>{const r=await call('put','/api/institute/attendance/sites/:kind',{institute:inst,params:{kind},body:{...cfg,...extra}});assert.equal(r.status,200);return db.prepare('SELECT * FROM institute_attendance_sites WHERE institute_id=? AND kind=?').get(inst.id,kind).id};
 const grant=(id,u=alice,inst=a,extra={})=>call('put','/api/institute/attendance/sites/:id/access',{institute:inst,params:{id},body:{user_id:u.id,valid_until:'2099-12-31',active:true,...extra}});
 const qr=async(id,inst=a)=>(await call('get','/api/institute/attendance/sites/:id/qr',{institute:inst,params:{id}})).body.image;
 const challenge=async(action,u=alice)=>(await call('post','/api/attendance/challenge',{user:u,body:{action}})).body.nonce;
 const scan=async(q,action='entry',u=alice,extra={})=>call('post','/api/attendance/scan',{user:u,body:{qr:q,action,nonce:await challenge(action,u),consent:true,latitude:cfg.latitude,longitude:cfg.longitude,location_ms:now,accuracy:15,...extra}});
 return {db,sqlite,call,a,b,alice,bob,carol,owner,setup,grant,qr,challenge,scan,cfg,advance:ms=>now+=ms,now:()=>now};
}
test('printed QR remains valid; separate service QR, tenant isolation and rotation',async()=>{
 const f=fixture(),l=await f.setup(),c=await f.setup(f.a,'computer'),other=await f.setup(f.b);
 const q=await f.qr(l);assert.notEqual(q,await f.qr(c));f.advance(600000);assert.equal(await f.qr(l),q);
 assert.equal((await f.call('get','/api/institute/attendance/sites/:id/qr',{institute:f.b,params:{id:l}})).status,404);
 assert.equal((await f.grant(l,f.bob,f.b)).status,404);assert.equal((await f.grant(l,f.bob)).status,400);
 await f.setup(f.a,'library',{rotate:true});assert.notEqual(await f.qr(l),q);assert.equal((await f.scan(q)).status,403);assert.notEqual(l,other);f.sqlite.close();
});
test('valid membership and GPS accuracy, fresh coordinates, consent, login are required',async()=>{
 const f=fixture(),id=await f.setup(),q=await f.qr(id);
 assert.equal((await f.scan(q)).status,403);assert.equal((await f.grant(id)).status,200);
 for(const extra of [{latitude:26.9},{accuracy:150},{accuracy:0},{location_ms:f.now()-61000},{consent:false},{latitude:'26.85'}])assert.notEqual((await f.scan(q,'entry',f.alice,extra)).status,200);
 assert.equal((await f.scan(q,'entry',f.bob)).status,403);
 assert.equal((await f.call('post','/api/attendance/scan',{body:{qr:q}})).status,401);
 assert.equal((await f.grant(id,f.carol)).status,200);assert.equal((await f.scan(q,'entry',f.carol)).status,200);
 f.sqlite.close();
});
test('explicit entry and exit, replay denied, duplicate entry cannot toggle, duration and private reporting',async()=>{
 const f=fixture(),id=await f.setup(),q=await f.qr(id);await f.grant(id);
 const nonce=await f.challenge('entry');
 assert.equal((await f.scan(q,'entry',f.alice,{nonce})).status,409); // new challenge invalidates previous
 assert.equal((await f.scan(q)).status,200);assert.equal((await f.scan(q)).status,409);
 assert.equal((await f.scan(q,'exit')).status,409);
 f.advance(90*60000);assert.equal((await f.scan(q,'exit')).status,200);
 const me=(await f.call('get','/api/attendance/mine',{user:f.alice})).body;
 assert.equal(me.summary.today_visits,1);assert.equal(me.summary.month_days,1);assert.equal(me.summary.month_minutes,90);assert.equal(me.summary.open_visits,0);
 assert.equal((await f.call('get','/api/attendance/mine',{user:f.bob})).body.visits.length,0);
 assert.equal((await f.call('get','/api/institute/attendance',{institute:f.b})).body.visits.length,0);
 const admin=(await f.call('get','/api/institute/attendance',{institute:f.a})).body;assert.equal(admin.visits[0].student_name,'Alice');assert.equal(admin.visits[0].latitude,undefined);assert.ok(!JSON.stringify(admin).includes('secret'));
 assert.equal((await f.call('get','/api/owner/attendance',{user:f.alice})).status,403);
 assert.equal((await f.call('get','/api/owner/attendance',{user:f.owner})).body[0].summary.month_minutes,90);
 f.sqlite.close();
});
test('expired access blocks entry; open visits remain unfinished and are not counted as study time',async()=>{
 const f=fixture(),id=await f.setup(),q=await f.qr(id);await f.grant(id);
 await f.scan(q);f.advance(3600000);
 let me=(await f.call('get','/api/attendance/mine',{user:f.alice})).body;assert.equal(me.summary.open_visits,1);assert.equal(me.summary.month_minutes,0);
 await f.grant(id,f.alice,f.a,{active:false});assert.equal((await f.scan(q,'exit')).status,200);assert.equal((await f.scan(q)).status,403);f.sqlite.close();
});
test('dynamic mode rolls over every 30 seconds; old code expires with short grace',async()=>{
 const f=fixture(),id=await f.setup(f.a,'computer',{mode:'dynamic'});await f.grant(id);const q=await f.qr(id);
 f.advance(36000);assert.notEqual(await f.qr(id),q);assert.equal((await f.scan(q)).status,403);assert.equal((await f.scan(await f.qr(id))).status,200);f.sqlite.close();
});
test('camera-only UI and scoped browser permissions; scripts parse',()=>{
 const root=__dirname+'/../',ui=fs.readFileSync(root+'public/institute-attendance-ui.js','utf8'),server=fs.readFileSync(root+'server.js','utf8'),html=fs.readFileSync(root+'public/index.html','utf8');
 assert.match(ui,/getUserMedia/);assert.match(ui,/BarcodeDetector/);assert.doesNotMatch(ui,/type=["']file|FileReader/);assert.match(ui,/maximumAge:0/);assert.match(server,/scanPage\?'camera=\(self\), microphone=\(\), geolocation=\(self\)'/);
 assert.match(html,/My Attendance/);assert.match(html,/ownerTab\('attendance',this\)/);assert.doesNotThrow(()=>new vm.Script(ui));
});
