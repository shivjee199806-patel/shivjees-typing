'use strict';
// Independent partner accounts; never grant site administrator privileges.
const crypto=require('node:crypto');
const hash=v=>crypto.createHash('sha256').update(String(v)).digest('hex');
const token=()=>crypto.randomBytes(24).toString('base64url');
const text=(v,n)=>String(v??'').trim().slice(0,n);
const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v))&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const email=v=>text(v,254).toLowerCase();
const validEmail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const today=()=>new Date(Date.now()+330*60000).toISOString().slice(0,10);
const active=i=>!!i&&i.active===1&&i.valid_until>=today();
const int=(v,min,max)=>Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
function schema(db){db.exec(`
CREATE TABLE IF NOT EXISTS institutes(
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 password_hash TEXT NOT NULL, seat_limit INTEGER NOT NULL CHECK(seat_limit BETWEEN 1 AND 10000),
 valid_until TEXT NOT NULL, monthly_fee INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
 logo TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS institute_sessions(token_hash TEXT PRIMARY KEY,institute_id INTEGER NOT NULL REFERENCES institutes(id),expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS institute_invites(id INTEGER PRIMARY KEY,institute_id INTEGER NOT NULL REFERENCES institutes(id),code_hash TEXT NOT NULL UNIQUE,email TEXT NOT NULL,batch TEXT NOT NULL DEFAULT '',expires_at TEXT NOT NULL,used_at TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS institute_members(id INTEGER PRIMARY KEY,institute_id INTEGER NOT NULL REFERENCES institutes(id),user_id INTEGER NOT NULL REFERENCES users(id),batch TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1,joined_result_id INTEGER NOT NULL DEFAULT 0,joined_at TEXT DEFAULT CURRENT_TIMESTAMP,left_at TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS institute_one_active_membership ON institute_members(user_id) WHERE active=1;
CREATE INDEX IF NOT EXISTS institute_member_scope ON institute_members(institute_id,active,user_id);
CREATE TABLE IF NOT EXISTS institute_receipts(id INTEGER PRIMARY KEY,institute_id INTEGER NOT NULL REFERENCES institutes(id),amount INTEGER NOT NULL CHECK(amount>=0),note TEXT NOT NULL DEFAULT '',valid_until TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS institute_assignments(id INTEGER PRIMARY KEY,institute_id INTEGER NOT NULL REFERENCES institutes(id),title TEXT NOT NULL,exam_id INTEGER REFERENCES exams(id),batch TEXT NOT NULL DEFAULT '',due_date TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP,start_result_id INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1);
`)}
function activeInstituteAccess(db,uid){
 if(!Number.isSafeInteger(Number(uid))||Number(uid)<1)return null;
 return db.prepare(`SELECT i.id institute_id,i.name,i.valid_until FROM institute_members m JOIN institutes i ON i.id=m.institute_id JOIN users u ON u.id=m.user_id WHERE m.user_id=? AND m.active=1 AND u.active=1 AND u.role='student' AND i.active=1 AND i.valid_until>=? LIMIT 1`).get(Number(uid),today())||null;
}
function seats(db,id){return Number(db.prepare('SELECT COUNT(*) n FROM institute_members WHERE institute_id=? AND active=1').get(id).n)}
function publicInstitute(i){return {id:i.id,name:i.name,email:i.email,seat_limit:i.seat_limit,valid_until:i.valid_until,monthly_fee:i.monthly_fee,active:!!i.active,licensed:active(i),logo:i.logo||''}}
function validated(b){
 const name=text(b.name,140),e=email(b.email),valid_until=text(b.valid_until,10),seat_limit=Number(b.seat_limit),monthly_fee=Number(b.monthly_fee??0);
 if(name.length<2||!validEmail(e)||!date(valid_until)||!int(seat_limit,1,10000)||!int(monthly_fee,0,10000000))return null;
 return {name,email:e,valid_until,seat_limit,monthly_fee};
}
function install(app,{db,bcrypt,auth,ownerOnly,authRateLimit,audit,marketplace={}}){
 schema(db);
 const fail=(res,status,error)=>res.status(status).json({error});
 const get=id=>db.prepare('SELECT * FROM institutes WHERE id=?').get(Number(id));
 const scoped=(req,res,next)=>{
  const raw=String(req.headers.authorization||'').match(/^Institute ([A-Za-z0-9_-]{32})$/)?.[1];
  if(!raw)return fail(res,401,'Institute login required');
  const row=db.prepare(`SELECT i.* FROM institute_sessions s JOIN institutes i ON i.id=s.institute_id WHERE s.token_hash=? AND datetime(s.expires_at)>datetime('now')`).get(hash(raw));
  if(!row)return fail(res,401,'Session expired. Sign in again.');
  if(!active(row))return fail(res,403,'Institute license inactive or expired. Contact JP Typing.');
  req.institute=row;req.instituteSession=hash(raw);res.set('Cache-Control','no-store');next();
 };
 const ownerRoute=(method,path,fn)=>app[method]('/api/owner/institutes'+path,auth,ownerOnly,(req,res)=>{res.set('Cache-Control','no-store');return fn(req,res)});
 ownerRoute('get','',(req,res)=>{
  const rows=db.prepare('SELECT * FROM institutes ORDER BY id DESC').all().map(i=>({...publicInstitute(i),students:seats(db,i.id),received:Number(db.prepare('SELECT COALESCE(SUM(amount),0) n FROM institute_receipts WHERE institute_id=?').get(i.id).n)}));
  res.json(rows);
 });
 ownerRoute('post','',(req,res)=>{
  const b=validated(req.body||{});if(!b||b.valid_until<today())return fail(res,400,'Enter name, email, student limit and valid future expiry.');
  if(db.prepare('SELECT id FROM institutes WHERE email=? COLLATE NOCASE').get(b.email))return fail(res,409,'Institute email already registered');
  const pass=token(),id=Number(db.prepare('INSERT INTO institutes(name,email,password_hash,seat_limit,valid_until,monthly_fee) VALUES(?,?,?,?,?,?)').run(b.name,b.email,bcrypt.hashSync(pass,12),b.seat_limit,b.valid_until,b.monthly_fee).lastInsertRowid);
  audit?.(req,'CREATE','institute',id,b.name);res.status(201).json({institute:publicInstitute(get(id)),temporary_password:pass});
 });
 ownerRoute('put','/:id',(req,res)=>{
  const i=get(req.params.id);if(!i)return fail(res,404,'Institute not found');const request=req.body||{},b=validated({...i,...request});
  const enabled=request.active===undefined?i.active:request.active===true?1:request.active===false?0:null;
  if(!b||enabled===null||b.seat_limit<seats(db,i.id))return fail(res,400,'Invalid settings or seat limit below current enrollment');
  if(db.prepare('SELECT id FROM institutes WHERE email=? COLLATE NOCASE AND id<>?').get(b.email,i.id))return fail(res,409,'Email already in use');
  db.transaction(()=>{db.prepare('UPDATE institutes SET name=?,email=?,seat_limit=?,valid_until=?,monthly_fee=?,active=? WHERE id=?').run(b.name,b.email,b.seat_limit,b.valid_until,b.monthly_fee,enabled,i.id);if(!enabled||b.email!==i.email||b.valid_until<today())db.prepare('DELETE FROM institute_sessions WHERE institute_id=?').run(i.id)})();
  audit?.(req,'UPDATE','institute',i.id,'License settings');res.json(publicInstitute(get(i.id)));
 });
 ownerRoute('post','/:id/reset-password',(req,res)=>{
  const i=get(req.params.id);if(!i)return fail(res,404,'Institute not found');const pass=token();db.transaction(()=>{db.prepare('UPDATE institutes SET password_hash=? WHERE id=?').run(bcrypt.hashSync(pass,12),i.id);db.prepare('DELETE FROM institute_sessions WHERE institute_id=?').run(i.id)})();audit?.(req,'UPDATE','institute',i.id,'Reset institute password');res.json({temporary_password:pass});
 });
 ownerRoute('post','/:id/receipt',(req,res)=>{
  const i=get(req.params.id),b=req.body||{};if(!i)return fail(res,404,'Institute not found');
  if(!int(b.amount,1,10000000)||!date(b.valid_until)||b.valid_until<today()||b.valid_until<i.valid_until)return fail(res,400,'Enter received amount and expiry (cannot shorten current license)');
  db.transaction(()=>{db.prepare('INSERT INTO institute_receipts(institute_id,amount,note,valid_until) VALUES(?,?,?,?)').run(i.id,Number(b.amount),text(b.note,200),b.valid_until);db.prepare('UPDATE institutes SET valid_until=? WHERE id=?').run(b.valid_until,i.id)})();audit?.(req,'UPDATE','institute',i.id,'Received renewal recorded');res.json(publicInstitute(get(i.id)));
 });
 app.post('/api/institute/login',authRateLimit,(req,res)=>{
  res.set('Cache-Control','no-store');const e=email(req.body?.email),pass=String(req.body?.password||'');
  if(!validEmail(e)||pass.length<12||pass.length>72)return fail(res,401,'Invalid institute credentials');
  const i=db.prepare('SELECT * FROM institutes WHERE email=? COLLATE NOCASE').get(e);
  if(!i||!bcrypt.compareSync(pass,i.password_hash))return fail(res,401,'Invalid institute credentials');
  if(!active(i))return fail(res,403,'Institute license inactive or expired');
  const raw=token();db.prepare("DELETE FROM institute_sessions WHERE datetime(expires_at)<=datetime('now')").run();
  db.prepare("INSERT INTO institute_sessions(token_hash,institute_id,expires_at) VALUES(?,?,datetime('now','+12 hours'))").run(hash(raw),i.id);
  res.json({token:raw,institute:publicInstitute(i)});
 });
 app.post('/api/institute/logout',scoped,(req,res)=>{db.prepare('DELETE FROM institute_sessions WHERE token_hash=?').run(req.instituteSession);res.json({ok:true})});
 app.post('/api/institute/password',scoped,authRateLimit,(req,res)=>{
  const old=String(req.body?.old_password||''),next=String(req.body?.new_password||'');
  if(old.length>72||!bcrypt.compareSync(old,req.institute.password_hash)||Buffer.byteLength(next)<12||Buffer.byteLength(next)>72)return fail(res,400,'Enter correct current password and new 12–72 byte password');
  db.transaction(()=>{db.prepare('UPDATE institutes SET password_hash=? WHERE id=?').run(bcrypt.hashSync(next,12),req.institute.id);db.prepare('DELETE FROM institute_sessions WHERE institute_id=?').run(req.institute.id)})();res.json({ok:true});
 });
 app.get('/api/institute/dashboard',scoped,(req,res)=>{
  const i=req.institute;
  // No old results, unsubmitted or unpublished live results; no other tenants or passwords.
  const students=db.prepare(`SELECT m.id,m.batch,m.joined_at,u.name,u.email,COUNT(r.id) attempts,COALESCE(MAX(r.net_wpm),0) best_wpm,COALESCE(AVG(r.accuracy),0) avg_accuracy
   FROM institute_members m JOIN users u ON u.id=m.user_id LEFT JOIN results r ON r.user_id=m.user_id AND r.id>m.joined_result_id AND r.live_test_id IS NULL AND COALESCE(r.attempt_status,'submitted')='submitted'
   WHERE m.institute_id=? AND m.active=1 AND u.role='student' AND u.active=1 GROUP BY m.id ORDER BY u.name`).all(i.id);
  const assignments=db.prepare(`SELECT a.id,a.title,a.exam_id,a.batch,a.due_date,a.created_at, e.name exam_name,
  (SELECT COUNT(*) FROM institute_members m JOIN users u ON u.id=m.user_id WHERE m.institute_id=a.institute_id AND m.active=1 AND u.active=1 AND u.role='student' AND (a.batch='' OR m.batch=a.batch) AND EXISTS(SELECT 1 FROM results r WHERE r.user_id=m.user_id AND r.id>MAX(m.joined_result_id,a.start_result_id) AND (r.exam_id=a.exam_id OR (a.exam_id IS NULL AND r.mode='practice')) AND r.live_test_id IS NULL AND COALESCE(r.attempt_status,'submitted')='submitted' AND date(r.created_at,'+330 minutes')<=a.due_date)) completed
  FROM institute_assignments a LEFT JOIN exams e ON e.id=a.exam_id WHERE a.institute_id=? AND a.active=1 ORDER BY a.id DESC`).all(i.id);
  res.json({institute:publicInstitute(i),seats_used:seats(db,i.id),students,assignments,exams:db.prepare('SELECT id,name,language FROM exams WHERE active=1 ORDER BY name').all()});
 });
 app.post('/api/institute/invite',scoped,authRateLimit,(req,res)=>{
  const i=req.institute,e=email(req.body?.email),batch=text(req.body?.batch,80);
  if(!validEmail(e))return fail(res,400,'Student email required');
  if(seats(db,i.id)>=i.seat_limit)return fail(res,409,'Student limit reached');
  const raw=token();db.transaction(()=>{db.prepare('DELETE FROM institute_invites WHERE institute_id=? AND email=? AND used_at IS NULL').run(i.id,e);db.prepare("INSERT INTO institute_invites(institute_id,code_hash,email,batch,expires_at) VALUES(?,?,?,?,datetime('now','+7 days'))").run(i.id,hash(raw),e,batch)})();res.json({code:raw,expires_in_days:7});
 });
 app.delete('/api/institute/members/:id',scoped,(req,res)=>{
  const r=db.prepare('UPDATE institute_members SET active=0,left_at=CURRENT_TIMESTAMP WHERE id=? AND institute_id=? AND active=1').run(Number(req.params.id),req.institute.id);
  if(!r.changes)return fail(res,404,'Student not found');res.json({ok:true});
 });
 app.put('/api/institute/members/:id/batch',scoped,(req,res)=>{
  const r=db.prepare('UPDATE institute_members SET batch=? WHERE id=? AND institute_id=? AND active=1').run(text(req.body?.batch,80),Number(req.params.id),req.institute.id);
  if(!r.changes)return fail(res,404,'Student not found');res.json({ok:true});
 });
 app.put('/api/institute/logo',scoped,(req,res)=>{
  const logo=String(req.body?.logo||'');if(logo){
   const m=logo.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);if(!m||m[2].length>350000)return fail(res,400,'Choose PNG, JPEG or WebP up to 250 KB');
   const bytes=Buffer.from(m[2],'base64');const valid=m[1]==='png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):m[1]==='jpeg'?bytes[0]===255&&bytes[1]===216:bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';if(!valid)return fail(res,400,'Invalid image');
  }db.prepare('UPDATE institutes SET logo=? WHERE id=?').run(logo,req.institute.id);res.json({ok:true});
 });
 app.post('/api/institute/assignments',scoped,(req,res)=>{
  const b=req.body||{},title=text(b.title,160),batch=text(b.batch,80),due=text(b.due_date,10),eid=b.exam_id==null||b.exam_id===''?null:Number(b.exam_id);
  if(title.length<2||!date(due)||due<today()||(eid!==null&&!db.prepare('SELECT id FROM exams WHERE id=? AND active=1').get(eid)))return fail(res,400,'Enter title, exam and valid due date');
  const start=db.prepare('SELECT COALESCE(MAX(id),0) n FROM results').get().n;
  db.prepare('INSERT INTO institute_assignments(institute_id,title,exam_id,batch,due_date,start_result_id) VALUES(?,?,?,?,?,?)').run(req.institute.id,title,eid,batch,due,start);res.json({ok:true});
 });
 app.delete('/api/institute/assignments/:id',scoped,(req,res)=>{
  const r=db.prepare('UPDATE institute_assignments SET active=0 WHERE id=? AND institute_id=? AND active=1').run(Number(req.params.id),req.institute.id);if(!r.changes)return fail(res,404,'Assignment not found');res.json({ok:true});
 });
 function student(req,res,next){if(req.user?.role!=='student')return fail(res,403,'Candidate account required');res.set('Cache-Control','no-store');next()}
 app.get('/api/institute/student',auth,student,(req,res)=>{
  const m=db.prepare('SELECT m.*,i.name,i.logo,i.active institute_active,i.valid_until FROM institute_members m JOIN institutes i ON i.id=m.institute_id WHERE m.user_id=? AND m.active=1').get(req.user.id);
  if(!m)return res.json({membership:null,assignments:[]});
  const licensed=m.institute_active===1&&m.valid_until>=today();
  const a=licensed?db.prepare(`SELECT a.id,a.title,a.exam_id,a.due_date,e.name exam_name,EXISTS(SELECT 1 FROM results r WHERE r.user_id=? AND r.id>MAX(?,a.start_result_id) AND (r.exam_id=a.exam_id OR (a.exam_id IS NULL AND r.mode='practice')) AND r.live_test_id IS NULL AND COALESCE(r.attempt_status,'submitted')='submitted' AND date(r.created_at,'+330 minutes')<=a.due_date) completed FROM institute_assignments a LEFT JOIN exams e ON e.id=a.exam_id WHERE a.institute_id=? AND a.active=1 AND (a.batch='' OR a.batch=?) ORDER BY a.due_date`).all(req.user.id,m.joined_result_id,m.institute_id,m.batch):[];
  res.json({membership:{name:m.name,logo:m.logo,batch:m.batch,valid_until:m.valid_until,licensed},assignments:a});
 });
 app.post('/api/institute/student/join',auth,student,authRateLimit,(req,res)=>{
  const code=String(req.body?.code||'').trim();if(!/^[A-Za-z0-9_-]{32}$/.test(code)||req.body?.consent!==true)return fail(res,400,'Enter invite code and agree to share progress.');
  const enroll=db.transaction(()=>{
   const invite=db.prepare("SELECT * FROM institute_invites WHERE code_hash=? AND used_at IS NULL AND datetime(expires_at)>datetime('now')").get(hash(code));
   if(!invite||email(req.user.email)!==invite.email)return 'Invalid or expired invite for this email';
   const i=get(invite.institute_id);if(!active(i))return 'Institute license inactive';
   if(db.prepare('SELECT 1 FROM institute_members WHERE user_id=? AND active=1').get(req.user.id))return 'Leave your existing institute first';
   if(seats(db,i.id)>=i.seat_limit)return 'Institute student limit reached';
   const last=db.prepare('SELECT COALESCE(MAX(id),0) n FROM results').get().n;
   db.prepare('INSERT INTO institute_members(institute_id,user_id,batch,joined_result_id) VALUES(?,?,?,?)').run(i.id,req.user.id,invite.batch,last);
   db.prepare('UPDATE institute_invites SET used_at=CURRENT_TIMESTAMP WHERE id=?').run(invite.id);return null;
  });
  const err=enroll.immediate();if(err)return fail(res,409,err);res.json({ok:true});
 });
 app.post('/api/institute/student/leave',auth,student,(req,res)=>{db.prepare('UPDATE institute_members SET active=0,left_at=CURRENT_TIMESTAMP WHERE user_id=? AND active=1').run(req.user.id);res.json({ok:true})});
 require('./course-marketplace').install(app,{db,auth,ownerOnly,scoped,student,authRateLimit,audit,...marketplace});
 require('./institute-attendance').install(app,{db,auth,ownerOnly,scoped,student,authRateLimit,audit,qrImage:marketplace.qrImage});
}
module.exports={install,activeInstituteAccess,schema,active,validated};
