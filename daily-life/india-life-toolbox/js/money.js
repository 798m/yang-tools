/*
 * money.js — 汇率换算模块（印度生活百宝箱）
 * 纯原生 JS，无依赖。
 *
 * 汇率约定（重要）：rates 以 1 INR 为基准，即
 *   rates = { INR: 1, CNY: 0.082, USD: 0.0115 }
 * 表示 1 INR = 0.082 CNY、1 INR = 0.0115 USD。
 * 换算公式：结果 = amount / rates[from] * rates[to]
 *   （先把 from 金额折算成 INR，再乘 rates[to] 得到 to 金额）
 *
 * 对外接口：
 *   window.MoneyCore   = { convert(amount, from, to, rates), DEFAULT_RATES, CURRENCIES, format(amount, code) }
 *   window.MoneyModule = { init(el) }
 * localStorage 键：ilt_rates（手动汇率）、ilt_fx_history（换算历史）
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;

  var CURRENCIES = [
    { code: 'INR', name: '印度卢比', symbol: '₹' },
    { code: 'CNY', name: '人民币', symbol: '¥' },
    { code: 'USD', name: '美元', symbol: '$' }
  ];

  /* 默认汇率（1 INR 为基准），仅作初始值，用户可在界面手动修改 */
  var DEFAULT_RATES = { INR: 1, CNY: 0.082, USD: 0.0115 };

  var LS_RATES = 'ilt_rates';
  var LS_HISTORY = 'ilt_fx_history';
  var HISTORY_MAX = 50;
  var QUICK_AMOUNTS = [100, 500, 1000, 5000, 10000, 50000]; /* 单位 INR */
  var TABLE_AMOUNTS = [10, 50, 100, 500, 1000, 5000, 10000]; /* 单位 INR */

  /* ---------------- 核心纯函数 ---------------- */

  /**
   * convert(amount, from, to, rates)
   * rates 以 1 INR 为基准：rates[X] 表示 1 INR = rates[X] 个 X。
   * 例：convert(1000, 'INR', 'CNY', {INR:1, CNY:0.08, USD:0.012}) === 80
   * 入参不合法（金额非有限数、币种未知、汇率非正数）时返回 NaN。
   */
  function convert(amount, from, to, rates) {
    var amt = Number(amount);
    var r = rates || DEFAULT_RATES;
    if (!isFinite(amt)) return NaN;
    if (!r || !(from in r) || !(to in r)) return NaN;
    var rf = Number(r[from]);
    var rt = Number(r[to]);
    if (!isFinite(rf) || !isFinite(rt) || rf <= 0 || rt <= 0) return NaN;
    if (from === to) return amt;
    return amt / rf * rt;
  }

  function symbolOf(code) {
    for (var i = 0; i < CURRENCIES.length; i++) {
      if (CURRENCIES[i].code === code) return CURRENCIES[i].symbol;
    }
    return code + ' ';
  }

  /** format(1234.5, 'INR') -> '₹1,234.50'；小额保留更多小数避免显示成 0 */
  function format(amount, code) {
    var n = Number(amount);
    if (!isFinite(n)) return '—';
    var abs = Math.abs(n);
    var digits = abs !== 0 && abs < 0.01 ? 6 : (abs < 1 ? 4 : 2);
    var text;
    try {
      text = n.toLocaleString('zh-CN', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
      });
    } catch (e) {
      text = n.toFixed(digits);
    }
    return symbolOf(code) + text;
  }

  var MoneyCore = {
    convert: convert,
    format: format,
    DEFAULT_RATES: DEFAULT_RATES,
    CURRENCIES: CURRENCIES
  };
  root.MoneyCore = MoneyCore;

  /* ---------------- localStorage 安全读写 ---------------- */

  function lsGet(key, fallback) {
    try {
      var raw = root.localStorage && root.localStorage.getItem(key);
      if (!raw) return fallback;
      var val = JSON.parse(raw);
      return val == null ? fallback : val;
    } catch (e) {
      return fallback;
    }
  }

  function lsSet(key, value) {
    try {
      if (root.localStorage) root.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* 隐私模式等场景下静默失败，不影响换算 */ }
  }

  function loadRates() {
    var saved = lsGet(LS_RATES, null);
    var rates = { INR: 1, CNY: DEFAULT_RATES.CNY, USD: DEFAULT_RATES.USD };
    if (saved && typeof saved === 'object') {
      ['CNY', 'USD'].forEach(function (code) {
        var v = Number(saved[code]);
        if (isFinite(v) && v > 0) rates[code] = v;
      });
    }
    return rates;
  }

  function loadHistory() {
    var h = lsGet(LS_HISTORY, []);
    if (!Array.isArray(h)) return [];
    return h.filter(function (x) { return x && typeof x === 'object'; });
  }

  /* ---------------- 界面 ---------------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function currencyOptions(selected) {
    return CURRENCIES.map(function (c) {
      return '<option value="' + c.code + '"' +
        (c.code === selected ? ' selected' : '') + '>' +
        c.symbol + ' ' + c.code + ' ' + c.name + '</option>';
    }).join('');
  }

  var STYLE_ID = 'ilt-money-style';
  function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '.ilt-money .ilt-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
      '.ilt-money .ilt-row>*{flex:1 1 auto;min-width:0}',
      '.ilt-money input,.ilt-money select{width:100%;box-sizing:border-box;padding:8px;border:1px solid #ccc;border-radius:8px;font-size:16px}',
      '.ilt-money .ilt-result{font-size:28px;font-weight:700;margin:10px 0 2px;word-break:break-all}',
      '.ilt-money .ilt-sub{color:#888;font-size:13px;margin:2px 0 8px}',
      '.ilt-money .ilt-chips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}',
      '.ilt-money table{width:100%;border-collapse:collapse;font-size:14px}',
      '.ilt-money th,.ilt-money td{padding:6px 4px;border-bottom:1px solid #eee;text-align:right}',
      '.ilt-money th:first-child,.ilt-money td:first-child{text-align:left}',
      '.ilt-money .ilt-hist{list-style:none;margin:0;padding:0;font-size:14px}',
      '.ilt-money .ilt-hist li{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #eee}',
      '.ilt-money .ilt-hist time{color:#999;font-size:12px;white-space:nowrap}',
      '.ilt-money h3{margin:16px 0 8px}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function init(el) {
    if (!el || el.dataset.iltInited) return;
    ensureStyle();

    var rates = loadRates();
    var history = loadHistory();

    el.innerHTML =
      '<div class="ilt-money">' +
        '<div class="card">' +
          '<h2>💱 汇率换算</h2>' +
          '<div class="ilt-row">' +
            '<input data-role="amount" type="number" inputmode="decimal" min="0" step="any" value="1000" aria-label="金额">' +
            '<select data-role="from" aria-label="从">' + currencyOptions('INR') + '</select>' +
            '<button type="button" class="btn" data-role="swap" title="交换币种" style="flex:0 0 auto">⇄</button>' +
            '<select data-role="to" aria-label="到">' + currencyOptions('CNY') + '</select>' +
          '</div>' +
          '<div class="ilt-result" data-role="result">—</div>' +
          '<div class="ilt-sub" data-role="triple"></div>' +
          '<div class="ilt-chips" data-role="quick">' +
            QUICK_AMOUNTS.map(function (v) {
              return '<button type="button" class="chip" data-amount="' + v + '">₹' +
                v.toLocaleString('zh-CN') + '</button>';
            }).join('') +
          '</div>' +
          '<button type="button" class="btn" data-role="record">换算并记入历史</button>' +
          '<p class="ilt-sub">输入即实时换算；点上面按钮才会存进历史记录。</p>' +
        '</div>' +

        '<div class="card">' +
          '<h3>汇率设置（可手动修改）</h3>' +
          '<div class="grid">' +
            '<label>1 INR = ? CNY<input data-role="rate-cny" type="number" inputmode="decimal" min="0" step="any"></label>' +
            '<label>1 INR = ? USD<input data-role="rate-usd" type="number" inputmode="decimal" min="0" step="any"></label>' +
          '</div>' +
          '<p class="ilt-sub" data-role="inverse"></p>' +
          '<div class="ilt-row">' +
            '<button type="button" class="btn" data-role="save-rates">保存汇率</button>' +
            '<button type="button" class="btn" data-role="reset-rates">恢复默认</button>' +
          '</div>' +
          '<p class="ilt-sub" data-role="rate-msg"></p>' +
        '</div>' +

        '<div class="card">' +
          '<h3>三币等值表</h3>' +
          '<table><thead><tr><th>₹ INR</th><th>¥ CNY</th><th>$ USD</th></tr></thead>' +
          '<tbody data-role="table"></tbody></table>' +
        '</div>' +

        '<div class="card">' +
          '<h3>换算历史</h3>' +
          '<ul class="ilt-hist" data-role="history"></ul>' +
          '<p class="ilt-sub" data-role="history-empty">暂无记录。</p>' +
          '<button type="button" class="btn" data-role="clear-history">清空历史</button>' +
        '</div>' +
      '</div>';

    function q(role) { return el.querySelector('[data-role="' + role + '"]'); }
    var amountEl = q('amount'), fromEl = q('from'), toEl = q('to');
    var resultEl = q('result'), tripleEl = q('triple');
    var rateCnyEl = q('rate-cny'), rateUsdEl = q('rate-usd');

    function current() {
      return {
        amount: Number(amountEl.value),
        from: fromEl.value,
        to: toEl.value
      };
    }

    function renderResult() {
      var c = current();
      var out = convert(c.amount, c.from, c.to, rates);
      resultEl.textContent = isFinite(out)
        ? format(c.amount, c.from) + ' ≈ ' + format(out, c.to)
        : '请输入有效金额';
      tripleEl.textContent = isFinite(c.amount) && c.amount !== 0
        ? CURRENCIES.map(function (cur) {
            return format(convert(c.amount, c.from, cur.code, rates), cur.code);
          }).join('　=　')
        : '';
    }

    function renderRates() {
      rateCnyEl.value = rates.CNY;
      rateUsdEl.value = rates.USD;
      q('inverse').textContent =
        '反过来：1 CNY ≈ ' + format(convert(1, 'CNY', 'INR', rates), 'INR') +
        '　·　1 USD ≈ ' + format(convert(1, 'USD', 'INR', rates), 'INR') +
        '　·　1 USD ≈ ' + format(convert(1, 'USD', 'CNY', rates), 'CNY');
    }

    function renderTable() {
      q('table').innerHTML = TABLE_AMOUNTS.map(function (v) {
        return '<tr><td>' + format(v, 'INR') + '</td><td>' +
          format(convert(v, 'INR', 'CNY', rates), 'CNY') + '</td><td>' +
          format(convert(v, 'INR', 'USD', rates), 'USD') + '</td></tr>';
      }).join('');
    }

    function renderHistory() {
      q('history-empty').style.display = history.length ? 'none' : '';
      q('history').innerHTML = history.map(function (h) {
        var when = '';
        try {
          when = new Date(h.time).toLocaleString('zh-CN', {
            month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
          });
        } catch (e) { when = ''; }
        return '<li><span>' + esc(format(h.amount, h.from)) + ' → ' +
          esc(format(h.result, h.to)) + '</span><time>' + esc(when) + '</time></li>';
      }).join('');
    }

    function renderAll() {
      renderResult();
      renderRates();
      renderTable();
      renderHistory();
    }

    function record() {
      var c = current();
      var out = convert(c.amount, c.from, c.to, rates);
      if (!isFinite(out) || !isFinite(c.amount)) return;
      history.unshift({
        time: Date.now(),
        amount: c.amount, from: c.from,
        result: out, to: c.to,
        rates: { INR: 1, CNY: rates.CNY, USD: rates.USD }
      });
      history = history.slice(0, HISTORY_MAX);
      lsSet(LS_HISTORY, history);
      renderHistory();
    }

    amountEl.addEventListener('input', renderResult);
    fromEl.addEventListener('change', renderResult);
    toEl.addEventListener('change', renderResult);

    q('swap').addEventListener('click', function () {
      var tmp = fromEl.value;
      fromEl.value = toEl.value;
      toEl.value = tmp;
      renderResult();
    });

    q('quick').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('[data-amount]') : null;
      if (!btn) return;
      amountEl.value = btn.getAttribute('data-amount');
      fromEl.value = 'INR';
      if (toEl.value === 'INR') toEl.value = 'CNY';
      renderResult();
      record();
    });

    q('record').addEventListener('click', record);

    q('save-rates').addEventListener('click', function () {
      var cny = Number(rateCnyEl.value);
      var usd = Number(rateUsdEl.value);
      var msg = q('rate-msg');
      if (!(cny > 0) || !(usd > 0) || !isFinite(cny) || !isFinite(usd)) {
        msg.textContent = '汇率必须是大于 0 的数字，未保存。';
        return;
      }
      if (cny >= 1 || usd >= 1) {
        msg.textContent = '方向可能填反了：这里填 1 INR = ? CNY/USD，应是小于 1 的小数（如 CNY 0.082），未保存。';
        return;
      }
      rates = { INR: 1, CNY: cny, USD: usd };
      lsSet(LS_RATES, rates);
      msg.textContent = '已保存，下次打开自动沿用。';
      renderAll();
    });

    q('reset-rates').addEventListener('click', function () {
      rates = { INR: 1, CNY: DEFAULT_RATES.CNY, USD: DEFAULT_RATES.USD };
      lsSet(LS_RATES, rates);
      q('rate-msg').textContent = '已恢复默认汇率。';
      renderAll();
    });

    q('clear-history').addEventListener('click', function () {
      history = [];
      lsSet(LS_HISTORY, history);
      renderHistory();
    });

    renderAll();
    el.dataset.iltInited = '1';
  }

  root.MoneyModule = { init: init };

  /* Node 测试时可直接 require（浏览器中无 module，自动跳过） */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { MoneyCore: MoneyCore, MoneyModule: root.MoneyModule };
  }
})();
