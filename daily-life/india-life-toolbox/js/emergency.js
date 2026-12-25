/*
 * emergency.js — 紧急信息卡模块（印度生活百宝箱）
 * window.EmergencyModule = { init(el) }
 * 纯原生 JS，无依赖。数据保存在 localStorage: ilt_emergency
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'ilt_emergency';

  var DEFAULT_PHRASES = [
    '请到达后打电话给我，我到门口取。',
    'Please call me when you arrive. I will come to the gate to pick up.',
    '我不会说英语，请用简单的英语或打字。',
    'I do not speak English well. Please speak slowly or type your message.'
  ].join('\n');

  var FIELDS = [
    { key: 'name', label: '姓名 / Name', type: 'text', placeholder: '例如：Zhang San', autocomplete: 'name' },
    { key: 'phone', label: '我的电话 / My Phone', type: 'tel', placeholder: '例如：+91 98765 43210', autocomplete: 'tel' },
    { key: 'address', label: '印度地址 / Address in India', type: 'textarea', placeholder: '门牌 / 小区 / 路名 / 城市 / 邮编，尽量写英文，方便司机看', rows: 3 },
    { key: 'contactName', label: '紧急联系人 / Emergency Contact', type: 'text', placeholder: '联系人姓名' },
    { key: 'contactPhone', label: '紧急联系人电话 / Contact Phone', type: 'tel', placeholder: '例如：+86 138 0000 0000' },
    { key: 'bloodType', label: '血型 / Blood Type', type: 'select',
      options: ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', '未知 / Unknown'] },
    { key: 'allergies', label: '过敏 / 重要健康信息 / Allergies', type: 'textarea', placeholder: '例如：青霉素过敏 / Penicillin allergy；无则填“无 / None”', rows: 2 },
    { key: 'phrases', label: '常用语提示 / Useful Phrases（可改）', type: 'textarea', placeholder: '给司机 / 外卖员看的话', rows: 4 }
  ];

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function load() {
    var data = {};
    try {
      var raw = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        data = JSON.parse(raw) || {};
        if (typeof data !== 'object' || Array.isArray(data)) data = {};
      }
    } catch (e) { data = {}; }
    FIELDS.forEach(function (f) { if (typeof data[f.key] !== 'string') data[f.key] = ''; });
    if (!data.phrases) data.phrases = DEFAULT_PHRASES;
    return data;
  }

  function save(data) {
    try {
      if (root.localStorage) root.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (e) { return false; }
  }

  function plainText(d) {
    var lines = ['=== 紧急信息卡 / EMERGENCY CARD ==='];
    if (d.name) lines.push('姓名 Name: ' + d.name);
    if (d.phone) lines.push('电话 Phone: ' + d.phone);
    if (d.address) lines.push('地址 Address: ' + d.address);
    if (d.contactName || d.contactPhone) {
      lines.push('紧急联系人 Emergency Contact: ' + [d.contactName, d.contactPhone].filter(Boolean).join(' / '));
    }
    if (d.bloodType) lines.push('血型 Blood Type: ' + d.bloodType);
    if (d.allergies) lines.push('过敏 Allergies: ' + d.allergies);
    if (d.phrases) lines.push('', d.phrases);
    lines.push('', '印度紧急号码 India Emergency: 112（综合）/ 108（救护车 Ambulance）/ 100（报警 Police）',
      '注：号码以当地实际为准。/ Please verify locally.');
    return lines.join('\n');
  }

  function copyText(text, btn) {
    if (!text) {
      if (btn) {
        var old0 = btn.textContent;
        btn.textContent = '还没有内容可复制';
        setTimeout(function () { btn.textContent = old0; }, 1600);
      }
      return;
    }
    function done(ok) {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = ok ? '已复制 ✓' : '复制失败，请长按选中复制';
      setTimeout(function () { btn.textContent = old; }, 1600);
    }
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
      root.navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        done(ok);
      } catch (e) { done(false); }
    }
  }

  function injectStyle() {
    if (typeof document === 'undefined' || document.getElementById('ilt-emergency-style')) return;
    var st = document.createElement('style');
    st.id = 'ilt-emergency-style';
    st.textContent = [
      '.ilt-em-form{display:grid;gap:12px}',
      '.ilt-em-form label{display:grid;gap:6px;font-size:14px}',
      '.ilt-em-form input,.ilt-em-form textarea,.ilt-em-form select{width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:10px;font:inherit;font-size:16px}',
      '.ilt-em-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}',
      '.ilt-em-card{border:2px solid #d9534f;border-radius:16px;padding:20px;background:#fff;color:#111}',
      '.ilt-em-card h2{margin:0 0 4px;color:#c9302c;font-size:26px}',
      '.ilt-em-card .ilt-em-sub{color:#555;margin-bottom:14px}',
      '.ilt-em-big{font-size:clamp(22px,5vw,34px);font-weight:700;line-height:1.35;word-break:break-word;white-space:pre-wrap}',
      '.ilt-em-phone{font-size:clamp(26px,6vw,40px);font-weight:800;letter-spacing:.5px;word-break:break-all}',
      '.ilt-em-row{margin:12px 0;font-size:17px;line-height:1.5;white-space:pre-wrap;word-break:break-word}',
      '.ilt-em-row b{color:#c9302c}',
      '.ilt-em-phrases{margin-top:14px;padding:12px;background:#fff7e6;border-radius:10px;font-size:17px;line-height:1.6;white-space:pre-wrap}',
      '.ilt-em-numbers{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}',
      '.ilt-em-note{opacity:.75;font-size:13px}',
      '.ilt-em-plain{width:100%;box-sizing:border-box;min-height:180px;padding:10px;border:1px solid #ccc;border-radius:10px;font:inherit;white-space:pre-wrap}',
      '@media print{',
      '  body.ilt-printing-emergency *{visibility:hidden !important}',
      '  body.ilt-printing-emergency .emergency-print-area,body.ilt-printing-emergency .emergency-print-area *{visibility:visible !important}',
      '  body.ilt-printing-emergency .emergency-print-area{position:absolute !important;left:0;top:0;width:100%;box-sizing:border-box}',
      '  body.ilt-printing-emergency .no-print{display:none !important}',
      '}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function fieldHtml(f, value) {
    var id = 'ilt-em-' + f.key;
    var inner;
    if (f.type === 'textarea') {
      inner = '<textarea id="' + id + '" data-key="' + f.key + '" rows="' + (f.rows || 3) +
        '" placeholder="' + esc(f.placeholder || '') + '">' + esc(value) + '</textarea>';
    } else if (f.type === 'select') {
      inner = '<select id="' + id + '" data-key="' + f.key + '">' + f.options.map(function (o) {
        return '<option value="' + esc(o) + '"' + (o === value ? ' selected' : '') + '>' +
          (o ? esc(o) : '请选择 / Select') + '</option>';
      }).join('') + '</select>';
    } else {
      inner = '<input id="' + id + '" data-key="' + f.key + '" type="' + f.type + '" value="' + esc(value) +
        '" placeholder="' + esc(f.placeholder || '') + '"' +
        (f.autocomplete ? ' autocomplete="' + f.autocomplete + '"' : '') + '>';
    }
    return '<label for="' + id + '">' + esc(f.label) + inner + '</label>';
  }

  function previewHtml(d) {
    var h = '<h2>🚨 紧急信息卡 / EMERGENCY CARD</h2>' +
      '<div class="ilt-em-sub">请出示给司机 / 外卖员 / 医护人员 · Please show this to the driver / delivery person / medical staff</div>';
    if (d.address) h += '<div class="ilt-em-row"><b>地址 Address</b></div><div class="ilt-em-big">' + esc(d.address) + '</div>';
    if (d.phone) h += '<div class="ilt-em-row"><b>电话 Phone</b></div><div class="ilt-em-phone">' + esc(d.phone) + '</div>';
    if (d.name) h += '<div class="ilt-em-row"><b>姓名 Name：</b>' + esc(d.name) + '</div>';
    if (d.contactName || d.contactPhone) {
      h += '<div class="ilt-em-row"><b>紧急联系人 Emergency Contact：</b>' +
        esc([d.contactName, d.contactPhone].filter(Boolean).join(' / ')) + '</div>';
    }
    if (d.bloodType) h += '<div class="ilt-em-row"><b>血型 Blood Type：</b>' + esc(d.bloodType) + '</div>';
    if (d.allergies) h += '<div class="ilt-em-row"><b>过敏 Allergies：</b>' + esc(d.allergies) + '</div>';
    if (d.phrases) h += '<div class="ilt-em-phrases">' + esc(d.phrases) + '</div>';
    if (!d.address && !d.phone && !d.name) {
      h += '<div class="ilt-em-row ilt-em-note">先在左边填写姓名、电话和印度地址，这里会生成大字卡片。</div>';
    }
    return h;
  }

  function init(el) {
    if (!el || el.dataset.iltInited) return;
    injectStyle();
    var data = load();

    el.innerHTML =
      '<div class="grid">' +
        '<section class="card no-print">' +
          '<h2>填写紧急信息</h2>' +
          '<p class="ilt-em-note">只保存在本机浏览器（localStorage），不会上传。填写后右侧卡片实时更新。</p>' +
          '<form class="ilt-em-form" id="ilt-em-form">' +
            FIELDS.map(function (f) { return fieldHtml(f, data[f.key]); }).join('') +
          '</form>' +
          '<div class="ilt-em-actions">' +
            '<button type="button" class="btn" id="ilt-em-print">🖨 打印卡片</button>' +
            '<button type="button" class="btn" id="ilt-em-copy-address">复制地址</button>' +
            '<button type="button" class="btn" id="ilt-em-copy-text">复制纯文本版</button>' +
            '<button type="button" class="btn" id="ilt-em-clear">清空</button>' +
          '</div>' +
          '<p class="ilt-em-note" id="ilt-em-saved" aria-live="polite"></p>' +
        '</section>' +

        '<section class="card">' +
          '<div class="ilt-em-card emergency-print-area" id="ilt-em-preview"></div>' +
          '<h3 class="no-print">印度紧急号码</h3>' +
          '<div class="ilt-em-numbers no-print">' +
            '<span class="chip"><b>112</b> 综合紧急 / Emergency</span>' +
            '<span class="chip"><b>108</b> 救护车 / Ambulance</span>' +
            '<span class="chip"><b>100</b> 报警 / Police</span>' +
          '</div>' +
          '<p class="ilt-em-note no-print">112 为印度全国综合紧急号码；108、100 在部分地区可用性不同，<b>以当地实际为准</b>。遇到紧急情况优先拨打 112。</p>' +
          '<h3 class="no-print">纯文本版（可粘贴到备忘录 / 微信）</h3>' +
          '<textarea class="ilt-em-plain no-print" id="ilt-em-plain" readonly></textarea>' +
        '</section>' +
      '</div>';

    var form = el.querySelector('#ilt-em-form');
    var preview = el.querySelector('#ilt-em-preview');
    var plain = el.querySelector('#ilt-em-plain');
    var saved = el.querySelector('#ilt-em-saved');

    function render() {
      preview.innerHTML = previewHtml(data);
      plain.value = plainText(data);
    }
    render();

    form.addEventListener('input', function (e) {
      var key = e.target && e.target.getAttribute('data-key');
      if (!key) return;
      data[key] = e.target.value;
      saved.textContent = save(data) ? '已自动保存到本机 ✓' : '保存失败：浏览器不允许本地存储';
      render();
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); });

    el.querySelector('#ilt-em-copy-address').addEventListener('click', function () {
      copyText(data.address || '', this);
    });
    el.querySelector('#ilt-em-copy-text').addEventListener('click', function () {
      copyText(plainText(data), this);
    });
    el.querySelector('#ilt-em-clear').addEventListener('click', function () {
      if (root.confirm && !root.confirm('确定清空紧急信息卡吗？')) return;
      FIELDS.forEach(function (f) { data[f.key] = ''; });
      data.phrases = DEFAULT_PHRASES;
      save(data);
      FIELDS.forEach(function (f) {
        var input = form.querySelector('[data-key="' + f.key + '"]');
        if (input) input.value = data[f.key];
      });
      saved.textContent = '已清空';
      render();
    });
    el.querySelector('#ilt-em-print').addEventListener('click', function () {
      document.body.classList.add('ilt-printing-emergency');
      var mq = root.matchMedia ? root.matchMedia('print') : null;
      function cleanup() {
        document.body.classList.remove('ilt-printing-emergency');
        root.removeEventListener('afterprint', cleanup);
        if (mq && mq.removeEventListener) mq.removeEventListener('change', onMq);
      }
      function onMq(e) { if (!e.matches) cleanup(); }
      root.addEventListener('afterprint', cleanup);
      if (mq && mq.addEventListener) mq.addEventListener('change', onMq);
      root.print();
      // 不用短定时器清理：移动端打印预览是异步的，过早移除打印类会让预览变回整页。
      // afterprint / matchMedia 都不触发的极少数浏览器，5 分钟后兜底。
      setTimeout(cleanup, 300000);
    });
    el.dataset.iltInited = '1';
  }

  root.EmergencyModule = { init: init };
  // 供 Node 测试 / 复用（浏览器里无 module 时跳过）
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { EmergencyModule: root.EmergencyModule, plainText: plainText, STORAGE_KEY: STORAGE_KEY };
  }
})(typeof window !== 'undefined' ? window : globalThis);
