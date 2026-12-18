(function(){
'use strict';
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=k=>k==='library'?'Study Library':'Computer Institute';
const dt=v=>v==null?'—':new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const mins=v=>Math.floor(v/60)+'h '+v%60+'m';
const elapsed=v=>v.exited_ms==null?'Entry open':mins(Math.floor((v.exited_ms-v.entered_ms)/60000));
const panel=(t,c)=>'<section class="ip-panel"><h2>'+t+'</h2>'+c+'</section>';
const label=(s,n,v,t='text',extra='')=>'<label>'+s+'<input name="'+n+'" type="'+t+'" value="'+e(v??'')+'" required '+extra+'></label>';
const form=f=>Object.fromEntries(new FormData(f));
const opt=(v,t,sel)=>'<option value="'+e(v)+'" '+(String(v)===String(sel)?'selected':'')+'>'+e(t)+'</option>';
const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const request=async(path,method='GET',data)=>{
 const token=localStorage.getItem('st_token')||sessionStorage.getItem('st_token');
 if(!token)throw Error('Please log in to your candidate account first.');
 const r=await fetch(path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});
 const v=await r.json();if(!r.ok)throw Error(v.error||'Request failed');return v;
};
const info=(root,text,bad=false)=>{const n=root.querySelector('[data-att-message]');if(n){n.hidden=false;n.className=bad?'ip-error':'ip-success';n.textContent=text}};
const messages='<div data-att-message hidden role="status"></div>';
const gps=()=>new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(Error('GPS is not supported on this device.'));navigator.geolocation.getCurrentPosition(resolve,()=>reject(Error('Allow location permission and turn on high-accuracy GPS.')), {enableHighAccuracy:true,maximumAge:0,timeout:20000})});
function stats(x,student=false){const s=x.summary;return '<div class="ip-grid ip-panel"><div class="ip-stat">Today visits<b>'+s.today_visits+'</b></div><div class="ip-stat">'+(student?'Open entry':'Open entries / exits pending')+'<b>'+s.open_visits+'</b></div><div class="ip-stat">'+(student?'Days this month':'Attendance days this month')+'<b>'+s.month_days+'</b></div><div class="ip-stat">Completed hours this month<b>'+mins(s.month_minutes)+'</b></div></div>'}
function table(rows,student=false){return '<div class="ip-table"><table><thead><tr><th>'+(student?'Institute':'Student')+'</th><th>Service</th><th>Entry</th><th>Exit</th><th>Duration</th></tr></thead><tbody>'+rows.map(v=>'<tr><td>'+e(student?v.institute_name:v.student_name)+'</td><td>'+name(v.kind)+'</td><td>'+e(dt(v.entered_ms))+'</td><td>'+e(dt(v.exited_ms))+'</td><td>'+e(elapsed(v))+'</td></tr>').join('')+(rows.length?'':'<tr><td colspan="5">No attendance records yet.</td></tr>')+'</tbody></table></div><p class="ip-muted">100 visits per page. Open visits are not counted as completed study hours. Overnight visits are grouped by entry date (IST).</p>'}
const pager=x=>'<div class="ip-actions"><button class="ip-secondary" data-att-page="'+(x.page-1)+'" '+(x.page<=1?'disabled':'')+'>← Previous</button><span>Page '+x.page+' · '+x.total+' visits</span><button class="ip-secondary" data-att-page="'+(x.page+1)+'" '+(x.has_more?'':'disabled')+'>Next →</button></div>';
async function student(root,page=1){
 root.innerHTML=panel('My Attendance','<p>Loading attendance…</p>');
 try{const x=await request('/api/attendance/mine?page='+page);if(!root.isConnected)return;
 root.innerHTML='<h2>My Attendance</h2>'+stats(x,true)+panel('Attendance access',x.sites.map(s=>'<p><b>'+name(s.kind)+'</b> · '+e(s.institute_name)+' · Valid until '+e(s.valid_until)+'</p>').join('')+(x.sites.length||x.summary.open_visits?'<a class="ip-link ip-att-primary" href="/institute-attendance.html">📷 Scan Attendance QR</a>':'<p>Ask your institute to activate attendance access for your library or course membership.</p>'))+panel('My attendance history',table(x.visits,true)+pager(x));
 root.onclick=ev=>{const b=ev.target.closest('[data-att-page]');if(b&&!b.disabled)student(root,+b.dataset.attPage)};
 }catch(err){root.innerHTML=panel('My Attendance','<p class="ip-error">'+e(err.message)+'</p>')}
}
async function scanner(root){
 let stream=null,run=0;
 const stop=()=>{run++;if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;const v=root.querySelector('video');if(v)v.srcObject=null};
 window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();root.querySelectorAll('[data-scan]').forEach(b=>b.disabled=false);const v=root.querySelector('video');if(v)v.hidden=true}});
 async function render(page=1){
  stop();const x=await request('/api/attendance/mine?page='+page);root.innerHTML='<div class="ip-top"><h1>Attendance scanner</h1><a class="ip-link ip-secondary" href="/#institute-join">My Institute</a></div>'+messages+stats(x,true)+
  panel('Scan on site','<p>Choose Entry or Exit, allow camera and GPS, then point your camera at the QR posted at the institute. No image upload.</p><label class="ip-check"><input type="checkbox" data-consent> I agree to share my attendance time with the institute and allow a one-time location check. My GPS coordinates are not saved in attendance records.</label><div class="ip-actions"><button data-scan="entry">Scan Entry</button><button data-scan="exit" class="ip-secondary">Scan Exit</button><button data-stop class="ip-danger">Stop camera</button></div><video data-att-video class="ip-att-video" playsinline muted hidden></video><p data-scan-status role="status"></p>')+panel('My attendance history',table(x.visits,true)+pager(x));
  root.querySelectorAll('[data-att-page]').forEach(b=>b.onclick=()=>render(+b.dataset.attPage).catch(err=>info(root,err.message,true)));
  root.querySelector('[data-stop]').onclick=()=>{stop();root.querySelector('video').hidden=true;root.querySelector('[data-scan-status]').textContent='Camera stopped.';root.querySelectorAll('[data-scan]').forEach(b=>b.disabled=false)};
  root.querySelectorAll('[data-scan]').forEach(b=>b.onclick=()=>scan(b.dataset.scan));
 }
 async function scan(action){
  stop();const generation=run,video=root.querySelector('video'),status=root.querySelector('[data-scan-status]'),buttons=root.querySelectorAll('[data-scan]');
  if(!root.querySelector('[data-consent]').checked)return info(root,'Please agree to the attendance and location check.',true);
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.BarcodeDetector)return info(root,'Live QR scanning is not available in this browser. Try an updated Android Chrome browser that supports QR detection.',true);
  buttons.forEach(b=>b.disabled=true);
  try{
   const formats=await BarcodeDetector.getSupportedFormats();if(!formats.includes('qr_code'))throw Error('This browser cannot scan QR codes. Try a supported Android browser.');
   const detector=new BarcodeDetector({formats:['qr_code']});
   const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(generation!==run){camera.getTracks().forEach(t=>t.stop());return}
   stream=camera;video.srcObject=stream;video.hidden=false;await video.play();status.textContent='Point camera at the institute QR…';
   const challenge=await request('/api/attendance/challenge','POST',{action});
   const deadline=Date.now()+90000;
   while(generation===run&&Date.now()<deadline){
    const values=video.readyState>=2?await detector.detect(video):[];const qr=values.find(v=>/^JPATT1:/.test(v.rawValue))?.rawValue;
    if(qr){status.textContent='Checking GPS…';const pos=await gps();if(generation!==run)return;const result=await request('/api/attendance/scan','POST',{qr,action,nonce:challenge.nonce,consent:true,latitude:pos.coords.latitude,longitude:pos.coords.longitude,accuracy:pos.coords.accuracy,location_ms:pos.timestamp});if(generation!==run)return;await render();info(root,action==='entry'?'Entry recorded: '+dt(result.entered_ms):'Exit recorded: '+dt(result.exited_ms));return}
    await new Promise(r=>setTimeout(r,200));
   }
   if(generation===run)throw Error('QR scan timed out. Start again.');
  }catch(err){if(generation===run)info(root,err.message||'Camera access denied.',true)}finally{if(generation===run){stop();video.hidden=true;buttons.forEach(b=>b.disabled=false)}}
 }
 try{await render()}catch(err){root.innerHTML='<div class="ip-error">'+e(err.message)+'</div><a class="ip-link" href="/#login">Log in to JP Typing</a>'}
}
async function institute(root,fetch){
 let refreshTimer;
 const clear=()=>{clearTimeout(refreshTimer);refreshTimer=null};
 const render=async(page=1)=>{
  clear();const x=await fetch('/attendance?page='+page);if(!root.isConnected)return;
  const siteForms=['library','computer'].map(k=>{const s=x.sites.find(z=>z.kind===k)||{};return panel(name(k)+' QR settings','<form class="ip-form" data-att-form="site" data-kind="'+k+'">'+label('Latitude','latitude',s.latitude,'number','step="any"')+label('Longitude','longitude',s.longitude,'number','step="any"')+label('GPS radius (metres)','radius',s.radius||150,'number','min="50" max="250"')+'<label>QR type<select name="mode">'+opt('static','Permanent printed QR',s.mode)+opt('dynamic','Dynamic QR (screen)',s.mode)+'</select></label><label class="ip-check"><input type="checkbox" name="enabled" '+(s.enabled!==false?'checked':'')+'> Enable attendance</label><button type="button" class="ip-secondary" data-att-location>Use current location</button><button>Save settings</button></form>'+(s.id&&s.enabled?'<div class="ip-actions"><button data-att-qr="'+s.id+'">Show QR / print</button><button data-att-rotate="'+s.id+'" class="ip-danger">Replace QR</button></div>':''))}).join('');
  const accessForm='<form class="ip-form" data-att-form="access"><label>Student<select name="user_id" required><option value="">Choose student</option>'+x.students.map(s=>opt(s.id,s.name+' · '+s.email)).join('')+'</select></label><label>Service<select name="site_id" required><option value="">Choose service</option>'+x.sites.map(s=>opt(s.id,name(s.kind))).join('')+'</select></label>'+label('Access valid until','valid_until',today(),'date')+'<label>Access<select name="active">'+opt('true','Activate / renew')+opt('false','Revoke')+'</select></label><button '+(!x.students.length||!x.sites.length?'disabled':'')+'>Save attendance access</button></form>';
  root.innerHTML='<div class="ip-top"><h1>Library & Institute Attendance</h1><button class="ip-secondary" data-att-refresh>Refresh report</button></div>'+messages+stats(x)+siteForms+'<div data-att-qr-display></div>'+panel('Manage verified student access',accessForm+'<p class="ip-muted">Grant access only after checking the relevant membership or course enrollment. This does not record or collect a payment.</p><div class="ip-table"><table><thead><tr><th>Student</th><th>Service</th><th>Valid until</th><th>Status</th></tr></thead><tbody>'+x.grants.map(g=>'<tr><td>'+e(x.students.find(s=>s.id===g.user_id)?.name||'Former student')+'</td><td>'+name(x.sites.find(s=>s.id===g.site_id)?.kind)+'</td><td>'+e(g.valid_until)+'</td><td>'+(g.active&&g.valid_until>=today()?'Active':'Inactive / expired')+'</td></tr>').join('')+'</tbody></table></div>')+panel('Attendance report',table(x.visits)+pager(x));
  root.onsubmit=async ev=>{const f=ev.target;if(!f.dataset.attForm)return;ev.preventDefault();ev.stopPropagation();const b=f.querySelector('button[type="submit"],button:last-child');if(b)b.disabled=true;const v=form(f);
   try{if(f.dataset.attForm==='site')await fetch('/attendance/sites/'+f.dataset.kind,'PUT',{latitude:+v.latitude,longitude:+v.longitude,radius:+v.radius,mode:v.mode,enabled:!!v.enabled});else await fetch('/attendance/sites/'+Number(v.site_id)+'/access','PUT',{user_id:+v.user_id,valid_until:v.valid_until,active:v.active==='true'});await render();info(root,'Saved successfully.')}catch(err){info(root,err.message,true)}finally{if(b)b.disabled=false}};
  root.onclick=async ev=>{const b=ev.target.closest('button');if(!b)return;ev.stopPropagation();try{
   if(b.hasAttribute('data-att-refresh'))await render();
   if(b.dataset.attPage&&!b.disabled)await render(+b.dataset.attPage);
   if(b.hasAttribute('data-att-location')){b.disabled=true;const p=await gps();const f=b.closest('form');f.elements.latitude.value=p.coords.latitude;f.elements.longitude.value=p.coords.longitude;if(p.coords.accuracy>100)info(root,'GPS is not accurate. Verify exact site location before saving.',true)}
   if(b.dataset.attRotate){if(!confirm('Replace this QR? Previously printed QR codes will stop working.'))return;const s=x.sites.find(z=>z.id===+b.dataset.attRotate);await fetch('/attendance/sites/'+s.kind,'PUT',{...s,rotate:true});await render();info(root,'QR replaced. Print the new code.')}
   if(b.dataset.attQr){clear();const id=+b.dataset.attQr,display=root.querySelector('[data-att-qr-display]'),s=x.sites.find(z=>z.id===id);const load=async()=>{if(!display.isConnected)return;try{const q=await fetch('/attendance/sites/'+id+'/qr');if(!display.isConnected)return;if(!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(q.image))throw Error('Invalid QR image');display.innerHTML=panel(name(s.kind)+' Attendance QR','<div class="ip-att-print"><h2>'+name(s.kind)+'</h2><img width="300" height="300" alt="Attendance QR code" src="'+e(q.image)+'"><p>Log in to JP Typing → Scan Attendance QR (Entry / Exit)</p></div><div class="ip-actions">'+(q.mode==='static'?'<a class="ip-link" download="JP-Typing-'+s.kind+'-attendance.png" href="'+e(q.image)+'">Download QR PNG</a><button data-att-print>Print QR</button>':'<p>Dynamic QR refreshes every 30 seconds. Do not print.</p>')+'</div>');if(q.refresh_ms)refreshTimer=setTimeout(load,q.refresh_ms+100)}catch(err){info(root,err.message,true)}};await load();display.scrollIntoView({behavior:'smooth'})}
   if(b.hasAttribute('data-att-print')){root.classList.add('ip-att-printing');window.print();root.classList.remove('ip-att-printing')}
  }catch(err){info(root,err.message,true)}finally{b.disabled=false}};
 };
 try{await render()}catch(err){root.innerHTML='<p class="ip-error">'+e(err.message)+'</p>'}
}
async function owner(page=1){const root=document.getElementById('ownerPane');if(!root)return;root.innerHTML='<div class="jp-ip"><h1>Institute Attendance</h1><p>Loading…</p></div>';try{const data=await request('/api/owner/attendance?page='+page);if(!root.isConnected)return;root.innerHTML='<div class="jp-ip"><h1>Institute Attendance</h1>'+data.map(x=>panel(e(x.name),stats(x)+table(x.visits))).join('')+pager({page,total:data.reduce((n,x)=>n+x.total,0),has_more:data.some(x=>x.has_more)})+'</div>';root.querySelectorAll('[data-att-page]').forEach(b=>b.onclick=()=>owner(+b.dataset.attPage))}catch(err){root.innerHTML='<p class="ip-error">'+e(err.message)+'</p>'}}
window.JPAttendance={student,institute,owner};
const scannerRoot=document.getElementById('ipAttendanceScanner');if(scannerRoot)scanner(scannerRoot);
})();
