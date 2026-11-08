const store = require('../../utils/store.js');
const E = require('../../utils/engine.js');
const MARKET_META = E.MARKET_META;
const MARKET_DATA = E.MARKET_DATA;
const DATA_MAP = E.DATA_MAP;

const FILTERS = [
  { key: 'ALL',  label: '全部' },
  { key: 'A',    label: 'A股' },
  { key: 'HK',   label: '港股' },
  { key: 'US',   label: '美股' },
  { key: 'FUND', label: '基金' },
];

Page({
  data: {
    filters: [],
    keyword: '',
    curFilter: 'ALL',
    dateStr: '',
    results: [],
    holdings: [],
    holdingCount: 0,
    summary: [],
  },

  onLoad() {
    this.setData({ dateStr: E.todayStr(), filters: this.buildFilters('ALL') });
  },

  onShow() { this.refresh(); },

  buildFilters(curFilter) {
    return FILTERS.map(f => ({ key: f.key, label: f.label, active: f.key === curFilter }));
  },

  refresh() { this.refreshResults(); this.refreshHoldings(); },

  /* ---- 搜索结果 ---- */
  refreshResults() {
    const s = store.getState();
    const q = (this.data.keyword || '').trim().toLowerCase();
    let list = MARKET_DATA.slice();
    if (this.data.curFilter === 'FUND') {
      list = list.filter(d => d.type === 'fund');
    } else if (this.data.curFilter !== 'ALL') {
      list = list.filter(d => d.market === this.data.curFilter);
    }
    if (q) {
      list = list.filter(d => d.name.toLowerCase().indexOf(q) >= 0 || d.sym.toLowerCase().indexOf(q) >= 0);
    }
    list = list.slice(0, 40);
    const d = E.todayStr();
    const results = list.map(it => {
      const px = E.priceOf(it, d);
      const held = !!s.holdings.find(h => h.sym === it.sym);
      return {
        sym: it.sym,
        name: it.name,
        sector: it.sector,
        marketName: MARKET_META[it.market].name,
        tagText: it.type === 'fund' ? '基金' : MARKET_META[it.market].flag,
        isFund: it.type === 'fund',
        priceText: E.fmt(it.market, px.price),
        chgText: E.fmtPct(px.changePct),
        chgClass: px.changePct >= 0 ? 'up' : 'down',
        held: held,
        heldText: held ? '已加' : '加入',
      };
    });
    this.setData({ results: results });
  },

  onFilterTap(event) {
    const key = event.currentTarget.dataset.key;
    this.setData({ curFilter: key, filters: this.buildFilters(key) });
    this.refreshResults();
  },

  onKeywordInput(event) {
    this.setData({ keyword: event.detail.value });
    this.refreshResults();
  },

  onAddTap(event) {
    const sym = event.currentTarget.dataset.sym;
    const s = store.getState();
    if (s.holdings.find(h => h.sym === sym)) {
      wx.showToast({ title: '已在持仓中', icon: 'none' });
      return;
    }
    const it = DATA_MAP[sym];
    const cost = it ? E.priceOf(it, E.todayStr()).price : 0; // 默认成本 = 加入时现价
    s.holdings.push({ sym: sym, qty: 0, cost: cost });
    store.save();
    wx.showToast({ title: '已加入持仓', icon: 'success' });
    this.refreshResults();
    this.refreshHoldings();
  },

  /* ---- 持仓 ---- */
  refreshHoldings() {
    const s = store.getState();
    const d = E.todayStr();
    const holdings = s.holdings.map(h => {
      const it = DATA_MAP[h.sym];
      if (!it) return null;
      const px = E.priceOf(it, d);
      const val = h.qty * px.price;
      const pnl = h.qty * (px.price - h.cost);
      return {
        sym: h.sym,
        name: it.name,
        flag: MARKET_META[it.market].flag,
        qty: h.qty,
        cost: h.cost,
        priceText: E.fmt(it.market, px.price),
        chgText: E.fmtPct(px.changePct),
        chgClass: px.changePct >= 0 ? 'up' : 'down',
        valText: E.fmt(it.market, val),
        pnlText: '盈亏 ' + E.fmt(it.market, pnl),
        pnlClass: pnl >= 0 ? 'up' : 'down',
      };
    }).filter(Boolean);

    // 按市场币种分组汇总
    const groups = {};
    s.holdings.forEach(h => {
      const it = DATA_MAP[h.sym];
      if (!it) return;
      const m = it.market;
      const px = E.priceOf(it, d);
      if (!groups[m]) groups[m] = { val: 0, qty: 0, cost: 0, pnl: 0 };
      groups[m].val += h.qty * px.price;
      groups[m].qty += h.qty;
      groups[m].cost += h.qty * h.cost;
      groups[m].pnl += h.qty * (px.price - h.cost);
    });
    const summary = Object.keys(groups).map(m => ({
      name: MARKET_META[m].name,
      flag: MARKET_META[m].flag,
      valText: E.fmt(m, groups[m].val),
      pnlText: '盈亏 ' + E.fmt(m, groups[m].pnl),
      pnlClass: groups[m].pnl >= 0 ? 'up' : 'down',
    }));

    this.setData({ holdings: holdings, holdingCount: s.holdings.length, summary: summary });
  },

  // 输入过程中只写状态，不 setData，避免输入光标被重置
  onQtyInput(event) {
    const sym = event.currentTarget.dataset.sym;
    const s = store.getState();
    const h = s.holdings.find(x => x.sym === sym);
    if (h) { h.qty = Math.max(0, Math.floor(Number(event.detail.value) || 0)); store.save(); }
  },

  onCostInput(event) {
    const sym = event.currentTarget.dataset.sym;
    const s = store.getState();
    const h = s.holdings.find(x => x.sym === sym);
    if (h) { h.cost = Math.max(0, Number(event.detail.value) || 0); store.save(); }
  },

  onInputBlur() { this.refreshHoldings(); },

  onRemoveTap(event) {
    const sym = event.currentTarget.dataset.sym;
    const it = DATA_MAP[sym];
    const name = it ? it.name : sym;
    const that = this;
    wx.showModal({
      title: '移除持仓',
      content: '确定移除「' + name + '」吗？',
      success(res) {
        if (!res.confirm) return;
        const s = store.getState();
        s.holdings = s.holdings.filter(h => h.sym !== sym);
        store.save();
        that.refreshResults();
        that.refreshHoldings();
      },
    });
  },
});
