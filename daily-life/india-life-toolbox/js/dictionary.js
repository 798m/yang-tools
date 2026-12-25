/* India Life Toolbox - bilingual dictionary cards (module)
 *
 * Usage:  window.DictionaryModule.init(document.getElementById('mod-dictionary'));
 * Data:   window.DICTIONARY from data/dictionary.js (load it before this file).
 *
 * CSS class conventions used (same as the phrases module; a scoped fallback
 * style block is injected once so the module also works alone):
 *   .card        word card              .btn         button
 *   .chip        category filter chip   .chip.active selected chip
 *   .grid        card grid
 *   .dictionary-* module-scoped helpers (toolbar/search/lang rows/toast)
 *
 * Features: category filter, keyword search (zh/en/gu/hi/category),
 * card list, click a card to copy its Gujarati word (most useful locally),
 * copy buttons and speak buttons via speechSynthesis (en-IN / gu-IN / hi-IN).
 * No dependencies.
 */
(function () {
  'use strict';

  var CATS = [
    { key: 'all', label: '全部' },
    { key: 'food', label: '🥦 食物' },
    { key: 'home', label: '🏠 家居' },
    { key: 'transport', label: '🛺 交通' },
    { key: 'body', label: '🩺 身体健康' },
    { key: 'number', label: '🔢 数字量词' },
    { key: 'time', label: '🕐 时间日期' }
  ];
  var LANGS = [
    { key: 'en', label: 'English', speak: 'en-IN' },
    { key: 'gu', label: 'ગુજરાતી', speak: 'gu-IN' },
    { key: 'hi', label: 'हिन्दी', speak: 'hi-IN' }
  ];

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function injectStyle() {
    if (document.getElementById('dictionary-module-style')) return;
    var css = [
      '.dictionary-module .dictionary-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}',
      '.dictionary-module .dictionary-search{flex:1 1 200px;padding:10px 12px;border:1px solid #ccc;border-radius:10px;font-size:16px}',
      '.dictionary-module .chip{cursor:pointer}',
      '.dictionary-module .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}',
      '.dictionary-module .card{cursor:pointer;text-align:left;margin:0}',
      '.dictionary-module .dictionary-zh{font-size:19px;font-weight:700;margin:0 0 6px}',
      '.dictionary-module .dictionary-cat{opacity:.65;font-size:13px;font-weight:400;margin-left:8px}',
      '.dictionary-module .dictionary-lang{margin:4px 0;line-height:1.45;word-break:break-word}',
      '.dictionary-module .dictionary-lang b{display:inline-block;min-width:74px;opacity:.65;font-weight:600}',
      '.dictionary-module .dictionary-hint{opacity:.75;font-size:13px;margin:0 0 4px}',
      '.dictionary-module .dictionary-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
      '.dictionary-module .dictionary-empty{padding:24px;text-align:center;opacity:.7}',
      '.dictionary-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:10000;',
      'background:#222;color:#fff;padding:10px 18px;border-radius:999px;font-size:15px;box-shadow:0 4px 18px rgba(0,0,0,.35)}'
    ].join('\n');
    var style = document.createElement('style');
    style.id = 'dictionary-module-style';
    style.textContent = css;
    document.head.appendChild(style);
  }

  var toastTimer = null;
  function toast(msg) {
    if (window.ILT && typeof window.ILT.toast === 'function') {
      window.ILT.toast(msg);
      return;
    }
    var old = document.querySelector('.dictionary-toast');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'dictionary-toast';
    el.textContent = msg;
    document.body.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.remove(); }, 1800);
  }

  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      toast(ok ? '已复制 ✓ ' + text : '复制失败，请长按文字手动复制');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { toast('已复制 ✓ ' + text); },
        fallback
      );
    } else {
      fallback();
    }
  }

  function speak(text, langCode) {
    if (!('speechSynthesis' in window)) {
      toast('此浏览器不支持朗读');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = langCode;
      u.rate = 0.85;
      var voices = window.speechSynthesis.getVoices() || [];
      var prefix = langCode.slice(0, 2).toLowerCase();
      var voice = null;
      for (var i = 0; i < voices.length; i++) {
        if ((voices[i].lang || '').toLowerCase().replace('_', '-') === langCode.toLowerCase()) { voice = voices[i]; break; }
        if (!voice && (voices[i].lang || '').toLowerCase().indexOf(prefix) === 0) voice = voices[i];
      }
      if (voice) u.voice = voice;
      else if (voices.length) toast('未找到该语言语音包，已尝试默认朗读；不行就把文字给对方看');
      window.speechSynthesis.speak(u);
    } catch (e) {
      toast('朗读失败，请把文字给对方看');
    }
  }

  function catLabel(key) {
    for (var i = 0; i < CATS.length; i++) {
      if (CATS[i].key === key) return CATS[i].label;
    }
    return key;
  }

  function init(el) {
    if (!el || el.dataset.iltInited) return;
    injectStyle();
    var data = Array.isArray(window.DICTIONARY) ? window.DICTIONARY : [];
    var state = { cat: 'all', query: '' };

    el.classList.add('dictionary-module');
    el.innerHTML =
      '<div class="card">' +
        '<h2>📖 双语词典</h2>' +
        '<p class="dictionary-hint">买菜、家居、出行、看病、报数、约时间常用词，中 / 英 / 古吉拉特语 / 印地语四语对照。' +
        '点词卡复制古吉拉特语（当地最管用），点 🔊 朗读给对方听。</p>' +
      '</div>' +
      '<div class="dictionary-toolbar" role="group" aria-label="分类筛选">' +
        CATS.map(function (c) {
          return '<button type="button" class="chip' + (c.key === 'all' ? ' active' : '') +
            '" data-cat="' + esc(c.key) + '">' + esc(c.label) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="dictionary-toolbar">' +
        '<input class="dictionary-search" type="search" placeholder="搜索：洋葱 / paneer / rickshaw / પાણી / लाख …" aria-label="搜索词典">' +
        '<span class="dictionary-count" aria-live="polite"></span>' +
      '</div>' +
      '<div class="grid dictionary-grid"></div>';

    var grid = el.querySelector('.dictionary-grid');
    var countEl = el.querySelector('.dictionary-count');
    var searchEl = el.querySelector('.dictionary-search');

    function matches(w) {
      if (state.cat !== 'all' && w.cat !== state.cat) return false;
      if (!state.query) return true;
      var q = state.query.toLowerCase();
      return [w.zh, w.en, w.gu, w.hi, w.cat, catLabel(w.cat)]
        .join(' ').toLowerCase().indexOf(q) !== -1;
    }

    function render() {
      var list = [];
      for (var i = 0; i < data.length; i++) {
        if (matches(data[i])) list.push({ word: data[i], idx: i });
      }
      countEl.textContent = list.length + ' / ' + data.length + ' 个词';
      if (!list.length) {
        grid.innerHTML = '<div class="card dictionary-empty">没有找到，换个词试试（中文/英文都可以搜）</div>';
        return;
      }
      grid.innerHTML = list.map(function (item) {
        var w = item.word;
        return '<article class="card" data-idx="' + item.idx + '" tabindex="0" role="button" ' +
          'aria-label="' + esc(w.zh) + '，点击复制古吉拉特语">' +
          '<p class="dictionary-zh">' + esc(w.zh) +
            '<span class="dictionary-cat">' + esc(catLabel(w.cat)) + '</span></p>' +
          LANGS.map(function (l) {
            return '<p class="dictionary-lang"><b>' + esc(l.label) + '</b>' + esc(w[l.key]) + '</p>';
          }).join('') +
          '<div class="dictionary-actions">' +
            '<button type="button" class="btn" data-act="copy-gu">复制古吉拉特语</button>' +
            '<button type="button" class="btn" data-act="copy-en">复制英文</button>' +
            '<button type="button" class="btn" data-act="speak-gu">🔊 朗读古语</button>' +
            '<button type="button" class="btn" data-act="speak-en">🔊 朗读英文</button>' +
            '<button type="button" class="btn" data-act="speak-hi">🔊 朗读印地语</button>' +
          '</div>' +
        '</article>';
      }).join('');
    }

    el.addEventListener('click', function (ev) {
      var chip = ev.target.closest ? ev.target.closest('.chip[data-cat]') : null;
      if (chip) {
        state.cat = chip.getAttribute('data-cat');
        var chips = el.querySelectorAll('.chip[data-cat]');
        for (var i = 0; i < chips.length; i++) {
          chips[i].classList.toggle('active', chips[i] === chip);
        }
        render();
        return;
      }
      var card = ev.target.closest ? ev.target.closest('.card[data-idx]') : null;
      if (!card) return;
      var w = data[Number(card.getAttribute('data-idx'))];
      if (!w) return;
      var actBtn = ev.target.closest ? ev.target.closest('[data-act]') : null;
      var act = actBtn ? actBtn.getAttribute('data-act') : 'copy-gu';
      if (act === 'copy-en') copyText(w.en);
      else if (act === 'speak-gu') speak(w.gu, 'gu-IN');
      else if (act === 'speak-en') speak(w.en, 'en-IN');
      else if (act === 'speak-hi') speak(w.hi, 'hi-IN');
      else copyText(w.gu);
    });

    el.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var card = ev.target.closest ? ev.target.closest('.card[data-idx]') : null;
      if (card && ev.target === card) {
        ev.preventDefault();
        var w = data[Number(card.getAttribute('data-idx'))];
        if (w) copyText(w.gu);
      }
    });

    searchEl.addEventListener('input', function () {
      state.query = searchEl.value.trim();
      render();
    });

    render();
    el.dataset.iltInited = '1';
  }

  window.DictionaryModule = { init: init };
})();
