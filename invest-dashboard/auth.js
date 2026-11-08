/* auth.js — 基于 Authing Guard 的登录/注册封装（弹窗 modal 模式）
 * 组件：https://cdn.authing.co/packages/guard/5.2.0/guard.min.js
 * UMD 全局名是 GuardFactory，构造器为 new GuardFactory.Guard({...})。
 * 弹窗模式：构造参数 mode:'modal'，用 guard.show() 打开、guard.hide() 关闭，
 * 登录/注册成功后 start() 的 Promise 与 .on('login'/'register') 事件都会给出用户信息。
 * 暴露 window.Auth：ensureReady(onAuth) / openLogin(onAuth) / logout() / getCurrentUser()
 */
(function () {
  'use strict';

  const AUTHING_APP_ID = '69ba3eccdb057f1398c742c5';
  const AUTHING_APP_HOST = 'https://weinvest.authing.cn';
  const USER_KEY = 'authing_user_v1';
  const ROOT_ID = 'guard-modal-root';

  let _guard = null;
  let _lastAuthMs = 0; // 去重：同一批 login/register 事件只处理一次

  function persist(user) { try { localStorage.setItem(USER_KEY, JSON.stringify(user)); } catch (e) {} return user; }
  function readLocal() { try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch (e) { return null; } }

  // 确保 Guard 实例存在（弹窗模式只创建并挂载一次）
  function ensureGuard(onAuth) {
    if (_guard) return _guard;
    if (typeof GuardFactory === 'undefined' || !GuardFactory.Guard) {
      throw new Error('Authing Guard 未加载（请检查网络或 CDN 是否可达）');
    }
    // 弹窗需要一个挂载容器；modal 模式下可见表单会以遮罩形式 portal 到 body
    let root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement('div');
      root.id = ROOT_ID;
      document.body.appendChild(root);
    }
    _guard = new GuardFactory.Guard({
      appId: AUTHING_APP_ID,
      appHost: AUTHING_APP_HOST,
      host: AUTHING_APP_HOST, // 与官方文档字段保持一致，双写兼容
      lang: 'zh-CN',
      mode: 'modal',
    });
    const cb = (user) => {
      const now = Date.now();
      if (now - _lastAuthMs < 1000) return; // 去重，避免 login+register 重复计数
      _lastAuthMs = now;
      try {
        if (_guard && typeof _guard.hide === 'function') { try { _guard.hide(); } catch (e) {} } // 登录成功关闭弹窗
        if (user) onAuth(user);
      } catch (e) { console.error(e); }
    };
    if (typeof _guard.on === 'function') {
      _guard.on('login', cb);
      _guard.on('register', cb);
    }
    if (typeof _guard.start === 'function') {
      // 预挂载（不弹出），登录成功时 resolve 出用户信息
      _guard.start('#' + ROOT_ID)
        .then((user) => cb(user))
        .catch((err) => console.error('Guard start error:', err));
    }
    return _guard;
  }

  // 预挂载 Guard（在渲染登录按钮时调用，使 start 先完成，show 才能正常弹出）
  function ensureReady(onAuth) { return ensureGuard(onAuth); }

  // 点击「登录 / 注册」时调用：确保实例已挂载并弹出模态框
  function openLogin(onAuth) {
    const g = ensureGuard(onAuth);
    if (g && typeof g.show === 'function') {
      g.show();
    } else if (g && typeof g.start === 'function') {
      g.start('#' + ROOT_ID).catch((e) => console.error(e));
    }
  }

  async function logout() {
    try { if (_guard && typeof _guard.logout === 'function') await _guard.logout(); } catch (e) {}
    // 兜底：清理 Authing 在 localStorage 中写入的会话（含 Guard、用户态）
    try {
      Object.keys(localStorage).forEach(k => { if (k.indexOf('authing') === 0) localStorage.removeItem(k); });
    } catch (e) {}
    _guard = null;
  }

  function getCurrentUser() { return readLocal(); }

  window.Auth = { ensureReady, openLogin, logout, getCurrentUser };
})();
