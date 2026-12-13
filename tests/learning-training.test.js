'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const g=require('../public/learning-guide.js');
const source=fs.readFileSync(path.join(__dirname,'../public/learning-guide.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const a=html.indexOf('const HINDI_LEARNING_TRACKS=['),b=html.indexOf(' const baseStages=learnerStages;');
const courseSource=html.slice(a,html.indexOf('window.learning=async function',a))+html.slice(b,html.indexOf(' window.learning=async function',b));
const c=vm.createContext({});
vm.runInContext(courseSource+';globalThis.tracks=HINDI_LEARNING_TRACKS;globalThis.stages=learnerStages;',c);
test('All 216 stages preserve unique lesson IDs and guide coverage at every duration',()=>{
 const ids=new Set();
 for(const [lang,t] of [['English',{id:'qwerty'}],...c.tracks.map(t=>['Hindi',t])]){
  const stages=c.stages(lang,t);assert.equal(stages.length,18);
  for(const l of stages){
   assert.ok(!ids.has(l.key));ids.add(l.key);
   for(const minutes of [3,5,10]){
    const text=g.expandLesson(l,minutes).normalize('NFC');
    const min=minutes*(l.level==='Basic'?150:l.level==='Intermediate'?180:l.level==='Advanced'?225:250);
    assert.ok(text.length>=min,l.key+' '+minutes+'m: matter too short');
    assert.ok(text.length<min+l.text.trim().length+2,l.key+' '+minutes+'m: excess repeats');
    if(t.id==='remington-gail'){
     for(const {segment} of g.graphemes(text,lang))assert.ok(g.gailKeys(segment)?.every(Boolean),l.key+' '+segment);
    }else{
     for(let pos=0;pos<text.length;pos++)assert.ok(g.nextKey(text,pos,lang,t.id),l.key+' '+text[pos]);
    }
   }
  }
 }
 assert.equal(ids.size,216);
});
test('GAIL sequences: pre-base i matra, reph, rakar, vowel combinations, half forms and shifted keys',()=>{
 const key=(code,shift=false)=>({code,shift});
 assert.deepEqual(g.gailKeys('कि'),[key('KeyF'),key('KeyD')]);
 assert.deepEqual(g.gailKeys('र्क'),[key('KeyD'),key('KeyZ',true)]);
 assert.deepEqual(g.gailKeys('क्र'),[key('KeyD'),key('KeyZ')]);
 assert.deepEqual(g.gailKeys('आ'),[key('KeyV'),key('KeyK')]);
 assert.deepEqual(g.gailKeys('ऐ'),[key('Comma'),key('KeyS')]);
 assert.deepEqual(g.gailKeys('को'),[key('KeyD'),key('KeyK'),key('KeyS')]);
 assert.deepEqual(g.gailKeys('भ'),[key('KeyH',true),key('KeyK')]);
 assert.deepEqual(g.gailKeys('ख्'),[key('BracketLeft')]);
 assert.deepEqual(g.gailKeys('।'),[key('Digit1',true)]);
 assert.deepEqual(g.gailKeys(' ि'),[key('Space'),key('KeyF')]);
});
test('InScript uses the same mapping for ए on all stages and number-row macros',()=>{
 assert.equal(g.nextKey('ए',0,'Hindi','inscript').code,'KeyS');
 assert.equal(g.nextKey('ए',0,'Hindi','inscript').shift,true);
 assert.equal(g.nextKey('ज्ञ',0,'Hindi','inscript').code,'Digit5');
 assert.equal(g.nextKey('ज्ञ',0,'Hindi','inscript').shift,true);
});
test('Beginner drills have enough matter at 3, 5 and 10 minutes; legacy and Enter are preserved',()=>{
 for(const [lang,t] of [['English',{id:'qwerty'}],...c.tracks.map(t=>['Hindi',t])]){
  const stages=c.stages(lang,t);
  const sizes=[3,5,10].map(n=>g.expandLesson(stages[0],n).length);
  assert.ok(sizes[0]>=450&&sizes[1]>=750&&sizes[2]>=1500);
  assert.ok(sizes[0]<sizes[1]&&sizes[1]<sizes[2]);
  assert.ok(stages[12].text.includes('\n'));
  if(/^(krutidev|devlys|chanakya)/.test(t.id))for(const l of stages)assert.match(l.text,/^[\x20-\x7e\n]+$/);
 }
 assert.equal(g.ascii('\n').code,'Enter');
 assert.equal(g.stageScore(999,1000),99);
 assert.equal(g.stageScore(1000,1000),100);
 assert.equal(g.durationSeconds(1000,181000,3),180);
 assert.equal(g.durationSeconds(1000,999000,3),180);
});
function fixture({lang='English',track='qwerty',matter='ab',fail=false}={}){
 let now=1_000_000,tick,ready;
 const elements=new Map(),posts=[],spoken=[];
 function element(id){
  if(!elements.has(id))elements.set(id,{value:id==='jpLearnMinutes'?'3':'',checked:true,disabled:false,isConnected:true,
   style:{setProperty(){}},events:{},addEventListener(name,fn){this.events[name]=fn},focus(){},setSelectionRange(){},
   getBoundingClientRect(){return {top:0,bottom:200,width:0}},querySelector(){return null},before(){},classList:{add(){},remove(){}}});
  return elements.get(id);
 }
 const speech={cancel(){},getVoices(){return []},speak(u){spoken.push(u.text)}};
 const ctx=vm.createContext({
  window:{speechSynthesis:speech,addEventListener(name,fn){if(name==='DOMContentLoaded')ready=fn},removeEventListener(){}},
  document:{getElementById:element,querySelector:element,querySelectorAll(){return []},createElement:element,body:{contains(){return true}}},
  speechSynthesis:speech,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},
  Date:class extends Date{static now(){return now}},S:{user:{id:1}},
  HINDI_LEARNING_TRACKS:[{id:'remington-gail',name:'GAIL',layout:'GAIL'}],
  learnerStages:()=>[{key:'v3-test-03',title:'Home Row',level:'Basic',text:matter,instruction:'test'},{key:'v3-test-04',title:'Next',level:'Basic',text:'b'}],
  esc:x=>String(x),setApp(){elements.clear()},showToast(){},
  async api(url,opts){posts.push({url,...JSON.parse(opts.body)});if(fail){fail=false;throw Error('test failure')}},
  setInterval(fn){tick=fn;return 1},clearInterval(){tick=null},ResizeObserver:class{observe(){}disconnect(){}},
  requestAnimationFrame(){},innerHeight:800
 });
 vm.runInContext(source,ctx);ready();ctx.window.startGuidedLessonV3(lang,track,0);
 // Fake existing markup's disabled attribute.
 element('jpNextLearning').disabled=true;
 const ta=element('guidedTypingV3');
 const send=(name,props)=>ta.events[name]({preventDefault(){},...props});
 return {ctx,posts,spoken,ta,element,send,advance(ms){now+=ms;tick?.()},type(ch){send('beforeinput',{inputType:'insertText',data:ch})},
  press(code,key,shiftKey=false){send('keydown',{code,key,shiftKey})}};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('Timer expiry saves partial attempt once, freezes duration and does not unlock next stage',async()=>{
 const f=fixture();f.type('a');f.advance(190000);await flush();
 assert.equal(f.posts.length,1);assert.equal(f.posts[0].duration,180);assert.equal(f.posts[0].score,g.stageScore(1,f.ctx.S.learning.text.length));
 assert.equal(f.ta.disabled,true);assert.equal(f.element('jpNextLearning').disabled,true);
 await f.ctx.window.finishGuidedV3('English','qwerty',0);assert.equal(f.posts.length,1);
});
test('Completing matter saves once, unlocks next only after success, and voice announces new key',async()=>{
 const f=fixture();f.type('a');assert.ok(f.spoken.some(x=>x.includes('b')));
 f.advance(1000);for(const ch of f.ctx.S.learning.text.slice(1))f.type(ch);await flush();
 assert.equal(f.posts.length,1);assert.equal(f.posts[0].score,100);
 assert.equal(f.element('jpNextLearning').disabled,false);assert.equal(f.ta.disabled,true);
});
test('Save failure can be retried without extending the measured time',async()=>{
 const f=fixture({fail:true});f.type('a');f.advance(180000);await flush();
 assert.equal(f.element('jpSaveLearning').disabled,false);
 f.advance(60000);await f.ctx.window.finishGuidedV3('English','qwerty',0);
 assert.equal(f.posts.length,2);assert.equal(f.posts[1].duration,180);
});
test('GAIL guides and accepts each physical key in the correct sequence',async()=>{
 const f=fixture({lang:'Hindi',track:'remington-gail',matter:'कि'});
 f.press('KeyD','d');assert.equal(f.ctx.S.learning.errors,1);
 f.press('KeyF','f');assert.equal(f.ctx.S.learning.accepted,'');
 f.press('KeyD','d');assert.equal(f.ctx.S.learning.accepted,'कि');
 for(const {segment} of g.graphemes(f.ctx.S.learning.text.slice('कि'.length),'Hindi'))for(const key of g.gailKeys(segment))f.press(key.code,key.code,key.shift);
 await flush();assert.equal(f.posts[0].score,100);
});
test('Enter and Backspace operate inside Learning without changing exam typing',async()=>{
 const f=fixture({matter:'ab\nc'});f.type('a');f.type('b');
 f.press('Backspace','Backspace');assert.equal(f.ctx.S.learning.accepted,'a');
 f.type('b');f.press('Enter','Enter');f.type('c');
 for(const ch of f.ctx.S.learning.text.slice(4))ch==='\n'?f.press('Enter','Enter'):f.type(ch);
 await flush();
 assert.equal(f.posts[0].score,100);
});
