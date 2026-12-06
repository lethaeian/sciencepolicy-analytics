/* ブクログのデータを地図用の本の形にする。
 *
 * 本の形: { id, title, author, read_at "YYYY-MM-DD" | "", added_at, rating 0〜5, pages, genre, year, country,
 *           isbn, asin, url, cover, tags, review, scores { real, logic, tone, eerie, cross, era, scale }, edited }
 */
"use strict";

const GENRES = ["ミステリ", "特殊設定ミステリ", "SF", "文芸", "ホラー・幻想", "ノンフィクション", "マンガ", "その他"];

// 位置を決める 7 つのものさし（0〜10）。両端の言葉は詳細のスライダーにも出す
const DIMS = {
  cross: ["王道", "越境", "ジャンルの決まりどおり ↔ 決まりをずらす・混ぜる"],
  logic: ["物語・人物", "謎・仕掛け", "何で読ませるか"],
  tone:  ["重い", "軽やか", "読み味の軽さ・ユーモア"],
  eerie: ["穏やか", "不穏・ダーク", "不気味さ・暗さ"],
  era:   ["過去", "未来", "舞台の時代"],
  scale: ["わたし", "人類・宇宙", "物語が扱う範囲"],
  real:  ["現実", "非現実", "現実そのまま 〜 特殊設定 〜 宇宙・異世界"],
};

// ジャンルごとの出発点。ここからタグの言葉で少し動かし、最後は本ごとに直せる
const BASE = {
  "ミステリ":         { real: 2, logic: 8, tone: 5, eerie: 5, cross: 3, era: 5, scale: 2 },
  "特殊設定ミステリ": { real: 6, logic: 8, tone: 5, eerie: 6, cross: 7, era: 5, scale: 3 },
  "SF":               { real: 9, logic: 5, tone: 4, eerie: 4, cross: 5, era: 8, scale: 7 },
  "文芸":             { real: 2, logic: 2, tone: 5, eerie: 3, cross: 4, era: 5, scale: 2 },
  "ホラー・幻想":     { real: 6, logic: 3, tone: 3, eerie: 9, cross: 6, era: 5, scale: 3 },
  "ノンフィクション": { real: 0, logic: 6, tone: 5, eerie: 2, cross: 3, era: 5, scale: 5 },
  "マンガ":           { real: 5, logic: 4, tone: 7, eerie: 3, cross: 5, era: 5, scale: 4 },
  "その他":           { real: 3, logic: 4, tone: 5, eerie: 3, cross: 4, era: 5, scale: 3 },
};
const NUDGES = [
  [/ユーモア|コメディ|笑|爽快|軽快|ほのぼの|日常の謎/, { tone: +3, eerie: -2 }],
  [/ダーク|不穏|イヤミス|鬱|残酷|狂気|怪談|ホラー/, { eerie: +3, tone: -2 }],
  [/本格|トリック|密室|館|叙述/, { logic: +2, cross: -1 }],
  [/特殊設定|ループ|タイムリープ|異能/, { real: +3, cross: +2 }],
  [/宇宙|銀河|人類|文明|地球/, { scale: +3, real: +2 }],
  [/未来|近未来|AI|ロボット|ディストピア/, { era: +3 }],
  [/歴史|時代小説|戦国|江戸|明治|古代|中世/, { era: -4, real: -1 }],
  [/恋愛|家族|青春|自伝|エッセイ|私小説/, { scale: -2, logic: -2 }],
  [/ファンタジー|異世界|魔法/, { real: +4, cross: +1 }],
  [/警察|刑事|ハードボイルド|社会派/, { real: -2, tone: -1 }],
  [/幻想|奇想|不条理|実験/, { cross: +3, real: +2 }],
];

const hashStr = s => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return h; };
const clamp10 = v => Math.max(0, Math.min(10, v));

function guessGenre(text, ccode) {
  const t = text || "";
  if (/特殊設定/.test(t)) return "特殊設定ミステリ";
  if (/ミステリ|ミステリー|推理|探偵|本格|警察小説/.test(t)) return "ミステリ";
  if (/SF|ＳＦ|サイエンス・?フィクション|スペースオペラ/i.test(t)) return "SF";
  if (/ホラー|怪談|幻想|怪奇|ファンタジー/.test(t)) return "ホラー・幻想";
  if (/漫画|マンガ|コミック|まんが/.test(t)) return "マンガ";
  if (/ノンフィクション|新書|ビジネス|経済|歴史|科学|評論|エッセイ|随筆|実用|哲学|社会|自己啓発|ルポ|伝記|技術|IT|心理|教育/.test(t)) return "ノンフィクション";
  if (/小説|文学|文芸|文庫/.test(t)) return "文芸";
  // Cコード（C + 対象 + 形態 + 内容 2 桁）の内容で決める
  const m = /^C?\d{2}(\d{2})$/.exec(ccode || "");
  if (m) {
    const c = +m[1];
    if (c === 79) return "マンガ";
    if (c >= 90) return "文芸";
    if (c >= 0 && c < 90) return "ノンフィクション";
  }
  return t ? "その他" : "文芸";
}

function estimateScores(b) {
  const base = { ...(BASE[b.genre] || BASE["その他"]) };
  const text = [b.genre, ...(b.tags || []), b.category || "", b.title || ""].join(" ");
  for (const [re, d] of NUDGES) if (re.test(text)) for (const k in d) base[k] += d[k];
  // 同じジャンルの本が一点に重ならないよう、本ごとに決まった小さなずれを足す
  for (const k in base) base[k] = clamp10(Math.round((base[k] + ((Math.abs(hashStr(b.id + k)) % 300) / 100 - 1.5)) * 10) / 10);
  return base;
}

function finishBook(b) {
  b.id = b.id || "h" + Math.abs(hashStr((b.title || "") + "|" + (b.author || "")));
  b.title = (b.title || "（題名なし）").trim();
  b.author = (b.author || "").replace(/\s*[（(](著|作|編|訳|著者)[)）]/g, "").split(/[,、/／]/)[0].trim() || "（作者不明）";
  b.read_at = b.read_at || "";
  b.rating = Math.max(0, Math.min(5, +b.rating || 0));
  b.pages = +b.pages || 0;
  b.year = +b.year || 0;
  b.tags = b.tags || [];
  b.genre = GENRES.includes(b.genre) ? b.genre : guessGenre([b.genre, b.category, ...b.tags].join(" "), b.ccode);
  b.country = b.country || "";
  if (!b.scores || Object.keys(DIMS).some(k => typeof b.scores[k] !== "number")) { b.scores = estimateScores(b); b.edited = false; }
  if (!b.isbn && b.asin && /^\d{9}[\dX]$/i.test(b.asin)) b.isbn = isbn10to13(b.asin);
  if (!b.url && b.asin) b.url = `https://booklog.jp/item/1/${b.asin}`;
  return b;
}

function isbn10to13(i10) {
  const core = "978" + i10.slice(0, 9);
  const sum = [...core].reduce((s, d, i) => s + +d * (i % 2 ? 3 : 1), 0);
  return core + ((10 - sum % 10) % 10);
}

// ---- CSV ----
function decodeText(buf) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^﻿/, ""); }
  catch (e) { return new TextDecoder("shift_jis").decode(buf); }
}
function parseCSV(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ""));
}

// ブクログの CSV の列（見出しの行が無い書き出しのときはこの順）
const BOOKLOG_COLS = ["サービスID", "アイテムID", "13桁ISBN", "カテゴリ", "評価", "読書状況", "レビュー", "タグ",
  "読書メモ(非公開)", "登録日時", "読了日", "タイトル", "作者名", "出版社名", "発行年", "ジャンル", "ページ数", "価格"];
const COL_ALIASES = {
  asin: ["アイテムID", "ASIN"], isbn: ["13桁ISBN", "ISBN", "ISBN13"], category: ["カテゴリ"], rating: ["評価"],
  status: ["読書状況", "ステータス"], review: ["レビュー", "感想"], tags: ["タグ"], added: ["登録日時", "登録日"],
  read: ["読了日", "読み終わった日"], title: ["タイトル", "書名"], author: ["作者名", "著者", "著者名"],
  publisher: ["出版社名", "出版社"], year: ["発行年", "出版年"], genre: ["ジャンル"], pages: ["ページ数"],
};
const dateOnly = s => { const m = /(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})/.exec(s || ""); return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : ""; };

function fromBooklogCSV(text) {
  const rows = parseCSV(text);
  if (!rows.length) throw new Error("CSV が空でした");
  const hasHeader = rows[0].some(c => /タイトル|ISBN|書名|アイテムID/.test(c));
  const header = hasHeader ? rows.shift().map(c => c.trim()) : BOOKLOG_COLS;
  const idx = {};
  for (const [k, names] of Object.entries(COL_ALIASES)) idx[k] = header.findIndex(h => names.includes(h));
  const get = (r, k) => idx[k] >= 0 ? (r[idx[k]] || "").trim() : "";
  const all = rows.map(r => ({
    id: get(r, "asin") ? "bl-" + get(r, "asin") : "",
    asin: get(r, "asin"), isbn: get(r, "isbn").replace(/[^\dX]/gi, ""),
    title: get(r, "title"), author: get(r, "author"), rating: +get(r, "rating") || 0,
    status: get(r, "status"), review: get(r, "review"),
    tags: get(r, "tags").split(/[,\s、]+/).filter(Boolean), category: get(r, "category"),
    added_at: dateOnly(get(r, "added")), read_at: dateOnly(get(r, "read")),
    year: parseInt(get(r, "year")) || 0, genre: get(r, "genre"), pages: parseInt(get(r, "pages")) || 0,
    publisher: get(r, "publisher"),
  })).filter(b => b.title);
  // 「読み終わった」本だけを地図にのせる（状況の列が無い・空なら読了日で判断）
  const read = all.filter(b => /読み終/.test(b.status) || (!b.status && b.read_at));
  const list = (read.length ? read : all).map(finishBook);
  return { books: list, skipped: all.length - list.length };
}

// ---- 書き出した JSON（このアプリ、または同じ形の books.json） ----
function fromJSON(text) {
  const d = JSON.parse(text);
  const arr = Array.isArray(d) ? d : d.books;
  if (!Array.isArray(arr)) throw new Error("本の一覧が見つかりませんでした");
  return { books: arr.filter(b => b && b.title).map(b => finishBook({ ...b })), skipped: 0 };
}

// ---- 本棚の画面から（ブックマークレット）や、公開本棚の API から ----
function fromScraped(list) {
  const seen = new Set();
  return list.map((x, i) => {
    const asin = x.asin || (/\/item\/\d+\/([^/?#]+)/.exec(x.url || "") || [])[1] || "";
    return finishBook({
      id: asin ? "bl-" + asin : "", asin, url: x.url, title: x.title, author: x.author || "",
      cover: (x.cover || x.image || "").replace(/^http:/, "https:"), rating: +x.rating || 0,
      read_at: dateOnly(x.read_at || x.read || ""), added_at: "", order: i, genre: x.genre || x.catalog || "",
      tags: x.tags || [],
    });
  }).filter(b => !seen.has(b.id) && seen.add(b.id));
}

// 公開本棚のブログパーツ用 API（JSONP）。v2 → 旧版の順に試す
function jsonp(url, ms = 9000) {
  return new Promise((ok, ng) => {
    const cb = "__bookmap_cb" + Date.now() + Math.floor(Math.random() * 1000);
    const s = document.createElement("script");
    const done = () => { delete window[cb]; s.remove(); clearTimeout(t); };
    const t = setTimeout(() => { done(); ng(new Error("応答がありませんでした")); }, ms);
    window[cb] = d => { done(); ok(d); };
    s.onerror = () => { done(); ng(new Error("読み込めませんでした")); };
    s.src = url + (url.includes("?") ? "&" : "?") + "callback=" + cb;
    document.head.appendChild(s);
  });
}
async function fromBooklogUser(id) {
  id = encodeURIComponent(id.trim());
  const urls = [`https://api.booklog.jp/v2/json/${id}?count=10000`, `https://api.booklog.jp/json/${id}?count=10000`];
  let last;
  for (const u of urls) {
    try {
      const d = await jsonp(u);
      const books = Array.isArray(d) ? d : (d.books || d.items || []);
      if (books.length) return { books: fromScraped(books), skipped: 0, name: d.tana && (d.tana.name || d.tana.account) };
      last = new Error("本棚が空か、公開されていません");
    } catch (e) { last = e; }
  }
  throw last;
}

// ---- 表紙・刊行年・ページ数を補う（openBD → Google Books） ----
async function enrichBooks(books, onUpdate) {
  const need = books.filter(b => b.isbn && b.isbn.length === 13 && (!b.cover || !b.year || !b.pages));
  for (let i = 0; i < need.length; i += 100) {
    const chunk = need.slice(i, i + 100);
    try {
      const r = await fetch("https://api.openbd.jp/v1/get?isbn=" + chunk.map(b => b.isbn).join(","));
      const data = await r.json();
      data.forEach((d, k) => {
        if (!d) return;
        const b = chunk[k], s = d.summary || {};
        const dd = (d.onix && d.onix.DescriptiveDetail) || {};
        if (!b.cover && s.cover) b.cover = s.cover;
        if (!b.year && s.pubdate) b.year = parseInt(s.pubdate.slice(0, 4)) || 0;
        const ext = (dd.Extent || []).find(e => e.ExtentValue);
        if (!b.pages && ext) b.pages = +ext.ExtentValue || 0;
        const cc = (dd.Subject || []).find(x => x.SubjectSchemeIdentifier === "78");
        if (cc && !b.ccode) {
          b.ccode = cc.SubjectCode;
          if (!b.country && /^\d{2}9[78]$/.test(cc.SubjectCode)) b.country = "海外";
        }
      });
      onUpdate(chunk);
    } catch (e) { console.warn("openBD", e); }
  }
  const still = books.filter(b => b.isbn && !b.cover).slice(0, 80);
  for (const b of still) {
    try {
      const r = await fetch("https://www.googleapis.com/books/v1/volumes?q=isbn:" + b.isbn);
      if (!r.ok) break;  // 回数の上限などで断られたら、残りは描いた表紙のまま
      const d = await r.json();
      const v = d.items && d.items[0] && d.items[0].volumeInfo;
      if (v) {
        if (v.imageLinks && v.imageLinks.thumbnail) b.cover = v.imageLinks.thumbnail.replace(/^http:/, "https:");
        if (!b.pages && v.pageCount) b.pages = v.pageCount;
        if (!b.year && v.publishedDate) b.year = parseInt(v.publishedDate) || 0;
        onUpdate([b]);
      }
    } catch (e) { console.warn("Google Books", e); break; }
    await new Promise(r => setTimeout(r, 120));
  }
}

// ---- ブックマークレット：ブクログの画面に出ている本を集めて、このページに渡す ----
function bookmarkletSource(appUrl) {
  const body = `(()=>{const A=${JSON.stringify(appUrl)};if(!/(^|\\.)booklog\\.jp$/.test(location.hostname)){location.href=A;return}` +
    `const m=new Map();document.querySelectorAll('a[href*="/item/"]').forEach(a=>{const k=/\\/item\\/\\d+\\/([^\\/?#]+)/.exec(a.pathname);if(!k)return;` +
    `const r=m.get(k[1])||{asin:k[1],url:a.href};const i=a.querySelector('img');if(i){r.cover=r.cover||i.currentSrc||i.src;r.title=r.title||i.alt||i.title}` +
    `const t=(a.getAttribute('title')||a.textContent||'').trim();if(t&&!r.title)r.title=t;m.set(k[1],r)});` +
    `const books=[...m.values()].filter(b=>b.title);if(!books.length){alert('この画面に本が見つかりませんでした。本棚のページで押してください。');return}` +
    `const w=window.open(A+'#from=booklog','bookmap');const o=new URL(A).origin;let n=0;` +
    `const iv=setInterval(()=>{try{w.postMessage({type:'bookmap-import',source:location.href,books},o)}catch(e){}if(++n>60)clearInterval(iv)},300);` +
    `addEventListener('message',e=>{if(e.origin===o&&e.data==='bookmap-ok')clearInterval(iv)})})()`;
  return "javascript:" + encodeURIComponent(body);
}
