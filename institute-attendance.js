'use strict';
const crypto=require('node:crypto');
const kinds=['library','computer'];
const key=()=>crypto.randomBytes(24).toString('base64url');
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
const date=ms=>new Date(ms+19800000).toISOString().slice(0,10);
const numeric=v=>typeof v==='number'&&Number.isFinite(v);
function distance(a,b,c,d){const r=Math.PI/180,h=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)))}
function locationValid(lat,lon){return numeric(lat)&&numeric(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180}
function qrValue(site,now){const tick=Math.floor(now/30000);return 'JPATT1:'+site.id+':'+(site.mode==='static'?site.secret:crypto.createHmac('sha256',site.secret).update(String(tick)).digest('base64url'))}
function validQR(site,value,now){return value===qrValue(site,now)||(site.mode==='dynamic'&&now%30000<5000&&value===qrValue(site,now-30000))}
function schema(db){db.exec(`
CREATE TABLE IF NOT EXISTS institute_attendance_sites(
 id INTEGER PRIMARY KEY,institute_id INTEGER NOT NULL REFERENCES institutes(id),kind TEXT NOT NULL CHECK(kind IN ('library','computer')),
 latitude REAL NOT NULL,longitude REAL NOT NULL,radius INTEGER NOT NULL,mode TEXT NOT NULL DEFAULT 'static',secret TEXT NOT NULL UNIQUE,enabled INTEGER NOT NULL DEFAULT 1, UNIQUE(institute_id,kind)
);
CREATE TABLE IF NOT EXISTS institute_attendance_access(
 site_id INTEGER NOT NULL REFERENCES institute_attendance_sites(id),user_id INTEGER NOT NULL REFERENCES users(id),valid_until TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(site_id,user_id)
);
CREATE TABLE IF NOT EXISTS institute_attendance_visits(
 id INTEGER PRIMARY KEY,site_id INTEGER NOT NULL REFERENCES institute_attendance_sites(id),user_id INTEGER NOT NULL REFERENCES users(id),
 entered_ms INTEGER NOT NULL,exited_ms INTEGER,entry_day TEXT NOT NULL, CHECK(exited_ms IS NULL OR exited_ms>=entered_ms)
);
CREATE UNIQUE INDEX IF NOT EXISTS institute_attendance_one_open ON institute_attendance_visits(user_id) WHERE exited_ms IS NULL;
CREATE INDEX IF NOT EXISTS institute_attendance_report ON institute_attendance_visits(site_id,entry_day,user_id);
CREATE TABLE IF NOT EXISTS institute_attendance_challenges(
 user_id INTEGER PRIMARY KEY REFERENCES users(id),nonce_hash TEXT NOT NULL,action TEXT NOT NULL,expires_ms INTEGER NOT NULL
);
`)}
const cleanSite=s=>({id:s.id,institute_id:s.institute_id,kind:s.kind,latitude:s.latitude,longitude:s.longitude,radius:s.radius,mode:s.mode,enabled:!!s.enabled});
function summary(rows,now){const day=date(now),month=day.slice(0,7),today=rows.filter(v=>v.entry_day===day),m=rows.filter(v=>v.entry_day.startsWith(month));return {today_visits:today.length,today_students:new Set(today.map(v=>v.user_id)).size,open_visits:rows.filter(v=>v.exited_ms==null).length,month_days:new Set(m.map(v=>v.entry_day)).size,month_minutes:Math.floor(m.reduce((s,v)=>s+(v.exited_ms==null?0:v.exited_ms-v.entered_ms),0)/60000)}}
function install(app,{db,auth,student,scoped,ownerOnly,authRateLimit,audit,qrImage,clock=Date.now}){
 schema(db);
 const fail=(r,n,e)=>r.status(n).json({error:e}),noStore=(q,r,n)=>{r.set('Cache-Control','no-store');n()};
 const i=(m,p,f)=>app[m]('/api/institute/attendance'+p,scoped,noStore,f);
 const c=(m,p,f)=>app[m]('/api/attendance'+p,auth,student,noStore,f);
 const o=(m,p,f)=>app[m]('/api/owner/attendance'+p,auth,ownerOnly,noStore,f);
 const site=id=>db.prepare('SELECT * FROM institute_attendance_sites WHERE id=?').get(Number(id));
 const eligible=(iid,uid)=>!!db.prepare(`SELECT 1 FROM users u WHERE u.id=? AND u.active=1 AND u.role='student' AND (EXISTS(SELECT 1 FROM institute_members m WHERE m.user_id=u.id AND m.institute_id=? AND m.active=1) OR EXISTS(SELECT 1 FROM marketplace_admissions a WHERE a.user_id=u.id AND a.institute_id=? AND a.status='enrolled'))`).get(uid,iid,iid);
 const access=(s,uid,now)=>s.enabled===1&&eligible(s.institute_id,uid)&&!!db.prepare(`SELECT 1 FROM institute_attendance_access a JOIN institutes i ON i.id=? WHERE a.site_id=? AND a.user_id=? AND a.active=1 AND a.valid_until>=? AND i.active=1 AND i.valid_until>=?`).get(s.institute_id,s.id,uid,date(now),date(now));
 const visitsWhere=(where,val)=>db.prepare(`SELECT v.*,s.kind,s.institute_id,i.name institute_name,u.name student_name FROM institute_attendance_visits v JOIN institute_attendance_sites s ON s.id=v.site_id JOIN institutes i ON i.id=s.institute_id JOIN users u ON u.id=v.user_id WHERE ${where} ORDER BY v.entered_ms DESC`).all(val);
 const report=(rows,now,query={})=>{const page=Math.max(1,Math.min(100000,Math.floor(Number(query.page)||1))),size=100;return {summary:summary(rows,now),visits:rows.slice((page-1)*size,page*size),page,total:rows.length,has_more:page*size<rows.length}};
 i('get','',(req,res)=>{
  const id=req.institute.id,sites=db.prepare('SELECT * FROM institute_attendance_sites WHERE institute_id=?').all(id);
  const students=db.prepare(`SELECT u.id,u.name,u.email FROM users u WHERE u.active=1 AND u.role='student' AND (EXISTS(SELECT 1 FROM institute_members m WHERE m.user_id=u.id AND m.institute_id=? AND m.active=1) OR EXISTS(SELECT 1 FROM marketplace_admissions a WHERE a.user_id=u.id AND a.institute_id=? AND a.status='enrolled')) ORDER BY u.name`).all(id,id);
  const grants=db.prepare('SELECT a.* FROM institute_attendance_access a JOIN institute_attendance_sites s ON s.id=a.site_id WHERE s.institute_id=?').all(id);
  res.json({sites:sites.map(cleanSite),students,grants,...report(visitsWhere('s.institute_id=?',id),clock(),req.query)});
 });
 i('put','/sites/:kind',(req,res)=>{
  const k=req.params.kind,b=req.body||{},id=req.institute.id;
  if(!kinds.includes(k)||!locationValid(b.latitude,b.longitude)||!Number.isInteger(b.radius)||b.radius<50||b.radius>250||!['static','dynamic'].includes(b.mode)||typeof b.enabled!=='boolean')return fail(res,400,'Choose a valid location, radius 50–250 m and QR mode.');
  const prev=db.prepare('SELECT * FROM institute_attendance_sites WHERE institute_id=? AND kind=?').get(id,k);
  if(prev)db.prepare('UPDATE institute_attendance_sites SET latitude=?,longitude=?,radius=?,mode=?,enabled=?,secret=? WHERE id=?').run(b.latitude,b.longitude,b.radius,b.mode,+b.enabled,b.rotate===true||b.mode!==prev.mode?key():prev.secret,prev.id);
  else db.prepare('INSERT INTO institute_attendance_sites(institute_id,kind,latitude,longitude,radius,mode,enabled,secret) VALUES(?,?,?,?,?,?,?,?)').run(id,k,b.latitude,b.longitude,b.radius,b.mode,+b.enabled,key());
  res.json({ok:true});
 });
 i('get','/sites/:id/qr',async(req,res)=>{
  const s=site(req.params.id);if(!s||s.institute_id!==req.institute.id||!s.enabled)return fail(res,404,'Attendance QR not available');
  if(!qrImage)return fail(res,503,'QR generator unavailable');
  try{const now=clock();res.json({image:await qrImage(qrValue(s,now)),mode:s.mode,refresh_ms:s.mode==='dynamic'?30000-now%30000:0})}catch{fail(res,503,'QR generator unavailable')}
 });
 i('put','/sites/:id/access',(req,res)=>{
  const s=site(req.params.id),b=req.body||{},uid=Number(b.user_id),until=String(b.valid_until||'');
  if(!s||s.institute_id!==req.institute.id)return fail(res,404,'Attendance service not found');
  if(!Number.isSafeInteger(uid)||!eligible(s.institute_id,uid)||!/^\d{4}-\d{2}-\d{2}$/.test(until)||!Number.isFinite(Date.parse(until))||new Date(until).toISOString().slice(0,10)!==until||typeof b.active!=='boolean'||(b.active&&until<date(clock())))return fail(res,400,'Choose an enrolled student and valid attendance expiry.');
  db.prepare('INSERT INTO institute_attendance_access(site_id,user_id,valid_until,active) VALUES(?,?,?,?) ON CONFLICT(site_id,user_id) DO UPDATE SET valid_until=excluded.valid_until,active=excluded.active').run(s.id,uid,until,+b.active);
  res.json({ok:true});
 });
 c('get','/mine',(req,res)=>{
  const uid=req.user.id,now=clock(),rows=visitsWhere('v.user_id=?',uid);
  const sites=db.prepare('SELECT s.*,i.name institute_name,a.valid_until FROM institute_attendance_access a JOIN institute_attendance_sites s ON s.id=a.site_id JOIN institutes i ON i.id=s.institute_id WHERE a.user_id=? AND a.active=1').all(uid).filter(s=>access(s,uid,now)).map(s=>({id:s.id,kind:s.kind,institute_name:s.institute_name,valid_until:s.valid_until}));
  res.json({sites,...report(rows,now,req.query)});
 });
 c('post','/challenge',(req,res)=>{
  const action=req.body?.action;if(!['entry','exit'].includes(action))return fail(res,400,'Choose entry or exit.');
  const nonce=key();db.prepare('INSERT INTO institute_attendance_challenges(user_id,nonce_hash,action,expires_ms) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET nonce_hash=excluded.nonce_hash,action=excluded.action,expires_ms=excluded.expires_ms').run(req.user.id,digest(nonce),action,clock()+120000);res.json({nonce});
 });
 c('post','/scan',(req,res)=>{
  const b=req.body||{},uid=req.user.id,now=clock();
  const m=String(b.qr||'').match(/^JPATT1:(\d{1,12}):[A-Za-z0-9_-]{32,43}$/);
  if(!m||!['entry','exit'].includes(b.action)||b.consent!==true||typeof b.nonce!=='string'||b.nonce.length!==32||!locationValid(b.latitude,b.longitude)||!numeric(b.accuracy)||b.accuracy<=0||b.accuracy>100||!numeric(b.location_ms)||b.location_ms<now-60000||b.location_ms>now+10000)return fail(res,400,'Scan live QR, allow accurate fresh GPS and confirm attendance.');
  const s=site(m[1]);if(!s||!s.enabled||!validQR(s,b.qr,now))return fail(res,403,'Invalid or expired attendance QR.');
  const open=db.prepare('SELECT * FROM institute_attendance_visits WHERE user_id=? AND exited_ms IS NULL').get(uid);
  if(!access(s,uid,now)&&!(b.action==='exit'&&open?.site_id===s.id))return fail(res,403,'No active attendance access for this service.');
  if(distance(s.latitude,s.longitude,b.latitude,b.longitude)+b.accuracy>s.radius)return fail(res,403,'Outside attendance area or GPS not accurate enough. Move near the QR and retry.');
  const run=db.transaction(()=>{
   const n=db.prepare('DELETE FROM institute_attendance_challenges WHERE user_id=? AND nonce_hash=? AND action=? AND expires_ms>=?').run(uid,digest(b.nonce),b.action,now);
   if(!n.changes)return {error:'Scan session expired or already used. Start again.'};
   const v=db.prepare('SELECT * FROM institute_attendance_visits WHERE user_id=? AND exited_ms IS NULL').get(uid);
   if(b.action==='entry'){
    if(v)return {error:'An entry is already open. Scan exit before starting another visit.'};
    db.prepare('INSERT INTO institute_attendance_visits(site_id,user_id,entered_ms,entry_day) VALUES(?,?,?,?)').run(s.id,uid,now,date(now));return {entered_ms:now};
   }
   if(!v||v.site_id!==s.id)return {error:'No open entry for this service.'};
   if(now-v.entered_ms<60000)return {error:'Wait one minute before checking out.'};
   db.prepare('UPDATE institute_attendance_visits SET exited_ms=? WHERE id=? AND exited_ms IS NULL').run(now,v.id);return {entered_ms:v.entered_ms,exited_ms:now};
  }).immediate();
  if(run.error)return fail(res,409,run.error);res.json({ok:true,...run});
 });
 o('get','',(req,res)=>{
  const rows=db.prepare('SELECT id,name FROM institutes ORDER BY name').all();
  res.json(rows.map(s=>({...s,...report(visitsWhere('s.institute_id=?',s.id),clock(),req.query)})));
 });
}
module.exports={install,schema,distance,qrValue,validQR,summary};
