/*
 * units.js — 印度生活百宝箱：单位换算模块（纯原生 JS，无依赖）
 *
 * 对外接口：
 *   window.UnitsCore   —— 纯换算核心，可在浏览器和 Node 中使用
 *     UnitsCore.convert(value, from, to)  按单位 id 或别名换算，返回数字
 *       例：convert(0, 'celsius', 'fahrenheit') === 32
 *           convert(1, 'mile', 'km') ≈ 1.609344
 *           convert(1, 'lakh', 'one') === 100000
 *           convert(1, 'lakh', 'wan') === 10        （1 lakh = 10 万）
 *           convert(1, 'crore', 'wan') === 1000     （1 crore = 1000 万）
 *     UnitsCore.CATEGORIES                  类别与单位定义表
 *     UnitsCore.resolveUnit(name)           别名 -> 标准单位 id，未知返回 null
 *     UnitsCore.formatNumber(n)             带千分位的显示格式化
 *   window.UnitsModule —— 界面模块
 *     UnitsModule.init(el)  el 为 DOM 元素或 CSS 选择器字符串
 *
 * 换算原理：
 *   - 除温度外，每个单位都有 factor = “1 个该单位等于多少个基准单位”，
 *     换算公式：结果 = value * factor(from) / factor(to)。
 *   - 温度是仿射换算（有偏移量），单独走 摄氏 <-> 华氏/开尔文 公式。
 *   - 跨类别换算（如米 -> 千克）会抛错，避免悄悄给出无意义的结果。
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 单位定义表                                                          */
  /* ------------------------------------------------------------------ */

  var CATEGORIES = [
    {
      id: 'temperature',
      label: '温度',
      note: '印度天气预报和体温计多用摄氏度（°C）；华氏度（°F）常见于美国资料。发烧参考：37°C 正常，38°C 以上算发烧。',
      presets: [
        { label: '冰点 0°C', value: 0, from: 'celsius' },
        { label: '体温 37°C', value: 37, from: 'celsius' },
        { label: '发烧 38.5°C', value: 38.5, from: 'celsius' },
        { label: '印度夏天 45°C', value: 45, from: 'celsius' }
      ],
      units: [
        { id: 'celsius', label: '摄氏度', symbol: '°C' },
        { id: 'fahrenheit', label: '华氏度', symbol: '°F' },
        { id: 'kelvin', label: '开尔文', symbol: 'K' }
      ]
    },
    {
      id: 'length',
      label: '长度',
      note: '印度身高、布料、家具常用英尺（foot）和英寸（inch），路程用公里（km），英里（mile）多见于进口资料。1 英尺 = 12 英寸。',
      presets: [
        { label: '身高 5.5 英尺', value: 5.5, from: 'foot' },
        { label: '1 英里', value: 1, from: 'mile' },
        { label: '电视 55 英寸', value: 55, from: 'inch' }
      ],
      // 基准单位：米（m）
      units: [
        { id: 'm', label: '米', symbol: 'm', factor: 1 },
        { id: 'km', label: '千米/公里', symbol: 'km', factor: 1000 },
        { id: 'cm', label: '厘米', symbol: 'cm', factor: 0.01 },
        { id: 'mm', label: '毫米', symbol: 'mm', factor: 0.001 },
        { id: 'inch', label: '英寸', symbol: 'inch', factor: 0.0254 },
        { id: 'foot', label: '英尺', symbol: 'foot', factor: 0.3048 },
        { id: 'yard', label: '码', symbol: 'yard', factor: 0.9144 },
        { id: 'mile', label: '英里', symbol: 'mile', factor: 1609.344 }
      ]
    },
    {
      id: 'weight',
      label: '重量',
      note: '印度买菜、称重用千克（kg）和克（g）；磅（lb）多见于进口商品和健身房。1 斤 = 0.5 千克，1 千克 = 2 斤。',
      presets: [
        { label: '1 斤', value: 1, from: 'jin' },
        { label: '体重 70kg', value: 70, from: 'kg' },
        { label: '1 磅', value: 1, from: 'lb' }
      ],
      // 基准单位：千克（kg）
      units: [
        { id: 'kg', label: '千克/公斤', symbol: 'kg', factor: 1 },
        { id: 'g', label: '克', symbol: 'g', factor: 0.001 },
        { id: 'jin', label: '斤', symbol: '斤', factor: 0.5 },
        { id: 'lb', label: '磅', symbol: 'lb', factor: 0.45359237 },
        { id: 'tonne', label: '吨', symbol: 't', factor: 1000 }
      ]
    },
    {
      id: 'area',
      label: '面积',
      note: '印度房子面积常用平方英尺（sq ft），土地常用英亩（acre）。1 亩 ≈ 666.67㎡，1 公顷 = 15 亩 = 10000㎡。',
      presets: [
        { label: '房子 1000 平方英尺', value: 1000, from: 'sqft' },
        { label: '1 亩地', value: 1, from: 'mu' },
        { label: '1 英亩', value: 1, from: 'acre' }
      ],
      // 基准单位：平方米（㎡）
      units: [
        { id: 'm2', label: '平方米', symbol: '㎡', factor: 1 },
        { id: 'sqft', label: '平方英尺', symbol: 'sq ft', factor: 0.09290304 },
        { id: 'mu', label: '亩', symbol: '亩', factor: 2000 / 3 },
        { id: 'hectare', label: '公顷', symbol: 'ha', factor: 10000 },
        { id: 'acre', label: '英亩', symbol: 'acre', factor: 4046.8564224 }
      ]
    },
    {
      id: 'volume',
      label: '体积/容量',
      note: '印度油价、水量用升（L）。加仑分两种：美制加仑 ≈ 3.785L，英制加仑 ≈ 4.546L（印度旧制多为英制），看清来源再换算。',
      presets: [
        { label: '1 美制加仑', value: 1, from: 'us_gallon' },
        { label: '1 英制加仑', value: 1, from: 'imp_gallon' },
        { label: '矿泉水 500mL', value: 500, from: 'ml' }
      ],
      // 基准单位：升（L）
      units: [
        { id: 'l', label: '升', symbol: 'L', factor: 1 },
        { id: 'ml', label: '毫升', symbol: 'mL', factor: 0.001 },
        { id: 'us_gallon', label: '美制加仑', symbol: 'gal (US)', factor: 3.785411784 },
        { id: 'imp_gallon', label: '英制加仑', symbol: 'gal (UK)', factor: 4.54609 },
        { id: 'm3', label: '立方米', symbol: 'm³', factor: 1000 }
      ]
    },
    {
      id: 'speed',
      label: '速度',
      note: '印度车速表和限速牌用 km/h；mph（英里/小时）多见于美国资料。1 mph ≈ 1.609 km/h。',
      presets: [
        { label: '市区 40 km/h', value: 40, from: 'kmh' },
        { label: '高速 100 km/h', value: 100, from: 'kmh' },
        { label: '60 mph', value: 60, from: 'mph' }
      ],
      // 基准单位：千米/小时（km/h）
      units: [
        { id: 'kmh', label: '千米/小时', symbol: 'km/h', factor: 1 },
        { id: 'mph', label: '英里/小时', symbol: 'mph', factor: 1.609344 },
        { id: 'ms', label: '米/秒', symbol: 'm/s', factor: 3.6 }
      ]
    },
    {
      id: 'data',
      label: '数据流量',
      note: '按二进制换算：1 GB = 1024 MB，1 TB = 1024 GB。注意硬盘厂商常用十进制（1 GB = 1000 MB），所以标称容量看起来会“变小”。',
      presets: [
        { label: '流量包 1.5 GB/天', value: 1.5, from: 'gb' },
        { label: '照片 5 MB', value: 5, from: 'mb' },
        { label: '手机存储 256 GB', value: 256, from: 'gb' }
      ],
      // 基准单位：MB（二进制，1 GB = 1024 MB）
      units: [
        { id: 'kb', label: 'KB', symbol: 'KB', factor: 1 / 1024 },
        { id: 'mb', label: 'MB', symbol: 'MB', factor: 1 },
        { id: 'gb', label: 'GB', symbol: 'GB', factor: 1024 },
        { id: 'tb', label: 'TB', symbol: 'TB', factor: 1024 * 1024 }
      ]
    },
    {
      id: 'india_number',
      label: '印度计数 (lakh/crore)',
      note: '印度不按“万/亿”计数，而用 lakh 和 crore：' +
        '1 lakh = 100,000 = 10 万；1 crore = 10,000,000 = 1000 万 = 0.1 亿；' +
        '100 lakh = 1 crore。例：₹5 lakh = 50 万卢比，₹1 crore = 1000 万卢比，' +
        '工资说的 10 LPA = 每年 10 lakh = 100 万卢比/年。' +
        '这里只换算计数单位，卢比折人民币请用汇率模块。',
      presets: [
        { label: '₹5 lakh', value: 5, from: 'lakh' },
        { label: '₹1 crore', value: 1, from: 'crore' },
        { label: '100 万', value: 100, from: 'wan' }
      ],
      // 基准单位：个（计数单位，金额时即 1 元/1 卢比这样的“个位”）
      units: [
        { id: 'one', label: '个/元（计数）', symbol: '个', factor: 1 },
        { id: 'thousand', label: '千', symbol: '千', factor: 1000 },
        { id: 'wan', label: '万', symbol: '万', factor: 10000 },
        { id: 'lakh', label: 'lakh（十万）', symbol: 'lakh', factor: 100000 },
        { id: 'crore', label: 'crore（千万）', symbol: 'crore', factor: 10000000 },
        { id: 'yi', label: '亿', symbol: '亿', factor: 100000000 }
      ]
    }
  ];

  /* 别名表：方便用符号、中文名、英文名调用 convert()。键统一小写、无空格。 */
  var ALIASES = {
    // 温度
    'c': 'celsius', '°c': 'celsius', '摄氏度': 'celsius', '摄氏': 'celsius',
    'f': 'fahrenheit', '°f': 'fahrenheit', '华氏度': 'fahrenheit', '华氏': 'fahrenheit',
    'k': 'kelvin', '开尔文': 'kelvin',
    // 长度
    '米': 'm', 'meter': 'm', 'meters': 'm', 'metre': 'm',
    '千米': 'km', '公里': 'km', 'kilometer': 'km', 'kilometre': 'km',
    '厘米': 'cm', '毫米': 'mm',
    'in': 'inch', 'inches': 'inch', '英寸': 'inch', '"': 'inch',
    'ft': 'foot', 'feet': 'foot', '英尺': 'foot', "'": 'foot',
    'yd': 'yard', '码': 'yard',
    'mi': 'mile', 'miles': 'mile', '英里': 'mile',
    // 重量
    '千克': 'kg', '公斤': 'kg', '克': 'g', 'gram': 'g',
    'lbs': 'lb', 'pound': 'lb', 'pounds': 'lb', '磅': 'lb',
    '市斤': 'jin', '吨': 'tonne', 't': 'tonne',
    // 面积
    '㎡': 'm2', '平方米': 'm2', 'sqm': 'm2', 'm²': 'm2',
    'ft2': 'sqft', 'sq.ft': 'sqft', '平方英尺': 'sqft',
    '亩': 'mu', 'ha': 'hectare', '公顷': 'hectare',
    '英亩': 'acre', 'acres': 'acre',
    // 体积
    '升': 'l', 'liter': 'l', 'litre': 'l',
    '毫升': 'ml',
    'gallon': 'us_gallon', 'gal': 'us_gallon', '加仑': 'us_gallon',
    '美制加仑': 'us_gallon', '英制加仑': 'imp_gallon',
    '立方米': 'm3', 'm³': 'm3',
    // 速度
    'km/h': 'kmh', 'kph': 'kmh', '千米/小时': 'kmh', '公里/小时': 'kmh',
    '英里/小时': 'mph', 'm/s': 'ms', '米/秒': 'ms',
    // 数据
    '千字节': 'kb', '兆': 'mb', '吉': 'gb',
    // 印度计数
    'unit': 'one', '个': 'one', '元': 'one', '卢比': 'one',
    '千': 'thousand', '万': 'wan', '亿': 'yi',
    'lakhs': 'lakh', 'crores': 'crore', 'cr': 'crore'
  };

  /* 单位索引：id -> { category, unit } */
  var UNIT_INDEX = {};
  CATEGORIES.forEach(function (cat) {
    cat.units.forEach(function (unit) {
      UNIT_INDEX[unit.id] = { category: cat, unit: unit };
    });
  });

  function normalizeName(name) {
    return String(name == null ? '' : name).trim().toLowerCase().replace(/\s+/g, '');
  }

  /** 把别名/符号/中文名解析成标准单位 id；未知返回 null。 */
  function resolveUnit(name) {
    var key = normalizeName(name);
    if (UNIT_INDEX[key]) return key;
    if (ALIASES[key]) return ALIASES[key];
    // ALIASES 里带空格或斜杠的键（如 'sq ft'、'km/h'）已在上面按原样存，
    // 这里再按“去空格”后的键兜底匹配一次。
    for (var alias in ALIASES) {
      if (normalizeName(alias) === key) return ALIASES[alias];
    }
    return null;
  }

  function getCategory(categoryId) {
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === categoryId) return CATEGORIES[i];
    }
    return null;
  }

  /* 温度：先统一转成摄氏度，再转到目标单位。 */
  function toCelsius(value, fromId) {
    if (fromId === 'celsius') return value;
    if (fromId === 'fahrenheit') return (value - 32) * 5 / 9;
    if (fromId === 'kelvin') return value - 273.15;
    throw new Error('未知温度单位：' + fromId);
  }
  function fromCelsius(celsius, toId) {
    if (toId === 'celsius') return celsius;
    if (toId === 'fahrenheit') return celsius * 9 / 5 + 32;
    if (toId === 'kelvin') return celsius + 273.15;
    throw new Error('未知温度单位：' + toId);
  }

  /**
   * 核心换算：convert(value, from, to) -> number
   * from/to 可用标准 id（如 'mile'）、符号（如 'km'、'㎡'）或中文名（如 '英里'）。
   * 未知单位、跨类别、非数字输入都会抛错，调用方应捕获并提示用户。
   */
  function convert(value, from, to) {
    if (value === '' || value === null || value === undefined) {
      throw new TypeError('请输入要换算的数字');
    }
    var num = Number(value);
    if (!isFinite(num)) throw new TypeError('不是有效数字：' + value);

    var fromId = resolveUnit(from);
    var toId = resolveUnit(to);
    if (!fromId) throw new RangeError('未知单位：' + from);
    if (!toId) throw new RangeError('未知单位：' + to);
    if (fromId === toId) return num;

    var fromInfo = UNIT_INDEX[fromId];
    var toInfo = UNIT_INDEX[toId];
    if (fromInfo.category.id !== toInfo.category.id) {
      throw new RangeError(
        '不能跨类别换算：' + fromInfo.unit.label + '（' + fromInfo.category.label +
        '）-> ' + toInfo.unit.label + '（' + toInfo.category.label + '）'
      );
    }

    if (fromInfo.category.id === 'temperature') {
      return fromCelsius(toCelsius(num, fromId), toId);
    }
    return num * fromInfo.unit.factor / toInfo.unit.factor;
  }

  /** 显示格式化：千分位 + 最多 6 位小数；极大/极小用科学计数法。 */
  function formatNumber(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    if (n === 0) return '0';
    var abs = Math.abs(n);
    if (abs >= 1e15 || abs < 1e-6) {
      return n.toExponential(6).replace(/\.?0+e/, 'e');
    }
    return n.toLocaleString('zh-CN', { maximumFractionDigits: 6 });
  }

  /* 输入框回填用：纯数字字符串（无千分位），保留约 10 位有效数字。 */
  function plainNumber(n) {
    if (!isFinite(n)) return '';
    if (n === 0) return '0';
    return String(Number(n.toPrecision(10)));
  }

  var UnitsCore = {
    CATEGORIES: CATEGORIES,
    ALIASES: ALIASES,
    convert: convert,
    resolveUnit: resolveUnit,
    getCategory: getCategory,
    formatNumber: formatNumber,
    plainNumber: plainNumber
  };

  /* ------------------------------------------------------------------ */
  /* 界面                                                                */
  /* ------------------------------------------------------------------ */

  var STYLE_ID = 'ilt-units-style';
  var CSS = [
    '.ilt-units{font-family:inherit;color:inherit}',
    '.ilt-units *{box-sizing:border-box}',
    '.ilt-units-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}',
    '.ilt-units-tab{border:1px solid #c9d2dc;background:#fff;color:#243447;border-radius:999px;padding:6px 12px;cursor:pointer;font-size:14px}',
    '.ilt-units-tab.active{background:#1565c0;border-color:#1565c0;color:#fff}',
    '.ilt-units-main{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}',
    '.ilt-units-main input,.ilt-units-main select{padding:8px;border:1px solid #c9d2dc;border-radius:8px;font-size:16px;background:#fff;color:#243447}',
    '.ilt-units-main input{width:150px}',
    '.ilt-units-main select{flex:1 1 130px;width:auto;min-width:0}',
    '.ilt-units-swap{border:1px solid #c9d2dc;background:#eef3f8;border-radius:8px;padding:8px 12px;cursor:pointer;font-size:15px}',
    '.ilt-units-result{font-size:20px;font-weight:700;margin:6px 0 12px;word-break:break-all}',
    '.ilt-units-presets{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}',
    '.ilt-units-preset{border:1px dashed #90a4b8;background:transparent;color:inherit;border-radius:999px;padding:4px 10px;cursor:pointer;font-size:13px}',
    '.ilt-units-note{background:#fff8e1;border:1px solid #ffe082;border-radius:8px;padding:10px 12px;font-size:14px;line-height:1.7;margin:0 0 12px}',
    '.ilt-units-tablewrap{overflow-x:auto}',
    '.ilt-units table{border-collapse:collapse;width:100%;min-width:320px}',
    '.ilt-units th,.ilt-units td{border:1px solid #dde5ec;padding:8px;text-align:left;font-size:15px}',
    '.ilt-units th{background:#eef3f8}',
    '.ilt-units td input{width:100%;min-width:130px;padding:6px;border:1px solid #c9d2dc;border-radius:6px;font-size:15px}',
    '.ilt-units-hint{opacity:.7;font-size:13px;margin:6px 0 0}'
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

  /**
   * 初始化界面：类别页签 + 主换算（输入/源单位/目标单位/交换）+
   * 双向结果表（在任意一行输入，其他行自动换算）。
   */
  function init(el) {
    if (typeof document === 'undefined') return;
    var root = typeof el === 'string' ? document.querySelector(el) : el;
    if (!root || root.dataset.iltInited) return;
    ensureStyle();

    var state = {
      categoryId: 'temperature',
      from: 'celsius',
      to: 'fahrenheit',
      value: 37
    };

    root.innerHTML =
      '<div class="ilt-units">' +
        '<div class="ilt-units-tabs" role="tablist"></div>' +
        '<div class="ilt-units-main">' +
          '<input class="ilt-units-value" type="number" inputmode="decimal" step="any" aria-label="输入数值">' +
          '<select class="ilt-units-from" aria-label="源单位"></select>' +
          '<button type="button" class="ilt-units-swap" title="交换单位">⇄ 交换</button>' +
          '<select class="ilt-units-to" aria-label="目标单位"></select>' +
        '</div>' +
        '<div class="ilt-units-result" aria-live="polite"></div>' +
        '<div class="ilt-units-presets"></div>' +
        '<div class="ilt-units-note"></div>' +
        '<div class="ilt-units-tablewrap"><table>' +
          '<thead><tr><th>单位</th><th>数值（任意一行可改）</th><th>符号</th></tr></thead>' +
          '<tbody class="ilt-units-rows"></tbody>' +
        '</table></div>' +
        '<p class="ilt-units-hint">双向换算：在上表任意一行输入数字，其他行和上方结果会同步更新。</p>' +
      '</div>';

    var tabsEl = root.querySelector('.ilt-units-tabs');
    var valueEl = root.querySelector('.ilt-units-value');
    var fromEl = root.querySelector('.ilt-units-from');
    var toEl = root.querySelector('.ilt-units-to');
    var resultEl = root.querySelector('.ilt-units-result');
    var presetsEl = root.querySelector('.ilt-units-presets');
    var noteEl = root.querySelector('.ilt-units-note');
    var rowsEl = root.querySelector('.ilt-units-rows');

    function currentCategory() { return getCategory(state.categoryId); }
    function unitOf(id) { return UNIT_INDEX[id].unit; }

    function renderTabs() {
      tabsEl.innerHTML = CATEGORIES.map(function (cat) {
        return '<button type="button" role="tab" class="ilt-units-tab' +
          (cat.id === state.categoryId ? ' active' : '') +
          '" data-cat="' + cat.id + '">' + escapeHtml(cat.label) + '</button>';
      }).join('');
      Array.prototype.forEach.call(tabsEl.querySelectorAll('.ilt-units-tab'), function (btn) {
        btn.addEventListener('click', function () {
          var cat = getCategory(btn.getAttribute('data-cat'));
          state.categoryId = cat.id;
          state.from = cat.units[0].id;
          state.to = cat.units.length > 1 ? cat.units[1].id : cat.units[0].id;
          // 印度计数默认演示 1 lakh；其余类别默认 1 个源单位（温度保留 37）。
          state.value = cat.id === 'temperature' ? 37 : 1;
          renderCategory();
        });
      });
    }

    function unitOptions(selectedId) {
      return currentCategory().units.map(function (unit) {
        return '<option value="' + unit.id + '"' +
          (unit.id === selectedId ? ' selected' : '') + '>' +
          escapeHtml(unit.label + ' (' + unit.symbol + ')') + '</option>';
      }).join('');
    }

    function renderCategory() {
      renderTabs();
      fromEl.innerHTML = unitOptions(state.from);
      toEl.innerHTML = unitOptions(state.to);
      valueEl.value = plainNumber(state.value);
      noteEl.textContent = currentCategory().note;

      presetsEl.innerHTML = (currentCategory().presets || []).map(function (p, i) {
        return '<button type="button" class="ilt-units-preset" data-preset="' + i + '">' +
          escapeHtml(p.label) + '</button>';
      }).join('');
      Array.prototype.forEach.call(presetsEl.querySelectorAll('.ilt-units-preset'), function (btn) {
        btn.addEventListener('click', function () {
          var p = currentCategory().presets[Number(btn.getAttribute('data-preset'))];
          state.value = p.value;
          state.from = p.from;
          if (state.to === state.from) {
            var others = currentCategory().units.filter(function (u) { return u.id !== state.from; });
            state.to = others.length ? others[0].id : state.from;
          }
          renderCategory();
        });
      });

      rowsEl.innerHTML = currentCategory().units.map(function (unit) {
        return '<tr><td>' + escapeHtml(unit.label) + '</td>' +
          '<td><input type="number" inputmode="decimal" step="any" data-unit="' + unit.id +
          '" aria-label="' + escapeHtml(unit.label) + '"></td>' +
          '<td>' + escapeHtml(unit.symbol) + '</td></tr>';
      }).join('');
      Array.prototype.forEach.call(rowsEl.querySelectorAll('input[data-unit]'), function (input) {
        input.addEventListener('input', function () {
          var v = parseFloat(input.value);
          if (!isFinite(v)) return; // 输入中途（如只打了“-”）先不联动
          state.value = v;
          state.from = input.getAttribute('data-unit');
          fromEl.value = state.from;
          valueEl.value = input.value;
          updateOutputs(input);
        });
      });

      updateOutputs(null);
    }

    /* 根据 state 刷新主结果和双向表；exceptInput 为正在编辑的行，不回写以免打断输入。 */
    function updateOutputs(exceptInput) {
      var result;
      try {
        result = convert(state.value, state.from, state.to);
      } catch (e) {
        resultEl.textContent = e.message;
        return;
      }
      resultEl.textContent =
        formatNumber(state.value) + ' ' + unitOf(state.from).symbol +
        ' = ' + formatNumber(result) + ' ' + unitOf(state.to).symbol;

      Array.prototype.forEach.call(rowsEl.querySelectorAll('input[data-unit]'), function (input) {
        if (input === exceptInput) return;
        try {
          input.value = plainNumber(convert(state.value, state.from, input.getAttribute('data-unit')));
        } catch (e) {
          input.value = '';
        }
      });
    }

    valueEl.addEventListener('input', function () {
      var v = parseFloat(valueEl.value);
      if (!isFinite(v)) {
        resultEl.textContent = '请输入数字';
        return;
      }
      state.value = v;
      updateOutputs(null);
    });
    fromEl.addEventListener('change', function () {
      state.from = fromEl.value;
      updateOutputs(null);
    });
    toEl.addEventListener('change', function () {
      state.to = toEl.value;
      updateOutputs(null);
    });
    root.querySelector('.ilt-units-swap').addEventListener('click', function () {
      // 交换时把当前结果作为新输入，等值关系保持不变。
      try {
        state.value = convert(state.value, state.from, state.to);
      } catch (e) { /* 保持原值 */ }
      var tmp = state.from;
      state.from = state.to;
      state.to = tmp;
      renderCategory();
    });

    renderCategory();
    root.dataset.iltInited = '1';
  }

  global.UnitsCore = UnitsCore;
  global.UnitsModule = { init: init };

  // Node 测试用：require('./units.js') 可拿到核心逻辑。
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { UnitsCore: UnitsCore, UnitsModule: global.UnitsModule };
  }
})(typeof window !== 'undefined' ? window : globalThis);
