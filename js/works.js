/* 作品一覧(works.html)と個別ページ(work.html)の共通スクリプト
   データは data/works.json から読み込みます */

// ブラウザのタブに出るサイト名(HTML のほうは各ページの <title> に直接書いてある)
const SITE_NAME = "YOSSY Garage";

// ジャンル(種類)の定義。data/types.json から読み込みます(表示名・説明・並び順)
let TYPES = []; // [{ id, label, description }]
const typeLabel = (t) => (TYPES.find((x) => x.id === t) || {}).label || t;

// 並べ替え用に日付を "20260905" の形にそろえる(2026/9/5、2026-09-05 のどちらでもOK)
function dateKey(d) {
  return (d || "").split(/[-/.]/).map((n, i) => (i === 0 ? n : n.padStart(2, "0"))).join("");
}

async function loadAll() {
  const [wRes, tRes] = await Promise.all([fetch("data/works.json"), fetch("data/types.json")]);
  if (!wRes.ok) throw new Error("works.json を読み込めませんでした");
  const raw = await wRes.json();
  // 新しい順。同じ日付の作品は、JSON の下に書いたものほど新しい扱い
  const works = raw
    .map((w, i) => ({ w, i }))
    .sort((a, b) => dateKey(b.w.date).localeCompare(dateKey(a.w.date)) || b.i - a.i)
    .map((x) => x.w);

  // types.json が読めなくても、works.json にあるジャンルは表示できるようにする
  let types = [];
  if (tRes.ok) {
    try {
      types = await tRes.json();
    } catch (e) {
      console.warn("types.json の形式が正しくありません", e);
    }
  }
  works.forEach((w) => {
    if (!types.some((t) => t.id === w.type)) types.push({ id: w.type, label: w.type, description: "" });
  });
  TYPES = types;
  return { works, types };
}

// 文章の中のリンクを押せるようにして parent に追加する(文字は textContent 相当で入れるので、HTML は効かない)
//   [表示する文字](https://…)  … 好きな文字でリンクにする
//   https://…                  … URL そのままもリンクになる(空白や 、。）」 の手前まで)
function appendRichText(parent, text) {
  const re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"'）)」』、。]+)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
    const a = el("a", "text-link", m[1] || m[3]);
    a.href = m[2] || m[3];
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    parent.appendChild(a);
    last = re.lastIndex;
  }
  if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
}

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function showError(container, err) {
  container.replaceChildren(
    el("p", "notice", "作品データを読み込めませんでした。ローカルで開いている場合は、簡易サーバー経由で開いてください。")
  );
  console.error(err);
}

/* ---------- 一覧ページ ---------- */
const PAGE_SIZE = 24; // 「もっと見る」1回で増える件数
const TAG_LIMIT = 12; // タグの絞り込みボタンの初期表示数

function makeThumb(src, label) {
  const thumb = el("div", "work-thumb");
  if (src) {
    const img = el("img");
    img.src = src;
    img.alt = "";
    img.loading = "lazy";
    thumb.appendChild(img);
  } else {
    thumb.classList.add("no-image");
    thumb.textContent = label;
  }
  return thumb;
}

function makeCard(w) {
  const a = el("a", "work-card");
  a.href = "work.html?id=" + encodeURIComponent(w.id);

  const body = el("div", "work-card-body");
  const meta = el("div", "work-meta");
  meta.append(el("span", "badge", typeLabel(w.type)), el("span", null, w.date || ""));
  body.append(meta, el("h3", null, w.title), el("p", null, w.summary || ""));

  a.append(makeThumb(w.thumbnail, typeLabel(w.type)), body);
  return a;
}

// ジャンルの入口カード(説明・作品数・最新作の日付)
function makeGenreCard(t, ws) {
  const a = el("a", "work-card genre-card");
  a.href = "works.html?type=" + encodeURIComponent(t.id);

  const withThumb = ws.find((w) => w.thumbnail);
  const meta = el("div", "work-meta");
  meta.append(el("span", null, ws.length + "件"), el("span", null, "最新 " + (ws[0].date || "")));
  const body = el("div", "work-card-body");
  body.append(el("h3", null, t.label), el("p", null, t.summary || (t.description || "").split("\n")[0]), meta);

  a.append(makeThumb(withThumb && withThumb.thumbnail, t.label), body);
  return a;
}

// 検索用: 全角/半角・大文字/小文字の違いを無視する
const norm = (s) => String(s || "").normalize("NFKC").toLowerCase();

function searchText(w) {
  return norm([w.title, w.summary, w.description, typeLabel(w.type), (w.tags || []).join(" ")].join(" "));
}

/* works.html の動作
     works.html            … 全ジャンルをまぜた一覧(新しい順)
     works.html?type=gbg   … そのジャンルだけの一覧(ジャンルの詳しい説明つき)
   ページ上部のタブでジャンルを切り替えられます。検索・タグ・並び替え・もっと見る つき */
async function initList() {
  const list = document.getElementById("work-list");
  const box = document.getElementById("work-controls");
  const more = document.getElementById("work-more");
  const descEl = document.getElementById("works-desc");
  try {
    const { works: allWorks, types } = await loadAll(); // 新しい順
    const genres = types.filter((t) => allWorks.some((w) => w.type === t.id)); // 作品があるジャンルだけ

    // 状態(URL の ?type=…&q=…&tag=…&sort=old&n=48 から復元。個別ページから戻っても保たれる)
    const params = new URLSearchParams(location.search);
    const state = {
      type: genres.some((t) => t.id === params.get("type")) ? params.get("type") : "all",
      q: params.get("q") || "",
      tag: params.get("tag") || "",
      sort: params.get("sort") === "old" ? "old" : "new",
      limit: Math.max(PAGE_SIZE, parseInt(params.get("n"), 10) || PAGE_SIZE),
    };
    const defaultDesc = descEl.textContent; // 「すべて」のときに出す説明(works.html に書いてある文)
    let tagsExpanded = false;

    // ジャンルのタブ
    const tabs = el("div", "filters genre-tabs");
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", "ジャンル");
    const tabItems = [
      { id: "all", label: "すべて", count: allWorks.length },
      ...genres.map((t) => ({ id: t.id, label: t.label, count: allWorks.filter((w) => w.type === t.id).length })),
    ];
    tabItems.forEach((g) => {
      const b = el("button", "filter-btn", g.label);
      b.type = "button";
      b.dataset.type = g.id;
      b.appendChild(el("span", "tag-count", String(g.count)));
      b.addEventListener("click", () => {
        if (state.type === g.id) return;
        state.type = g.id;
        state.tag = ""; // タグはジャンルごとに違うので、切り替えたら解除
        state.limit = PAGE_SIZE;
        tagsExpanded = false;
        render();
      });
      tabs.appendChild(b);
    });

    // 検索ボックスと並び替え
    const input = el("input", "search-input");
    input.type = "search";
    input.setAttribute("aria-label", "作品を検索");
    input.value = state.q;
    input.addEventListener("input", () => {
      state.q = input.value;
      state.limit = PAGE_SIZE;
      render();
    });

    const select = el("select", "sort-select");
    select.setAttribute("aria-label", "並び順");
    [["new", "新しい順"], ["old", "古い順"]].forEach(([v, t]) => {
      const o = el("option", null, t);
      o.value = v;
      select.appendChild(o);
    });
    select.value = state.sort;
    select.addEventListener("change", () => {
      state.sort = select.value;
      state.limit = PAGE_SIZE;
      render();
    });

    const row = el("div", "search-row");
    row.append(input, select);

    const tagBar = el("div", "tag-filters");
    const status = el("div", "search-status");
    box.replaceChildren(tabs, descEl, row, tagBar, status);

    // タグの絞り込み(表示中のジャンルの作品のタグから自動生成。多い順)
    function renderTagBar(allTags, counts) {
      if (!allTags.length) return tagBar.replaceChildren();
      const active = norm(state.tag);
      let visible = tagsExpanded ? allTags : allTags.slice(0, TAG_LIMIT);
      // 選択中のタグは、折りたたまれていても必ず表示する
      const sel = allTags.find((t) => norm(t) === active);
      if (state.tag && sel && !visible.includes(sel)) visible = [...visible, sel];

      const nodes = [el("span", "tag-filters-label", "タグ")];
      visible.forEach((t) => {
        const b = el("button", "tag-btn", t);
        b.type = "button";
        b.setAttribute("aria-pressed", String(!!state.tag && norm(t) === active));
        b.appendChild(el("span", "tag-count", String(counts.get(t))));
        // もう一度押すと解除
        b.addEventListener("click", () => {
          state.tag = norm(state.tag) === norm(t) ? "" : t;
          state.limit = PAGE_SIZE;
          render();
        });
        nodes.push(b);
      });
      if (allTags.length > TAG_LIMIT) {
        const t = el("button", "tag-more", tagsExpanded ? "閉じる" : "さらに表示(" + (allTags.length - TAG_LIMIT) + ")");
        t.type = "button";
        t.addEventListener("click", () => {
          tagsExpanded = !tagsExpanded;
          render();
        });
        nodes.push(t);
      }
      tagBar.replaceChildren(...nodes);
    }

    const syncUrl = () => {
      const p = new URLSearchParams();
      if (state.type !== "all") p.set("type", state.type);
      if (state.q) p.set("q", state.q);
      if (state.tag) p.set("tag", state.tag);
      if (state.sort !== "new") p.set("sort", state.sort);
      if (state.limit > PAGE_SIZE) p.set("n", String(state.limit));
      const qs = p.toString();
      try {
        history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
      } catch (e) {
        /* URL を書き換えられない環境では何もしない */
      }
    };

    function render() {
      const info = genres.find((t) => t.id === state.type);
      const works = info ? allWorks.filter((w) => w.type === info.id) : allWorks;

      // 見出し・説明・検索ボックスの表示を、選んだジャンルに合わせる
      const detail = info ? info.description || info.summary || "" : defaultDesc;
      descEl.replaceChildren();
      appendRichText(descEl, detail);
      descEl.hidden = !detail;
      document.title = (info ? info.label : "Works") + " | " + SITE_NAME;
      input.placeholder = (info ? "このジャンルから" : "全作品から") + "検索";
      tabs.querySelectorAll("button").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.type === state.type))
      );

      // タグの一覧(このジャンルの作品のもの)
      const counts = new Map();
      works.forEach((w) => (w.tags || []).forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
      const allTags = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
      renderTagBar(allTags, counts);

      // キーワードは空白区切りで、すべて含む作品だけ(AND検索)
      const terms = norm(state.q).split(/\s+/).filter(Boolean);
      const ordered = state.sort === "old" ? [...works].reverse() : works;
      const shown = ordered.filter(
        (w) =>
          (!state.tag || (w.tags || []).some((t) => norm(t) === norm(state.tag))) &&
          terms.every((t) => searchText(w).includes(t))
      );

      const visible = shown.slice(0, state.limit);
      list.replaceChildren(
        ...(visible.length ? visible.map(makeCard) : [el("p", "notice", "該当する作品がありません。")])
      );

      more.replaceChildren();
      if (shown.length > visible.length) {
        const b = el("button", "more-btn", "もっと見る(残り" + (shown.length - visible.length) + "件)");
        b.type = "button";
        b.addEventListener("click", () => {
          state.limit += PAGE_SIZE;
          render();
        });
        more.appendChild(b);
      }

      const infoNodes = [el("span", null, shown.length + "件")];
      // 存在しないタグ(URLで直接指定された場合など)のときだけ、解除ボタンを出す
      if (state.tag && !allTags.some((t) => norm(t) === norm(state.tag))) {
        const chip = el("button", "tag-chip", "タグ: " + state.tag + " ×");
        chip.type = "button";
        chip.title = "タグの絞り込みを解除";
        chip.addEventListener("click", () => {
          state.tag = "";
          render();
        });
        infoNodes.unshift(chip);
      }
      status.replaceChildren(...infoNodes);
      syncUrl();
    }

    render();
  } catch (err) {
    showError(list, err);
  }
}

/* ---------- トップページ: 最新の作品とジャンルのカード ---------- */
const LATEST_COUNT = 4; // 「最新の作品」に出す件数
const PICKUP_COUNT = 4; // 「ピックアップ」に出す件数(works.json で "pickup": true を付けた作品を、新しい順に)

async function initTop() {
  const latestBox = document.getElementById("top-latest");
  const genresBox = document.getElementById("top-genres");
  const pickupBox = document.getElementById("top-pickup");
  try {
    const { works, types } = await loadAll(); // 新しい順

    if (pickupBox) {
      const picked = works.filter((w) => w.pickup === true).slice(0, PICKUP_COUNT);
      if (picked.length) {
        pickupBox.replaceChildren(...picked.map(makeCard));
        pickupBox.closest("section").hidden = false; // 1件もなければ、欄ごと非表示のまま
      }
    }

    if (latestBox) {
      latestBox.replaceChildren(
        ...(works.length ? works.slice(0, LATEST_COUNT).map(makeCard) : [el("p", "notice", "作品がまだありません。")])
      );
    }
    if (genresBox) {
      const cards = types
        .map((t) => [t, works.filter((w) => w.type === t.id)])
        .filter(([, ws]) => ws.length)
        .map(([t, ws]) => makeGenreCard(t, ws));
      genresBox.replaceChildren(...cards);
    }
  } catch (err) {
    [latestBox, genresBox].filter(Boolean).forEach((box) => showError(box, err));
  }
}

/* ---------- 個別ページ ---------- */
// X(旧Twitter)の投稿の埋め込み用スクリプト(widgets.js)を、必要になったときに1回だけ読み込む
let xWidgetsPromise = null;
function loadXWidgets() {
  if (!xWidgetsPromise) {
    xWidgetsPromise = new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = "https://platform.twitter.com/widgets.js";
      sc.async = true;
      sc.onload = () => {
        const t = window.twttr;
        if (t && t.ready) t.ready(() => resolve(t));
        else resolve(t);
      };
      sc.onerror = () => reject(new Error("X の埋め込みスクリプトを読み込めませんでした"));
      document.head.appendChild(sc);
    });
  }
  return xWidgetsPromise;
}

// m: { type: "x", url: "https://x.com/ユーザー名/status/数字" }(url の代わりに id でもOK)
function makeXEmbed(m) {
  const id = m.id || ((String(m.url || "").match(/status(?:es)?\/(\d+)/) || [])[1]);
  if (!id) {
    console.warn("media: X の投稿のURLまたはIDが分かりません", m);
    return null;
  }
  const wrap = el("div", "work-x");
  // 埋め込みが表示されるまで(または表示できなかったとき)は、投稿へのリンクを出しておく
  const fallback = el("a", "work-x-fallback", "Xの投稿を開く");
  fallback.href = m.url || "https://x.com/i/status/" + id;
  fallback.target = "_blank";
  fallback.rel = "noopener noreferrer";
  wrap.appendChild(fallback);

  // 表示テーマ(自動/ライト/ダーク)に合わせる
  const chosen = document.documentElement.getAttribute("data-theme");
  const dark = chosen
    ? chosen === "dark"
    : !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  loadXWidgets()
    .then((twttr) => twttr.widgets.createTweet(id, wrap, { theme: dark ? "dark" : "light", dnt: true, align: "center", lang: "ja" }))
    .then((node) => {
      if (node) fallback.remove();
    })
    .catch((err) => console.warn(err));
  return wrap;
}

function makeMedia(m) {
  if (!m) return null;
  if (m.type === "x") return makeXEmbed(m);
  if (m.type === "image") {
    const img = el("img", "work-image");
    img.src = m.src;
    img.alt = m.alt || "";
    img.loading = "lazy";
    return img;
  }
  if (m.type === "audio") {
    const a = el("audio", "work-audio");
    a.controls = true;
    a.preload = "none";
    a.src = m.src;
    return a;
  }
  if (m.type === "iframe" || m.type === "youtube") {
    const wrap = el("div", "work-embed");
    const f = el("iframe");
    f.src = m.type === "youtube"
      ? "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(m.id)
      : m.src;
    f.title = "作品の埋め込み";
    f.loading = "lazy";
    f.allowFullscreen = true;
    wrap.appendChild(f);
    return wrap;
  }
  return null;
}

// info の各項目 [項目名, 値] の配列から表を作る
function makeInfo(entries) {
  const dl = el("dl", "info-list");
  entries.forEach(([label, value]) => {
    const row = el("div", "info-row");
    row.append(el("dt", null, label), el("dd", null, String(value)));
    dl.appendChild(row);
  });
  return dl;
}

function makeTags(tags) {
  const ul = el("ul", "tag-list");
  tags.forEach((t) => {
    const li = el("li");
    const a = el("a", null, t);
    a.href = "works.html?tag=" + encodeURIComponent(t);
    a.title = "「" + t + "」のタグがついた作品を探す";
    li.appendChild(a);
    ul.appendChild(li);
  });
  return ul;
}

// 個別ページの外部リンク: ラベル(アクセントカラー+下線+↗)。マウスを乗せるとリンク先のURLが出る
function makeLinks(links, work) {
  const ul = el("ul", "ext-links");
  links.forEach((l) => {
    const li = el("li");
    const a = el("a");
    a.href = l.url;
    a.title = l.url;
    // http(s) で始まるものは外部リンクとして別タブで開く。サイト内のページ(terms.html など)は同じタブで開く
    if (/^https?:\/\//i.test(l.url)) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    // "track": "download" のように書いたリンクは、押された回数を数える(download/作品ID として記録)
    if (l.track && work) {
      a.addEventListener("click", () => {
        if (window.siteAnalytics) window.siteAnalytics.event(l.track + "/" + work.id, l.label + " - " + work.title);
      });
    }
    a.appendChild(el("span", "ext-label", l.label));
    li.appendChild(a);
    ul.appendChild(li);
  });
  // BGMのダウンロードリンクがあるときは、楽曲規約への案内を下に付ける
  if (work && work.type === "music" && links.some((l) => l.track === "download")) {
    const wrap = el("div", "ext-links-wrap");
    const note = el("p", "download-note");
    const tl = el("a", "link", "楽曲規約");
    tl.href = "terms.html";
    note.append("ダウンロードして使う前に、", tl, "をご確認ください。");
    wrap.append(ul, note);
    return wrap;
  }
  return ul;
}

// ---- 共有ボタン(リンクをコピー / Xでシェア) ----
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    /* 下の方法を試す(http のページなどでは navigator.clipboard が使えない) */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch (e) {
    return false;
  }
}

function makeShare(w) {
  // 共有するURLは、作品ごとのシェア用ページ(s/作品ID.html)にする。
  // カード(OGP)の情報を持ち、開くとすぐ work.html?id=… に移動する。公開時に GitHub Actions が自動で作る
  // (手元で file:// などで開いているときは、まだ無いので動かない)
  const url = new URL("s/" + encodeURIComponent(w.id) + ".html", location.href).href;

  const row = el("div", "share-row");
  row.setAttribute("aria-live", "polite");
  row.appendChild(el("span", "share-label", "共有"));

  const copyBtn = el("button", "share-btn", "リンクをコピー");
  copyBtn.type = "button";
  let timer = null;
  copyBtn.addEventListener("click", async () => {
    const ok = await copyText(url);
    if (!ok) {
      window.prompt("このURLをコピーしてください", url);
      return;
    }
    copyBtn.textContent = "コピーしました ✓";
    clearTimeout(timer);
    timer = setTimeout(() => (copyBtn.textContent = "リンクをコピー"), 2000);
  });

  const x = el("a", "share-btn", "Xでシェア");
  x.href =
    "https://x.com/intent/tweet?text=" + encodeURIComponent(w.title + " | " + SITE_NAME) + "&url=" + encodeURIComponent(url);
  x.target = "_blank";
  x.rel = "noopener noreferrer";

  row.append(copyBtn, x);
  return row;
}

/* 個別ページの並び順
   作品ごとに JSON の "layout" で指定できます。
     "media"      … まだ出していないメディアを全部
     "media:2"    … 2番目のメディアだけ(番号は1から)
     "description" / "description:2" … 説明文(改行ごとが1段落)
     "info" / "tags" / "links" も同様(info:1 は1行目だけ)
   layout を書かなかった場合は DEFAULT_LAYOUT の順になります。
   layout を書いた場合は、書いたものだけが表示されます。 */
const DEFAULT_LAYOUT = ["tags", "media", "description", "info", "links"];

function buildSections(w) {
  const some = (items, make) => (items.length ? [make(items)] : []);
  return {
    media: { items: [].concat(w.media || []), render: (it) => it.map(makeMedia).filter(Boolean) },
    info: { items: Object.entries(w.info || {}), render: (it) => some(it, makeInfo) },
    description: {
      items: (w.description || "").split("\n").map((t) => t.trim()).filter(Boolean),
      render: (it) =>
        it.map((t) => {
          const p = el("p");
          appendRichText(p, t);
          return p;
        }),
    },
    tags: { items: w.tags || [], render: (it) => some(it, makeTags) },
    links: { items: w.links || [], render: (it) => some(it, (x) => makeLinks(x, w)) },
  };
}

// layout の1項目の書き方: 項目[:番号][:fold または :fold-open][|見出し]
//   例: "description" / "media:2" / "info:fold|詳しい情報" / "media:2:fold-open|おまけの画像"
//   fold を付けると折りたたみ(最初は閉じる)、fold-open は折りたたみ(最初は開く)。見出しは fold のときだけ使われる
const FOLD_TITLES = { description: "説明", media: "メディア", info: "情報", tags: "タグ", links: "リンク" };
function parseLayoutEntry(entry) {
  const [head, ...rest] = String(entry).split("|");
  const [name, ...opts] = head.split(":");
  const r = { name: name.trim(), num: undefined, fold: null, title: rest.join("|").trim() };
  opts.forEach((o) => {
    const t = o.trim();
    if (/^\d+$/.test(t)) r.num = t;
    else if (t === "fold" || t === "fold-open") r.fold = t;
    else console.warn("layout: 使えない指定です: " + entry);
  });
  return r;
}

// 折りたたみ(アコーディオン)。ブラウザ標準の <details> を使う
function makeFold(title, nodes, open) {
  const d = el("details", "fold");
  if (open) d.open = true;
  const body = el("div", "fold-body");
  body.append(...nodes);
  d.append(el("summary", "", title), body);
  return d;
}

function buildBody(w) {
  const sections = buildSections(w);
  const taken = {};
  const nodes = [];
  (w.layout || DEFAULT_LAYOUT).forEach((entry) => {
    const { name, num, fold, title } = parseLayoutEntry(entry);
    const sec = sections[name];
    if (!sec) {
      console.warn("layout: 不明な項目です: " + entry);
      return;
    }
    const used = (taken[name] = taken[name] || new Set());
    let picked;
    if (num === undefined) {
      picked = sec.items.filter((_, i) => !used.has(i));
      sec.items.forEach((_, i) => used.add(i));
    } else {
      const i = Number(num) - 1;
      if (!(i in sec.items)) {
        console.warn("layout: " + entry + " に対応する項目がありません");
        return;
      }
      picked = [sec.items[i]];
      used.add(i);
    }
    let out = sec.render(picked);
    if (fold && out.length) out = [makeFold(title || FOLD_TITLES[name], out, fold === "fold-open")];
    nodes.push(...out);
  });
  return nodes;
}

// ---- 前後の作品 / 関連する作品(作品ページの一番下) ----
// 同じジャンルの前後の作品へのカード。並び順は一覧と同じ(日付順。works は新しい順に並んでいる)
function makeNeighbors(w, works) {
  const same = works.filter((x) => x.type === w.type);
  const i = same.findIndex((x) => x.id === w.id);
  const newer = i > 0 ? same[i - 1] : null;
  const older = i >= 0 && i < same.length - 1 ? same[i + 1] : null;
  if (!newer && !older) return null;

  const slot = (target, label, cls) => {
    if (!target) return el("div"); // 片方しかないときも、左右の位置がずれないよう空の枠を置く
    const a = el("a", "neighbor " + cls);
    a.href = "work.html?id=" + encodeURIComponent(target.id);
    a.append(
      el("span", "neighbor-label", label),
      makeThumb(target.thumbnail, typeLabel(target.type)),
      el("span", "neighbor-title", target.title)
    );
    return a;
  };

  const nav = el("nav", "work-neighbors");
  nav.setAttribute("aria-label", "同じジャンルの前後の作品");
  nav.append(slot(newer, "\u2190 新しい作品", "prev"), slot(older, "古い作品 \u2192", "next")); // 左: 新しい作品 / 右: 古い作品
  return nav;
}

// 「ランダムな作品へ」のリンク(いま見ている作品は選ばれないよう、exclude で渡す)
function makeRandomLink(w) {
  const p = el("p", "random-wrap");
  const a = el("a", "more-link", "ランダムな作品へ \u2192");
  a.href = "random.html?exclude=" + encodeURIComponent(w.id);
  p.appendChild(a);
  return p;
}

// 共通のタグが多い作品(最大4件)。そのジャンルのほとんどの作品についているタグは手がかりにならないので無視する
const RELATED_COUNT = 4;
function makeRelated(w, works) {
  const own = [...new Set((w.tags || []).map(norm))];
  if (!own.length) return null;

  const same = works.filter((x) => x.type === w.type);
  const freq = new Map();
  same.forEach((x) => new Set((x.tags || []).map(norm)).forEach((t) => freq.set(t, (freq.get(t) || 0) + 1)));
  const useful = own.filter((t) => !(same.length >= 5 && (freq.get(t) || 0) / same.length >= 0.8));
  if (!useful.length) return null;

  const scored = works
    .filter((x) => x.id !== w.id)
    .map((x) => {
      const tags = new Set((x.tags || []).map(norm));
      return { x, score: useful.filter((t) => tags.has(t)).length };
    })
    .filter((s) => s.score > 0)
    // 共通のタグが多い順。同じ数なら新しい順(works が新しい順なので、安定ソートでそのまま保たれる)
    .sort((a, b) => b.score - a.score)
    .slice(0, RELATED_COUNT);
  if (!scored.length) return null;

  const box = el("section", "related");
  box.appendChild(el("h2", null, "関連する作品"));
  const grid = el("div", "work-grid");
  grid.append(...scored.map((s) => makeCard(s.x)));
  box.appendChild(grid);
  return box;
}

async function initDetail() {
  const box = document.getElementById("work-detail");
  try {
    const { works } = await loadAll();
    const id = new URLSearchParams(location.search).get("id");
    const w = works.find((x) => x.id === id);
    if (!w) {
      box.replaceChildren(el("p", "notice", "作品が見つかりませんでした。"));
      return;
    }
    document.title = w.title + " | " + SITE_NAME;

    // アクセス解析: 作品ごとの閲覧を数える(js/analytics.js)
    if (window.siteAnalytics) window.siteAnalytics.view("/work/" + w.id, w.title);

    // 「戻る」は、その作品のジャンルの一覧へ
    const back = document.getElementById("work-back");
    if (back) {
      back.href = "works.html?type=" + encodeURIComponent(w.type);
      back.textContent = "← " + typeLabel(w.type) + "の一覧へ";
    }

    const meta = el("div", "work-meta");
    meta.append(el("span", "badge", typeLabel(w.type)), el("span", null, w.date || ""));

    const parts = [meta, el("h1", null, w.title), ...buildBody(w), makeShare(w)];
    const neighbors = makeNeighbors(w, works);
    if (neighbors) parts.push(neighbors);
    const related = makeRelated(w, works);
    if (related) parts.push(related);
    parts.push(makeRandomLink(w));

    box.replaceChildren(...parts);
  } catch (err) {
    showError(box, err);
  }
}

if (document.getElementById("work-list")) initList();
if (document.getElementById("top-latest") || document.getElementById("top-genres")) initTop();
if (document.getElementById("work-detail")) initDetail();

// random.html: 作品をランダムに1つ選んで、その作品ページへ移動する(戻るボタンで、この中継ページに戻らないよう replace)
async function initRandom() {
  const msg = document.getElementById("random-redirect");
  try {
    const { works } = await loadAll();
    const ex = new URLSearchParams(location.search).get("exclude");
    const pool = works.filter((w) => w.id !== ex);
    const list = pool.length ? pool : works;
    if (!list.length) throw new Error("作品がありません");
    const w = list[Math.floor(Math.random() * list.length)];
    location.replace("work.html?id=" + encodeURIComponent(w.id));
  } catch (e) {
    msg.textContent = "作品を読み込めませんでした。時間をおいて、もう一度お試しください。";
  }
}
if (document.getElementById("random-redirect")) initRandom();
