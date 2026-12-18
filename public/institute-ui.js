(function(){
'use strict';
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const d=v=>Number(v||0).toFixed(1);
const day=()=>new Date(Date.now()+330*60000).toISOString().slice(0,10);
const month=()=>new Date(Date.now()+31*86400000+330*60000).toISOString().slice(0,10);
const formData=f=>Object.fromEntries(new FormData(f));
const body=v=>JSON.stringify(v);
let ownerRows=[],portalData=null;
const msg=(root,value,error=false)=>{const n=root?.querySelector('[data-ip-message]');if(n){n.className=error?'ip-error':'ip-success';n.hidden=false;n.textContent=value}};
const safeLogo=v=>/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(v||''))?'<img class="ip-logo" alt="Institute logo" src="'+e(v)+'">':'';
const badge=ok=>'<span class="ip-badge '+(ok?'':'is-off')+'">'+(ok?'Active':'Inactive / expired')+'</span>';
const money=v=>'₹'+Number(v||0).toLocaleString('en-IN');
const panel=(title,content)=>'<section class="ip-panel"><h2>'+title+'</h2>'+content+'</section>';
const passwordInfo=pass=>'Temporary password (share privately; displayed only now): '+pass;
async function owner(){
 const pane=document.getElementById('ownerPane');
 if(!pane)return;
 if(Number(S.user?.is_owner)!==1){pane.textContent='Master Owner access required.';return}
 pane.innerHTML='<div class="jp-ip"><h1>Institute Management</h1><p>Loading institutes…</p></div>';
 try{ownerRows=await api('/api/owner/institutes')}catch(err){pane.innerHTML='<div class="ip-error">'+e(err.message)+'</div>';return}
 if(document.getElementById('ownerPane')!==pane)return;
 const total=ownerRows.reduce((n,x)=>n+Number(x.received||0),0),active=ownerRows.filter(x=>x.licensed).length;
 pane.innerHTML='<div class="jp-ip" id="ipOwner"><div class="ip-top"><div><h1>Institute Management</h1><p class="ip-muted">Manage licenses, seats and payments without sharing your ownership.</p></div><a class="ip-link ip-secondary" href="/institute-portal.html" target="_blank" rel="noopener">Open institute portal ↗</a></div><div class="ip-grid ip-panel"><div class="ip-stat">Institutes<b>'+ownerRows.length+'</b></div><div class="ip-stat">Active licenses<b>'+active+'</b></div><div class="ip-stat">Recorded receipts<b>'+money(total)+'</b></div></div><div data-ip-message hidden></div>'+panel('Add institute','<form data-form="create" class="ip-form"><label>Institute name<input name="name" required maxlength="140"></label><label>Institute login email<input name="email" type="email" required></label><label>Student limit<input type="number" name="seat_limit" min="1" max="10000" value="100" required></label><label>Monthly fee (₹, optional)<input type="number" name="monthly_fee" min="0" value="0" required></label><label>Valid until<input type="date" name="valid_until" min="'+day()+'" value="'+month()+'" required></label><button>Create institute</button></form>')+
 panel('Institutes','<div class="ip-table"><table><thead><tr><th>Institute</th><th>Students</th><th>Expiry</th><th>Monthly fee</th><th>Received</th><th>Status</th><th>Actions</th></tr></thead><tbody>'+ownerRows.map(x=>'<tr><td><b>'+e(x.name)+'</b><div class="ip-muted">'+e(x.email)+'</div></td><td>'+x.students+' / '+x.seat_limit+'</td><td>'+e(x.valid_until)+'</td><td>'+money(x.monthly_fee)+'</td><td>'+money(x.received)+'</td><td>'+badge(x.licensed)+'</td><td><div class="ip-actions"><button data-action="edit" data-id="'+x.id+'" class="ip-secondary">Edit</button><button data-action="receipt" data-id="'+x.id+'" class="ip-secondary">Renew / receipt</button><button class="ip-secondary" data-action="reset" data-id="'+x.id+'">Reset password</button><button data-action="toggle" data-id="'+x.id+'" class="'+(x.active?'ip-danger':'')+'">'+(x.active?'Block':'Activate')+'</button></div></td></tr>').join('')+(ownerRows.length?'':'<tr><td colspan="7">No institutes yet. Add one above.</td></tr>')+'</tbody></table></div>')+'<div data-ip-editor></div></div>';
 const root=pane.querySelector('#ipOwner');
 root.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-action]');if(!b)return;const row=ownerRows.find(x=>x.id===Number(b.dataset.id));if(!row)return;
  const editor=root.querySelector('[data-ip-editor]');
  if(b.dataset.action==='edit'){
   editor.innerHTML=panel('Edit '+e(row.name),'<form data-form="edit" data-id="'+row.id+'" class="ip-form"><label>Name<input name="name" value="'+e(row.name)+'" required></label><label>Email<input name="email" type="email" value="'+e(row.email)+'" required></label><label>Student limit<input name="seat_limit" type="number" min="'+Math.max(1,row.students)+'" max="10000" value="'+row.seat_limit+'" required></label><label>Fee (₹)<input name="monthly_fee" type="number" min="0" value="'+row.monthly_fee+'"></label><label>Expiry<input name="valid_until" type="date" value="'+e(row.valid_until)+'" required></label><button>Save</button></form>');editor.scrollIntoView({behavior:'smooth'});return;
  }
  if(b.dataset.action==='receipt'){
   editor.innerHTML=panel('Record payment / renew '+e(row.name),'<form data-form="receipt" data-id="'+row.id+'" class="ip-form"><label>Amount actually received (₹)<input name="amount" type="number" min="1" value="'+Math.max(1,row.monthly_fee)+'" required></label><label>Extend until<input name="valid_until" type="date" min="'+e(row.valid_until)+'" value="'+e(row.valid_until>month()?row.valid_until:month())+'" required></label><label>Receipt note<input name="note" maxlength="200"></label><button>Record received payment</button></form>');editor.scrollIntoView({behavior:'smooth'});return;
  }
  try{
   if(b.dataset.action==='reset'){if(!confirm('Reset this institute password and sign out its existing sessions?'))return;const x=await api('/api/owner/institutes/'+row.id+'/reset-password',{method:'POST',body:'{}'});msg(root,passwordInfo(x.temporary_password));return}
   if(b.dataset.action==='toggle'){if(!confirm((row.active?'Block':'Activate')+' this institute? Personal candidate accounts remain separate.'))return;await api('/api/owner/institutes/'+row.id,{method:'PUT',body:body({active:!row.active})});await owner()}
  }catch(err){msg(root,err.message,true)}
 });
 root.addEventListener('submit',async ev=>{
  const f=ev.target;if(!f.dataset.form)return;ev.preventDefault();const v=formData(f),button=f.querySelector('button');button.disabled=true;
  try{let x;
   if(f.dataset.form==='create'){x=await api('/api/owner/institutes',{method:'POST',body:body(v)});await owner();msg(document.getElementById('ipOwner'),passwordInfo(x.temporary_password))}
   else if(f.dataset.form==='edit'){await api('/api/owner/institutes/'+f.dataset.id,{method:'PUT',body:body(v)});await owner()}
   else if(f.dataset.form==='receipt'){await api('/api/owner/institutes/'+f.dataset.id+'/receipt',{method:'POST',body:body(v)});await owner()}
  }catch(err){msg(root,err.message,true)}finally{button.disabled=false}
 });
}
async function student(){
 setApp('<div class="page jp-ip" id="ipStudent"><h1>My Institute</h1><p>Loading…</p></div>');
 const root=document.getElementById('ipStudent');let data;
 try{data=await api('/api/institute/student')}catch(err){msg(root,err.message,true);root.innerHTML='<div class="ip-error">'+e(err.message)+'</div>';return}
 if(document.getElementById('ipStudent')!==root)return;
 const m=data.membership;
 root.innerHTML='<div class="ip-top"><h1>My Institute</h1><a class="ip-link ip-secondary" href="/institute-portal.html">Institute login</a></div><div data-ip-message hidden></div>';
 if(!m)root.innerHTML+=panel('Join your computer institute','<p>Ask your institute for a personal invitation code sent to the email address of your JP Typing candidate account.</p><form data-form="join" class="ip-form"><label>Invitation code<input name="code" required minlength="32" maxlength="32" autocomplete="off"></label><label class="ip-check"><input type="checkbox" name="consent" required> I agree to share my name, email and test progress after joining with this institute.</label><button>Join institute</button></form>');
 else root.innerHTML+=panel('Membership','<div class="ip-header">'+safeLogo(m.logo)+'<div><h3>'+e(m.name)+'</h3>'+badge(m.licensed)+'<p>Batch: '+e(m.batch||'General')+' · Valid until '+e(m.valid_until)+'</p></div></div><button data-action="leave" class="ip-danger">Leave institute</button>')+
 panel('Assigned tests',data.assignments.length?'<div class="ip-table"><table><thead><tr><th>Test</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>'+data.assignments.map(a=>'<tr><td><b>'+e(a.title)+'</b><div class="ip-muted">'+e(a.exam_name||'Free Practice')+'</div></td><td>'+e(a.due_date)+'</td><td>'+e(a.completed?'Completed':a.due_date<day()?'Past due':'Pending')+'</td><td><a class="ip-link ip-secondary" href="'+(a.exam_id?'#exams':'#practice')+'">Open '+(a.exam_id?'Exams':'Practice')+'</a></td></tr>').join('')+'</tbody></table></div>':'<p>No assigned tests.</p>');
 const attendance=document.createElement('section');attendance.id='ipStudentAttendance';root.appendChild(attendance);window.JPAttendance?.student(attendance);
 root.addEventListener('submit',async ev=>{ev.preventDefault();const f=ev.target;if(f.dataset.form!=='join')return;const v=formData(f);f.querySelector('button').disabled=true;try{await api('/api/institute/student/join',{method:'POST',body:body({code:v.code,consent:!!v.consent})});await student()}catch(err){msg(root,err.message,true);f.querySelector('button').disabled=false}});
 root.addEventListener('click',async ev=>{if(!ev.target.closest('[data-action="leave"]'))return;if(!confirm('Leave this institute and stop sharing future progress? Your own results will remain.'))return;try{await api('/api/institute/student/leave',{method:'POST',body:'{}'});await student()}catch(err){msg(root,err.message,true)}});
}
const portal=()=>document.getElementById('instituteApp');
let session='';
async function ipFetch(path,method='GET',v){
 const r=await fetch('/api/institute'+path,{method,headers:{'Content-Type':'application/json',...(session?{Authorization:'Institute '+session}:{})},...(v===undefined?{}:{body:body(v)})});
 const x=await r.json().catch(()=>({}));if(!r.ok){const err=new Error(x.error||'Request failed');err.status=r.status;throw err}return x;
}
function login(message=''){
 const root=portal();if(!root)return;
 root.innerHTML='<div class="ip-login ip-panel"><h1>Institute Partner Login</h1><p>Sign in with the institute credentials provided by JP Typing.</p><div data-ip-message hidden></div><form class="ip-form" id="ipLoginForm"><label>Institute email<input type="email" name="email" autocomplete="username" required></label><label>Password<input type="password" name="password" autocomplete="current-password" required></label><button>Sign in</button></form><p class="ip-muted">Students use their normal candidate account and My Institute to join.</p><a class="ip-link ip-secondary" href="/#register">Candidate registration</a></div>';
 if(message)msg(root,message,true);
 root.querySelector('form').onsubmit=async ev=>{ev.preventDefault();const f=ev.target,b=f.querySelector('button');b.disabled=true;try{const x=await ipFetch('/login','POST',formData(f));session=x.token;sessionStorage.setItem('jpInstituteSession',session);await dashboard()}catch(err){msg(root,err.message,true);b.disabled=false}};
}
async function dashboard(){
 const root=portal();if(!root)return;
 try{portalData=await ipFetch('/dashboard')}catch(err){session='';sessionStorage.removeItem('jpInstituteSession');login(err.message);return}
 const {institute:i,students,assignments,exams,seats_used}=portalData;
 const ranked=[...students].sort((a,b)=>Number(b.best_wpm)-Number(a.best_wpm)||Number(b.avg_accuracy)-Number(a.avg_accuracy));
 root.innerHTML='<div class="ip-top"><div class="ip-header">'+safeLogo(i.logo)+'<div><h1>'+e(i.name)+'</h1><span class="ip-badge">Licensed partner</span> <span class="ip-muted">Valid until '+e(i.valid_until)+'</span></div></div><button data-action="logout" class="ip-secondary">Sign out</button></div><div data-ip-message hidden></div><div class="ip-grid ip-panel"><div class="ip-stat">Students / seats<b>'+seats_used+' / '+i.seat_limit+'</b></div><div class="ip-stat">Completed attempts<b>'+students.reduce((n,s)=>n+Number(s.attempts),0)+'</b></div><div class="ip-stat">Assigned tests<b>'+assignments.length+'</b></div></div>'+
 panel('Invite a student','<form class="ip-form" data-form="invite"><label>Student account email<input required name="email" type="email"></label><label>Batch (optional)<input name="batch" maxlength="80" placeholder="Morning / Evening"></label><button '+(seats_used>=i.seat_limit?'disabled':'')+'>Generate invitation</button></form><p class="ip-muted">Share the code privately. The student joins from their own verified JP Typing account.</p>')+
 panel('Student progress & leaderboard','<div class="ip-table"><table><thead><tr><th>Rank</th><th>Student</th><th>Batch</th><th>Tests</th><th>Best WPM</th><th>Average accuracy</th><th>Actions</th></tr></thead><tbody>'+ranked.map((x,n)=>'<tr><td>'+ (n+1)+'</td><td><b>'+e(x.name)+'</b><div class="ip-muted">'+e(x.email)+'</div></td><td>'+e(x.batch||'General')+'</td><td>'+x.attempts+'</td><td>'+d(x.best_wpm)+'</td><td>'+d(x.avg_accuracy)+'%</td><td><div class="ip-actions"><button class="ip-secondary" data-action="batch" data-id="'+x.id+'">Batch</button><button class="ip-danger" data-action="remove" data-id="'+x.id+'">Remove</button></div></td></tr>').join('')+(students.length?'':'<tr><td colspan="7">No students enrolled yet.</td></tr>')+'</tbody></table></div><p class="ip-muted">Only submitted results after enrollment are shared; live results are excluded.</p>')+
 panel('Assign a test','<form class="ip-form" data-form="assignment"><label>Assignment title<input name="title" maxlength="160" required></label><label>Test<select name="exam_id"><option value="">Free Practice</option>'+exams.map(x=>'<option value="'+x.id+'">'+e(x.name)+' ('+e(x.language)+')</option>').join('')+'</select></label><label>Batch (blank = all)<input name="batch" maxlength="80"></label><label>Due date<input type="date" name="due_date" min="'+day()+'" value="'+month()+'" required></label><button>Assign test</button></form><div class="ip-table"><table><thead><tr><th>Assignment</th><th>Exam</th><th>Batch</th><th>Due</th><th>Completed</th><th></th></tr></thead><tbody>'+assignments.map(a=>'<tr><td>'+e(a.title)+'</td><td>'+e(a.exam_name||'Free Practice')+'</td><td>'+e(a.batch||'All')+'</td><td>'+e(a.due_date)+'</td><td>'+a.completed+'</td><td><button class="ip-danger" data-action="delete-assignment" data-id="'+a.id+'">Remove</button></td></tr>').join('')+(assignments.length?'':'<tr><td colspan="6">No assignments.</td></tr>')+'</tbody></table></div>')+
 '<div class="ip-grid">'+panel('Institute logo','<form class="ip-form" data-form="logo"><label>PNG / JPEG / WebP, up to 250 KB<input type="file" name="logo" accept="image/png,image/jpeg,image/webp" required></label><button>Upload logo</button></form>')+panel('Change password','<form class="ip-form" data-form="password"><label>Current password<input required type="password" name="old_password" autocomplete="current-password"></label><label>New password (12+ characters)<input required minlength="12" maxlength="72" type="password" name="new_password" autocomplete="new-password"></label><button>Change password</button></form>')+'</div>';
 const market=document.createElement('section');market.id='ipMarketplace';root.appendChild(market);window.JPMarketplace?.institute(market,ipFetch);
 const attendance=document.createElement('section');attendance.id='ipAttendance';root.appendChild(attendance);window.JPAttendance?.institute(attendance,ipFetch);
 root.onsubmit=async ev=>{
  ev.preventDefault();const f=ev.target,action=f.dataset.form;if(!action)return;const b=f.querySelector('button');b.disabled=true;
  try{const v=formData(f);
   if(action==='invite'){const x=await ipFetch('/invite','POST',v);msg(root,'Invite code (valid for 7 days; share privately): '+x.code);f.reset();root.scrollIntoView({behavior:'smooth'});return}
   if(action==='assignment')await ipFetch('/assignments','POST',v);
   if(action==='password'){await ipFetch('/password','POST',v);session='';sessionStorage.removeItem('jpInstituteSession');login('Password changed. Sign in again.');return}
   if(action==='logo'){const file=v.logo;if(!file||file.size>250*1024)throw Error('Choose an image up to 250 KB.');const logo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});await ipFetch('/logo','PUT',{logo})}
   await dashboard();
  }catch(err){msg(root,err.message,true)}finally{b.disabled=false}
 };
 root.onclick=async ev=>{
  const b=ev.target.closest('[data-action]');if(!b)return;const action=b.dataset.action,id=Number(b.dataset.id);
  try{
   if(action==='logout'){try{await ipFetch('/logout','POST',{})}finally{session='';sessionStorage.removeItem('jpInstituteSession');root.onclick=null;login()}return}
   if(action==='remove'){if(!confirm('Remove this student? The candidate account and results remain intact.'))return;await ipFetch('/members/'+id,'DELETE')}
   if(action==='batch'){const batch=prompt('New batch name',students.find(x=>x.id===id)?.batch||'');if(batch===null)return;await ipFetch('/members/'+id+'/batch','PUT',{batch})}
   if(action==='delete-assignment'){if(!confirm('Remove this assignment? Existing candidate results are not deleted.'))return;await ipFetch('/assignments/'+id,'DELETE')}
   await dashboard()
  }catch(err){msg(root,err.message,true)}
 };
}
window.JPInstituteUI={owner,student};
if(portal()){session=sessionStorage.getItem('jpInstituteSession')||'';if(session)dashboard();else login()}
})();
