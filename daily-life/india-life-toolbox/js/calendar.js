/*
 * calendar.js — 印度生活百宝箱：印度节日与时间模块（纯原生 JS，无依赖）
 *
 * 对外接口：
 *   window.CalendarCore   —— 纯逻辑核心，可在浏览器和 Node 中使用
 *     CalendarCore.daysUntil(dateStr[, todayStr])
 *       dateStr 为 'YYYY-MM-DD'，返回距今天数：今天 0、明天 1、昨天 -1。
 *       第二个参数可选（'YYYY-MM-DD' 或 Date），主要供测试固定“今天”。
 *     CalendarCore.convertTZ(date, fromTZ, toTZ)
 *       把 fromTZ 的墙上时间换算成 toTZ 的墙上时间，返回 'YYYY-MM-DD HH:mm'。
 *       date 可为 'YYYY-MM-DD HH:mm' / 'YYYY-MM-DDTHH:mm' 字符串（按 fromTZ 理解），
 *       也可为 Date 对象（按绝对时刻理解，直接格式化为 toTZ 时间）。
 *       时区可用 IANA 名或别名：'Asia/Kolkata'/'IST'/'印度'、'Asia/Shanghai'/'北京'、
 *       'UTC'、'Asia/Dubai'/'迪拜'、'Asia/Singapore'/'新加坡'。
 *       例：convertTZ('2026-06-01 12:00', 'Asia/Kolkata', 'Asia/Shanghai')
 *           === '2026-06-01 14:30'（印度比北京晚 2.5 小时）
 *       这五个时区均无夏令时，故用固定偏移换算，结果精确。
 *     CalendarCore.FESTIVALS     2026–2027 节日表（见下）
 *     CalendarCore.TIMEZONES     时区列表
 *     CalendarCore.TRAVEL_WORDS  火车/航班常用词小抄
 *     CalendarCore.nextFestival([todayStr])  下一个未过的节日（无则 null）
 *   window.CalendarModule —— 界面模块
 *     CalendarModule.init(el)  el 为 DOM 元素或 CSS 选择器字符串
 *
 * 节日日期说明：
 *   固定日期（共和国日 1/26、独立日 8/15、甘地诞辰 10/2、圣诞 12/25 等）每年不变；
 *   印度教节日按农历推算、伊斯兰节日取决于观月，表中为预计日期（estimated: true），
 *   可能前后差一天，一切以印度/古吉拉特邦政府官方公布和工厂放假通知为准。
 *   放假与否因邦、因工厂而异，表里只写一般情况，出行/办事前请再确认。
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 节日定义：习俗说明只写一份，2026/2027 两年共用                       */
  /* ------------------------------------------------------------------ */

  var DEFS = {
    newYear: {
      zh: '元旦', en: "New Year's Day", type: '公历新年',
      desc: '公历新年，城市里有跨年派对和烟花，年轻人互道 Happy New Year。',
      tips: '不是全国强制假期，部分邦/公司放假、部分照常上班；商场餐厅多正常营业，跨年夜打车贵且堵。'
    },
    uttarayan: {
      zh: '风筝节', en: 'Uttarayan / Makar Sankranti', type: '古吉拉特大节',
      desc: '古吉拉特一年最热闹的节日之一：全城上屋顶放风筝，喊“Kai Po Che!”，吃 undhiyu 蔬菜锅和 jalebi 甜点。太阳进入摩羯座，标志冬天转暖。通常在 1 月 14 日，个别年份为 15 日，次日叫 Vasi Uttarayan 还会再放一天。',
      tips: '古吉拉特邦通常放假，店铺多关门或缩短营业；风筝线（manja）锋利，骑车注意脖子/手，屋顶活动注意脚下和电线；提前备好吃的。'
    },
    republic: {
      zh: '共和国日', en: 'Republic Day', type: '全国假期',
      desc: '纪念 1950 年印度宪法生效，新德里有盛大阅兵游行，各地学校工厂升旗。',
      tips: '全国放假，政府机关、银行、学校关门；大城市安保严、部分道路管制，机场火车站安检更慢，提前出发。'
    },
    shivaratri: {
      zh: '湿婆之夜', en: 'Maha Shivaratri', type: '印度教节日',
      desc: '敬拜湿婆神的夜晚，信徒去湿婆庙献牛奶、守夜祈福，很多人整日斋戒。',
      tips: '部分邦放假，古吉拉特多为选休/部分放假；庙宇周边人多拥挤，素食餐厅更忙，肉蛋供应可能减少。'
    },
    holi: {
      zh: '洒红节', en: 'Holi', type: '印度教大节',
      desc: '色彩节：前一晚 Holika Dahan 点篝火，当天人们互相泼洒彩粉彩水（gulal），庆祝春天和善胜恶，街上全是颜色。',
      tips: '全国多放假，多数店铺关门、公共交通减少；穿不要的旧衣服、给皮肤头发抹油再出门，手机装防水袋；彩粉可能含化学成分，别揉眼睛；酒后闹事多，女生结伴出行更稳妥。'
    },
    eidFitr: {
      zh: '开斋节', en: 'Eid-ul-Fitr', type: '伊斯兰节日',
      desc: '斋月（Ramadan）结束的节日，穆斯林清晨集体礼拜、互道 Eid Mubarak，吃 biryani 和 sheer khurma 甜点，拜访亲友。日期取决于观月，预计日期可能差一天。',
      tips: '全国假期，穆斯林聚居区店铺关门、清真寺周边拥堵；斋月期间白天很多穆斯林餐厅不开门，开斋节后恢复；送祝福说 Eid Mubarak 即可。'
    },
    ramNavami: {
      zh: '罗摩诞辰', en: 'Ram Navami', type: '印度教节日',
      desc: '纪念罗摩神诞辰，庙里诵经游行，Ayodhya 等地最盛大。',
      tips: '全国假期，部分店铺关门；游行路段可能临时封路改道。'
    },
    mahavir: {
      zh: '大雄诞辰', en: 'Mahavir Jayanti', type: '耆那教节日',
      desc: '耆那教创始人大雄诞辰，耆那教徒游行、祈福、做慈善。古吉拉特耆那教徒很多。',
      tips: '全国假期；当天不少地方禁售肉蛋酒，素食餐厅排队，提前安排吃饭。'
    },
    goodFriday: {
      zh: '耶稣受难日', en: 'Good Friday', type: '基督教节日',
      desc: '基督教纪念耶稣受难的日子，教堂礼拜、守斋，随后周日是复活节。',
      tips: '全国假期，银行政府关门，商场餐厅多正常营业；基督徒多的小区教堂周边人多。'
    },
    gujaratDay: {
      zh: '古吉拉特邦日', en: 'Gujarat Day', type: '古吉拉特邦节',
      desc: '纪念 1960 年 5 月 1 日古吉拉特邦成立，各地有官方庆典和文化活动。',
      tips: '古吉拉特邦内放假（邦政府、银行、学校），外邦不放；部分店铺关门，出行提前确认。'
    },
    buddha: {
      zh: '佛陀诞辰', en: 'Buddha Purnima', type: '佛教节日',
      desc: '纪念佛陀诞生、成道与涅槃的满月日，佛教徒去寺庙献花点灯。',
      tips: '全国假期；部分地区当天禁酒，寺庙周边人多。'
    },
    eidZuha: {
      zh: '古尔邦节', en: 'Eid-ul-Zuha (Bakrid)', type: '伊斯兰节日',
      desc: '又称宰牲节，纪念易卜拉欣的牺牲精神，穆斯林礼拜、宰牲并把肉分给穷人和亲友。日期取决于观月，预计日期可能差一天。',
      tips: '全国假期，穆斯林区店铺关门、清真寺周边拥堵；肉市和相关街道可能有异味与管制，绕行即可。'
    },
    muharram: {
      zh: '穆哈兰姆', en: 'Muharram', type: '伊斯兰节日',
      desc: '伊斯兰新年首月，什叶派穆斯林举行哀悼游行纪念侯赛因，气氛肃穆。日期取决于观月，预计日期可能差一天。',
      tips: '全国假期；游行路段封路、安保加强，避开游行队伍，不要拍照起哄。'
    },
    independence: {
      zh: '独立日', en: 'Independence Day', type: '全国假期',
      desc: '纪念 1947 年 8 月 15 日印度独立，总理在德里红堡升旗演讲，各地升旗、放风筝、穿三色服装。',
      tips: '全国放假，政府银行学校关门；大城市安保严、道路管制，机场车站提前到；当天多地禁酒。'
    },
    milad: {
      zh: '圣纪节', en: 'Milad-un-Nabi', type: '伊斯兰节日',
      desc: '纪念先知穆罕默德诞辰，穆斯林游行、诵经、施舍。日期取决于观月，预计日期可能差一天。',
      tips: '全国假期，穆斯林区店铺关门、游行路段拥堵，提前规划路线。'
    },
    rakhi: {
      zh: '兄妹节', en: 'Raksha Bandhan', type: '印度教节日',
      desc: '姐妹给兄弟手腕系上 rakhi 手绳祈求平安，兄弟回赠礼物和保护承诺，家人团聚吃甜点。',
      tips: '多为选休、部分邦放假；甜点店和礼品店爆满，快递和打车涨价，提前订。'
    },
    janmashtami: {
      zh: '黑天诞辰', en: 'Janmashtami', type: '印度教大节',
      desc: '纪念克里希纳神（黑天）诞辰，午夜庆生、斋戒，Dwarka（古吉拉特）和 Mathura 最盛大，还有叠人塔打陶罐（dahi handi）活动。',
      tips: '全国假期，古吉拉特尤其热闹；庙宇周边极拥挤、道路管制，素食为主、肉蛋酒供应减少；去 Dwarka 的火车票要早订。'
    },
    ganesh: {
      zh: '象头神节', en: 'Ganesh Chaturthi', type: '印度教节日',
      desc: '迎请象头神伽内什到家中/社区供奉约十天，最后送神像入水（visarjan），马哈拉施特拉邦（孟买、浦那）最盛大，古吉拉特也有庆祝。',
      tips: '部分邦放假；送神游行当天道路大面积拥堵封路，鼓声鞭炮到深夜，耳塞备好；出行避开游行路线。'
    },
    gandhi: {
      zh: '甘地诞辰', en: 'Gandhi Jayanti', type: '全国假期',
      desc: '纪念圣雄甘地诞辰（10 月 2 日），也是国际非暴力日，各地纪念活动、清洁运动。',
      tips: '全国放假，政府银行学校关门；全国禁酒日，酒类店铺关门；商场餐厅多正常营业。'
    },
    navratri: {
      zh: '九夜节', en: 'Navratri', type: '古吉拉特大节',
      desc: '连续九夜敬拜女神杜尔迦。古吉拉特是 Garba 圆圈舞的主场：每晚男女老少穿传统服装围圈跳舞到深夜，Surat、Ahmedabad、Vadodara 都有大型 garba 场。',
      tips: '一般不全程放假（最后几天部分放假），但夜里活动多、白天犯困是常态；garba 场地周边堵车、打车难，门票提前买；穿舒服的鞋，尊重场内规矩（多为素食、禁酒）。'
    },
    dussehra: {
      zh: '十胜节', en: 'Dussehra (Vijayadashami)', type: '印度教大节',
      desc: '九夜节次日，庆祝善胜恶：北方焚烧罗波那巨像、演罗摩故事，古吉拉特吃 fafda-jalebi，很多人这天买车买房图吉利。',
      tips: '全国假期，店铺多关门或半天；焚像场地人山人海、烟火灰烬，注意安全和呼吸道；车市商场促销多但也最挤。'
    },
    diwali: {
      zh: '排灯节', en: 'Diwali (Deepavali)', type: '印度最大节日',
      desc: '光明节，印度最重要的节日：家家点油灯（diya）、放烟花、拜拉克什米女神求财富，互赠甜点干果。前后连着 Dhanteras（买金买器皿）、Kali Chaudash、排灯节、古吉拉特新年、Bhai Bij（兄妹日），实际是一整周的节。',
      tips: '全国假期且常连休多天，工厂商店大面积关门、工人返乡，提前囤粮囤水；火车机票一票难求、价格翻倍，早订；烟花噪音和空气污染严重，关窗戴口罩；给本地同事/邻居送盒甜点说 Happy Diwali 很受欢迎。'
    },
    gujaratiNewYear: {
      zh: '古吉拉特新年', en: 'Bestu Varas (Gujarati New Year)', type: '古吉拉特大节',
      desc: '排灯节次日（个别年份隔一天）是古吉拉特历新年，互道“Saal Mubarak”，拜访亲友、去庙里看 Annakut 供品山，商家开新账本。',
      tips: '古吉拉特邦放假，本地店铺工厂多关门数日、许多人回老家，办事采购提前；给同事发一句 Saal Mubarak 即可。'
    },
    guruNanak: {
      zh: '锡克教祖诞辰', en: 'Guru Nanak Jayanti', type: '锡克教节日',
      desc: '纪念锡克教创始人那纳克诞辰，谒师所（gurudwara）诵经游行、免费供餐（langar）。',
      tips: '全国假期；谒师所周边人多，进去要脱鞋包头巾，免费餐可吃但别浪费。'
    },
    christmas: {
      zh: '圣诞节', en: 'Christmas', type: '全国假期',
      desc: '基督教节日，商场酒店有圣诞树和装饰，果阿、喀拉拉和东北部最热闹，城市里年轻人聚会互赠礼物。',
      tips: '全国假期，政府银行学校关门，商场餐厅正常营业且人多；圣诞到元旦是旅游旺季，机票酒店提前订。'
    }
  };

  /*
   * 节日日期表：[日期, 定义键, 是否预计, 结束日期(多日节日)]
   * 2026 年按印度中央政府 2026 假期表，2027 年按中央政府 2027 假期表核对；
   * 伊斯兰节日与个别农历节日为预计日期（观月/历法推算），以官方公布为准。
   */
  var ENTRIES = [
    /* ---- 2026 ---- */
    ['2026-01-01', 'newYear', false],
    ['2026-01-14', 'uttarayan', false],
    ['2026-01-26', 'republic', false],
    ['2026-02-15', 'shivaratri', false],
    ['2026-03-04', 'holi', false],
    ['2026-03-21', 'eidFitr', true],
    ['2026-03-26', 'ramNavami', false],
    ['2026-03-31', 'mahavir', false],
    ['2026-04-03', 'goodFriday', false],
    ['2026-05-01', 'gujaratDay', false],
    ['2026-05-01', 'buddha', false],
    ['2026-05-27', 'eidZuha', true],
    ['2026-06-26', 'muharram', true],
    ['2026-08-15', 'independence', false],
    ['2026-08-26', 'milad', true],
    ['2026-08-28', 'rakhi', false],
    ['2026-09-04', 'janmashtami', false],
    ['2026-09-14', 'ganesh', false],
    ['2026-10-02', 'gandhi', false],
    ['2026-10-11', 'navratri', false, '2026-10-19'],
    ['2026-10-20', 'dussehra', false],
    ['2026-11-08', 'diwali', false],
    ['2026-11-10', 'gujaratiNewYear', false],
    ['2026-11-24', 'guruNanak', false],
    ['2026-12-25', 'christmas', false],
    /* ---- 2027 ---- */
    ['2027-01-01', 'newYear', false],
    ['2027-01-15', 'uttarayan', false],
    ['2027-01-26', 'republic', false],
    ['2027-03-06', 'shivaratri', false],
    ['2027-03-10', 'eidFitr', true],
    ['2027-03-23', 'holi', false],
    ['2027-03-26', 'goodFriday', false],
    ['2027-04-15', 'ramNavami', false],
    ['2027-04-19', 'mahavir', false],
    ['2027-05-01', 'gujaratDay', false],
    ['2027-05-17', 'eidZuha', true],
    ['2027-05-20', 'buddha', false],
    ['2027-06-16', 'muharram', true],
    ['2027-08-15', 'independence', false],
    ['2027-08-15', 'milad', true],
    ['2027-08-17', 'rakhi', false],
    ['2027-08-25', 'janmashtami', false],
    ['2027-09-04', 'ganesh', false],
    ['2027-09-30', 'navratri', false, '2027-10-08'],
    ['2027-10-02', 'gandhi', false],
    ['2027-10-09', 'dussehra', false],
    ['2027-10-29', 'diwali', false],
    ['2027-10-30', 'gujaratiNewYear', false],
    ['2027-11-14', 'guruNanak', true],
    ['2027-12-25', 'christmas', false]
  ];

  var FESTIVALS = ENTRIES.map(function (e) {
    var d = DEFS[e[1]];
    return {
      date: e[0],
      endDate: e[3] || null,
      year: Number(e[0].slice(0, 4)),
      key: e[1],
      nameZh: d.zh,
      nameEn: d.en,
      type: d.type,
      estimated: !!e[2],
      desc: d.desc,
      tips: d.tips
    };
  }).sort(function (a, b) {
    return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0);
  });

  /* ------------------------------------------------------------------ */
  /* 时区                                                                */
  /* ------------------------------------------------------------------ */

  /* 五个时区均无夏令时，固定偏移（分钟，东为正）即精确值。 */
  var TIMEZONES = [
    { id: 'Asia/Kolkata', label: '印度 IST', offsetMinutes: 330, offsetLabel: 'UTC+5:30' },
    { id: 'Asia/Shanghai', label: '北京', offsetMinutes: 480, offsetLabel: 'UTC+8' },
    { id: 'UTC', label: 'UTC 世界时', offsetMinutes: 0, offsetLabel: 'UTC±0' },
    { id: 'Asia/Dubai', label: '迪拜', offsetMinutes: 240, offsetLabel: 'UTC+4' },
    { id: 'Asia/Singapore', label: '新加坡', offsetMinutes: 480, offsetLabel: 'UTC+8' }
  ];

  var TZ_ALIASES = {
    'asia/kolkata': 'Asia/Kolkata', 'asia/calcutta': 'Asia/Kolkata',
    'ist': 'Asia/Kolkata', 'india': 'Asia/Kolkata', '印度': 'Asia/Kolkata',
    'asia/shanghai': 'Asia/Shanghai', 'beijing': 'Asia/Shanghai',
    'china': 'Asia/Shanghai', '北京': 'Asia/Shanghai', '中国': 'Asia/Shanghai',
    'utc': 'UTC', 'gmt': 'UTC',
    'asia/dubai': 'Asia/Dubai', 'dubai': 'Asia/Dubai', '迪拜': 'Asia/Dubai',
    'asia/singapore': 'Asia/Singapore', 'singapore': 'Asia/Singapore',
    '新加坡': 'Asia/Singapore'
  };

  function resolveTZ(tz) {
    var key = String(tz == null ? '' : tz).trim().toLowerCase();
    var id = TZ_ALIASES[key];
    if (!id) return null;
    for (var i = 0; i < TIMEZONES.length; i++) {
      if (TIMEZONES[i].id === id) return TIMEZONES[i];
    }
    return null;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* 把 UTC 毫秒数格式化为某偏移下的墙上时间 'YYYY-MM-DD HH:mm[:ss]'。 */
  function formatWall(utcMs, offsetMinutes) {
    var d = new Date(utcMs + offsetMinutes * 60000);
    var s = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' +
      pad2(d.getUTCDate()) + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
    if (d.getUTCSeconds()) s += ':' + pad2(d.getUTCSeconds());
    return s;
  }

  /**
   * 时区换算：convertTZ(date, fromTZ, toTZ) -> 'YYYY-MM-DD HH:mm'
   * 字符串按 fromTZ 墙上时间理解；Date 按绝对时刻理解（此时 fromTZ 不参与计算，
   * 结果为该时刻在 toTZ 的墙上时间）。未知时区/无法解析的时间抛错。
   */
  function convertTZ(date, fromTZ, toTZ) {
    var from = resolveTZ(fromTZ);
    var to = resolveTZ(toTZ);
    if (!from) throw new RangeError('未知时区：' + fromTZ);
    if (!to) throw new RangeError('未知时区：' + toTZ);

    var utcMs;
    if (date instanceof Date) {
      utcMs = date.getTime();
      if (!isFinite(utcMs)) throw new TypeError('无效的 Date 对象');
    } else {
      var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/
        .exec(String(date == null ? '' : date).trim());
      if (!m) {
        throw new TypeError('时间格式应为 YYYY-MM-DD HH:mm，收到：' + date);
      }
      var y = +m[1], mo = +m[2], da = +m[3], h = +m[4], mi = +m[5], se = +(m[6] || 0);
      if (mo < 1 || mo > 12 || da < 1 || da > 31 || h > 23 || mi > 59 || se > 59) {
        throw new RangeError('时间数值超出范围：' + date);
      }
      utcMs = Date.UTC(y, mo - 1, da, h, mi, se);
      // 回读校验，挡住 2 月 30 日这类会被自动进位的日期
      var back = new Date(utcMs);
      if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 ||
          back.getUTCDate() !== da) {
        throw new RangeError('日期不存在：' + date);
      }
      utcMs -= from.offsetMinutes * 60000;
    }
    return formatWall(utcMs, to.offsetMinutes);
  }

  /* ------------------------------------------------------------------ */
  /* 距今天数                                                            */
  /* ------------------------------------------------------------------ */

  function parseDateOnly(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr == null ? '' : dateStr).trim());
    if (!m) throw new TypeError('日期格式应为 YYYY-MM-DD，收到：' + dateStr);
    var y = +m[1], mo = +m[2], da = +m[3];
    var ms = Date.UTC(y, mo - 1, da);
    var back = new Date(ms);
    if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 ||
        back.getUTCDate() !== da) {
      throw new RangeError('日期不存在：' + dateStr);
    }
    return ms;
  }

  function todayMs(today) {
    if (today == null) {
      var now = new Date();
      return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    }
    if (today instanceof Date) {
      return Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    }
    return parseDateOnly(today);
  }

  /** 距今天数：今天 0、明天 1、昨天 -1。用 UTC 午夜做差，不受本地时区/夏令时影响。 */
  function daysUntil(dateStr, today) {
    return Math.round((parseDateOnly(dateStr) - todayMs(today)) / 86400000);
  }

  /** 下一个未过的节日（多日节日进行中也算）；today 可选，同 daysUntil。 */
  function nextFestival(today) {
    var t = todayMs(today);
    for (var i = 0; i < FESTIVALS.length; i++) {
      var f = FESTIVALS[i];
      if (parseDateOnly(f.endDate || f.date) >= t) return f;
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* 火车 / 航班常用词小抄                                                */
  /* ------------------------------------------------------------------ */

  var TRAVEL_WORDS = [
    /* 火车 */
    { group: 'train', zh: '站台 / 月台', en: 'platform', note: '如 platform 3 = 3 号站台，印度车站常临时改站台，听广播看大屏' },
    { group: 'train', zh: '车厢', en: 'coach', note: '如 coach S5、B2，车厢号印在车身和票上' },
    { group: 'train', zh: '铺位', en: 'berth', note: 'lower / middle / upper berth = 下/中/上铺，side berth = 侧铺' },
    { group: 'train', zh: '座位号', en: 'seat number', note: '票上 Seat/Berth 一栏' },
    { group: 'train', zh: '订票查询号', en: 'PNR', note: '10 位数字，查票状态、退票都用它，短信和票面都有' },
    { group: 'train', zh: '候补名单', en: 'waiting list (WL)', note: '如 WL 25 = 候补第 25 位；开车前出 chart 时才知道转正没有' },
    { group: 'train', zh: '半确认（两人共铺）', en: 'RAC', note: 'Reservation Against Cancellation，能上车但可能两人共一个铺' },
    { group: 'train', zh: '已确认有位', en: 'confirmed (CNF)', note: 'CNF 后跟车厢铺位号，如 CNF/S5/32' },
    { group: 'train', zh: '最终名单已出', en: 'chart prepared', note: '开车前数小时出最终名单，此时候补状态才定下来' },
    { group: 'train', zh: '出发 / 到达', en: 'departure / arrival', note: '大屏上 DEP / ARR' },
    { group: 'train', zh: '晚点', en: 'delayed / running late', note: '如 train is running late by 2 hours = 晚点 2 小时' },
    { group: 'train', zh: '取消（车次）', en: 'cancelled', note: '大屏显示 Cancelled 就别等了，去窗口退票改签' },
    { group: 'train', zh: '售票窗口', en: 'ticket counter / booking office', note: '退票改签也在窗口，带护照和 PNR' },
    { group: 'train', zh: '问询处', en: 'enquiry counter', note: '问站台、晚点找这里' },
    { group: 'train', zh: '人行天桥', en: 'foot over bridge (FOB)', note: '换站台走天桥，别横穿铁轨' },
    { group: 'train', zh: '普通车厢（无预订）', en: 'general compartment', note: '最便宜也最挤，上车抢座' },
    { group: 'train', zh: '卧铺车厢（无空调）', en: 'sleeper class (SL)', note: '三层铺，有风扇没空调' },
    { group: 'train', zh: '空调车厢', en: 'AC coach (3A / 2A / 1A)', note: '3A 三层空调卧铺最常用，2A 两层，1A 包厢' },
    { group: 'train', zh: '餐车', en: 'pantry car', note: '也可点 e-catering 送餐到座位' },
    { group: 'train', zh: '查票员', en: 'TTE (ticket examiner)', note: '查票、补票、调铺位都找他' },
    { group: 'train', zh: '行李寄存', en: 'cloak room', note: '大站有，按件收费，要出示车票' },
    { group: 'train', zh: '候车休息室', en: 'retiring room / waiting room', note: 'retiring room 可按小时订房休息' },
    { group: 'train', zh: '火车站', en: 'railway station', note: '如 Surat railway station；junction = 大枢纽站' },
    { group: 'train', zh: '这趟车去……吗？', en: 'Does this train go to ...?', note: '上车前把地名指给工作人员看最稳妥' },
    /* 航班 */
    { group: 'flight', zh: '航站楼', en: 'terminal', note: '如 Terminal 1 / T1，先确认再去机场' },
    { group: 'flight', zh: '值机柜台', en: 'check-in counter', note: '国际航班提前 3 小时、国内提前 2 小时到' },
    { group: 'flight', zh: '登机牌', en: 'boarding pass', note: '上面有登机口 gate 和座位 seat' },
    { group: 'flight', zh: '登机口', en: 'gate', note: '如 gate 12，登机口会变，盯大屏' },
    { group: 'flight', zh: '登机', en: 'boarding', note: '大屏显示 Boarding 就可以排队了' },
    { group: 'flight', zh: '最后登机通知', en: 'final call', note: '听到 final call 说明马上关舱门，赶紧跑' },
    { group: 'flight', zh: '安检', en: 'security check', note: '印度机场安检严，液体、充电宝按规定放' },
    { group: 'flight', zh: '随身行李', en: 'hand baggage / cabin baggage', note: '一般限 7kg 一件' },
    { group: 'flight', zh: '托运行李', en: 'checked baggage', note: '行李牌收好，丢行李靠它找' },
    { group: 'flight', zh: '超重行李', en: 'excess baggage', note: '超重按公斤收费，提前网上买额度更便宜' },
    { group: 'flight', zh: '行李提取', en: 'baggage claim', note: '看大屏找自己航班号对应的传送带 belt' },
    { group: 'flight', zh: '传送带', en: 'conveyor belt', note: '如 belt 4 = 4 号转盘' },
    { group: 'flight', zh: '靠窗 / 靠过道座位', en: 'window seat / aisle seat', note: '值机时说 I prefer a window seat' },
    { group: 'flight', zh: '中转 / 转机', en: 'transit / connecting flight', note: '问清行李是否直挂 through check-in' },
    { group: 'flight', zh: '入境检查', en: 'immigration', note: '护照、签证、入境卡备好' },
    { group: 'flight', zh: '海关', en: 'customs', note: '无申报走 green channel 绿色通道' },
    { group: 'flight', zh: '航班号', en: 'flight number', note: '如 AI-123、6E-456，查大屏认准它' },
    { group: 'flight', zh: '航空公司', en: 'airline', note: '印度常见 IndiGo（6E）、Air India（AI）、Akasa（QP）' },
    { group: 'flight', zh: '晚点 / 取消', en: 'delayed / cancelled', note: '大屏和短信都会通知，取消可免费改签或退票' },
    { group: 'flight', zh: '退票 / 改签', en: 'refund / reschedule', note: '柜台说 I want to reschedule my flight' },
    { group: 'flight', zh: '登机口在哪？', en: 'Where is gate ...?', note: '把登机牌递给工作人员指一下最快' }
  ];

  var CalendarCore = {
    FESTIVALS: FESTIVALS,
    TIMEZONES: TIMEZONES,
    TRAVEL_WORDS: TRAVEL_WORDS,
    daysUntil: daysUntil,
    convertTZ: convertTZ,
    resolveTZ: resolveTZ,
    nextFestival: nextFestival
  };

  /* ------------------------------------------------------------------ */
  /* 界面                                                                */
  /* ------------------------------------------------------------------ */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function weekdayOf(dateStr) {
    return WEEKDAYS[new Date(parseDateOnly(dateStr)).getUTCDay()];
  }

  function daysLabel(f) {
    var start = daysUntil(f.date);
    var end = f.endDate ? daysUntil(f.endDate) : start;
    if (start > 0) return '还有 ' + start + ' 天';
    if (end >= 0) return f.endDate ? '进行中（到 ' + f.endDate.slice(5) + '）' : '就是今天';
    return (-end) + ' 天前';
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { /* 复制失败时用户仍可长按选中文字 */ }
  }

  function init(el) {
    if (typeof document === 'undefined') return;
    var root = typeof el === 'string' ? document.querySelector(el) : el;
    if (!root || root.dataset.iltInited) return;

    var state = { year: 'all', upcomingOnly: true, wordGroup: 'all', wordQuery: '' };

    var next = nextFestival();
    var nextHtml = next
      ? '<p>下一个节日：<strong>' + esc(next.nameZh) + ' ' + esc(next.nameEn) + '</strong> · ' +
        esc(next.date) + '（' + weekdayOf(next.date) + '）· <strong>' + daysLabel(next) + '</strong>' +
        (next.estimated ? ' · 日期为预计' : '') + '</p>'
      : '<p>本表节日已全部过去，请等新一年的节日表。</p>';

    root.innerHTML =
      '<div class="card"><h2>📅 印度节日与时间</h2>' + nextHtml +
        '<p class="hint">日期以印度/古吉拉特邦政府官方公布和工厂放假通知为准；标“预计”的为农历/观月推算，可能差一天。' +
        '放假、店铺关门因邦和工厂而异，出行办事前请再确认。</p></div>' +

      '<div class="card"><h3>🎉 2026–2027 节日表</h3>' +
        '<div class="cal-year-chips">' +
          '<button type="button" class="chip" data-year="all">全部年份</button>' +
          '<button type="button" class="chip" data-year="2026">2026 年</button>' +
          '<button type="button" class="chip" data-year="2027">2027 年</button>' +
          '<button type="button" class="chip" data-toggle="upcoming">只看今后</button>' +
        '</div>' +
        '<p class="hint cal-count"></p>' +
        '<div class="grid cal-festivals"></div>' +
      '</div>' +

      '<div class="card"><h3>🕐 时区转换</h3>' +
        '<p class="hint">印度 IST = UTC+5:30，比北京晚 2.5 小时、比迪拜早 1.5 小时、比新加坡晚 2.5 小时。' +
        '输入一个时间并选它所在的时区，下面显示各地对应时间。</p>' +
        '<label>输入时间<input type="datetime-local" class="cal-tz-input"></label>' +
        '<label>这个时间是哪个时区的？<select class="cal-tz-from">' +
          TIMEZONES.map(function (tz) {
            return '<option value="' + tz.id + '">' + esc(tz.label) +
              '（' + tz.offsetLabel + '）</option>';
          }).join('') +
        '</select></label>' +
        '<button type="button" class="btn cal-tz-now">用现在的时间（印度）</button>' +
        '<div class="grid cal-tz-results" style="margin-top:12px"></div>' +
      '</div>' +

      '<div class="card"><h3>🚆✈️ 火车 / 航班常用词小抄</h3>' +
        '<p class="hint">点任意一张卡片复制英文，递给工作人员看或自己照着念。</p>' +
        '<input type="search" class="cal-word-search" placeholder="搜中文或英文，如 站台 / platform / PNR">' +
        '<div class="cal-word-chips">' +
          '<button type="button" class="chip" data-group="all">全部</button>' +
          '<button type="button" class="chip" data-group="train">🚆 火车</button>' +
          '<button type="button" class="chip" data-group="flight">✈️ 航班</button>' +
        '</div>' +
        '<div class="grid cal-words"></div>' +
      '</div>';

    var festEl = root.querySelector('.cal-festivals');
    var countEl = root.querySelector('.cal-count');
    var wordsEl = root.querySelector('.cal-words');

    function renderFestivals() {
      Array.prototype.forEach.call(root.querySelectorAll('[data-year]'), function (b) {
        b.classList.toggle('active', b.getAttribute('data-year') === state.year);
      });
      root.querySelector('[data-toggle="upcoming"]')
        .classList.toggle('active', state.upcomingOnly);

      var list = FESTIVALS.filter(function (f) {
        if (state.year !== 'all' && f.year !== Number(state.year)) return false;
        if (state.upcomingOnly && daysUntil(f.endDate || f.date) < 0) return false;
        return true;
      });
      countEl.textContent = '共 ' + list.length + ' 个节日' +
        (state.upcomingOnly ? '（只显示今天及以后，点“只看今后”可取消）' : '');
      festEl.innerHTML = list.length ? list.map(function (f) {
        var past = daysUntil(f.endDate || f.date) < 0;
        return '<article class="card" style="margin:0' + (past ? ';opacity:.55' : '') + '">' +
          '<h3 style="margin:0 0 4px">' + esc(f.nameZh) +
            ' <span class="hint">' + esc(f.nameEn) + '</span></h3>' +
          '<p style="margin:4px 0"><strong>' + esc(f.date) +
            (f.endDate ? ' ～ ' + esc(f.endDate.slice(5)) : '') + '</strong>（' +
            weekdayOf(f.date) + '）· <strong>' + daysLabel(f) + '</strong></p>' +
          '<p style="margin:4px 0"><span class="chip">' + esc(f.type) + '</span>' +
            (f.estimated ? '<span class="chip">预计日期</span>' : '') + '</p>' +
          '<p style="margin:6px 0">' + esc(f.desc) + '</p>' +
          '<p class="hint" style="margin:6px 0">⚠️ ' + esc(f.tips) + '</p>' +
        '</article>';
      }).join('') : '<p class="hint">没有符合条件的节日，换个筛选试试。</p>';
    }

    Array.prototype.forEach.call(root.querySelectorAll('[data-year]'), function (b) {
      b.addEventListener('click', function () {
        state.year = b.getAttribute('data-year');
        renderFestivals();
      });
    });
    root.querySelector('[data-toggle="upcoming"]').addEventListener('click', function () {
      state.upcomingOnly = !state.upcomingOnly;
      renderFestivals();
    });

    /* ---- 时区转换 ---- */
    var tzInput = root.querySelector('.cal-tz-input');
    var tzFrom = root.querySelector('.cal-tz-from');
    var tzResults = root.querySelector('.cal-tz-results');

    function setNowIST() {
      tzFrom.value = 'Asia/Kolkata';
      tzInput.value = convertTZ(new Date(), 'UTC', 'Asia/Kolkata').replace(' ', 'T');
      renderTZ();
    }
    function renderTZ() {
      if (!tzInput.value) { tzResults.innerHTML = ''; return; }
      try {
        tzResults.innerHTML = TIMEZONES.map(function (tz) {
          var v = convertTZ(tzInput.value, tzFrom.value, tz.id);
          var same = tz.id === tzFrom.value;
          return '<div class="card" style="margin:0' +
            (same ? ';outline:2px solid var(--brand,#0f766e)' : '') + '">' +
            '<strong>' + esc(tz.label) + '</strong> ' +
            '<span class="hint">' + tz.offsetLabel + (same ? ' · 输入时区' : '') + '</span>' +
            '<p style="margin:6px 0 0;font-size:18px"><strong>' + esc(v) + '</strong>' +
            ' <span class="hint">' + weekdayOf(v.slice(0, 10)) + '</span></p></div>';
        }).join('');
      } catch (e) {
        tzResults.innerHTML = '<p class="hint">' + esc(e.message) + '</p>';
      }
    }
    tzInput.addEventListener('input', renderTZ);
    tzInput.addEventListener('change', renderTZ);
    tzFrom.addEventListener('change', renderTZ);
    root.querySelector('.cal-tz-now').addEventListener('click', setNowIST);

    /* ---- 常用词 ---- */
    function renderWords() {
      Array.prototype.forEach.call(root.querySelectorAll('[data-group]'), function (b) {
        b.classList.toggle('active', b.getAttribute('data-group') === state.wordGroup);
      });
      var q = state.wordQuery.trim().toLowerCase();
      var list = TRAVEL_WORDS.filter(function (w) {
        if (state.wordGroup !== 'all' && w.group !== state.wordGroup) return false;
        if (!q) return true;
        return w.zh.toLowerCase().indexOf(q) !== -1 ||
          w.en.toLowerCase().indexOf(q) !== -1 ||
          w.note.toLowerCase().indexOf(q) !== -1;
      });
      wordsEl.innerHTML = list.length ? list.map(function (w) {
        return '<article class="card cal-word" style="margin:0;cursor:pointer" ' +
          'data-copy="' + esc(w.en) + '" title="点击复制英文">' +
          '<p style="margin:0"><span class="chip">' +
            (w.group === 'train' ? '🚆 火车' : '✈️ 航班') + '</span></p>' +
          '<h3 style="margin:6px 0 2px">' + esc(w.zh) + '</h3>' +
          '<p style="margin:2px 0;font-size:17px"><strong>' + esc(w.en) + '</strong></p>' +
          '<p class="hint" style="margin:4px 0 0">' + esc(w.note) + '</p></article>';
      }).join('') : '<p class="hint">没找到，换个关键词试试。</p>';
      Array.prototype.forEach.call(wordsEl.querySelectorAll('.cal-word'), function (card) {
        card.addEventListener('click', function () {
          var text = card.getAttribute('data-copy');
          if (global.ILT && typeof global.ILT.copy === 'function') {
            global.ILT.copy(text);
          } else if (typeof navigator !== 'undefined' && navigator.clipboard &&
                     navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
          } else {
            fallbackCopy(text);
          }
        });
      });
    }
    Array.prototype.forEach.call(root.querySelectorAll('[data-group]'), function (b) {
      b.addEventListener('click', function () {
        state.wordGroup = b.getAttribute('data-group');
        renderWords();
      });
    });
    root.querySelector('.cal-word-search').addEventListener('input', function (e) {
      state.wordQuery = e.target.value;
      renderWords();
    });

    renderFestivals();
    setNowIST();
    renderWords();
    root.dataset.iltInited = '1';
  }

  global.CalendarCore = CalendarCore;
  global.CalendarModule = { init: init };

  // Node 测试用：require('./calendar.js') 可拿到核心逻辑。
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { CalendarCore: CalendarCore, CalendarModule: global.CalendarModule };
  }
})(typeof window !== 'undefined' ? window : globalThis);
