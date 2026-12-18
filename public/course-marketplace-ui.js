(function(){
'use strict';
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rupees=v=>'₹'+(Number(v||0)/100).toLocaleString('en-IN',{maximumFractionDigits:2});
const fee=v=>(Number(v||0)/100).toFixed(2);
const fd=f=>Object.fromEntries(new FormData(f));
const opts=(method,value)=>({method,body:JSON.stringify(value)});
const notice=(root,text,err=false)=>{const el=root.querySelector('[data-mp-message]');if(el){el.hidden=false;el.className=err?'ip-error':'ip-success';el.textContent=text}};
const panel=(h,html)=>'<section class="ip-panel"><h2>'+h+'</h2>'+html+'</section>';
const messages='<div data-mp-message hidden></div>';
const label=(name,key,value='',type='text',required=true)=>'<label>'+name+'<input name="'+key+'" type="'+type+'" value="'+e(value)+'" '+(required?'required':'')+'></label>';
const area=(name,key,value='',required=true)=>'<label class="mp-wide">'+name+'<textarea name="'+key+'" '+(required?'required':'')+'>'+e(value)+'</textarea></label>';
const button=(action,id,title,css='ip-secondary')=>'<button type="button" class="'+css+'" data-mp-action="'+action+'" data-id="'+Number(id)+'">'+title+'</button>';
const table=(heads,rows)=>'<div class="ip-table"><table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+(!rows.length?'<tr><td colspan="'+heads.length+'">No records yet.</td></tr>':'')+'</tbody></table></div>';
const badge=x=>'<span class="ip-badge '+(['approved','enrolled','accepted'].includes(x)?'':'is-off')+'">'+e(String(x).replaceAll('_',' '))+'</span>';
const safeLogo=v=>/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(v||''))?'<img class="ip-logo" alt="Institute logo" src="'+e(v)+'">':'';
const financial=s=>'<div class="ip-grid ip-panel"><div class="ip-stat">Net course receipts<b>'+rupees(s.net_paise)+'</b></div><div class="ip-stat">Commission allocation<b>'+rupees(s.commission_paise)+'</b></div><div class="ip-stat">Institute allocation<b>'+rupees(s.partner_paise)+'</b></div><div class="ip-stat">Direct commission recorded received<b>'+rupees(s.commission_received_paise)+'</b></div></div><p class="ip-muted">Gross allocations after recorded refunds, before gateway charges and taxes. Online bank settlement is not inferred from a paid order.</p>';
let rzp;
function loadCheckout(){if(window.Razorpay)return Promise.resolve();if(rzp)return rzp;rzp=new Promise((ok,no)=>{const s=document.createElement('script');let timer;const fail=()=>{clearTimeout(timer);s.remove();rzp=null;no(Error('Cannot load Razorpay Checkout'))};s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=()=>{clearTimeout(timer);window.Razorpay?ok():fail()};s.onerror=fail;timer=setTimeout(fail,20000);document.head.appendChild(s)});return rzp}
async function catalog(){
 setApp('<div class="page jp-ip" id="mpCatalog"><h1>Computer Courses</h1><p>Loading courses…</p></div>');
 const root=document.getElementById('mpCatalog'),candidate=S.user?.role==='student';
 async function render(q=''){
  const [courses,mine]=await Promise.all([api('/api/marketplace/courses?q='+encodeURIComponent(q)),candidate?api('/api/marketplace/mine'):Promise.resolve([])]);
  if(document.getElementById('mpCatalog')!==root)return;
  root.innerHTML='<div class="ip-top"><div><h1>Computer Courses</h1><p class="ip-muted">Discover approved computer institutes and their courses.</p></div><a href="/institute-portal.html" class="ip-link ip-secondary">Institute Login</a></div>'+messages+'<form class="ip-panel ip-form" data-mp-form="search">'+label('Search course, city or institute','q',q,'search',false)+'<button>Search</button></form><div class="mp-course-grid">'+courses.map(c=>'<article class="mp-course-card"><div class="ip-header">'+safeLogo(c.logo)+'<div class="ip-muted">'+e(c.institute_name)+' · '+e(c.city)+'</div></div><h2>'+e(c.title)+'</h2><span class="ip-muted">'+e(c.category)+' · '+e(c.duration)+' · '+e(c.mode)+'</span><p>'+e(c.description)+'</p><details><summary>Syllabus and institute details</summary><p>'+e(c.syllabus)+'</p><p>'+e(c.about)+'</p><p>'+e(c.address)+'</p>'+(c.public_phone?'<p>Institute contact: '+e(c.public_phone)+'</p>':'')+'</details><div class="mp-price">'+(c.fee_paise?rupees(c.fee_paise):'Free')+'</div><div class="ip-actions">'+(candidate?button('apply',c.id,'Apply for admission',''):S.user?'<span class="ip-muted">Candidate account required</span>':'<a class="ip-link" href="#login">Login to apply</a>')+'</div></article>').join('')+(courses.length?'':'<div class="ip-panel">No approved courses found.</div>')+'</div>'+
  (candidate?'<div style="height:20px"></div>'+panel('My applications',table(['Course','Institute','Fee snapshot','Status','Action'],mine.map(a=>'<tr><td>'+e(a.course_title)+'</td><td>'+e(a.institute_name)+'</td><td>'+rupees(a.fee_paise)+'</td><td>'+badge(a.status)+'</td><td class="ip-actions">'+(a.can_checkout?button('pay',a.id,'Pay securely',''):'')+(a.can_sync?button('sync',a.id,'Check payment'):'')+(['applied','accepted'].includes(a.status)&&a.order_state==='none'?button('cancel',a.id,'Cancel','ip-danger'):'')+(a.status==='accepted'&&!a.can_checkout&&!a.can_sync?'<span class="ip-muted">Contact institute for approved payment arrangements.</span>':'')+'</td></tr>'))):'');
  root.onsubmit=ev=>{if(ev.target.dataset.mpForm!=='search')return;ev.preventDefault();render(fd(ev.target).q).catch(err=>notice(root,err.message,true))};
  root.onclick=async ev=>{
   const b=ev.target.closest('[data-mp-action]');if(!b)return;const id=Number(b.dataset.id),a=b.dataset.mpAction;b.disabled=true;
   try{
    if(a==='apply'){if(!confirm('Apply for this course? Your name and email will be shared with this institute for admission. No payment is made now.'))return;await api('/api/marketplace/apply/'+id,opts('POST',{consent:true}));await render(q);notice(root,'Application submitted. The institute will review it.')}
    if(a==='cancel'){if(!confirm('Cancel this unpaid application?'))return;await api('/api/marketplace/admissions/'+id+'/cancel',opts('POST',{}));await render(q)}
    if(a==='sync'){await api('/api/marketplace/admissions/'+id+'/sync',opts('POST',{}));await render(q);notice(root,'Verified with payment provider.')}
    if(a==='pay'){
     const o=await api('/api/marketplace/admissions/'+id+'/order',opts('POST',{}));await loadCheckout();
     const checkout=new window.Razorpay({key:o.key_id,amount:o.amount,currency:o.currency,order_id:o.order_id,name:'JP Typing Course Marketplace',description:'Course admission',handler:async()=>{try{await api('/api/marketplace/admissions/'+id+'/sync',opts('POST',{}));await render(q);notice(root,'Payment verified.')}catch(err){notice(root,'Payment confirmation pending. Use Check payment; do not pay again.',true)}},modal:{ondismiss:()=>{b.disabled=false}}});
     checkout.open();return;
    }
   }catch(err){notice(root,err.message,true)}finally{b.disabled=false}
  };
 }
 try{await render()}catch(err){root.innerHTML='<div class="ip-error">'+e(err.message)+'</div>'}
}
function courseForm(c={}){
 return '<form class="ip-form" data-mp-form="course" data-id="'+Number(c.id||0)+'">'+label('Course title','title',c.title)+label('Category','category',c.category)+label('Duration','duration',c.duration)+label('Fee (₹)','fee',c.fee_paise==null?'':fee(c.fee_paise),'number').replace('type="number"','type="number" min="0" step="0.01"')+'<label>Class mode<select name="mode">'+['Online','Offline','Hybrid'].map(x=>'<option '+(c.mode===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+area('Course description','description',c.description)+area('Syllabus','syllabus',c.syllabus)+'<button>Submit for owner approval</button></form>';
}
async function institute(root,fetch){
 root.innerHTML='<h1>Course Marketplace</h1><p>Loading…</p>';
 async function render(){
  const x=await fetch('/marketplace'),p=x.profile||{};
  if(!root.isConnected)return;
  root.innerHTML='<div class="ip-top"><div><h1>Course Marketplace</h1><p class="ip-muted">Publish your courses and manage new applications.</p></div><a class="ip-link ip-secondary" href="/#courses" target="_blank" rel="noopener">View public catalog ↗</a></div>'+messages+financial(x.summary)+
  panel('Public institute profile '+(p.status?badge(p.status):''),'<form class="ip-form" data-mp-form="profile">'+label('City','city',p.city)+label('Address','address',p.address,'text',false)+label('Public contact number (optional)','public_phone',p.public_phone,'tel',false)+area('About institute','about',p.about)+'<button>Save for approval</button></form><p class="ip-muted">Agreed commission: '+(Number(p.commission_bps??1500)/100)+'% · Online payout '+(p.payout_approved?'approved':'not configured')+'</p>')+
  panel('Add course',courseForm())+panel('Your courses',table(['Course','Fee','Mode','Approval','Action'],x.courses.map(c=>'<tr><td>'+e(c.title)+'</td><td>'+rupees(c.fee_paise)+'</td><td>'+e(c.mode)+'</td><td>'+badge(c.status)+'</td><td class="ip-actions">'+button('edit',c.id,'Edit')+(c.status!=='archived'?button('archive',c.id,'Archive','ip-danger'):'')+'</td></tr>'))+'<div data-mp-editor></div>')+
  panel('Admission applications',table(['Student','Course','Fee','Commission','Institute share','Status','Actions'],x.admissions.map(a=>'<tr><td>'+e(a.student_name)+'<div class="ip-muted">'+e(a.student_email)+'</div></td><td>'+e(a.course_title)+'</td><td>'+rupees(a.fee_paise)+'</td><td>'+rupees(a.commission_paise)+'</td><td>'+rupees(a.partner_paise)+'</td><td>'+badge(a.status)+'</td><td class="ip-actions">'+(a.status==='applied'?button('accepted',a.id,'Accept','')+button('rejected',a.id,'Reject','ip-danger'):'')+'</td></tr>')));
  root.onsubmit=async ev=>{
   const f=ev.target;if(!f.dataset.mpForm)return;ev.preventDefault();ev.stopPropagation();const b=f.querySelector('button');b.disabled=true;
   try{if(f.dataset.mpForm==='profile')await fetch('/marketplace/profile','PUT',fd(f));
   else{const id=Number(f.dataset.id);await fetch('/marketplace/courses'+(id?'/'+id:''),id?'PUT':'POST',fd(f))}
   await render();notice(root,'Saved. Owner approval required before public listing.')}catch(err){notice(root,err.message,true)}finally{b.disabled=false}
  };
  root.onclick=async ev=>{
   const b=ev.target.closest('[data-mp-action]');if(!b)return;ev.stopPropagation();const id=Number(b.dataset.id),a=b.dataset.mpAction;
   if(a==='edit'){const c=x.courses.find(z=>z.id===id);const editor=root.querySelector('[data-mp-editor]');editor.innerHTML=panel('Edit '+e(c.title),courseForm(c));editor.scrollIntoView({behavior:'smooth'});return}
   b.disabled=true;
   try{if(a==='archive'){if(!confirm('Hide this course from new applications?'))return;await fetch('/marketplace/courses/'+id,'PUT',{archive:true})}
   if(['accepted','rejected'].includes(a)){if(!confirm('Mark this admission '+a+'?'))return;await fetch('/marketplace/admissions/'+id,'PUT',{decision:a})}await render()}catch(err){notice(root,err.message,true)}finally{b.disabled=false}
  };
 }
 try{await render()}catch(err){root.innerHTML='<div class="ip-error">'+e(err.message)+'</div>'}
}
async function owner(){
 const pane=document.getElementById('ownerPane');if(!pane)return;
 if(Number(S.user?.is_owner)!==1){pane.textContent='Master Owner access required.';return}
 pane.innerHTML='<div class="jp-ip" id="mpOwner"><h1>Course Marketplace</h1><p>Loading…</p></div>';
 const root=pane.querySelector('#mpOwner');
 async function render(){
  const x=await api('/api/owner/marketplace');if(!root.isConnected)return;
  root.innerHTML='<div class="ip-top"><div><h1>Course Marketplace</h1><p class="ip-muted">Approval, commission and verified admission ledger.</p></div><a class="ip-link ip-secondary" href="/#courses" target="_blank" rel="noopener">Public catalog ↗</a></div>'+messages+'<div class="ip-panel">'+(x.checkout_enabled?'<b>Online checkout configured</b>':'<b>Online checkout disabled</b> — direct receipts and commission ledger available. Enable Razorpay Route only after onboarding.')+'</div>'+financial(x.summary)+
  panel('Institute approval & commission',table(['Institute','City','Approval','Commission','Payout account','Action'],x.profiles.map(p=>'<tr><td><b>'+e(p.institute_name)+'</b><div class="ip-muted">'+e(p.about)+'</div></td><td>'+e(p.city)+'</td><td>'+badge(p.status)+'</td><td>'+p.commission_bps/100+'%</td><td>'+ (p.payout_approved?'Approved':p.account_configured?'Configured, not approved':'Not configured')+'</td><td>'+button('profile',p.institute_id,'Review / settings')+'</td></tr>'))+'<div data-mp-editor></div>')+
  panel('Course approval',table(['Course','Institute','Fee','Content','Status','Actions'],x.courses.map(c=>'<tr><td>'+e(c.title)+'</td><td>'+e(c.institute_name)+'</td><td>'+rupees(c.fee_paise)+'</td><td><details><summary>Review details</summary>'+e(c.description)+'<br>'+e(c.syllabus)+'<br>'+e(c.duration)+' · '+e(c.mode)+'</details></td><td>'+badge(c.status)+'</td><td class="ip-actions">'+button('approve-course',c.id,'Approve','')+button('reject-course',c.id,'Reject','ip-danger')+'</td></tr>')))+
  panel('Admissions & receipts',table(['Candidate','Course / Institute','Fee','Commission','Status','Receipt / payout'],x.admissions.map(a=>'<tr><td>'+e(a.student_name)+'</td><td>'+e(a.course_title)+'<div class="ip-muted">'+e(a.institute_name)+'</div></td><td>'+rupees(a.fee_paise)+'</td><td>'+rupees(a.commission_paise)+'</td><td>'+badge(a.status)+'</td><td class="ip-actions">'+(a.status==='accepted'&&a.fee_paise>0&&a.order_state==='none'?button('receipt',a.id,'Verify direct receipt',''):'')+(a.payment_method==='direct_verified'&&a.commission_paise>0&&!a.commission_received_paise?button('commission',a.id,'Record commission received',''):'')+(a.can_sync?button('sync',a.id,'Sync gateway'):'')+(a.payment_method?'<span class="ip-muted">'+e(a.payment_method.replaceAll('_',' '))+'</span>':'')+'</td></tr>')));
  root.onclick=async ev=>{
   const b=ev.target.closest('[data-mp-action]');if(!b)return;const id=Number(b.dataset.id),action=b.dataset.mpAction,editor=root.querySelector('[data-mp-editor]');
   if(action==='profile'){
    const p=x.profiles.find(z=>z.institute_id===id);
    editor.innerHTML=panel('Review '+e(p.institute_name),'<form data-mp-form="profile" data-id="'+id+'" class="ip-form"><label>Approval<select name="status">'+['pending','approved','rejected'].map(v=>'<option '+(p.status===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+label('Commission (%)','commission_percent',p.commission_bps/100,'number').replace('type="number"','type="number" min="0" max="50" step="0.01"')+label('Verified Razorpay linked account ID (optional)','linked_account','','text',false)+'<label class="ip-check"><input name="payout_approved" type="checkbox" '+(p.payout_approved?'checked':'')+'> I verified the linked account and provider approval</label><button>Save settings</button></form>');editor.scrollIntoView({behavior:'smooth'});return;
   }
   b.disabled=true;try{
    if(action==='approve-course'||action==='reject-course')await api('/api/owner/marketplace/courses/'+id,opts('PUT',{status:action==='approve-course'?'approved':'rejected'}));
    if(action==='sync')await api('/api/owner/marketplace/admissions/'+id+'/sync',opts('POST',{}));
    if(action==='receipt'||action==='commission'){
     const a=x.admissions.find(z=>z.id===id),amount=fee(action==='receipt'?a.fee_paise:a.commission_paise);
     const reference=prompt('Enter actual verified bank/UPI receipt reference for '+rupees(action==='receipt'?a.fee_paise:a.commission_paise));if(!reference)return;
     if(!confirm('Confirm that this exact amount was actually received and verified. This records a receipt; it does not move money.'))return;
     await api('/api/owner/marketplace/admissions/'+id+'/'+action,opts('POST',{amount,reference,verified:true}));
    }
    await render();notice(root,'Saved successfully.')
   }catch(err){notice(root,err.message,true)}finally{b.disabled=false}
  };
  root.onsubmit=async ev=>{const f=ev.target;if(f.dataset.mpForm!=='profile')return;ev.preventDefault();const v=fd(f),b=f.querySelector('button');b.disabled=true;try{await api('/api/owner/marketplace/profiles/'+f.dataset.id,opts('PUT',{status:v.status,commission_percent:v.commission_percent,payout_approved:!!v.payout_approved,...(v.linked_account?{linked_account:v.linked_account}:{})}));await render();notice(root,'Profile settings saved.')}catch(err){notice(root,err.message,true)}finally{b.disabled=false}};
 }
 try{await render()}catch(err){root.innerHTML='<div class="ip-error">'+e(err.message)+'</div>'}
}
window.JPMarketplace={catalog,institute,owner};
})();
