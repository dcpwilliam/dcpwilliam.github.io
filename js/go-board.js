/* 通用围棋互动棋盘 · 支持自由摆棋与死活题挑战 */
(function () {
  'use strict';

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function isStar(size, r, c) {
    const edge = size <= 9 ? 2 : 3;
    const mid = Math.floor(size / 2);
    return (r === edge || r === mid || r === size - 1 - edge) &&
      (c === edge || c === mid || c === size - 1 - edge);
  }
  function emptyBoard(size) {
    return Array.from({ length: size }, function () { return Array(size).fill(null); });
  }

  /* GoBoard.mount(container, options) -> instance
     options:
       size      棋盘路数，默认 9
       setup     { black: [[r,c], ...], white: [[r,c], ...] } 初始棋子（0 基坐标）
       player    题目模式限定执子颜色 'black' | 'white'；不传则为自由模式
       goal      { type: 'capture' | 'eyes', targets: [[r,c]], solutions: [[r,c]] }
       title     面板标题
       desc      题目说明
       hints     渐进提示数组
       explain   成功后的解析
       onSuccess 成功回调
   */
  function GoBoard(container, options) {
    this.container = container;
    const o = options || {};
    this.size = o.size || 9;
    this.setup = o.setup || {};
    this.player = o.player || null;
    this.goal = o.goal || null;
    this.title = o.title || '围棋小棋盘';
    this.desc = o.desc || '';
    this.hints = o.hints || [];
    this.explain = o.explain || '';
    this.onSuccess = o.onSuccess || function () {};
    this.board = emptyBoard(this.size);
    this.history = [];
    this.hintIndex = 0;
    this.solved = false;
    this.moveColor = this.player || 'black';
    this.render();
    this.reset();
  }

  GoBoard.prototype.render = function () {
    const grid = ['black', 'white'].map(function (color) {
      return '<button type="button" class="gb-color-btn' + (this.moveColor === color && !this.player ? ' active' : '') +
        '" data-gb-color="' + color + '"><span class="gb-stone ' + color + '"></span>' +
        (color === 'black' ? '黑棋' : '白棋') + '</button>';
    }, this).join('');
    this.container.innerHTML =
      '<div class="gb-panel' + (this.player ? ' gb-challenge' : ' gb-free') + '">' +
      '<div class="gb-head"><div><h3 class="gb-title">' + escapeHtml(this.title) + '</h3>' +
      (this.desc ? '<p class="gb-desc">' + escapeHtml(this.desc) + '</p>' : '') + '</div>' +
      (this.player ? '<span class="gb-badge">死活题挑战</span>' : '') + '</div>' +
      '<div class="gb-stage"><div class="board gb-grid" id="' + this.uid('grid') + '"></div></div>' +
      '<div class="gb-color-switch" style="' + (this.player ? 'display:none' : '') + '">' + grid + '</div>' +
      '<div class="gb-status" id="' + this.uid('status') + '">轮到你落子了，点棋盘交叉点试试。</div>' +
      '<div class="gb-hint" id="' + this.uid('hint') + '" hidden></div>' +
      '<div class="gb-result" id="' + this.uid('result') + '" hidden></div>' +
      '<div class="gb-controls">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-gb-action="undo">↩ 悔一步</button>' +
      (this.hints.length ? '<button type="button" class="btn btn-ghost btn-sm" data-gb-action="hint">提示</button>' : '') +
      '<button type="button" class="btn btn-ghost btn-sm" data-gb-action="reset">重新摆棋</button>' +
      '</div></div>';

    const gridEl = this.el('grid');
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'board-cell' + (isStar(this.size, r, c) ? ' star' : '');
        cell.dataset.r = r;
        cell.dataset.c = c;
        cell.setAttribute('aria-label', '第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列');
        if (isStar(this.size, r, c)) {
          const dot = document.createElement('span');
          dot.className = 'star-dot';
          cell.appendChild(dot);
        }
        (function (board, rr, cc) {
          cell.addEventListener('click', function () { board.place(rr, cc); });
        })(this, r, c);
        gridEl.appendChild(cell);
      }
    }
    gridEl.style.gridTemplateColumns = 'repeat(' + this.size + ', 1fr)';
    gridEl.style.gridTemplateRows = 'repeat(' + this.size + ', 1fr)';

    const self = this;
    Array.prototype.forEach.call(this.container.querySelectorAll('[data-gb-action]'), function (btn) {
      btn.addEventListener('click', function () {
        const action = btn.dataset.gbAction;
        if (action === 'undo') self.undo();
        else if (action === 'hint') self.hint();
        else if (action === 'reset') self.reset();
      });
    });
    Array.prototype.forEach.call(this.container.querySelectorAll('[data-gb-color]'), function (btn) {
      btn.addEventListener('click', function () {
        self.moveColor = btn.dataset.gbColor;
        Array.prototype.forEach.call(self.container.querySelectorAll('[data-gb-color]'), function (b) {
          b.classList.toggle('active', b === btn);
        });
        self.setStatus('现在轮到' + (self.moveColor === 'black' ? '黑棋' : '白棋') + '落子。');
      });
    });
  };

  GoBoard.prototype.uid = function (name) {
    if (!this._uid) this._uid = 'gb' + Math.random().toString(36).slice(2, 9);
    return this._uid + '-' + name;
  };
  GoBoard.prototype.el = function (name) { return document.getElementById(this.uid(name)); };
  GoBoard.prototype.setStatus = function (msg) {
    const el = this.el('status');
    if (el) el.textContent = msg;
  };
  GoBoard.prototype.snapshot = function () {
    return { board: this.board.map(function (row) { return row.slice(); }), color: this.moveColor };
  };

  /* 计算一块棋及其气数 */
  GoBoard.prototype.group = function (r, c, color) {
    const board = this.board, size = this.size;
    const stack = [[r, c]];
    const seen = new Set([r + ',' + c]);
    const stones = [], liberties = new Set();
    while (stack.length) {
      const cur = stack.pop(), cr = cur[0], cc = cur[1];
      stones.push(cur);
      [[cr - 1, cc], [cr + 1, cc], [cr, cc - 1], [cr, cc + 1]].forEach(function (n) {
        const nr = n[0], nc = n[1];
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) return;
        const v = board[nr][nc], key = nr + ',' + nc;
        if (v === null) liberties.add(key);
        else if (v === color && !seen.has(key)) { seen.add(key); stack.push(n); }
      });
    }
    return { stones: stones, liberties: liberties };
  };

  GoBoard.prototype.place = function (r, c) {
    if (this.solved) { this.setStatus('这道题已经解开啦，点「重新摆棋」可以再挑战一次。'); return; }
    const existing = this.board[r][c];
    if (existing) {
      const info = this.group(r, c, existing);
      this.setStatus('这里已经有一块' + (existing === 'black' ? '黑' : '白') + '棋，共 ' + info.stones.length +
        ' 子，还有 ' + info.liberties.size + ' 口气。');
      return;
    }
    this.history.push(this.snapshot());
    const color = this.moveColor;
    const opp = color === 'black' ? 'white' : 'black';
    this.board[r][c] = color;
    let captured = 0;
    [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(function (n) {
      const nr = n[0], nc = n[1];
      if (nr < 0 || nr >= this.size || nc < 0 || nc >= this.size) return;
      if (this.board[nr][nc] !== opp) return;
      const info = this.group(nr, nc, opp);
      if (info.liberties.size === 0) {
        info.stones.forEach(function (g) { this.board[g[0]][g[1]] = null; }, this);
        captured += info.stones.length;
      }
    }, this);
    const mine = this.group(r, c, color);
    if (mine.liberties.size === 0 && captured === 0) {
      this.board[r][c] = null;
      this.history.pop();
      this.setStatus('这里不能落子：自己的棋没有气了。换个地方试试。');
      this.paint();
      return;
    }
    this.paint();
    let msg = (color === 'black' ? '黑' : '白') + '棋落在 (' + (r + 1) + ',' + (c + 1) + ')，这块棋还有 ' +
      mine.liberties.size + ' 口气。';
    if (captured) msg += ' 提掉对方 ' + captured + ' 子！';
    this.setStatus(msg);
    this.checkGoal(r, c, captured);
  };

  GoBoard.prototype.checkGoal = function (r, c, captured) {
    if (!this.goal) return;
    const goal = this.goal;
    let success = false;
    if (goal.type === 'capture') {
      success = (goal.targets || []).every(function (t) { return this.board[t[0]][t[1]] === null; }, this);
    } else if (goal.type === 'eyes') {
      success = (goal.solutions || []).some(function (s) { return s[0] === r && s[1] === c; });
    }
    if (!success) {
      const hint = captured ? '提掉了一些棋子，但还没完成题目目标，再想想。' : '这一步之后目标还没达成，可以「悔一步」换个位置试试。';
      this.setStatus(this.el('status').textContent + ' ' + hint);
      return;
    }
    this.solved = true;
    const result = this.el('result');
    result.hidden = false;
    result.className = 'gb-result show';
    result.innerHTML = '<strong>太棒了，解开了！</strong>' + (this.explain ? '<p>' + escapeHtml(this.explain) + '</p>' : '');
    this.setStatus('挑战成功！你已经掌握了这一课的要点。');
    this.onSuccess();
  };

  GoBoard.prototype.paint = function () {
    Array.prototype.forEach.call(this.el('grid').querySelectorAll('.board-cell'), function (cell) {
      const old = cell.querySelector('.piece');
      if (old) old.remove();
      const color = this.board[Number(cell.dataset.r)][Number(cell.dataset.c)];
      if (color) {
        const piece = document.createElement('span');
        piece.className = 'piece ' + color;
        cell.appendChild(piece);
      }
    }, this);
  };

  GoBoard.prototype.reset = function () {
    this.board = emptyBoard(this.size);
    ['black', 'white'].forEach(function (color) {
      ((this.setup && this.setup[color]) || []).forEach(function (p) {
        if (p[0] >= 0 && p[0] < this.size && p[1] >= 0 && p[1] < this.size) this.board[p[0]][p[1]] = color;
      }, this);
    }, this);
    this.history = [];
    this.hintIndex = 0;
    this.solved = false;
    this.moveColor = this.player || 'black';
    this.paint();
    const hintEl = this.el('hint');
    if (hintEl) { hintEl.hidden = true; hintEl.textContent = ''; }
    const result = this.el('result');
    if (result) { result.hidden = true; result.className = 'gb-result'; }
    this.setStatus(this.player ? '轮到你落子了，试试解开这道题。' : '点击交叉点落子，感受围棋的魅力。');
  };

  GoBoard.prototype.undo = function () {
    if (!this.history.length) { this.setStatus('还没有可以悔的棋。'); return; }
    const snap = this.history.pop();
    this.board = snap.board.map(function (row) { return row.slice(); });
    this.moveColor = snap.color;
    this.solved = false;
    const result = this.el('result');
    result.hidden = true; result.className = 'gb-result';
    this.paint();
    this.setStatus('已经悔回上一步，再想想。');
  };

  GoBoard.prototype.hint = function () {
    if (!this.hints.length) return;
    if (this.hintIndex >= this.hints.length) { this.setStatus('提示已经用完啦，再仔细看看棋盘。'); return; }
    const el = this.el('hint');
    el.hidden = false;
    el.textContent = '提示 ' + (this.hintIndex + 1) + '：' + this.hints[this.hintIndex];
    this.hintIndex++;
  };

  window.GoBoard = {
    mount: function (container, options) {
      return new GoBoard(container, options);
    }
  };
})();
