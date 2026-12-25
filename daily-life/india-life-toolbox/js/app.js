/* 印度生活百宝箱 — 主框架：标签切换、主题、首页速查、模块懒初始化 */
(function () {
  "use strict";
  var inited = {};
  var MODULES = {
    phrases: ["mod-phrases", "PhrasesModule"],
    money: ["mod-money", "MoneyModule"],
    shopping: ["mod-shopping", "ShoppingModule"],
    units: ["mod-units", "UnitsModule"],
    phones: ["mod-phones", "PhonesModule"],
    emergency: ["mod-emergency", "EmergencyModule"],
    dictionary: ["mod-dictionary", "DictionaryModule"],
    calendar: ["mod-calendar", "CalendarModule"],
    flashcards: ["mod-flashcards", "FlashcardsModule"],
    travel: ["mod-travel", "TravelModule"],
    health: ["mod-health", "HealthModule"],
    utils: ["mod-utils", "UtilsModule"]
  };

  window.ILT = {
    toast: function (msg) {
      var t = document.getElementById("toast");
      t.textContent = msg;
      t.classList.add("show");
      clearTimeout(t._timer);
      t._timer = setTimeout(function () { t.classList.remove("show"); }, 2200);
    },
    copy: function (text) {
      if (text == null || String(text) === "") { window.ILT.toast("没有可复制的内容"); return; }
      function done() { window.ILT.toast("已复制：" + String(text).slice(0, 40)); }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallback(); });
      } else fallback();
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        ta.setSelectionRange(0, ta.value.length);
        try {
          if (document.execCommand("copy")) done();
          else window.ILT.toast("复制失败，请长按手动复制");
        } catch (e) { window.ILT.toast("复制失败，请长按手动复制"); }
        document.body.removeChild(ta);
      }
    },
    esc: function (s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    },
    store: {
      get: function (k, dft) {
        try { var v = localStorage.getItem(k); return v == null ? dft : JSON.parse(v); }
        catch (e) { return dft; }
      },
      set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    }
  };

  function show(tab) {
    document.querySelectorAll(".tab").forEach(function (b) {
      var on = b.dataset.tab === tab;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll(".panel").forEach(function (p) {
      p.classList.toggle("active", p.id === "panel-" + tab);
    });
    if (MODULES[tab] && !inited[tab]) {
      var el = document.getElementById(MODULES[tab][0]);
      var mod = window[MODULES[tab][1]];
      if (el && mod && typeof mod.init === "function") {
        try { mod.init(el); inited[tab] = true; }
        catch (e) { el.innerHTML = '<div class="card"><h3>这个模块加载出错</h3><p class="hint">' + window.ILT.esc(e.message) + "</p></div>"; }
      } else if (el) {
        el.innerHTML = '<div class="card"><h3>模块未加载</h3><p class="hint">请确认 js 文件完整，或刷新页面重试。</p></div>';
      }
    } else if (MODULES[tab] && inited[tab]) {
      var m2 = window[MODULES[tab][1]];
      if (m2 && typeof m2.refresh === "function") {
        try { m2.refresh(); } catch (e) {}
      }
    }
    try { history.replaceState(null, "", "#" + tab); } catch (e) {}
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.ILT.show = show;

  document.getElementById("tabs").addEventListener("click", function (e) {
    var b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab);
  });
  document.body.addEventListener("click", function (e) {
    var g = e.target.closest("[data-goto]");
    if (g) show(g.dataset.goto);
  });
  // 首页功能卡片（article）支持键盘 Enter/空格打开
  document.body.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var g = e.target.closest ? e.target.closest("[data-goto]") : null;
    if (g && g.tagName !== "BUTTON") { e.preventDefault(); show(g.dataset.goto); }
  });

  // 主题
  var themeBtn = document.getElementById("themeBtn");
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    themeBtn.innerHTML = t === "dark" ? '<span aria-hidden="true">☀️</span> 浅色' : '<span aria-hidden="true">🌙</span> 深色';
    themeBtn.setAttribute("aria-pressed", t === "dark" ? "true" : "false");
    window.ILT.store.set("ilt_theme", t);
  }
  applyTheme(window.ILT.store.get("ilt_theme", "light"));
  themeBtn.addEventListener("click", function () {
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });

  // 首页时钟（印度时间 + 北京时间）
  function tick() {
    var now = new Date();
    function fmt(tz) {
      try { return now.toLocaleString("zh-CN", { timeZone: tz, hour12: false, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", weekday: "short" }); }
      catch (e) { return now.toLocaleString("zh-CN", { hour12: false }); }
    }
    document.getElementById("clockLine").textContent =
      "🕐 印度时间 " + fmt("Asia/Kolkata") + "　·　北京时间 " + fmt("Asia/Shanghai") + "（印度比北京晚 2.5 小时）";
  }
  tick(); setInterval(tick, 30000);

  // 首页速查
  var facts = [
    ["印度紧急号码", "112（综合）· 108 救护车 · 100 报警"],
    ["计数法", "1 lakh = 10 万 · 1 crore = 1000 万"],
    ["时区", "印度 IST = UTC+5:30，比北京晚 2.5 小时"],
    ["货币", "卢比 ₹（INR），1 卢比 = 100 派萨"],
    ["电压插头", "230V，圆孔三脚（D 型），带转换头"],
    ["温度感觉", "°F = °C × 1.8 + 32；30°C ≈ 86°F"],
    ["重量", "1 kg ≈ 2 斤 ≈ 2.2 lb"],
    ["距离", "1 mile ≈ 1.61 km；1 foot ≈ 30.5 cm"]
  ];
  document.getElementById("quickFacts").innerHTML = facts.map(function (f) {
    return '<div class="card" style="margin:0"><strong>' + f[0] + '</strong><p class="hint" style="margin:4px 0 0">' + f[1] + "</p></div>";
  }).join("");

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
  var start = (location.hash || "#home").slice(1);
  show(MODULES[start] || start === "home" ? start : "home");
})();
