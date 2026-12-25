/* India Life Toolbox - bilingual emergency phrase cards (module)
 *
 * Usage:  window.PhrasesModule.init(document.getElementById('phrases-root'));
 * Data:   window.PHRASES from data/phrases.js (load it before this file).
 *
 * CSS class conventions used (defined by the app stylesheet; a scoped
 * fallback style block is injected once so the module also works alone):
 *   .card        phrase card            .btn         button
 *   .chip        scene filter chip      .chip.active selected chip
 *   .grid        card grid              .big-modal   full-screen big-text layer
 *   .phrases-*   module-scoped helpers (toolbar/search/lang rows/toast)
 *
 * Features: scene filter, keyword search (zh/en/gu/hi/note), click card ->
 * big-text modal in 4 languages, copy (navigator.clipboard + fallback),
 * speak via speechSynthesis (en-IN / gu-IN / hi-IN). No dependencies.
 */
(function () {
  'use strict';

  var SCENES = [
    { key: 'all', label: '全部' },
    { key: 'food', label: '🍱 外卖取餐' },
    { key: 'travel', label: '🚕 打车出行' },
    { key: 'shopping', label: '🛒 购物' },
    { key: 'hospital', label: '🏥 医院' },
    { key: 'hotel', label: '🏨 酒店' },
    { key: 'repair', label: '🔧 维修/房东' },
    { key: 'bank', label: '🏦 银行/充值' },
    { key: 'weather', label: '🌦️ 天气/问路' },
    { key: 'help', label: '🆘 求助' },
    { key: 'daily', label: '💬 日常' }
  ];
  var LANGS = [
    { key: 'zh', label: '中文', speak: null },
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
    if (document.getElementById('phrases-module-style')) return;
    var css = [
      '.phrases-module .phrases-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}',
      '.phrases-module .phrases-search{flex:1 1 200px;padding:10px 12px;border:1px solid #ccc;border-radius:10px;font-size:16px}',
      '.phrases-module .chip{cursor:pointer}',
      '.phrases-module .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}',
      '.phrases-module .card{cursor:pointer;text-align:left}',
      '.phrases-module .phrases-zh{font-size:19px;font-weight:700;margin:0 0 6px}',
      '.phrases-module .phrases-lang{margin:4px 0;line-height:1.45;word-break:break-word}',
      '.phrases-module .phrases-lang b{display:inline-block;min-width:74px;opacity:.65;font-weight:600}',
      '.phrases-module .phrases-note{opacity:.75;font-size:13px;margin:8px 0 0}',
      '.phrases-module .phrases-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
      '.phrases-module .phrases-empty{padding:24px;text-align:center;opacity:.7}',
      '.big-modal{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.88);color:#fff;',
      'display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto}',
      '.big-modal .phrases-big-box{max-width:760px;width:100%;text-align:center}',
      '.big-modal .phrases-big-lang{margin:18px 0}',
      '.big-modal .phrases-big-label{font-size:15px;opacity:.7;letter-spacing:.08em}',
      '.big-modal .phrases-big-text{font-size:clamp(28px,6vw,46px);font-weight:700;line-height:1.35;word-break:break-word}',
      '.big-modal .phrases-big-actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:8px}',
      '.phrases-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:10000;',
      'background:#222;color:#fff;padding:10px 18px;border-radius:999px;font-size:15px;box-shadow:0 4px 18px rgba(0,0,0,.35)}'
    ].join('\n');
    var style = document.createElement('style');
    style.id = 'phrases-module-style';
    style.textContent = css;
    document.head.appendChild(style);
  }

  var toastTimer = null;
  function toast(msg) {
    var old = document.querySelector('.phrases-toast');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'phrases-toast';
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
      toast(ok ? '已复制 ✓' : '复制失败，请长按文字手动复制');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { toast('已复制 ✓'); },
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
      u.rate = 0.9;
      var voices = window.speechSynthesis.getVoices() || [];
      var prefix = langCode.slice(0, 2).toLowerCase();
      var voice = null;
      for (var i = 0; i < voices.length; i++) {
        if ((voices[i].lang || '').toLowerCase().replace('_', '-') === langCode.toLowerCase()) { voice = voices[i]; break; }
        if (!voice && (voices[i].lang || '').toLowerCase().indexOf(prefix) === 0) voice = voices[i];
      }
      if (voice) u.voice = voice;
      else if (voices.length) toast('未找到该语言语音包，已尝试默认朗读；不行就把大字给对方看');
      window.speechSynthesis.speak(u);
    } catch (e) {
      toast('朗读失败，请把大字给对方看');
    }
  }

  function sceneLabel(key) {
    for (var i = 0; i < SCENES.length; i++) {
      if (SCENES[i].key === key) return SCENES[i].label;
    }
    return key;
  }

  function init(el) {
    if (!el || el.dataset.iltInited) return;
    injectStyle();
    var data = Array.isArray(window.PHRASES) ? window.PHRASES : [];
    var state = { scene: 'all', query: '' };

    el.classList.add('phrases-module');
    el.innerHTML =
      '<div class="phrases-toolbar" role="group" aria-label="场景筛选">' +
        SCENES.map(function (s) {
          return '<button type="button" class="chip' + (s.key === 'all' ? ' active' : '') +
            '" data-scene="' + esc(s.key) + '">' + esc(s.label) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="phrases-toolbar">' +
        '<input class="phrases-search" type="search" placeholder="搜索：辣 / 多少钱 / fever / પાણી …" aria-label="搜索短语">' +
        '<span class="phrases-count" aria-live="polite"></span>' +
      '</div>' +
      '<div class="grid phrases-grid"></div>';

    var grid = el.querySelector('.phrases-grid');
    var countEl = el.querySelector('.phrases-count');
    var searchEl = el.querySelector('.phrases-search');

    function matches(p) {
      if (state.scene !== 'all' && p.scene !== state.scene) return false;
      if (!state.query) return true;
      var q = state.query.toLowerCase();
      return [p.zh, p.en, p.gu, p.hi, p.note, sceneLabel(p.scene)]
        .join(' ').toLowerCase().indexOf(q) !== -1;
    }

    function render() {
      var list = data.filter(matches);
      countEl.textContent = list.length + ' / ' + data.length + ' 条';
      if (!list.length) {
        grid.innerHTML = '<div class="card phrases-empty">没有找到，换个词试试（中文/英文都可以搜）</div>';
        return;
      }
      grid.innerHTML = list.map(function (p) {
        return '<article class="card" data-id="' + esc(p.id) + '" tabindex="0" role="button" ' +
          'aria-label="' + esc(p.zh) + '，点开大字">' +
          '<p class="phrases-zh">' + esc(p.zh) + '</p>' +
          LANGS.slice(1).map(function (l) {
            return '<p class="phrases-lang"><b>' + esc(l.label) + '</b>' + esc(p[l.key]) + '</p>';
          }).join('') +
          (p.note ? '<p class="phrases-note">💡 ' + esc(p.note) + '</p>' : '') +
          '<div class="phrases-actions">' +
            '<button type="button" class="btn" data-act="big">🔍 大字给对方看</button>' +
            '<button type="button" class="btn" data-act="copy-gu">复制古吉拉特语</button>' +
            '<button type="button" class="btn" data-act="speak-gu">🔊 朗读</button>' +
          '</div>' +
        '</article>';
      }).join('');
    }

    function byId(id) {
      for (var i = 0; i < data.length; i++) if (data[i].id === id) return data[i];
      return null;
    }

    function openBig(p) {
      closeBig();
      var modal = document.createElement('div');
      modal.className = 'big-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.innerHTML =
        '<div class="phrases-big-box">' +
          LANGS.map(function (l) {
            return '<div class="phrases-big-lang">' +
              '<div class="phrases-big-label">' + esc(l.label) + '</div>' +
              '<div class="phrases-big-text">' + esc(p[l.key]) + '</div>' +
              '<div class="phrases-big-actions">' +
                '<button type="button" class="btn" data-copy="' + esc(l.key) + '">复制</button>' +
                (l.speak
                  ? '<button type="button" class="btn" data-speak="' + esc(l.key) + '">🔊 朗读</button>'
                  : '') +
              '</div>' +
            '</div>';
          }).join('') +
          (p.note ? '<p class="phrases-note">💡 ' + esc(p.note) + '</p>' : '') +
          '<div class="phrases-big-actions" style="margin-top:22px">' +
            '<button type="button" class="btn" data-close="1">✕ 关闭</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(modal);
      document.body.style.overflow = 'hidden';

      modal.addEventListener('click', function (ev) {
        var t = ev.target;
        if (t === modal || t.getAttribute('data-close')) { closeBig(); return; }
        var copyKey = t.getAttribute('data-copy');
        if (copyKey) { copyText(p[copyKey]); return; }
        var speakKey = t.getAttribute('data-speak');
        if (speakKey) {
          for (var i = 0; i < LANGS.length; i++) {
            if (LANGS[i].key === speakKey) speak(p[speakKey], LANGS[i].speak);
          }
        }
      });
      var closeBtn = modal.querySelector('[data-close]');
      if (closeBtn) closeBtn.focus();
    }

    function closeBig() {
      var modal = document.querySelector('.big-modal');
      if (modal) modal.remove();
      document.body.style.overflow = '';
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    }

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') closeBig();
    });

    el.addEventListener('click', function (ev) {
      var chip = ev.target.closest ? ev.target.closest('.chip[data-scene]') : null;
      if (chip) {
        state.scene = chip.getAttribute('data-scene');
        var chips = el.querySelectorAll('.chip[data-scene]');
        for (var i = 0; i < chips.length; i++) {
          chips[i].classList.toggle('active', chips[i] === chip);
        }
        render();
        return;
      }
      var card = ev.target.closest ? ev.target.closest('.card[data-id]') : null;
      if (!card) return;
      var p = byId(card.getAttribute('data-id'));
      if (!p) return;
      var actBtn = ev.target.closest ? ev.target.closest('[data-act]') : null;
      var act = actBtn ? actBtn.getAttribute('data-act') : 'big';
      if (act === 'copy-gu') copyText(p.gu);
      else if (act === 'speak-gu') speak(p.gu, 'gu-IN');
      else openBig(p);
    });

    el.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var card = ev.target.closest ? ev.target.closest('.card[data-id]') : null;
      if (card && ev.target === card) {
        ev.preventDefault();
        var p = byId(card.getAttribute('data-id'));
        if (p) openBig(p);
      }
    });

    searchEl.addEventListener('input', function () {
      state.query = searchEl.value.trim();
      render();
    });

    render();
    el.dataset.iltInited = '1';
  }

  window.PhrasesModule = { init: init };
})();
