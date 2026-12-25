/*
 * health.js — 健康小助手模块（印度生活百宝箱）
 * window.HealthModule = { init(el) }   el 为 DOM 元素或 CSS 选择器字符串
 * window.HealthCore   = { bmi(heightCm, weightKg), sleepHours(bedTime, wakeTime), ... }
 * 纯原生 JS，无依赖。今日喝水杯数保存在 localStorage: ilt_water（按日期自动重置）
 *
 * 注意：本模块只做日常健康小计算和双语对照，**不是医疗诊断**。
 * 用药请遵医嘱，不要自行用药；情况严重请立即就医或拨打印度紧急号码 112。
 */
(function (root) {
  'use strict';

  var WATER_KEY = 'ilt_water';
  var CUP_ML = 250; // 一杯按 250 mL 估算

  /* ------------------------------------------------------------------ */
  /* 核心计算（纯函数，可在 Node 中测试）                                 */
  /* ------------------------------------------------------------------ */

  /**
   * BMI = 体重(kg) / 身高(m)^2。heightCm 为厘米，weightKg 为千克。
   * 返回未四舍五入的数值；输入无效时抛错。
   * 例：bmi(170, 65) ≈ 22.49
   */
  function bmi(heightCm, weightKg) {
    var h = Number(heightCm);
    var w = Number(weightKg);
    if (!isFinite(h) || !isFinite(w) || h <= 0 || w <= 0) {
      throw new RangeError('身高和体重必须是大于 0 的数字');
    }
    var m = h / 100;
    return w / (m * m);
  }

  /** BMI 分类（中国成人参考标准），仅供参考，不作诊断。 */
  function bmiCategory(value) {
    var v = Number(value);
    if (!isFinite(v) || v <= 0) throw new RangeError('BMI 必须是大于 0 的数字');
    if (v < 18.5) return { label: '偏瘦', range: '< 18.5', hint: '体重偏低，注意营养均衡；如持续消瘦请就医检查。' };
    if (v < 24) return { label: '正常', range: '18.5 – 23.9', hint: '在参考范围内，保持规律饮食和运动。' };
    if (v < 28) return { label: '超重', range: '24.0 – 27.9', hint: '略高于参考范围，可适当增加活动量、注意饮食。' };
    return { label: '肥胖', range: '≥ 28.0', hint: '明显高于参考范围，建议咨询医生制定健康计划。' };
  }

  /**
   * 把 "23:30" / "7:05" 解析为当天分钟数；也接受 0–1439 的分钟数数字。
   * 无法解析时抛错。
   */
  function parseTimeToMinutes(t) {
    if (typeof t === 'number') {
      if (!isFinite(t) || t < 0 || t >= 1440) throw new RangeError('时间分钟数应在 0–1439 之间：' + t);
      return t;
    }
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(t == null ? '' : t).trim());
    if (!m) throw new RangeError('时间格式应为 HH:MM，例如 23:30');
    var hh = Number(m[1]);
    var mm = Number(m[2]);
    if (hh > 23 || mm > 59) throw new RangeError('时间不合法：' + t);
    return hh * 60 + mm;
  }

  function minutesToTime(mins) {
    var m = ((Math.round(mins) % 1440) + 1440) % 1440;
    var hh = Math.floor(m / 60);
    var mm = m % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  /**
   * 睡眠时长（小时）：sleepHours('23:00', '07:00') === 8
   * 起床时间早于入睡时间时按跨午夜计算；两者相同返回 0。
   */
  function sleepHours(bedTime, wakeTime) {
    var start = parseTimeToMinutes(bedTime);
    var end = parseTimeToMinutes(wakeTime);
    var diff = end - start;
    if (diff < 0) diff += 1440;
    return diff / 60;
  }

  /**
   * 按 90 分钟睡眠周期给出起床时间建议。
   * fallAsleepMinutes 为预估入睡所需时间（默认 15 分钟）。
   * 返回 [{cycles, hours, wakeTime}, ...]，默认 4/5/6 个周期（6 / 7.5 / 9 小时）。
   */
  function wakeSuggestions(bedTime, fallAsleepMinutes) {
    var start = parseTimeToMinutes(bedTime);
    var latency = fallAsleepMinutes == null ? 15 : Number(fallAsleepMinutes);
    if (!isFinite(latency) || latency < 0) latency = 15;
    return [4, 5, 6].map(function (cycles) {
      return {
        cycles: cycles,
        hours: cycles * 1.5,
        wakeTime: minutesToTime(start + latency + cycles * 90)
      };
    });
  }

  /**
   * 每日饮水量估算（mL）：约 30–35 mL/kg 取中间值 33 mL/kg；
   * 印度炎热天气 / 出汗多时（hot=true）再加约 500 mL。仅为粗略估算。
   */
  function dailyWaterMl(weightKg, hot) {
    var w = Number(weightKg);
    if (!isFinite(w) || w <= 0) throw new RangeError('体重必须是大于 0 的数字');
    return Math.round(w * 33 + (hot ? 500 : 0));
  }

  /** 本地日期键 YYYY-MM-DD（喝水记录按此重置）。 */
  function todayKey(date) {
    var d = date instanceof Date ? date : new Date();
    var mm = d.getMonth() + 1;
    var dd = d.getDate();
    return d.getFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
  }

  var HealthCore = {
    bmi: bmi,
    bmiCategory: bmiCategory,
    sleepHours: sleepHours,
    wakeSuggestions: wakeSuggestions,
    dailyWaterMl: dailyWaterMl,
    todayKey: todayKey,
    parseTimeToMinutes: parseTimeToMinutes,
    minutesToTime: minutesToTime,
    CUP_ML: CUP_ML,
    WATER_KEY: WATER_KEY
  };

  /* ------------------------------------------------------------------ */
  /* 静态对照数据                                                        */
  /* ------------------------------------------------------------------ */

  // 常用药品英文通用名对照：只给通用名方便和药房/医生沟通，不含剂量、用法。
  var MEDICINES = [
    { group: '退烧 / 止痛', zh: '对乙酰氨基酚（扑热息痛）', en: 'Paracetamol (Acetaminophen)', note: '退烧、缓解轻中度疼痛' },
    { group: '退烧 / 止痛', zh: '布洛芬', en: 'Ibuprofen', note: '退烧、止痛、抗炎；胃不好的人慎用' },
    { group: '退烧 / 止痛', zh: '体温计', en: 'Thermometer', note: '量体温用；38°C 以上算发烧' },
    { group: '肠胃', zh: '口服补液盐', en: 'Oral Rehydration Salts (ORS)', note: '腹泻、脱水时补充水分和电解质' },
    { group: '肠胃', zh: '抗酸药（胃酸过多）', en: 'Antacid', note: '缓解烧心、胃酸过多' },
    { group: '肠胃', zh: '奥美拉唑', en: 'Omeprazole', note: '抑制胃酸；是否适用请问医生/药师' },
    { group: '肠胃', zh: '洛哌丁胺（止泻）', en: 'Loperamide', note: '止泻；发烧、便血时不要自行服用，及时就医' },
    { group: '过敏', zh: '西替利嗪', en: 'Cetirizine', note: '过敏性鼻炎、皮肤瘙痒等' },
    { group: '过敏', zh: '氯雷他定', en: 'Loratadine', note: '过敏症状；通常不易犯困' },
    { group: '皮肤 / 外伤', zh: '创可贴', en: 'Adhesive Bandage / Band-Aid', note: '小伤口保护' },
    { group: '皮肤 / 外伤', zh: '消毒液（碘伏类）', en: 'Antiseptic Solution (Povidone-Iodine)', note: '伤口消毒' },
    { group: '皮肤 / 外伤', zh: '驱蚊液', en: 'Mosquito Repellent', note: '印度蚊虫多，防登革热、疟疾很重要' },
    { group: '其他', zh: '口罩', en: 'Face Mask', note: '粉尘大或去医院时佩戴' },
    { group: '其他', zh: '维生素 / 电解质饮料', en: 'Electrolyte Drink', note: '天热出汗多时补充' }
  ];

  // 就医双语小抄：症状描述句（可点复制，出示给医生看）
  var PHRASES = [
    { zh: '我发烧了，体温 38.5 度。', en: 'I have a fever. My temperature is 38.5 degrees.' },
    { zh: '我头痛，已经两天了。', en: 'I have a headache. It has lasted for two days.' },
    { zh: '我肚子痛，还拉肚子。', en: 'I have stomach pain and diarrhea.' },
    { zh: '我想吐，刚才吐了一次。', en: 'I feel nauseous and I vomited once.' },
    { zh: '我咳嗽，喉咙痛。', en: 'I have a cough and a sore throat.' },
    { zh: '我身上起了疹子，很痒。', en: 'I have a rash on my body and it is very itchy.' },
    { zh: '我对青霉素过敏。', en: 'I am allergic to penicillin.' },
    { zh: '我没有长期服用的药物。', en: 'I do not take any regular medication.' },
    { zh: '请问这个药一天吃几次？饭前还是饭后？', en: 'How many times a day should I take this medicine? Before or after meals?' },
    { zh: '我需要去医院，请帮我叫救护车。', en: 'I need to go to a hospital. Please call an ambulance for me.' }
  ];

  /* ------------------------------------------------------------------ */
  /* 界面                                                                */
  /* ------------------------------------------------------------------ */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function injectStyle() {
    if (typeof document === 'undefined' || document.getElementById('ilt-health-style')) return;
    var st = document.createElement('style');
    st.id = 'ilt-health-style';
    st.textContent = [
      '.ilt-health-warn{border:2px solid #d9534f;border-radius:12px;padding:12px 14px;background:#fdf2f2;color:#7a1f1f;line-height:1.7}',
      'html[data-theme="dark"] .ilt-health-warn{background:#3a1d1d;color:#f3c2c2}',
      '.ilt-health-result{font-size:20px;font-weight:700;margin:8px 0;word-break:break-word}',
      '.ilt-health-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}',
      '.ilt-health-cups{font-size:26px;letter-spacing:2px;word-break:break-all}',
      '.ilt-health-phrase{cursor:pointer}',
      '.ilt-health-phrase .en{font-size:16px}',
      '.ilt-health-tablewrap{overflow-x:auto}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---- 今日喝水记录（localStorage，按日期重置） ---- */

  function loadWater() {
    var today = todayKey();
    var data = { date: today, cups: 0 };
    try {
      var raw = root.localStorage && root.localStorage.getItem(WATER_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.date === today && isFinite(Number(parsed.cups))) {
          data.cups = Math.max(0, Math.floor(Number(parsed.cups)));
        }
        // 日期不是今天（含旧数据/损坏数据）→ 从 0 重新开始
      }
    } catch (e) { /* 存储不可用时只用内存值 */ }
    return data;
  }

  function saveWater(data) {
    try {
      if (root.localStorage) root.localStorage.setItem(WATER_KEY, JSON.stringify(data));
      return true;
    } catch (e) { return false; }
  }

  function copyText(text, el) {
    function done(ok) {
      if (!el) return;
      var old = el.getAttribute('data-copy-label');
      if (old == null) { old = el.textContent; el.setAttribute('data-copy-label', old); }
      el.textContent = ok ? '已复制 ✓' : '复制失败，请长按选中复制';
      setTimeout(function () { el.textContent = old; }, 1600);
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

  function medicineRows() {
    var lastGroup = '';
    return MEDICINES.map(function (m) {
      var group = m.group === lastGroup ? '' : m.group;
      lastGroup = m.group;
      return '<tr><td>' + esc(group) + '</td><td>' + esc(m.zh) + '</td>' +
        '<td><b>' + esc(m.en) + '</b></td><td>' + esc(m.note) + '</td></tr>';
    }).join('');
  }

  function phraseRows() {
    return PHRASES.map(function (p, i) {
      return '<div class="list-item ilt-health-phrase" data-phrase="' + i + '" title="点一下复制英文">' +
        '<div class="grow"><div>' + esc(p.zh) + '</div>' +
        '<div class="en">' + esc(p.en) + '</div></div>' +
        '<span class="chip" data-copy="' + i + '">复制英文</span></div>';
    }).join('');
  }

  function init(el) {
    if (typeof document === 'undefined') return;
    var container = typeof el === 'string' ? document.querySelector(el) : el;
    if (!container || container.dataset.iltInited) return;
    injectStyle();

    var water = loadWater();
    saveWater(water); // 若跨天已重置，把新日期写回

    container.innerHTML =
      '<section class="card hero">' +
        '<h2>🩺 健康小助手</h2>' +
        '<div class="ilt-health-warn"><b>重要提醒：</b>这里只是日常小计算和双语对照，<b>不是医疗诊断</b>。' +
        '用药请遵医嘱，<b>不要自行用药</b>；高烧不退、呼吸困难、胸痛、严重腹泻脱水等情况，' +
        '请立即就医或拨打印度紧急号码 <b>112</b>（救护车 108，以当地实际为准）。</div>' +
      '</section>' +

      '<section class="card">' +
        '<h3>1. BMI 计算</h3>' +
        '<div class="row">' +
          '<div><label for="ilt-health-height">身高（cm）</label>' +
          '<input id="ilt-health-height" type="number" inputmode="decimal" min="0" step="any" placeholder="例如 170"></div>' +
          '<div><label for="ilt-health-weight">体重（kg）</label>' +
          '<input id="ilt-health-weight" type="number" inputmode="decimal" min="0" step="any" placeholder="例如 65"></div>' +
        '</div>' +
        '<div class="ilt-health-result" id="ilt-health-bmi-result" aria-live="polite">输入身高和体重后自动计算</div>' +
        '<p class="hint">分类按中国成人参考标准：&lt;18.5 偏瘦，18.5–23.9 正常，24.0–27.9 超重，≥28.0 肥胖。' +
        'BMI 只看身高体重，不区分肌肉和脂肪，<b>仅供参考</b>，不能代替体检。</p>' +
      '</section>' +

      '<section class="card">' +
        '<h3>2. 喝水提醒</h3>' +
        '<div class="row">' +
          '<div><label for="ilt-health-water-weight">体重（kg）</label>' +
          '<input id="ilt-health-water-weight" type="number" inputmode="decimal" min="0" step="any" placeholder="例如 65"></div>' +
          '<div><label><input id="ilt-health-hot" type="checkbox" checked> 印度炎热天气 / 出汗多（多算约 500 mL）</label></div>' +
        '</div>' +
        '<div class="ilt-health-result" id="ilt-health-water-result" aria-live="polite">输入体重估算每日饮水量</div>' +
        '<p class="hint">估算方法：约 33 mL/kg/天，天热再加约 500 mL；一杯按 ' + CUP_ML + ' mL 算。' +
        '印度天气炎热、车间出汗多，记得少量多次喝水，不要等口渴了才喝；只喝烧开或瓶装的干净水。' +
        '肾脏/心脏有问题的人饮水量请遵医嘱。</p>' +
        '<h4>今日喝水记录（<span id="ilt-health-water-date">' + esc(water.date) + '</span>）</h4>' +
        '<div class="ilt-health-cups" id="ilt-health-cups" aria-live="polite"></div>' +
        '<div class="bar" style="margin:8px 0"><i id="ilt-health-water-bar" style="width:0%"></i></div>' +
        '<div class="hint" id="ilt-health-water-count"></div>' +
        '<div class="ilt-health-actions">' +
          '<button type="button" class="btn primary" id="ilt-health-cup-add">＋ 喝了一杯</button>' +
          '<button type="button" class="btn" id="ilt-health-cup-minus">－ 减一杯</button>' +
          '<button type="button" class="btn" id="ilt-health-cup-reset">清零</button>' +
        '</div>' +
        '<p class="hint">记录只保存在本机浏览器（localStorage: ' + WATER_KEY + '），每天自动重置。</p>' +
      '</section>' +

      '<section class="card">' +
        '<h3>3. 睡眠计算</h3>' +
        '<div class="row">' +
          '<div><label for="ilt-health-bed">入睡时间</label>' +
          '<input id="ilt-health-bed" type="time" value="23:00"></div>' +
          '<div><label for="ilt-health-wake">起床时间</label>' +
          '<input id="ilt-health-wake" type="time" value="07:00"></div>' +
        '</div>' +
        '<div class="ilt-health-result" id="ilt-health-sleep-result" aria-live="polite"></div>' +
        '<div id="ilt-health-sleep-suggest"></div>' +
        '<p class="hint">睡眠周期约 90 分钟，在周期结束时醒来通常更清醒。建议时间已预留约 15 分钟入睡时间；' +
        '成人一般需要 7–9 小时，仅供参考，作息规律更重要。</p>' +
      '</section>' +

      '<section class="card">' +
        '<h3>4. 常用药品英文名对照表</h3>' +
        '<div class="ilt-health-warn"><b>用药请遵医嘱，不要自行用药。</b>下表只有英文通用名，方便你和药房、医生沟通，' +
        '不含剂量和用法；买药时请说明症状和过敏史，确认后再用。情况严重请就医或拨打 <b>112</b>。</div>' +
        '<div class="ilt-health-tablewrap"><table>' +
          '<thead><tr><th>类别</th><th>中文</th><th>英文通用名</th><th>说明</th></tr></thead>' +
          '<tbody>' + medicineRows() + '</tbody>' +
        '</table></div>' +
      '</section>' +

      '<section class="card">' +
        '<h3>5. 就医双语小抄</h3>' +
        '<p class="hint">点任意一条可复制英文，也可以直接把手机出示给医生看。过敏史那句请按自己的实际情况改。</p>' +
        phraseRows() +
      '</section>';

    function q(sel) { return container.querySelector(sel); }

    /* ---- BMI ---- */
    var heightEl = q('#ilt-health-height');
    var weightEl = q('#ilt-health-weight');
    var bmiResult = q('#ilt-health-bmi-result');
    var waterWeightEl = q('#ilt-health-water-weight');

    function renderBmi() {
      if (!heightEl.value || !weightEl.value) {
        bmiResult.textContent = '输入身高和体重后自动计算';
        return;
      }
      try {
        var value = bmi(heightEl.value, weightEl.value);
        var cat = bmiCategory(value);
        bmiResult.textContent = 'BMI = ' + value.toFixed(1) + '（' + cat.label + '，参考范围 ' + cat.range + '）';
        bmiResult.title = cat.hint;
      } catch (e) {
        bmiResult.textContent = e.message;
      }
    }
    heightEl.addEventListener('input', renderBmi);
    weightEl.addEventListener('input', function () {
      renderBmi();
      // 体重顺手同步到喝水估算，少填一次
      if (weightEl.value && !waterWeightEl.value) waterWeightEl.value = weightEl.value;
      renderWaterGoal();
    });

    /* ---- 喝水 ---- */
    var hotEl = q('#ilt-health-hot');
    var waterResult = q('#ilt-health-water-result');
    var cupsEl = q('#ilt-health-cups');
    var waterBar = q('#ilt-health-water-bar');
    var waterCount = q('#ilt-health-water-count');
    var goalCups = 0;

    function renderWaterGoal() {
      if (!waterWeightEl.value) {
        goalCups = 0;
        waterResult.textContent = '输入体重估算每日饮水量';
      } else {
        try {
          var ml = dailyWaterMl(waterWeightEl.value, hotEl.checked);
          goalCups = Math.ceil(ml / CUP_ML);
          waterResult.textContent = '建议每天约 ' + ml + ' mL（约 ' + (ml / 1000).toFixed(1) +
            ' L，约 ' + goalCups + ' 杯）' + (hotEl.checked ? '，已含天热多喝的部分 ☀️' : '');
        } catch (e) {
          goalCups = 0;
          waterResult.textContent = e.message;
        }
      }
      renderCups();
    }

    function renderCups() {
      // 跨天后再次操作时自动重置
      if (water.date !== todayKey()) {
        water = { date: todayKey(), cups: 0 };
        saveWater(water);
        q('#ilt-health-water-date').textContent = water.date;
      }
      var icons = '';
      var shown = Math.min(water.cups, 30);
      for (var i = 0; i < shown; i++) icons += '🥤';
      cupsEl.textContent = water.cups > 0 ? icons + (water.cups > shown ? ' …' : '') : '今天还没记录，喝一杯点一下 👇';
      waterCount.textContent = '今日已喝 ' + water.cups + ' 杯（约 ' + (water.cups * CUP_ML) + ' mL）' +
        (goalCups ? ' / 目标约 ' + goalCups + ' 杯' +
          (water.cups >= goalCups ? '，达标啦 ✓' : '，还差 ' + (goalCups - water.cups) + ' 杯') : '（填体重后显示目标杯数）');
      waterBar.style.width = goalCups ? Math.min(100, Math.round(water.cups / goalCups * 100)) + '%' : '0%';
    }

    waterWeightEl.addEventListener('input', renderWaterGoal);
    hotEl.addEventListener('change', renderWaterGoal);
    q('#ilt-health-cup-add').addEventListener('click', function () {
      if (water.date !== todayKey()) water = { date: todayKey(), cups: 0 };
      water.cups += 1;
      saveWater(water);
      renderCups();
    });
    q('#ilt-health-cup-minus').addEventListener('click', function () {
      if (water.date !== todayKey()) water = { date: todayKey(), cups: 0 };
      water.cups = Math.max(0, water.cups - 1);
      saveWater(water);
      renderCups();
    });
    q('#ilt-health-cup-reset').addEventListener('click', function () {
      water = { date: todayKey(), cups: 0 };
      saveWater(water);
      renderCups();
    });
    renderWaterGoal();

    /* ---- 睡眠 ---- */
    var bedEl = q('#ilt-health-bed');
    var wakeEl = q('#ilt-health-wake');
    var sleepResult = q('#ilt-health-sleep-result');
    var sleepSuggest = q('#ilt-health-sleep-suggest');

    function renderSleep() {
      if (!bedEl.value || !wakeEl.value) {
        sleepResult.textContent = '选择入睡和起床时间';
        sleepSuggest.innerHTML = '';
        return;
      }
      try {
        var hours = sleepHours(bedEl.value, wakeEl.value);
        if (hours === 0) {
          sleepResult.textContent = '入睡和起床时间相同，请检查一下';
        } else {
          var totalMinutes = Math.round(hours * 60);
          var cycles = hours / 1.5;
          sleepResult.textContent = '睡 ' + Math.floor(totalMinutes / 60) + ' 小时 ' +
            (totalMinutes % 60 ? (totalMinutes % 60) + ' 分钟' : '') +
            '（约 ' + cycles.toFixed(1) + ' 个 90 分钟周期）' +
            (hours < 7 ? '，偏少，注意休息' : hours > 9 ? '，比较充足' : '，时长不错 ✓');
        }
        sleepSuggest.innerHTML =
          '<p class="hint" style="margin-bottom:4px">如果 ' + esc(bedEl.value) +
          ' 上床（含约 15 分钟入睡），按 90 分钟周期建议起床时间：</p>' +
          wakeSuggestions(bedEl.value).map(function (s) {
            return '<span class="chip"><b>' + esc(s.wakeTime) + '</b>（' + s.cycles +
              ' 个周期，睡 ' + s.hours + ' 小时' + (s.cycles === 5 ? '，推荐' : '') + '）</span>';
          }).join('');
      } catch (e) {
        sleepResult.textContent = e.message;
        sleepSuggest.innerHTML = '';
      }
    }
    bedEl.addEventListener('input', renderSleep);
    bedEl.addEventListener('change', renderSleep);
    wakeEl.addEventListener('input', renderSleep);
    wakeEl.addEventListener('change', renderSleep);
    renderSleep();

    /* ---- 就医小抄复制 ---- */
    Array.prototype.forEach.call(container.querySelectorAll('[data-phrase]'), function (row) {
      row.addEventListener('click', function () {
        var p = PHRASES[Number(row.getAttribute('data-phrase'))];
        copyText(p.en, row.querySelector('[data-copy]'));
      });
    });

    container.dataset.iltInited = '1';
  }

  root.HealthCore = HealthCore;
  root.HealthModule = { init: init };

  // Node 测试用：require('./health.js') 可拿到核心逻辑。
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { HealthCore: HealthCore, HealthModule: root.HealthModule, MEDICINES: MEDICINES, PHRASES: PHRASES };
  }
})(typeof window !== 'undefined' ? window : globalThis);
