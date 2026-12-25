/*
 * test_js.js — 印度生活百宝箱 JS 集成测试（Node 运行，无依赖）
 * 用法：node tests/test_js.js
 * 用 vm + fs 加载 data/phrases.js 与 js/*.js，配最小 window/localStorage/document 桩，
 * 断言各模块核心纯函数。每个断言打印 PASS/FAIL（缺失文件打印 SKIP），失败 exit 1。
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..');

/* ---------------- 最小浏览器桩 ---------------- */

function makeElement() {
  var el = {
    children: [],
    style: {},
    dataset: {},
    classList: { add: function () {}, remove: function () {}, toggle: function () {} },
    textContent: '',
    innerHTML: '',
    value: '',
    appendChild: function (child) { el.children.push(child); return child; },
    removeChild: function () {},
    setAttribute: function () {},
    getAttribute: function () { return null; },
    addEventListener: function () {},
    removeEventListener: function () {},
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    select: function () {},
    focus: function () {},
    click: function () {}
  };
  return el;
}

var storageData = {};
var localStorageStub = {
  getItem: function (k) {
    return Object.prototype.hasOwnProperty.call(storageData, k) ? storageData[k] : null;
  },
  setItem: function (k, v) { storageData[k] = String(v); },
  removeItem: function (k) { delete storageData[k]; },
  clear: function () { storageData = {}; }
};

var documentStub = {
  head: makeElement(),
  body: makeElement(),
  createElement: function () { return makeElement(); },
  getElementById: function () { return null; },
  querySelector: function () { return null; },
  querySelectorAll: function () { return []; },
  addEventListener: function () {},
  execCommand: function () { return false; }
};

var sandbox = {
  console: console,
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  setInterval: setInterval,
  clearInterval: clearInterval,
  localStorage: localStorageStub,
  document: documentStub,
  navigator: {},
  crypto: require('crypto').webcrypto,
  location: { href: 'file:///india-life-toolbox/index.html' }
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

/* ---------------- 加载模块（缺失则跳过并报告） ---------------- */

var FILES = [
  'data/phrases.js',
  'js/money.js',
  'js/shopping.js',
  'js/units.js',
  'js/phones.js',
  'js/utils-tools.js'
];
var loaded = {};
var skippedFiles = [];
var loadFailures = 0;

FILES.forEach(function (rel) {
  var full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    loaded[rel] = false;
    skippedFiles.push(rel);
    console.log('SKIP load ' + rel + ' (文件缺失，跳过该模块测试)');
    return;
  }
  try {
    vm.runInContext(fs.readFileSync(full, 'utf8'), sandbox, { filename: rel });
    loaded[rel] = true;
    console.log('LOAD ' + rel);
  } catch (e) {
    loaded[rel] = false;
    skippedFiles.push(rel + ' (加载报错: ' + e.message + ')');
    console.log('FAIL load ' + rel + ' — ' + e.message);
    loadFailures += 1;
  }
});

/* ---------------- 断言框架 ---------------- */

var passed = 0;
var failed = 0;
var failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('PASS ' + name);
  } catch (e) {
    failed += 1;
    failures.push(name + ': ' + e.message);
    console.log('FAIL ' + name + ' — ' + e.message);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || '断言失败');
}

function approx(actual, expected, eps, msg) {
  eps = eps == null ? 1e-9 : eps;
  assert(typeof actual === 'number' && isFinite(actual),
    (msg || '') + ' 期望数字 ' + expected + '，实际 ' + actual);
  assert(Math.abs(actual - expected) <= eps,
    (msg || '') + ' 期望 ≈' + expected + '，实际 ' + actual);
}

/* ---------------- data/phrases.js ---------------- */

if (loaded['data/phrases.js']) {
  test('PHRASES 是数组且 >= 72 条', function () {
    assert(Array.isArray(sandbox.PHRASES), 'window.PHRASES 不是数组');
    assert(sandbox.PHRASES.length >= 72, '只有 ' + sandbox.PHRASES.length + ' 条');
  });
  test('PHRASES 每条四语（zh/en/gu/hi）齐全且非空', function () {
    sandbox.PHRASES.forEach(function (p, i) {
      ['zh', 'en', 'gu', 'hi'].forEach(function (lang) {
        assert(typeof p[lang] === 'string' && p[lang].trim() !== '',
          '第 ' + i + ' 条 (' + (p.id || '?') + ') 缺 ' + lang);
      });
    });
  });
  test('PHRASES id 唯一且 scene 非空', function () {
    var seen = {};
    sandbox.PHRASES.forEach(function (p) {
      assert(p.id && !seen[p.id], 'id 重复或缺失: ' + p.id);
      seen[p.id] = true;
      assert(typeof p.scene === 'string' && p.scene !== '', p.id + ' 缺 scene');
    });
  });
}

/* ---------------- js/money.js : MoneyCore.convert ---------------- */

if (loaded['js/money.js']) {
  var MoneyCore = sandbox.MoneyCore;
  var rates = { INR: 1, CNY: 0.08, USD: 0.012 };
  test('MoneyCore 已挂载且 convert 是函数', function () {
    assert(MoneyCore && typeof MoneyCore.convert === 'function', 'MoneyCore.convert 缺失');
  });
  test('MoneyCore.convert 1000 INR -> 80 CNY（自定义汇率）', function () {
    approx(MoneyCore.convert(1000, 'INR', 'CNY', rates), 80);
  });
  test('MoneyCore.convert 80 CNY -> 1000 INR（反向）', function () {
    approx(MoneyCore.convert(80, 'CNY', 'INR', rates), 1000);
  });
  test('MoneyCore.convert 同币种原样返回', function () {
    approx(MoneyCore.convert(123.45, 'INR', 'INR', rates), 123.45);
  });
  test('MoneyCore.convert 跨币种 CNY -> USD', function () {
    approx(MoneyCore.convert(80, 'CNY', 'USD', rates), 12);
  });
  test('MoneyCore.convert 默认汇率可用（1000 INR -> CNY 为正数）', function () {
    var v = MoneyCore.convert(1000, 'INR', 'CNY');
    assert(isFinite(v) && v > 0, '默认汇率结果异常: ' + v);
    approx(v, 1000 * MoneyCore.DEFAULT_RATES.CNY, 1e-9);
  });
  test('MoneyCore.convert 非法入参返回 NaN', function () {
    assert(isNaN(MoneyCore.convert('abc', 'INR', 'CNY', rates)), '非数字金额应 NaN');
    assert(isNaN(MoneyCore.convert(100, 'INR', 'EUR', rates)), '未知币种应 NaN');
    assert(isNaN(MoneyCore.convert(100, 'INR', 'CNY', { INR: 1, CNY: 0 })), '零汇率应 NaN');
  });
  test('MoneyCore.format 带货币符号与千分位', function () {
    var s = MoneyCore.format(1234.5, 'INR');
    assert(s.indexOf('₹') === 0 && s.indexOf('1,234.50') !== -1, 'format 结果: ' + s);
  });
}

/* ---------------- js/shopping.js : ShoppingCore ---------------- */

if (loaded['js/shopping.js']) {
  var ShoppingCore = sandbox.ShoppingCore;
  var expenses = [
    { date: '2026-12-01', category: '餐饮', amount: 100, note: '午饭' },
    { date: '2026-12-02', category: '交通', amount: 50, note: '打车' },
    { date: '2026-12-03', category: '未知类', amount: 20, note: '' },
    { date: '2027-01-01', category: '餐饮', amount: 30, note: '晚饭' },
    { date: '2027-01-02', category: '餐饮', amount: 'x', note: '坏数据应忽略' }
  ];
  test('ShoppingCore 已挂载且 summarize/toCSV 是函数', function () {
    assert(ShoppingCore && typeof ShoppingCore.summarize === 'function', 'summarize 缺失');
    assert(typeof ShoppingCore.toCSV === 'function', 'toCSV 缺失');
  });
  test('ShoppingCore.summarize 总额/条数（坏数据忽略）', function () {
    var s = ShoppingCore.summarize(expenses, '2026-12');
    approx(s.total, 200);
    assert(s.count === 4, 'count 期望 4，实际 ' + s.count);
  });
  test('ShoppingCore.summarize 按分类汇总（未知类归其他）', function () {
    var s = ShoppingCore.summarize(expenses, '2026-12');
    approx(s.byCategory['餐饮'].total, 130);
    approx(s.byCategory['交通'].total, 50);
    approx(s.byCategory['其他'].total, 20);
    approx(s.byCategory['餐饮'].percent, 65, 1e-9);
    ShoppingCore.CATEGORIES.forEach(function (c) {
      assert(s.byCategory[c], 'byCategory 缺分类 ' + c);
    });
  });
  test('ShoppingCore.summarize 按月汇总', function () {
    var s = ShoppingCore.summarize(expenses, '2026-12');
    approx(s.monthTotal, 170);
    assert(s.monthCount === 3, 'monthCount 期望 3，实际 ' + s.monthCount);
    approx(s.byMonth['2026-12'], 170);
    approx(s.byMonth['2027-01'], 30);
    approx(s.monthByCategory['餐饮'].total, 100);
  });
  test('ShoppingCore.summarize 空数组为零', function () {
    var s = ShoppingCore.summarize([], '2026-12');
    assert(s.total === 0 && s.count === 0 && s.monthTotal === 0, '空汇总不为零');
  });
  test('ShoppingCore.toCSV 记账：BOM + 表头 + 数据行', function () {
    var csv = ShoppingCore.toCSV(expenses.slice(0, 2));
    assert(csv.charCodeAt(0) === 0xFEFF, '缺 BOM');
    assert(csv.indexOf('日期,分类,金额(INR),备注') !== -1, '表头不对: ' + csv);
    assert(csv.indexOf('2026-12-01,餐饮,100,午饭') !== -1, '数据行不对: ' + csv);
  });
  test('ShoppingCore.toCSV 含逗号/引号的备注正确转义', function () {
    var csv = ShoppingCore.toCSV([
      { date: '2026-12-01', category: '餐饮', amount: 10, note: 'a,"b"' }
    ]);
    assert(csv.indexOf('"a,""b"""') !== -1, '转义不对: ' + csv);
  });
  test('ShoppingCore.toCSV 购物清单小计', function () {
    var csv = ShoppingCore.toCSV([
      { name: '牛奶', qty: 2, unit: '瓶', price: 30, bought: true }
    ]);
    assert(csv.indexOf('名称,数量,单位,预估单价(INR),小计(INR),已买') !== -1, '表头不对');
    assert(csv.indexOf('牛奶,2,瓶,30,60,是') !== -1, '小计行不对: ' + csv);
  });
  test('ShoppingCore.toCSV 空数组仅 BOM', function () {
    assert(ShoppingCore.toCSV([]) === '\uFEFF', '空 CSV 应仅含 BOM');
  });
}

/* ---------------- js/units.js : UnitsCore ---------------- */

if (loaded['js/units.js']) {
  var UnitsCore = sandbox.UnitsCore;
  test('UnitsCore 已挂载且 convert 是函数', function () {
    assert(UnitsCore && typeof UnitsCore.convert === 'function', 'UnitsCore.convert 缺失');
  });
  test('UnitsCore 温度 0°C = 32°F、100°C = 212°F', function () {
    approx(UnitsCore.convert(0, 'celsius', 'fahrenheit'), 32);
    approx(UnitsCore.convert(100, 'celsius', 'fahrenheit'), 212);
    approx(UnitsCore.convert(37, 'celsius', 'fahrenheit'), 98.6, 1e-9);
    approx(UnitsCore.convert(0, 'celsius', 'kelvin'), 273.15);
  });
  test('UnitsCore 长度 1 mile ≈ 1.609344 km、1 foot = 12 inch', function () {
    approx(UnitsCore.convert(1, 'mile', 'km'), 1.609344, 1e-9);
    approx(UnitsCore.convert(1, 'foot', 'inch'), 12, 1e-9);
    approx(UnitsCore.convert(1000, 'm', 'km'), 1);
  });
  test('UnitsCore 印度计数 1 lakh = 10 万、1 crore = 1000 万', function () {
    approx(UnitsCore.convert(1, 'lakh', 'one'), 100000);
    approx(UnitsCore.convert(1, 'lakh', 'wan'), 10);
    approx(UnitsCore.convert(1, 'crore', 'wan'), 1000);
  });
  test('UnitsCore 重量 1 kg = 2 斤', function () {
    approx(UnitsCore.convert(1, 'kg', 'jin'), 2, 1e-9);
  });
  test('UnitsCore 跨类别/未知单位抛错', function () {
    assertThrows(function () { UnitsCore.convert(1, 'm', 'kg'); }, '跨类别应抛错');
    assertThrows(function () { UnitsCore.convert(1, 'm', 'nope'); }, '未知单位应抛错');
    assertThrows(function () { UnitsCore.convert('x', 'm', 'km'); }, '非数字应抛错');
  });
  test('UnitsCore.resolveUnit / formatNumber', function () {
    assert(UnitsCore.resolveUnit('mile') === 'mile', 'resolveUnit(mile) 不对');
    assert(UnitsCore.resolveUnit('不存在的单位xyz') === null, '未知别名应 null');
    assert(UnitsCore.formatNumber(100000) === '100,000',
      'formatNumber 结果: ' + UnitsCore.formatNumber(100000));
  });
}

function assertThrows(fn, msg) {
  var threw = false;
  try { fn(); } catch (e) { threw = true; }
  assert(threw, msg);
}

/* ---------------- js/phones.js : PhonesCore.priceDiff ---------------- */

if (loaded['js/phones.js']) {
  var PhonesCore = sandbox.PhonesCore;
  test('PhonesCore 已挂载且 priceDiff 是函数', function () {
    assert(PhonesCore && typeof PhonesCore.priceDiff === 'function', 'priceDiff 缺失');
  });
  test('PhonesCore.priceDiff 印度更便宜', function () {
    var r = PhonesCore.priceDiff({ priceInr: 10000, priceCny: 1000 }, 0.08);
    approx(r.indiaPriceCny, 800);
    approx(r.diffCny, -200);
    approx(r.diffPercent, -20, 1e-9);
    assert(r.cheaper === 'india', 'cheaper 期望 india，实际 ' + r.cheaper);
  });
  test('PhonesCore.priceDiff 中国更便宜', function () {
    var r = PhonesCore.priceDiff({ priceInr: 20000, priceCny: 1000 }, 0.08);
    approx(r.indiaPriceCny, 1600);
    approx(r.diffCny, 600);
    assert(r.cheaper === 'china', 'cheaper 期望 china，实际 ' + r.cheaper);
  });
  test('PhonesCore.priceDiff 两地同价 / 缺价格', function () {
    var same = PhonesCore.priceDiff({ priceInr: 12500, priceCny: 1000 }, 0.08);
    assert(same.cheaper === 'same', '同价 cheaper 期望 same，实际 ' + same.cheaper);
    var missing = PhonesCore.priceDiff({ priceInr: 10000 }, 0.08);
    assert(missing.cheaper === null && missing.diffCny === null, '缺中国价应 cheaper/diff 为 null');
  });
  test('PhonesCore.priceDiff 兼容 indiaPriceInr/chinaPriceCny 字段名', function () {
    var r = PhonesCore.priceDiff({ indiaPriceInr: 10000, chinaPriceCny: 1000 }, 0.08);
    approx(r.indiaPriceCny, 800);
  });
  test('PhonesCore.resolveRate 解析 money 模块的 ilt_rates 对象', function () {
    var r = PhonesCore.resolveRate({ INR: 1, CNY: 0.082, USD: 0.0115 });
    approx(r.rate, 0.082);
    var d = PhonesCore.priceDiff({ priceInr: 10000, priceCny: 1000 },
      { INR: 1, CNY: 0.082, USD: 0.0115 });
    approx(d.indiaPriceCny, 820);
  });
  test('PhonesCore.SAMPLE_PHONES 示例机型均可算差价', function () {
    assert(Array.isArray(PhonesCore.SAMPLE_PHONES) && PhonesCore.SAMPLE_PHONES.length > 0,
      'SAMPLE_PHONES 为空');
    PhonesCore.SAMPLE_PHONES.forEach(function (p) {
      var r = PhonesCore.priceDiff(p, 0.082);
      assert(isFinite(r.indiaPriceCny) && isFinite(r.diffCny),
        p.name + ' 差价计算异常');
    });
  });
}

/* ---------------- js/utils-tools.js : UtilsCore ---------------- */

if (loaded['js/utils-tools.js']) {
  var UtilsCore = sandbox.UtilsCore;
  test('UtilsCore 已挂载且三函数齐全', function () {
    assert(UtilsCore, 'UtilsCore 缺失');
    ['countText', 'formatJSON', 'genPassword'].forEach(function (k) {
      assert(typeof UtilsCore[k] === 'function', 'UtilsCore.' + k + ' 缺失');
    });
  });
  test('UtilsCore.countText 中英混合计数', function () {
    var c = UtilsCore.countText('你好 hello world\n第二行');
    assert(c.chars === 18, 'chars 期望 18，实际 ' + c.chars);
    assert(c.charsNoSpaces === 15, 'charsNoSpaces 期望 15，实际 ' + c.charsNoSpaces);
    assert(c.chinese === 5, 'chinese 期望 5，实际 ' + c.chinese);
    assert(c.words === 2, 'words 期望 2，实际 ' + c.words);
    assert(c.lines === 2, 'lines 期望 2，实际 ' + c.lines);
    assert(c.paragraphs === 1, 'paragraphs 期望 1，实际 ' + c.paragraphs);
  });
  test('UtilsCore.countText 空字符串', function () {
    var c = UtilsCore.countText('');
    assert(c.chars === 0 && c.lines === 0 && c.paragraphs === 0 && c.words === 0,
      '空文本计数不为零: ' + JSON.stringify(c));
  });
  test('UtilsCore.formatJSON 合法 JSON 格式化', function () {
    var r = UtilsCore.formatJSON('{"a":1,"b":[2,3]}');
    assert(r.ok === true, 'ok 应为 true');
    assert(r.value.a === 1 && r.value.b[1] === 3, '解析值不对');
    assert(r.text.indexOf('\n  "a": 1') !== -1, '未按 2 空格缩进: ' + r.text);
    assert(JSON.parse(r.text).b.length === 2, '格式化结果不是合法 JSON');
  });
  test('UtilsCore.formatJSON 非法/空 JSON 返回 ok:false', function () {
    var bad = UtilsCore.formatJSON('{a:1}');
    assert(bad.ok === false && bad.error, '非法 JSON 应 ok:false 带 error');
    assert(UtilsCore.formatJSON('  ').ok === false, '空内容应 ok:false');
  });
  test('UtilsCore.genPassword 默认 16 位且含大小写+数字', function () {
    var pw = UtilsCore.genPassword();
    assert(typeof pw === 'string' && pw.length === 16, '长度不对: ' + pw);
    assert(/[a-z]/.test(pw) && /[A-Z]/.test(pw) && /[0-9]/.test(pw),
      '应含小写/大写/数字: ' + pw);
  });
  test('UtilsCore.genPassword 指定长度与字符集', function () {
    assert(UtilsCore.genPassword({ length: 24 }).length === 24, '长度 24 不对');
    var pw = UtilsCore.genPassword({ length: 20, charset: 'ab' });
    assert(/^[ab]{20}$/.test(pw), '自定义字符集不对: ' + pw);
    var noAmb = UtilsCore.genPassword({ length: 32, excludeAmbiguous: true });
    assert(!/[Il1O0]/.test(noAmb), '含易混淆字符: ' + noAmb);
  });
  test('UtilsCore.genPassword 无字符集时抛错', function () {
    assertThrows(function () {
      UtilsCore.genPassword({ lower: false, upper: false, digits: false, symbols: false });
    }, '无字符集应抛错');
  });
}

/* ---------------- 跨模块集成 ---------------- */

if (loaded['js/money.js'] && loaded['js/phones.js']) {
  test('集成：MoneyCore.convert 与 PhonesCore.priceDiff 折算一致', function () {
    var rates = { INR: 1, CNY: 0.082, USD: 0.0115 };
    var viaMoney = sandbox.MoneyCore.convert(24999, 'INR', 'CNY', rates);
    var viaPhones = sandbox.PhonesCore.priceDiff(
      { priceInr: 24999, priceCny: 1899 }, rates).indiaPriceCny;
    approx(viaPhones, viaMoney, 1e-9);
  });
}
if (loaded['js/money.js'] && loaded['js/shopping.js']) {
  test('集成：记账总额可经 MoneyCore 折算人民币', function () {
    var s = sandbox.ShoppingCore.summarize([
      { date: '2026-12-01', category: '餐饮', amount: 1000, note: '' }
    ], '2026-12');
    approx(sandbox.MoneyCore.convert(s.total, 'INR', 'CNY',
      { INR: 1, CNY: 0.08, USD: 0.012 }), 80);
  });
}

/* ---------------- 汇总 ---------------- */

console.log('----------------------------------------');
if (skippedFiles.length) {
  console.log('SKIPPED 文件: ' + skippedFiles.join(', '));
}
console.log('结果: ' + passed + ' passed, ' + (failed + loadFailures) + ' failed' +
  (skippedFiles.length ? ', ' + skippedFiles.length + ' skipped' : ''));
if (failures.length) {
  console.log('失败明细:\n  - ' + failures.join('\n  - '));
}
process.exit(failed + loadFailures > 0 ? 1 : 0);
