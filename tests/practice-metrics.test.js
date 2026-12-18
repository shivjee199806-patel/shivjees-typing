'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const p=require('../public/practice-metrics');
const server=fs.readFileSync(require.resolve('../server.js'),'utf8');
const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
const trimServer=new Function('jpPractice',server.slice(server.indexOf('function trimPracticePassageContent('),server.indexOf('function practiceSavedResultForReview('))+';return trimPracticePassageContent')(p);
const charAlign=new Function(server.slice(server.indexOf('function textUnits('),server.indexOf('function wordErrorMetrics('))+';return resyncMetrics')();
const data={English:['people','learn','typing','through','regular','practice'],Hindi:['लोग','नियमित','अभ्यास','से','टंकण','सीखते']};
const source=lang=>Array(100).fill(data[lang].join(' ')).join(' ');
for(const lang of Object.keys(data)){
 for(const minutes of [2,3,5]){
  test(lang+' '+minutes+' min: identical default/custom client and server snapshots',()=>{
   const wanted=(lang==='English'?45:36)*minutes;
   assert.equal(p.defaultWords(lang,minutes),wanted);
   for(const count of [wanted,17,wanted+25]){
    const shown=p.trim(source(lang),count);
    assert.equal(p.wordCount(shown),count);
    assert.equal(trimServer(source(lang),lang,minutes,count),shown);
    const typed=shown.split(/\s+/).slice(0,16).join(' '),m=p.metrics(shown,typed,charAlign(shown,typed),minutes*60,false);
    assert.equal(m.accuracy,100);
    assert.equal(m.remaining,count-16);
    assert.equal(m.omissions,0);
    assert.equal(m.gross,16/minutes);
    assert.equal(m.net,m.gross);
   }
   assert.equal(trimServer(source(lang),lang,minutes),p.trim(source(lang),wanted));
  });
 }
}
test('5 wrong words out of 70 typed -> 92.86%, no tail penalty',()=>{
 const original=Array.from({length:90},(_,i)=>'word'+i).join(' ');
 const typed=original.split(' ').slice(0,70).map((w,i)=>[1,12,26,38,56].includes(i)?'mistake'+i:w).join(' ');
 const m=p.metrics(original,typed,charAlign(original,typed),120,false);
 assert.equal(m.correct,65);assert.equal(m.wrong,5);assert.equal(m.remaining,20);
 assert.equal(m.accuracy.toFixed(2),'92.86');assert.equal(m.gross,35);assert.equal(m.net,32.5);
});
test('skipped interior word is penalized, untouched tail is not, extra word penalized',()=>{
 const s=p.stats('one two three four five six seven','one three four extra five');
 assert.equal(s.correct,4);assert.equal(s.omissions,1);assert.equal(s.extra,1);assert.equal(s.remaining,2);assert.equal(s.attempted,6);assert.equal(s.accuracy,400/6);
});
test('Hindi interior omission, typo and remaining words',()=>{
 const s=p.stats('पहला दूसरा तीसरा चौथा पाँचवाँ छठा सातवाँ','पहला तीसरा चौथा पाचवाँ');
 assert.equal(s.correct,3);assert.equal(s.omissions,1);assert.equal(s.wrong,1);assert.equal(s.remaining,2);assert.equal(s.accuracy,60);
});
test('character mode counts attempted characters including internal error; no untouched tail penalty',()=>{
 const o='alpha beta gamma',t='alpha beta';
 const m=p.metrics(o,t,charAlign(o,t),120,true);
 assert.equal(m.accuracy,100);assert.equal(m.gross,1);assert.equal(m.net,1);
 const wrong=p.metrics(o,'alxha beta',charAlign(o,'alxha beta'),120,true);
 assert.equal(wrong.accuracy,90);
});
test('invalid manual count rejected, empty attempt safe, short passage handled',()=>{
 for(const v of [0,-1,2.5,5001,'',null,true,' ',Infinity,'abc'])assert.equal(p.validWordLimit(v),false);
 for(const v of [1,5000,'90'])assert.equal(p.validWordLimit(v),true);
 const m=p.metrics('one two','',{good:0,wrong:0},120,false);
 assert.equal(m.accuracy,0);assert.equal(m.remaining,2);assert.equal(m.net,0);
 assert.equal(p.trim('one two',5000),'one two');
});
test('new results version gated; no historical UPDATE; exact selected minutes and words submitted',()=>{
 assert.match(server,/ADD COLUMN practice_scoring_version INTEGER/);
 assert.doesNotMatch(server,/UPDATE results[^;]*practice_scoring_version/);
 assert.match(server,/e\?null:jpPractice.VERSION/);
 assert.match(server,/scheduledMinutes=e\?scheduledMatterMinutes:practiceMinutes/);
 assert.match(server,/!e\?jpPractice.metrics/);
 assert.match(html,/practice_word_limit:S.mode==='practice'\?S.practiceWordLimit:undefined/);
 assert.match(html,/x.mode==='practice'&&Number\(x.practice_scoring_version\)===JPPracticeMetrics.VERSION/);
 assert.equal((html.match(/window.loadPractice=async function/g)||[]).length,0);
});
test('all inline browser scripts parse',()=>{
 for(const [,attrs,script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(/\bsrc\s*=|type=["']application\//i.test(attrs))continue;
  assert.doesNotThrow(()=>new vm.Script(script));
 }
});
test('actual submission handler saves manual matter, elapsed and scheduled seconds separately, new version only',()=>{
 const route=server.slice(server.indexOf("app.post('/api/results',auth,"),server.indexOf('// Official recruitment defaults are applied once'));
 const helpers=server.slice(server.indexOf('function textUnits('),server.indexOf('// UPPRPB ministerial typing evaluator.'));
 for (const lang of ['English','Hindi']){
  for(const selected of [2,3,5]){
   let saved,handler;const passage={id:42,active:1,language:lang,content:source(lang),title:'Test fixture',result_count_mode:'word'};
   const db={prepare(query){
    if(query.startsWith('SELECT id,exam_id,title'))return {get:()=>passage};
    if(query.startsWith('INSERT INTO results('))return {run(...args){const columns=query.match(/INSERT INTO results\(([^)]+)/)[1].split(',');assert.equal(columns.length,args.length);saved=Object.fromEntries(columns.map((key,i)=>[key,args[i]]));return {lastInsertRowid:1}}};
    throw Error('Unexpected mock DB query: '+query);
   }};
   const context={db,jpPractice:p,jpHindiWords:require('../public/hindi-word-metrics'),auth:()=>{},app:{post(url,middleware,cb){handler=cb}},practiceAccessState:()=>({can_start:true})};
   vm.runInNewContext(server.slice(server.indexOf('function trimPracticePassageContent('),server.indexOf('function practiceSavedResultForReview('))+helpers+route,context);
   const limit=80,shown=p.trim(passage.content,limit),typed=shown.split(/\s+/).slice(0,20).join(' '),body={passage_id:42,scheduled_minutes:selected,practice_word_limit:limit,duration:61,typed_text:typed};
   let output;
   const response={status(code){throw Error('unexpected HTTP '+code)},json(value){output=value;return value}};
   handler({user:{id:7},body},response);
   assert.equal(saved.original_text,shown);
   assert.equal(saved.typed_text,typed);
   assert.equal(saved.scheduled_seconds,selected*60);
   assert.equal(saved.duration,61);
   assert.equal(saved.accuracy,100);
   assert.equal(saved.practice_scoring_version,p.VERSION);
   assert.equal(output.metrics.accuracy,100);
   assert.equal(output.metrics.omissions,0);
   assert.equal(output.metrics.total_passage_words,limit);
   assert.equal(output.metrics.original_text,shown);
   const old= saved; let errorCode;
   handler({user:{id:7},body:{...body,practice_word_limit:1000}}, {status(code){errorCode=code;return this},json(v){return v}});
   assert.equal(errorCode,400);assert.equal(saved,old);
  }
 }
});
test('Practice toolbar default, manual selection, reset and passage filter (DOM fixture)',async()=>{
 const controls={practiceFolder:{},pmins:{value:''},pdiff:{value:''},pwords:{value:''},practiceDefaultWords:{},pp:{}};
 const storage=new Map();
 const sessionStorage={getItem:key=>storage.get(key)||null,setItem:(key,val)=>storage.set(key,String(val)),removeItem:key=>storage.delete(key)};
 const s={};const messages=[];
 const context={S:s,JPPracticeMetrics:p,document:{getElementById:id=>controls[id]},pmins:controls.pmins,pdiff:controls.pdiff,sessionStorage,esc:x=>String(x??''),api:async()=>[
  {id:1,language:s.practiceFolder,title:'Short passage',content:p.trim(source(s.practiceFolder),50)},
  {id:2,language:s.practiceFolder,title:'Long passage',content:source(s.practiceFolder)}
 ],showToast:v=>messages.push(v)};
 vm.createContext(context);
 vm.runInContext(html.slice(html.indexOf('function openPracticeFolder(lang)'),html.indexOf('async function startPractice(id)')),context);
 const sync=()=>new Promise(r=>setImmediate(r));
 context.openPracticeFolder('English');await sync();
 assert.equal(Number(controls.pwords.value),225);
 assert.match(controls.pp.innerHTML,/Long passage/);assert.doesNotMatch(controls.pp.innerHTML,/Short passage/);
 controls.pmins.value='120';controls.pmins.onchange();await sync();
 assert.equal(Number(controls.pwords.value),90);
 controls.pwords.value='40';controls.pwords.onchange();await sync();
 assert.match(controls.pp.innerHTML,/Short passage/);
 assert.equal(context.selectedPracticeWordLimit(),40);
 controls.practiceDefaultWords.onclick();await sync();
 assert.equal(Number(controls.pwords.value),90);assert.doesNotMatch(controls.pp.innerHTML,/Short passage/);
 controls.pwords.value='0';controls.pwords.onchange();await sync();
 assert.match(controls.pp.innerHTML,/Enter a whole word count/);
 context.openPracticeFolder('Hindi');await sync();
 assert.equal(Number(controls.pwords.value),72);
 assert.deepEqual(messages,[]);
});
