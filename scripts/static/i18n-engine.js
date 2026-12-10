/* =========================================================
 * 言語切替 (日本語 / Tiếng Việt) — 静的レビュー版 / 画面モック 共通
 * 辞書ベースで画面のテキストを置換し、再描画は MutationObserver で追従する。
 * 言語は localStorage に保存 (URL の ?lang=ja|vi でも指定可)。
 * ========================================================= */
(function () {
  var VI = window.__MOCK_VI__ || {};
  var KEY = "koji.lang";
  var LANG = "ja";
  var qs = location.search.match(/[?&]lang=(ja|vi)/);
  try { if (qs) localStorage.setItem(KEY, qs[1]); LANG = localStorage.getItem(KEY) === "vi" ? "vi" : "ja"; } catch (e) { LANG = qs ? qs[1] : "ja"; }
  var JP = /[぀-ヿ一-鿿]/;
  var keys = Object.keys(VI).sort(function (a, b) { return b.length - a.length; });
  var RE = new RegExp(keys.map(function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|"), "g");
  var WD = { "月": "T2", "火": "T3", "水": "T4", "木": "T5", "金": "T6", "土": "T7", "日": "CN" };
  var cache = {};

  function tr(s) {
    if (!s || !JP.test(s)) return s;
    if (cache.hasOwnProperty(s)) return cache[s];
    var r = s, t = s.trim(), m2;
    if (t.length === 1 && WD[t]) r = s.replace(t, WD[t]);
    else if (VI[t] !== undefined) r = s.replace(t, VI[t]);
    else if ((m2 = t.match(/^「(.+?)」は「(.+?)」と同じ型の画面です。$/))) r = s.replace(t, "\"" + tr(m2[1]) + "\" là màn hình cùng dạng với \"" + tr(m2[2]) + "\".");
    else if ((m2 = t.match(/^設計書[:：](.+)$/))) r = s.replace(t, "Thiết kế: " + tr(m2[1]));
    else if ((m2 = t.match(/^絞り込み[(（](.+)[)）]$/))) r = s.replace(t, "Lọc (" + tr(m2[1]) + ")");
    else if (t.indexOf("/") > 0 && t.split("/").filter(function (x) { return JP.test(x); }).length >= 2) r = s.replace(t, t.split("/").map(function (x) { return tr(x.trim()); }).join(" / "));
    else if (/^[^\s｜|]{2,}(一覧|詳細)$/.test(t) && !JP.test(tr(t.slice(0, -2)))) {
      var head = tr(t.slice(0, -2)), first = head.split(" ")[0];
      var common = /[à-ỹđ]/i.test(first) || ["Master", "Kho", "Chi", "Danh", "Thi", "Sao"].indexOf(first) >= 0;
      r = s.replace(t, (t.slice(-2) === "一覧" ? "Danh sách " : "Chi tiết ") + (common ? head.charAt(0).toLowerCase() + head.slice(1) : head));
    } else {
      r = r.replace(/^(\s*\d+\/\d+) ([月火水木金土日])(\s*)$/, function (m, a, b, c) { return a + " " + WD[b] + c; });
      r = r.replace(/\(([月火水木金土日])\)/g, function (m, w) { return "(" + WD[w] + ")"; });
      r = r.replace(/第(\d+)版/g, "v$1").replace(/第(\d+)回/g, "lần $1").replace(/(\d{4})年度/g, "Năm TC $1").replace(/(\d{4})年(\d{1,2})月/g, "tháng $2/$1");
      r = r.replace(RE, function (m) { return "\u0001" + VI[m] + "\u0002"; })
        .replace(/([\p{L}\p{N})])\u0002\u0001([\p{L}\p{N}(])/gu, "$1 $2").replace(/[\u0001\u0002]/g, "");
      r = r.replace(/(\d+)月度/g, "tháng $1").replace(/(\d+)月/g, "T$1").replace(/(\d{4})年/g, "$1").replace(/(\d+)年/g, "$1 năm")
        .replace(/(\d+)日前/g, "$1 ngày trước").replace(/(\d+)日/g, "$1 ngày").replace(/(\d+)件/g, "$1").replace(/(\d+)回/g, "$1 lần");
      r = r.replace(/、/g, ", ").replace(/。/g, ". ").replace(/・/g, " · ").replace(/（/g, " (").replace(/）/g, ")").replace(/：/g, ": ")
        .replace(/〜/g, "–").replace(/／/g, " / ").replace(/　/g, "  ").replace(/\( /g, "(");
    }
    cache[s] = r;
    return r;
  }

  var SKIP = "script,style,textarea,[data-notr],.notr,.lang-sw,.lgm,.mph .ini";
  function trNode(root) {
    if (root.nodeType === 3) {
      var p = root.parentElement;
      if (p && !p.closest(SKIP)) { var v = tr(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; }
      return;
    }
    if (root.nodeType !== 1 || root.closest("script,style,[data-notr],.notr,.lang-sw,.lgm")) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) { return n.parentElement && n.parentElement.closest(SKIP) ? 2 : 1; } });
    var list = [], n;
    while ((n = w.nextNode())) if (JP.test(n.nodeValue)) list.push(n);
    list.forEach(function (n) { var v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; });
    var attrs = function (e) { ["placeholder", "title", "aria-label"].forEach(function (a) { var v = e.getAttribute(a); if (v && JP.test(v)) e.setAttribute(a, tr(v)); }); };
    attrs(root);
    root.querySelectorAll("[placeholder],[title],[aria-label]").forEach(attrs);
    // モックの表示用データ: 入力欄の値も翻訳する (ボタン・テキスト入力・テキストエリア)
    var fields = root.matches && root.matches("input,textarea") ? [root] : [];
    root.querySelectorAll("input,textarea").forEach(function (e) { fields.push(e); });
    fields.forEach(function (e) {
      var ty = (e.getAttribute("type") || "text").toLowerCase();
      if (["text", "search", "button", "submit"].indexOf(ty) < 0 && e.tagName !== "TEXTAREA") return;
      if (e.value && JP.test(e.value)) e.value = tr(e.value);
      var dv = e.getAttribute("value"); if (dv && JP.test(dv)) e.setAttribute("value", tr(dv));
    });
  }

  /* ---- 言語切替ボタン ---- */
  var css = document.createElement("style");
  css.textContent =
    ".lang-sw{display:inline-flex;border:1px solid rgba(255,255,255,.45);border-radius:4px;overflow:hidden;flex-shrink:0}" +
    ".lang-sw button{border:0;background:transparent;color:#fff;font:inherit;font-size:12px;font-weight:700;padding:3px 10px;cursor:pointer;letter-spacing:.5px}" +
    ".lang-sw button+button{border-left:1px solid rgba(255,255,255,.45)}" +
    ".lang-sw button.on{background:#fff;color:var(--brand,#1F5193)}" +
    "html.lang-vi:not(.tr-ready) body{visibility:hidden}" +
    "html.lang-vi .side a.same::after{content:\" cùng dạng\"}" +
    "html.lang-vi .same-banner::before,html.lang-vi .memo::before,html.lang-vi .note::before{content:\"📝 Giải thích\"}";
  document.head.appendChild(css);
  if (LANG === "vi") document.documentElement.classList.add("lang-vi");

  function ensureButton() {
    // ヘッダーの言語メニュー (🌐 JA ▾) とログイン画面の JA/VI ボタンを使う
    var lgb = document.querySelector(".lgb b");
    if (lgb) lgb.textContent = LANG.toUpperCase();
    document.querySelectorAll(".lgm button, .notr button").forEach(function (b) {
      var code = (b.textContent || "").trim().slice(0, 2).toLowerCase();
      if (code !== "ja" && code !== "vi") return;
      b.removeAttribute("data-href");
      b.classList.toggle("on", code === LANG);
      if (b.closest(".notr")) { b.classList.toggle("brand-gradient", code === LANG); b.classList.toggle("text-white", code === LANG); b.classList.toggle("bg-white", code !== LANG); }
      b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); setLang(code); };
    });
  }
  function setLang(l) {
    if (l === LANG) return;
    try { localStorage.setItem(KEY, l); } catch (e) {}
    location.reload(); // 表示を確実に切り替えるため再読込
  }
  window.setMockLang = setLang;
  window.mockTr = tr;

  var obs = new MutationObserver(function (ms) {
    obs.disconnect();
    ensureButton();
    if (LANG === "vi") ms.forEach(function (m) {
      if (m.type === "characterData" || m.type === "attributes") trNode(m.target);
      else m.addedNodes.forEach(trNode);
    });
    observe();
  });
  function observe() { obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title"] }); }

  function start() {
    ensureButton();
    if (LANG === "vi") {
      document.documentElement.lang = "vi";
      document.title = tr(document.title);
      trNode(document.body);
    }
    document.documentElement.classList.add("tr-ready");
    observe();
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
