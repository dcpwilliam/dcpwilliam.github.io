/* 二十四节围棋课 · 学习页逻辑 */
(function () {
  'use strict';

  const STORE_KEY = 'liang_go_learned_v1';
  const courses = window.COURSES || [];
  let learned = loadLearned();
  let filter = '全部';
  let currentId = parseHash();

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function loadLearned() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORE_KEY)) || [];
      return new Set(arr.map(Number));
    } catch (e) { return new Set(); }
  }
  function saveLearned() { localStorage.setItem(STORE_KEY, JSON.stringify(Array.from(learned))); }
  const NOTE_KEY = 'liang_go_notes_v1';
  function loadNotes() { try { return JSON.parse(localStorage.getItem(NOTE_KEY)) || {}; } catch (e) { return {}; } }
  function saveNotes(n) { localStorage.setItem(NOTE_KEY, JSON.stringify(n)); }
  function parseHash() {
    const m = /^#lesson-(\d+)$/.exec(location.hash || '');
    const id = m ? Number(m[1]) : 1;
    return courses.some(function (c) { return c.id === id; }) ? id : 1;
  }
  function currentCourse() { return courses.find(function (c) { return c.id === currentId; }) || courses[0]; }

  var toastTimer;
  function toast(msg, type) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'toast show ' + (type || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast ' + (type || ''); }, 2600);
  }

  /* ---------- 阶段筛选 ---------- */
  function renderStageTabs() {
    const stages = ['全部'];
    courses.forEach(function (c) { if (stages.indexOf(c.stage) === -1) stages.push(c.stage); });
    $('#stageTabs').innerHTML = stages.map(function (s) {
      const count = s === '全部' ? courses.length : courses.filter(function (c) { return c.stage === s; }).length;
      return '<button class="stage-tab' + (filter === s ? ' active' : '') + '" data-stage="' + escapeHtml(s) + '" type="button">' +
        escapeHtml(s) + ' <span>' + count + '</span></button>';
    }).join('');
    $$('.stage-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        filter = btn.dataset.stage;
        const first = (filter === '全部' ? courses : courses.filter(function (c) { return c.stage === filter; }))[0];
        if (first) currentId = first.id;
        renderStageTabs(); renderLessonNav(); renderDetail(); syncHash();
      });
    });
  }

  /* ---------- 左侧课程目录 ---------- */
  function renderLessonNav() {
    const stages = [];
    courses.forEach(function (c) { if (stages.indexOf(c.stage) === -1) stages.push(c.stage); });
    const html = stages.filter(function (s) { return filter === '全部' || filter === s; }).map(function (s) {
      const list = courses.filter(function (c) { return c.stage === s; });
      const done = list.filter(function (c) { return learned.has(c.id); }).length;
      return '<div class="stage-group"><div class="stage-group-title">' + escapeHtml(s) +
        '<span>' + done + '/' + list.length + ' 已学</span></div>' +
        list.map(function (c) {
          const isLearned = learned.has(c.id);
          return '<button class="lesson-nav-item' + (c.id === currentId ? ' active' : '') + (isLearned ? ' learned' : '') +
            '" data-id="' + c.id + '" type="button">' +
            '<span class="ln-num">' + String(c.id).padStart(2, '0') + '</span>' +
            '<span class="ln-title">' + escapeHtml(c.title) + '</span>' +
            '<span class="ln-check">' + (isLearned ? '✓' : '') + '</span></button>';
        }).join('') + '</div>';
    }).join('');
    $('#lessonNav').innerHTML = html;
    $$('.lesson-nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () { selectLesson(Number(btn.dataset.id)); });
    });
    const active = $('.lesson-nav-item.active');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- 右侧课程详情 ---------- */
  function renderDetail() {
    const c = currentCourse();
    if (!c) return;
    const isLearned = learned.has(c.id);
    const index = courses.findIndex(function (x) { return x.id === c.id; });
    const quiz = c.quiz;
    const savedNote = loadNotes()[c.id] || '';
    let html =
      '<div class="detail-top"><span class="detail-stage">' + escapeHtml(c.stage) + '</span>' +
      '<span class="detail-counter">第 ' + c.id + ' 节 / 共 ' + courses.length + ' 节</span></div>' +
      '<h2 class="detail-title">' + escapeHtml(c.title) + '</h2>' +
      '<p class="detail-desc">' + escapeHtml(c.desc) + '</p>';
    if (c.story) html += '<div class="detail-story"><span class="story-label">课堂小引</span><p>' + escapeHtml(c.story) + '</p></div>';
    html += '<div class="detail-block"><h3>核心要点</h3><ol class="point-list">' +
      c.points.map(function (p, i) { return '<li><span>' + (i + 1) + '</span>' + escapeHtml(p) + '</li>'; }).join('') + '</ol></div>';
    if (c.detail && c.detail.length) {
      html += '<div class="detail-block"><h3>深入讲解</h3>' +
        c.detail.map(function (p) { return '<p class="detail-para">' + escapeHtml(p) + '</p>'; }).join('') + '</div>';
    }
    if (c.terms && c.terms.length) {
      html += '<div class="detail-block"><h3>关键术语</h3><div class="term-grid">' +
        c.terms.map(function (t) { return '<div class="term-card"><strong>' + escapeHtml(t.t) + '</strong><span>' + escapeHtml(t.d) + '</span></div>'; }).join('') +
        '</div></div>';
    }
    html += '<div class="detail-quote"><span class="quote-label">吴清源 · 棋道哲思</span><p>' + escapeHtml(c.philosophy) + '</p></div>';
    if (quiz) {
      html += '<div class="quiz-block"><h3>想一想 · 小测验</h3><p class="quiz-q">' + escapeHtml(quiz.q) + '</p>' +
        '<div class="quiz-options">' + quiz.options.map(function (o, i) {
          return '<button class="quiz-option" data-idx="' + i + '" type="button">' + String.fromCharCode(65 + i) + '. ' + escapeHtml(o) + '</button>';
        }).join('') + '</div><div id="quizFeedback" class="quiz-feedback"></div></div>';
    }
    const tasks = (c.tsumego && c.tsumego.length) ? c.tsumego : null;
    html += '<div class="board-quiz-section"><h3>棋盘试一试 · ' +
      (tasks ? '死活题挑战' : '自由摆棋') + '</h3>' +
      (tasks ? tasks.map(function (t, i) { return '<div class="gb-mount" id="gbMount-' + i + '"></div>'; }).join('')
        : '<div class="gb-mount" id="gbMount-free"></div>') + '</div>';
    if (c.tip) html += '<div class="detail-tip"><span>课后实践</span>' + escapeHtml(c.tip) + '</div>';
    html += '<div class="note-block"><h3>我的学习笔记</h3>' +
      '<textarea id="lessonNote" class="form-control" rows="3" placeholder="写下这节课的心得或疑问，会自动保存...">' + escapeHtml(savedNote) + '</textarea>' +
      '<span id="noteStatus" class="note-status">' + (savedNote ? '✓ 已保存' : '输入内容后自动保存') + '</span></div>';
    html += '<div class="detail-actions">' +
      '<button class="btn btn-ghost" id="prevLesson" type="button"' + (index === 0 ? ' disabled' : '') + '>← 上一节</button>' +
      '<button class="btn ' + (isLearned ? 'btn-ghost learned-btn' : 'btn-primary') + '" id="toggleLearned" type="button">' +
      (isLearned ? '✓ 已学 · 点击取消' : '✓ 标记为已学') + '</button>' +
      '<button class="btn btn-primary" id="nextLesson" type="button"' + (index === courses.length - 1 ? ' disabled' : '') + '>下一节 →</button>' +
      '</div>';
    $('#lessonDetail').innerHTML = html;

    if (window.GoBoard) {
      if (tasks) {
        tasks.forEach(function (t, i) {
          window.GoBoard.mount($('#gbMount-' + i), {
            title: t.title, desc: t.desc, setup: t.setup, player: t.player,
            goal: t.goal, hints: t.hints, explain: t.explain,
            onSuccess: function () { toast('太棒了，这道死活题解开了！', 'success'); }
          });
        });
      } else {
        window.GoBoard.mount($('#gbMount-free'), {
          title: '自由小棋盘',
          desc: '选黑棋或白棋随意落子，试试数气、连接与提子。'
        });
      }
    }

    if (quiz) {
      $$('.quiz-option').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const idx = Number(btn.dataset.idx);
          const ok = idx === quiz.answer;
          $$('.quiz-option').forEach(function (b) { b.classList.remove('correct', 'wrong'); });
          btn.classList.add(ok ? 'correct' : 'wrong');
          if (!ok) $$('.quiz-option')[quiz.answer].classList.add('correct');
          const fb = $('#quizFeedback');
          fb.className = 'quiz-feedback show ' + (ok ? 'ok' : 'no');
          fb.innerHTML = (ok ? '✓ 答对了！' : '✗ 正确答案是 ' + String.fromCharCode(65 + quiz.answer)) +
            '<br>' + escapeHtml(quiz.explain);
          toast(ok ? '答对了，很棒！' : '看看解析吧', ok ? 'success' : '');
        });
      });
    }
    const noteEl = $('#lessonNote');
    let noteTimer;
    noteEl.addEventListener('input', function () {
      clearTimeout(noteTimer);
      const id = c.id;
      noteTimer = setTimeout(function () {
        const all = loadNotes();
        if (noteEl.value.trim()) all[id] = noteEl.value;
        else delete all[id];
        saveNotes(all);
        $('#noteStatus').textContent = '✓ 已自动保存';
      }, 500);
    });
    $('#toggleLearned').addEventListener('click', toggleLearned);
    $('#prevLesson').addEventListener('click', function () { if (index > 0) selectLesson(courses[index - 1].id); });
    $('#nextLesson').addEventListener('click', function () { if (index < courses.length - 1) selectLesson(courses[index + 1].id); });
  }

  function selectLesson(id) {
    currentId = id;
    const c = currentCourse();
    if (filter !== '全部' && c && c.stage !== filter) filter = '全部';
    renderStageTabs(); renderLessonNav(); renderDetail(); syncHash();
  }
  function syncHash() { history.replaceState(null, '', '#lesson-' + currentId); }
  function toggleLearned() {
    if (learned.has(currentId)) { learned.delete(currentId); toast('已取消「已学」标记'); }
    else { learned.add(currentId); toast('第 ' + currentId + ' 节已学完，继续保持！', 'success'); }
    saveLearned();
    renderLessonNav(); renderDetail(); updateProgress();
  }
  function updateProgress() {
    const n = learned.size;
    $('#progressText').textContent = n + ' / ' + courses.length + ' 节已完成';
    $('#progressFill').style.width = (courses.length ? (n / courses.length * 100) : 0) + '%';
  }

  /* ---------- 启动 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    renderStageTabs(); renderLessonNav(); renderDetail(); updateProgress();
    $('#resetProgress').addEventListener('click', function () {
      if (!window.confirm('确定要清空全部学习进度吗？')) return;
      learned.clear(); saveLearned();
      renderLessonNav(); renderDetail(); updateProgress();
      toast('学习进度已重置');
    });
    window.addEventListener('hashchange', function () {
      const id = parseHash();
      if (id !== currentId) selectLesson(id);
    });
  });
})();
