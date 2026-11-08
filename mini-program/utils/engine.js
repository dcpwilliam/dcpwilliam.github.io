/* 业务引擎：确定性行情模拟、格式化、成就、成就榜、盯盘/复盘报告。
   与 Web 版 invest-dashboard/app.js 的算法完全一致（去掉 DOM 依赖）。 */
const { MARKET_META, MARKET_DATA, DATA_MAP } = require('./market-data.js');

/* ---------------- 确定性伪随机行情 ---------------- */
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
function pad2(n) { return String(n).padStart(2, '0'); }
function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function fmtTime(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
    ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
}
function priceDecimals(item) { return item.base >= 100 ? 2 : 3; }

// 返回某标的在指定日期的行情（与 Web 版同种子，结果一致）
function priceOf(item, dateStr) {
  const seed = hashStr(item.sym + '|' + dateStr);
  const rng = mulberry32(seed);
  const changePct = (rng() * 2 - 1) * 0.05;            // ±5%
  const prevClose = item.base;
  const price = +(prevClose * (1 + changePct)).toFixed(priceDecimals(item));
  const n = 24, series = [];
  let p = prevClose * (1 + (rng() - 0.5) * 0.02);
  for (let i = 0; i < n; i++) {
    p *= (1 + (rng() - 0.5) * 0.012);
    series.push(+p.toFixed(priceDecimals(item)));
  }
  series[n - 1] = price;
  const open = series[0];
  const high = Math.max.apply(null, series), low = Math.min.apply(null, series);
  return { price, prevClose, changePct: +(changePct * 100).toFixed(2), series, open, high, low };
}

/* ---------------- 格式化（不依赖 Intl，兼容小程序 JSCore） ---------------- */
function formatNumber(v) {
  const neg = v < 0;
  const parts = Math.abs(v).toFixed(2).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + parts.join('.');
}
function fmt(market, val) {
  const meta = MARKET_META[market] || MARKET_META.A;
  return meta.ccy + formatNumber(val);
}
function fmtPct(p) { return (p >= 0 ? '+' : '') + p.toFixed(2) + '%'; }

/* ---------------- 成就定义 ---------------- */
const ACHS = [
  { id:'first',   ico:'📌', name:'初次建仓', desc:'添加第一个持仓',       check: s => s.holdings.length >= 1 },
  { id:'multi',   ico:'🌐', name:'多元配置', desc:'持仓覆盖 A股/港股/美股', check: s => {
      const set = {}; s.holdings.forEach(h => { const it = DATA_MAP[h.sym]; if (it) set[it.market] = 1; });
      return !!set.A && !!set.HK && !!set.US;
    } },
  { id:'fund',    ico:'🧺', name:'基金投资者', desc:'持有至少 1 只基金', check: s => s.holdings.some(h => { const it = DATA_MAP[h.sym]; return it && it.type === 'fund'; }) },
  { id:'hk',      ico:'港', name:'港股通',   desc:'持有港股标的',       check: s => s.holdings.some(h => { const it = DATA_MAP[h.sym]; return it && it.market === 'HK'; }) },
  { id:'us',      ico:'美', name:'美股玩家', desc:'持有美股标的',       check: s => s.holdings.some(h => { const it = DATA_MAP[h.sym]; return it && it.market === 'US'; }) },
  { id:'diverse', ico:'📚', name:'稳健组合', desc:'持有 ≥ 5 个标的',    check: s => s.holdings.length >= 5 },
  { id:'watch',   ico:'👀', name:'盯盘新手', desc:'生成 1 份盯盘',      check: s => s.watchCount >= 1 },
  { id:'review',  ico:'📝', name:'复盘达人', desc:'生成 5 份复盘',      check: s => s.reportCount >= 5 },
  { id:'million', ico:'💎', name:'百万身家', desc:'组合市值(模拟)超 ¥100万', check: s => totalValue(s) >= 1000000 },
  { id:'streak',  ico:'🔥', name:'持之以恒', desc:'累计登录 ≥ 3 天',    check: s => distinctDays(s) >= 3 },
];
function distinctDays(s) {
  const map = {}; ((s.user && s.user.dates) || []).forEach(d => { map[d] = 1; });
  return Object.keys(map).length;
}
function computeAch(state) {
  return ACHS.map(a => {
    let unlocked = false;
    try { unlocked = !!a.check(state); } catch (e) { unlocked = false; }
    return { id: a.id, ico: a.ico, name: a.name, desc: a.desc, unlocked };
  });
}
function achScore(state) {
  return computeAch(state).filter(a => a.unlocked).length * 100 +
    state.reportCount * 10 + state.holdings.length * 5;
}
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
function buildLeaderboard(state) {
  const me = { name: (state.user && state.user.name) || '我', score: achScore(state), me: true };
  const list = MOCK_USERS.map(u => ({ name: u.name, score: u.score, me: false }));
  list.push(me);
  list.sort((a, b) => b.score - a.score);
  return list.map((u, i) => ({ rank: i + 1, name: u.name, score: u.score, me: u.me, top: i < 3 }));
}

/* ---------------- 盯盘 / 复盘报告 ---------------- */
function reportRows(state, d) {
  return state.holdings.map(h => {
    const it = DATA_MAP[h.sym];
    if (!it) return null;
    const px = priceOf(it, d);
    return { it, px, qty: h.qty, cost: h.cost, val: h.qty * px.price, pnl: h.qty * (px.price - h.cost) };
  }).filter(Boolean);
}

function buildReport(state, kind) {
  const rows = reportRows(state, todayStr());
  const d = todayStr();
  if (!rows.length) {
    const t = '【' + (kind === 'watch' ? '今日盯盘' : '每日复盘') + ' · ' + d + '】\n暂无有效持仓，请先在「标的搜索」中添加标的。';
    return { text: t, lines: toLines(t) };
  }
  const mv = {}; let pnlTot = 0, pnlBase = 0;
  rows.forEach(r => { const m = r.it.market; mv[m] = (mv[m] || 0) + r.val; pnlTot += r.pnl; pnlBase += r.qty * r.cost; });
  const pnlPct = pnlBase ? (pnlTot / pnlBase * 100) : 0;
  const sorted = rows.slice().sort((a, b) => b.px.changePct - a.px.changePct);
  const best = sorted[0], worst = sorted[sorted.length - 1];
  const marketNames = [];
  Object.keys(mv).forEach(m => { if (marketNames.indexOf(MARKET_META[m].name) < 0) marketNames.push(MARKET_META[m].name); });
  const alertItems = rows.filter(r => Math.abs(r.px.changePct) >= 3);
  const marketKeys = Object.keys(mv);

  let txt = '';
  if (kind === 'watch') {
    txt += '【今日盯盘 · ' + d + '】\n';
    txt += '账户共持有 ' + rows.length + ' 个标的，横跨 ' + marketNames.join(' / ') + '。\n';
    marketKeys.forEach(m => { txt += '· ' + MARKET_META[m].name + '市值：' + fmt(m, mv[m]) + '\n'; });
    txt += '\n▶ 盘中异动（涨跌幅≥3%）：\n';
    if (alertItems.length) {
      alertItems.forEach(r => {
        const mark = r.px.changePct >= 0 ? '↑' : '↓';
        txt += '  ' + mark + ' ' + r.it.name + '(' + r.it.sym + ') ' + fmtPct(r.px.changePct) + ' 现价 ' + fmt(r.it.market, r.px.price) + '\n';
      });
    } else { txt += '  暂无大幅波动标的，盘面平稳。\n'; }
    txt += '\n▶ 持仓明细：\n';
    rows.forEach(r => {
      const mark = r.px.changePct >= 0 ? '↑' : '↓';
      txt += '  ' + mark + ' ' + r.it.name + ' 持仓' + r.qty + ' 现价' + fmt(r.it.market, r.px.price) +
        ' ' + fmtPct(r.px.changePct) + ' 市值' + fmt(r.it.market, r.val) + '\n';
    });
    txt += '\n（盯盘数据由本地模拟生成，仅供演示）';
  } else {
    txt += '【每日复盘 · ' + d + '】\n';
    txt += '▶ 账户总览：\n';
    marketKeys.forEach(m => { txt += '   · ' + MARKET_META[m].name + '市值 ' + fmt(m, mv[m]) + '\n'; });
    const cls = pnlTot >= 0 ? '盈利' : '亏损';
    txt += '▶ 当日' + cls + '：' + fmt(marketKeys[0] || 'A', Math.abs(pnlTot)) + '（' + fmtPct(pnlPct) + '）\n';
    txt += '▶ 最佳表现：' + best.it.name + ' ' + fmtPct(best.px.changePct) + '\n';
    txt += '▶ 最弱表现：' + worst.it.name + ' ' + fmtPct(worst.px.changePct) + '\n';
    const sec = {}; rows.forEach(r => sec[r.it.sector] = (sec[r.it.sector] || 0) + r.val);
    const secEntries = Object.keys(sec).map(k => ({ k, v: sec[k] })).sort((a, b) => b.v - a.v);
    const topSec = secEntries[0] || { k: '-', v: 0 };
    let mvTotal = 0; marketKeys.forEach(m => { mvTotal += mv[m]; });
    const share = mvTotal ? (topSec.v / mvTotal * 100).toFixed(1) : '0.0';
    txt += '▶ 市值集中板块：' + topSec.k + '（占比 ' + share + '%）\n';
    txt += '\n▶ 一句话复盘：\n';
    txt += '   今日组合' + cls + ' ' + fmtPct(pnlPct) + '，由 ' + best.it.name + ' 领涨、';
    txt += worst.it.name + ' 拖累。' + (alertItems.length ? '注意 ' + alertItems.map(a => a.it.name).join('、') + ' 波动较大，' : '');
    txt += '组合横跨 ' + marketKeys.length + ' 个市场，分散度' + (marketKeys.length >= 3 ? '优秀' : '一般') + '。\n';
    txt += '\n⚠ 风险提示：以上为算法模拟演示，不构成任何投资建议。投资有风险，决策需独立判断。\n';
  }
  return { text: txt, lines: toLines(txt) };
}

// 把纯文本拆成带色调的行，供 WXML 渲染（涨红跌绿）
function toLines(text) {
  return text.split('\n').map((t, i) => {
    let tone = 'plain';
    const m = t.match(/(-?\d+\.\d+%)/);
    if (m) tone = m[1].indexOf('-') === 0 ? 'down' : 'up';
    else if (t.indexOf('【') === 0 || t.indexOf('▶') === 0) tone = 'head';
    // 行首缩进改用全角空格，避免小程序渲染时折叠 ASCII 空格
    const display = t.replace(/^( +)/, m => '\u3000'.repeat(m.length));
    return { id: i, text: t, display: display, tone: tone };
  });
}

module.exports = {
  MARKET_META, MARKET_DATA, DATA_MAP,
  hashStr, mulberry32, todayStr, fmtTime, pad2, priceOf,
  formatNumber, fmt, fmtPct,
  ACHS, computeAch, achScore, totalValue, distinctDays, buildLeaderboard,
  buildReport,
};
