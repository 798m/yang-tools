/*
 * flashcards.js — 英语闪卡模块（印度生活百宝箱）
 * 帮不懂英语的用户学日常英语：翻卡学习 + 四选一小测验。纯原生 JS，无依赖。
 *
 * 对外接口：
 *   window.FlashcardsCore   = { shuffle(arr, seed?), quizOptions(cards, answer, seed?),
 *                               CARDS, CATEGORIES }
 *   window.FlashcardsModule = { init(el) }
 *
 * 卡片字段：{ id, cat, zh, en, pron, example_en, example_zh }
 *   pron 为中文谐音提示，只是帮开口的拐杖，不准确，仅供参考，以朗读为准。
 * localStorage 键：ilt_flash（{ status: { 卡片id: 'mastered' | 'unfamiliar' } }）
 * 类名沿用全站约定：.card .btn .chip .grid（.chip.active 为选中态）。
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;

  var CATEGORIES = [
    { key: 'greeting', label: '👋 问候' },
    { key: 'numbers', label: '🔢 数字' },
    { key: 'shopping', label: '🛒 购物' },
    { key: 'food', label: '🍱 餐饮' },
    { key: 'transport', label: '🚕 交通' },
    { key: 'time', label: '🕐 时间' },
    { key: 'body', label: '🏥 身体' }
  ];

  /* 84 张闪卡：7 类 × 12 张。谐音仅供参考，以朗读（en-IN）为准。 */
  var CARDS = [
    /* ---- 问候 greeting ---- */
    { cat: 'greeting', zh: '你好', en: 'Hello', pron: '哈喽', example_en: 'Hello, nice to meet you.', example_zh: '你好，很高兴认识你。' },
    { cat: 'greeting', zh: '早上好', en: 'Good morning', pron: '古德·莫宁', example_en: 'Good morning, sir.', example_zh: '早上好，先生。' },
    { cat: 'greeting', zh: '晚上好', en: 'Good evening', pron: '古德·伊夫宁', example_en: 'Good evening, madam.', example_zh: '晚上好，女士。' },
    { cat: 'greeting', zh: '谢谢', en: 'Thank you', pron: '三克油', example_en: 'Thank you very much.', example_zh: '非常感谢你。' },
    { cat: 'greeting', zh: '不好意思，打扰一下', en: 'Excuse me', pron: '伊克斯Q斯·米', example_en: 'Excuse me, where is the gate?', example_zh: '不好意思，大门在哪里？' },
    { cat: 'greeting', zh: '请', en: 'Please', pron: '普利斯', example_en: 'Water, please.', example_zh: '请给我水。' },
    { cat: 'greeting', zh: '是的', en: 'Yes', pron: '耶斯', example_en: 'Yes, I understand.', example_zh: '是的，我明白了。' },
    { cat: 'greeting', zh: '不是 / 不', en: 'No', pron: '诺', example_en: 'No, thank you.', example_zh: '不用了，谢谢。' },
    { cat: 'greeting', zh: '再见', en: 'Goodbye', pron: '古德拜', example_en: 'Goodbye, see you tomorrow.', example_zh: '再见，明天见。' },
    { cat: 'greeting', zh: '你好吗？', en: 'How are you?', pron: '好·阿·油', example_en: 'How are you today?', example_zh: '你今天好吗？' },
    { cat: 'greeting', zh: '我很好', en: 'I am fine', pron: '爱·安·法恩', example_en: 'I am fine, thank you.', example_zh: '我很好，谢谢。' },
    { cat: 'greeting', zh: '请慢一点说', en: 'Please speak slowly', pron: '普利斯·斯比克·斯洛利', example_en: 'Please speak slowly, I am learning English.', example_zh: '请慢一点说，我在学英语。' },

    /* ---- 数字 numbers ---- */
    { cat: 'numbers', zh: '一', en: 'One', pron: '万', example_en: 'One tea, please.', example_zh: '请给我一杯茶。' },
    { cat: 'numbers', zh: '二', en: 'Two', pron: '图', example_en: 'Two bottles of water.', example_zh: '两瓶水。' },
    { cat: 'numbers', zh: '三', en: 'Three', pron: '斯瑞', example_en: 'Three people are coming.', example_zh: '三个人要来。' },
    { cat: 'numbers', zh: '四', en: 'Four', pron: '佛', example_en: 'Four rupees only.', example_zh: '只要四卢比。' },
    { cat: 'numbers', zh: '五', en: 'Five', pron: '法伊夫', example_en: 'Five minutes, please wait.', example_zh: '五分钟，请等一下。' },
    { cat: 'numbers', zh: '十', en: 'Ten', pron: '腾', example_en: 'Ten rupees.', example_zh: '十卢比。' },
    { cat: 'numbers', zh: '二十', en: 'Twenty', pron: '团提', example_en: 'Twenty rupees for this.', example_zh: '这个二十卢比。' },
    { cat: 'numbers', zh: '五十', en: 'Fifty', pron: '菲夫提', example_en: 'Fifty rupees, okay?', example_zh: '五十卢比，可以吗？' },
    { cat: 'numbers', zh: '一百', en: 'One hundred', pron: '万·汉德瑞德', example_en: 'One hundred rupees.', example_zh: '一百卢比。' },
    { cat: 'numbers', zh: '一千', en: 'One thousand', pron: '万·骚曾德', example_en: 'One thousand rupees is too much.', example_zh: '一千卢比太多了。' },
    { cat: 'numbers', zh: '十万（印度计数）', en: 'One lakh', pron: '万·拉克', example_en: 'The bike is one lakh rupees.', example_zh: '这辆摩托车十万卢比。' },
    { cat: 'numbers', zh: '一千万（印度计数）', en: 'One crore', pron: '万·克若尔', example_en: 'The house is one crore rupees.', example_zh: '这栋房子一千万卢比。' },

    /* ---- 购物 shopping ---- */
    { cat: 'shopping', zh: '这个多少钱？', en: 'How much is this?', pron: '好·马池·伊斯·迪斯', example_en: 'How much is this shirt?', example_zh: '这件衬衫多少钱？' },
    { cat: 'shopping', zh: '太贵了', en: 'Too expensive', pron: '图·伊克斯潘西夫', example_en: 'Too expensive, I cannot buy it.', example_zh: '太贵了，我买不起。' },
    { cat: 'shopping', zh: '请便宜一点', en: 'Please make it cheaper', pron: '普利斯·梅克·伊特·奇珀', example_en: 'Please make it cheaper for me.', example_zh: '请给我便宜一点。' },
    { cat: 'shopping', zh: '我要这个', en: 'I want this one', pron: '爱·万特·迪斯·万', example_en: 'I want this one, please pack it.', example_zh: '我要这个，请包起来。' },
    { cat: 'shopping', zh: '我不要', en: 'I do not want it', pron: '爱·杜·诺特·万特·伊特', example_en: 'I do not want it, thank you.', example_zh: '我不要，谢谢。' },
    { cat: 'shopping', zh: '袋子', en: 'Bag', pron: '拜格', example_en: 'Please give me a bag.', example_zh: '请给我一个袋子。' },
    { cat: 'shopping', zh: '现金', en: 'Cash', pron: '凯什', example_en: 'I will pay in cash.', example_zh: '我付现金。' },
    { cat: 'shopping', zh: '我刷卡付', en: 'I will pay by card', pron: '爱·威尔·佩·拜·卡德', example_en: 'I will pay by card, is it okay?', example_zh: '我刷卡付，可以吗？' },
    { cat: 'shopping', zh: '请找我零钱', en: 'Please give me the change', pron: '普利斯·吉夫·米·得·陈志', example_en: 'Please give me the change, fifty rupees.', example_zh: '请找我零钱，五十卢比。' },
    { cat: 'shopping', zh: '打折', en: 'Discount', pron: '迪斯康特', example_en: 'Any discount for me?', example_zh: '能给我打折吗？' },
    { cat: 'shopping', zh: '有大一点的吗？', en: 'Do you have a bigger size?', pron: '杜·油·海夫·额·比格·赛斯', example_en: 'Do you have a bigger size of this?', example_zh: '这个有大一点的尺码吗？' },
    { cat: 'shopping', zh: '请给我收据', en: 'Please give me a receipt', pron: '普利斯·吉夫·米·额·瑞西特', example_en: 'Please give me a receipt for this.', example_zh: '请给我这个的收据。' },

    /* ---- 餐饮 food ---- */
    { cat: 'food', zh: '水', en: 'Water', pron: '沃特', example_en: 'Please give me some water.', example_zh: '请给我一些水。' },
    { cat: 'food', zh: '不要辣', en: 'Not spicy, please', pron: '诺特·斯拜西，普利斯', example_en: 'Not spicy, please. I cannot eat chili.', example_zh: '不要辣，我不能吃辣椒。' },
    { cat: 'food', zh: '少辣', en: 'Less spicy', pron: '莱斯·斯拜西', example_en: 'Less spicy, please.', example_zh: '请少放辣。' },
    { cat: 'food', zh: '素食', en: 'Vegetarian', pron: '维吉特瑞恩', example_en: 'Is this vegetarian food?', example_zh: '这是素食吗？' },
    { cat: 'food', zh: '鸡肉', en: 'Chicken', pron: '奇肯', example_en: 'Chicken with rice, please.', example_zh: '请给我鸡肉配米饭。' },
    { cat: 'food', zh: '米饭', en: 'Rice', pron: '赖斯', example_en: 'More rice, please.', example_zh: '请再给我一点米饭。' },
    { cat: 'food', zh: '茶', en: 'Tea', pron: '提', example_en: 'One tea without sugar.', example_zh: '一杯不加糖的茶。' },
    { cat: 'food', zh: '咖啡', en: 'Coffee', pron: '靠菲', example_en: 'Coffee, please.', example_zh: '请给我咖啡。' },
    { cat: 'food', zh: '菜单', en: 'Menu', pron: '梅纽', example_en: 'Please show me the menu.', example_zh: '请把菜单给我看。' },
    { cat: 'food', zh: '请结账', en: 'The bill, please', pron: '得·比尔，普利斯', example_en: 'The bill, please. We are leaving.', example_zh: '请结账，我们要走了。' },
    { cat: 'food', zh: '请打包带走', en: 'Please pack it for takeaway', pron: '普利斯·派克·伊特·佛·泰克额威', example_en: 'Please pack it for takeaway.', example_zh: '请打包带走。' },
    { cat: 'food', zh: '好吃', en: 'Delicious', pron: '迪利舍斯', example_en: 'This food is delicious.', example_zh: '这食物很好吃。' },

    /* ---- 交通 transport ---- */
    { cat: 'transport', zh: '出租车', en: 'Taxi', pron: '泰克西', example_en: 'Please call a taxi for me.', example_zh: '请帮我叫一辆出租车。' },
    { cat: 'transport', zh: '请去机场', en: 'To the airport, please', pron: '图·得·埃尔波特，普利斯', example_en: 'To the airport, please. I am in a hurry.', example_zh: '请去机场，我赶时间。' },
    { cat: 'transport', zh: '停在这里', en: 'Stop here', pron: '斯道普·希尔', example_en: 'Stop here, this is my hotel.', example_zh: '停在这里，这是我的酒店。' },
    { cat: 'transport', zh: '往左转', en: 'Turn left', pron: '特恩·莱夫特', example_en: 'Turn left at the gate.', example_zh: '在大门口往左转。' },
    { cat: 'transport', zh: '往右转', en: 'Turn right', pron: '特恩·赖特', example_en: 'Turn right after the bridge.', example_zh: '过桥后往右转。' },
    { cat: 'transport', zh: '直走', en: 'Go straight', pron: '勾·斯特瑞特', example_en: 'Go straight for two minutes.', example_zh: '直走两分钟。' },
    { cat: 'transport', zh: '车费多少钱？', en: 'How much is the fare?', pron: '好·马池·伊斯·得·费尔', example_en: 'How much is the fare to the station?', example_zh: '到车站车费多少钱？' },
    { cat: 'transport', zh: '太远了', en: 'It is too far', pron: '伊特·伊斯·图·法', example_en: 'It is too far to walk.', example_zh: '太远了，走不到。' },
    { cat: 'transport', zh: '火车站', en: 'Train station', pron: '特瑞恩·斯得申', example_en: 'Where is the train station?', example_zh: '火车站在哪里？' },
    { cat: 'transport', zh: '公交车', en: 'Bus', pron: '巴斯', example_en: 'Which bus goes to the city?', example_zh: '哪路公交车去市里？' },
    { cat: 'transport', zh: '请开慢一点', en: 'Please drive slowly', pron: '普利斯·拽夫·斯洛利', example_en: 'Please drive slowly, thank you.', example_zh: '请开慢一点，谢谢。' },
    { cat: 'transport', zh: '这是地址', en: 'This is the address', pron: '迪斯·伊斯·得·额拽斯', example_en: 'This is the address, please take me there.', example_zh: '这是地址，请带我去那里。' },

    /* ---- 时间 time ---- */
    { cat: 'time', zh: '今天', en: 'Today', pron: '图得', example_en: 'I am busy today.', example_zh: '我今天很忙。' },
    { cat: 'time', zh: '明天', en: 'Tomorrow', pron: '图毛若', example_en: 'See you tomorrow morning.', example_zh: '明天早上见。' },
    { cat: 'time', zh: '昨天', en: 'Yesterday', pron: '耶斯特得', example_en: 'I arrived yesterday.', example_zh: '我昨天到的。' },
    { cat: 'time', zh: '现在', en: 'Now', pron: '闹', example_en: 'We go now, okay?', example_zh: '我们现在走，好吗？' },
    { cat: 'time', zh: '早上 / 上午', en: 'Morning', pron: '莫宁', example_en: 'Work starts in the morning.', example_zh: '工作早上开始。' },
    { cat: 'time', zh: '夜里', en: 'Night', pron: '奈特', example_en: 'Good night, sleep well.', example_zh: '晚安，睡个好觉。' },
    { cat: 'time', zh: '一小时', en: 'One hour', pron: '万·奥尔', example_en: 'Wait for one hour, please.', example_zh: '请等一小时。' },
    { cat: 'time', zh: '现在几点？', en: 'What time is it?', pron: '沃特·泰姆·伊斯·伊特', example_en: 'What time is it now?', example_zh: '现在几点了？' },
    { cat: 'time', zh: '星期一', en: 'Monday', pron: '曼得', example_en: 'The meeting is on Monday.', example_zh: '会议在星期一。' },
    { cat: 'time', zh: '下周', en: 'Next week', pron: '奈克斯特·威克', example_en: 'I will come back next week.', example_zh: '我下周回来。' },
    { cat: 'time', zh: '马上', en: 'Right away', pron: '赖特·额威', example_en: 'I am coming right away.', example_zh: '我马上就来。' },
    { cat: 'time', zh: '请等一下', en: 'Please wait', pron: '普利斯·威特', example_en: 'Please wait here for me.', example_zh: '请在这里等我一下。' },

    /* ---- 身体 body ---- */
    { cat: 'body', zh: '我头疼', en: 'I have a headache', pron: '爱·海夫·额·海得克', example_en: 'I have a headache, I need rest.', example_zh: '我头疼，我需要休息。' },
    { cat: 'body', zh: '我发烧了', en: 'I have a fever', pron: '爱·海夫·额·菲沃', example_en: 'I have a fever since last night.', example_zh: '我从昨晚开始发烧。' },
    { cat: 'body', zh: '我肚子疼', en: 'I have a stomach ache', pron: '爱·海夫·额·斯达马克·艾克', example_en: 'I have a stomach ache after lunch.', example_zh: '午饭后我肚子疼。' },
    { cat: 'body', zh: '我咳嗽', en: 'I have a cough', pron: '爱·海夫·额·考夫', example_en: 'I have a cough, I need medicine.', example_zh: '我咳嗽，我需要药。' },
    { cat: 'body', zh: '医院', en: 'Hospital', pron: '好斯皮头', example_en: 'Please take me to a hospital.', example_zh: '请带我去医院。' },
    { cat: 'body', zh: '药', en: 'Medicine', pron: '梅迪森', example_en: 'I need medicine for fever.', example_zh: '我需要退烧药。' },
    { cat: 'body', zh: '医生', en: 'Doctor', pron: '道克特', example_en: 'I want to see a doctor.', example_zh: '我想看医生。' },
    { cat: 'body', zh: '这里疼', en: 'It hurts here', pron: '伊特·赫茨·希尔', example_en: 'It hurts here, please check.', example_zh: '这里疼，请检查一下。' },
    { cat: 'body', zh: '我对这个过敏', en: 'I am allergic to this', pron: '爱·安·额勒吉克·图·迪斯', example_en: 'I am allergic to this food.', example_zh: '我对这食物过敏。' },
    { cat: 'body', zh: '我眼睛疼', en: 'My eyes hurt', pron: '麦·爱斯·赫特', example_en: 'My eyes hurt from the dust.', example_zh: '灰尘弄得我眼睛疼。' },
    { cat: 'body', zh: '手', en: 'Hand', pron: '汉德', example_en: 'My hand is hurt.', example_zh: '我的手受伤了。' },
    { cat: 'body', zh: '脚', en: 'Foot', pron: '福特', example_en: 'My foot hurts when I walk.', example_zh: '我走路时脚疼。' }
  ];
  CARDS.forEach(function (c, i) { c.id = 'fc' + (i + 1); });

  /* ---------------- 核心纯函数 ---------------- */

  /* 种子随机数（mulberry32）；seed 可为数字或字符串，同种子结果可复现 */
  function makeRng(seed) {
    var s;
    if (typeof seed === 'number' && isFinite(seed)) {
      s = Math.floor(Math.abs(seed)) >>> 0;
    } else {
      var str = String(seed);
      s = 2166136261 >>> 0;
      for (var i = 0; i < str.length; i++) {
        s ^= str.charCodeAt(i);
        s = Math.imul(s, 16777619) >>> 0;
      }
    }
    if (s === 0) s = 0x9E3779B9;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleWith(arr, rand) {
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }

  /**
   * shuffle(arr, seed?) -> 洗牌后的新数组（不改原数组）。
   * 不传 seed 用 Math.random；传 seed（数字/字符串）结果可复现。非数组返回 []。
   */
  function shuffle(arr, seed) {
    if (!Array.isArray(arr)) return [];
    var rand = seed === undefined || seed === null ? Math.random : makeRng(seed);
    return shuffleWith(arr, rand);
  }

  function findAnswer(cards, answer) {
    if (typeof answer === 'number') {
      return answer >= 0 && answer < cards.length ? cards[answer] : null;
    }
    if (typeof answer === 'string') {
      for (var i = 0; i < cards.length; i++) {
        if (cards[i].en === answer || cards[i].zh === answer || cards[i].id === answer) {
          return cards[i];
        }
      }
      return null;
    }
    if (answer && typeof answer === 'object') {
      for (var j = 0; j < cards.length; j++) {
        if (cards[j] === answer) return cards[j];
        if (answer.id && cards[j].id === answer.id) return cards[j];
        if (answer.en && cards[j].en === answer.en) return cards[j];
      }
      return answer.en ? answer : null; /* 答案不在池中也可作题，干扰项从池里抽 */
    }
    return null;
  }

  /**
   * quizOptions(cards, answer, seed?) -> 四选一选项数组（卡片对象，含正确答案）。
   * answer 可为卡片对象、en/zh/id 字符串或下标。干扰项优先同分类、英文不重复，
   * 选项顺序已洗牌；池子不足 4 张时返回能凑到的全部；找不到答案返回 []。
   */
  function quizOptions(cards, answer, seed) {
    if (!Array.isArray(cards) || !cards.length) return [];
    var ans = findAnswer(cards, answer);
    if (!ans) return [];
    var rand = seed === undefined || seed === null ? Math.random : makeRng(seed);
    var seen = {};
    seen[String(ans.en).toLowerCase()] = true;
    var sameCat = [];
    var others = [];
    cards.forEach(function (c) {
      if (!c || !c.en) return;
      var k = String(c.en).toLowerCase();
      if (seen[k]) return;
      seen[k] = true;
      if (ans.cat && c.cat === ans.cat) sameCat.push(c);
      else others.push(c);
    });
    var distractors = shuffleWith(sameCat, rand).concat(shuffleWith(others, rand)).slice(0, 3);
    return shuffleWith([ans].concat(distractors), rand);
  }

  var FlashcardsCore = {
    shuffle: shuffle,
    quizOptions: quizOptions,
    CARDS: CARDS,
    CATEGORIES: CATEGORIES
  };
  root.FlashcardsCore = FlashcardsCore;

  /* ---------------- localStorage 安全读写 ---------------- */

  var LS_KEY = 'ilt_flash';

  function loadStatus() {
    try {
      var raw = root.localStorage && root.localStorage.getItem(LS_KEY);
      if (!raw) return {};
      var val = JSON.parse(raw);
      var status = val && typeof val === 'object' ? val.status : null;
      if (!status || typeof status !== 'object') return {};
      var clean = {};
      CARDS.forEach(function (c) {
        if (status[c.id] === 'mastered' || status[c.id] === 'unfamiliar') {
          clean[c.id] = status[c.id];
        }
      });
      return clean;
    } catch (e) {
      return {};
    }
  }

  function saveStatus(status) {
    try {
      if (root.localStorage) {
        root.localStorage.setItem(LS_KEY, JSON.stringify({ status: status }));
      }
    } catch (e) { /* 隐私模式等场景下静默失败，不影响学习 */ }
  }

  /* ---------------- 界面 ---------------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function catLabel(key) {
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].key === key) return CATEGORIES[i].label;
    }
    return key;
  }

  var STYLE_ID = 'ilt-flashcards-style';
  function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '.ilt-flash .fc-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}',
      '.ilt-flash .fc-card{cursor:pointer;text-align:center;min-height:210px;display:flex;flex-direction:column;justify-content:center;gap:8px;user-select:none;-webkit-user-select:none}',
      '.ilt-flash .fc-zh{font-size:34px;font-weight:800;line-height:1.3;word-break:break-word}',
      '.ilt-flash .fc-en{font-size:32px;font-weight:800;line-height:1.3;word-break:break-word}',
      '.ilt-flash .fc-pron{font-size:18px;opacity:.8}',
      '.ilt-flash .fc-example{font-size:16px;line-height:1.5}',
      '.ilt-flash .fc-hint{opacity:.65;font-size:13px}',
      '.ilt-flash .fc-badge{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;border:1px solid currentColor}',
      '.ilt-flash .fc-progress{height:10px;border-radius:5px;background:rgba(127,127,127,.25);overflow:hidden;margin:8px 0}',
      '.ilt-flash .fc-progress>i{display:block;height:100%;background:#0f766e;border-radius:5px;transition:width .2s ease}',
      '.ilt-flash .fc-options .btn{width:100%;text-align:left;font-size:17px;padding:14px 16px}',
      '.ilt-flash .fc-options .btn.fc-correct{border-color:#16a34a;background:rgba(22,163,74,.15);font-weight:700}',
      '.ilt-flash .fc-options .btn.fc-wrong{border-color:#dc2626;background:rgba(220,38,38,.12)}',
      '.ilt-flash .fc-feedback{font-size:17px;font-weight:700;margin:12px 0 4px}',
      '.ilt-flash .fc-feedback.ok{color:#16a34a}',
      '.ilt-flash .fc-feedback.bad{color:#dc2626}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function speak(text) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-IN';
      u.rate = 0.85;
      var voices = window.speechSynthesis.getVoices() || [];
      var voice = null;
      for (var i = 0; i < voices.length; i++) {
        var lang = (voices[i].lang || '').toLowerCase().replace('_', '-');
        if (lang === 'en-in') { voice = voices[i]; break; }
        if (!voice && lang.indexOf('en') === 0) voice = voices[i];
      }
      if (voice) u.voice = voice;
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) {
      return false;
    }
  }

  function init(el) {
    if (!el || el.dataset.iltInited) return;
    ensureStyle();

    var status = loadStatus();
    var state = {
      mode: 'learn',          /* learn | quiz */
      cat: 'all',
      onlyUnfamiliar: false,
      index: 0,
      flipped: false,
      quiz: { score: 0, total: 0, card: null, options: [], answered: false, pickedId: null }
    };

    el.innerHTML =
      '<div class="ilt-flash">' +
        '<div class="card">' +
          '<h2>🃏 英语闪卡</h2>' +
          '<p class="hint">点卡片翻面看英文。中文谐音只是帮你开口，<strong>仅供参考</strong>，发音以 🔊 朗读为准，多听多跟读。</p>' +
          '<div class="fc-row" data-role="modes">' +
            '<button type="button" class="chip active" data-mode="learn">📖 学习模式</button>' +
            '<button type="button" class="chip" data-mode="quiz">✏️ 小测验</button>' +
          '</div>' +
          '<div class="fc-row" data-role="cats"></div>' +
          '<div class="fc-row">' +
            '<button type="button" class="chip" data-act="toggle-unfamiliar">只看不熟</button>' +
            '<span class="hint" data-role="progress-text"></span>' +
            '<button type="button" class="btn small ghost" data-act="reset" style="margin-left:auto">清除进度</button>' +
          '</div>' +
          '<div class="fc-progress"><i data-role="progress-bar" style="width:0%"></i></div>' +
        '</div>' +
        '<div data-role="learn-panel"></div>' +
        '<div data-role="quiz-panel" style="display:none"></div>' +
      '</div>';

    function q(role) { return el.querySelector('[data-role="' + role + '"]'); }
    var catsEl = q('cats');
    var learnPanel = q('learn-panel');
    var quizPanel = q('quiz-panel');

    function filtered() {
      return CARDS.filter(function (c) {
        if (state.cat !== 'all' && c.cat !== state.cat) return false;
        if (state.onlyUnfamiliar && status[c.id] !== 'unfamiliar') return false;
        return true;
      });
    }

    function counts() {
      var mastered = 0, unfamiliar = 0;
      CARDS.forEach(function (c) {
        if (status[c.id] === 'mastered') mastered++;
        else if (status[c.id] === 'unfamiliar') unfamiliar++;
      });
      return { mastered: mastered, unfamiliar: unfamiliar, total: CARDS.length };
    }

    function renderCats() {
      var chips = [{ key: 'all', label: '全部' }].concat(CATEGORIES);
      catsEl.innerHTML = chips.map(function (c) {
        var n = c.key === 'all' ? CARDS.length
          : CARDS.filter(function (x) { return x.cat === c.key; }).length;
        return '<button type="button" class="chip' + (state.cat === c.key ? ' active' : '') +
          '" data-cat="' + esc(c.key) + '">' + esc(c.label) + ' ' + n + '</button>';
      }).join('');
      var toggle = el.querySelector('[data-act="toggle-unfamiliar"]');
      if (toggle) {
        toggle.classList.toggle('active', state.onlyUnfamiliar);
        toggle.textContent = '只看不熟（' + counts().unfamiliar + '）';
      }
    }

    function renderProgress() {
      var c = counts();
      q('progress-text').textContent =
        '已掌握 ' + c.mastered + ' / ' + c.total + ' · 不熟 ' + c.unfamiliar;
      q('progress-bar').style.width =
        (c.total ? Math.round(c.mastered / c.total * 100) : 0) + '%';
    }

    function statusBadge(card) {
      if (status[card.id] === 'mastered') return '<span class="fc-badge">✅ 已掌握</span>';
      if (status[card.id] === 'unfamiliar') return '<span class="fc-badge">📌 不熟</span>';
      return '<span class="fc-badge">还没标记</span>';
    }

    function renderLearn() {
      var list = filtered();
      if (!list.length) {
        learnPanel.innerHTML =
          '<div class="card" style="text-align:center">' +
            '<p class="big">' + (state.onlyUnfamiliar ? '🎉 这里没有不熟的卡了' : '没有卡片') + '</p>' +
            '<p class="hint">' + (state.onlyUnfamiliar
              ? '换个分类，或关掉「只看不熟」继续学新的。'
              : '换个分类试试。') + '</p>' +
          '</div>';
        return;
      }
      if (state.index >= list.length) state.index = list.length - 1;
      if (state.index < 0) state.index = 0;
      var card = list[state.index];

      var face;
      if (!state.flipped) {
        face =
          '<div><span class="fc-badge">' + esc(catLabel(card.cat)) + '</span> ' + statusBadge(card) + '</div>' +
          '<div class="fc-zh">' + esc(card.zh) + '</div>' +
          '<div class="fc-hint">👆 点卡片翻面，看英文怎么说</div>';
      } else {
        face =
          '<div><span class="fc-badge">' + esc(catLabel(card.cat)) + '</span> ' + statusBadge(card) + '</div>' +
          '<div class="fc-en">' + esc(card.en) + '</div>' +
          '<div class="fc-pron">谐音：' + esc(card.pron) + '（仅供参考）</div>' +
          '<div class="fc-example">' + esc(card.example_en) + '<br><span class="hint">' +
            esc(card.example_zh) + '</span></div>' +
          '<div class="fc-hint">中文：' + esc(card.zh) + ' · 点卡片翻回正面</div>';
      }

      learnPanel.innerHTML =
        '<div class="card fc-card" data-act="flip" tabindex="0" role="button" ' +
          'aria-label="闪卡：' + esc(card.zh) + '，点按翻面">' + face + '</div>' +
        '<div class="fc-row" style="justify-content:center">' +
          '<button type="button" class="btn" data-act="prev">⬅ 上一张</button>' +
          '<span class="hint">' + (state.index + 1) + ' / ' + list.length + '</span>' +
          '<button type="button" class="btn" data-act="next">下一张 ➡</button>' +
          '<button type="button" class="btn" data-act="random">🎲 随机</button>' +
        '</div>' +
        '<div class="fc-row" style="justify-content:center">' +
          '<button type="button" class="btn" data-act="speak">🔊 朗读英文</button>' +
          '<button type="button" class="btn" data-act="speak-example">🔊 朗读例句</button>' +
        '</div>' +
        '<div class="fc-row" style="justify-content:center">' +
          '<button type="button" class="btn primary" data-act="mark-mastered">✅ 已掌握</button>' +
          '<button type="button" class="btn danger" data-act="mark-unfamiliar">📌 还不熟</button>' +
        '</div>';
    }

    /* ---------- 小测验 ---------- */

    function quizPool() {
      var list = filtered();
      return list.length >= 4 ? list : CARDS;
    }

    function newQuestion() {
      var pool = quizPool();
      var card = pool[Math.floor(Math.random() * pool.length)];
      var guard = 0;
      while (pool.length > 1 && state.quiz.card && card.id === state.quiz.card.id && guard++ < 10) {
        card = pool[Math.floor(Math.random() * pool.length)];
      }
      state.quiz.card = card;
      state.quiz.options = quizOptions(CARDS, card);
      state.quiz.answered = false;
      state.quiz.pickedId = null;
      renderQuiz();
    }

    function renderQuiz() {
      var quiz = state.quiz;
      if (!quiz.card) { newQuestion(); return; }
      var card = quiz.card;
      var scoreLine = '得分 ' + quiz.score + ' / ' + quiz.total +
        (quiz.total ? '（答对率 ' + Math.round(quiz.score / quiz.total * 100) + '%）' : '');

      var optionsHtml = quiz.options.map(function (opt, i) {
        var cls = 'btn';
        var mark = '';
        if (quiz.answered && opt.id === card.id) { cls += ' fc-correct'; mark = ' ✅'; }
        else if (quiz.answered && opt.id === quiz.pickedId) { cls += ' fc-wrong'; mark = ' ❌'; }
        return '<button type="button" class="' + cls + '" data-act="quiz-pick" data-id="' +
          esc(opt.id) + '"' + (quiz.answered ? ' disabled' : '') + '>' +
          'ABCD'.charAt(i) + '. ' + esc(opt.en) + mark + '</button>';
      }).join('');

      var feedback = '';
      if (quiz.answered) {
        var right = quiz.pickedId === card.id;
        feedback =
          '<p class="fc-feedback ' + (right ? 'ok' : 'bad') + '">' +
            (right ? '🎉 答对了！' : '❌ 答错了，正确答案是 ' + esc(card.en)) + '</p>' +
          '<p class="fc-example">' + esc(card.zh) + ' = <strong>' + esc(card.en) + '</strong>' +
            '（谐音：' + esc(card.pron) + '，仅供参考）<br>' +
            esc(card.example_en) + '<br><span class="hint">' + esc(card.example_zh) + '</span></p>' +
          '<div class="fc-row">' +
            '<button type="button" class="btn" data-act="quiz-speak">🔊 朗读</button>' +
            '<button type="button" class="btn" data-act="quiz-mark-mastered">✅ 已掌握</button>' +
            '<button type="button" class="btn" data-act="quiz-mark-unfamiliar">📌 还不熟</button>' +
            '<button type="button" class="btn primary" data-act="quiz-next">下一题 ➡</button>' +
          '</div>';
      }

      quizPanel.innerHTML =
        '<div class="card">' +
          '<div class="fc-row" style="justify-content:space-between">' +
            '<strong>✏️ 选出正确的英文</strong><span class="hint">' + esc(scoreLine) + '</span>' +
          '</div>' +
          '<p class="hint">题目范围：' +
            (filtered().length >= 4
              ? esc(state.cat === 'all' ? '全部' : catLabel(state.cat)) +
                (state.onlyUnfamiliar ? ' · 只看不熟' : '')
              : '全部（当前筛选不足 4 张）') + '</p>' +
          '<div class="fc-zh" style="text-align:center;margin:14px 0">' + esc(card.zh) + '</div>' +
          '<div class="grid fc-options">' + optionsHtml + '</div>' +
          feedback +
          '<div class="fc-row">' +
            '<button type="button" class="btn small ghost" data-act="quiz-reset">重新计分</button>' +
          '</div>' +
        '</div>';
    }

    function renderAll() {
      renderCats();
      renderProgress();
      learnPanel.style.display = state.mode === 'learn' ? '' : 'none';
      quizPanel.style.display = state.mode === 'quiz' ? '' : 'none';
      var modeBtns = el.querySelectorAll('[data-mode]');
      for (var i = 0; i < modeBtns.length; i++) {
        modeBtns[i].classList.toggle('active',
          modeBtns[i].getAttribute('data-mode') === state.mode);
      }
      if (state.mode === 'learn') renderLearn();
      else renderQuiz();
    }

    function mark(card, value, advance) {
      if (!card) return;
      status[card.id] = value;
      saveStatus(status);
      if (advance) {
        var list = filtered();
        /* 只看不熟时标记已掌握会让当前卡离开列表，index 留在原位即是下一张 */
        if (!(state.onlyUnfamiliar && value === 'mastered') && list.length > 1) {
          state.index = (state.index + 1) % list.length;
        }
        state.flipped = false;
      }
      renderAll();
    }

    function toast(msg) {
      if (root.ILT && typeof root.ILT.toast === 'function') root.ILT.toast(msg);
    }

    el.addEventListener('click', function (ev) {
      var t = ev.target;
      var closest = function (sel) { return t.closest ? t.closest(sel) : null; };

      var modeBtn = closest('[data-mode]');
      if (modeBtn) {
        state.mode = modeBtn.getAttribute('data-mode');
        if (state.mode === 'quiz' && !state.quiz.card) { renderAll(); newQuestion(); return; }
        renderAll();
        return;
      }
      var catBtn = closest('[data-cat]');
      if (catBtn) {
        state.cat = catBtn.getAttribute('data-cat');
        state.index = 0;
        state.flipped = false;
        if (state.mode === 'quiz') { renderAll(); newQuestion(); return; }
        renderAll();
        return;
      }

      var btn = closest('[data-act]');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      var list = filtered();
      var card = list[state.index];

      switch (act) {
        case 'toggle-unfamiliar':
          state.onlyUnfamiliar = !state.onlyUnfamiliar;
          state.index = 0;
          state.flipped = false;
          if (state.mode === 'quiz') { renderAll(); newQuestion(); return; }
          renderAll();
          break;
        case 'reset':
          if (typeof window !== 'undefined' && window.confirm &&
              !window.confirm('确定清除全部闪卡进度（已掌握/不熟标记）吗？')) return;
          status = {};
          saveStatus(status);
          state.index = 0;
          state.flipped = false;
          renderAll();
          toast('闪卡进度已清除');
          break;
        case 'flip':
          /* 点卡片里的按钮不翻面（按钮各自处理） */
          if (closest('button')) return;
          state.flipped = !state.flipped;
          renderLearn();
          break;
        case 'prev':
          if (list.length) state.index = (state.index - 1 + list.length) % list.length;
          state.flipped = false;
          renderLearn();
          break;
        case 'next':
          if (list.length) state.index = (state.index + 1) % list.length;
          state.flipped = false;
          renderLearn();
          break;
        case 'random':
          if (list.length > 1) {
            var next = state.index;
            while (next === state.index) next = Math.floor(Math.random() * list.length);
            state.index = next;
          }
          state.flipped = false;
          renderLearn();
          break;
        case 'speak':
          if (card && !speak(card.en)) toast('此浏览器不支持朗读');
          break;
        case 'speak-example':
          if (card && !speak(card.example_en)) toast('此浏览器不支持朗读');
          break;
        case 'mark-mastered':
          mark(card, 'mastered', true);
          break;
        case 'mark-unfamiliar':
          mark(card, 'unfamiliar', true);
          break;
        case 'quiz-pick': {
          var quiz = state.quiz;
          if (quiz.answered || !quiz.card) return;
          quiz.answered = true;
          quiz.pickedId = btn.getAttribute('data-id');
          quiz.total += 1;
          if (quiz.pickedId === quiz.card.id) quiz.score += 1;
          renderQuiz();
          break;
        }
        case 'quiz-next':
          newQuestion();
          break;
        case 'quiz-reset':
          state.quiz.score = 0;
          state.quiz.total = 0;
          newQuestion();
          break;
        case 'quiz-speak':
          if (state.quiz.card && !speak(state.quiz.card.en)) toast('此浏览器不支持朗读');
          break;
        case 'quiz-mark-mastered':
          mark(state.quiz.card, 'mastered', false);
          break;
        case 'quiz-mark-unfamiliar':
          mark(state.quiz.card, 'unfamiliar', false);
          break;
      }
    });

    el.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var cardEl = ev.target.closest ? ev.target.closest('[data-act="flip"]') : null;
      if (cardEl && ev.target === cardEl) {
        ev.preventDefault();
        state.flipped = !state.flipped;
        renderLearn();
      }
    });

    renderAll();
    el.dataset.iltInited = '1';
  }

  root.FlashcardsModule = { init: init };

  /* Node 测试时可直接 require（浏览器中无 module，自动跳过） */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { FlashcardsCore: FlashcardsCore, FlashcardsModule: root.FlashcardsModule };
  }
})();
