/*
 * utils-tools.js — 通用小工具模块（印度生活百宝箱）
 * window.UtilsModule = { init(el) }
 * window.UtilsCore = { genPassword(opts), countText(s), formatJSON(s), ... }
 * 纯原生 JS，无依赖。随机数使用 crypto.getRandomValues。
 */
(function (root) {
  'use strict';

  /* ---------------- 核心逻辑（可独立测试） ---------------- */

  var SETS = {
    lower: 'abcdefghijklmnopqrstuvwxyz',
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{};:,.<>?'
  };
  var AMBIGUOUS = /[Il1O0]/g;

  function secureRandomInt(max) {
    // 返回 [0, max) 的均匀随机整数（拒绝采样，避免取模偏差）
    var cryptoObj = root.crypto || (typeof crypto !== 'undefined' ? crypto : null);
    if (!cryptoObj || !cryptoObj.getRandomValues) {
      throw new Error('当前环境不支持 crypto.getRandomValues，无法安全生成密码');
    }
    var limit = Math.floor(0x100000000 / max) * max;
    var buf = new Uint32Array(1);
    do { cryptoObj.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % max;
  }

  /**
   * genPassword(opts) -> string
   * opts: { length=16, lower=true, upper=true, digits=true, symbols=false,
   *         excludeAmbiguous=false, charset=''（自定义字符集，优先于上面开关） }
   * 保证每个选中的字符集至少出现一个字符。
   */
  function genPassword(opts) {
    opts = opts || {};
    var length = Math.max(1, Math.min(256, Math.floor(opts.length) || 16));
    var groups = [];
    if (opts.charset) {
      groups = [String(opts.charset)];
    } else {
      if (opts.lower !== false) groups.push(SETS.lower);
      if (opts.upper !== false) groups.push(SETS.upper);
      if (opts.digits !== false) groups.push(SETS.digits);
      if (opts.symbols) groups.push(SETS.symbols);
    }
    if (opts.excludeAmbiguous) {
      groups = groups.map(function (g) { return g.replace(AMBIGUOUS, ''); }).filter(Boolean);
    }
    // 去重
    groups = groups.map(function (g) {
      return Array.from(new Set(g.split(''))).join('');
    }).filter(Boolean);
    if (!groups.length) throw new Error('请至少选择一种字符集');

    var pool = groups.join('');
    var chars = [];
    // 每组至少一个（长度小于组数时只取前 length 组）
    groups.slice(0, length).forEach(function (g) {
      chars.push(g[secureRandomInt(g.length)]);
    });
    while (chars.length < length) chars.push(pool[secureRandomInt(pool.length)]);
    // Fisher–Yates 洗牌
    for (var i = chars.length - 1; i > 0; i--) {
      var j = secureRandomInt(i + 1);
      var t = chars[i]; chars[i] = chars[j]; chars[j] = t;
    }
    return chars.join('');
  }

  function passwordPoolSize(opts) {
    opts = opts || {};
    if (opts.charset) return new Set(String(opts.charset).split('')).size;
    var n = 0;
    if (opts.lower !== false) n += SETS.lower.length;
    if (opts.upper !== false) n += SETS.upper.length;
    if (opts.digits !== false) n += SETS.digits.length;
    if (opts.symbols) n += SETS.symbols.length;
    return n;
  }

  /** passwordStrength(password, opts) -> { bits, label, level(0-4) } */
  function passwordStrength(password, opts) {
    var pool = passwordPoolSize(opts);
    if (!pool) { // 按密码实际包含的字符类型估算
      if (/[a-z]/.test(password)) pool += 26;
      if (/[A-Z]/.test(password)) pool += 26;
      if (/[0-9]/.test(password)) pool += 10;
      if (/[^A-Za-z0-9]/.test(password)) pool += SETS.symbols.length;
    }
    var bits = pool > 1 ? Math.round(password.length * Math.log2(pool)) : 0;
    var level = bits < 40 ? 0 : bits < 60 ? 1 : bits < 80 ? 2 : bits < 110 ? 3 : 4;
    var label = ['很弱', '弱', '中等', '强', '很强'][level];
    return { bits: bits, label: label, level: level };
  }

  /**
   * countText(s) -> { chars, charsNoSpaces, chinese, words, lines, paragraphs }
   * chars 按 Unicode 码点计；words 为英文/数字单词数；chinese 为汉字数。
   */
  function countText(s) {
    s = s == null ? '' : String(s);
    var chars = Array.from(s).length;
    var charsNoSpaces = Array.from(s.replace(/\s/g, '')).length;
    var chinese = (s.match(/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g) || []).length;
    var words = (s.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
    var lines = s === '' ? 0 : s.split(/\r\n|\r|\n/).length;
    var paragraphs = s.trim() === '' ? 0
      : s.split(/\n\s*\n/).filter(function (p) { return p.trim() !== ''; }).length;
    return {
      chars: chars,
      charsNoSpaces: charsNoSpaces,
      chinese: chinese,
      words: words,
      lines: lines,
      paragraphs: paragraphs
    };
  }

  function jsonErrorInfo(s, err) {
    var msg = err && err.message ? err.message : String(err);
    var position = null;
    var m = /position\s+(\d+)/i.exec(msg);
    if (m) position = parseInt(m[1], 10);
    var line = null, column = null, context = '';
    if (position != null && position <= s.length) {
      var before = s.slice(0, position);
      line = before.split('\n').length;
      column = position - before.lastIndexOf('\n');
      var start = Math.max(0, position - 20);
      context = s.slice(start, position) + '👉' + s.slice(position, position + 20);
    }
    return { message: msg, position: position, line: line, column: column, context: context };
  }

  /**
   * formatJSON(s, indent=2) ->
   *   成功 { ok:true, text:格式化文本, value:解析结果 }
   *   失败 { ok:false, error:信息, position, line, column, context:出错处上下文 }
   */
  function formatJSON(s, indent) {
    s = s == null ? '' : String(s);
    if (s.trim() === '') return { ok: false, error: '内容为空', position: 0, line: 1, column: 1, context: '' };
    try {
      var value = JSON.parse(s);
      return { ok: true, text: JSON.stringify(value, null, indent == null ? 2 : indent), value: value };
    } catch (e) {
      var info = jsonErrorInfo(s, e);
      return { ok: false, error: info.message, position: info.position, line: info.line, column: info.column, context: info.context };
    }
  }

  /** minifyJSON(s) -> 同 formatJSON，成功时 text 为压缩后文本 */
  function minifyJSON(s) {
    var r = formatJSON(s, 0);
    return r;
  }

  /* 时间戳：自动识别秒 / 毫秒（绝对值 < 1e11 按秒） */
  function timestampToDate(ts) {
    var n = Number(ts);
    if (!isFinite(n)) return null;
    var ms = Math.abs(n) < 1e11 ? n * 1000 : n;
    var d = new Date(ms);
    return isNaN(d.getTime()) ? null : d;
  }
  function dateToTimestamp(d) {
    var date = d instanceof Date ? d : new Date(d);
    if (isNaN(date.getTime())) return null;
    return { seconds: Math.floor(date.getTime() / 1000), milliseconds: date.getTime() };
  }

  /* 颜色：HEX <-> RGB */
  function hexToRgb(hex) {
    var m = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(String(hex || '').trim());
    if (!m) return null;
    var h = m[1];
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16)
    };
  }
  function rgbToHex(r, g, b) {
    function part(v) {
      v = Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
      return v.toString(16).padStart(2, '0');
    }
    return ('#' + part(r) + part(g) + part(b)).toUpperCase();
  }

  root.UtilsCore = {
    genPassword: genPassword,
    countText: countText,
    formatJSON: formatJSON,
    minifyJSON: minifyJSON,
    passwordStrength: passwordStrength,
    timestampToDate: timestampToDate,
    dateToTimestamp: dateToTimestamp,
    hexToRgb: hexToRgb,
    rgbToHex: rgbToHex
  };

  /* ---------------- UI ---------------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function copyText(text, btn) {
    if (!text) {
      if (btn) {
        var old0 = btn.textContent;
        btn.textContent = '还没有内容可复制';
        setTimeout(function () { btn.textContent = old0; }, 1400);
      }
      return;
    }
    function done(ok) {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = ok ? '已复制 ✓' : '复制失败';
      setTimeout(function () { btn.textContent = old; }, 1400);
    }
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
      root.navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        ta.setSelectionRange(0, ta.value.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta); done(ok);
      } catch (e) { done(false); }
    }
  }

  function injectStyle() {
    if (typeof document === 'undefined' || document.getElementById('ilt-utils-style')) return;
    var st = document.createElement('style');
    st.id = 'ilt-utils-style';
    st.textContent = [
      '.ilt-u textarea,.ilt-u input[type=text],.ilt-u input[type=number],.ilt-u input[type=datetime-local]{width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:10px;font:inherit}',
      '.ilt-u textarea{min-height:110px;resize:vertical}',
      '.ilt-u .mono{font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-all}',
      '.ilt-u-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}',
      '.ilt-u-out{white-space:pre-wrap;word-break:break-word;background:rgba(127,127,127,.08);border-radius:10px;padding:10px;min-height:20px}',
      '.ilt-u-err{color:#c9302c}',
      '.ilt-u-stats{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
      '.ilt-u-bar{height:8px;border-radius:99px;background:#e5e5e5;overflow:hidden;flex:1;min-width:100px}',
      '.ilt-u-bar i{display:block;height:100%;transition:width .2s}',
      '.ilt-u-swatch{width:56px;height:56px;border-radius:12px;border:1px solid #ccc}',
      '.ilt-u label.chip{cursor:pointer;display:inline-flex;gap:6px;align-items:center}',
      '.ilt-u .rgb input{width:76px}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function init(el) {
    if (!el || el.dataset.iltInited) return;
    injectStyle();

    el.innerHTML =
      '<div class="grid ilt-u">' +

      /* 密码生成 */
      '<section class="card"><h2>🔐 密码生成</h2>' +
        '<div class="ilt-u-row"><label>长度 <input type="number" id="u-pw-len" min="4" max="64" value="16" style="width:76px"></label>' +
        '<input type="range" id="u-pw-range" min="4" max="64" value="16" style="flex:1"></div>' +
        '<div class="ilt-u-row">' +
          '<label class="chip"><input type="checkbox" id="u-pw-lower" checked> 小写 a-z</label>' +
          '<label class="chip"><input type="checkbox" id="u-pw-upper" checked> 大写 A-Z</label>' +
          '<label class="chip"><input type="checkbox" id="u-pw-digits" checked> 数字 0-9</label>' +
          '<label class="chip"><input type="checkbox" id="u-pw-symbols"> 符号 !@#</label>' +
          '<label class="chip"><input type="checkbox" id="u-pw-amb"> 排除易混淆 Il1O0</label>' +
        '</div>' +
        '<div class="ilt-u-out mono" id="u-pw-out"></div>' +
        '<div class="ilt-u-row"><div class="ilt-u-bar"><i id="u-pw-bar"></i></div><span id="u-pw-strength"></span></div>' +
        '<div class="ilt-u-row"><button type="button" class="btn" id="u-pw-gen">重新生成</button>' +
        '<button type="button" class="btn" id="u-pw-copy">复制密码</button></div>' +
      '</section>' +

      /* 字数统计 */
      '<section class="card"><h2>🔢 字数统计</h2>' +
        '<textarea id="u-count-in" placeholder="把文字粘贴到这里，实时统计…"></textarea>' +
        '<div class="ilt-u-stats" id="u-count-out"></div>' +
      '</section>' +

      /* JSON */
      '<section class="card"><h2>{ } JSON 格式化 / 校验</h2>' +
        '<textarea id="u-json-in" class="mono" placeholder=\'粘贴 JSON，例如 {"a":1}\'></textarea>' +
        '<div class="ilt-u-row">' +
          '<button type="button" class="btn" id="u-json-format">格式化</button>' +
          '<button type="button" class="btn" id="u-json-minify">压缩</button>' +
          '<button type="button" class="btn" id="u-json-copy">复制结果</button>' +
        '</div>' +
        '<div class="ilt-u-out mono" id="u-json-out">结果会显示在这里</div>' +
      '</section>' +

      /* 时间戳 */
      '<section class="card"><h2>⏱ 时间戳转换</h2>' +
        '<label>时间戳（秒或毫秒，自动识别）<input type="text" id="u-ts-in" class="mono" placeholder="例如 1735689600"></label>' +
        '<div class="ilt-u-row"><button type="button" class="btn" id="u-ts-now">填入当前时间戳</button>' +
        '<button type="button" class="btn" id="u-ts-to-date">转日期 ↓</button></div>' +
        '<div class="ilt-u-out" id="u-ts-date-out"></div>' +
        '<label style="display:block;margin-top:12px">日期时间<input type="datetime-local" id="u-date-in" step="1"></label>' +
        '<div class="ilt-u-row"><button type="button" class="btn" id="u-date-to-ts">转时间戳 ↓</button></div>' +
        '<div class="ilt-u-out mono" id="u-date-ts-out"></div>' +
      '</section>' +

      /* 颜色 */
      '<section class="card"><h2>🎨 颜色转换 HEX ↔ RGB</h2>' +
        '<div class="ilt-u-row"><input type="color" id="u-color-picker" value="#2E7D32" style="width:56px;height:44px">' +
        '<div class="ilt-u-swatch" id="u-color-swatch"></div></div>' +
        '<label>HEX<input type="text" id="u-hex-in" class="mono" value="#2E7D32" placeholder="#RRGGBB"></label>' +
        '<div class="ilt-u-row rgb">' +
          '<label>R <input type="number" id="u-r" min="0" max="255"></label>' +
          '<label>G <input type="number" id="u-g" min="0" max="255"></label>' +
          '<label>B <input type="number" id="u-b" min="0" max="255"></label>' +
        '</div>' +
        '<div class="ilt-u-out mono" id="u-color-out"></div>' +
        '<div class="ilt-u-row"><button type="button" class="btn" id="u-color-copy-hex">复制 HEX</button>' +
        '<button type="button" class="btn" id="u-color-copy-rgb">复制 rgb()</button></div>' +
      '</section>' +

      '</div>';

    function $(id) { return el.querySelector(id); }

    /* --- 密码 --- */
    var pwOut = $('#u-pw-out');
    var lastPw = '';
    function pwOpts() {
      return {
        length: Math.max(4, Math.min(64, parseInt($('#u-pw-len').value, 10) || 16)),
        lower: $('#u-pw-lower').checked,
        upper: $('#u-pw-upper').checked,
        digits: $('#u-pw-digits').checked,
        symbols: $('#u-pw-symbols').checked,
        excludeAmbiguous: $('#u-pw-amb').checked
      };
    }
    function genPw() {
      try {
        var opts = pwOpts();
        var pw = genPassword(opts);
        lastPw = pw;
        pwOut.textContent = pw;
        var st = passwordStrength(pw, opts);
        var colors = ['#d9534f', '#e67e22', '#f1c40f', '#5cb85c', '#2e7d32'];
        $('#u-pw-bar').style.width = ((st.level + 1) * 20) + '%';
        $('#u-pw-bar').style.background = colors[st.level];
        $('#u-pw-strength').textContent = '强度：' + st.label + '（约 ' + st.bits + ' bits）';
      } catch (e) {
        lastPw = '';
        pwOut.innerHTML = '<span class="ilt-u-err">' + esc(e.message) + '</span>';
        $('#u-pw-strength').textContent = '';
        $('#u-pw-bar').style.width = '0';
      }
    }
    $('#u-pw-gen').addEventListener('click', genPw);
    $('#u-pw-copy').addEventListener('click', function () { copyText(lastPw, this); });
    $('#u-pw-len').addEventListener('input', function () { $('#u-pw-range').value = this.value; genPw(); });
    $('#u-pw-range').addEventListener('input', function () { $('#u-pw-len').value = this.value; genPw(); });
    ['#u-pw-lower', '#u-pw-upper', '#u-pw-digits', '#u-pw-symbols', '#u-pw-amb'].forEach(function (id) {
      $(id).addEventListener('change', genPw);
    });
    genPw();

    /* --- 字数统计 --- */
    function renderCount() {
      var c = countText($('#u-count-in').value);
      var items = [
        ['字符', c.chars], ['不含空白', c.charsNoSpaces], ['汉字', c.chinese],
        ['英文单词', c.words], ['行', c.lines], ['段落', c.paragraphs]
      ];
      $('#u-count-out').innerHTML = items.map(function (it) {
        return '<span class="chip">' + it[0] + ' <b>' + it[1] + '</b></span>';
      }).join('');
    }
    $('#u-count-in').addEventListener('input', renderCount);
    renderCount();

    /* --- JSON --- */
    var jsonOut = $('#u-json-out'), jsonResult = '';
    function runJson(minify) {
      var r = minify ? minifyJSON($('#u-json-in').value) : formatJSON($('#u-json-in').value);
      if (r.ok) {
        jsonResult = r.text;
        jsonOut.textContent = r.text;
        jsonOut.classList.remove('ilt-u-err');
      } else {
        jsonResult = '';
        var where = r.line != null ? '（第 ' + r.line + ' 行，第 ' + r.column + ' 列附近）' : '';
        jsonOut.innerHTML = '<span class="ilt-u-err">❌ JSON 不合法' + esc(where) + '<br>' +
          esc(r.error) + (r.context ? '<br>出错处：<span class="mono">' + esc(r.context) + '</span>' : '') + '</span>';
      }
    }
    $('#u-json-format').addEventListener('click', function () { runJson(false); });
    $('#u-json-minify').addEventListener('click', function () { runJson(true); });
    $('#u-json-copy').addEventListener('click', function () { copyText(jsonResult, this); });

    /* --- 时间戳 --- */
    function fmtDate(d) {
      function p(n) { return String(n).padStart(2, '0'); }
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
        p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    }
    $('#u-ts-now').addEventListener('click', function () {
      $('#u-ts-in').value = Math.floor(Date.now() / 1000);
      tsToDate();
    });
    function tsToDate() {
      var d = timestampToDate($('#u-ts-in').value.trim());
      $('#u-ts-date-out').innerHTML = d
        ? '本地时间：<b>' + esc(fmtDate(d)) + '</b><br>UTC：' + esc(d.toISOString().replace('T', ' ').slice(0, 19)) +
          '<br>秒：<span class="mono">' + Math.floor(d.getTime() / 1000) + '</span>　毫秒：<span class="mono">' + d.getTime() + '</span>'
        : '<span class="ilt-u-err">请输入有效的时间戳数字</span>';
    }
    $('#u-ts-to-date').addEventListener('click', tsToDate);
    $('#u-ts-in').addEventListener('input', tsToDate);
    function dateToTs() {
      var v = $('#u-date-in').value;
      var r = v ? dateToTimestamp(new Date(v)) : null;
      $('#u-date-ts-out').innerHTML = r
        ? '秒：<b>' + r.seconds + '</b><br>毫秒：<b>' + r.milliseconds + '</b>'
        : '<span class="ilt-u-err">请先选择日期时间</span>';
    }
    $('#u-date-to-ts').addEventListener('click', dateToTs);
    $('#u-date-in').addEventListener('input', dateToTs);

    /* --- 颜色 --- */
    var hexIn = $('#u-hex-in'), picker = $('#u-color-picker');
    function renderColor(rgb) {
      if (rgb) {
        rgb = {
          r: Math.max(0, Math.min(255, Math.round(rgb.r) || 0)),
          g: Math.max(0, Math.min(255, Math.round(rgb.g) || 0)),
          b: Math.max(0, Math.min(255, Math.round(rgb.b) || 0))
        };
      }
      if (!rgb) {
        $('#u-color-out').innerHTML = '<span class="ilt-u-err">颜色格式不对，HEX 例如 #2E7D32，RGB 每项 0–255</span>';
        return;
      }
      var hex = rgbToHex(rgb.r, rgb.g, rgb.b);
      hexIn.value = hex;
      picker.value = hex;
      $('#u-r').value = rgb.r; $('#u-g').value = rgb.g; $('#u-b').value = rgb.b;
      $('#u-color-swatch').style.background = hex;
      $('#u-color-out').textContent = 'HEX: ' + hex + '   RGB: rgb(' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ')';
    }
    hexIn.addEventListener('input', function () { renderColor(hexToRgb(hexIn.value)); });
    picker.addEventListener('input', function () { renderColor(hexToRgb(picker.value)); });
    ['#u-r', '#u-g', '#u-b'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        if ($('#u-r').value === '' || $('#u-g').value === '' || $('#u-b').value === '') {
          $('#u-color-out').innerHTML = '<span class="ilt-u-err">RGB 每项填 0–255 的数字</span>';
          return;
        }
        renderColor({ r: +$('#u-r').value, g: +$('#u-g').value, b: +$('#u-b').value });
      });
    });
    $('#u-color-copy-hex').addEventListener('click', function () { copyText(hexIn.value, this); });
    $('#u-color-copy-rgb').addEventListener('click', function () {
      copyText('rgb(' + $('#u-r').value + ', ' + $('#u-g').value + ', ' + $('#u-b').value + ')', this);
    });
    renderColor(hexToRgb(hexIn.value));
    el.dataset.iltInited = '1';
  }

  root.UtilsModule = { init: init };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { UtilsModule: root.UtilsModule, UtilsCore: root.UtilsCore };
  }
})(typeof window !== 'undefined' ? window : globalThis);
