/*
 * travel.js — 出行助手模块（印度生活百宝箱）
 * window.TravelModule = { init(el) }
 * window.TravelCore   = { pnrMeaning(code), TRANSPORT, PNR_CODES, CLASSES,
 *                         PACKING_TEMPLATE, DEFAULT_PLACES }
 * 纯原生 JS，无依赖。类名复用全局 .card .btn .chip .grid。
 * 数据保存在 localStorage: ilt_packing（打包清单）、ilt_places（常用地址）
 * 注意：票价/退改规则为常识性说明，会随政策与城市变化，以 IRCTC / 运营方
 *       当次页面显示为准。
 */
(function (root) {
  'use strict';

  var PACKING_KEY = 'ilt_packing';
  var PLACES_KEY = 'ilt_places';

  /* ================= 数据 ================= */

  var TRANSPORT = [
    {
      name: '三轮车 Auto-rickshaw', icon: '🛺',
      scene: '短途（1–8 km）、小巷/厂区门口到主路、赶时间钻缝',
      pricing: '理论上打表（meter），起步价+里程；实际常一口价，先谈好再上车',
      notes: '无空调、敞篷，雨季/大件行李不合适；夜间或偏僻路段慎坐',
      tips: '先用 Uber/Ola 查同路程价当底价，再砍；上车前说清总价 “Total ___ rupees, OK?”；司机绕路/中途加价就要求停车；备零钱，大钞常说没零钱'
    },
    {
      name: '出租车 Taxi（路边/柜台）', icon: '🚕',
      scene: '机场/火车站到住处、带行李、夜间、多人同行',
      pricing: '打表或柜台预付（prepaid taxi）一口价；包车按小时/天谈',
      notes: '机场优先用官方 prepaid 柜台，拿小票再上车；黑黄出租（孟买等）多打表',
      tips: '拒绝“跟我来、便宜”的拉客；核对车牌再上；问清是否含过路费/停车费/夜间费；不要中途被带去“朋友的店/旅行社”'
    },
    {
      name: '网约车 Uber / Ola / Rapido', icon: '📱',
      scene: '日常通勤、去机场车站、语言不通时最省心（地址在 App 里）',
      pricing: 'App 预估价，拥堵/雨天有动态加价（surge）；可选现金/UPI/绑卡',
      notes: '上车核对车牌+司机姓名，报 OTP 验证码才开始行程；定位不准时去主路边等',
      tips: '司机要求取消订单改现金（off-app）要拒绝，没保险没记录；别提前报 OTP；下车前确认 App 已结束行程；保留行程截图'
    },
    {
      name: '地铁 Metro', icon: '🚇',
      scene: '德里/孟买/班加罗尔/金奈/海得拉巴等大城市内通勤，避堵首选',
      pricing: '按站距计价，单程票/储值卡（smart card）/部分城市可扫码；换乘注意是否出站',
      notes: '高峰很挤；安检要过包；部分车厢/时段有女性专用车厢，看标识',
      tips: '看清终点方向再上（往 XXX 方向）；大件行李避开高峰；末班车时间提前查；站内换乘跟脚印/颜色线走'
    },
    {
      name: '火车 Train（印度铁路）', icon: '🚆',
      scene: '城际中长途（几十到上千 km），便宜、卧铺能过夜',
      pricing: '按车厢等级+距离，IRCTC 官网/App 或车站窗口；另有预订费、Tatkal 抢票费',
      notes: '提前订票，热门线路候补（WL）很常见；发车前查 PNR 状态与站台',
      tips: '认准车次号+车厢号+座位号上车；贵重物品贴身、夜间锁行李；站内小贩/“帮忙找座”收费的别理；延误用 NTES/Where is my Train 查'
    },
    {
      name: '大巴 Bus（市内/长途）', icon: '🚌',
      scene: '市内短途最便宜；长途大巴（KSRTC/GSRTC 等国营或 RedBus 私营）补火车没票时',
      pricing: '市内按段售票（上车买票）；长途按座位类型（坐席/卧铺、空调与否）定价',
      notes: '市内大巴站牌不明显，靠招手/问售票员；长途夜巴选卧铺要确认上车点',
      tips: '上车先问 “Does this bus go to ___?” 再坐；备零钱；长途选口碑运营商、看清上下车点（多在城外枢纽）；行李放行李舱要拿行李牌'
    }
  ];

  /* PNR 状态词：code -> {en, zh, meaning, advice, canBoard} */
  var PNR_CODES = {
    CNF: { en: 'Confirmed', zh: '已确认（有座/有铺）',
      meaning: '订票成功，已分配确定座位/铺位。',
      advice: '发车前查最终车厢/座位号（chart prepared 后可能微调），带证件原件上车。', canBoard: true },
    RAC: { en: 'Reservation Against Cancellation', zh: '候补有座（半铺）',
      meaning: '有人退票时优先转正；未转正时与另一名 RAC 乘客共享一个下铺座位，可上车。',
      advice: '可以上车。开车后等列车员（TTE）分配空铺；长途夜车做好坐着睡的准备。', canBoard: true },
    WL: { en: 'Waitlisted', zh: '候补（无座）',
      meaning: '还在排队，前面有人退票才递进；数字越小越靠前。',
      advice: '电子票（e-ticket）开车时仍为 WL 会自动退票、不能上车；柜台纸质票 WL 可上车但无座。密切看状态变化。', canBoard: false },
    GNWL: { en: 'General Waitlist', zh: '普通候补',
      meaning: '从始发站区域上车的普通候补队列，转正机会相对最好。',
      advice: '同 WL：看数字递进；电子票未转正/未 RAC 不能上车。', canBoard: false },
    PQWL: { en: 'Pooled Quota Waitlist', zh: '联营配额候补',
      meaning: '中间站共用配额的候补队列，转正通常较慢。',
      advice: '同 WL；数字大时尽早准备备选方案（Tatkal/大巴/改日期）。', canBoard: false },
    RLWL: { en: 'Remote Location Waitlist', zh: '远程站候补',
      meaning: '为中间大站预留配额的候补队列。',
      advice: '同 WL；临近发车看 chart 是否转正。', canBoard: false },
    TQWL: { en: 'Tatkal Waitlist', zh: 'Tatkal 抢票候补',
      meaning: 'Tatkal（提前 1 天抢票）配额的候补，转正机会通常较低。',
      advice: '同 WL；没转正电子票自动退款，同时准备其他交通。', canBoard: false },
    RSWL: { en: 'Roadside Station Waitlist', zh: '沿途小站候补',
      meaning: '沿途小站配额的候补队列。',
      advice: '同 WL；关注 chart 结果。', canBoard: false },
    REGRET: { en: 'Regret / No more booking', zh: '已满员，不再售票',
      meaning: '该车次/等级候补已满，停止接受预订。',
      advice: '换车次、换等级、换日期，或等 Tatkal 开售。', canBoard: false },
    CAN: { en: 'Cancelled', zh: '已取消/已退票',
      meaning: '该乘客/车次预订已取消（CAN/MOD 表示取消或改签）。',
      advice: '确认退款到账；如是车次取消，按铁路通知办全额退票。', canBoard: false }
  };

  var CLASSES = [
    { code: 'SL', en: 'Sleeper Class', zh: '非空调卧铺', desc: '三层铺、无空调、开窗通风，最便宜；长途过夜性价比高，夏天热、较吵' },
    { code: '3A', en: 'AC 3 Tier', zh: '空调三层卧铺', desc: '三层铺+空调，发床单毯子；性价比与舒适平衡，外国人长途常用' },
    { code: '2A', en: 'AC 2 Tier', zh: '空调二层卧铺', desc: '二层铺+空调+帘子，空间大、安静，价格明显高于 3A' },
    { code: '1A', en: 'First AC', zh: '空调一等卧铺', desc: '2/4 人包厢可锁门，最贵最私密；座位在 chart 时才分配' },
    { code: 'CC', en: 'AC Chair Car', zh: '空调座席', desc: '白天短途城际（如 Shatabdi/Vande Bharat 普通座），类似高铁二等座' },
    { code: 'EC', en: 'Executive Chair Car', zh: '商务座席', desc: '白天车次的宽座商务席，含餐的车次较多' },
    { code: '2S', en: 'Second Sitting', zh: '非空调座席', desc: '白天短途硬座，便宜但拥挤' },
    { code: 'GN', en: 'General / Unreserved', zh: '无预订车厢', desc: '随买随上、无座位保证，非常拥挤，不建议带行李长途' }
  ];

  var REFUND_NOTES = [
    ['退票 Refund', '越早退扣费越少：一般确认票在发车前 48 小时以上退扣固定费，48–12 小时约扣 25%，12–4 小时约扣 50%，4 小时内/发车后基本不退（以 IRCTC 当次规则为准）。'],
    ['候补票 WL 退票', '电子票开车时仍 WL 自动取消并退款（扣少量手续费）；RAC/确认票要自己主动退。'],
    ['Tatkal 票', 'Tatkal 确认票原则上不退；候补未转正自动退款。买之前想清楚。'],
    ['改签 Change / Modify', '印度火车没有中国式“改签”：一般是退掉重买；同站改乘其他车次/日期需在窗口办且限制多，线上基本按退票+新购处理。'],
    ['TDR 申请', '车晚点 3 小时以上没坐、空调故障降级等特殊情况，可在 IRCTC 提交 TDR（Ticket Deposit Receipt）申请退款，有时限要求。'],
    ['证件 ID Proof', '上车带订票证件原件（护照对外国人最稳妥），电子票给列车员看手机短信/邮件+证件即可。']
  ];

  var PACKING_CATS = ['证件', '电子', '衣物', '药品', '其他'];

  var PACKING_TEMPLATE = [
    // 证件（9）
    ['证件', '护照（+复印件/手机拍照备份）'], ['证件', '印度签证/e-Visa 打印件'],
    ['证件', '身份证'], ['证件', '机票/火车票行程单'],
    ['证件', '酒店/住宿地址（英文）'], ['证件', '银行卡（Visa）+ 少量卢比现金'],
    ['证件', '公司邀请函/工作证明（如需）'], ['证件', '疫苗/健康证明（如需）'],
    ['证件', '紧急联系人卡片'],
    // 电子（9）
    ['电子', '手机 + 充电器'], ['电子', '充电宝（随身，不能托运）'],
    ['电子', '印度转换插头（D 型圆孔三脚）'], ['电子', '数据线（多备一根）'],
    ['电子', '耳机'], ['电子', '笔记本电脑 + 电源'],
    ['电子', 'U盘/移动硬盘'], ['电子', '印度电话卡/SIM 卡针'],
    ['电子', '手电/头灯（停电备用）'],
    // 衣物（10）
    ['衣物', '换洗内衣裤'], ['衣物', 'T 恤/衬衫'],
    ['衣物', '长裤'], ['衣物', '薄外套（空调/夜车冷）'],
    ['衣物', '睡衣'], ['衣物', '袜子'],
    ['衣物', '舒适步行鞋'], ['衣物', '拖鞋'],
    ['衣物', '帽子/墨镜（防晒）'], ['衣物', '雨伞/雨衣（雨季）'],
    // 药品（8）
    ['药品', '感冒药'], ['药品', '退烧止痛药（布洛芬等）'],
    ['药品', '肠胃药/止泻药'], ['药品', '创可贴+消毒棉片'],
    ['药品', '防蚊液/止痒膏'], ['药品', '晕车药'],
    ['药品', '个人常用处方药（带处方）'], ['药品', '口罩+免洗洗手液']
  ]; // 共 36 项

  var DEFAULT_PLACES = [
    { name: '机场（示例，请改成你的）', address: 'Example: Sardar Vallabhbhai Patel International Airport, Ahmedabad, Gujarat 380003, India（占位示例，改成你常去的机场英文地址）', phone: '' },
    { name: '火车站（示例，请改成你的）', address: 'Example: Surat Railway Station, Station Road, Surat, Gujarat 395003, India（占位示例，改成你常去的车站英文地址）', phone: '' },
    { name: '住处/工厂（示例）', address: 'Example: Room ___, Building ___, Road ___, City ___, PIN ______（填英文地址，复制给司机看）', phone: '' }
  ];

  /* ================= 核心：PNR 解读 ================= */

  function pnrMeaning(code) {
    var raw = String(code == null ? '' : code).trim().toUpperCase();
    // 取首个字母段： "CNF/S7/32"->CNF, "WL 45"->WL, "GNWL12/WL8"->GNWL, "RAC 5"->RAC
    var m = raw.match(/[A-Z]+/);
    var key = m ? m[0] : '';
    // 复合写法如 "WL" 家族但未收录的 *WL 归入 WL
    var info = PNR_CODES[key];
    if (!info && /WL$/.test(key)) info = PNR_CODES.WL;
    if (!info) {
      return {
        code: key || raw, known: false, en: 'Unknown', zh: '未知状态',
        meaning: raw ? ('不认识的状态词“' + raw + '”，请对照车票/PNR 查询页原文。')
                     : '请输入 PNR 状态词，如 CNF、RAC、WL。',
        advice: '常见状态：CNF=已确认，RAC=候补有座可上车，WL=候补无座。',
        canBoard: null,
        toString: function () { return this.zh + '：' + this.meaning; }
      };
    }
    var num = raw.match(/\d+/);
    return {
      code: key, known: true, en: info.en, zh: info.zh,
      meaning: info.meaning, advice: info.advice, canBoard: info.canBoard,
      number: num ? Number(num[0]) : null,
      toString: function () { return this.code + ' ' + this.zh + '：' + this.meaning; }
    };
  }

  var TravelCore = {
    pnrMeaning: pnrMeaning,
    TRANSPORT: TRANSPORT, PNR_CODES: PNR_CODES, CLASSES: CLASSES,
    REFUND_NOTES: REFUND_NOTES, PACKING_CATS: PACKING_CATS,
    PACKING_TEMPLATE: PACKING_TEMPLATE, DEFAULT_PLACES: DEFAULT_PLACES,
    PACKING_KEY: PACKING_KEY, PLACES_KEY: PLACES_KEY
  };
  root.TravelCore = TravelCore;

  /* ================= 工具 ================= */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function lsGet(key) {
    try {
      var raw = root.localStorage && root.localStorage.getItem(key);
      return raw == null ? null : JSON.parse(raw);
    } catch (e) { return null; }
  }
  function lsSet(key, val) {
    try { if (root.localStorage) root.localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function copyText(text) {
    if (root.ILT && typeof root.ILT.copy === 'function') { root.ILT.copy(text); return; }
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
      root.navigator.clipboard.writeText(text);
    }
  }
  function toast(msg) { if (root.ILT && root.ILT.toast) root.ILT.toast(msg); }

  function templatePacking() {
    return PACKING_TEMPLATE.map(function (p) {
      return { id: uid(), cat: p[0], text: p[1], done: false };
    });
  }
  function loadPacking() {
    var v = lsGet(PACKING_KEY);
    if (!Array.isArray(v)) return templatePacking();
    return v.filter(function (i) { return i && typeof i.text === 'string'; })
      .map(function (i) {
        return { id: i.id || uid(), cat: PACKING_CATS.indexOf(i.cat) >= 0 ? i.cat : '其他',
                 text: i.text, done: !!i.done };
      });
  }
  function loadPlaces() {
    var v = lsGet(PLACES_KEY);
    if (!Array.isArray(v)) {
      return DEFAULT_PLACES.map(function (p) {
        return { id: uid(), name: p.name, address: p.address, phone: p.phone };
      });
    }
    return v.filter(function (p) { return p && (p.name || p.address); })
      .map(function (p) {
        return { id: p.id || uid(), name: String(p.name || ''), address: String(p.address || ''),
                 phone: String(p.phone || '') };
      });
  }

  /* ================= UI ================= */

  function tableHtml(headers, rows) {
    return '<div style="overflow-x:auto"><table><thead><tr>' +
      headers.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function init(el) {
    if (!el) return;
    var packing = loadPacking();
    var places = loadPlaces();
    var editingPlaceId = null;

    el.innerHTML =
      '<div class="card"><h2>🚆 出行助手</h2>' +
      '<p class="hint">印度出行方式对比、火车票解读、打包清单、常用地址一键复制给司机。' +
      '价格与退改规则为常识说明，以运营方/IRCTC 当次页面为准。</p>' +
      '<div>' +
      [['tv-transport', '🛺 出行方式'], ['tv-train', '🚆 火车票'], ['tv-packing', '🧳 打包清单'], ['tv-places', '📍 常用地址']]
        .map(function (c) { return '<button type="button" class="chip" data-jump="' + c[0] + '">' + c[1] + '</button>'; }).join('') +
      '</div></div>' +

      '<div class="card" id="tv-transport"><h3>🛺 印度出行方式对比</h3>' +
      tableHtml(['方式', '适用场景', '计价方式', '注意事项', '讲价与防坑'],
        TRANSPORT.map(function (t) {
          return ['<strong>' + t.icon + ' ' + esc(t.name) + '</strong>', esc(t.scene),
                  esc(t.pricing), esc(t.notes), esc(t.tips)];
        })) +
      '<p class="hint">通用口诀：先查网约车价当底价 → 上车前谈清总价 → 核对车牌/报 OTP → 备零钱 → 行程分享给朋友。</p></div>' +

      '<div class="card" id="tv-train"><h3>🚆 火车票信息解读</h3>' +
      '<h4>PNR 状态词（输入查意思）</h4>' +
      '<div class="row"><div><label>状态词，如 CNF / RAC 5 / WL 45 / GNWL</label>' +
      '<input id="tv-pnr-input" type="text" placeholder="CNF" autocomplete="off"></div>' +
      '<button type="button" class="btn primary" id="tv-pnr-btn">解读</button></div>' +
      '<div id="tv-pnr-out" class="hint">点下面任意状态词也可查看。</div>' +
      '<div style="margin:8px 0">' +
      Object.keys(PNR_CODES).map(function (k) {
        return '<button type="button" class="chip" data-pnr="' + k + '">' + k + '</button>';
      }).join('') + '</div>' +
      tableHtml(['状态', '英文', '中文', '能不能上车'],
        Object.keys(PNR_CODES).map(function (k) {
          var p = PNR_CODES[k];
          return ['<strong>' + k + '</strong>', esc(p.en), esc(p.zh),
                  p.canBoard ? '✅ 可以' : '❌ 电子票不可以'];
        })) +
      '<h4>车厢等级对照</h4>' +
      tableHtml(['代码', '英文', '中文', '说明'],
        CLASSES.map(function (c) {
          return ['<strong>' + c.code + '</strong>', esc(c.en), esc(c.zh), esc(c.desc)];
        })) +
      '<h4>退票与改签常识</h4>' +
      tableHtml(['事项', '说明'],
        REFUND_NOTES.map(function (r) { return ['<strong>' + esc(r[0]) + '</strong>', esc(r[1])]; })) +
      '</div>' +

      '<div class="card" id="tv-packing"><h3>🧳 打包清单（回国/出差）</h3>' +
      '<p class="hint" id="tv-pack-progress"></p>' +
      '<div id="tv-pack-list"></div>' +
      '<div class="row" style="margin-top:10px"><div><label>新增物品</label>' +
      '<input id="tv-pack-text" type="text" placeholder="如：转换插头"></div>' +
      '<div><label>分类</label><select id="tv-pack-cat">' +
      PACKING_CATS.map(function (c) { return '<option>' + c + '</option>'; }).join('') +
      '</select></div>' +
      '<button type="button" class="btn primary" id="tv-pack-add">添加</button></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' +
      '<button type="button" class="btn" id="tv-pack-uncheck">全部取消勾选</button>' +
      '<button type="button" class="btn danger" id="tv-pack-reset">重置为模板（' + PACKING_TEMPLATE.length + ' 项）</button></div>' +
      '<p class="hint">勾选与增删自动保存在本机（localStorage）。锂电池/充电宝随身带，不要托运。</p></div>' +

      '<div class="card" id="tv-places"><h3>📍 常用地址收藏</h3>' +
      '<p class="hint">存英文地址，上车一键复制给司机看/粘贴到打车 App。预置的是占位示例，请改成你自己的。</p>' +
      '<div class="grid cards" id="tv-place-list"></div>' +
      '<h4 id="tv-place-form-title">新增地点</h4>' +
      '<label>地点名称</label><input id="tv-place-name" type="text" placeholder="如：宿舍 / 工厂 / 机场">' +
      '<label>英文地址（给司机看）</label><textarea id="tv-place-address" rows="2" placeholder="Building, Road, Area, City, PIN"></textarea>' +
      '<label>电话（可选）</label><input id="tv-place-phone" type="tel" placeholder="+91 ...">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
      '<button type="button" class="btn primary" id="tv-place-save">保存地点</button>' +
      '<button type="button" class="btn ghost" id="tv-place-cancel" style="display:none">取消编辑</button></div>' +
      '</div>';

    function $(id) { return el.querySelector('#' + id); }

    /* 跳转 chips */
    el.querySelectorAll('[data-jump]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = $(b.dataset.jump);
        if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    /* PNR 解读 */
    function showPnr(code) {
      var r = pnrMeaning(code);
      $('tv-pnr-out').innerHTML =
        '<strong>' + esc(r.code || code) + ' · ' + esc(r.zh) + '</strong>（' + esc(r.en) + '）<br>' +
        esc(r.meaning) + '<br><span>建议：' + esc(r.advice) + '</span>' +
        (r.canBoard === true ? '<br>✅ 可以上车' : r.canBoard === false ? '<br>❌ 电子票不能上车（自动退票）' : '');
    }
    $('tv-pnr-btn').addEventListener('click', function () { showPnr($('tv-pnr-input').value); });
    $('tv-pnr-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') showPnr(e.target.value);
    });
    el.querySelectorAll('[data-pnr]').forEach(function (b) {
      b.addEventListener('click', function () {
        $('tv-pnr-input').value = b.dataset.pnr; showPnr(b.dataset.pnr);
      });
    });

    /* 打包清单 */
    function savePacking() { lsSet(PACKING_KEY, packing); }
    function renderPacking() {
      var done = packing.filter(function (i) { return i.done; }).length;
      $('tv-pack-progress').textContent =
        '已打包 ' + done + ' / ' + packing.length + ' 项' +
        (packing.length && done === packing.length ? ' 🎉 全部打包完成' : '');
      var html = '';
      PACKING_CATS.forEach(function (cat) {
        var items = packing.filter(function (i) { return i.cat === cat; });
        if (!items.length) return;
        html += '<h4>' + esc(cat) + '（' + items.filter(function (i) { return i.done; }).length +
          '/' + items.length + '）</h4>' + items.map(function (i) {
            return '<div class="list-item"><input type="checkbox" data-pack-toggle="' + esc(i.id) + '"' +
              (i.done ? ' checked' : '') + '><span class="grow' + (i.done ? ' done' : '') + '">' +
              esc(i.text) + '</span>' +
              '<button type="button" class="btn small danger" data-pack-del="' + esc(i.id) + '">删除</button></div>';
          }).join('');
      });
      $('tv-pack-list').innerHTML = html || '<p class="hint">清单是空的，点“重置为模板”恢复。</p>';
      el.querySelectorAll('[data-pack-toggle]').forEach(function (cb) {
        cb.addEventListener('change', function () {
          packing.forEach(function (i) { if (i.id === cb.dataset.packToggle) i.done = cb.checked; });
          savePacking(); renderPacking();
        });
      });
      el.querySelectorAll('[data-pack-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          packing = packing.filter(function (i) { return i.id !== b.dataset.packDel; });
          savePacking(); renderPacking();
        });
      });
    }
    $('tv-pack-add').addEventListener('click', function () {
      var text = $('tv-pack-text').value.trim();
      if (!text) { toast('先填物品名称'); return; }
      packing.push({ id: uid(), cat: $('tv-pack-cat').value, text: text, done: false });
      $('tv-pack-text').value = '';
      savePacking(); renderPacking();
    });
    $('tv-pack-text').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') $('tv-pack-add').click();
    });
    $('tv-pack-uncheck').addEventListener('click', function () {
      packing.forEach(function (i) { i.done = false; });
      savePacking(); renderPacking();
    });
    $('tv-pack-reset').addEventListener('click', function () {
      if (root.confirm && !root.confirm('重置为模板？当前清单的勾选和增删都会被覆盖。')) return;
      packing = templatePacking();
      savePacking(); renderPacking(); toast('已重置为模板');
    });
    renderPacking();

    /* 常用地址 */
    function savePlaces() { lsSet(PLACES_KEY, places); }
    function renderPlaces() {
      $('tv-place-list').innerHTML = places.length ? places.map(function (p) {
        return '<div class="card"><strong>' + esc(p.name || '未命名') + '</strong>' +
          '<p style="white-space:pre-wrap;word-break:break-word;margin:6px 0">' + esc(p.address) + '</p>' +
          (p.phone ? '<p class="hint">📞 ' + esc(p.phone) + '</p>' : '') +
          '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
          '<button type="button" class="btn small primary" data-place-copy="' + esc(p.id) + '">复制地址给司机</button>' +
          '<button type="button" class="btn small" data-place-copyall="' + esc(p.id) + '">复制全部</button>' +
          '<button type="button" class="btn small" data-place-edit="' + esc(p.id) + '">编辑</button>' +
          '<button type="button" class="btn small danger" data-place-del="' + esc(p.id) + '">删除</button>' +
          '</div></div>';
      }).join('') : '<p class="hint">还没有收藏地点，在下面添加。</p>';

      function find(id) { return places.filter(function (p) { return p.id === id; })[0]; }
      el.querySelectorAll('[data-place-copy]').forEach(function (b) {
        b.addEventListener('click', function () { var p = find(b.dataset.placeCopy); if (p) copyText(p.address); });
      });
      el.querySelectorAll('[data-place-copyall]').forEach(function (b) {
        b.addEventListener('click', function () {
          var p = find(b.dataset.placeCopyall); if (!p) return;
          copyText([p.name, p.address, p.phone ? 'Phone: ' + p.phone : ''].filter(Boolean).join('\n'));
        });
      });
      el.querySelectorAll('[data-place-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          var p = find(b.dataset.placeEdit); if (!p) return;
          editingPlaceId = p.id;
          $('tv-place-name').value = p.name;
          $('tv-place-address').value = p.address;
          $('tv-place-phone').value = p.phone;
          $('tv-place-form-title').textContent = '编辑地点';
          $('tv-place-save').textContent = '保存修改';
          $('tv-place-cancel').style.display = '';
          $('tv-place-name').focus();
        });
      });
      el.querySelectorAll('[data-place-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          var p = find(b.dataset.placeDel);
          if (root.confirm && !root.confirm('删除地点“' + (p ? p.name : '') + '”？')) return;
          places = places.filter(function (x) { return x.id !== b.dataset.placeDel; });
          savePlaces(); renderPlaces();
        });
      });
    }
    function resetPlaceForm() {
      editingPlaceId = null;
      $('tv-place-name').value = ''; $('tv-place-address').value = ''; $('tv-place-phone').value = '';
      $('tv-place-form-title').textContent = '新增地点';
      $('tv-place-save').textContent = '保存地点';
      $('tv-place-cancel').style.display = 'none';
    }
    $('tv-place-save').addEventListener('click', function () {
      var name = $('tv-place-name').value.trim();
      var address = $('tv-place-address').value.trim();
      var phone = $('tv-place-phone').value.trim();
      if (!name && !address) { toast('至少填名称或地址'); return; }
      if (editingPlaceId) {
        places.forEach(function (p) {
          if (p.id === editingPlaceId) { p.name = name; p.address = address; p.phone = phone; }
        });
      } else {
        places.push({ id: uid(), name: name, address: address, phone: phone });
      }
      savePlaces(); renderPlaces(); resetPlaceForm(); toast('已保存地点');
    });
    $('tv-place-cancel').addEventListener('click', resetPlaceForm);
    renderPlaces();
  }

  root.TravelModule = { init: init };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TravelCore: TravelCore, TravelModule: root.TravelModule };
  }
})(typeof window !== 'undefined' ? window : globalThis);
