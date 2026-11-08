const store = require('../../utils/store.js');
const E = require('../../utils/engine.js');

function maskToken(t) {
  return t.length > 14 ? t.slice(0, 6) + '…' + t.slice(-4) : t;
}

Page({
  data: {
    loggedIn: false,
    userName: '',
    initial: '?',
    infoPills: [],
    achList: [],
    achUnlocked: 0,
    achTotal: 0,
    leaderboard: [],
    showLoginModal: false,
    loginMode: 'wechat',
    nickname: '',
  },

  onShow() { this.render(); },

  render() {
    const s = store.getState();
    const u = s.user;
    const achList = E.computeAch(s);
    const unlocked = achList.filter(a => a.unlocked).length;
    const leaderboard = E.buildLeaderboard(s);
    const infoPills = u ? [
      { label: '昵称',       value: u.name },
      { label: '邮箱',       value: u.email || '-' },
      { label: '用户 ID',    value: u.id || '-' },
      { label: 'Token 过期', value: u.tokenExpiredAt || '-' },
      { label: '访问令牌',   value: u.tokenMasked || '-' },
      { label: '加入日期',   value: u.joined },
      { label: '累计登录',   value: u.logins + ' 次' },
      { label: '登录天数',   value: E.distinctDays(s) + ' 天' },
      { label: '生成复盘',   value: s.reportCount + ' 份' },
      { label: '当前成就',   value: unlocked + '/' + achList.length },
    ] : [];
    this.setData({
      loggedIn: !!u,
      userName: u ? u.name : '',
      initial: u && u.name ? u.name[0] : '?',
      infoPills: infoPills,
      achList: achList,
      achUnlocked: unlocked,
      achTotal: achList.length,
      leaderboard: leaderboard,
    });
  },

  onOpenLogin() { this.setData({ showLoginModal: true }); },
  onCloseLogin() { this.setData({ showLoginModal: false }); },
  onSwitchMode(event) { this.setData({ loginMode: event.currentTarget.dataset.mode }); },
  onNicknameInput(event) { this.setData({ nickname: event.detail.value }); },

  // 微信快捷登录：调用 wx.login 获取临时凭证；静态演示版无后端，失败时本地兜底
  onWechatLogin() {
    const that = this;
    wx.login({
      success() { that.doLogin('微信用户', 'wechat_user'); },
      fail() { that.doLogin('微信用户', 'wechat_user'); },
    });
  },

  onAccountLogin() {
    const name = (this.data.nickname || '').trim();
    if (!name) { wx.showToast({ title: '请输入昵称', icon: 'none' }); return; }
    this.doLogin(name, 'account:' + name);
  },

  // 与 Web 版 syncUser 一致：同 ID 累积登录次数与登录天数
  doLogin(name, seed) {
    const s = store.getState();
    const d = E.todayStr();
    const id = 'u_' + E.hashStr(seed).toString(16).padStart(8, '0');
    const prev = (s.user && s.user.id === id) ? s.user : null;
    const dates = (prev && prev.dates) ? prev.dates.slice() : [];
    if (dates.indexOf(d) < 0) dates.push(d);
    const token = 'at_' + E.hashStr(seed + '|token').toString(16) + E.hashStr(d).toString(16);
    const expired = E.fmtTime(new Date(Date.now() + 2 * 60 * 60 * 1000));
    s.user = {
      name: name,
      email: null,
      username: seed.indexOf('account:') === 0 ? name : null,
      id: id,
      tokenMasked: maskToken(token),
      tokenExpiredAt: expired,
      joined: (prev && prev.joined) || d,
      logins: (prev ? prev.logins : 0) + 1,
      dates: dates,
    };
    store.save();
    this.setData({ showLoginModal: false });
    this.render();
    wx.showToast({ title: '登录成功', icon: 'success' });
  },

  onLogout() {
    const that = this;
    wx.showModal({
      title: '退出登录',
      content: '确定退出当前账号吗？本地持仓与成就数据会保留。',
      success(res) {
        if (!res.confirm) return;
        const s = store.getState();
        s.user = null;
        store.save();
        that.render();
      },
    });
  },
});
