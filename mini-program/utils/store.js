/* 本地状态持久化（对应 Web 版 localStorage，改用 wx.setStorageSync）。
   状态：{ user, holdings, reportCount, watchCount } */
const STORE_KEY = 'invest_dashboard_v1';

function defaultState() {
  return {
    user: null,        // { name, email, id, tokenMasked, tokenExpiredAt, joined, logins, dates:[] }
    holdings: [],      // [{ sym, qty, cost }]
    reportCount: 0,
    watchCount: 0,
  };
}

let _state = null;

function loadState() {
  try {
    const raw = wx.getStorageSync(STORE_KEY);
    if (!raw) return defaultState();
    const s = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const merged = Object.assign(defaultState(), s);
    if (!Array.isArray(merged.holdings)) merged.holdings = [];
    if (!Array.isArray(merged.user && merged.user.dates)) {
      if (merged.user) merged.user.dates = [];
    }
    return merged;
  } catch (e) { return defaultState(); }
}

// 单例：页面直接读写 getState() 返回的对象，改完调用 save()
function getState() {
  if (!_state) _state = loadState();
  return _state;
}
function save() {
  try { wx.setStorageSync(STORE_KEY, _state); } catch (e) {}
}
function reset() {
  _state = defaultState();
  save();
  return _state;
}

module.exports = { STORE_KEY, defaultState, getState, save, reset };
