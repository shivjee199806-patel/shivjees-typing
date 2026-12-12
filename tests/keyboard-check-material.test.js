'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const start=html.indexOf('function keyboardCheckMaterial(language){');
const end=html.indexOf('function renderPrePractice(){',start);
const c=vm.createContext({});
vm.runInContext(html.slice(start,end),c);
test('English keyboard check covers all 95 printable ASCII characters',()=>{
 const {lang,passage}=c.keyboardCheckMaterial('English');
 assert.equal(lang,'en');
 for(let i=32;i<127;i++)assert.ok(passage.includes(String.fromCharCode(i)),'Missing '+String.fromCharCode(i));
 assert.ok(passage.includes('\n\n'));
});
test('Hindi keyboard check covers common Hindi vowels, consonants, matras and digits',()=>{
 const {lang,passage}=c.keyboardCheckMaterial('Hindi');
 assert.equal(lang,'hi');
 const normalized=passage.normalize('NFD');
 for(const char of 'अआइईउऊऋएऐओऔकखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहािीुूृेैोौंँः्ॉ़0123456789'){
  assert.ok(normalized.includes(char),'Missing '+char);
 }
 assert.ok(!/[“”‘’—]/.test(passage),'Avoid typographic punctuation that can be unavailable in keyboard layouts');
 assert.ok(passage.includes('\n\n'));
});
