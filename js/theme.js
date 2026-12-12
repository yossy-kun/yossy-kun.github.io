/* 表示テーマの切り替え(自動 / ライト / ダーク)
   選んだ設定はこのブラウザに保存されます。<head> で読み込み、画面が表示される前に反映します。 */
(function () {
  var KEY = "yossy-theme";
  var root = document.documentElement;

  function getSaved() {
    try {
      var v = localStorage.getItem(KEY);
      return v === "light" || v === "dark" ? v : "auto";
    } catch (e) {
      return "auto";
    }
  }

  function apply(mode) {
    if (mode === "light" || mode === "dark") root.setAttribute("data-theme", mode);
    else root.removeAttribute("data-theme"); // 自動: 端末の設定に従う
  }

  function save(mode) {
    try {
      if (mode === "auto") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, mode);
    } catch (e) {
      /* 保存できない環境でも、そのページの間は切り替わる */
    }
  }

  apply(getSaved()); // 表示前に反映(ちらつき防止)

  var OPTIONS = [["auto", "自動"], ["light", "ライト"], ["dark", "ダーク"]];

  function buildUI() {
    var host = document.querySelector(".site-footer .container");
    if (!host) return;

    var wrap = document.createElement("div");
    wrap.className = "theme-switch";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "表示テーマ");

    var label = document.createElement("span");
    label.className = "theme-switch-label";
    label.textContent = "テーマ";
    wrap.appendChild(label);

    var buttons = OPTIONS.map(function (o) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "theme-btn";
      b.textContent = o[1];
      b.dataset.mode = o[0];
      b.addEventListener("click", function () {
        save(o[0]);
        apply(o[0]);
        refresh();
      });
      wrap.appendChild(b);
      return b;
    });

    function refresh() {
      var cur = getSaved();
      buttons.forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.mode === cur));
      });
    }

    // 別のタブで切り替えたときも追従する
    window.addEventListener("storage", function (e) {
      if (e.key === KEY) {
        apply(getSaved());
        refresh();
      }
    });

    refresh();
    host.insertBefore(wrap, host.firstChild);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", buildUI);
  else buildUI();

  // ヘッダー: 下にスクロールすると隠れ、上にスクロールすると出てくる
  function setupHeader() {
    var header = document.querySelector(".site-header");
    if (!header) return;
    var last = window.scrollY, ref = last, dir = 0, THRESHOLD = 8;

    function show() { header.classList.remove("is-hidden"); }
    function hide() { header.classList.add("is-hidden"); }

    window.addEventListener("scroll", function () {
      var y = Math.max(0, window.scrollY);
      var atBottom = y + window.innerHeight >= document.documentElement.scrollHeight - 2;
      if (y <= header.offsetHeight) {
        show(); // ページの先頭付近では常に表示
        ref = y; dir = 0;
      } else if (y > last) {
        if (dir !== 1) { dir = 1; ref = last; }
        if (y - ref > THRESHOLD) hide();
      } else if (y < last && !atBottom) { // 最下部のバウンドでは出さない
        if (dir !== -1) { dir = -1; ref = last; }
        if (ref - y > THRESHOLD) show();
      }
      last = y;
    }, { passive: true });

    // キーボード操作でメニューに移動したときは表示する
    header.addEventListener("focusin", show);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupHeader);
  else setupHeader();
})();
