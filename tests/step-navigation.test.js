'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const {StepHistory,learningCourse}=require('../public/step-navigation.js');
const root={section:'exams',kind:'root'}, main={section:'exams',kind:'main',key:'UP'}, sub={section:'exams',kind:'sub',key:'Allahabad'}, picker={section:'exams',kind:'picker',key:9};
test('Back and Forward move exactly one step',()=>{
 const h=new StepHistory();[root,main,sub,picker].forEach(s=>h.record(s));
 assert.equal(h.target(-1),sub);assert.equal(h.target(1),null);
 assert.ok(h.move(-1,sub));assert.equal(h.target(-1),main);assert.equal(h.target(1),picker);
 assert.ok(h.move(1,picker));assert.equal(h.target(2),null);
});
test('New folder after Back truncates forward history; filters do not add steps',()=>{
 const h=new StepHistory();[root,main,sub].forEach(s=>h.record(s));h.move(-1,main);
 h.record({...main,search:'x'});assert.equal(h.entries.length,3);assert.equal(h.target(1),sub);
 h.record({...sub,key:'SSC'});assert.equal(h.target(1),null);assert.equal(h.target(-1).key,'UP');
});
test('Denied or wrong destination does not advance cursor; section changes reset',()=>{
 const h=new StepHistory();[root,main,sub].forEach(s=>h.record(s));assert.equal(h.move(-1,null),false);assert.equal(h.current(),sub);
 h.record({section:'practice',kind:'root'});assert.equal(h.target(-1),null);
});
const chrome=process.env.CHROMIUM_BIN||'/usr/lib/chromium/chromium';
test('Browser fixture: exam steps, legacy Back, search retention, practice steps and timer exclusion',{skip:!fs.existsSync(chrome)},()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jp-nav-'));
 try{
  fs.copyFileSync(path.join(__dirname,'../public/step-navigation.js'),path.join(dir,'step-navigation.js'));
  fs.copyFileSync(path.join(__dirname,'../public/step-navigation.css'),path.join(dir,'step-navigation.css'));
  fs.writeFileSync(path.join(dir,'fixture.html'),String.raw`<!doctype html><link rel="stylesheet" href="step-navigation.css"><main id="app"></main><output id="out">NOT RUN</output><script>
  const S={}; const app=document.getElementById('app'); const $=id=>document.getElementById(id);
  function exams(){window.JP_ACTIVE_ROUTE='exams';app.innerHTML='<div class="page-title"><h1>Typing Exams</h1></div><input id="examSearch"><div id="examGrid"><button onclick="openStrictMainFolder(\'UP\')">UP</button></div>';}
  function openStrictMainFolder(k){sessionStorage.setItem('jp_exam_main_folder',k);sessionStorage.removeItem('jp_exam_sub_folder');app.innerHTML='<div class="picker-hero"><small>Main Exam Folder</small></div><button onclick="openExamFolder(\'AHC\')">AHC</button><button onclick="exams()">← Main Folders</button>';}
  function openExamFolder(k){sessionStorage.setItem('jp_exam_sub_folder',k);window.EXAM_FOLDER_LANG='All';renderExamFolderContents();}
  function renderExamFolderContents(){app.innerHTML='<div class="picker-hero"><small>Exam Folder</small></div><button onclick="openExamPassages(9)">Passages</button><button onclick="exams()">← All Exam Folders</button>';}
  function openExamPassages(k){S.exam={id:k};renderPassagePicker();}
  function renderPassagePicker(){app.innerHTML='<div class="picker-hero"><h1>Passages</h1></div><input id="pickerSearch"><button onclick="prepareSelectedPassage(12)">Select</button>';}
  function prepareSelectedPassage(k){S.mode='exam';S.passage={id:k};app.innerHTML='<div class="exam-precheck"><h1>Instructions</h1><button onclick="openExamPassages(9)">Start</button><button onclick="openPassagePicker()">← Back</button></div>';}
  function openPassagePicker(){openExamPassages(S.exam.id);}
  function practice(){window.JP_ACTIVE_ROUTE='practice';app.innerHTML='<div class="page-title"><h1>Practice</h1></div><button onclick="openPracticeFolder(\'English\')">English</button><div id="practiceFolder"></div>';}
  function openPracticeFolder(lang){S.practiceFolder=lang;sessionStorage.setItem('jp_practice_folder',lang);$('practiceFolder').innerHTML='<div class="toolbar"><button onclick="practice()">← Back</button><b>Practice</b></div><div id="pp"></div>';}
  function learning(){window.JP_ACTIVE_ROUTE='learning';app.innerHTML='<div class="page-title"><h1>Learning</h1></div><button onclick="openLearningFolderV3(\'English\')">English</button><button onclick="openLearningFolderV3(\'Hindi\')">Hindi</button><div id="learningFolder"></div>';}
  function openLearningFolderV3(lang){if(lang==='English')return renderLearningCourseV3('English','qwerty');$('learningFolder').innerHTML='<div class="toolbar"><button onclick="learning()">← Back</button></div><button onclick="renderLearningCourseV3(\'Hindi\',\'inscript\')">InScript</button>';}
  function renderLearningCourseV3(lang,track){$('learningFolder').innerHTML='<div class="toolbar"><button onclick="'+(lang==='Hindi'?"openLearningFolderV3('Hindi')":"learning()")+'">← Back</button></div><div class="learn-stage-list"><button onclick="startGuidedLessonV3(\''+lang+'\',\''+track+'\',0)">Start Guided Lesson</button></div>';}
  function startGuidedLessonV3(){app.innerHTML='<textarea id="guidedTypingV3"></textarea>';}
  location.hash='exams';exams();
  </script><script src="step-navigation.js"></script><script>
  const tick=()=>new Promise(r=>setTimeout(r,40));const check=(c,m)=>{if(!c)throw Error(m)};
  const click=async(sel)=>{document.querySelector(sel).click();await tick()};
  (async()=>{await tick();check(document.querySelector('.page-title').nextElementSibling.id==='jp-step-navigation','root heading placement');$('examSearch').value='ALL';check(getComputedStyle($('examSearch')).borderTopWidth==='2px','highlight');
    await click('#examGrid button');check(document.querySelector('.picker-hero').nextElementSibling.id==='jp-step-navigation','folder heading placement');await click('button[onclick^="openExamFolder"]');
    await click('button.jp-step-legacy-back');check(app.textContent.includes('Main Exam Folder'),'legacy one step');
    await click('[data-step="-1"]');check($('examSearch').value==='ALL','saved search');
    await click('[data-step="1"]');await click('[data-step="1"]');await click('button[onclick^="openExamPassages"]');
    await click('button[onclick^="prepareSelectedPassage"]');check(!!app.querySelector('.exam-precheck'),'instructions');check(document.querySelector('.exam-precheck h1').nextElementSibling.id==='jp-step-navigation','instruction heading placement');
    await click('[data-step="-1"]');check(!!$('pickerSearch'),'picker back');await click('[data-step="1"]');check(!!app.querySelector('.exam-precheck'),'instructions forward');
    app.innerHTML='<textarea id="typing"></textarea>';await tick();check(!$('jp-step-navigation'),'no timing controls');
    location.hash='practice';practice();await tick();await click('button[onclick^="openPracticeFolder"]');check(!!$('pp'),'practice folder');check($('practiceFolder').querySelector('.toolbar #jp-step-navigation'),'practice inline placement');check(getComputedStyle($('practiceFolder').querySelector('.jp-step-duplicate-back')).display==='none','duplicate practice Back hidden');
    await click('[data-step="-1"]');check(!$('pp'),'practice root');await click('[data-step="1"]');check(!!$('pp'),'practice forward');
    location.hash='learning';learning();await tick();await click('button[onclick="openLearningFolderV3(\'Hindi\')"]');
    check($('learningFolder').querySelector('.toolbar #jp-step-navigation'),'learning inline placement');await click('button[onclick^="renderLearningCourseV3"]');
    check(!!app.querySelector('.learn-stage-list'),'Hindi course');check(getComputedStyle($('learningFolder').querySelector('.jp-step-duplicate-back')).display==='none','duplicate learning Back hidden');
    await click('[data-step="-1"]');check(!!$('learningFolder').querySelector('button[onclick^="renderLearningCourseV3"]'),'back to Hindi layouts');
    await click('[data-step="-1"]');check(!$('learningFolder').children.length,'back to languages');await click('[data-step="1"]');await click('[data-step="1"]');check(!!app.querySelector('.learn-stage-list'),'forward to course');
    await click('button[onclick^="startGuidedLessonV3"]');check(!$('jp-step-navigation'),'no controls during guided drill');
    location.hash='live';window.JP_ACTIVE_ROUTE='live';app.innerHTML='<div class="live-test-banner">Live</div>';await tick();check(!$('jp-step-navigation'),'live unchanged');
    $('out').textContent='PASS';
  })().catch(e=>$('out').textContent='FAIL: '+e.message);
  </script>`);
  const run=spawnSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--user-data-dir='+path.join(dir,'profile'),'--virtual-time-budget=3500','--dump-dom','file://'+path.join(dir,'fixture.html')],{encoding:'utf8',timeout:20000});
  assert.match(run.stdout||'',/<output id="out">PASS<\/output>/, (run.stdout||'').match(/<output[^>]*>[^<]*/)?.[0]||run.stderr);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('Decorated search and navigation have hover, focus, disabled and reduced-motion styles',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../public/step-navigation.css'),'utf8');
 assert.match(css,/#app #examSearch:hover/);
 assert.match(css,/button:not\(:disabled\):hover/);
 assert.match(css,/button\[data-step="1"\]/);
 assert.match(css,/button:focus-visible/);
 assert.match(css,/button:disabled/);
 assert.match(css,/prefers-reduced-motion: reduce/);
 assert.doesNotMatch(css,/#typing|\.typed-correct|\.typed-wrong/);
});

test('Navigation is centered next to the section heading, with a safe fallback',()=>{
 const js=fs.readFileSync(path.join(__dirname,'../public/step-navigation.js'),'utf8');
 const css=fs.readFileSync(path.join(__dirname,'../public/step-navigation.css'),'utf8');
 assert.match(js,/anchor\.nextElementSibling !== bar/);
 assert.match(js,/anchor\.after\(bar\)/);
 assert.match(css,/width: fit-content; max-width: 100%/);
 assert.match(css,/margin: 10px auto 18px/);
});

test('Learning course identity is extracted from the existing guided lesson controls',()=>{
 assert.deepEqual(learningCourse("startGuidedLessonV3('English','qwerty',0)"),{lang:'English',track:'qwerty',key:'English:qwerty'});
 assert.deepEqual(learningCourse("startGuidedLessonV3('Hindi','krutidev010',4)"),{lang:'Hindi',track:'krutidev010',key:'Hindi:krutidev010'});
 assert.equal(learningCourse('unknown()'),null);
 const h=new StepHistory(),root={section:'learning',kind:'root'},tracks={section:'learning',kind:'tracks',key:'Hindi'},course={section:'learning',kind:'course',key:'Hindi:inscript'};
 [root,tracks,course].forEach(s=>h.record(s));assert.ok(h.move(-1,tracks));assert.ok(h.move(-1,root));assert.ok(h.move(1,tracks));assert.ok(h.move(1,course));
});
test('Practice and learning show a single pair; live remains excluded',()=>{
 const js=fs.readFileSync(path.join(__dirname,'../public/step-navigation.js'),'utf8');
 const css=fs.readFileSync(path.join(__dirname,'../public/step-navigation.css'),'utf8');
 assert.match(js,/originalBack.before\(bar\)/);
 assert.match(css,/button.jp-step-duplicate-back \{ display: none !important/);
 assert.match(js,/!\['exams', 'practice', 'learning'\].includes/);
});

test('Live list hides repeated schedule copy, but not countdown or live timer controls',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../public/step-navigation.css'),'utf8');
 const js=fs.readFileSync(path.join(__dirname,'../public/step-navigation.js'),'utf8');
 assert.match(css,/\.live-test-banner:has\(> button\[onclick="location\.hash='#live-history'"\]\) \+ \.live-schedule-note/);
 assert.doesNotMatch(css,/#liveRoomClock|#liveRoomKeyboard|\.live-countdown|\.live-table/);
 assert.doesNotMatch(js,/One step at a time/);
});
test('Only the two Practice language choice cards get wide equal columns',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../public/step-navigation.css'),'utf8');
 assert.match(css,/#app \.page > \.jp-practice-choice-grid\s*\{\s*display: grid !important;\s*grid-template-columns: repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/#app \.page > \.jp-practice-choice-grid > button\.exam-card\s*\{\s*width: 100% !important/);
 assert.match(css,/@media \(max-width: 520px\) \{\s*#app \.page > \.jp-practice-choice-grid \{ grid-template-columns: minmax\(0,1fr\)/);
});

test('Exam directory standalone search is centered without changing multi-control toolbars',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../public/step-navigation.css'),'utf8');
 assert.match(css,/#app \.exam-searchbar:has\(> \.exam-searchbox:only-child #examSearch\)\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\)[^}]*justify-items: center/);
 assert.match(css,/#app \.exam-searchbar > \.exam-searchbox:only-child:has\(#examSearch\)\s*\{[^}]*width: min\(100%, 820px\)[^}]*margin-inline: auto/);
});
