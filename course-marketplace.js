'use strict';
// Marketplace accounting is isolated from existing typing payments and subscriptions.
const clean=(v,max)=>String(v??'').trim().slice(0,max);
const today=()=>new Date(Date.now()+330*60000).toISOString().slice(0,10);
const paise=v=>{const s=String(v??'').trim();if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(s))return null;const [r,p='']=s.split('.');const n=Number(r)*100+Number(p.padEnd(2,'0'));return Number.isSafeInteger(n)&&n<=100000000?n:null};
function split(amount,bps){if(!Number.isSafeInteger(amount)||amount<0||!Number.isInteger(bps)||bps<0||bps>5000)throw Error('Invalid split');const commission=Math.round(amount*bps/10000);return {commission,partner:amount-commission}}
function schema(db){db.exec(`
CREATE TABLE IF NOT EXISTS marketplace_profiles(
 institute_id INTEGER PRIMARY KEY REFERENCES institutes(id), city TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', about TEXT NOT NULL DEFAULT '',
 public_phone TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 commission_bps INTEGER NOT NULL DEFAULT 1500 CHECK(commission_bps BETWEEN 0 AND 5000), linked_account TEXT NOT NULL DEFAULT '', payout_approved INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS marketplace_courses(
 id INTEGER PRIMARY KEY, institute_id INTEGER NOT NULL REFERENCES institutes(id), title TEXT NOT NULL,
 category TEXT NOT NULL, description TEXT NOT NULL, syllabus TEXT NOT NULL, duration TEXT NOT NULL,
 mode TEXT NOT NULL CHECK(mode IN ('Online','Offline','Hybrid')), fee_paise INTEGER NOT NULL CHECK(fee_paise>=0),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','archived')),
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS marketplace_listing ON marketplace_courses(status,institute_id);
CREATE TABLE IF NOT EXISTS marketplace_admissions(
 id INTEGER PRIMARY KEY, course_id INTEGER NOT NULL REFERENCES marketplace_courses(id), institute_id INTEGER NOT NULL REFERENCES institutes(id), user_id INTEGER NOT NULL REFERENCES users(id),
 course_title TEXT NOT NULL, fee_paise INTEGER NOT NULL, commission_bps INTEGER NOT NULL,
 commission_paise INTEGER NOT NULL, partner_paise INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'applied' CHECK(status IN ('applied','accepted','rejected','enrolled','cancelled','refund_review','refunded')),
 payment_method TEXT, payment_ref TEXT UNIQUE, paid_paise INTEGER NOT NULL DEFAULT 0, refunded_paise INTEGER NOT NULL DEFAULT 0,
 commission_received_paise INTEGER NOT NULL DEFAULT 0, commission_ref TEXT UNIQUE,
 order_state TEXT NOT NULL DEFAULT 'none' CHECK(order_state IN ('none','creating','ready','review')), order_id TEXT UNIQUE, split_account TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(course_id,user_id)
);
CREATE INDEX IF NOT EXISTS marketplace_admission_scope ON marketplace_admissions(institute_id,status,user_id);
`)}
const profileCols="p.institute_id,p.city,p.address,p.about,p.public_phone,p.status,p.commission_bps,p.payout_approved";
function install(app,{db,auth,ownerOnly,scoped,student,authRateLimit,audit,checkoutEnabled=()=>false,gatewayReady=()=>false,gatewayApi,keyId=()=>''}){
 schema(db);
 const fail=(r,n,e)=>r.status(n).json({error:e});
 const pfor=id=>db.prepare('SELECT * FROM marketplace_profiles WHERE institute_id=?').get(id);
 const course=id=>db.prepare('SELECT * FROM marketplace_courses WHERE id=?').get(Number(id));
 const admission=id=>db.prepare('SELECT * FROM marketplace_admissions WHERE id=?').get(Number(id));
 const noStore=(req,res,next)=>{res.set('Cache-Control','no-store');next()};
 const iRoute=(m,p,fn)=>app[m]('/api/institute/marketplace'+p,scoped,noStore,fn);
 const oRoute=(m,p,fn)=>app[m]('/api/owner/marketplace'+p,auth,ownerOnly,noStore,fn);
 const cRoute=(m,p,fn)=>app[m]('/api/marketplace'+p,auth,student,noStore,fn);
 const listing=`SELECT c.*,i.name institute_name,i.logo,p.city,p.address,p.about,p.public_phone FROM marketplace_courses c JOIN institutes i ON i.id=c.institute_id JOIN marketplace_profiles p ON p.institute_id=i.id WHERE c.status='approved' AND p.status='approved' AND i.active=1 AND i.valid_until>=?`;
 const canList=id=>!!db.prepare(listing+' AND c.id=?').get(today(),id);
 const payReady=(p,a)=>!!(a.fee_paise>0&&checkoutEnabled()&&gatewayReady()&&p?.payout_approved===1&&/^acc_[A-Za-z0-9]+$/.test(p.linked_account));
 const summary=(rows)=>rows.reduce((a,r)=>{if(r.paid_paise>0){const net=Math.max(0,r.paid_paise-r.refunded_paise),s=split(net,r.commission_bps);a.net_paise+=net;a.commission_paise+=s.commission;a.partner_paise+=s.partner;a.commission_received_paise+=Math.min(s.commission,r.commission_received_paise)}return a},{net_paise:0,commission_paise:0,partner_paise:0,commission_received_paise:0});
 const readonlyAdmission=r=>{const {split_account,order_id, ...safe}=r;return {...safe,can_checkout:r.status==='accepted'&&canList(r.course_id)&&payReady(pfor(r.institute_id),r),can_sync:!!r.order_id}};
 app.get('/api/marketplace/courses',(req,res)=>{
  const term='%'+clean(req.query?.q,100).replace(/[%_]/g,'')+'%';
  res.json(db.prepare(listing+" AND (c.title LIKE ? OR c.category LIKE ? OR p.city LIKE ? OR i.name LIKE ?) ORDER BY c.updated_at DESC,c.id DESC LIMIT 150").all(today(),term,term,term,term));
 });
 iRoute('get','',(req,res)=>{
  const id=req.institute.id,p=pfor(id),rows=db.prepare(`SELECT a.*,u.name student_name,u.email student_email FROM marketplace_admissions a JOIN users u ON u.id=a.user_id WHERE a.institute_id=? ORDER BY a.id DESC`).all(id);
  res.json({profile:p?{city:p.city,address:p.address,about:p.about,public_phone:p.public_phone,status:p.status,commission_bps:p.commission_bps,payout_approved:!!p.payout_approved}:null,courses:db.prepare('SELECT * FROM marketplace_courses WHERE institute_id=? ORDER BY id DESC').all(id),admissions:rows.map(readonlyAdmission),summary:summary(rows)});
 });
 iRoute('put','/profile',(req,res)=>{
  const b=req.body||{},city=clean(b.city,100),address=clean(b.address,300),about=clean(b.about,1200),phone=clean(b.public_phone,30);
  if(city.length<2||about.length<10||!/^[-+\d ()]*$/.test(phone))return fail(res,400,'Enter city, description and optional public contact number.');
  db.prepare(`INSERT INTO marketplace_profiles(institute_id,city,address,about,public_phone) VALUES(?,?,?,?,?) ON CONFLICT(institute_id) DO UPDATE SET city=excluded.city,address=excluded.address,about=excluded.about,public_phone=excluded.public_phone,status='pending'`).run(req.institute.id,city,address,about,phone);res.json({ok:true});
 });
 function courseInput(b){const title=clean(b.title,150),category=clean(b.category,80),description=clean(b.description,1800),syllabus=clean(b.syllabus,4000),duration=clean(b.duration,80),mode=clean(b.mode,10),fee=paise(b.fee);return title.length>=2&&category&&description.length>=10&&syllabus&&duration&&['Online','Offline','Hybrid'].includes(mode)&&fee!==null?{title,category,description,syllabus,duration,mode,fee}:null}
 iRoute('post','/courses',(req,res)=>{
  if(!pfor(req.institute.id))return fail(res,400,'Complete institute profile first');
  const b=courseInput(req.body||{});if(!b)return fail(res,400,'Complete the course details and valid fee');
  const id=db.prepare('INSERT INTO marketplace_courses(institute_id,title,category,description,syllabus,duration,mode,fee_paise) VALUES(?,?,?,?,?,?,?,?)').run(req.institute.id,b.title,b.category,b.description,b.syllabus,b.duration,b.mode,b.fee).lastInsertRowid;res.json({id:Number(id),status:'pending'});
 });
 iRoute('put','/courses/:id',(req,res)=>{
  const c=course(req.params.id);if(!c||c.institute_id!==req.institute.id)return fail(res,404,'Course not found');
  if(req.body?.archive===true){db.prepare("UPDATE marketplace_courses SET status='archived',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(c.id);return res.json({ok:true})}
  const b=courseInput(req.body||{});if(!b)return fail(res,400,'Complete the course details and valid fee');
  db.prepare("UPDATE marketplace_courses SET title=?,category=?,description=?,syllabus=?,duration=?,mode=?,fee_paise=?,status='pending',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(b.title,b.category,b.description,b.syllabus,b.duration,b.mode,b.fee,c.id);res.json({ok:true});
 });
 oRoute('get','',(req,res)=>{
  const rows=db.prepare(`SELECT a.*,u.name student_name,u.email student_email,i.name institute_name FROM marketplace_admissions a JOIN users u ON u.id=a.user_id JOIN institutes i ON i.id=a.institute_id ORDER BY a.id DESC`).all();
  const profiles=db.prepare(`SELECT ${profileCols},i.name institute_name,CASE WHEN p.linked_account<>'' THEN 1 ELSE 0 END account_configured FROM marketplace_profiles p JOIN institutes i ON i.id=p.institute_id ORDER BY i.name`).all();
  const courses=db.prepare('SELECT c.*,i.name institute_name FROM marketplace_courses c JOIN institutes i ON i.id=c.institute_id ORDER BY c.id DESC').all();
  res.json({profiles,courses,admissions:rows.map(readonlyAdmission),summary:summary(rows),checkout_enabled:!!(checkoutEnabled()&&gatewayReady())});
 });
 oRoute('put','/profiles/:id',(req,res)=>{
  const p=pfor(Number(req.params.id)),b=req.body||{};if(!p)return fail(res,404,'Profile not found');
  const status=b.status??p.status,bps=b.commission_percent===undefined?p.commission_bps:paise(b.commission_percent);
  if(!['approved','pending','rejected'].includes(status)||bps===null||bps>5000)return fail(res,400,'Commission must be 0–50%');
  const account=b.linked_account===undefined?p.linked_account:clean(b.linked_account,80);
  if(account&&!/^acc_[A-Za-z0-9]+$/.test(account))return fail(res,400,'Invalid linked account ID');
  let payout=b.payout_approved===undefined?p.payout_approved:(b.payout_approved===true?1:0);
  if(account!==p.linked_account&&b.payout_approved!==true)payout=0;
  if(payout&&(!account||status!=='approved'))return fail(res,400,'Approve the profile and configure the verified linked account first');
  if(status!=='approved')payout=0;
  db.prepare('UPDATE marketplace_profiles SET status=?,commission_bps=?,linked_account=?,payout_approved=? WHERE institute_id=?').run(status,bps,account,payout,p.institute_id);audit?.(req,'UPDATE','marketplace_profile',p.institute_id,'Profile approval and commission');res.json({ok:true});
 });
 oRoute('put','/courses/:id',(req,res)=>{
  const c=course(req.params.id),status=req.body?.status;if(!c)return fail(res,404,'Course not found');
  if(!['approved','rejected','archived'].includes(status))return fail(res,400,'Invalid approval state');
  if(status==='approved'&&pfor(c.institute_id)?.status!=='approved')return fail(res,409,'Approve institute profile first');
  db.prepare('UPDATE marketplace_courses SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(status,c.id);audit?.(req,'UPDATE','marketplace_course',c.id,status);res.json({ok:true});
 });
 cRoute('post','/apply/:id',(req,res)=>{
  const c=db.prepare(listing+' AND c.id=?').get(today(),Number(req.params.id));
  if(!c)return fail(res,404,'Course no longer available');
  if(req.body?.consent!==true)return fail(res,400,'Consent to share admission contact details required');
  const p=pfor(c.institute_id),amount=c.fee_paise,bps=p.commission_bps,s=split(amount,bps);
  const existing=db.prepare('SELECT id FROM marketplace_admissions WHERE course_id=? AND user_id=?').get(c.id,req.user.id);
  if(existing)return fail(res,409,'An application for this course already exists');
  const id=db.prepare('INSERT INTO marketplace_admissions(course_id,institute_id,user_id,course_title,fee_paise,commission_bps,commission_paise,partner_paise) VALUES(?,?,?,?,?,?,?,?)').run(c.id,c.institute_id,req.user.id,c.title,amount,bps,s.commission,s.partner).lastInsertRowid;res.json({id:Number(id)});
 });
 cRoute('get','/mine',(req,res)=>res.json(db.prepare('SELECT a.*,i.name institute_name FROM marketplace_admissions a JOIN institutes i ON i.id=a.institute_id WHERE a.user_id=? ORDER BY a.id DESC').all(req.user.id).map(readonlyAdmission)));
 iRoute('put','/admissions/:id',(req,res)=>{
  const a=admission(req.params.id);if(!a||a.institute_id!==req.institute.id)return fail(res,404,'Admission not found');
  const decision=req.body?.decision;if(a.status!=='applied'||!['accepted','rejected'].includes(decision))return fail(res,409,'Only pending applications may be accepted or rejected');
  if(decision==='accepted'&&!canList(a.course_id))return fail(res,409,'Course is not currently approved');
  const status=decision==='accepted'&&a.fee_paise===0?'enrolled':decision;
  db.prepare('UPDATE marketplace_admissions SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(status,a.id);res.json({ok:true});
 });
 cRoute('post','/admissions/:id/cancel',(req,res)=>{
  const a=admission(req.params.id);if(!a||a.user_id!==req.user.id)return fail(res,404,'Application not found');
  if(!['applied','accepted'].includes(a.status)||a.order_state!=='none')return fail(res,409,'Contact support for paid or pending checkout applications');
  db.prepare("UPDATE marketplace_admissions SET status='cancelled',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(a.id);res.json({ok:true});
 });
 // Pilot: owner checks the actual direct-to-institute receipt before posting it.
 oRoute('post','/admissions/:id/receipt',(req,res)=>{
  const a=admission(req.params.id),b=req.body||{},ref=clean(b.reference,120);
  if(!a)return fail(res,404,'Admission not found');
  if(a.status!=='accepted'||a.order_state!=='none'||a.fee_paise<=0||paise(b.amount)!==a.fee_paise||ref.length<4||b.verified!==true)return fail(res,409,'Only an accepted unpaid application with verified exact receipt can be recorded');
  if(db.prepare('SELECT 1 FROM marketplace_admissions WHERE payment_ref=?').get(ref))return fail(res,409,'Receipt reference already recorded');
  db.prepare("UPDATE marketplace_admissions SET status='enrolled',payment_method='direct_verified',payment_ref=?,paid_paise=fee_paise,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(ref,a.id);
  audit?.(req,'UPDATE','marketplace_admission',a.id,'Verified direct receipt');res.json({ok:true});
 });
 oRoute('post','/admissions/:id/commission',(req,res)=>{
  const a=admission(req.params.id),b=req.body||{},ref=clean(b.reference,120);
  if(!a)return fail(res,404,'Admission not found');
  if(a.status!=='enrolled'||a.payment_method!=='direct_verified'||a.commission_paise<=0||a.commission_received_paise!==0||paise(b.amount)!==a.commission_paise||ref.length<4||b.verified!==true)return fail(res,409,'Verify actual commission received before recording');
  if(db.prepare('SELECT 1 FROM marketplace_admissions WHERE commission_ref=?').get(ref))return fail(res,409,'Commission receipt already recorded');
  db.prepare('UPDATE marketplace_admissions SET commission_received_paise=commission_paise,commission_ref=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(ref,a.id);audit?.(req,'UPDATE','marketplace_admission',a.id,'Commission received');res.json({ok:true});
 });
 // No actual checkout unless deployment flag and verified marketplace account are configured.
 cRoute('post','/admissions/:id/order',async(req,res)=>{
  const a=admission(req.params.id);if(!a||a.user_id!==req.user.id)return fail(res,404,'Application not found');
  const p=pfor(a.institute_id);
  if(a.status!=='accepted'||!canList(a.course_id)||!payReady(p,a))return fail(res,403,'Online marketplace checkout is not enabled for this admission');
  if(a.order_state==='ready'&&a.order_id)return res.json({order_id:a.order_id,amount:a.fee_paise,currency:'INR',key_id:keyId()});
  if(a.order_state!=='none')return fail(res,409,'Checkout is pending review. Do not pay twice.');
  const locked=db.prepare("UPDATE marketplace_admissions SET order_state='creating',split_account=? WHERE id=? AND order_state='none' AND status='accepted'").run(p.linked_account,a.id);
  if(!locked.changes)return fail(res,409,'Checkout already being created');
  try{
   const x=await gatewayApi('/orders',{method:'POST',body:JSON.stringify({amount:a.fee_paise,currency:'INR',receipt:'JPMP-'+a.id,notes:{marketplace_admission:String(a.id)},transfers:[{account:p.linked_account,amount:a.partner_paise,currency:'INR'}]})});
   if(!/^order_[A-Za-z0-9]+$/.test(String(x.id))||x.amount!==a.fee_paise||x.currency!=='INR')throw Error('Invalid gateway response');
   db.prepare("UPDATE marketplace_admissions SET order_state='ready',order_id=? WHERE id=?").run(x.id,a.id);
   res.json({order_id:x.id,amount:a.fee_paise,currency:'INR',key_id:keyId()});
  }catch(err){db.prepare("UPDATE marketplace_admissions SET order_state='review' WHERE id=?").run(a.id);return fail(res,503,'Checkout could not be confirmed. Contact support before retrying.')}
 });
 // Server fetches the captured payment from gateway; never trusts browser amounts or success claims.
 async function synchronize(a,res){
  if(!a.order_id||!gatewayReady())return fail(res,409,'No gateway order available for verification');
  try{
   const order=await gatewayApi('/orders/'+encodeURIComponent(a.order_id));
   if(order.id!==a.order_id||order.amount!==a.fee_paise||order.currency!=='INR')return fail(res,409,'Order amount does not match');
   const payments=await gatewayApi('/orders/'+encodeURIComponent(a.order_id)+'/payments');
   const captured=(payments.items||[]).filter(p=>p.order_id===a.order_id&&['captured','refunded'].includes(p.status)&&p.amount===a.fee_paise&&p.currency==='INR');
   if(captured.length!==1)return fail(res,409,captured.length?'Multiple payments require support review':'Payment not yet captured');
   const p=captured[0],observedRefund=Number(p.amount_refunded||0);
   if(!/^pay_[A-Za-z0-9]+$/.test(String(p.id))||!Number.isInteger(observedRefund)||observedRefund<0||observedRefund>a.fee_paise)return fail(res,409,'Payment requires review');
   const current=admission(a.id);
   if(current.payment_ref&&current.payment_ref!==p.id)return fail(res,409,'Payment reference requires review');
   const refund=Math.max(current.refunded_paise,observedRefund);
   const status=refund===a.fee_paise?'refunded':refund>0?'refund_review':'enrolled';
   db.prepare("UPDATE marketplace_admissions SET status=?,payment_method='razorpay_route',payment_ref=?,paid_paise=fee_paise,refunded_paise=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND order_id=?").run(status,p.id,refund,a.id,a.order_id);
   return res.json({ok:true,status,paid_paise:a.fee_paise,refunded_paise:refund});
  }catch(err){return fail(res,503,'Gateway verification unavailable. Do not pay again; retry verification.')}
 }
 cRoute('post','/admissions/:id/sync',async(req,res)=>{const a=admission(req.params.id);if(!a||a.user_id!==req.user.id)return fail(res,404,'Application not found');return synchronize(a,res)});
 oRoute('post','/admissions/:id/sync',async(req,res)=>{const a=admission(req.params.id);if(!a)return fail(res,404,'Application not found');return synchronize(a,res)});
}
module.exports={install,schema,paise,split};
