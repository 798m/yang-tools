/*
 * shopping.js — 购物清单 + 日常记账模块（印度生活百宝箱）
 * 纯原生 JS，无依赖。分类统计条形图为纯 CSS（div 宽度百分比）。
 *
 * 对外接口：
 *   window.ShoppingCore   = { summarize(expenses[, month]), toCSV(rows), CATEGORIES,
 *                             budgetStatus(expenses, budget[, month]),
 *                             lastMonths(expenses[, n[, endMonth]]),
 *                             filterExpenses(expenses[, {keyword, category}]),
 *                             parseCSV(text), mergeExpenses(existing, incoming),
 *                             updateExpense(expenses, id, patch) }
 *   window.ShoppingModule = { init(el) }
 * localStorage 键：ilt_shop（购物清单）、ilt_expenses（记账）、ilt_budget（月度预算 INR）
 *
 * 数据结构：
 *   购物项 { id, name, qty, unit, price(预估单价 INR), bought }
 *   记账项 { id, date:'YYYY-MM-DD', category, amount(INR), note }
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;

  var CATEGORIES = ['餐饮', '交通', '购物', '住宿', '医疗', '其他'];
  var UNITS = ['个', '包', '瓶', '盒', '袋', 'kg', 'g', 'L', 'ml', '打'];
  var LS_SHOP = 'ilt_shop';
  var LS_EXPENSES = 'ilt_expenses';
  var LS_BUDGET = 'ilt_budget';

  /* ---------------- 核心纯函数 ---------------- */

  function monthOf(dateStr) {
    var s = String(dateStr || '');
    return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : '';
  }

  function currentMonth() {
    var d = new Date();
    var m = d.getMonth() + 1;
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : '' + m);
  }

  /**
   * summarize(expenses[, month])
   * expenses: [{date:'YYYY-MM-DD', category, amount, note}]
   * month: 'YYYY-MM'，缺省为当前月份，用于计算 monthTotal / monthByCategory。
   * 返回 {
   *   total, count,                       // 全部记录合计（INR）与条数
   *   byCategory: { 餐饮:{total,count,percent}, ... },  // 六个分类齐全，percent 为占 total 的百分比(0-100)
   *   byMonth: { '2026-12': 合计, ... },
   *   month, monthTotal, monthCount,
   *   monthByCategory: { 餐饮:{total,count,percent}, ... } // percent 占 monthTotal
   * }
   * 金额非有限数的记录忽略；未知分类归入「其他」。
   */
  function summarize(expenses, month) {
    var list = Array.isArray(expenses) ? expenses : [];
    var targetMonth = monthOf(month) || currentMonth();

    function blankCats() {
      var o = {};
      CATEGORIES.forEach(function (c) { o[c] = { total: 0, count: 0, percent: 0 }; });
      return o;
    }

    var byCategory = blankCats();
    var monthByCategory = blankCats();
    var byMonth = {};
    var total = 0, count = 0, monthTotal = 0, monthCount = 0;

    list.forEach(function (e) {
      if (!e) return;
      var amt = Number(e.amount);
      if (!isFinite(amt)) return;
      var cat = CATEGORIES.indexOf(e.category) >= 0 ? e.category : '其他';
      var m = monthOf(e.date);

      total += amt;
      count += 1;
      byCategory[cat].total += amt;
      byCategory[cat].count += 1;
      if (m) byMonth[m] = (byMonth[m] || 0) + amt;

      if (m === targetMonth) {
        monthTotal += amt;
        monthCount += 1;
        monthByCategory[cat].total += amt;
        monthByCategory[cat].count += 1;
      }
    });

    CATEGORIES.forEach(function (c) {
      byCategory[c].percent = total > 0 ? byCategory[c].total / total * 100 : 0;
      monthByCategory[c].percent = monthTotal > 0
        ? monthByCategory[c].total / monthTotal * 100 : 0;
    });

    return {
      total: total,
      count: count,
      byCategory: byCategory,
      byMonth: byMonth,
      month: targetMonth,
      monthTotal: monthTotal,
      monthCount: monthCount,
      monthByCategory: monthByCategory
    };
  }

  function csvCell(value) {
    var s = value == null ? '' : String(value);
    // 防 CSV 公式注入：文本以 = + - @ 开头时 Excel 会当公式执行，前置单引号中和
    if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  /**
   * toCSV(rows) — 返回带 BOM(\uFEFF) 的 CSV 字符串，Excel 打开中文不乱码。
   * 支持三种 rows：
   *   1. 记账数组 [{date, category, amount, note}]   -> 表头 日期,分类,金额(INR),备注
   *   2. 购物数组 [{name, qty, unit, price, bought}] -> 表头 名称,数量,单位,预估单价(INR),小计(INR),已买
   *   3. 二维数组 [[...], [...]]                    -> 原样逐行输出（首行即表头，由调用方给）
   * 空数组返回仅带 BOM 的字符串。
   */
  function toCSV(rows) {
    var list = Array.isArray(rows) ? rows : [];
    var lines = [];

    if (list.length && Array.isArray(list[0])) {
      lines = list.map(function (row) {
        return (Array.isArray(row) ? row : [row]).map(csvCell).join(',');
      });
    } else if (list.length && ('date' in list[0] || 'category' in list[0] || 'amount' in list[0])) {
      lines.push(['日期', '分类', '金额(INR)', '备注'].map(csvCell).join(','));
      list.forEach(function (e) {
        e = e || {};
        lines.push([e.date || '', e.category || '', Number(e.amount) || 0, e.note || '']
          .map(csvCell).join(','));
      });
    } else if (list.length && ('name' in list[0] || 'qty' in list[0])) {
      lines.push(['名称', '数量', '单位', '预估单价(INR)', '小计(INR)', '已买'].map(csvCell).join(','));
      list.forEach(function (it) {
        it = it || {};
        var qty = Number(it.qty) || 0;
        var price = Number(it.price) || 0;
        lines.push([it.name || '', qty, it.unit || '', price, qty * price, it.bought ? '是' : '否']
          .map(csvCell).join(','));
      });
    } else if (list.length) {
      var keys = Object.keys(list[0] || {});
      lines.push(keys.map(csvCell).join(','));
      list.forEach(function (row) {
        lines.push(keys.map(function (k) { return csvCell(row ? row[k] : ''); }).join(','));
      });
    }

    return '\uFEFF' + lines.join('\r\n') + (lines.length ? '\r\n' : '');
  }

  /**
   * budgetStatus(expenses, budget[, month])
   * budget: 每月预算 INR（<=0 / 非法视为未设置）。
   * 返回 { month, budget, spent, remaining, percent, over }
   * percent 为已花占预算百分比（可 >100）；未设置预算时 percent=0、over=false。
   */
  function budgetStatus(expenses, budget, month) {
    var b = Number(budget);
    if (!isFinite(b) || b < 0) b = 0;
    var sum = summarize(expenses, month);
    var spent = sum.monthTotal;
    return {
      month: sum.month,
      budget: b,
      spent: spent,
      remaining: b - spent,
      percent: b > 0 ? spent / b * 100 : 0,
      over: b > 0 && spent > b
    };
  }

  /**
   * lastMonths(expenses[, n[, endMonth]])
   * 返回最近 n 个月（默认 6，含 endMonth，缺省当前月）的按月汇总，
   * 时间正序、无记录月份补 0：[{ month:'YYYY-MM', total, count }, ...]
   */
  function lastMonths(expenses, n, endMonth) {
    var count = Math.floor(Number(n));
    if (!isFinite(count) || count < 1) count = 6;
    if (count > 24) count = 24;
    var end = monthOf(endMonth) || currentMonth();
    var year = Number(end.slice(0, 4));
    var mon = Number(end.slice(5, 7));
    var byMonth = {};
    var counts = {};
    (Array.isArray(expenses) ? expenses : []).forEach(function (e) {
      if (!e) return;
      var amt = Number(e.amount);
      var m = monthOf(e.date);
      if (!isFinite(amt) || !m) return;
      byMonth[m] = (byMonth[m] || 0) + amt;
      counts[m] = (counts[m] || 0) + 1;
    });
    var out = [];
    for (var i = count - 1; i >= 0; i--) {
      var totalMonths = year * 12 + (mon - 1) - i;
      var y = Math.floor(totalMonths / 12);
      var mm = totalMonths % 12 + 1;
      var key = y + '-' + (mm < 10 ? '0' + mm : '' + mm);
      out.push({ month: key, total: byMonth[key] || 0, count: counts[key] || 0 });
    }
    return out;
  }

  /**
   * filterExpenses(expenses[, {keyword, category}])
   * keyword 不分大小写匹配备注/分类/日期/金额；category 为空或「全部」表示不限分类。
   * 返回新数组，不改原数组。
   */
  function filterExpenses(expenses, options) {
    var opts = options || {};
    var keyword = String(opts.keyword == null ? (opts.query || '') : opts.keyword)
      .trim().toLowerCase();
    var category = opts.category || '';
    return (Array.isArray(expenses) ? expenses : []).filter(function (e) {
      if (!e) return false;
      if (category && category !== '全部' && e.category !== category) return false;
      if (!keyword) return true;
      var hay = [e.note || '', e.category || '', e.date || '',
        e.amount == null ? '' : String(e.amount)].join(' ').toLowerCase();
      return hay.indexOf(keyword) !== -1;
    });
  }

  /**
   * updateExpense(expenses, id, patch) — 编辑已有记录，返回新数组（不改原数组）。
   * patch 可含 date/category/amount/note；金额须 >0、日期须 YYYY-MM-DD、未知分类归「其他」。
   * 找不到 id 或 patch 非法时返回 null。
   */
  function updateExpense(expenses, id, patch) {
    var list = Array.isArray(expenses) ? expenses : [];
    var p = patch || {};
    var idx = -1;
    list.forEach(function (e, i) { if (e && e.id === id) idx = i; });
    if (idx < 0) return null;
    var next = {};
    Object.keys(list[idx]).forEach(function (k) { next[k] = list[idx][k]; });
    if ('date' in p) {
      if (!isValidDateStr(p.date)) return null;
      next.date = p.date;
    }
    if ('category' in p) {
      next.category = CATEGORIES.indexOf(p.category) >= 0 ? p.category : '其他';
    }
    if ('amount' in p) {
      var amt = Number(p.amount);
      if (!isFinite(amt) || amt <= 0) return null;
      next.amount = amt;
    }
    if ('note' in p) next.note = String(p.note == null ? '' : p.note).trim();
    var out = list.slice();
    out[idx] = next;
    return out;
  }

  function isValidDateStr(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
    var parts = String(s).split('-');
    var y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  /* CSV 文本 -> 二维数组（处理 BOM、引号、"" 转义、字段内逗号/换行、CRLF） */
  function parseCSVRows(text) {
    var s = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var rows = [], row = [], field = '', inQuotes = false, i, ch;
    for (i = 0; i < s.length; i++) {
      ch = s[i];
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
        } else field += ch;
      } else if (ch === '"' && field === '') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field); field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && s[i + 1] === '\n') i++;
        row.push(field); field = '';
        rows.push(row); row = [];
      } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  /**
   * parseCSV(text) — 解析本工具导出的记账 CSV（表头 日期,分类,金额(INR),备注），
   * 也兼容英文表头 date,category,amount_inr,note 与无表头同序数据。
   * 返回 { rows:[{date,category,amount,note}], skipped, errors:[{line,reason}] }
   * 日期/金额非法的行跳过并记入 errors；未知分类归「其他」；
   * 导出时防公式注入加的前置单引号（'=...）导入时还原。
   */
  function parseCSV(text) {
    var rawRows = parseCSVRows(text);
    var rows = [], errors = [], skipped = 0;
    var col = { date: 0, category: 1, amount: 2, note: 3 };
    var start = 0;

    if (rawRows.length) {
      var header = rawRows[0].map(function (h) { return String(h).trim().toLowerCase(); });
      var aliases = {
        date: ['日期', 'date'],
        category: ['分类', 'category'],
        amount: ['金额(inr)', '金额', 'amount_inr', 'amount'],
        note: ['备注', 'note']
      };
      var found = {};
      Object.keys(aliases).forEach(function (key) {
        aliases[key].forEach(function (name) {
          var at = header.indexOf(name);
          if (at >= 0 && found[key] == null) found[key] = at;
        });
      });
      if (found.date != null && found.amount != null) {
        col = {
          date: found.date,
          category: found.category == null ? -1 : found.category,
          amount: found.amount,
          note: found.note == null ? -1 : found.note
        };
        start = 1;
      }
    }

    for (var r = start; r < rawRows.length; r++) {
      var cells = rawRows[r];
      var joined = cells.join('').trim();
      if (!joined) continue; /* 空行不计错误 */
      function cell(idx) { return idx >= 0 && idx < cells.length ? String(cells[idx]).trim() : ''; }
      var date = cell(col.date);
      var category = cell(col.category);
      var amount = Number(cell(col.amount).replace(/[₹,\s]/g, ''));
      var note = cell(col.note);
      if (/^'[=+\-@\t\r]/.test(note)) note = note.slice(1);
      if (!isValidDateStr(date)) {
        skipped++; errors.push({ line: r + 1, reason: '日期无效: ' + date }); continue;
      }
      if (!isFinite(amount) || amount <= 0) {
        skipped++; errors.push({ line: r + 1, reason: '金额无效: ' + cell(col.amount) }); continue;
      }
      rows.push({
        date: date,
        category: CATEGORIES.indexOf(category) >= 0 ? category : '其他',
        amount: amount,
        note: note
      });
    }
    return { rows: rows, skipped: skipped, errors: errors };
  }

  function expenseKey(e) {
    return [e.date || '', e.category || '',
      (Number(e.amount) || 0).toFixed(2), String(e.note || '').trim()].join('|');
  }

  /**
   * mergeExpenses(existing, incoming) — 合并导入并去重（日期+分类+金额+备注相同视为重复，
   * 含 incoming 内部重复）。不改入参；新增记录缺 id 时补 id。
   * 返回 { merged, added:[新增记录], duplicates:[被跳过的重复记录],
   *        addedCount, duplicateCount }
   */
  function mergeExpenses(existing, incoming) {
    var base = (Array.isArray(existing) ? existing : []).slice();
    var seen = {};
    base.forEach(function (e) { if (e) seen[expenseKey(e)] = true; });
    var added = [], duplicates = [];
    (Array.isArray(incoming) ? incoming : []).forEach(function (e) {
      if (!e) return;
      var key = expenseKey(e);
      if (seen[key]) { duplicates.push(e); return; }
      seen[key] = true;
      var rec = {
        id: e.id == null ? uid() : e.id,
        date: e.date,
        category: CATEGORIES.indexOf(e.category) >= 0 ? e.category : '其他',
        amount: Number(e.amount),
        note: String(e.note || '').trim()
      };
      added.push(rec);
      base.push(rec);
    });
    return {
      merged: base,
      added: added,
      duplicates: duplicates,
      addedCount: added.length,
      duplicateCount: duplicates.length
    };
  }

  var ShoppingCore = {
    summarize: summarize,
    toCSV: toCSV,
    CATEGORIES: CATEGORIES,
    budgetStatus: budgetStatus,
    lastMonths: lastMonths,
    filterExpenses: filterExpenses,
    updateExpense: updateExpense,
    parseCSV: parseCSV,
    mergeExpenses: mergeExpenses
  };
  root.ShoppingCore = ShoppingCore;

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
    } catch (e) { /* 静默失败，不阻断界面操作 */ }
  }

  function loadList(key) {
    var v = lsGet(key, []);
    if (!Array.isArray(v)) return [];
    return v.filter(function (x) { return x && typeof x === 'object'; })
      .map(function (x) { if (x.id == null) x.id = uid(); return x; });
  }

  /* ---------------- 界面 ---------------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function money(n) {
    var v = Number(n) || 0;
    try {
      return '₹' + v.toLocaleString('zh-CN', {
        minimumFractionDigits: 2, maximumFractionDigits: 2
      });
    } catch (e) {
      return '₹' + v.toFixed(2);
    }
  }

  function todayStr() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function downloadCSV(filename, csvText) {
    var blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  var STYLE_ID = 'ilt-shopping-style';
  function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '.ilt-shop .ilt-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
      '.ilt-shop .ilt-row>*{flex:1 1 auto;min-width:0}',
      '.ilt-shop input,.ilt-shop select{width:100%;box-sizing:border-box;padding:8px;border:1px solid #ccc;border-radius:8px;font-size:16px}',
      '.ilt-shop .ilt-list{list-style:none;margin:8px 0;padding:0}',
      '.ilt-shop .ilt-list li{display:flex;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #eee}',
      '.ilt-shop .ilt-list .ilt-grow{flex:1;min-width:0;word-break:break-word}',
      '.ilt-shop .ilt-done{text-decoration:line-through;color:#999}',
      '.ilt-shop .ilt-sub{color:#888;font-size:13px;margin:4px 0}',
      '.ilt-shop .ilt-big{font-size:24px;font-weight:700}',
      '.ilt-shop .ilt-bar-row{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:14px}',
      '.ilt-shop .ilt-bar-label{flex:0 0 44px}',
      '.ilt-shop .ilt-bar-track{flex:1;height:16px;background:#eee;border-radius:8px;overflow:hidden}',
      '.ilt-shop .ilt-bar-fill{height:100%;background:#f59e0b;border-radius:8px;transition:width .3s}',
      '.ilt-shop .ilt-bar-val{flex:0 0 auto;color:#555;font-size:13px}',
      '.ilt-shop h3{margin:16px 0 8px}',
      '.ilt-shop .ilt-del{flex:0 0 auto}',
      '.ilt-shop .ilt-budget-track{height:18px;background:#eee;border-radius:9px;overflow:hidden;margin:6px 0}',
      '.ilt-shop .ilt-budget-fill{height:100%;background:#22c55e;border-radius:9px;transition:width .3s}',
      '.ilt-shop .ilt-budget-fill.ilt-warn{background:#f59e0b}',
      '.ilt-shop .ilt-budget-fill.ilt-over{background:#dc2626}',
      '.ilt-shop .ilt-over-text{color:#dc2626;font-weight:700}',
      '.ilt-shop .ilt-chart{display:flex;align-items:flex-end;gap:6px;height:150px;margin:8px 0}',
      '.ilt-shop .ilt-col{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%}',
      '.ilt-shop .ilt-col-val{font-size:11px;color:#555;word-break:break-all;text-align:center}',
      '.ilt-shop .ilt-col-bar{width:70%;max-width:44px;background:#f59e0b;border-radius:6px 6px 0 0;min-height:0}',
      '.ilt-shop .ilt-col-bar.ilt-col-now{background:#ea580c}',
      '.ilt-shop .ilt-col-label{font-size:11px;color:#888;margin-top:4px;white-space:nowrap}',
      '.ilt-shop .ilt-status{font-size:14px;margin:6px 0;min-height:1em}',
      '.ilt-shop .ilt-hidden{display:none}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function init(el) {
    if (!el || el.dataset.iltInited) return;
    ensureStyle();

    var shop = loadList(LS_SHOP);
    var expenses = loadList(LS_EXPENSES);
    var budget = Number(lsGet(LS_BUDGET, 0)) || 0;
    if (budget < 0) budget = 0;
    var editingId = null;

    el.innerHTML =
      '<div class="ilt-shop">' +

        /* ---------- 购物清单 ---------- */
        '<div class="card">' +
          '<h2>🛒 购物清单</h2>' +
          '<div class="grid">' +
            '<label>名称<input data-role="s-name" type="text" placeholder="如：大米"></label>' +
            '<label>数量<input data-role="s-qty" type="number" inputmode="decimal" min="0" step="any" value="1"></label>' +
            '<label>单位<input data-role="s-unit" type="text" list="ilt-units" value="个">' +
              '<datalist id="ilt-units">' +
                UNITS.map(function (u) { return '<option value="' + u + '">'; }).join('') +
              '</datalist></label>' +
            '<label>预估单价 ₹<input data-role="s-price" type="number" inputmode="decimal" min="0" step="any" placeholder="0"></label>' +
          '</div>' +
          '<div class="ilt-row" style="margin-top:8px">' +
            '<button type="button" class="btn" data-role="s-add">＋ 加入清单</button>' +
            '<button type="button" class="btn" data-role="s-clear-bought">清空已买</button>' +
            '<button type="button" class="btn" data-role="s-export">导出 CSV</button>' +
          '</div>' +
          '<p class="ilt-sub" data-role="s-summary"></p>' +
          '<ul class="ilt-list" data-role="s-list"></ul>' +
        '</div>' +

        /* ---------- 日常记账 ---------- */
        '<div class="card">' +
          '<h2>🧾 日常记账</h2>' +
          '<div class="grid">' +
            '<label>日期<input data-role="e-date" type="date"></label>' +
            '<label>分类<select data-role="e-cat">' +
              CATEGORIES.map(function (c) { return '<option value="' + c + '">' + c + '</option>'; }).join('') +
            '</select></label>' +
            '<label>金额 ₹<input data-role="e-amount" type="number" inputmode="decimal" min="0" step="any" placeholder="0"></label>' +
            '<label>备注<input data-role="e-note" type="text" placeholder="如：午饭"></label>' +
          '</div>' +
          '<div class="ilt-row" style="margin-top:8px">' +
            '<button type="button" class="btn" data-role="e-add">＋ 记一笔</button>' +
            '<button type="button" class="btn ilt-hidden" data-role="e-cancel-edit">取消编辑</button>' +
            '<button type="button" class="btn" data-role="e-export">导出 CSV</button>' +
            '<label class="btn" style="text-align:center;cursor:pointer">导入 CSV' +
              '<input data-role="e-import" type="file" accept=".csv,text/csv" class="ilt-hidden"></label>' +
          '</div>' +
          '<p class="ilt-status" data-role="e-status" role="status"></p>' +
          '<p class="ilt-sub">本月总计</p>' +
          '<div class="ilt-big" data-role="e-month-total">₹0.00</div>' +
          '<p class="ilt-sub" data-role="e-total"></p>' +
          '<h3>月度预算</h3>' +
          '<div class="ilt-row">' +
            '<label>每月预算 ₹<input data-role="e-budget" type="number" inputmode="decimal" min="0" step="any" placeholder="如：20000"></label>' +
            '<button type="button" class="btn" data-role="e-budget-save">保存预算</button>' +
            '<button type="button" class="btn" data-role="e-budget-clear">清除</button>' +
          '</div>' +
          '<div class="ilt-budget-track"><div class="ilt-budget-fill" data-role="e-budget-fill" style="width:0%"></div></div>' +
          '<p class="ilt-sub" data-role="e-budget-text"></p>' +
          '<h3>近 6 个月支出</h3>' +
          '<div class="ilt-chart" data-role="e-chart"></div>' +
          '<h3>本月分类统计</h3>' +
          '<div data-role="e-bars"></div>' +
          '<h3>记录</h3>' +
          '<div class="ilt-row">' +
            '<label>搜索<input data-role="e-search" type="search" placeholder="备注 / 日期 / 金额"></label>' +
            '<label>分类筛选<select data-role="e-filter-cat">' +
              '<option value="">全部</option>' +
              CATEGORIES.map(function (c) { return '<option value="' + c + '">' + c + '</option>'; }).join('') +
            '</select></label>' +
          '</div>' +
          '<p class="ilt-sub" data-role="e-filter-summary"></p>' +
          '<ul class="ilt-list" data-role="e-list"></ul>' +
        '</div>' +
      '</div>';

    function q(role) { return el.querySelector('[data-role="' + role + '"]'); }
    q('e-date').value = todayStr();
    if (budget > 0) q('e-budget').value = budget;

    /* ----- 购物清单渲染 ----- */
    function renderShop() {
      var totalEst = 0, remainEst = 0, boughtCount = 0;
      shop.forEach(function (it) {
        var sub = (Number(it.qty) || 0) * (Number(it.price) || 0);
        totalEst += sub;
        if (it.bought) boughtCount += 1; else remainEst += sub;
      });
      q('s-summary').textContent = shop.length
        ? '共 ' + shop.length + ' 项，已买 ' + boughtCount + ' 项 · 预估总价 ' +
          money(totalEst) + ' · 未买还需约 ' + money(remainEst)
        : '清单是空的，在上面添加要买的东西。';

      q('s-list').innerHTML = shop.map(function (it) {
        var sub = (Number(it.qty) || 0) * (Number(it.price) || 0);
        return '<li>' +
          '<input type="checkbox" data-act="toggle" data-id="' + esc(it.id) + '"' +
            (it.bought ? ' checked' : '') + ' aria-label="已买">' +
          '<span class="ilt-grow' + (it.bought ? ' ilt-done' : '') + '">' +
            esc(it.name) + ' × ' + esc(it.qty) + esc(it.unit || '') +
            (Number(it.price) > 0 ? ' · ' + money(sub) : '') +
          '</span>' +
          '<button type="button" class="btn ilt-del" data-act="del" data-id="' +
            esc(it.id) + '">删除</button>' +
        '</li>';
      }).join('');
    }

    function saveShop() { lsSet(LS_SHOP, shop); renderShop(); }

    q('s-add').addEventListener('click', function () {
      var name = q('s-name').value.trim();
      if (!name) { q('s-name').focus(); return; }
      shop.push({
        id: uid(),
        name: name,
        qty: Math.max(Number(q('s-qty').value) || 1, 0.01),
        unit: q('s-unit').value.trim() || '个',
        price: Math.max(Number(q('s-price').value) || 0, 0),
        bought: false
      });
      q('s-name').value = '';
      q('s-qty').value = '1';
      q('s-price').value = '';
      q('s-name').focus();
      saveShop();
    });

    q('s-list').addEventListener('click', function (ev) {
      var t = ev.target;
      var act = t.getAttribute && t.getAttribute('data-act');
      if (!act) return;
      var id = t.getAttribute('data-id');
      if (act === 'toggle') {
        shop.forEach(function (it) { if (it.id === id) it.bought = t.checked; });
        saveShop();
      } else if (act === 'del') {
        shop = shop.filter(function (it) { return it.id !== id; });
        saveShop();
      }
    });

    q('s-clear-bought').addEventListener('click', function () {
      shop = shop.filter(function (it) { return !it.bought; });
      saveShop();
    });

    q('s-export').addEventListener('click', function () {
      downloadCSV('购物清单-' + todayStr() + '.csv',
        toCSV(shop.length ? shop : [['名称', '数量', '单位', '预估单价(INR)', '小计(INR)', '已买']]));
    });

    /* ----- 记账渲染 ----- */
    function setStatus(msg, isError) {
      var node = q('e-status');
      node.textContent = msg || '';
      node.className = 'ilt-status' + (isError ? ' ilt-over-text' : '');
    }

    function renderBudget(sum) {
      var st = budgetStatus(expenses, budget, sum.month);
      var fill = q('e-budget-fill');
      var text = q('e-budget-text');
      if (!(st.budget > 0)) {
        fill.style.width = '0%';
        fill.className = 'ilt-budget-fill';
        text.className = 'ilt-sub';
        text.textContent = '未设置预算。设置后这里显示本月已花 / 剩余和进度条。';
        return;
      }
      fill.style.width = Math.min(st.percent, 100).toFixed(1) + '%';
      fill.className = 'ilt-budget-fill' +
        (st.over ? ' ilt-over' : (st.percent >= 80 ? ' ilt-warn' : ''));
      text.className = 'ilt-sub' + (st.over ? ' ilt-over-text' : '');
      text.textContent = '预算 ' + money(st.budget) + ' · 已花 ' + money(st.spent) +
        '（' + st.percent.toFixed(1) + '%）· ' +
        (st.over
          ? '⚠️ 已超支 ' + money(-st.remaining) + '！'
          : '剩余 ' + money(st.remaining));
    }

    function renderChart() {
      var months = lastMonths(expenses, 6);
      var max = 0;
      months.forEach(function (m) { max = Math.max(max, m.total); });
      var now = currentMonth();
      q('e-chart').innerHTML = months.map(function (m) {
        /* 柱高占图表区约 110px 上限，纯 CSS 高度百分比（相对 150px 容器留标签位） */
        var heightPct = max > 0 ? (m.total / max * 62) : 0;
        return '<div class="ilt-col" title="' + esc(m.month) + ' ' + esc(money(m.total)) +
            '（' + m.count + ' 笔）">' +
          '<span class="ilt-col-val">' + (m.total > 0 ? '₹' + Math.round(m.total).toLocaleString('zh-CN') : '0') + '</span>' +
          '<div class="ilt-col-bar' + (m.month === now ? ' ilt-col-now' : '') +
            '" style="height:' + heightPct.toFixed(1) + '%"></div>' +
          '<span class="ilt-col-label">' + esc(m.month.slice(2)) + '</span>' +
        '</div>';
      }).join('');
    }

    function renderExpenses() {
      var sum = summarize(expenses);
      q('e-month-total').textContent = money(sum.monthTotal);
      q('e-total').textContent =
        sum.month + ' 共 ' + sum.monthCount + ' 笔 · 历史总计 ' +
        money(sum.total) + '（' + sum.count + ' 笔）';

      renderBudget(sum);
      renderChart();

      var max = 0;
      CATEGORIES.forEach(function (c) {
        max = Math.max(max, sum.monthByCategory[c].total);
      });
      q('e-bars').innerHTML = CATEGORIES.map(function (c) {
        var d = sum.monthByCategory[c];
        var width = max > 0 ? (d.total / max * 100) : 0;
        return '<div class="ilt-bar-row">' +
          '<span class="ilt-bar-label">' + c + '</span>' +
          '<div class="ilt-bar-track"><div class="ilt-bar-fill" style="width:' +
            width.toFixed(1) + '%"></div></div>' +
          '<span class="ilt-bar-val">' + money(d.total) +
            (sum.monthTotal > 0 ? '（' + d.percent.toFixed(1) + '%）' : '') + '</span>' +
        '</div>';
      }).join('');

      var keyword = q('e-search').value;
      var filterCat = q('e-filter-cat').value;
      var filtered = filterExpenses(expenses, { keyword: keyword, category: filterCat });
      var filtering = !!(String(keyword || '').trim() || filterCat);
      var filteredTotal = filtered.reduce(function (acc, e) {
        var amt = Number(e.amount);
        return acc + (isFinite(amt) ? amt : 0);
      }, 0);
      q('e-filter-summary').textContent = filtering
        ? '筛选结果 ' + filtered.length + ' 笔，合计 ' + money(filteredTotal)
        : '';

      var sorted = filtered.slice().sort(function (a, b) {
        return String(b.date || '').localeCompare(String(a.date || ''));
      });
      q('e-list').innerHTML = sorted.length ? sorted.map(function (e) {
        return '<li>' +
          '<span class="ilt-grow">' + esc(e.date) + ' · ' + esc(e.category) +
            (e.note ? ' · ' + esc(e.note) : '') + '</span>' +
          '<strong>' + money(e.amount) + '</strong>' +
          '<button type="button" class="btn ilt-del" data-act="edit" data-id="' +
            esc(e.id) + '">编辑</button>' +
          '<button type="button" class="btn ilt-del" data-act="del" data-id="' +
            esc(e.id) + '">删除</button>' +
        '</li>';
      }).join('') : '<li><span class="ilt-grow ilt-sub">' +
        (expenses.length ? '没有符合筛选条件的记录。' : '暂无记录。') + '</span></li>';
    }

    function saveExpenses() { lsSet(LS_EXPENSES, expenses); renderExpenses(); }

    function endEdit() {
      editingId = null;
      q('e-add').textContent = '＋ 记一笔';
      q('e-cancel-edit').className = 'btn ilt-hidden';
      q('e-date').value = todayStr();
      q('e-amount').value = '';
      q('e-note').value = '';
    }

    function startEdit(id) {
      var target = null;
      expenses.forEach(function (e) { if (e.id === id) target = e; });
      if (!target) return;
      editingId = id;
      q('e-date').value = target.date || todayStr();
      q('e-cat').value = CATEGORIES.indexOf(target.category) >= 0 ? target.category : '其他';
      q('e-amount').value = target.amount;
      q('e-note').value = target.note || '';
      q('e-add').textContent = '保存修改';
      q('e-cancel-edit').className = 'btn';
      setStatus('正在编辑 ' + target.date + ' 的记录，改完点「保存修改」。');
      q('e-amount').focus();
    }

    q('e-add').addEventListener('click', function () {
      var amount = Number(q('e-amount').value);
      if (!(amount > 0) || !isFinite(amount)) { q('e-amount').focus(); return; }
      var patch = {
        date: q('e-date').value || todayStr(),
        category: q('e-cat').value,
        amount: amount,
        note: q('e-note').value.trim()
      };
      if (editingId != null) {
        var updated = updateExpense(expenses, editingId, patch);
        if (!updated) { setStatus('保存失败：记录不存在或内容无效。', true); return; }
        expenses = updated;
        endEdit();
        setStatus('已保存修改。');
      } else {
        patch.id = uid();
        expenses.push(patch);
        q('e-amount').value = '';
        q('e-note').value = '';
      }
      saveExpenses();
    });

    q('e-cancel-edit').addEventListener('click', function () {
      endEdit();
      setStatus('');
    });

    q('e-list').addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t.getAttribute) return;
      var act = t.getAttribute('data-act');
      var id = t.getAttribute('data-id');
      if (act === 'edit') {
        startEdit(id);
      } else if (act === 'del') {
        expenses = expenses.filter(function (e) { return e.id !== id; });
        if (editingId === id) endEdit();
        saveExpenses();
      }
    });

    q('e-search').addEventListener('input', renderExpenses);
    q('e-filter-cat').addEventListener('change', renderExpenses);

    q('e-budget-save').addEventListener('click', function () {
      var value = Number(q('e-budget').value);
      if (!(value > 0) || !isFinite(value)) {
        setStatus('预算请输入大于 0 的金额。', true);
        q('e-budget').focus();
        return;
      }
      budget = value;
      lsSet(LS_BUDGET, budget);
      setStatus('月度预算已保存：' + money(budget) + '。');
      renderExpenses();
    });

    q('e-budget-clear').addEventListener('click', function () {
      budget = 0;
      q('e-budget').value = '';
      try { if (root.localStorage) root.localStorage.removeItem(LS_BUDGET); } catch (e) {}
      setStatus('月度预算已清除。');
      renderExpenses();
    });

    q('e-import').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      ev.target.value = ''; /* 允许再次选择同一文件 */
      if (!file) return;
      function handleText(text) {
        var parsed = parseCSV(text);
        if (!parsed.rows.length) {
          setStatus('导入失败：没有解析到有效记账行' +
            (parsed.skipped ? '（跳过无效行 ' + parsed.skipped + ' 行）' : '') +
            '。请确认是本工具导出的 CSV。', true);
          return;
        }
        var result = mergeExpenses(expenses, parsed.rows);
        expenses = result.merged;
        saveExpenses();
        setStatus('导入完成：新增 ' + result.addedCount + ' 笔' +
          (result.duplicateCount ? '，跳过重复 ' + result.duplicateCount + ' 笔' : '') +
          (parsed.skipped ? '，跳过无效行 ' + parsed.skipped + ' 行' : '') + '。');
      }
      if (file.text) {
        file.text().then(handleText, function () {
          setStatus('导入失败：文件读取出错。', true);
        });
      } else if (typeof FileReader !== 'undefined') {
        var reader = new FileReader();
        reader.onload = function () { handleText(String(reader.result || '')); };
        reader.onerror = function () { setStatus('导入失败：文件读取出错。', true); };
        reader.readAsText(file);
      } else {
        setStatus('导入失败：当前浏览器不支持读取文件。', true);
      }
    });

    q('e-export').addEventListener('click', function () {
      var sorted = expenses.slice().sort(function (a, b) {
        return String(a.date || '').localeCompare(String(b.date || ''));
      });
      downloadCSV('记账-' + todayStr() + '.csv',
        toCSV(sorted.length ? sorted : [['日期', '分类', '金额(INR)', '备注']]));
    });

    renderShop();
    renderExpenses();
    el.dataset.iltInited = '1';
  }

  root.ShoppingModule = { init: init };

  /* Node 测试时可直接 require（浏览器中无 module，自动跳过） */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ShoppingCore: ShoppingCore, ShoppingModule: root.ShoppingModule };
  }
})();
