const store = require('../../utils/store.js');
const E = require('../../utils/engine.js');

Page({
  data: {
    dateStr: '',
    holdingCount: 0,
    watchCount: 0,
    reportCount: 0,
    hasReport: false,
    reportKind: '',
    reportText: '',
    reportLines: [],
  },

  onShow() { this.refreshMeta(); },

  refreshMeta() {
    const s = store.getState();
    this.setData({
      dateStr: E.todayStr(),
      holdingCount: s.holdings.length,
      watchCount: s.watchCount,
      reportCount: s.reportCount,
    });
  },

  generate(kind) {
    const s = store.getState();
    if (!s.holdings.length) {
      wx.showToast({ title: '请先在「标的搜索」添加持仓', icon: 'none' });
      this.setData({ hasReport: false, reportText: '', reportLines: [] });
      return;
    }
    const result = E.buildReport(s, kind);
    if (kind === 'watch') s.watchCount += 1;
    else s.reportCount += 1;
    store.save();
    this.setData({
      hasReport: true,
      reportKind: kind === 'watch' ? '今日盯盘' : '每日复盘',
      reportText: result.text,
      reportLines: result.lines,
      watchCount: s.watchCount,
      reportCount: s.reportCount,
      holdingCount: s.holdings.length,
    });
  },

  onWatchTap() { this.generate('watch'); },
  onReviewTap() { this.generate('review'); },

  onCopyTap() {
    if (!this.data.reportText) return;
    wx.setClipboardData({
      data: this.data.reportText,
      success() { wx.showToast({ title: '报告已复制', icon: 'success' }); },
    });
  },
});
