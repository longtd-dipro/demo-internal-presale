/* 静的レビュー版: 画面遷移とメニュー操作のみ (データの登録・更新は行いません) */
(function () {
  var app = document.querySelector(".app");
  try { if (localStorage.getItem("koji_side_col") === "1" && app) app.classList.add("col"); } catch (e) {}
  document.addEventListener("click", function (e) {
    var t = e.target;
    // サイドメニュー: グループの開閉
    var ni = t.closest(".ni");
    if (ni && ni.tagName !== "A") {
      var sub = ni.nextElementSibling;
      if (app && app.classList.contains("col")) { app.classList.remove("col"); }
      if (sub && sub.classList.contains("sub")) { sub.classList.toggle("open"); ni.classList.toggle("open"); }
      return;
    }
    // サイドメニューの開閉
    if (t.closest(".stog")) { app.classList.toggle("col"); try { localStorage.setItem("koji_side_col", app.classList.contains("col") ? "1" : "0"); } catch (e) {} return; }
    if (t.closest(".hmb")) { app.classList.add("mopen"); return; }
    if (t.closest(".sback")) { app.classList.remove("mopen"); return; }
    // 言語メニュー
    var lgb = t.closest(".lgb");
    if (lgb) { lgb.parentElement.classList.toggle("op"); return; }
    if (!t.closest(".lgw")) document.querySelectorAll(".lgw.op").forEach(function (x) { x.classList.remove("op"); });
    // 通常のリンクはそのまま遷移
    if (t.closest("a[href]")) return;
    // 行・タブ・ボタンのリンク
    var link = t.closest("[data-href]");
    if (link) { e.preventDefault(); location.href = link.getAttribute("data-href"); return; }
    // リンク先のない操作
    var btn = t.closest("button, .ant-btn, a.x-nolink");
    if (btn && !btn.closest(".lgw") && !btn.closest(".notr")) {
      e.preventDefault();
      var toast = document.getElementById("x-toast");
      if (!toast) { toast = document.createElement("div"); toast.id = "x-toast"; document.body.appendChild(toast); }
      toast.textContent = document.documentElement.lang === "vi" ? "Bản xem tĩnh: thao tác này chỉ hoạt động trên hệ thống thật" : "静的レビュー版のため、この操作は実システムでのみ動作します";
      toast.className = "show"; clearTimeout(toast._t); toast._t = setTimeout(function () { toast.className = ""; }, 2200);
    }
  }, true);
  // フォーム送信を無効化
  document.addEventListener("submit", function (e) { e.preventDefault(); }, true);
})();
