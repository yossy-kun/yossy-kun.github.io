/* アクセス解析(GoatCounter https://yossy.goatcounter.com/)
   - 全ページの <head> で読み込みます。ページを開いたときの閲覧を1回数えます。
   - 作品ページ(work.html)だけは、作品ごとに数えたいので data-manual を付けて読み込み、
     works.js から siteAnalytics.view() で「作品ごとの閲覧」を送ります。
   - Cookie や個人を特定する情報は使いません。
   - 自分のアクセスを数えたくないブラウザでは、サイトのどのページでも URL の末尾に
     #toggle-goatcounter を付けて開くと、そのブラウザの計測を止められます(もう一度でON)。
   - ローカル環境(file:// や localhost)のアクセスは数えられません。 */
(function () {
  var CODE = "yossy"; // GoatCounter のサイトコード(○○.goatcounter.com の○○)
  var BASE = "https://" + CODE + ".goatcounter.com";
  var script = document.currentScript;
  var manual = !!(script && script.hasAttribute("data-manual"));

  // ページの名前。公開先のフォルダ名やドメインが変わっても同じになるよう、ファイル名から作る
  //   index.html → "/"   works.html → "/works"   about.html → "/about"
  function pagePath() {
    var f = location.pathname.split("/").pop().replace(/\.html$/, "");
    return f && f !== "index" ? "/" + f : "/";
  }

  // data-path を付けたページは、そのURLに関係なく決まった名前で数える(404ページ用)
  var fixedPath = script && script.getAttribute("data-path");
  window.goatcounter = { path: fixedPath || pagePath(), no_onload: manual };
  // 404ページは、どのURLで迷子になったかが分かるよう、タイトルにそのURLを入れる
  if (fixedPath === "/404") window.goatcounter.title = "404: " + location.pathname + location.search;

  // count.js の読み込みが終わるまで、送るものは順番待ちにしておく
  var queue = [];
  var loaded = false;
  function send(v) {
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count(v);
  }
  function enqueue(v) {
    if (loaded) send(v);
    else queue.push(v);
  }

  var s = document.createElement("script");
  s.async = true;
  s.src = "https://gc.zgo.at/count.js";
  s.setAttribute("data-goatcounter", BASE + "/count");
  s.onload = function () {
    loaded = true;
    queue.splice(0).forEach(send);
  };
  document.head.appendChild(s);

  // 他のスクリプト(works.js)から使う
  window.siteAnalytics = {
    // 閲覧を1回数える(作品ページ用: path は "/work/作品ID")
    view: function (path, title) {
      enqueue({ path: path, title: title });
    },
    // クリックなどの出来事を数える(ダウンロードリンク用: path は "download/作品ID")
    event: function (path, title) {
      enqueue({ path: path, title: title, event: true });
    }
  };

  // トップページの訪問者数カウンター(#site-counter がある場合だけ)
  function showCounter() {
    var box = document.getElementById("site-counter");
    var num = document.getElementById("visitor-count");
    if (!box || !num) return;
    fetch(BASE + "/counter/TOTAL.json")
      .then(function (r) {
        if (!r.ok) throw new Error("counter " + r.status);
        return r.json();
      })
      .then(function (d) {
        if (d && d.count) {
          num.textContent = d.count;
          box.hidden = false; // 取得できたときだけ表示する
        }
      })
      .catch(function () {});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showCounter);
  else showCounter();
})();
