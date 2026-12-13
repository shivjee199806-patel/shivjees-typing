/* Guided Learning: strict inline input and natural hand movement. */
(()=>{
 const rows=[
  [['`','Backquote'],['1','Digit1'],['2','Digit2'],['3','Digit3'],['4','Digit4'],['5','Digit5'],['6','Digit6'],['7','Digit7'],['8','Digit8'],['9','Digit9'],['0','Digit0'],['-','Minus'],['=','Equal'],['Backspace','Backspace','w2']],
  [['Tab','Tab','w15'],['Q','KeyQ'],['W','KeyW'],['E','KeyE'],['R','KeyR'],['T','KeyT'],['Y','KeyY'],['U','KeyU'],['I','KeyI'],['O','KeyO'],['P','KeyP'],['[','BracketLeft'],[']','BracketRight'],['\\','Backslash','w15']],
  [['Caps','CapsLock','w2'],['A','KeyA'],['S','KeyS'],['D','KeyD'],['F','KeyF'],['G','KeyG'],['H','KeyH'],['J','KeyJ'],['K','KeyK'],['L','KeyL'],[';','Semicolon'],["'",'Quote'],['Enter','Enter','w2']],
  [['Shift','ShiftLeft','w25'],['Z','KeyZ'],['X','KeyX'],['C','KeyC'],['V','KeyV'],['B','KeyB'],['N','KeyN'],['M','KeyM'],[',','Comma'],['.','Period'],['/','Slash'],['Shift','ShiftRight','w25']],
  [['Ctrl','ControlLeft','w15'],['Win','MetaLeft','w15'],['Alt','AltLeft','w15'],['Space','Space','space'],['Alt','AltRight','w15'],['Menu','ContextMenu','w15'],['Ctrl','ControlRight','w15']]
 ];
 const legacyIds=['krutidev','krutidev010','krutidev011','krutidev012','krutidev013','krutidev014','krutidev015','krutidev016','devlys','chanakya'];
 // Exact, local legacy font names; never replace a selected face with Mangal
 // or a different Kruti Dev version.
 function exactLegacyNames(track){
  if(track==='krutidev')return ['Kruti Dev 010','KrutiDev010'];
  if(/^krutidev01[0-6]$/.test(track)){const n=track.slice(-3);return ['Kruti Dev '+n,'KrutiDev'+n]}
  if(track==='devlys')return ['DevLys 010','DevLys010'];
  if(track==='chanakya')return ['Chanakya'];
  return [];
 }
 const normalizeFontName=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'').replace(/regular$/,'');
 // Inspect the name table of a user-selected, local SFNT font. No upload,
 // no network requests, and no accepting other font families as substitutes.
 function fontNamesFromSfnt(buffer){
  const v=new DataView(buffer),len=v.byteLength;
  if(len<12||![0x00010000,0x4f54544f,0x74727565].includes(v.getUint32(0)))throw Error('Select an original TTF or OTF font file.');
  const tables=v.getUint16(4);if(12+tables*16>len)throw Error('Invalid font file.');
  let table=-1,size=0;
  for(let i=0;i<tables;i++){const at=12+i*16;if(v.getUint32(at)===0x6e616d65){table=v.getUint32(at+8);size=v.getUint32(at+12);break}}
  if(table<0||size<6||table+size>len)throw Error('Font name metadata not found.');
  const count=v.getUint16(table+2),strings=table+v.getUint16(table+4),names=[];
  if(table+6+count*12>table+size||strings>table+size)throw Error('Invalid font name metadata.');
  for(let i=0;i<count;i++){
   const at=table+6+i*12,platform=v.getUint16(at),id=v.getUint16(at+6),length=v.getUint16(at+8),start=strings+v.getUint16(at+10);
   if(![1,4,6,16].includes(id)||start+length>table+size)continue;
   let name='';
   if(platform===0||platform===3){if(length%2)continue;for(let j=0;j<length;j+=2)name+=String.fromCharCode(v.getUint16(start+j))}
   else if(platform===1){for(let j=0;j<length;j++)name+=String.fromCharCode(v.getUint8(start+j))}
   if(name)names.push(name);
  }
  return names;
 }
 function matchesLegacyFont(buffer,track){
  const names=exactLegacyNames(track).map(normalizeFontName);
  return fontNamesFromSfnt(buffer).some(name=>names.includes(normalizeFontName(name)));
 }
 const exactFontCache=new Map();
 const inscript={Digit1:['1','ऍ'],Digit2:['2','ॅ'],Digit3:['3','्र'],Digit4:['4','र्'],Digit5:['5','ज्ञ'],Digit6:['6','त्र'],Digit7:['7','क्ष'],Digit8:['8','श्र'],Digit9:['9','('],Digit0:['0',')'],KeyQ:['ौ','औ'],KeyW:['ै','ऐ'],KeyE:['ा','आ'],KeyR:['ी','ई'],KeyT:['ू','ऊ'],KeyY:['ब','भ'],KeyU:['ह','ङ'],KeyI:['ग','घ'],KeyO:['द','ध'],KeyP:['ज','झ'],BracketLeft:['ड','ढ'],BracketRight:['़','ञ'],Backslash:['ॉ','ऑ'],KeyA:['ो','ओ'],KeyS:['े','ए'],KeyD:['्','अ'],KeyF:['ि','इ'],KeyG:['ु','उ'],KeyH:['प','फ'],KeyJ:['र','ऱ'],KeyK:['क','ख'],KeyL:['त','थ'],Semicolon:['च','छ'],Quote:['ट','ठ'],KeyZ:['ॆ','ऎ'],KeyX:['ं','ँ'],KeyC:['म','ण'],KeyV:['न','ऩ'],KeyB:['व','ऴ'],KeyN:['ल','ळ'],KeyM:['स','श'],Comma:[',','ष'],Period:['.','।'],Slash:['य','य़'],Equal:['ृ','ऋ'],Minus:['-','ः']};
 // Hindi Indic Input 3 GAIL: normal and Shift layers (not CBI or Kruti Dev).
 const remington={Backquote:['़','द्य'],Digit1:['1','।'],Digit2:['2','/'],Digit3:['3','ः'],Digit4:['4','*'],Digit5:['5','-'],Digit6:['6','‘'],Digit7:['7','’'],Digit8:['8','द्ध'],Digit9:['9','त्र'],Digit0:['0','ऋ'],Minus:[';','.'],Equal:['ृ','्'],KeyQ:['ु','फ'],KeyW:['ू','ॅ'],KeyE:['म','म्'],KeyR:['त','त्'],KeyT:['ज','ज्'],KeyY:['ल','ल्'],KeyU:['न','न्'],KeyI:['प','प्'],KeyO:['व','व्'],KeyP:['च','च्'],BracketLeft:['ख्','क्ष्'],BracketRight:[',','द्व'],Backslash:['(',')'],KeyA:['ं','ा'],KeyS:['े','ै'],KeyD:['क','क्'],KeyF:['ि','थ्'],KeyG:['ह','ळ'],KeyH:['ी','भ्'],KeyJ:['र','श्र'],KeyK:['ा','ज्ञ'],KeyL:['स','स्'],Semicolon:['य','रू'],Quote:['श्','ष्'],KeyZ:['्र','र्'],KeyX:['ग','ग्'],KeyC:['ब','ब्'],KeyV:['अ','ट'],KeyB:['इ','ठ'],KeyN:['द','छ'],KeyM:['उ','ड'],Comma:['ए','ढ'],Period:['ण्','झ'],Slash:['ध्','घ्']};
 // Compose physical keystrokes for this specific GAIL variant. An i-matra is
 // entered before its consonant and reph after it; neither is a Unicode prefix.
 const gailCombos={'आ':'vk','ओ':'vks','औ':'vkS','ऑ':'vkW','ऐ':',s','ई':'bZ','ऊ':'mQ','ो':'ks','ौ':'kS','ॉ':'kW','ँ':'Wa','ख':'[k','क्ष':'{k','थ':'Fk','भ':'Hk','ध':'/k','घ':'?k','ण':'.k','श':"'k",'ष':'"k'};
 function gailKeys(unit){
  if(unit===' '||unit==='\n')return [ascii(unit)];
  let t=unit.normalize('NFC'),pre='',post='';
  if(t.startsWith('र्')&&t.length>2){t=t.slice(2);post='Z'}
  if(t.includes('ि')&&/[क-ह]/.test(t)){t=t.replace('ि','');pre='f'}
  const direct={' ':{code:'Space',shift:false}};for(const [code,pair] of Object.entries(remington))pair.forEach((v,i)=>{if(v&&(!direct[v]||(!i&&direct[v].shift)))direct[v]={code,shift:!!i}});
  const tokens=[...new Set([...Object.keys(direct),...Object.keys(gailCombos)])].sort((a,b)=>b.length-a.length);
  const out=[...pre].map(ascii);
  while(t){const rakar=t.match(/^([क-ह])्र/);if(rakar&&!direct[rakar[0]]){const b=rakar[1];const root=gailCombos[b]?[...gailCombos[b]].map(ascii):direct[b]?[direct[b]]:null;if(!root)return null;out.push(...root,ascii('z'));t=t.slice(rakar[0].length);continue}const k=tokens.find(x=>t.startsWith(x));if(!k)return null;out.push(...(gailCombos[k]?[...gailCombos[k]].map(ascii):[direct[k]]));t=t.slice(k.length)}
  return out.concat([...post].map(ascii));
 }
 function graphemes(text,lang){return typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(lang==='Hindi'?'hi':'en',{granularity:'grapheme'}).segment(text)]:Array.from(text).reduce((out,segment)=>{const prev=out[out.length-1];out.push({segment,index:prev?prev.index+prev.segment.length:0});return out},[])}
 function stageScore(accepted,total){return accepted===total&&total>0?100:Math.min(99,Math.floor(100*accepted/Math.max(1,total)))}
 function durationSeconds(start,end,minutes){return Math.max(1,Math.min(minutes*60,Math.round((end-start)/1000)))}

 const colors={little:'#e8bbe7',ring:'#f4d585',middle:'#eff2a2',index:'#99e4b2',thumb:'#c8d9ef'};
 const fingerNames={little:['छोटी उँगली','little finger'],ring:['अनामिका','ring finger'],middle:['मध्यमा','middle finger'],index:['तर्जनी','index finger'],thumb:['अंगूठा','thumb']};
 function finger(code){if(code==='SpaceLeft')return ['left','thumb'];if(code==='Space')return ['right','thumb'];if(/^(Backquote|Tab|CapsLock|ShiftLeft|ControlLeft|KeyQ|KeyA|KeyZ|Digit1)$/.test(code))return ['left','little'];if(/^(KeyW|KeyS|KeyX|Digit2)$/.test(code))return ['left','ring'];if(/^(KeyE|KeyD|KeyC|Digit3)$/.test(code))return ['left','middle'];if(/^(KeyR|KeyT|KeyF|KeyG|KeyV|KeyB|Digit4|Digit5)$/.test(code))return ['left','index'];if(/^(KeyY|KeyU|KeyH|KeyJ|KeyN|KeyM|Digit6|Digit7)$/.test(code))return ['right','index'];if(/^(KeyI|KeyK|Comma|Digit8)$/.test(code))return ['right','middle'];if(/^(KeyO|KeyL|Period|Digit9)$/.test(code))return ['right','ring'];return ['right','little']}
 function ascii(ch){if(ch==='\n')return {code:'Enter',shift:false};if(ch===' ')return {code:'Space',shift:false};if(/^[a-z]$/i.test(ch))return {code:'Key'+ch.toUpperCase(),shift:ch!==ch.toLowerCase()};if(/^\d$/.test(ch))return {code:'Digit'+ch,shift:false};const base='`-=[]\\;\',./',shift='~_+{}|:"<>?',codes=['Backquote','Minus','Equal','BracketLeft','BracketRight','Backslash','Semicolon','Quote','Comma','Period','Slash'];let i=base.indexOf(ch);if(i>=0)return {code:codes[i],shift:false};i=shift.indexOf(ch);if(i>=0)return {code:codes[i],shift:true};i='!@#$%^&*()'.indexOf(ch);return i>=0?{code:'Digit'+((i+1)%10),shift:true}:null}
 function nextKey(text,pos,lang,track){const ch=text.slice(pos);if(lang==='Hindi'&&!legacyIds.includes(track)){const map=track==='inscript'?inscript:remington;const hits=[];for(const [code,pair] of Object.entries(map))pair.forEach((v,i)=>{if(v&&ch.startsWith(v))hits.push({code,shift:!!i,size:v.length})});if(hits.length)return hits.sort((a,b)=>b.size-a.size||Number(a.shift)-Number(b.shift))[0];const digit='०१२३४५६७८९'.indexOf(ch[0]);if(digit>=0)return {code:'Digit'+digit,shift:false}}
 return ascii(ch[0]||'')}
 // The realistic sprite remains translucent; a calibrated mask highlights the entire active finger.
 // Paths use the source sprite's 715 × 960 coordinate system, not keyboard coordinates.
 const fingerMasks={
  little:'M 97 245 C 96 183 132 112 165 94 Q 187 77 205 99 Q 222 118 209 162 L 191 238 Q 184 286 200 325 L 177 353 Q 133 344 111 309 Z',
  ring:'M 204 320 C 199 240 223 118 260 66 Q 280 45 304 51 Q 333 55 331 90 C 329 161 303 247 300 326 Q 256 358 213 340 Z',
  middle:'M 305 332 C 308 242 334 111 371 53 Q 396 25 423 38 Q 450 49 447 85 C 446 150 415 240 407 323 Q 365 365 315 348 Z',
  index:'M 403 335 C 428 243 451 142 486 81 Q 505 52 531 66 Q 556 75 554 111 C 548 193 520 289 501 352 Q 454 392 410 367 Z',
  thumb:'M 486 465 Q 532 410 588 357 Q 608 338 633 340 Q 658 350 647 383 C 633 435 598 497 555 560 Q 525 596 490 590 Q 463 564 468 525 Z'
 };
 function handSVG(){return `<svg class="jp-hand-overlay" viewBox="0 0 760 340" role="img" aria-label="Translucent hand guide with the current finger highlighted"><defs><linearGradient id="jpActiveFingerGold" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffdd6a"/><stop offset=".65" stop-color="#ffc943"/><stop offset="1" stop-color="#efaa25"/></linearGradient></defs>${['left','right'].map(side=>`<g class="jp-hand ${side}" ${side==='right'?'transform="translate(760 0) scale(-1 1)"':''}><svg class="jp-hand-sprite" viewBox="0 0 715 960" preserveAspectRatio="none" overflow="visible"><defs><mask id="jpHandAlpha-${side}" maskUnits="userSpaceOnUse" x="0" y="0" width="715" height="960" style="mask-type:alpha"><image href="/learning-hand.webp" width="715" height="960" preserveAspectRatio="none"/></mask></defs><image class="jp-hand-art" href="/learning-hand.webp" width="715" height="960" preserveAspectRatio="none"/><path class="jp-active-finger" mask="url(#jpHandAlpha-${side})" fill="url(#jpActiveFingerGold)" visibility="hidden"/></svg></g>`).join('')}</svg>`}
 function keyboard(lang,track){const map=lang==='Hindi'&&!legacyIds.includes(track)?(track==='inscript'?inscript:remington):{};return `<section class="jp-keyboard card" aria-label="Keyboard and hand guide"><div class="jp-keyboard-heading"><div><span class="jp-panel-kicker">FINGER GUIDE</span><div class="jp-layout-name">${lang==='Hindi'?esc(HINDI_LEARNING_TRACKS.find(x=>x.id===track)?.name||track):'English QWERTY'}</div></div><div class="jp-current-key"><span>${lang==='Hindi'?'दबाई गई key':'Pressed'}</span><b id="jpPressedKey">—</b></div></div><div class="jp-key-surface"><div class="jp-keys">${rows.map(row=>`<div class="jp-key-row">${row.map(([label,code,cls])=>`<span class="jp-key ${cls||''}" data-code="${code}" style="--finger-color:${colors[finger(code)[1]]}">${map[code]?esc(map[code][0])+'<small>'+esc(label)+' · '+esc(map[code][1])+'</small>':esc(label)}</span>`).join('')}</div>`).join('')}</div>${handSVG()}</div><div class="jp-finger-instruction" id="jpFingerInstruction"></div><p class="jp-hand-hint">F / J पर तर्जनी · Space पर अंगूठा</p></section>`}
 // Animate a rigid whole-hand pose: return toward home, lift, travel, settle on the key.
 function handTarget(home,target){return {x:target[0]-home[0],y:target[1]-home[1]}}
 // Measured contacts on the neutral left-hand sprite (normalized coordinates).
 const handLandmarks={little:[.252,.109],ring:[.407,.066],middle:[.562,.050],index:[.720,.083],thumb:[.875,.378]};
 function spritePose(home){
  const marks=['little','ring','middle','index'].map(name=>handLandmarks[name]);
  const avg=a=>a.reduce((sum,n)=>sum+n,0)/a.length;
  const width=(home[3][0]-home[0][0])/(marks[3][0]-marks[0][0]);
  const meanY=avg(home.map(p=>p[1])),markY=avg(marks.map(p=>p[1]));
  const height=Math.max(140,Math.min(230,(337-meanY)/(1-markY)));
  const x=avg(home.map(p=>p[0]))-avg(marks.map(p=>p[0]))*width,y=meanY-markY*height;
  const contacts=Object.fromEntries(Object.entries(handLandmarks).map(([name,m])=>[name,[x+m[0]*width,y+m[1]*height]]));
  return {x,y,width,height,contacts};
 }
 function handPose(from,to,progress,returnHome=false){
  const t=Math.max(0,Math.min(1,progress)),ease=v=>v*v*(3-2*v);
  let a=from,b=to,u=t;
  if(returnHome){if(t<.3){b={x:0,y:0};u=t/.3}else{a={x:0,y:0};u=(t-.3)/.7}}
  const e=ease(u),lift=10*Math.sin(Math.PI*u);
  return {x:a.x+(b.x-a.x)*e,y:a.y+(b.y-a.y)*e-lift,lift};
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={handTarget,handPose,spritePose,fingerMasks,ascii,nextKey,gailKeys,graphemes,stageScore,durationSeconds,expandLesson,exactLegacyNames,fontNamesFromSfnt,matchesLegacyFont};return}
 const handMotion=new WeakMap();
 function moveHand(group,right,target,code,repeat=false,snap=false){
  const old=handMotion.get(group),mirror=right?'translate(760 0) scale(-1 1) ':'';
  const render=pose=>{
   group.setAttribute('transform',mirror+'translate('+pose.x.toFixed(2)+' '+pose.y.toFixed(2)+')');
   group.style.setProperty('--jp-hand-lift',String(pose.lift||0));
  };
  const same=old&&old.code===code&&Math.abs(old.target.x-target.x)<.05&&Math.abs(old.target.y-target.y)<.05;
  if(same&&!repeat&&!snap)return;
  if(old?.frame)cancelAnimationFrame(old.frame);
  const state={code,target,pose:old?.pose||{x:0,y:0,lift:0},frame:0};
  handMotion.set(group,state);
  if(snap||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||(!code&&!old?.code)){
   state.pose={...target,lift:0};render(state.pose);return;
  }
  const from=state.pose,returnHome=!!old?.code&&!!code&&old.code!==code;
  const duration=returnHome?180:code?(same?110:150):125;
  let start;
  const frame=now=>{
   if(!group.isConnected||handMotion.get(group)!==state)return;
   if(start===undefined)start=now;
   const t=Math.min(1,(now-start)/duration);
   state.pose=handPose(from,target,t,returnHome);render(state.pose);
   if(t<1)state.frame=requestAnimationFrame(frame);else state.frame=0;
  };
  state.frame=requestAnimationFrame(frame);
 }
 function positionHands(wanted,repeat=false,snap=false){
  const root=document.querySelector('.jp-key-surface');if(!root)return;const bounds=root.getBoundingClientRect();if(!bounds.width)return;const scale=760/bounds.width;
  const point=code=>{const r=root.querySelector(`[data-code="${code}"]`)?.getBoundingClientRect();return r?[(r.left+r.width/2-bounds.left)*scale,(r.top+r.height*.8-bounds.top)*scale]:[200,140]};
  for(const side of ['left','right']){
   const right=side==='right',group=root.querySelector('.jp-hand.'+side),home=right?['Semicolon','KeyL','KeyK','KeyJ']:['KeyA','KeyS','KeyD','KeyF'];
   if(!group)continue;
   const local=p=>[right?760-p[0]:p[0],p[1]];
   const pose=spritePose(home.map(code=>local(point(code))));
   const sprite=group.querySelector('.jp-hand-sprite'),tip=group.querySelector('.jp-active-finger');
   // Keep image dimensions fixed across every key movement; only the group translates.
   for(const name of ['x','y','width','height'])sprite.setAttribute(name,pose[name].toFixed(2));
   const activeCode=wanted.find(code=>finger(code)[0]===side)||'';
   let destination={x:0,y:0};
   if(activeCode){
    const name=finger(activeCode)[1],contact=pose.contacts[name],target=local(point(activeCode==='SpaceLeft'?'Space':activeCode));
    if(name==='thumb')target[0]-=25;
    destination=handTarget(contact,target);
    tip.setAttribute('d',fingerMasks[name]);tip.setAttribute('visibility','visible');tip.setAttribute('data-finger',name);
   }else tip.setAttribute('visibility','hidden');
   moveHand(group,right,destination,activeCode,repeat&&!!activeCode,snap);
  }
 }
 function expandLesson(base,minutes){
  const clean=String(base.text||'').trim();if(!clean)return '';
  // Count characters, not words: a row drill may contain long key groups
  // or single letters, so a repeat-per-duration/word limit can be too short.
  // Keep whole drill cycles, preserving the hand order and key combinations.
  const rate=base.level==='Basic'?150:base.level==='Intermediate'?180:base.level==='Advanced'?225:250;
  const target=Math.max(1,Number(minutes)||3)*rate;
  const separator=base.title.startsWith('Space, Enter')?'\n':' ';
  const repeats=Math.max(1,Math.ceil((target+separator.length)/(clean.length+separator.length)));
  return Array(repeats).fill(clean).join(separator);
 }

 function speak(text,lang){if(!document.getElementById('jpKeyNarration')?.checked||!window.speechSynthesis)return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=lang==='Hindi'?'hi-IN':'en-IN';u.voice=speechSynthesis.getVoices().find(v=>lang==='Hindi'?/^hi[-_]/i.test(v.lang):/^en[-_]IN/i.test(v.lang))||null;u.rate=lang==='Hindi'?.8:.9;speechSynthesis.speak(u)}
 const weakByCourse=new Map();
 let dispose=()=>{};
 window.startGuidedLessonV3=function(lang,trackId,index){
  dispose();window.speechSynthesis?.cancel();const track=lang==='Hindi'?HINDI_LEARNING_TRACKS.find(x=>x.id===trackId):{id:'qwerty',name:'English QWERTY',layout:'QWERTY'},base=learnerStages(lang,track)[index];if(!base)return;
  S.learning={...base,text:expandLesson(base,3),start:0,errors:0,v3:true,index,minutes:3,accepted:'',attempts:0,endedAt:0,saved:false};const lesson=S.learning;
  const weakId=String(S.user?.id||'')+':'+trackId,weak=weakByCourse.get(weakId)||new Map();weakByCourse.set(weakId,weak);
  const weakStage=/Weak-Key Drill|Error Correction Drill/.test(base.title);
  const targetBase=weakStage&&weak.size?{...base,text:[...weak.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([v])=>Array(4).fill(v).join(' ')).join(' ')+' '+base.text}:base;
  lesson.text=expandLesson(targetBase,3);
  setApp(`<div class="page jp-learn-shell"><div class="jp-lesson-bar"><button class="btn btn-white jp-course-back" onclick="learning();setTimeout(()=>{openLearningFolderV3('${lang}');setTimeout(()=>renderLearningCourseV3('${lang}','${trackId}'),0)},0)">← Course</button><div class="jp-lesson-title"><small>${esc(track.name)} · Stage ${index+1}/${learnerStages(lang,track).length}</small><strong>${esc(base.title)}</strong></div><details class="jp-posture-tips"><summary>बैठने का तरीका ⓘ</summary><div><b>${esc(base.level)} · ${esc(base.title)}</b><p>${esc(base.instruction)}</p><ul><li>पीठ सीधी, दोनों पैर जमीन पर रखें।</li><li>कलाई सीधी और कंधे ढीले रखें।</li><li>नज़र matter पर रखें, रंगीन उँगली से key दबाएँ।</li></ul></div></details></div><div class="jp-learning-workspace"><section class="card jp-matter-card"><div class="jp-matter-heading"><div><span class="jp-panel-kicker">TYPE & LEARN</span><h3>यहीं टाइप करें</h3></div><span id="jpLearnClock" class="jp-clock"></span></div><div class="jp-learning-controls"><label><select id="jpLearnMinutes" class="select" aria-label="Learning duration"><option value="3">3 Minutes</option><option value="5">5 Minutes</option><option value="10">10 Minutes</option></select></label><label class="jp-key-voice"><input id="jpKeyNarration" type="checkbox" checked> Voice</label><button class="btn btn-white" id="jpRestartLearning">↻ Restart</button></div><div class="jp-learn-legend"><span class="good">● सही</span><span class="now">● अभी दबाएँ</span><span class="bad">● गलत</span></div><div class="jp-inline-typing" id="jpInlineTyping"><div id="jpLearningPassage" class="jp-word-passage"></div><textarea id="guidedTypingV3" class="jp-inline-capture" aria-label="Learning matter: type the highlighted character" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off"></textarea></div><div class="jp-learning-status"><span id="guidedStatsV3" class="badge"></span><span class="jp-type-hint">Matter पर क्लिक करें</span></div><div class="jp-lesson-actions"><button class="btn btn-primary" onclick="finishGuidedV3('${lang}','${trackId}',${index})" id="jpSaveLearning">Save attempt</button>${index<learnerStages(lang,track).length-1?` <button class="btn btn-soft" id="jpNextLearning" disabled onclick="startGuidedLessonV3('${lang}','${trackId}',${index+1})">Next →</button>`:''}</div></section>${keyboard(lang,trackId)}</div></div>`);

  const ta=document.getElementById('guidedTypingV3'),pass=document.getElementById('jpLearningPassage'),clock=document.getElementById('jpLearnClock');let wrong=false,composing=false,ended=false,timer,segments=[],lastGuide='',wanted=[],gailStep=0;const gail=lang==='Hindi'&&trackId==='remington-gail';
  const fontNames=lang==='Hindi'?exactLegacyNames(trackId):[],needsExactFont=fontNames.length>0;
  let fontReady=!needsExactFont,fontStatus='Checking '+(fontNames[0]||'')+'…',fontBusy=false;
  const fontAlias='jp-exact-'+trackId;
  function activeLesson(){return S.learning===lesson&&pass.isConnected}
  async function useExactFont(face){
   if(!activeLesson())return;
   document.fonts.add(face);exactFontCache.set(trackId,face);
   fontReady=true;pass.style.fontFamily='"'+fontAlias+'"';
   // Render each key in the actual selected face; keep its physical label
   // beneath it so the corresponding English key is still recognizable.
   const base="\`-=[]\\;',./",shift="~_+{}|:\"<>?";
   for(const row of rows)for(const [label,code] of row){
    if(!/^(Key[A-Z]|Digit[0-9]|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/.test(code))continue;
    const raw=code.startsWith('Key')?label.toLowerCase():label;
    const upper=code.startsWith('Key')?label:code.startsWith('Digit')?'!@#$%^&*()'[(Number(raw)+9)%10]:shift[base.indexOf(raw)];
    const el=document.querySelector('.jp-key[data-code="'+code+'"]');if(!el)continue;
    el.replaceChildren();
    const glyph=document.createElement('span');glyph.style.fontFamily='"'+fontAlias+'"';glyph.textContent=raw;
    const small=document.createElement('small');small.append(document.createTextNode(label+' · '));
    const shifted=document.createElement('span');shifted.style.fontFamily='"'+fontAlias+'"';shifted.textContent=upper||raw;small.append(shifted);el.append(glyph,small);
   }
   const hint=document.querySelector('.jp-type-hint');if(hint)hint.textContent=fontNames[0]+' · English keyboard';
   reset();
  }
  function showFontGate(){
   if(fontReady||!activeLesson())return;
   pass.style.fontFamily='';pass.replaceChildren();
   const panel=document.createElement('div');panel.style.cssText='display:grid;gap:12px;justify-items:start;padding:18px;font:inherit;white-space:normal';
   const title=document.createElement('strong');title.textContent=fontStatus;panel.append(title);
   if(!fontBusy){
    const note=document.createElement('small');note.className='muted';note.textContent='इस course के लिए ठीक यही font चुनें। File आपके device पर ही रहेगी।';panel.append(note);
    const input=document.createElement('input');input.type='file';input.accept='.ttf,.otf';input.setAttribute('aria-label','Select '+fontNames[0]+' font');
    input.onchange=async()=>{
     const file=input.files?.[0];if(!file||!activeLesson())return;
     fontBusy=true;fontStatus='Loading '+fontNames[0]+'…';showFontGate();
     try{
      if(file.size>16*1024*1024)throw Error('Font file is too large.');
      const data=await file.arrayBuffer();
      if(!matchesLegacyFont(data,trackId))throw Error('Selected font does not match '+fontNames[0]+'.');
      const face=await new FontFace(fontAlias,data).load();await useExactFont(face);
     }catch(error){if(activeLesson()){fontStatus=error.message||('Select '+fontNames[0]);fontBusy=false;showFontGate()}}
    };panel.append(input);
   }
   pass.append(panel);
   ta.disabled=true;document.getElementById('jpSaveLearning').disabled=true;
  }
  async function loadExactFont(){
   if(!needsExactFont)return;
   const existing=exactFontCache.get(trackId);
   if(existing){await useExactFont(existing);return}
   fontBusy=true;showFontGate();
   try{
    const src=fontNames.map(name=>'local("'+name+'")').join(', ');
    const face=await new FontFace(fontAlias,src).load();await useExactFont(face);
   }catch(_){if(activeLesson()){fontBusy=false;fontStatus=fontNames[0]+' font चुनें';showFontGate()}}
  }
  if(trackId==='chanakya'){const notice=document.createElement('p');notice.className='muted';notice.textContent='Physical key drill only — Chanakya Hindi font mapping verification pending.';pass.before(notice)}
  if(gail){const notice=document.createElement('p');notice.className='muted';notice.textContent='Remington GAIL: physical key अभ्यास के लिए English (US) keyboard चुनें। मात्राओं और संयुक्त अक्षरों का सही key क्रम highlight होगा।';pass.before(notice)}
  function currentGail(){const seg=segments.find(x=>x.index===lesson.accepted.length);return seg&&{...seg,keys:gailKeys(seg.segment)}}

  const focus=()=>{if(ended||!fontReady)return;ta.focus({preventScroll:true});ta.setSelectionRange(ta.value.length,ta.value.length)};
  function guide(announce=false,repeat=false){if(!fontReady)return;const pos=lesson.accepted.length,g=gail?currentGail():null,key=gail?g?.keys?.[gailStep]:nextKey(lesson.text,pos,lang,trackId);wanted=[];document.querySelectorAll('.jp-key.active,.jp-key.shift-needed').forEach(e=>e.classList.remove('active','shift-needed'));const label=g&&g.segment!==' '&&g.segment!=='\n'?g.segment.trim():lesson.text[pos]===' '?'Space':lesson.text[pos]==='\n'?'Enter':Array.from(lesson.text.slice(pos))[0]||'';let text='अभ्यास पूरा हुआ / Completed';if(label){if(key){const before=Array.from(lesson.text.slice(0,pos));const previous=before.length?nextKey(before[before.length-1],0,lang,trackId):null;const spaceOnLeft=key.code==='Space'&&previous&&finger(previous.code)[0]==='left';wanted.push(spaceOnLeft?'SpaceLeft':key.code);document.querySelector(`.jp-key[data-code="${key.code}"]`)?.classList.add('active');const [h,f]=spaceOnLeft?['left','thumb']:finger(key.code);text=lang==='Hindi'?`${label} — ${h==='left'?'बाएँ':'दाएँ'} हाथ की ${fingerNames[f][0]}`:`${label} — ${h} ${fingerNames[f][1]}`;if(g?.keys?.length>1)text+=' · '+key.code.replace(/^Key|^Digit/,'')+' ('+(gailStep+1)+'/'+g.keys.length+')';if(key.shift){const shift=h==='left'?'ShiftRight':'ShiftLeft';wanted.push(shift);document.querySelector(`.jp-key[data-code="${shift}"]`)?.classList.add('shift-needed');text+=' + '+(h==='left'?'Right':'Left')+' Shift'}}else{text=`${label} — अपने चुने हुए Hindi keyboard से टाइप करें`}}document.getElementById('jpFingerInstruction').textContent=text;positionHands(wanted,repeat);if(announce&&text!==lastGuide){speak(text,lang);lastGuide=text}}
  function render(repeat=false,announce=false){if(!fontReady){showFontGate();return}const pos=lesson.accepted.length;pass.innerHTML=segments.map(({segment,index:i})=>`<span class="${i+segment.length<=pos?'done':i<=pos&&pos<i+segment.length?(wrong?'current wrong':'current'):''}">${esc(segment)}</span>`).join('');const cur=pass.querySelector('.current');if(cur){const r=cur.getBoundingClientRect(),b=pass.getBoundingClientRect();if(r.bottom>b.bottom-18)pass.scrollTop+=r.bottom-b.bottom+35;else if(r.top<b.top+10)pass.scrollTop-=b.top-r.top+20}document.getElementById('guidedStatsV3').textContent=`${stageScore(pos,lesson.text.length)}% complete · ${lesson.errors} errors`;guide(announce,repeat)}
  function finishAttempt(message,at=Date.now()){if(ended)return;ended=true;lesson.endedAt=at;ta.disabled=true;clearInterval(timer);clock.textContent=message;void window.finishGuidedV3(lang,trackId,index)}
  function expired(){if(lesson.start&&Date.now()>=lesson.start+lesson.minutes*60000){finishAttempt('समय पूरा / Time completed',lesson.start+lesson.minutes*60000);return true}return false}
  function startClock(){if(!fontReady||lesson.start||ended)return;lesson.start=Date.now();timer=setInterval(()=>{if(!document.body.contains(ta)){dispose();return}if(expired())return;const left=Math.max(0,Math.ceil((lesson.start+lesson.minutes*60000-Date.now())/1000));clock.textContent=`${String(Math.floor(left/60)).padStart(2,'0')}:${String(left%60).padStart(2,'0')} remaining`},250)}
  function reject(){if(!fontReady||ended||expired())return;startClock();const missed=segments.find(x=>x.index<=lesson.accepted.length&&x.index+x.segment.length>lesson.accepted.length)?.segment;if(missed&&missed.trim())weak.set(missed,(weak.get(missed)||0)+1);lesson.errors++;lesson.attempts++;wrong=true;ta.value=lesson.accepted;focus();render()}
  function commit(value){if(!fontReady||ended||expired())return;const expected=lesson.text,old=lesson.accepted;value=String(value).normalize('NFC');if(value===old){ta.value=old;focus();return}startClock();if(value.length<=old.length||!value.startsWith(old)||!expected.startsWith(value)){reject();return}lesson.attempts+=value.length-old.length;lesson.accepted=value;gailStep=0;ta.value=value;wrong=false;render(true,true);focus();if(value===expected)finishAttempt('पूरा matter सही / Matter completed')}
  function backspace(){if(!fontReady||ended||expired())return;if(gailStep){gailStep--;wrong=false;render(true,true);return}if(wrong){wrong=false;render();return}const prev=graphemes(lesson.accepted,lang).pop();if(prev){lesson.accepted=lesson.accepted.slice(0,prev.index);ta.value=lesson.accepted;render(true,true)}focus()}
  ta.addEventListener('keydown',e=>{
   if(e.key==='Tab')return;if(!fontReady){e.preventDefault();return}if(e.ctrlKey||e.metaKey||e.altKey)return;
   if(e.key==='Backspace'){e.preventDefault();backspace();return}
   if(e.key==='Delete'||e.key.startsWith('Arrow')||['Home','End','PageUp','PageDown'].includes(e.key)){e.preventDefault();return}
   if(ended||expired()){e.preventDefault();return}
   if(!['Shift','CapsLock','Control','Alt','Meta','Process','Unidentified'].includes(e.key))document.getElementById('jpPressedKey').textContent=e.key===' '?'Space':e.key;
   if(gail&&/^(Key[A-Z]|Digit[0-9]|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|Space|Enter)$/.test(e.code)){
    e.preventDefault();startClock();const g=currentGail(),key=g?.keys?.[gailStep];if(!key||key.code!==e.code||key.shift!==e.shiftKey){reject();return}
    gailStep++;if(gailStep===g.keys.length){gailStep=0;commit(lesson.accepted+g.segment)}else{wrong=false;render(true,true)}return
   }
   if(e.key==='Enter'){e.preventDefault();commit(lesson.accepted+'\n');return}
   if(!composing)ta.setSelectionRange(ta.value.length,ta.value.length)
  });
  ta.addEventListener('beforeinput',e=>{if(!fontReady||ended||expired()){e.preventDefault();return}if(e.isComposing||composing||e.inputType==='insertCompositionText'||e.inputType==='insertFromComposition')return;if(e.inputType==='deleteContentBackward'){e.preventDefault();backspace();return}if(e.inputType.startsWith('delete')||e.inputType.startsWith('history')){e.preventDefault();return}if(e.inputType==='insertText'&&e.data){e.preventDefault();document.getElementById('jpPressedKey').textContent=e.data===' '?'Space':e.data;commit(lesson.accepted+e.data)}else if(e.inputType==='insertLineBreak'||e.inputType==='insertParagraph'){e.preventDefault();commit(lesson.accepted+'\n')}else if(e.inputType!=='insertText'){e.preventDefault();reject()}});
  ta.addEventListener('compositionstart',()=>{composing=true});ta.addEventListener('compositionend',()=>{composing=false;commit(ta.value)});ta.addEventListener('input',e=>{if(!composing&&!e.isComposing)commit(ta.value)});
  ['paste','drop','cut'].forEach(name=>ta.addEventListener(name,e=>e.preventDefault()));document.getElementById('jpInlineTyping').addEventListener('click',()=>{focus();guide(true)});
  function reset(){if(lesson.saving)return;clearInterval(timer);lesson.saved=false;lesson.endedAt=0;gailStep=0;document.getElementById('jpSaveLearning').disabled=false;document.getElementById('jpSaveLearning').textContent='Save attempt';const next=document.getElementById('jpNextLearning');if(next)next.disabled=true;lesson.minutes=Number(document.getElementById('jpLearnMinutes').value)||3;lesson.text=expandLesson(targetBase,lesson.minutes).normalize('NFC');lesson.accepted='';lesson.errors=lesson.attempts=lesson.start=0;wrong=composing=ended=false;lastGuide='';ta.value='';ta.disabled=!fontReady;segments=graphemes(lesson.text,lang);clock.textContent=`${String(lesson.minutes).padStart(2,'0')}:00`;clock.title='पहली key से समय शुरू होगा';pass.scrollTop=0;render();focus()}
  lesson.freeze=()=>{ended=true;ta.disabled=true;clearInterval(timer);clock.textContent='Attempt ended / अभ्यास समाप्त'};
  document.getElementById('jpKeyNarration').onchange=e=>{lastGuide='';if(e.target.checked)guide(true);else window.speechSynthesis?.cancel()};document.getElementById('jpRestartLearning').onclick=reset;document.getElementById('jpLearnMinutes').onchange=reset;const shell=document.querySelector('.jp-learn-shell'),workspace=document.querySelector('.jp-learning-workspace');
  const fit=()=>{const viewport=window.visualViewport?.height||innerHeight,top=workspace.getBoundingClientRect().top;workspace.style.setProperty('--jp-work-height',Math.max(340,Math.min(640,viewport-Math.max(0,top)-16))+'px');positionHands(wanted,false,true)};
  const resize=new ResizeObserver(()=>positionHands(wanted,false,true));resize.observe(document.querySelector('.jp-key-surface'));window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);dispose=()=>{clearInterval(timer);resize.disconnect();window.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('resize',fit);window.speechSynthesis?.cancel()};reset();fit();requestAnimationFrame(fit);void loadExactFont();
 };
 window.jpLearningUpgradeStart=window.startGuidedLessonV3;
 // The existing completion function is defined later in index.html; install after it.
 window.addEventListener('DOMContentLoaded',()=>{window.finishGuidedV3=async function(lang,trackId,index){
  const l=S.learning;if(!l||!l.start)return showToast('पहले अभ्यास शुरू करें।');
  if(l.saving||l.saved)return;l.saving=true;
  if(!l.endedAt){l.endedAt=Math.min(Date.now(),l.start+l.minutes*60000);l.freeze?.()}
  const duration=durationSeconds(l.start,l.endedAt,l.minutes);
  const accuracy=100*l.accepted.length/Math.max(1,l.accepted.length+l.errors);
  const score=stageScore(l.accepted.length,l.text.length);
  const save=document.getElementById('jpSaveLearning'),restart=document.getElementById('jpRestartLearning'),minutes=document.getElementById('jpLearnMinutes');for(const el of [save,restart,minutes])if(el)el.disabled=true;
  try{
   await api('/api/learning/attempts',{method:'POST',body:JSON.stringify({lesson_key:l.key,lesson_title:l.title,level:l.level,score,wpm:+((l.accepted.length/5)/(duration/60)).toFixed(1),accuracy:+accuracy.toFixed(1),errors:l.errors,duration})});
   l.saved=true;
   if(S.learning===l&&save?.isConnected){showToast(`Learning history में ${score}% progress save हुई · Accuracy ${accuracy.toFixed(1)}%`);
    const next=document.getElementById('jpNextLearning');if(next)next.disabled=score!==100;
    save.textContent=score===100?'Stage completed ✓':'Attempt saved ✓';
   }
  }catch(e){if(S.learning===l&&save?.isConnected){save.disabled=false;showToast('Progress save नहीं हुई: '+e.message)}}finally{l.saving=false;for(const el of [restart,minutes])if(el?.isConnected)el.disabled=false}

 }});

})();
