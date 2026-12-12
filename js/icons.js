/* SNSリンクのアイコン
   リンクに data-icon="x" のように書くと、先頭にそのアイコンが付きます。
     <li><a data-icon="x" href="https://x.com/xxx">…</a></li>
   アイコンを増やすときは、下の ICON_PATHS に「名前: "SVGのpathのd属性の値"」を1行足します。
   (24×24 の viewBox で描かれた1つの path のアイコンが使えます。
    たとえば https://simpleicons.org/ で探して SVG を開き、path の d="…" の中身をコピーします) */
(function () {
  var ICON_PATHS = {
    x: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
    youtube: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
    link: "M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"
  };
  var NS = "http://www.w3.org/2000/svg";

  document.querySelectorAll("[data-icon]").forEach(function (a) {
    var d = ICON_PATHS[a.getAttribute("data-icon")];
    if (!d) return; // 未登録の名前のときは、アイコンなし
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true"); // 文字のラベルがあるので、読み上げには含めない
    svg.setAttribute("focusable", "false");
    var path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "currentColor");
    svg.appendChild(path);
    a.insertBefore(svg, a.firstChild);
  });
})();
