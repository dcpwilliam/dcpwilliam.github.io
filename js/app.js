/* 梁老师和他的朋友们 · 主逻辑 */
(function () {
  'use strict';

  const STORE_KEY = 'liang_go_bookings_v1';
  const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const SLOTS_WORKDAY = ['18:00-19:00', '19:00-20:00', '20:00-21:00'];
  const SLOTS_WEEKEND = ['10:00-11:00', '11:00-12:00', '12:00-13:00', '13:00-14:00',
    '14:00-15:00', '15:00-16:00', '16:00-17:00', '17:00-18:00'];

  const state = { weekOffset: 0, currentColor: 'black', board: [], pendingSlot: null };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDateKey(s) { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function getMonday(d) { const x = new Date(d); const day = x.getDay(); const diff = day === 0 ? -6 : 1 - day; x.setDate(x.getDate() + diff); x.setHours(0, 0, 0, 0); return x; }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function slotsFor(date) { const day = date.getDay(); return (day === 0 || day === 6) ? SLOTS_WEEKEND : SLOTS_WORKDAY; }
  function slotEnd(date, slot) { const end = slot.split('-')[1]; const h = Number(end.split(':')[0]); const d = new Date(date); d.setHours(h, 0, 0, 0); return d; }
  function isPast(date, slot) { return slotEnd(date, slot) <= new Date(); }
  function getCourse(id) { return (window.COURSES || []).find(function (c) { return c.id === Number(id); }); }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }

  function loadBookings() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; }
    catch (e) { return []; }
  }
  function saveBookings(list) { localStorage.setItem(STORE_KEY, JSON.stringify(list)); }

  var toastTimer;
  function toast(msg, type) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'toast show ' + (type || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast ' + (type || ''); }, 2800);
  }

  /* ---------- Tab 切换 ---------- */
  function switchTab(name) {
    $$('.tab-btn').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === name); });
    $$('.tab-panel').forEach(function (p) { p.classList.toggle('active', p.id === 'tab-' + name); });
    if (name === 'schedule') renderWeek();
    if (name === 'mine') renderMine();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function initTabs() {
    $$('.tab-btn').forEach(function (btn) { btn.addEventListener('click', function () { switchTab(btn.dataset.tab); }); });
    $$('[data-goto]').forEach(function (btn) { btn.addEventListener('click', function () { switchTab(btn.dataset.goto); }); });
  }

  /* ---------- 演示棋盘 ---------- */
  function isStar(r, c) { return [2, 4, 6].indexOf(r) !== -1 && [2, 4, 6].indexOf(c) !== -1; }
  function initBoard() {
    const board = $('#demoBoard');
    state.board = Array.from({ length: 9 }, function () { return Array(9).fill(null); });
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'board-cell' + (isStar(r, c) ? ' star' : '');
        cell.dataset.r = r; cell.dataset.c = c;
        cell.setAttribute('aria-label', '第' + (r + 1) + '行第' + (c + 1) + '列');
        if (isStar(r, c)) { const dot = document.createElement('span'); dot.className = 'star-dot'; cell.appendChild(dot); }
        cell.addEventListener('click', function () { placeStone(r, c); });
        board.appendChild(cell);
      }
    }
    $$('.color-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.currentColor = btn.dataset.color;
        $$('.color-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
      });
    });
    $('#clearBoard').addEventListener('click', function () {
      state.board = Array.from({ length: 9 }, function () { return Array(9).fill(null); });
      updateBoard();
      const tips = window.BOARD_TIPS || [];
      $('#boardTip').textContent = tips[Math.floor(Math.random() * tips.length)] || '试试落子，感受围棋的魅力。';
      toast('棋盘已清空');
    });
    updateBoard();
  }
  /* 计算一块棋及其气数 */
  function getGroup(r, c, color) {
    const stack = [[r, c]];
    const seen = new Set([r + ',' + c]);
    const group = [], liberties = new Set();
    while (stack.length) {
      const cur = stack.pop();
      const cr = cur[0], cc = cur[1];
      group.push(cur);
      [[cr - 1, cc], [cr + 1, cc], [cr, cc - 1], [cr, cc + 1]].forEach(function (n) {
        const nr = n[0], nc = n[1];
        if (nr < 0 || nr > 8 || nc < 0 || nc > 8) return;
        const v = state.board[nr][nc];
        const key = nr + ',' + nc;
        if (v === null) liberties.add(key);
        else if (v === color && !seen.has(key)) { seen.add(key); stack.push(n); }
      });
    }
    return { group: group, liberties: liberties };
  }
  function placeStone(r, c) {
    const existing = state.board[r][c];
    if (existing) {
      const info = getGroup(r, c, existing);
      $('#boardTip').textContent = '这里是一块' + (existing === 'black' ? '黑' : '白') + '棋，共 ' +
        info.group.length + ' 子，还有 ' + info.liberties.size + ' 口气。';
      return;
    }
    const color = state.currentColor;
    const opp = color === 'black' ? 'white' : 'black';
    state.board[r][c] = color;
    let captured = 0;
    [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(function (n) {
      const nr = n[0], nc = n[1];
      if (nr < 0 || nr > 8 || nc < 0 || nc > 8) return;
      if (state.board[nr][nc] !== opp) return;
      const info = getGroup(nr, nc, opp);
      if (info.liberties.size === 0) {
        info.group.forEach(function (g) { state.board[g[0]][g[1]] = null; });
        captured += info.group.length;
      }
    });
    const mine = getGroup(r, c, color);
    if (mine.liberties.size === 0 && captured === 0) {
      state.board[r][c] = null;
      $('#boardTip').textContent = '这里不能落子：自杀手没有气。试试别的位置。';
      updateBoard();
      return;
    }
    updateBoard();
    let msg = (color === 'black' ? '黑' : '白') + '棋落在 (' + (r + 1) + ',' + (c + 1) +
      ')，这块棋还有 ' + mine.liberties.size + ' 口气。';
    if (captured) msg += ' 成功提掉对方 ' + captured + ' 子！';
    $('#boardTip').textContent = msg;
  }
  function updateBoard() {
    $$('#demoBoard .board-cell').forEach(function (cell) {
      const old = cell.querySelector('.piece');
      if (old) old.remove();
      const color = state.board[Number(cell.dataset.r)][Number(cell.dataset.c)];
      if (color) { const p = document.createElement('span'); p.className = 'piece ' + color; cell.appendChild(p); }
    });
  }

  /* ---------- 课程预览 ---------- */
  function renderLessonPreview() {
    $('#lessonPreview').innerHTML = (window.COURSES || []).map(function (c) {
      return '<a class="lesson-chip" href="lessons.html#lesson-' + c.id + '" title="' + escapeHtml(c.desc) + '">' +
        '<span class="lc-num">' + c.id + '</span>' +
        '<span class="lc-title">' + escapeHtml(c.title) + '<span class="lc-stage">' + escapeHtml(c.stage) + '</span></span></a>';
    }).join('');
  }

  /* ---------- 时间表 ---------- */
  function formatShort(d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function renderWeek() {
    const monday = addDays(getMonday(new Date()), state.weekOffset * 7);
    const sunday = addDays(monday, 6);
    const todayKey = dateKey(new Date());
    $('#weekTitle').textContent = state.weekOffset === 0 ? '本周课程表' : (state.weekOffset === 1 ? '下周课程表' : state.weekOffset + ' 周后课程表');
    $('#weekRange').textContent = formatShort(monday) + ' — ' + formatShort(sunday);
    $('#prevWeek').disabled = state.weekOffset === 0;
    $('#prevWeek').style.opacity = state.weekOffset === 0 ? '.45' : '1';

    const bookings = loadBookings();
    const grid = $('#weekGrid');
    grid.innerHTML = '';
    for (let i = 0; i < 7; i++) {
      const date = addDays(monday, i);
      const key = dateKey(date);
      const col = document.createElement('div');
      col.className = 'day-col' + ([0, 6].indexOf(date.getDay()) !== -1 ? ' weekend' : '') + (key === todayKey ? ' today' : '');
      const isToday = key === todayKey;
      const weekdayLabel = WEEKDAYS[i] + (isToday ? ' · 今天' : '');
      col.innerHTML = '<div class="day-head"><span class="day-name">' + weekdayLabel + '</span>' +
        '<span class="day-date">' + (date.getMonth() + 1) + '/' + date.getDate() + '</span></div><div class="slot-list"></div>';
      const list = $('.slot-list', col);
      slotsFor(date).forEach(function (slot) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const booked = bookings.some(function (b) { return b.date === key && b.slot === slot; });
        if (booked) {
          btn.className = 'slot-btn booked';
          btn.textContent = slot;
          btn.title = '你已预约此时段';
          btn.addEventListener('click', function () { toast('此时段你已预约，正在前往「我的预约」'); switchTab('mine'); });
        } else if (isPast(date, slot)) {
          btn.className = 'slot-btn idle';
          btn.textContent = slot;
          btn.disabled = true;
        } else {
          btn.className = 'slot-btn free';
          btn.textContent = slot;
          btn.title = '点击预约';
          btn.addEventListener('click', function () { openBooking(date, slot); });
        }
        list.appendChild(btn);
      });
      grid.appendChild(col);
    }
  }

  /* ---------- 预约弹窗 ---------- */
  function openBooking(date, slot) {
    state.pendingSlot = { date: dateKey(date), slot: slot };
    $('#slotInfo').innerHTML = '📅 <strong>' + date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + WEEKDAYS[(date.getDay() + 6) % 7] + '</strong><br>⏰ <strong>' + slot + '</strong>（1 小时）';
    const groups = [];
    (window.COURSES || []).forEach(function (c) { if (groups.indexOf(c.stage) === -1) groups.push(c.stage); });
    $('#courseSelect').innerHTML = groups.map(function (g) {
      return '<optgroup label="' + escapeHtml(g) + '">' + (window.COURSES || []).filter(function (c) { return c.stage === g; })
        .map(function (c) { return '<option value="' + c.id + '">第' + c.id + '节 · ' + escapeHtml(c.title) + '</option>'; }).join('') + '</optgroup>';
    }).join('');
    $('#courseSelect').value = '1';
    updateCourseHelp();
    $('#bookingName').value = '';
    $('#bookingNote').value = '';
    $('#bookingModal').classList.add('open');
    $('#bookingModal').setAttribute('aria-hidden', 'false');
    setTimeout(function () { $('#bookingName').focus(); }, 80);
  }
  function closeModal() {
    $('#bookingModal').classList.remove('open');
    $('#bookingModal').setAttribute('aria-hidden', 'true');
    state.pendingSlot = null;
  }
  function updateCourseHelp() {
    const c = getCourse($('#courseSelect').value);
    $('#courseHelp').textContent = c ? '课程简介：' + c.desc : '课程由浅入深编排，建议按顺序学习。';
    $('#courseHelp').classList.remove('warn');
  }
  function submitBooking() {
    const name = $('#bookingName').value.trim();
    const courseId = Number($('#courseSelect').value);
    if (!name) { toast('请填写你的称呼', 'error'); $('#bookingName').focus(); return; }
    if (!courseId) { toast('请选择课程', 'error'); return; }
    const pending = state.pendingSlot || {};
    if (!pending.date || !pending.slot) { toast('预约信息已失效，请重新选择', 'error'); closeModal(); return; }
    const bookings = loadBookings();
    if (bookings.some(function (b) { return b.date === pending.date && b.slot === pending.slot; })) {
      toast('该时段已被预约，请换一个时间', 'error'); closeModal(); renderWeek(); return;
    }
    bookings.push({
      id: 'bk_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      date: pending.date, slot: pending.slot, courseId: courseId, name: name,
      note: $('#bookingNote').value.trim(), createdAt: new Date().toISOString()
    });
    saveBookings(bookings);
    closeModal(); renderWeek(); renderMine();
    const c = getCourse(courseId);
    toast('预约成功！' + pending.date + ' ' + pending.slot + ' · 第' + courseId + '节 ' + (c ? c.title : ''), 'success');
  }

  /* ---------- 我的预约 ---------- */
  function splitBookings() {
    const upcoming = [], attended = [];
    loadBookings().forEach(function (b) {
      (isPast(parseDateKey(b.date), b.slot) ? attended : upcoming).push(b);
    });
    upcoming.sort(function (a, b) { return (a.date + a.slot).localeCompare(b.date + b.slot); });
    attended.sort(function (a, b) { return (b.date + b.slot).localeCompare(a.date + a.slot); });
    return { upcoming: upcoming, attended: attended };
  }
  function renderMine() {
    const res = splitBookings();
    $('#statUpcoming').textContent = res.upcoming.length;
    $('#statAttended').textContent = res.attended.length;
    $('#statHours').textContent = res.attended.length;
    renderBookingList('#upcomingList', res.upcoming, true);
    renderBookingList('#attendedList', res.attended, false);
  }
  function renderBookingList(selector, list, isUpcoming) {
    const wrap = $(selector);
    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state"><span class="empty-icon">' + (isUpcoming ? '🌙' : '📜') + '</span><p>' +
        (isUpcoming ? '还没有即将到来的预约' : '还没有已参加的课程') + '</p><small>' +
        (isUpcoming ? '去时间表挑一个喜欢的时间吧' : '课程时间过后会自动归档到这里') + '</small></div>';
      return;
    }
    wrap.innerHTML = list.map(function (b) {
      const d = parseDateKey(b.date);
      const c = getCourse(b.courseId);
      return '<div class="booking-card' + (isUpcoming ? '' : ' attended') + '">' +
        '<div class="booking-date"><div class="bd-day">' + d.getDate() + '</div><div class="bd-month">' + (d.getMonth() + 1) + '月</div></div>' +
        '<div class="booking-main"><h4>第' + b.courseId + '节 · ' + escapeHtml(c ? c.title : '未知课程') + '</h4>' +
        '<div class="booking-meta"><span>⏰ ' + b.slot + '</span><span>👤 ' + escapeHtml(b.name) + '</span><span>' + escapeHtml(c ? c.stage : '') + '</span></div>' +
        (b.note ? '<div class="booking-note">“' + escapeHtml(b.note) + '”</div>' : '') + '</div>' +
        '<span class="badge ' + (isUpcoming ? 'badge-upcoming' : 'badge-attended') + '">' + (isUpcoming ? '即将到来' : '已完成') + '</span>' +
        '<div class="booking-actions">' + (isUpcoming ? '<button class="btn btn-danger btn-sm" data-cancel="' + b.id + '" type="button">取消预约</button>' : '') + '</div></div>';
    }).join('');
    if (isUpcoming) {
      $$('[data-cancel]', wrap).forEach(function (btn) {
        btn.addEventListener('click', function () { cancelBooking(btn.dataset.cancel); });
      });
    }
  }
  function cancelBooking(id) {
    if (!window.confirm('确定要取消这节课程的预约吗？')) return;
    saveBookings(loadBookings().filter(function (b) { return b.id !== id; }));
    renderWeek(); renderMine();
    toast('预约已取消', 'success');
  }

  /* ---------- 访问统计 ---------- */
  // 主页每次打开都调用一次 Authing 公共服务接口进行访问计数。
  // 静默处理：接口异常或本地 file:// 环境失败时，不影响页面正常使用。
  function trackVisit() {
    const url = 'https://console.authing.cn/public/service/21396431-d659-48b0-b2d1-c43883608dc6';
    try {
      fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store' })
        .catch(function () { /* 统计失败不影响页面 */ });
    } catch (e) { /* 不支持 fetch 的环境直接跳过 */ }
  }

  /* ---------- 启动 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    trackVisit();
    initTabs(); initBoard(); renderLessonPreview(); renderWeek(); renderMine();
    const hash = (location.hash || '').replace('#', '');
    if (hash === 'schedule' || hash === 'mine') switchTab(hash);
    $('#prevWeek').addEventListener('click', function () { if (state.weekOffset > 0) { state.weekOffset--; renderWeek(); } });
    $('#nextWeek').addEventListener('click', function () { state.weekOffset++; renderWeek(); });
    $('#courseSelect').addEventListener('change', updateCourseHelp);
    $('#submitBooking').addEventListener('click', submitBooking);
    $$('[data-close-modal]').forEach(function (el) { el.addEventListener('click', closeModal); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
  });
})();
