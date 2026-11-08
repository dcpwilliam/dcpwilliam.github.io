/* 智投 · 投资仪表盘 —— 前端逻辑（无后端，状态存于 localStorage） */
'use strict';

const STORE_KEY = 'invest_dashboard_v1';

/* ---------------- 状态 ---------------- */
function defaultState() {
  return {
    user: null,                       // { name, joined, logins, lastLogin, dates:[] }
    holdings: [],                     // [{ sym, qty }]
    reportCount: 0,
    watchCount: 0,
  };
}
let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    return Object.assign(defaultState(), s);
  } catch (e) { return defaultState(); }
}
function saveState() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

/* ---------------- 行情模拟（确定性伪随机） ---------------- */
function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// 返回某标在指定日期的行情
function priceOf(item, dateStr) {
  const seed = hashStr(item.sym + '|' + dateStr);
  const rng = mulberry32(seed);
  const changePct = (rng() * 2 - 1) * 0.05;            // ±5%
  const prevClose = item.base;
  const price = +(prevClose * (1 + changePct)).toFixed(priceDecimals(item));
  // 模拟盘中序列
  const n = 24, series = [];
  let p = prevClose * (1 + (rng() - 0.5) * 0.02);
  for (let i = 0; i < n; i++) {
    p *= (1 + (rng() - 0.5) * 0.012);
    series.push(+p.toFixed(priceDecimals(item)));
  }
  series[n - 1] = price;
  const open = series[0];
  const high = Math.max(...series), low = Math.min(...series);
  return { price, prevClose, changePct: + (changePct * 100).toFixed(2), series, open, high, low };
}
function priceDecimals(item) { return item.base >= 100 ? 2 : 3; }

function fmt(market, val) {
  const ccy = MARKET_META[market].ccy;
  return ccy + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtPct(p) { return (p >= 0 ? '+' : '') + p.toFixed(2) + '%'; }

/* ---------------- 成就定义 ---------------- */
const ACHS = [
  { id:'first',   ico:'📌', name:'初次建仓', desc:'添加第一个持仓',     check: s => s.holdings.length >= 1 },
  { id:'multi',   ico:'🌐', name:'多元配置', desc:'持仓覆盖 A股/港股/美股', check: s => { const m = new Set(s.holdings.map(h => DATA_MAP[h.sym].market)); return m.has('A')&&m.has('HK')&&m.has('US'); } },
  { id:'fund',    ico:'🧺', name:'基金投资者', desc:'持有至少 1 只基金',  check: s => s.holdings.some(h => DATA_MAP[h.sym].type === 'fund') },
  { id:'hk',      ico:'🇭🇰', name:'港股通',   desc:'持有港股标的',        check: s => s.holdings.some(h => DATA_MAP[h.sym].market === 'HK') },
  { id:'us',      ico:'🇺🇸', name:'美股玩家', desc:'持有美股标的',        check: s => s.holdings.some(h => DATA_MAP[h.sym].market === 'US') },
  { id:'diverse', ico:'📚', name:'稳健组合', desc:'持有 ≥ 5 个标的',     check: s => s.holdings.length >= 5 },
  { id:'watch',   ico:'👀', name:'盯盘新手', desc:'生成 1 份盯盘',       check: s => s.watchCount >= 1 },
  { id:'review',  ico:'📝', name:'复盘达人', desc:'生成 5 份复盘',       check: s => s.reportCount >= 5 },
  { id:'million', ico:'💎', name:'百万身家', desc:'组合市值(模拟)超 ¥100万', check: s => totalValue(s) >= 1000000 },
  { id:'streak',  ico:'🔥', name:'持之以恒', desc:'累计登录 ≥ 3 天',      check: s => new Set((s.user && s.user.dates) || []).size >= 3 },
];
function computeAch() { return ACHS.map(a => ({ ...a, unlocked: a.check(state) })); }
function achScore() { return computeAch().filter(a => a.unlocked).length * 100 + state.reportCount * 10 + state.holdings.length * 5; }

function totalValue(s) {
  const d = todayStr(); let tot = 0;
  s.holdings.forEach(h => { const it = DATA_MAP[h.sym]; if (it) tot += h.qty * priceOf(it, d).price; });
  return tot;
}

/* ---------------- 成就榜（本地 mock + 当前用户） ---------------- */
const MOCK_USERS = [
  { name:'投资老炮', score: 920 }, { name:'量化喵', score: 870 }, { name:'价值信徒', score: 810 },
  { name:'趋势猎人', score: 760 }, { name:'定投小妹', score: 690 }, { name:'港股冲浪', score: 640 },
  { name:'美股狙击', score: 600 }, { name:'ETF搬运工', score: 540 }, { name:'韭菜成长中', score: 420 },
];
function buildLeaderboard() {
  const me = { name: (state.user && state.user.name) || '我', score: achScore(), me: true };
  const list = MOCK_USERS.map(u => ({ ...u })); list.push(me);
  list.sort((a, b) => b.score - a.score);
  return list;
}

/* ================= Tab 切换 ================= */
function setTab(id) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === id));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === id));
  if (id === 'tab3') renderTab3();
}

/* ================= Tab1: 搜索 + 持仓 ================= */
let curFilter = 'ALL';
function renderFilters() {
  const box = document.getElementById('market-filters');
  const opts = [['ALL','全部'],['A','A股'],['HK','港股'],['US','美股'],['FUND','基金']];
  box.innerHTML = opts.map(([v, t]) =>
    `<button class="chip ${curFilter===v?'active':''}" data-f="${v}">${t}</button>`).join('');
  box.querySelectorAll('.chip').forEach(c => c.onclick = () => { curFilter = c.dataset.f; renderFilters(); renderResults(); });
}
function renderResults() {
  const q = (document.getElementById('search-input').value || '').trim().toLowerCase();
  let list = MARKET_DATA.slice();
  if (curFilter === 'FUND') list = list.filter(d => d.type === 'fund');
  else if (curFilter !== 'ALL') list = list.filter(d => d.market === curFilter);
  if (q) list = list.filter(d => d.name.toLowerCase().includes(q) || d.sym.toLowerCase().includes(q));
  list = list.slice(0, 40);

  const d = todayStr();
  const box = document.getElementById('search-results');
  if (!list.length) { box.innerHTML = '<div class="empty">未找到匹配标的，换个关键词试试。</div>'; return; }
  box.innerHTML = list.map(it => {
    const px = priceOf(it, d);
    const cls = px.changePct >= 0 ? 'up' : 'down';
    const tag = it.type === 'fund' ? '<span class="tag fund">基金</span>' : `<span class="tag">${MARKET_META[it.market].flag}</span>`;
    const held = state.holdings.find(h => h.sym === it.sym);
    return `<div class="res-item">
      <div class="res-main">
        <div class="res-name">${it.name}${tag}</div>
        <div class="res-meta">${it.sym} · ${it.sector}</div>
      </div>
      <div class="res-price">
        <div class="res-px">${fmt(it.market, px.price)}</div>
        <div class="res-chg ${cls}">${fmtPct(px.changePct)}</div>
      </div>
      <button class="btn btn-primary" data-add="${it.sym}">${held ? '已加' : '加入'}</button>
    </div>`;
  }).join('');
  box.querySelectorAll('[data-add]').forEach(b => b.onclick = () => addHolding(b.dataset.add));
}
function addHolding(sym) {
  if (!state.holdings.find(h => h.sym === sym)) {
    const it = DATA_MAP[sym];
    const cost = it ? +priceOf(it, todayStr()).price : 0;   // 默认成本 = 加入时现价
    state.holdings.push({ sym, qty: 0, cost });
    saveState();
  }
  renderResults(); renderHoldings();
}
function removeHolding(sym) {
  state.holdings = state.holdings.filter(h => h.sym !== sym);
  saveState(); renderHoldings(); renderResults();
}
function setQty(sym, qty) {
  const h = state.holdings.find(x => x.sym === sym);
  if (h) { h.qty = Math.max(0, Math.floor(Number(qty) || 0)); saveState(); renderHoldings(); }
}
function setCost(sym, cost) {
  const h = state.holdings.find(x => x.sym === sym);
  if (h) { h.cost = Math.max(0, Number(cost) || 0); saveState(); renderHoldings(); }
}
function renderHoldings() {
  const d = todayStr();
  const box = document.getElementById('holdings-list');
  document.getElementById('holding-count').textContent = state.holdings.length;
  if (!state.holdings.length) {
    box.innerHTML = '<div class="empty">还没有持仓，去下方搜索并「加入」吧。</div>';
    document.getElementById('holdings-summary').innerHTML = '';
    return;
  }
  box.innerHTML = state.holdings.map(h => {
    const it = DATA_MAP[h.sym]; const px = priceOf(it, d);
    const val = h.qty * px.price;
    const pnl = h.qty * (px.price - h.cost);
    const dayCls = px.changePct >= 0 ? 'up' : 'down';
    const pnlCls = pnl >= 0 ? 'up' : 'down';
    return `<div class="holding-row">
      <div><div class="name">${it.name} <span class="tag">${MARKET_META[it.market].flag}</span></div>
           <div class="meta">${it.sym} · 现价 ${fmt(it.market, px.price)} <span class="${dayCls}">${fmtPct(px.changePct)}</span></div></div>
      <div><input class="qty-input" type="number" min="0" value="${h.qty}" data-q="${h.sym}" placeholder="持仓量"/></div>
      <div><input class="qty-input" type="number" min="0" step="0.001" value="${h.cost}" data-c="${h.sym}" placeholder="成本价"/></div>
      <div class="holding-val">${fmt(it.market, val)}<div class="pnl ${pnlCls}">${pnl >= 0 ? '盈亏 ' : '盈亏 '}${fmt(it.market, pnl)}</div></div>
      <button class="del-btn" data-del="${h.sym}" title="移除">×</button>
    </div>`;
  }).join('');
  box.querySelectorAll('[data-q]').forEach(i => i.oninput = () => setQty(i.dataset.q, i.value));
  box.querySelectorAll('[data-c]').forEach(i => i.oninput = () => setCost(i.dataset.c, i.value));
  box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => removeHolding(b.dataset.del));

  // 汇总（按市场币种分组）
  const groups = {};
  state.holdings.forEach(h => {
    const it = DATA_MAP[h.sym]; if (!it) return;
    const m = it.market; const px = priceOf(it, d);
    groups[m] = groups[m] || { val: 0, qty: 0, cost: 0, pnl: 0 };
    groups[m].val += h.qty * px.price; groups[m].qty += h.qty;
    groups[m].cost += h.qty * h.cost; groups[m].pnl += h.qty * (px.price - h.cost);
  });
  const pills = Object.keys(groups).map(m =>
    `<div class="sum-pill">${MARKET_META[m].flag} ${MARKET_META[m].name}<b>${fmt(m, groups[m].val)}</b><span class="pnl ${groups[m].pnl >= 0 ? 'up' : 'down'}">盈亏 ${fmt(m, groups[m].pnl)}</span></div>`).join('') ||
    '<div class="sum-pill">暂无有效持仓</div>';
  document.getElementById('holdings-summary').innerHTML = pills;
}

/* ================= Tab2: 盯盘 / 复盘 ================= */
let lastReportText = '';
function renderReportHeader() { document.getElementById('report-date').textContent = `📅 日期：${todayStr()}`; }

function generateReport(kind) {
  if (!state.holdings.length) {
    document.getElementById('report-area').innerHTML = '<div class="empty">请先在「标的搜索」中添加持仓，再生成报告。</div>';
    document.getElementById('report-actions').style.display = 'none';
    return;
  }
  const d = todayStr();
  const rows = state.holdings.map(h => {
    const it = DATA_MAP[h.sym]; const px = priceOf(it, d);
    return { it, px, qty: h.qty, cost: h.cost, val: h.qty * px.price, pnl: h.qty * (px.price - h.cost) };
  });

  // 按市场汇总市值
  const mv = {}; let pnlTot = 0, pnlBase = 0;
  rows.forEach(r => { const m = r.it.market; mv[m] = (mv[m] || 0) + r.val; pnlTot += r.pnl; pnlBase += r.qty * r.cost; });
  const pnlPct = pnlBase ? (pnlTot / pnlBase * 100) : 0;

  // 最佳 / 最差
  const sorted = rows.slice().sort((a, b) => b.px.changePct - a.px.changePct);
  const best = sorted[0], worst = sorted[sorted.length - 1];
  const markets = new Set(rows.map(r => r.it.market));
  const alertItems = rows.filter(r => Math.abs(r.px.changePct) >= 3);

  let txt = '';
  if (kind === 'watch') {
    txt += `【今日盯盘 · ${d}】\n`;
    txt += `账户共持有 ${rows.length} 个标的，横跨 ${Array.from(markets).map(m => MARKET_META[m].name).join(' / ')}。\n`;
    Object.keys(mv).forEach(m => { txt += `· ${MARKET_META[m].flag}${MARKET_META[m].name}市值：${fmt(m, mv[m])}\n`; });
    txt += `\n▶ 盘中异动（涨跌幅≥3%）：\n`;
    if (alertItems.length) {
      alertItems.forEach(r => {
        const cls = r.px.changePct >= 0 ? '↑' : '↓';
        txt += `  ${cls} ${r.it.name}(${r.it.sym}) ${fmtPct(r.px.changePct)} 现价 ${fmt(r.it.market, r.px.price)}\n`;
      });
    } else { txt += '  暂无大幅波动标的，盘面平稳。\n'; }
    txt += `\n▶ 持仓明细：\n`;
    rows.forEach(r => {
      const cls = r.px.changePct >= 0 ? '↑' : '↓';
      txt += `  ${cls} ${r.it.name} 持仓${r.qty} 现价${fmt(r.it.market, r.px.price)} ${fmtPct(r.px.changePct)} 市值${fmt(r.it.market, r.val)}\n`;
    });
    txt += `\n（盯盘数据由本地模拟生成，仅供演示）`;
  } else {
    state.reportCount++;
    txt += `【每日复盘 · ${d}】\n`;
    txt += `▶ 账户总览：\n`;
    Object.keys(mv).forEach(m => { txt += `   · ${MARKET_META[m].name}市值 ${fmt(m, mv[m])}\n`; });
    const cls = pnlTot >= 0 ? '盈利' : '亏损';
    txt += `▶ 当日${cls}：${fmt(Object.keys(mv)[0] || 'A', Math.abs(pnlTot))}（${fmtPct(pnlPct)}）\n`;
    txt += `▶ 最佳表现：${best.it.name} ${fmtPct(best.px.changePct)}\n`;
    txt += `▶ 最弱表现：${worst.it.name} ${fmtPct(worst.px.changePct)}\n`;
    // 板块分布
    const sec = {}; rows.forEach(r => sec[r.it.sector] = (sec[r.it.sector] || 0) + r.val);
    const topSec = Object.entries(sec).sort((a, b) => b[1] - a[1])[0];
    txt += `▶ 市值集中板块：${topSec[0]}（占比 ${(topSec[1] / Object.values(mv).reduce((a, b) => a + b, 0) * 100).toFixed(1)}%）\n`;
    txt += `\n▶ 一句话复盘：\n`;
    txt += `   今日组合${cls} ${fmtPct(pnlPct)}，由 ${best.it.name} 领涨、`;
    txt += `${worst.it.name} 拖累${worst.px.changePct < 0 ? '' : ''}。${alertItems.length ? `注意 ${alertItems.map(a => a.it.name).join('、')} 波动较大，` : ''}`;
    txt += `组合横跨 ${markets.size} 个市场，分散度${markets.size >= 3 ? '优秀' : '一般'}。\n`;
    txt += `\n⚠ 风险提示：以上为算法模拟演示，不构成任何投资建议。投资有风险，决策需独立判断。\n`;
    saveState();
  }
  // 转义用于 HTML 显示
  const esc = txt.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/↑|↑/g, '↑').replace(/（涨/g, '（<span class="r-up">涨').replace(/（跌/g, '（<span class="r-down">跌');
  // 简单的涨/跌高亮（针对带 ± 的百分号）
  const html = txt
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/(\+?\d+\.\d+%)/g, m => `<span class="${m.startsWith('-') ? 'r-down' : 'r-up'}">${m}</span>`)
    .replace(/\n/g, '<br>');
  document.getElementById('report-area').innerHTML = html;
  document.getElementById('report-actions').style.display = 'flex';
  lastReportText = txt;

  // 与成就联动（盯盘/复盘计数已在上面处理）
  if (kind === 'watch') { state.watchCount++; saveState(); }
  renderTopUser();
  if (document.querySelector('.tab.active').dataset.tab === 'tab3') renderTab3();
}

function exportReport() {
  if (!lastReportText) return;
  const blob = new Blob([lastReportText], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `投资报告_${todayStr()}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ================= Tab3: 登录 / 成就 / 榜 ================= */
function renderTopUser() {
  const box = document.getElementById('top-user');
  if (state.user) {
    box.innerHTML = `<span class="uname">${state.user.name}</span><div class="avatar">${state.user.name[0]}</div>`;
  } else {
    box.innerHTML = `<button class="btn" id="top-login">登录</button>`;
    const b = document.getElementById('top-login');
    if (b) b.onclick = () => setTab('tab3');
  }
}
function renderLogin() {
  const box = document.getElementById('login-area');
  if (!state.user) {
    // 弹窗模式：只渲染「登录 / 注册」触发按钮，点击后再弹出 Authing Guard 模态框
    box.innerHTML =
      '<div class="login-trigger">' +
        '<button class="btn btn-primary btn-lg" id="login-open-btn">登录 / 注册</button>' +
        '<div class="hint" id="login-hint">点击下方按钮，通过 Authing Guard 弹窗完成登录 / 注册（支持邮箱、用户名、微信等，界面为中文）。</div>' +
      '</div>';
    const btn = document.getElementById('login-open-btn');
    try {
      // 预挂载 Guard（弹窗模式需先 start 再 show，才能正常弹出）
      window.Auth.ensureReady(onAuth);
      btn.onclick = () => window.Auth.openLogin(onAuth);
    } catch (e) {
      const hint = document.getElementById('login-hint');
      if (hint) hint.innerHTML = '<span style="color:var(--down)">认证组件未加载：' + (e && e.message ? e.message : e) + '</span>';
      btn.disabled = true;
    }
  } else {
    box.innerHTML = loginInfoHTML(state.user);
    const lo = document.getElementById('lo-btn');
    if (lo) lo.onclick = handleLogout;
  }
}

// Guard 登录/注册成功回调
function onAuth(user) {
  syncUser(user);
  renderLogin();
  renderTopUser();
  renderAch();
}

// 登录后的用户信息面板
function loginInfoHTML(u) {
  const streak = new Set(u.dates).size;
  return `
    <div class="login-form" style="align-items:center">
      <div class="avatar" style="width:46px;height:46px;font-size:18px">${(u.name || u.id || '?')[0]}</div>
      <div class="user-info" style="flex:1">
        <div class="ui-pill"><span>昵称</span><b>${u.name}</b></div>
        <div class="ui-pill"><span>邮箱</span><b>${u.email || '-'}</b></div>
        <div class="ui-pill"><span>用户 ID</span><b style="font-size:13px">${u.id || '-'}</b></div>
        <div class="ui-pill"><span>Token 过期</span><b style="font-size:13px">${formatExpiry(u.tokenExpiredAt)}</b></div>
        <div class="ui-pill"><span>访问令牌</span><b style="font-size:11px">${u.tokenMasked || '-'}</b></div>
        <div class="ui-pill"><span>加入日期</span><b>${u.joined}</b></div>
        <div class="ui-pill"><span>累计登录</span><b>${u.logins} 次</b></div>
        <div class="ui-pill"><span>登录天数</span><b>${streak} 天</b></div>
        <div class="ui-pill"><span>生成复盘</span><b>${state.reportCount} 份</b></div>
        <div class="ui-pill"><span>当前成就</span><b>${computeAch().filter(a => a.unlocked).length}/${ACHS.length}</b></div>
      </div>
      <button class="btn" id="lo-btn">退出</button>
    </div>`;
}

// 把 Authing（Guard）返回的用户同步进本地成就状态（记录登录天数/次数）
function syncUser(u) {
  const d = todayStr();
  const prev = (state.user && state.user.id === u.id) ? state.user : null;
  const dates = (prev && prev.dates) || [];
  if (!dates.includes(d)) dates.push(d);
  state.user = {
    name: u.nickname || u.email || u.username || u.id,
    email: u.email || null,
    username: u.username || null,
    id: u.id,
    tokenMasked: u.token ? maskToken(u.token) : null,
    tokenExpiredAt: u.tokenExpiredAt || u.expireAt || u.tokenExpiresAt || null,
    joined: (prev && prev.joined) || d,
    logins: (prev ? prev.logins : 0) + 1,
    dates,
  };
  saveState();
}
function maskToken(t) { return t.length > 14 ? t.slice(0, 6) + '…' + t.slice(-4) : t; }
function formatExpiry(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleString('zh-CN', { hour12: false });
}
async function handleLogout() {
  if (window.Auth) await window.Auth.logout();
  state.user = null; saveState(); renderLogin(); renderTopUser();
}
function renderAch() {
  const box = document.getElementById('ach-grid');
  box.innerHTML = computeAch().map(a =>
    `<div class="ach ${a.unlocked ? 'unlocked' : ''}">
      <div class="ico">${a.ico}</div>
      <div><div class="a-name">${a.name}</div><div class="a-desc">${a.desc}</div></div>
    </div>`).join('');
}
function renderLeaderboard() {
  const box = document.getElementById('leaderboard');
  const list = buildLeaderboard();
  box.innerHTML = list.map((u, i) =>
    `<div class="lb-row ${u.me ? 'me' : ''}">
      <div class="lb-rank ${i < 3 ? 'top' : ''}">${i + 1}</div>
      <div class="lb-name">${u.name}${u.me ? ' （你）' : ''}</div>
      <div class="lb-score">${u.score}</div>
    </div>`).join('');
}
function renderTab3() { renderLogin(); renderAch(); renderLeaderboard(); }

/* ================= 初始化 ================= */
function init() {
  document.querySelectorAll('.tab').forEach(t => t.onclick = () => setTab(t.dataset.tab));
  renderFilters();
  document.getElementById('search-input').oninput = renderResults;
  document.getElementById('btn-watch').onclick = () => generateReport('watch');
  document.getElementById('btn-review').onclick = () => generateReport('review');
  document.getElementById('btn-export').onclick = exportReport;
  renderReportHeader();
  renderResults();
  renderHoldings();
  renderTopUser();
}
document.addEventListener('DOMContentLoaded', init);
