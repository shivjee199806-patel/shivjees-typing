/* Free Practice only: same matter selection and scoring on client and server. */
(function(root){
'use strict';
const align=typeof module==='object'&&module.exports?require('./hindi-word-metrics').align:root.JPHindiWords.align;
const VERSION=1, MAX_WORDS=5000;
function minutes(value){const n=Number(value);return [2,3,5].includes(n)?n:5}
function defaultWords(language,selectedMinutes){return (String(language).toLowerCase()==='hindi'?36:45)*minutes(selectedMinutes)}
function validWordLimit(value){return (typeof value==='number'||typeof value==='string'&&value.trim()!=='')&&Number.isInteger(Number(value))&&Number(value)>=1&&Number(value)<=MAX_WORDS}
function wordCount(text){return (String(text||'').match(/\S+/g)||[]).length}
function trim(text,limit){
 const raw=String(text||'').trim(),words=Array.from(raw.matchAll(/\S+/g));
 if(words.length<=limit)return raw;
 const last=words[limit-1];return raw.slice(0,last.index+last[0].length);
}
function stats(original,typed){
 const a=align(original,typed);
 let end=a.ops.length;
 while(end>0&&a.ops[end-1].type==='delete')end--;
 let correct=0,substitutions=0,extra=0,omissions=0;
 for(const op of a.ops.slice(0,end)){
  if(op.type==='match')correct++;
  else if(op.type==='sub')substitutions++;
  else if(op.type==='insert')extra++;
  else if(op.type==='delete')omissions++;
 }
 const wrong=substitutions+extra,attempted=correct+wrong+omissions,remaining=a.ops.length-end;
 return {given:a.o.length,typed:a.t.length,typed_words:a.t.length,correct,full:wrong,half:0,wrong,extra,substitutions,omissions,remaining,attempted,
  extraSpaces:Math.max(0,(String(typed||'').match(/ {2,}/g)||[]).reduce((n,x)=>n+x.length-1,0)),
  accuracy:attempted?100*correct/attempted:0,completion:a.o.length?100*(a.o.length-remaining)/a.o.length:0,ops:a.ops.slice(0,end)};
}
function metrics(original,typed,charStats,elapsedSeconds,standard){
 const words=stats(original,typed),mins=Math.max(1,Math.round(Number(elapsedSeconds)||1))/60;
 const units=Array.from(String(typed||'')).length,good=Number(charStats.good||0),wrong=Number(charStats.wrong||0);
 const numerator=standard?good:words.correct,denominator=standard?good+wrong:words.attempted;
 const typedCount=standard?units/5:words.typed,correctCount=standard?good/5:words.correct;
 return {...words,numerator,denominator,typedCount,correctCount,accuracy:denominator?100*numerator/denominator:0,gross:typedCount/mins,net:Math.min(typedCount,correctCount)/mins};
}
const api={VERSION,MAX_WORDS,minutes,defaultWords,validWordLimit,wordCount,trim,stats,metrics};
if(typeof module==='object'&&module.exports)module.exports=api;else root.JPPracticeMetrics=api;
})(typeof globalThis!=='undefined'?globalThis:this);
