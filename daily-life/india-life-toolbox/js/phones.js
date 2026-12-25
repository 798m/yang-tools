/*
 * phones.js — 印度生活百宝箱：手机价格对比模块（纯原生 JS，无依赖）
 *
 * 对外接口：
 *   window.PhonesCore   —— 纯计算核心，可在浏览器和 Node 中使用
 *     PhonesCore.priceDiff(phone, rate)
 *       phone: { priceInr / indiaPriceInr, priceCny / chinaPriceCny, ... }
 *       rate : 1 INR = rate CNY（数字）；也可传 ilt_rates 的原始对象，
 *              会自动解析；不传则用默认汇率 DEFAULT_RATE。
 *       返回: { rate, indiaPriceInr, chinaPriceCny, indiaPriceCny,
 *               diffCny, diffPercent, cheaper, hint }
 *         indiaPriceCny = 印度价按汇率折合人民币
 *         diffCny       = indiaPriceCny - chinaPriceCny（正=印度更贵）
 *         diffPercent   = diffCny / chinaPriceCny * 100
 *         cheaper       = 'india' | 'china' | 'same' | null（缺价格时）
 *     PhonesCore.resolveRate(raw)  解析 ilt_rates 的各种存法 -> { rate, source }
 *     PhonesCore.DEFAULT_RATE      默认汇率 0.086（1 INR = 0.086 CNY，仅估算）
 *     PhonesCore.SAMPLE_PHONES     示例机型（与 data/phones-sample.json 一致）
 *   window.PhonesModule —— 界面模块
 *     PhonesModule.init(el)  el 为 DOM 元素或 CSS 选择器字符串
 *
 * 数据存储：
 *   localStorage['ilt_phones'] = JSON 数组，每台：
 *     { id, name, priceInr, priceCny, screen, chip, ram, storage,
 *       battery, camera, note }
 *   汇率优先读 localStorage['ilt_rates']（汇率模块写入），读不到用默认值并在界面注明。
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'ilt_phones';
  var RATES_KEY = 'ilt_rates';
  var DEFAULT_RATE = 0.086; // 1 INR = 0.086 CNY，仅作估算，界面会注明

  /* 示例机型：价格为示例、非实时，须自行核对。与 data/phones-sample.json 保持一致。 */
  var SAMPLE_PHONES = [
    {
      name: 'Redmi Note 14 Pro+ 5G',
      priceInr: 24999, priceCny: 1899,
      screen: '6.67英寸 AMOLED 120Hz', chip: '天玑7300 Ultra',
      ram: '8GB', storage: '256GB', battery: '6200mAh',
      camera: '5000万主摄+800万超广角+5000万长焦',
      note: '示例价格，需自行核对'
    },
    {
      name: 'OnePlus 13（一加13）',
      priceInr: 69999, priceCny: 4499,
      screen: '6.82英寸 LTPO AMOLED 120Hz', chip: '骁龙8至尊版',
      ram: '12GB', storage: '256GB', battery: '6000mAh',
      camera: '5000万主摄+5000万超广角+5000万长焦',
      note: '示例价格，需自行核对'
    },
    {
      name: 'iPhone 16',
      priceInr: 69900, priceCny: 5999,
      screen: '6.1英寸 OLED 60Hz', chip: 'A18',
      ram: '8GB', storage: '128GB', battery: '3561mAh',
      camera: '4800万主摄+1200万超广角',
      note: '示例价格，需自行核对'
    },
    {
      name: 'Samsung Galaxy S24 FE',
      priceInr: 59999, priceCny: 4499,
      screen: '6.7英寸 AMOLED 120Hz', chip: 'Exynos 2400e',
      ram: '8GB', storage: '256GB', battery: '4700mAh',
      camera: '5000万主摄+1200万超广角+800万长焦',
      note: '示例价格，需自行核对'
    },
    {
      name: 'vivo X200',
      priceInr: 65999, priceCny: 4299,
      screen: '6.67英寸 AMOLED 120Hz', chip: '天玑9400',
      ram: '12GB', storage: '256GB', battery: '5800mAh',
      camera: '5000万主摄+5000万超广角+5000万长焦',
      note: '示例价格，需自行核对'
    },
    {
      name: 'Realme GT 7',
      priceInr: 39999, priceCny: 2599,
      screen: '6.78英寸 AMOLED 120Hz', chip: '天玑9400e',
      ram: '12GB', storage: '256GB', battery: '7000mAh',
      camera: '5000万主摄+800万超广角+5000万长焦',
      note: '示例价格，需自行核对'
    }
  ];

  /* ------------------------------------------------------------------ */
  /* 核心计算                                                            */
  /* ------------------------------------------------------------------ */

  /* 把 "₹24,999" / "¥1,899" / 24999 这类输入解析成数字；解析不了返回 null。 */
  function parsePrice(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var cleaned = String(v).replace(/[₹¥￥,\s]/g, '');
    var n = parseFloat(cleaned);
    return isFinite(n) ? n : null;
  }

  function pickPrice(phone, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (phone && phone[keys[i]] !== undefined && phone[keys[i]] !== null && phone[keys[i]] !== '') {
        return parsePrice(phone[keys[i]]);
      }
    }
    return null;
  }

  /*
   * 把一个汇率数值统一成“1 INR = ? CNY”：
   *   0 < v <= 1   -> 本来就是 CNY/INR（如 0.086），直接用
   *   1 < v < 100  -> 多半是 INR/CNY（如 11.6 卢比=1元），取倒数
   *   其他         -> 无效，返回 null
   */
  function normalizeRateValue(v) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    if (!isFinite(n) || n <= 0) return null;
    if (n <= 1) return n;
    if (n < 100) return 1 / n;
    return null;
  }

  /**
   * 解析 ilt_rates 的原始内容（字符串或对象），兼容常见存法：
   *   "0.086" / 0.086
   *   { cnyPerInr: 0.086 } / { INR_CNY: 0.086 } / { rate: 0.086 }
   *   { INR: 1, CNY: 0.082, USD: 0.0115 }   <- 汇率模块 money.js 的实际存法
   *   { base: 'INR', rates: { CNY: 0.086 } }
   *   { base: 'CNY', rates: { INR: 11.6 } }
   * 解析不出返回默认汇率，source 标明来源，界面据此注明。
   */
  function resolveRate(raw) {
    if (raw === null || raw === undefined || raw === '') {
      return { rate: DEFAULT_RATE, source: 'default' };
    }
    var data = raw;
    if (typeof raw === 'string') {
      try { data = JSON.parse(raw); } catch (e) { data = raw; }
    }
    var direct = normalizeRateValue(data);
    if (direct !== null) return { rate: direct, source: 'ilt_rates' };

    if (data && typeof data === 'object') {
      var keys = ['cnyPerInr', 'CNY_PER_INR', 'inrToCny', 'INR_CNY', 'inr_cny', 'rate', 'value'];
      for (var i = 0; i < keys.length; i++) {
        if (data[keys[i]] !== undefined) {
          var v = normalizeRateValue(data[keys[i]]);
          if (v !== null) return { rate: v, source: 'ilt_rates' };
        }
      }
      var rates = data.rates && typeof data.rates === 'object' ? data.rates : data;
      // INR 与 CNY 同时存在时取比值 CNY/INR：{INR:1,CNY:0.082} -> 0.082，
      // {INR:11.6,CNY:1} -> 0.086，两种基准存法都成立。
      var inrVal = parseFloat(rates.INR);
      var cnyVal = parseFloat(rates.CNY);
      if (isFinite(inrVal) && isFinite(cnyVal) && inrVal > 0 && cnyVal > 0) {
        return { rate: cnyVal / inrVal, source: 'ilt_rates' };
      }
      if (rates.CNY !== undefined && (data.base === 'INR' || rates.INR === undefined)) {
        var cny = normalizeRateValue(rates.CNY);
        if (cny !== null) return { rate: cny, source: 'ilt_rates' };
      }
      if (rates.INR !== undefined && (data.base === 'CNY' || rates.CNY === undefined)) {
        var inr = normalizeRateValue(rates.INR);
        if (inr !== null) return { rate: inr, source: 'ilt_rates' };
      }
    }
    return { rate: DEFAULT_RATE, source: 'default' };
  }

  /* 从 localStorage 读汇率；无 localStorage（Node）或读不到时用默认值。 */
  function getStoredRate() {
    try {
      if (typeof localStorage === 'undefined') return resolveRate(null);
      return resolveRate(localStorage.getItem(RATES_KEY));
    } catch (e) {
      return resolveRate(null);
    }
  }

  /* 按差价百分比给一句性价比提示（diffPercent>0 表示印度折算后更贵）。 */
  function valueHint(diffPercent) {
    if (diffPercent === null || diffPercent === undefined || !isFinite(diffPercent)) {
      return '缺印度价或中国价，无法比较';
    }
    var abs = Math.abs(diffPercent);
    if (abs < 3) return '两地价格差不多，优先看保修、频段和售后';
    if (diffPercent < 0) {
      return abs >= 10 ? '印度买明显更划算' : '印度买略划算';
    }
    return abs >= 10 ? '中国买明显更划算（注意带回/保修）' : '中国买略划算（注意带回/保修）';
  }

  /**
   * 核心：算一台手机的印度价折人民币与差价。
   * priceDiff(phone, rate) —— rate 见文件头说明。
   */
  function priceDiff(phone, rate) {
    var resolved = (rate === undefined || rate === null)
      ? { rate: DEFAULT_RATE }
      : resolveRate(rate);
    var r = resolved.rate;

    var indiaPriceInr = pickPrice(phone, ['priceInr', 'indiaPriceInr', 'price_inr', 'indiaPrice', 'inr']);
    var chinaPriceCny = pickPrice(phone, ['priceCny', 'chinaPriceCny', 'price_cny', 'chinaPrice', 'cny']);
    var indiaPriceCny = indiaPriceInr === null ? null : indiaPriceInr * r;

    var diffCny = (indiaPriceCny === null || chinaPriceCny === null)
      ? null : indiaPriceCny - chinaPriceCny;
    var diffPercent = (diffCny === null || !chinaPriceCny)
      ? null : diffCny / chinaPriceCny * 100;
    var cheaper = diffCny === null ? null
      : diffCny < -0.005 ? 'india'
      : diffCny > 0.005 ? 'china' : 'same';

    return {
      rate: r,
      indiaPriceInr: indiaPriceInr,
      chinaPriceCny: chinaPriceCny,
      indiaPriceCny: indiaPriceCny,
      diffCny: diffCny,
      diffPercent: diffPercent,
      cheaper: cheaper,
      hint: valueHint(diffPercent)
    };
  }

  /* 从 "6000mAh" / "12GB" 里抽第一个数字，用于对比表高亮最大值。 */
  function specNumber(v) {
    if (v === null || v === undefined) return null;
    var m = String(v).replace(/,/g, '').match(/[\d.]+/);
    if (!m) return null;
    var n = parseFloat(m[0]);
    return isFinite(n) ? n : null;
  }

  var PhonesCore = {
    DEFAULT_RATE: DEFAULT_RATE,
    STORAGE_KEY: STORAGE_KEY,
    RATES_KEY: RATES_KEY,
    SAMPLE_PHONES: SAMPLE_PHONES,
    priceDiff: priceDiff,
    resolveRate: resolveRate,
    getStoredRate: getStoredRate,
    valueHint: valueHint,
    parsePrice: parsePrice,
    specNumber: specNumber
  };

  /* ------------------------------------------------------------------ */
  /* 界面                                                                */
  /* ------------------------------------------------------------------ */

  var STYLE_ID = 'ilt-phones-style';
  var CSS = [
    '.ilt-phones{font-family:inherit;color:inherit}',
    '.ilt-phones *{box-sizing:border-box}',
    '.ilt-phones h3{margin:18px 0 8px;font-size:17px}',
    '.ilt-phones-rate{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#eef3f8;border:1px solid #dde5ec;border-radius:8px;padding:10px 12px;font-size:14px}',
    '.ilt-phones-rate input{width:90px;padding:6px;border:1px solid #c9d2dc;border-radius:6px;font-size:15px}',
    '.ilt-phones-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:0 0 10px}',
    '.ilt-phones-form label{display:flex;flex-direction:column;gap:4px;font-size:13px}',
    '.ilt-phones-form input{padding:8px;border:1px solid #c9d2dc;border-radius:8px;font-size:15px;background:#fff;color:#243447}',
    '.ilt-phones-actions{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 6px}',
    '.ilt-phones-btn{border:1px solid #1565c0;background:#1565c0;color:#fff;border-radius:8px;padding:8px 14px;cursor:pointer;font-size:14px}',
    '.ilt-phones-btn.secondary{background:#fff;color:#1565c0}',
    '.ilt-phones-btn.danger{background:#fff;color:#c62828;border-color:#c62828}',
    '.ilt-phones-btn.small{padding:4px 10px;font-size:13px}',
    '.ilt-phones-msg{font-size:14px;min-height:20px;margin:6px 0}',
    '.ilt-phones-tablewrap{overflow-x:auto}',
    '.ilt-phones table{border-collapse:collapse;width:100%;min-width:560px}',
    '.ilt-phones th,.ilt-phones td{border:1px solid #dde5ec;padding:8px;text-align:left;font-size:14px;vertical-align:top}',
    '.ilt-phones th{background:#eef3f8}',
    '.ilt-phones td.best{background:#e8f5e9;font-weight:700}',
    '.ilt-phones .cheaper-india{color:#2e7d32;font-weight:700}',
    '.ilt-phones .cheaper-china{color:#c62828;font-weight:700}',
    '.ilt-phones-empty{opacity:.7;font-size:14px;padding:12px 0}'
  ].join('\n');

  function ensureStyle() {
    if (typeof document === 'undefined') return;
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtMoney(n, symbol) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return symbol + Math.round(n).toLocaleString('zh-CN');
  }
  function fmtSigned(n, symbol) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    var sign = n > 0 ? '+' : n < 0 ? '-' : '';
    return sign + symbol + Math.abs(Math.round(n)).toLocaleString('zh-CN');
  }
  function fmtPercent(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }

  var FIELDS = [
    { key: 'name', label: '品牌型号 *', placeholder: '如 Redmi Note 14 Pro+', type: 'text' },
    { key: 'priceInr', label: '印度价 (INR ₹)', placeholder: '如 24999', type: 'number' },
    { key: 'priceCny', label: '中国价 (CNY ¥)', placeholder: '如 1899', type: 'number' },
    { key: 'screen', label: '屏幕', placeholder: '如 6.67英寸 AMOLED 120Hz', type: 'text' },
    { key: 'chip', label: '芯片', placeholder: '如 天玑7300 Ultra', type: 'text' },
    { key: 'ram', label: '内存', placeholder: '如 8GB', type: 'text' },
    { key: 'storage', label: '存储', placeholder: '如 256GB', type: 'text' },
    { key: 'battery', label: '电池', placeholder: '如 6200mAh', type: 'text' },
    { key: 'camera', label: '相机', placeholder: '如 5000万主摄', type: 'text' },
    { key: 'note', label: '备注', placeholder: '如 印度版支持双卡', type: 'text' }
  ];

  function newId() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function loadPhones() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (p) { return p && typeof p === 'object'; })
        .map(function (p) { if (p.id == null) p.id = newId(); return p; });
    } catch (e) {
      return [];
    }
  }
  function savePhones(phones) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(phones)); } catch (e) { /* 存储满/被禁时静默 */ }
  }

  /**
   * 初始化界面：汇率条 + 录入/编辑表单 + 机型列表（勾选 2–4 台）+ 并排对比表。
   */
  function init(el) {
    if (typeof document === 'undefined') return;
    var root = typeof el === 'string' ? document.querySelector(el) : el;
    if (!root || root.dataset.iltInited) return;
    ensureStyle();

    var stored = getStoredRate();
    var state = {
      phones: loadPhones(),
      selected: {},       // id -> true
      editingId: null,
      rate: stored.rate,
      rateSource: stored.source // 'ilt_rates' | 'default' | 'manual'
    };
    // 默认勾选前几台，方便一打开就能对比。
    state.phones.slice(0, 4).forEach(function (p) { state.selected[p.id] = true; });

    root.innerHTML =
      '<div class="ilt-phones">' +
        '<div class="ilt-phones-rate">' +
          '<span>汇率：1 INR =</span>' +
          '<input class="ilt-phones-rate-input" type="number" step="0.0001" min="0" aria-label="汇率，1卢比等于多少人民币">' +
          '<span>CNY</span>' +
          '<span class="ilt-phones-rate-note"></span>' +
          '<button type="button" class="ilt-phones-btn secondary small ilt-phones-rate-reset">恢复自动汇率</button>' +
        '</div>' +

        '<h3 class="ilt-phones-form-title">录入机型</h3>' +
        '<div class="ilt-phones-form">' +
          FIELDS.map(function (f) {
            return '<label>' + escapeHtml(f.label) +
              '<input data-field="' + f.key + '" type="' + f.type + '"' +
              (f.type === 'number' ? ' inputmode="decimal" min="0" step="any"' : '') +
              ' placeholder="' + escapeHtml(f.placeholder) + '"></label>';
          }).join('') +
        '</div>' +
        '<div class="ilt-phones-actions">' +
          '<button type="button" class="ilt-phones-btn ilt-phones-save">添加机型</button>' +
          '<button type="button" class="ilt-phones-btn secondary ilt-phones-cancel" hidden>取消编辑</button>' +
          '<button type="button" class="ilt-phones-btn secondary ilt-phones-sample">载入示例数据</button>' +
          '<button type="button" class="ilt-phones-btn danger ilt-phones-clear">清空全部</button>' +
        '</div>' +
        '<p class="ilt-phones-msg" aria-live="polite"></p>' +

        '<h3>我的机型（勾选 2–4 台对比）</h3>' +
        '<div class="ilt-phones-list"></div>' +

        '<h3>并排对比</h3>' +
        '<div class="ilt-phones-compare"></div>' +
      '</div>';

    var rateInput = root.querySelector('.ilt-phones-rate-input');
    var rateNote = root.querySelector('.ilt-phones-rate-note');
    var msgEl = root.querySelector('.ilt-phones-msg');
    var listEl = root.querySelector('.ilt-phones-list');
    var compareEl = root.querySelector('.ilt-phones-compare');
    var saveBtn = root.querySelector('.ilt-phones-save');
    var cancelBtn = root.querySelector('.ilt-phones-cancel');
    var formTitle = root.querySelector('.ilt-phones-form-title');

    function fieldInput(key) {
      return root.querySelector('input[data-field="' + key + '"]');
    }
    function say(text) { msgEl.textContent = text || ''; }

    function renderRate() {
      rateInput.value = state.rate;
      rateNote.textContent =
        state.rateSource === 'ilt_rates' ? '（来自汇率模块 ilt_rates）'
        : state.rateSource === 'manual' ? '（手动输入，仅本次有效）'
        : '（默认估算汇率 1 INR = ' + DEFAULT_RATE + ' CNY，未读到 ilt_rates，请以实时汇率为准）';
    }

    function selectedPhones() {
      return state.phones.filter(function (p) { return state.selected[p.id]; });
    }

    function renderList() {
      if (!state.phones.length) {
        listEl.innerHTML = '<p class="ilt-phones-empty">还没有机型。可以手动录入，或点“载入示例数据”先看看效果（示例价格需自行核对）。</p>';
        return;
      }
      var rows = state.phones.map(function (p) {
        var d = priceDiff(p, state.rate);
        var diffHtml = d.diffCny === null ? '—'
          : '<span class="cheaper-' + d.cheaper + '">' + fmtSigned(d.diffCny, '¥') +
            '（' + fmtPercent(d.diffPercent) + '）</span>';
        return '<tr>' +
          '<td><input type="checkbox" data-select="' + escapeHtml(p.id) + '"' +
            (state.selected[p.id] ? ' checked' : '') + ' aria-label="勾选对比 ' + escapeHtml(p.name) + '"></td>' +
          '<td><strong>' + escapeHtml(p.name) + '</strong></td>' +
          '<td>' + fmtMoney(d.indiaPriceInr, '₹') + '<br>≈ ' + fmtMoney(d.indiaPriceCny, '¥') + '</td>' +
          '<td>' + fmtMoney(d.chinaPriceCny, '¥') + '</td>' +
          '<td>' + diffHtml + '<br>' + escapeHtml(d.hint) + '</td>' +
          '<td>' +
            '<button type="button" class="ilt-phones-btn secondary small" data-edit="' + escapeHtml(p.id) + '">编辑</button> ' +
            '<button type="button" class="ilt-phones-btn danger small" data-delete="' + escapeHtml(p.id) + '">删除</button>' +
          '</td></tr>';
      }).join('');
      listEl.innerHTML =
        '<div class="ilt-phones-tablewrap"><table><thead><tr>' +
        '<th>对比</th><th>品牌型号</th><th>印度价 / 折人民币</th><th>中国价</th><th>差价（印度折算-中国）</th><th>操作</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>';

      Array.prototype.forEach.call(listEl.querySelectorAll('input[data-select]'), function (box) {
        box.addEventListener('change', function () {
          var id = box.getAttribute('data-select');
          if (box.checked && selectedPhones().length >= 4) {
            box.checked = false;
            say('最多同时对比 4 台，先取消一台再勾选。');
            return;
          }
          if (box.checked) state.selected[id] = true;
          else delete state.selected[id];
          say('');
          renderCompare();
        });
      });
      Array.prototype.forEach.call(listEl.querySelectorAll('button[data-edit]'), function (btn) {
        btn.addEventListener('click', function () { startEdit(btn.getAttribute('data-edit')); });
      });
      Array.prototype.forEach.call(listEl.querySelectorAll('button[data-delete]'), function (btn) {
        btn.addEventListener('click', function () { deletePhone(btn.getAttribute('data-delete')); });
      });
    }

    function renderCompare() {
      var phones = selectedPhones();
      if (phones.length < 2) {
        compareEl.innerHTML = '<p class="ilt-phones-empty">已勾选 ' + phones.length +
          ' 台，再勾选至少 ' + (2 - phones.length) + ' 台（共 2–4 台）即可并排对比。</p>';
        return;
      }
      var diffs = phones.map(function (p) { return priceDiff(p, state.rate); });

      // 高亮：最低折算价、最大电池/内存/存储。
      function bestIndex(values, pickMax) {
        var best = -1;
        values.forEach(function (v, i) {
          if (v === null || v === undefined || !isFinite(v)) return;
          if (best === -1 || (pickMax ? v > values[best] : v < values[best])) best = i;
        });
        return best;
      }
      var bestPrice = bestIndex(diffs.map(function (d) { return d.indiaPriceCny; }), false);
      var bestBattery = bestIndex(phones.map(function (p) { return specNumber(p.battery); }), true);
      var bestRam = bestIndex(phones.map(function (p) { return specNumber(p.ram); }), true);
      var bestStorage = bestIndex(phones.map(function (p) { return specNumber(p.storage); }), true);

      function row(label, cells, bestIdx) {
        return '<tr><th>' + escapeHtml(label) + '</th>' + cells.map(function (c, i) {
          return '<td' + (i === bestIdx ? ' class="best"' : '') + '>' + c + '</td>';
        }).join('') + '</tr>';
      }
      function text(v) { return escapeHtml(v || '—'); }

      compareEl.innerHTML =
        '<div class="ilt-phones-tablewrap"><table><thead><tr><th>项目</th>' +
        phones.map(function (p) { return '<th>' + escapeHtml(p.name) + '</th>'; }).join('') +
        '</tr></thead><tbody>' +
        row('印度价', diffs.map(function (d) { return fmtMoney(d.indiaPriceInr, '₹'); }), -1) +
        row('印度价折人民币', diffs.map(function (d) { return fmtMoney(d.indiaPriceCny, '¥'); }), bestPrice) +
        row('中国价', diffs.map(function (d) { return fmtMoney(d.chinaPriceCny, '¥'); }), -1) +
        row('差价（印度折算-中国）', diffs.map(function (d) {
          return d.diffCny === null ? '—'
            : '<span class="cheaper-' + d.cheaper + '">' + fmtSigned(d.diffCny, '¥') +
              '（' + fmtPercent(d.diffPercent) + '）</span>';
        }), -1) +
        row('性价比提示', diffs.map(function (d) { return escapeHtml(d.hint); }), -1) +
        row('屏幕', phones.map(function (p) { return text(p.screen); }), -1) +
        row('芯片', phones.map(function (p) { return text(p.chip); }), -1) +
        row('内存', phones.map(function (p) { return text(p.ram); }), bestRam) +
        row('存储', phones.map(function (p) { return text(p.storage); }), bestStorage) +
        row('电池', phones.map(function (p) { return text(p.battery); }), bestBattery) +
        row('相机', phones.map(function (p) { return text(p.camera); }), -1) +
        row('备注', phones.map(function (p) { return text(p.note); }), -1) +
        '</tbody></table></div>' +
        '<p class="ilt-phones-empty">绿色底色为该行最优（折算价最低 / 电池、内存、存储最大）。差价为负（绿色）表示印度折算后更便宜。</p>';
    }

    function renderAll() {
      renderRate();
      renderList();
      renderCompare();
    }

    function clearForm() {
      FIELDS.forEach(function (f) { fieldInput(f.key).value = ''; });
      state.editingId = null;
      saveBtn.textContent = '添加机型';
      formTitle.textContent = '录入机型';
      cancelBtn.hidden = true;
    }

    function startEdit(id) {
      var p = state.phones.filter(function (x) { return x.id === id; })[0];
      if (!p) return;
      FIELDS.forEach(function (f) {
        fieldInput(f.key).value = p[f.key] === null || p[f.key] === undefined ? '' : p[f.key];
      });
      state.editingId = id;
      saveBtn.textContent = '保存修改';
      formTitle.textContent = '编辑机型：' + p.name;
      cancelBtn.hidden = false;
      say('正在编辑，改完点“保存修改”。');
      fieldInput('name').focus();
    }

    function deletePhone(id) {
      var p = state.phones.filter(function (x) { return x.id === id; })[0];
      if (!p) return;
      if (typeof confirm === 'function' && !confirm('删除「' + p.name + '」？')) return;
      state.phones = state.phones.filter(function (x) { return x.id !== id; });
      delete state.selected[id];
      if (state.editingId === id) clearForm();
      savePhones(state.phones);
      say('已删除「' + p.name + '」。');
      renderList();
      renderCompare();
    }

    saveBtn.addEventListener('click', function () {
      var data = {};
      FIELDS.forEach(function (f) { data[f.key] = fieldInput(f.key).value.trim(); });
      if (!data.name) { say('请先填写品牌型号。'); fieldInput('name').focus(); return; }
      data.priceInr = parsePrice(data.priceInr);
      data.priceCny = parsePrice(data.priceCny);
      if ((data.priceInr !== null && data.priceInr < 0) ||
          (data.priceCny !== null && data.priceCny < 0)) {
        say('价格不能为负数。');
        return;
      }
      if (state.editingId) {
        state.phones = state.phones.map(function (p) {
          if (p.id !== state.editingId) return p;
          var merged = { id: p.id };
          FIELDS.forEach(function (f) { merged[f.key] = data[f.key]; });
          return merged;
        });
        say('已保存「' + data.name + '」的修改。');
      } else {
        data.id = newId();
        state.phones.push(data);
        if (selectedPhones().length < 4) state.selected[data.id] = true;
        say('已添加「' + data.name + '」。');
      }
      savePhones(state.phones);
      clearForm();
      renderList();
      renderCompare();
    });

    cancelBtn.addEventListener('click', function () {
      clearForm();
      say('已取消编辑。');
    });

    root.querySelector('.ilt-phones-sample').addEventListener('click', function () {
      var existing = {};
      state.phones.forEach(function (p) { existing[p.name] = true; });
      var added = 0;
      SAMPLE_PHONES.forEach(function (sample) {
        if (existing[sample.name]) return;
        var copy = { id: newId() };
        FIELDS.forEach(function (f) { copy[f.key] = sample[f.key]; });
        state.phones.push(copy);
        if (selectedPhones().length < 4) state.selected[copy.id] = true;
        added++;
      });
      savePhones(state.phones);
      say(added
        ? '已载入 ' + added + ' 台示例机型（示例价格，非实时，需自行核对）。'
        : '示例机型已经都在列表里了，没有重复添加。');
      renderList();
      renderCompare();
    });

    root.querySelector('.ilt-phones-clear').addEventListener('click', function () {
      if (!state.phones.length) { say('列表已经是空的。'); return; }
      if (typeof confirm === 'function' && !confirm('清空全部 ' + state.phones.length + ' 台机型？此操作不可恢复。')) return;
      state.phones = [];
      state.selected = {};
      clearForm();
      savePhones(state.phones);
      say('已清空全部机型。');
      renderList();
      renderCompare();
    });

    rateInput.addEventListener('change', function () {
      var v = parseFloat(rateInput.value);
      if (!isFinite(v) || v <= 0 || v >= 1) {
        say('汇率请输入小于 1 的小数（1 INR = ? CNY，如 0.086），方向别填反。');
        renderRate();
        return;
      }
      state.rate = v;
      state.rateSource = 'manual';
      say('已按手动汇率 1 INR = ' + v + ' CNY 重新计算。');
      renderAll();
    });

    root.querySelector('.ilt-phones-rate-reset').addEventListener('click', function () {
      var auto = getStoredRate();
      state.rate = auto.rate;
      state.rateSource = auto.source;
      say(auto.source === 'ilt_rates'
        ? '已恢复汇率模块（ilt_rates）的汇率。'
        : '未读到 ilt_rates，已恢复默认估算汇率 1 INR = ' + DEFAULT_RATE + ' CNY。');
      renderAll();
    });

    renderAll();
    root.dataset.iltInited = '1';
    // 再次进入本页时由 app.js 调用：汇率模块改过 ilt_rates 后同步过来（手动汇率不覆盖）
    refreshImpl = function () {
      if (state.rateSource === 'manual') return;
      var auto = getStoredRate();
      if (auto.rate !== state.rate || auto.source !== state.rateSource) {
        state.rate = auto.rate;
        state.rateSource = auto.source;
        renderAll();
      }
    };
  }

  var refreshImpl = null;
  global.PhonesCore = PhonesCore;
  global.PhonesModule = {
    init: init,
    refresh: function () { if (refreshImpl) refreshImpl(); }
  };

  // Node 测试用：require('./phones.js') 可拿到核心逻辑。
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { PhonesCore: PhonesCore, PhonesModule: global.PhonesModule };
  }
})(typeof window !== 'undefined' ? window : globalThis);
