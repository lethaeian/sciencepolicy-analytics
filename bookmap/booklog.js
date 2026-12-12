/* ブクログのデータを地図用の本の形にする。
 *
 * 本の形: { id, title, author, read_at "YYYY-MM-DD" | "", added_at, rating 0〜5, pages, genre, year, country,
 *           isbn, asin, url, cover, tags, review, note, scores { tech, power, fiction, era, violence, subject }, edited }
 */
"use strict";

const GENRES = ["SF", "技術と社会", "歴史・政治", "科学・哲学", "芸術・文化", "ノンフィクション", "ミステリ", "文芸", "ホラー・幻想", "マンガ", "その他"];

// 位置を決める 6 つのものさし（0〜10）。
// kotabooksid の本棚（三体・虐殺器官・ジェノサイド・鯨と原子炉・軍事研究を哲学する・アンディ・ウィアー・郡司ペギオ幸夫・
// カレン・バラッド・AIという名の鏡・ジェイムズ…）を読み解いて立てた。
// 柱は三本：「技術と力は誰のものか」「科学・知性・時間そのものの仕組み」、そして近ごろ太くなった「人がどう見て、どう生きるか」。
const DIMS = {
  tech:     ["可能性", "危うさ", "技術をどう描くか：未来をひらく道具 ↔ 支配・破局の装置"],
  power:    ["市民・個人", "国家・文明", "力の担い手：一人ひとりやコモン ↔ 国家・帝国・文明そのもの"],
  fiction:  ["事実・記録", "思考実験", "史実や調査で迫る ↔ 物語の仮定で迫る"],
  era:      ["過去を検証", "未来を構想", "時間の向き：起きたことを問い直す ↔ これから起きることを想像する"],
  violence: ["静かな問い", "暴力・破局", "戦争・虐殺・文明の滅亡がどれだけ中心にあるか"],
  subject:  ["社会・制度", "自然・知性", "何を問うか：国家や制度や歴史 ↔ 物理・生命・心・時間"],
};

// ジャンルごとの出発点。ここから題名やタグの言葉で少し動かし、最後は本ごとに直せる
const BASE = {
  "SF":               { tech: 6, power: 7, fiction: 9, era: 8, violence: 6, subject: 8 },
  "技術と社会":       { tech: 6.5, power: 5.5, fiction: 1, era: 6, violence: 2.5, subject: 3 },
  "歴史・政治":       { tech: 5, power: 7, fiction: 1, era: 2, violence: 6, subject: 1 },
  "科学・哲学":       { tech: 4.5, power: 1.5, fiction: 2, era: 5, violence: 0.5, subject: 9 },
  "芸術・文化":       { tech: 4.5, power: 3, fiction: 2, era: 4.5, violence: 2, subject: 4 },
  "ノンフィクション": { tech: 5, power: 5, fiction: 1, era: 4, violence: 3, subject: 4 },
  "ミステリ":         { tech: 4, power: 2, fiction: 7, era: 5, violence: 6, subject: 3 },
  "文芸":             { tech: 4, power: 2, fiction: 7, era: 5, violence: 3, subject: 3 },
  "ホラー・幻想":     { tech: 5, power: 2.5, fiction: 8.5, era: 5, violence: 7, subject: 5 },
  "マンガ":           { tech: 5, power: 4, fiction: 8, era: 5, violence: 4, subject: 5 },
  "その他":           { tech: 5, power: 4, fiction: 4, era: 5, violence: 3, subject: 5 },
};
const NUDGES = [
  [/技術|テクノ|AI|人工知能|デジタル|原子力|原子炉|電力|監視|サイバー|情報/, { tech: +1.5 }],
  [/民主|コモン|市民|多元|協働|自治/, { power: -2, tech: -1.5 }],
  [/国家|帝国|総動員|軍|ファシズム|独裁|専制/, { power: +2, violence: +1 }],
  [/虐殺|ホロコースト|ジェノサイド|戦争|破局|滅亡|核/, { violence: +3 }],
  [/宇宙|文明|人類|銀河|地球/, { power: +2.5, era: +1 }],
  [/未来|近未来|2\d{3}年/, { era: +2 }],
  [/歴史|戦前|戦後|明治|大正|昭和|近代|史/, { era: -3 }],
  [/家族|恋愛|青春|自伝|エッセイ|私小説|日記/, { power: -3, violence: -2 }],
  [/量子|物理|生命|進化|意識|知能|知性|時間|宇宙|数学/, { subject: +2 }],
  [/制度|政治|国家|法|経済|民主|歴史/, { subject: -2 }],
];

// kotabooksid の本棚の読み解き（ISBN-10 ごと）。原著の年・ジャンル・位置・ひとこと
const READINGS = {
  "4087213692": { year: 2025, genre: "技術と社会", scores: { tech: 3, power: 2.5, fiction: 1.5, era: 8.5, violence: 1.5, subject: 1 },
    note: "技術を国家や巨大企業の手から市民の側へ取り戻す、という処方箋の本。棚の中でただ一冊、「可能性 × 市民」の角にいる。" },
  "4040824954": { genre: "歴史・政治", scores: { tech: 5, power: 7.5, fiction: 0.5, era: 2.5, violence: 8, subject: 0.5 },
    note: "技術ではなく国家と記憶の本。ドイツとイスラエルが、加害と犠牲の関係をどう引き受け損ねたかを追う。" },
  "4150124752": { year: 2004, author: "劉慈欣", genre: "SF", scores: { tech: 7, power: 6.5, fiction: 9, era: 6, violence: 7, subject: 7.5 },
    note: "球電を兵器にしようとする研究者たちの話。科学の発見が、そのまま軍の力になる。" },
  "4150124345": { year: 2008, author: "劉慈欣", genre: "SF", scores: { tech: 7, power: 9, fiction: 9.5, era: 5.5, violence: 7, subject: 7 },
    note: "文化大革命から始まり、異星文明に「科学の進歩を止められる」話へ。技術は文明どうしの力くらべの道具。" },
  "4150124426": { year: 2008, author: "劉慈欣", genre: "SF", scores: { tech: 7.5, power: 9.5, fiction: 9.5, era: 8, violence: 8.5, subject: 5.5 },
    note: "暗黒森林。宇宙の文明は互いに見つかれば撃たれる、という冷たい社会学。" },
  "4150124434": { year: 2008, author: "劉慈欣", genre: "SF", scores: { tech: 7.5, power: 9.5, fiction: 9.5, era: 8.5, violence: 8.5, subject: 5 },
    note: "抑止としての「呪文」。一人の人間が文明の安全を握る。" },
  "4150124493": { year: 2010, author: "劉慈欣", genre: "SF", scores: { tech: 7, power: 10, fiction: 10, era: 9.5, violence: 9.5, subject: 7 },
    note: "抑止が崩れたあとの人類。時間のスケールが一気に広がる。" },
  "4150124507": { year: 2010, author: "劉慈欣", genre: "SF", scores: { tech: 7, power: 10, fiction: 10, era: 10, violence: 9.5, subject: 8 },
    note: "宇宙そのものの終わりまで。棚の中でいちばん「未来 × 文明 × 破局」の端。" },
  "4150309841": { year: 2007, author: "伊藤計劃", genre: "SF", scores: { tech: 9, power: 7, fiction: 8, era: 7.5, violence: 9.5, subject: 3.5 },
    note: "監視と追跡の行き届いた近未来で、言葉の文法が虐殺を起こす。技術の「危うさ」をいちばん鋭く描く一冊。" },
  "4314008172": { year: 1986, author: "ラングドン・ウィナー", genre: "技術と社会", scores: { tech: 8.5, power: 6, fiction: 0.5, era: 4.5, violence: 3, subject: 2.5 },
    note: "「人工物に政治はあるか」。技術は中立な道具ではなく、作りの中に力の配分を埋め込む、という古典。" },
  "4622098768": { author: "山本義隆", genre: "技術と社会", scores: { tech: 9, power: 9, fiction: 0.5, era: 1.5, violence: 6, subject: 1.5 },
    note: "戦時日本の電力国家管理を軸に、技術官僚と国家総動員の結びつきを掘る。『三体』や『虐殺器官』が物語で描く「技術と国家」を、史実で追う本。" },
};

Object.assign(READINGS, {
  "4048741837": { year: 2011, author: "高野和明", genre: "SF", scores: { tech: 6, power: 8, fiction: 8.5, era: 6.5, violence: 9, subject: 6.5 },
    note: "人類より賢い新しい種が生まれたら、国家はそれを消しにかかる。『虐殺器官』と同じく、ジェノサイドを国家の論理として描く。" },
  "4150119716": { year: 2011, author: "アンディ・ウィアー", genre: "SF", scores: { tech: 1.5, power: 1.5, fiction: 8, era: 7, violence: 1.5, subject: 8.5 },
    note: "火星に一人取り残された植物学者が、科学と工夫だけで生き延びる。技術は支配の道具ではなく、生きるための道具。三体と真逆の端にいる。" },
  "4152100702": { year: 2021, author: "アンディ・ウィアー", genre: "SF", scores: { tech: 2, power: 4.5, fiction: 9, era: 8, violence: 2, subject: 9 },
    note: "記憶を失った理科教師が、太陽を蝕む微生物から人類を救いに行く。文明の危機を、一人の科学で解く。" },
  "4152100710": { year: 2021, author: "アンディ・ウィアー", genre: "SF", scores: { tech: 2, power: 4, fiction: 9, era: 8, violence: 1.5, subject: 9 },
    note: "出会った異星人と手を組む。『三体』の暗黒森林とは正反対の答えで、棚の中でいちばん希望の側にいる宇宙SF。" },
  "4065145139": { year: 2019, author: "郡司ペギオ幸夫", genre: "科学・哲学", scores: { tech: 4.5, power: 1, fiction: 1.5, era: 5, violence: 0.5, subject: 9.5 },
    note: "人工知能とも自然知能とも違う、知覚の外からやってくるものを受け入れる「天然知能」を論じる。知性を、力ではなく開かれ方の側から問う。" },
  "4062584220": { year: 2008, author: "郡司ペギオ幸夫", genre: "科学・哲学", scores: { tech: 4.5, power: 1, fiction: 2, era: 5, violence: 0.5, subject: 10 },
    note: "デジャブ、因果、量子論から「時間とは何か」を考える。棚のもう一本の柱、「科学と知性そのもの」のいちばん奥。" },
});

// 2026年12月に足された本
Object.assign(READINGS, {
  "4309209289": { year: 2024, author: "パーシヴァル・エヴェレット", genre: "文芸", scores: { tech: 5, power: 5, fiction: 8.5, era: 1.5, violence: 7.5, subject: 1 },
    note: "『ハックルベリー・フィンの冒険』を、逃亡奴隷ジムの側から語り直す。言葉を奪われた者が自分の言葉を取り戻す話で、『虐殺器官』とは逆向きに「言葉と暴力」を描く。" },
  "4807920847": { year: 2024, author: "シャノン・ヴァロー", genre: "技術と社会", scores: { tech: 7, power: 4.5, fiction: 0.5, era: 7.5, violence: 2, subject: 6 },
    note: "AIは未来を考える機械ではなく、過去のデータを映す鏡だ、という論。技術の危うさを、支配ではなく「人間らしさを見失うこと」の側から問う。" },
  "4409031252": { year: 2007, author: "カレン・バラッド", genre: "科学・哲学", scores: { tech: 4, power: 2, fiction: 1, era: 5, violence: 1.5, subject: 9.5 },
    note: "量子物理学から、言葉と物質、人間と人間でないものは前もって分かれていない、と論じるニュー・マテリアリズムの大著。郡司ペギオ幸夫の隣、「自然・知性」の奥にいる。" },
  "4812221293": { year: 2022, author: "出口康夫", genre: "技術と社会", scores: { tech: 8, power: 8, fiction: 0.5, era: 6.5, violence: 7, subject: 2 },
    note: "科学技術のデュアルユース（軍民両用）を、原子力・宇宙・生命科学・サイバー・自律型兵器から論じる論集。三体や虐殺器官が物語で描いた「科学が軍の力になる」問題を、いまの研究と政策の現場で考える。" },
  "4778341465": { author: "こだま", genre: "文芸", scores: { tech: 5, power: 0.5, fiction: 1, era: 3, violence: 3, subject: 1.5 },
    note: "わからないまま、母と生きる日々を書いたエッセイ。国家も文明も出てこない、棚の中でいちばん「わたし」の側にいる一冊。" },
  "4326153407": { year: 1983, author: "ヴィレム・フルッサー", genre: "技術と社会", scores: { tech: 7, power: 5.5, fiction: 1, era: 5.5, violence: 0.5, subject: 6 },
    note: "カメラを「装置」として読み、写真家は装置のプログラムの中で遊ぶ者だと論じる。『鯨と原子炉』と同じく、道具に埋め込まれた力を問う、写真の技術哲学。" },
  "4163920919": { year: 2024, author: "ルトガー・ブレグマン", genre: "ノンフィクション", scores: { tech: 4, power: 3.5, fiction: 0.5, era: 7, violence: 1.5, subject: 2 },
    note: "才能を、稼ぐためではなく世界を良くするために使え、という呼びかけ。技術や国家ではなく「自分がどう動くか」を問う一冊。" },
});

const hashStr = s => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return h; };
const clamp10 = v => Math.max(0, Math.min(10, v));

function guessGenre(text, ccode) {
  const t = text || "";
  if (/SF|ＳＦ|サイエンス・?フィクション|スペースオペラ|ハヤカワ文庫JA|創元SF/i.test(t)) return "SF";
  if (/ミステリ|ミステリー|推理|探偵|本格|警察小説/.test(t)) return "ミステリ";
  if (/ホラー|怪談|幻想|怪奇|ファンタジー/.test(t)) return "ホラー・幻想";
  if (/漫画|マンガ|コミック|まんが/.test(t)) return "マンガ";
  if (/写真|美術|芸術|アート|装飾|音楽|パンク|映画|デザイン|イメージ|ヴィジュアル|批評/.test(t) && !/テクノロジー|技術/.test(t)) return "芸術・文化";
  if (/哲学|量子|物理学|生命|意識|知能|時間論|認知|数学|選書メチエ/.test(t) && !/技術|テクノ/.test(t)) return "科学・哲学";
  if (/技術|テクノ|科学技術|AI|人工知能|デジタル|原子力|原子炉|情報社会|インターネット|プラットフォーム/.test(t)) return "技術と社会";
  if (/歴史|政治|戦争|ホロコースト|国家|外交|民主主義|帝国|戦後|戦前/.test(t)) return "歴史・政治";
  if (/ノンフィクション|新書|選書|ビジネス|経済|科学|評論|エッセイ|随筆|実用|哲学|社会|自己啓発|ルポ|伝記|IT|心理|教育/.test(t)) return "ノンフィクション";
  if (/小説|文学|文芸|文庫/.test(t)) return "文芸";
  // Cコード（C + 対象 + 形態 + 内容 2 桁）の内容で決める
  const m = /^C?\d{2}(\d{2})$/.exec(ccode || "");
  if (m) {
    const c = +m[1];
    if (c === 79) return "マンガ";
    if (c >= 90) return "文芸";
    if (c >= 20 && c < 40) return "歴史・政治";
    if (c >= 40 && c < 60) return "技術と社会";
    return "ノンフィクション";
  }
  return t.trim() ? "その他" : "文芸";
}

function estimateScores(b) {
  const base = { ...(BASE[b.genre] || BASE["その他"]) };
  const text = [b.genre, ...(b.tags || []), b.category || "", b.title || "", b.label || ""].join(" ");
  for (const [re, d] of NUDGES) if (re.test(text)) for (const k in d) base[k] += d[k];
  // 同じジャンルの本が一点に重ならないよう、本ごとに決まった小さなずれを足す
  for (const k in base) base[k] = clamp10(Math.round((base[k] + ((Math.abs(hashStr(b.id + k)) % 300) / 100 - 1.5)) * 10) / 10);
  return base;
}

// openBD などの「劉,慈欣,1963- 大森,望,1961-」のような著者欄から、最初の一人の名前を取り出す
function cleanAuthor(s) {
  let a = (s || "").trim().split(/\s+(?=\S+,)|[／/、]|\s{2,}/)[0] || "";
  a = a.replace(/\s*[（(](著|作|編|訳|著者|原作)[)）]/g, "").replace(/,?\s*\d{4}-(\d{4})?$/, "").trim();
  if (/^[A-Za-z' .-]+,[A-Za-z' .-]+$/.test(a)) { const [last, first] = a.split(","); return `${first.trim()} ${last.trim()}`; }
  a = a.replace(/[,，]/g, "").replace(/\s+/g, " ");
  const parts = a.split(" ");
  // 「綾辻 行人」のような姓と名の空き（どちらも漢字・かな 1〜3 字）はつなぐ。それ以外の空きは複数の著者の区切り
  if (parts.length === 2 && parts.every(p => /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々]{1,3}$/u.test(p))) return parts.join("");
  return parts[0];
}

function finishBook(b) {
  b.id = b.id || "h" + Math.abs(hashStr((b.title || "") + "|" + (b.author || "")));
  b.title = (b.title || "（題名なし）").trim();
  // 「(ハヤカワ文庫SF)」「(集英社新書)」のような叢書名は題名から外し、ジャンルの手がかりに回す
  const lab = /\s*[（(]([^()（）]*(文庫|新書|ブックス|選書|叢書|ノベルス)[^()（）]*)[)）]\s*$/.exec(b.title);
  if (lab) { b.label = lab[1]; b.title = b.title.slice(0, lab.index).trim(); }
  const rd = READINGS[b.asin] || READINGS[(b.id || "").replace(/^bl-/, "")];
  if (rd && !b.edited) {
    if (!b.author || b.author === "（作者不明）") b.author = rd.author || "";
    if (rd.year) b.year = rd.year;
    b.genre = rd.genre; b.note = rd.note; b.scores = { ...rd.scores }; b.reading = true;
  }
  b.author = cleanAuthor(b.author) || "（作者不明）";
  b.read_at = b.read_at || "";
  b.rating = Math.max(0, Math.min(5, +b.rating || 0));
  b.pages = +b.pages || 0;
  b.year = +b.year || 0;
  b.tags = b.tags || [];
  b.genre = GENRES.includes(b.genre) ? b.genre : guessGenre([b.genre, b.category, b.label, ...b.tags, b.title].join(" "), b.ccode);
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
    const asin = x.asin || (/\/(?:item|archives)\/\d+\/([^/?#]+)/.exec(x.url || "") || [])[1] || "";
    return finishBook({
      id: asin ? "bl-" + asin : "", asin, url: asin ? `https://booklog.jp/item/1/${asin}` : x.url, title: x.title, author: x.author || "",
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
  const api = q => jsonp(`https://api.booklog.jp/v2/json/${id}?count=1000${q}`);
  let d;
  try { d = await api(""); } catch (e) { d = await jsonp(`https://api.booklog.jp/json/${id}?count=1000`); }
  const all = Array.isArray(d) ? d : (d.books || d.items || []);
  if (!all.length) throw new Error("本棚が空か、公開されていません");
  // 読みたい（1）・いま読んでる（2）・積読（4）を除いた本を「読んだ本」とする（状況を付けていない本は残す）
  const skip = new Set();
  for (const st of [1, 2, 4]) {
    try { ((await api(`&status=${st}`)).books || []).forEach(b => skip.add(b.url)); } catch (e) { /* 取れなければ除かない */ }
  }
  const read = all.filter(b => !skip.has(b.url));
  // API は新しく登録した順に返すので、逆にして古い順（地図の時間の軸）にする
  return { books: fromScraped(read.reverse()), skipped: all.length - read.length, name: d.tana && (d.tana.name || d.tana.account) };
}

// ---- 表紙・刊行年・ページ数を補う（openBD → Google Books） ----
async function enrichBooks(books, onUpdate) {
  const noAuthor = b => !b.author || b.author === "（作者不明）";
  const need = books.filter(b => b.isbn && b.isbn.length === 13 && (!b.cover || !b.year || !b.pages || noAuthor(b)));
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
        if (noAuthor(b) && s.author) b.author = cleanAuthor(s.author);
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
        if (noAuthor(b) && v.authors) b.author = v.authors[0];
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
