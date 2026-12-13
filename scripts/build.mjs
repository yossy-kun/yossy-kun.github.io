// 公開用フォルダ(_site)を作るスクリプト。GitHub Actions が、サイトを公開するたびに自動で実行します。
//   1. サイトのファイルを _site にコピーする(scripts / tools / .github などは入れない)
//   2. 作品ごとの「シェア用ページ」 _site/s/作品ID.html を作る(Xなどでシェアされたときのカード用)
//   3. 検索エンジン向けの _site/sitemap.xml を作る
// 作ったファイルは公開サイトにだけ入り、リポジトリには残りません。
// 手元で試すとき: node scripts/build.mjs (Node.js 18以上)
import fs from "node:fs";
import path from "node:path";

// ★ 公開URLが変わったら、ここを直す(最後に / を付ける)
const SITE_URL = "https://yossy-kun.github.io/";
const SITE_NAME = "YOSSY Garage";
const OUT = "_site";
const FALLBACK_IMAGE = "ogp.png"; // 作品のサムネが使えないときのカード画像(1200×630)
const SKIP = new Set(["node_modules", "scripts", "tools", OUT, "README.md", "LICENSE", "package.json", "package-lock.json"]);

let errors = 0;
const error = (m) => { errors++; console.log("::error::" + m); };
const warn = (m) => console.log("::warning::" + m);

// ---------- 1. コピー ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const name of fs.readdirSync(".")) {
  if (name.startsWith(".") || SKIP.has(name)) continue; // .git / .github などの「.」で始まるものも入れない
  fs.cpSync(name, path.join(OUT, name), { recursive: true });
}

// ---------- データの読み込み ----------
function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch (e) {
    error(file + " を読めません。カンマの付け忘れ・付けすぎなどを確認してください: " + e.message);
    return null;
  }
}
const works = readJson("data/works.json");
if (!Array.isArray(works)) {
  if (works) error("data/works.json の最上位が [ ] の配列になっていません");
  process.exit(1);
}

// ---------- 画像の大きさ(縦横比の判定用) ----------
function imageSize(buf) {
  try {
    if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }; // PNG
    if (buf.toString("ascii", 0, 3) === "GIF") return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
    if (buf[0] === 0xff && buf[1] === 0xd8) { // JPEG
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const m = buf[i + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
        i += 2 + buf.readUInt16BE(i + 2);
      }
    }
    if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") { // WebP
      const t = buf.toString("ascii", 12, 16);
      if (t === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
      if (t === "VP8L") { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
      if (t === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    }
  } catch (e) { /* 読めない画像は、サイズ不明として扱う */ }
  return null;
}
function sizeOf(file) {
  try { return imageSize(fs.readFileSync(file)); } catch (e) { return null; }
}

// ---------- 2. 作品ごとのシェア用ページ ----------
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function describe(w) {
  let t = (w.summary || "").trim();
  if (!t) t = String(w.description || "").split("\n").find((l) => l.trim()) || "";
  t = t.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim(); // [表示名](URL) は表示名だけにする
  return t.length > 120 ? t.slice(0, 119) + "…" : t || SITE_NAME + "の作品です。";
}

fs.mkdirSync(path.join(OUT, "s"), { recursive: true });
const seen = new Set();
let nTall = 0, nFallback = 0;
works.forEach((w, i) => {
  const label = w && w.id ? w.id : (i + 1) + "番目の作品";
  if (!w || typeof w !== "object") return error(label + ": 作品のデータが { } になっていません");
  if (!w.id || !/^[a-z0-9_-]+$/.test(w.id)) return error(label + ": id は半角の小文字英数字と - _ だけにしてください");
  if (seen.has(w.id)) return error(label + ": id が重複しています");
  seen.add(w.id);
  if (!w.title) return error(label + ": title がありません");

  // カード画像: 作品のサムネ。使えなければ ogp.png
  let imgPath = w.thumbnail, dim = imgPath ? sizeOf(imgPath) : null;
  if (!dim) {
    if (imgPath) warn(label + ": サムネ画像を読めないため、共通のカード画像(" + FALLBACK_IMAGE + ")を使います: " + imgPath);
    imgPath = FALLBACK_IMAGE; dim = sizeOf(FALLBACK_IMAGE); nFallback++;
  }
  const img = imgPath && fs.existsSync(imgPath) ? new URL(imgPath, SITE_URL).href : "";
  // 横長なら大きい画像のカード、縦長・正方形に近い画像は小さい画像のカード(大きいカードだと真ん中しか写らないため)
  const large = !dim || dim.w / dim.h >= 1.3;
  if (!large) nTall++;

  const idq = encodeURIComponent(w.id);
  const to = "../work.html?id=" + idq;
  const title = w.title + " | " + SITE_NAME, desc = describe(w);
  const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<!-- シェア用ページ(自動で作られたファイル): カードの情報だけを持ち、作品ページへ移動します -->
<meta name="robots" content="noindex">
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${esc(SITE_NAME)}">
<meta property="og:locale" content="ja_JP">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${img ? `<meta property="og:image" content="${esc(img)}">\n` : ""}${img && dim ? `<meta property="og:image:width" content="${dim.w}">\n<meta property="og:image:height" content="${dim.h}">\n` : ""}${img ? `<meta property="og:image:alt" content="${esc(w.title)}">\n` : ""}<meta name="twitter:card" content="${large ? "summary_large_image" : "summary"}">
<meta http-equiv="refresh" content="0;url=${to}">
<script>location.replace("${to}");</script>
</head>
<body>
<p><a href="${to}">作品ページへ移動します…</a></p>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT, "s", w.id + ".html"), html);
});

// ---------- 3. sitemap.xml ----------
const ymd = (d) => (/^\d{4}\/\d{2}\/\d{2}$/.test(d || "") ? d.replace(/\//g, "-") : "");
const latest = works.map((w) => ymd(w && w.date)).filter(Boolean).sort().pop() || "";
const url = (loc, last) => `  <url>\n    <loc>${esc(loc)}</loc>\n${last ? `    <lastmod>${last}</lastmod>\n` : ""}  </url>\n`;
let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
for (const [file, p] of [["index.html", ""], ["works.html", "works.html"], ["about.html", "about.html"], ["terms.html", "terms.html"]]) {
  if (fs.existsSync(file)) xml += url(SITE_URL + p, file === "index.html" || file === "works.html" ? latest : "");
}
for (const id of seen) {
  const w = works.find((x) => x && x.id === id);
  xml += url(SITE_URL + "work.html?id=" + encodeURIComponent(id), ymd(w.date));
}
xml += "</urlset>\n";
fs.writeFileSync(path.join(OUT, "sitemap.xml"), xml);

// ---------- 結果 ----------
console.log(`シェア用ページ ${seen.size}件(うち小さいカード ${nTall}件、共通画像 ${nFallback}件)と sitemap.xml を作りました → ${OUT}/`);
if (errors) {
  console.log(`エラーが ${errors}件あるため、公開を中止します。上のエラーを直してから、もう一度送ってください。`);
  process.exit(1);
}
