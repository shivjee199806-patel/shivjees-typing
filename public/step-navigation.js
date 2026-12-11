/* Browse-only navigation. The existing exam access checks and typing flow remain authoritative. */
(function () {
  'use strict';
  function same(a, b) {
    return !!a && !!b && a.section === b.section && a.kind === b.kind && String(a.key || '') === String(b.key || '');
  }
  class StepHistory {
    constructor() { this.reset(); }
    reset() { this.entries = []; this.index = -1; }
    current() { return this.entries[this.index]; }
    record(stage) {
      if (!stage) return;
      if (this.current()?.section !== stage.section) this.reset();
      if (same(this.current(), stage)) { this.entries[this.index] = stage; return; }
      this.entries.splice(this.index + 1);
      this.entries.push(stage);
      this.index = this.entries.length - 1;
    }
    target(delta) { return Math.abs(delta) === 1 && this.entries[this.index + delta] || null; }
    move(delta, actual) {
      if (!same(this.target(delta), actual)) return false;
      this.index += delta;
      this.entries[this.index] = actual;
      return true;
    }
  }
  // Read the existing course button rather than recreating course or access logic.
  function learningCourse(action) {
    const match = String(action || '').match(/^startGuidedLessonV3\(['"](English|Hindi)['"]\s*,\s*['"]([a-z0-9-]+)['"]\s*,\s*\d+\)/);
    return match ? {lang:match[1],track:match[2],key:match[1]+':'+match[2]} : null;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { StepHistory, same, learningCourse }; return; }

  const history = new StepHistory();
  const get = id => document.getElementById(id);
  const value = id => get(id)?.value;
  const expanded = id => get(id)?.getAttribute('aria-expanded') === 'true';
  const key = name => sessionStorage.getItem(name);
  let replaying = false, scheduled = false;
  function stage() {
    const app = get('app'), section = window.JP_ACTIVE_ROUTE;
    if (!app || !['exams', 'practice', 'learning'].includes(section) || location.pathname === '/owner-portal' ||
        location.hash !== '#' + section || app.querySelector('#typing')) return null;
    if (section === 'practice' && get('practiceFolder')) {
      return get('pp') && ['English','Hindi'].includes(S.practiceFolder)
        ? { section, kind:'language', key:S.practiceFolder, difficulty:value('pdiff'), minutes:value('pmins') }
        : { section, kind:'root' };
    }
    if (section === 'learning') {
      const folder = get('learningFolder');
      if (!folder) return null; // Never navigate inside an active guided lesson or kids game.
      const action = folder.querySelector('.learn-stage-list button[onclick^="startGuidedLessonV3"]')?.getAttribute('onclick');
      const course = learningCourse(action);
      if (course) return {section,kind:'course',...course};
      if (folder.querySelector('button[onclick^="renderLearningCourseV3"]')) return {section,kind:'tracks',key:'Hindi'};
      if (!folder.children.length || !folder.textContent.trim()) return {section,kind:'root'};
      return null; // Unknown or gated learning view: keep its existing controls.
    }
    if (section !== 'exams') return null;
    if (get('examSearch') && get('examGrid')) return {
      section, kind:'root', search:value('examSearch'),
      tab:app.querySelector('#jpExamTabs .active')?.dataset.key,
      foldersExpanded:expanded('jpExamExpand'), tabsExpanded:expanded('jpExamTabsToggle')
    };
    const hero = app.querySelector('.picker-hero small')?.textContent.trim();
    if (hero === 'Main Exam Folder' && key('jp_exam_main_folder')) return {section,kind:'main',key:key('jp_exam_main_folder')};
    if (hero === 'Exam Folder' && key('jp_exam_sub_folder')) return {section,kind:'sub',key:key('jp_exam_sub_folder'),language:window.EXAM_FOLDER_LANG};
    if (get('pickerSearch') && S.exam?.id) return {section,kind:'picker',key:S.exam.id,search:value('pickerSearch'),difficulty:S.pickerDifficulty,duration:value('pickerDuration'),limit:value('pickerLimit')};
    if (app.querySelector('.exam-precheck') && S.mode === 'exam' && S.exam?.id && S.passage?.id)
      return {section,kind:'instructions',key:S.passage.id,exam:S.exam.id};
    return null;
  }
  function record(s) {
    if (!s) return;
    if (history.current()?.section !== s.section) {
      history.reset();
      // Practice restores the last language on entry; its parent is still the practice root.
      if (s.section === 'practice' && s.kind === 'language') history.record({section:s.section,kind:'root'});
      if (s.section === 'learning' && s.kind !== 'root') {
        history.record({section:s.section,kind:'root'});
        if (s.kind === 'course' && s.lang === 'Hindi') history.record({section:s.section,kind:'tracks',key:'Hindi'});
      }
      if (s.section === 'exams' && s.kind !== 'root') {
        history.record({section:s.section,kind:'root'});
        if (s.kind !== 'main' && key('jp_exam_main_folder')) history.record({section:s.section,kind:'main',key:key('jp_exam_main_folder')});
        if (['picker','instructions'].includes(s.kind) && key('jp_exam_sub_folder')) history.record({section:s.section,kind:'sub',key:key('jp_exam_sub_folder')});
        if (s.kind === 'instructions') history.record({section:s.section,kind:'picker',key:s.exam});
      }
    }
    history.record(s);
  }
  function legacyBack(button) {
    const label = button.textContent.trim().replace(/^←\s*/, '');
    const action = button.getAttribute('onclick') || '';
    return /^(Back|Main Folders|All Exam Folders|All Exams)$/.test(label) &&
      /\b(exams|practice|learning|openLearningFolderV3|openPassagePicker|cancelTypingFlow)\s*\(/.test(action);
  }
  function paint(s) {
    const app = get('app');
    if (!app) return;
    let bar = get('jp-step-navigation');
    if (!s) { bar?.remove(); app.querySelectorAll('.jp-step-duplicate-back').forEach(b=>b.classList.remove('jp-step-duplicate-back')); return; }
    if (!bar) {
      bar = document.createElement('nav');
      bar.id = 'jp-step-navigation';
      bar.setAttribute('aria-label', 'Section navigation steps');
      bar.innerHTML = '<button type="button" data-step="-1">← Back</button><button type="button" data-step="1">Forward →</button><span>One step at a time</span>';
      bar.addEventListener('click', e => {
        const button = e.target.closest('button[data-step]');
        if (button) void step(Number(button.dataset.step));
      });
    }
    // Keep the controls inside the page, close to the current section heading.
    // Reposition only when necessary (the app observer also sees our own mutations).
    // In practice/learning subfolders replace the original Back in its toolbar;
    // do not leave it visible alongside the new back/forward pair.
    const folder = s.section === 'practice' ? get('practiceFolder') : s.section === 'learning' ? get('learningFolder') : null;
    const originalBack = folder && s.kind !== 'root' && history.target(-1)
      ? Array.from(folder.querySelectorAll('.toolbar button[onclick]')).find(legacyBack) : null;
    const anchor = app.querySelector(
      s.kind === 'instructions' ? '.exam-precheck > h1' :
      s.section === 'exams' && s.kind !== 'root' ? '.picker-hero' : '.page-title'
    );
    bar.classList.toggle('jp-step-inline',!!originalBack);
    if (originalBack) {
      if (originalBack.previousElementSibling !== bar) originalBack.before(bar);
    } else if (anchor) {
      if (anchor.nextElementSibling !== bar) anchor.after(bar);
    } else if (app.firstElementChild !== bar) {
      app.prepend(bar);
    }
    for (const button of bar.querySelectorAll('button')) {
      const disabled = replaying || !history.target(Number(button.dataset.step));
      if (button.disabled !== disabled) button.disabled = disabled;
    }
    for (const button of app.querySelectorAll('button[onclick]')) {
      button.classList.toggle('jp-step-duplicate-back',button === originalBack);
      if (legacyBack(button) && !button.classList.contains('jp-step-legacy-back')) {
        button.classList.add('jp-step-legacy-back');
        if (history.target(-1)) button.textContent = '← Back';
      }
    }
  }
  function sync() {
    scheduled = false;
    const s = stage();
    if (!replaying && s) record(s);
    paint(s);
  }
  function schedule() {
    if (!scheduled) { scheduled = true; queueMicrotask(sync); }
  }
  function setValue(id, v, event) {
    const el = get(id);
    if (!el || v == null || el.value === String(v)) return;
    el.value = String(v);
    if (event) el.dispatchEvent(new Event(event,{bubbles:true}));
  }
  async function restore(s) {
    if (s.section === 'practice') {
      if (s.kind === 'root') {
        S.practiceFolder = null;
        sessionStorage.removeItem('jp_practice_folder');
        await window.practice();
      } else {
        if (!get('practiceFolder')) await window.practice();
        await window.openPracticeFolder(s.key);
        setValue('pmins',s.minutes,'change');
        setValue('pdiff',s.difficulty,'change');
      }
      return;
    }
    if (s.section === 'learning') {
      if (s.kind === 'root') await window.learning();
      else if (get('learningFolder')) {
        if (s.kind === 'tracks') await window.openLearningFolderV3('Hindi');
        else if (s.kind === 'course') await window.renderLearningCourseV3(s.lang,s.track);
      }
      return;
    }
    if (s.kind !== 'picker' && s.kind !== 'instructions') {
      document.body.classList.remove('exam-mode');
      if (typeof window.restoreSidebarAfterExam === 'function') window.restoreSidebarAfterExam();
    }
    if (s.kind === 'root') {
      await window.exams();
      if (s.tabsExpanded && !expanded('jpExamTabsToggle')) get('jpExamTabsToggle')?.click();
      if (s.foldersExpanded && !expanded('jpExamExpand')) get('jpExamExpand')?.click();
      if (s.tab) Array.from(get('jpExamTabs')?.querySelectorAll('[data-key]') || []).find(b => b.dataset.key === s.tab)?.click();
      setValue('examSearch',s.search,'input');
    } else if (s.kind === 'main') {
      await window.openStrictMainFolder(s.key);
    } else if (s.kind === 'sub') {
      await window.openExamFolder(s.key);
      if (same(s,stage()) && s.language && window.EXAM_FOLDER_LANG !== s.language) {
        window.EXAM_FOLDER_LANG = s.language;
        window.renderExamFolderContents();
      }
    } else if (s.kind === 'picker') {
      await window.openExamPassages(s.key);
      if (same(s,stage())) {
        if (s.search != null || s.difficulty != null) {
          S.pickerSearch = s.search || '';
          S.pickerDifficulty = s.difficulty || '';
          window.renderPassagePicker();
        }
        setValue('pickerDuration',s.duration,'change');
        setValue('pickerLimit',s.limit,'change');
      }
    } else if (s.kind === 'instructions') {
      // Only enter from the same exam's picker; never start or resume a timed test.
      if (stage()?.kind === 'picker' && String(S.exam?.id) === String(s.exam)) await window.prepareSelectedPassage(s.key);
    }
  }
  async function step(delta) {
    if (replaying) return;
    const here = stage();
    if (!here || !same(here,history.current())) return;
    record(here);
    const destination = history.target(delta);
    if (!destination) return;
    replaying = true;
    paint(here);
    try {
      await restore(destination);
      history.move(delta, stage()); // A login/payment denial must not advance history.
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast(err.message || 'Could not open this step');
    } finally {
      replaying = false;
      paint(stage());
    }
  }
  document.addEventListener('click', e => {
    if (replaying) return;
    const here = stage();
    if (!here) return;
    record(here); // Snapshot filters before the original navigation handler executes.
    const button = e.target.closest('#app button[onclick]');
    if (button && legacyBack(button) && history.target(-1)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      void step(-1);
    }
  }, true);
  window.addEventListener('hashchange', () => { history.reset(); schedule(); });
  new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
  sync();
})();
