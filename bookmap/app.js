/* BOOK MAP — 読んだ本を、好みの座標の立方体に並べる */
"use strict";

const R = 50;  // 立方体の半辺
const STORE = "bookmap.v1";
let BOOKS = [];
let SOURCE = "";

// ---- 時間の物差し ----
const dateRange = () => {
  if (state.scope !== "all") return [`${state.scope}-01-01`, `${state.scope}-12-31`];
  const ds = BOOKS.map(b => b.read_at).filter(Boolean).sort();
  return ds.length ? [ds[0], ds[ds.length - 1]] : null;
};
const timeScore = b => {
  const span = dateRange();
  if (b.read_at && span && span[0] !== span[1])
    return Math.max(0, Math.min(10, (new Date(b.read_at) - new Date(span[0])) / (new Date(span[1]) - new Date(span[0])) * 10));
  const n = scoped().length;  // 読了日が無いときは並び順で
  const it = byId[b.id];
  return n > 1 && it ? it.order / (n - 1) * 10 : 5;
};
// 刊行年を 0〜10 に。1900 年以前は 0、1940 年から今年を 1〜10 に並べる
const THIS_YEAR = new Date().getFullYear();
let YEAR_SPAN = [1940, THIS_YEAR];
const yearScore = y => !y ? 5 : Math.max(0, Math.min(10, (y - YEAR_SPAN[0]) / Math.max(1, YEAR_SPAN[1] - YEAR_SPAN[0]) * 10));
function updateYearSpan() {
  const ys = BOOKS.map(b => b.year).filter(y => y > 1500).sort((a, b) => a - b);
  YEAR_SPAN = ys.length > 1 && ys[0] !== ys[ys.length - 1] ? [ys[0], ys[ys.length - 1]] : [1940, THIS_YEAR];
  SETS.forEach(st => st.axes.forEach(a => { if (a.year) [a.lo, a.hi] = [YEAR_SPAN[0] + "年", YEAR_SPAN[1] + "年"]; }));
}
const pageScore = p => Math.max(0, Math.min(10, ((p || 300) - 100) / 600 * 10));

const S = k => b => b.scores[k];
// 軸は kotabooksid の本棚の読み解きから立てた（booklog.js の DIMS と READINGS を参照）
const ax = (k, note) => ({ lo: DIMS[k][0], hi: DIMS[k][1], get: S(k), note: note || DIMS[k][2] });
const SETS = [
  { key: "power", name: "① 技術と力",
    axes: [ax("tech"), ax("power"), ax("fiction")],
    reading: "本棚は二つの極に分かれる。「危うさ × 国家・文明」の角には三体・虐殺器官・ジェノサイドと、同じ問いを現実で追う『軍事研究を哲学する』『鯨と原子炉』。反対の「可能性 × 個人」の角にはウィアー、郡司ペギオ幸夫、バラッド、ブレグマン。近ごろ増えているのはそのあいだ、少し右下：『AIという名の鏡』や『写真の哲学のために』のように、技術を国家の武器としてではなく「人がどう見て、どう映されるか」の問題として読む本。" },
  { key: "subject", name: "② 問いの向き",
    axes: [ax("subject"), ax("tech", "①と同じ"), ax("fiction", "①と同じ")],
    reading: "左（社会・制度）には新書2冊、軍事研究、ジェイムズ、こだま、ブレグマン。右（自然・知性）の奥には郡司ペギオ幸夫とバラッド、科学で謎を解くウィアー。三体はその真ん中を行き来し、AIという名の鏡と写真の哲学も真ん中にいる。社会を問う本は「危うさ」に、自然を問う本は「可能性」に寄る。" },
  { key: "time", name: "③ 時間と破局",
    axes: [ax("era"), ax("violence"), { lo: "", hi: "", get: b => yearScore(b.year), note: "本が出た年（原著）", year: true }],
    reading: "未来を構想する本ほど破局が大きい（三体は巻を追うごとに右上へ登っていく）。ただし例外がウィアーで、同じ未来・宇宙の話でも暴力ではなく協力で終わる。過去を検証する側には、ホロコーストとジェイムズ（奴隷制）という暴力の記録。静かな問いは郡司ペギオ幸夫、バラッド、フルッサー、鯨と原子炉。" },
  { key: "trail", name: "④ 読書の航跡", trail: true,
    axes: [ax("subject"), ax("tech", "①と同じ"), { lo: "", hi: "", get: timeScore, note: "読み終えた日（無いときは登録した順）", time: true }],
    reading: "登録した順に見ると、鯨と原子炉・虐殺器官 → 三体シリーズ → 新書2冊 → ジェノサイド → ウィアー → 郡司ペギオ幸夫 → ジェイムズ・AIという名の鏡・バラッド・軍事研究 → こだま・フルッサー・ブレグマン。「技術と国家の暴力」から「科学と知性そのもの」へ、そしていま「人がどう見て、どう生きるか」へ広がっていく航跡。いま読んでいる本（フェミニズム理論、装飾、パンク、時間の社会学）もその先にある。" },
  { key: "record", name: "⑤ 記録だけ",
    axes: [
      { lo: "★なし", hi: "★5", get: b => b.rating * 2, note: "ブクログでつけた評価" },
      { lo: "薄い", hi: "厚い", get: b => pageScore(b.pages), note: "ページ数（100〜700）" },
      { lo: "", hi: "", get: timeScore, note: "読み終えた日", time: true },
    ] },
];
const RATING_LABELS = [[5, "★5"], [4, "★4"], [3, "★3"], [2, "★2"], [1, "★1"], [0, "未評価"]];
let YEARS = [];

function updateTimeAxes() {
  const span = dateRange();
  SETS.forEach(s => s.axes.forEach(ax => {
    if (!ax.time) return;
    if (state.scope !== "all") [ax.lo, ax.hi] = [`${state.scope}年1月`, "12月"];
    else if (span) [ax.lo, ax.hi] = [span[0].slice(0, 7).replace("-", "年") + "月", span[1].slice(0, 7).replace("-", "年") + "月"];
    else [ax.lo, ax.hi] = ["はじめ", "いま"];
  }));
}

// ---- 色 ----
const THEME = {
  axis: ["#e4572e", "#24476b", "#e0a526"],
  ratings: { 5: "#e4572e", 4: "#e0a526", 3: "#6f9bc8", 2: "#9aa5b0", 1: "#5c6670" },
  genres: { "SF": "#24476b", "技術と社会": "#e4572e", "歴史・政治": "#e0a526", "科学・哲学": "#6f9bc8", "芸術・文化": "#2f8f9d", "ノンフィクション": "#c9b48a",
    "ミステリ": "#8e6cc4", "文芸": "#3f9c74", "ホラー・幻想": "#1e2833", "マンガ": "#f29ab0", "その他": "#b8c2cc" },
  authorPalette: ["#e4572e", "#24476b", "#e0a526", "#8e6cc4", "#3f9c74"],
  yearPalette: ["#d5dbe1", "#b8d3c4", "#8fb6d9", "#5b86b3", "#24476b", "#e0a526", "#e4572e"],
  blank: "#fff",
  box: [0x1e2833, .35], floor: [0xffffff, .55], grid: [0x7d8c9b, 0xc3ccd5], drop: [0x1e2833, .2],
  trail: 0xe4572e, authors: 0x24476b,
};
let authorColors = {}, yearColors = {};
function computePalettes() {
  const inS = BOOKS.filter(inScope);
  const counts = {};
  inS.forEach(b => counts[b.author] = (counts[b.author] || 0) + 1);
  const top = Object.entries(counts).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([a]) => a);
  authorColors = {};
  top.forEach((a, i) => authorColors[a] = THEME.authorPalette[i]);
  authorColors["ほかの★5"] = THEME.authorPalette[4];
  yearColors = {};
  const p = THEME.yearPalette;
  YEARS.forEach((y, i) => yearColors[y] = p[Math.max(0, p.length - YEARS.length + i)]);
}

// ---- 絵の描き方 ----
function drawPages(ctx, x, y, w, h, dx, dy, fill, lineColor, edge, edgeWidth) {
  const side = [[x + w, y], [x + w + dx, y - dy], [x + w + dx, y + h - dy], [x + w, y + h]];
  const top = [[x, y], [x + dx, y - dy], [x + w + dx, y - dy], [x + w, y]];
  for (const poly of [side, top]) {
    ctx.beginPath(); poly.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    if (edge) { ctx.lineWidth = edgeWidth; ctx.strokeStyle = edge; ctx.stroke(); }
  }
  ctx.strokeStyle = lineColor; ctx.lineWidth = 1.2;
  for (let t = .2; t < .95; t += .15) {
    ctx.beginPath();
    ctx.moveTo(x + w + dx * t, y - dy * t + 3); ctx.lineTo(x + w + dx * t, y + h - dy * t - 3);
    ctx.moveTo(x + dx * t + 3, y - dy * t); ctx.lineTo(x + w + dx * t - 3, y - dy * t);
    ctx.stroke();
  }
}
const FONT = "'Zen Kaku Gothic New', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', sans-serif";
// 白い丸い札に濃紺の線、頭に軸の色の縦棒
function drawLabel(ctx, text, color) {
  const font = `900 40px ${FONT}`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 82, h = 68;
  ctx.canvas.width = w + 8; ctx.canvas.height = h + 8;
  ctx.beginPath(); ctx.roundRect(4, 4, w, h, h / 2);
  ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = "#1e2833"; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(28, 22, 11, 32, 3); ctx.fillStyle = color; ctx.fill();
  ctx.font = font; ctx.textBaseline = "middle"; ctx.fillStyle = "#1e2833"; ctx.fillText(text, 58, 40);
}
// 白フチと濃紺の線の切り抜き。評価・ジャンルは上の端から出る栞のタブ
function drawBook(ctx, img, W, H, col, depth, fill, k = 1) {
  const line = 5 * k, border = (fill && col ? 18 : 12) * k;
  const fw = W + 2 * (line + border), fh = H + 2 * (line + border), dy = Math.round(depth * .55);
  ctx.canvas.width = fw + depth + 34 * k; ctx.canvas.height = fh + dy + 34 * k;
  const x = 4 * k, y = 30 * k + dy;
  ctx.lineJoin = "round";
  drawPages(ctx, x, y, fw, fh, depth, dy, "#fff", "rgba(30,40,51,.3)", "#1e2833", 4 * k);
  if (col) {
    const tx = x + fw - 62 * k, top = y - dy - 24 * k;
    ctx.beginPath(); ctx.moveTo(tx, y + 10 * k); ctx.lineTo(tx, top); ctx.lineTo(tx + 14 * k, top + 10 * k);
    ctx.lineTo(tx + 28 * k, top); ctx.lineTo(tx + 28 * k, y + 10 * k); ctx.closePath();
    ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 4 * k; ctx.strokeStyle = "#1e2833"; ctx.stroke();
  }
  ctx.fillStyle = "#1e2833"; ctx.fillRect(x, y, fw, fh);
  ctx.fillStyle = fill && col ? col : "#fff"; ctx.fillRect(x + line, y + line, fw - 2 * line, fh - 2 * line);
  ctx.drawImage(img, x + line + border, y + line + border, W, H);
}
// 表紙が取れない本は、題名と作家名で表紙を描く
function makeCover(b) {
  const c = document.createElement("canvas"); c.width = 200; c.height = 290;
  const ctx = c.getContext("2d");
  const col = THEME.genres[b.genre] || "#b8c2cc";
  const light = ["歴史・政治", "ノンフィクション", "マンガ", "その他"].includes(b.genre);
  const ink = light ? "#1e2833" : "#fff";
  ctx.fillStyle = col; ctx.fillRect(0, 0, 200, 290);
  ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fillRect(0, 214, 200, 76);
  ctx.fillStyle = ink;
  ctx.font = `900 25px ${FONT}`; ctx.textBaseline = "top";
  const lines = []; let cur = "";
  for (const ch of b.title) {
    if (ctx.measureText(cur + ch).width > 168) { lines.push(cur); cur = ch; } else cur += ch;
  }
  if (cur) lines.push(cur);
  lines.slice(0, 5).forEach((l, i) => ctx.fillText(i === 4 && lines.length > 5 ? l.slice(0, -1) + "…" : l, 16, 22 + i * 34));
  ctx.font = `700 16px ${FONT}`; ctx.fillStyle = "#1e2833";
  ctx.fillText(b.author.slice(0, 11), 16, 230);
  ctx.font = `700 12px ${FONT}`; ctx.fillStyle = "#5f6e7d";
  ctx.fillText(b.genre, 16, 260);
  return c;
}

const state = { set: 0, color: "rating", ratedOnly: false, focus: null, step: -1, scope: "all", highlight: null,
  authors: false, lapseStart: null, selected: null, pick: null, savedCam: null };

// ---- three.js の土台 ----
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.domElement.className = "stage";
document.body.appendChild(renderer.domElement);
// 本は WebGL の絵（テクスチャ）ではなく、立体の上に重ねた HTML のキャンバスで描く。
// こうすると、ブクログの表紙のように CORS の無い画像もそのまま使える
const shelf = document.createElement("div");
shelf.id = "books";
document.body.appendChild(shelf);
// 軸の札は本より手前に出したいので、透明な二枚目の WebGL を重ねる
const topRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
topRenderer.setClearColor(0x000000, 0);
topRenderer.setPixelRatio(window.devicePixelRatio);
topRenderer.setSize(innerWidth, innerHeight);
topRenderer.domElement.className = "stage top";
document.body.appendChild(topRenderer.domElement);
const labelScene = new THREE.Scene();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 1, 2000);
const shiftView = () => {
  let zoom = Math.min(1, (innerWidth / innerHeight) / 0.95);
  const cap = document.getElementById("caption");
  if (innerWidth > 900) camera.setViewOffset(innerWidth, innerHeight, -170, 0, innerWidth, innerHeight);
  else if (innerWidth <= 700 && document.body.classList.contains("presenting") && cap.offsetHeight) {
    const avail = Math.max(160, cap.getBoundingClientRect().top - 8);
    camera.setViewOffset(innerWidth, innerHeight, 0, (innerHeight - avail) / 2, innerWidth, innerHeight);
    zoom *= Math.min(1, avail / (innerWidth * 0.95));
  } else camera.clearViewOffset();
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
};
camera.position.set(150, 95, 170);
shiftView();
const controls = new THREE.OrbitControls(camera, shelf);
controls.enableDamping = true;
controls.autoRotateSpeed = 1.2;
let camTarget = null, lookTarget = null;

(function buildStage() {
  const stage = new THREE.Group(), t = THEME;
  stage.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2 * R, 2 * R, 2 * R)),
    new THREE.LineBasicMaterial({ color: t.box[0], transparent: true, opacity: t.box[1] })));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R),
    new THREE.MeshBasicMaterial({ color: t.floor[0], transparent: true, opacity: t.floor[1], side: THREE.DoubleSide, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -R - .2;
  stage.add(floor);
  const grid = new THREE.GridHelper(2 * R, 10, t.grid[0], t.grid[1]);
  grid.position.y = -R;
  stage.add(grid);
  t.axis.forEach((c, i) => {
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    a.setComponent(i, -R); b.setComponent(i, R);
    stage.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: c })));
  });
  scene.add(stage);
})();

function textSprite(text, color) {
  const ctx = document.createElement("canvas").getContext("2d");
  drawLabel(ctx, text, color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(ctx.canvas), depthTest: false }));
  s.scale.set(ctx.canvas.width / ctx.canvas.height * 8, 8, 1);
  s.renderOrder = 10;
  return s;
}
let axisLabels = [];
function drawAxisLabels() {
  axisLabels.forEach(s => { labelScene.remove(s); s.material.map.dispose(); s.material.dispose(); });
  axisLabels = [];
  SETS[state.set].axes.forEach((ax, i) => {
    [[ax.lo, -1], [ax.hi, 1]].forEach(([t, sign]) => {
      if (!t) return;
      const s = textSprite(t, THEME.axis[i]);
      s.position.setComponent(i, sign * (R + 10));
      labelScene.add(s); axisLabels.push(s);
    });
  });
}

// ---- 本 ----
const jitter = (id, k) => ((Math.abs(hashStr(id + k)) % 1000) / 1000 - .5) * 5;
const depthOf = b => Math.round(Math.max(150, Math.min(650, b.pages || 300)) / 650 * 64);
let items = [], byId = {}, sorted = [];
const sortKey = (b, i) => (b.read_at || b.added_at || "9999") + String(b.order ?? i).padStart(6, "0");

function buildItems() {
  items.forEach(it => { it.el.remove(); scene.remove(it.drop); it.drop.geometry.dispose(); it.drop.material.dispose(); });
  items = BOOKS.map((b, i) => {
    const h = b.rating >= 4 ? 13 : 10.5;
    const el = document.createElement("canvas");
    el.className = "book"; el.dataset.id = b.id;
    shelf.appendChild(el);
    const drop = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ transparent: true }));
    scene.add(drop);
    const item = { b, img: null, gen: makeCover(b), el, pos: new THREE.Vector3(), drop, size: [h * .7, h], base: 1,
      target: new THREE.Vector3(), key: sortKey(b, i) };
    loadCover(item);
    return item;
  });
  byId = Object.fromEntries(items.map(it => [it.b.id, it]));
  sorted = [...items].sort((a, b) => a.key.localeCompare(b.key));
  sorted.forEach((it, i) => it.order = i);
  YEARS = [...new Set(BOOKS.map(b => b.read_at.slice(0, 4)).filter(Boolean))].sort();
  updateYearSpan();
}
function loadCover(item) {
  const src = item.b.cover;
  if (!src || item.img && item.img.dataset.src === src) return paint(item);
  const img = new Image();
  img.dataset.src = src;
  img.onload = () => {
    if (img.naturalWidth < 20) return;  // 「画像なし」の 1px 画像は使わない
    item.img = img; paint(item);
    if (state.selected === item) showDetail(item);
  };
  img.onerror = () => paint(item);
  img.src = src;
  paint(item);
}
const coverSrc = it => it.img ? it.img.src : (it.b.cover || it.gen.toDataURL());
// 表紙の画像が読めなかったら、描いた表紙に差し替える
const coverFallback = (el, it) => el.querySelectorAll("img").forEach(img => img.onerror = () => { img.onerror = null; img.src = it.gen.toDataURL(); });

const palette = () => ({ rating: THEME.ratings, genre: THEME.genres, year: yearColors, author: authorColors })[state.color];
const colorKey = b => state.color === "rating" ? b.rating : state.color === "year" ? b.read_at.slice(0, 4)
  : state.color === "author" ? (authorColors[b.author] ? b.author : b.rating === 5 ? "ほかの★5" : null) : b.genre;
const frameColor = b => state.color === "rating" ? THEME.ratings[b.rating] : palette()[colorKey(b)];
// 選んだ本は大きく映るので、細かく描き直す
function paint(item) {
  const src = item.img || item.gen;
  const w0 = src.naturalWidth || src.width, h0 = src.naturalHeight || src.height;
  const fine = state.selected === item || state.pick === item.b.id;
  const W = fine ? 520 : 200, H = Math.round(W * h0 / w0), k = W / 200;
  const c = document.createElement("canvas"), ctx = c.getContext("2d");
  drawBook(ctx, src, W, H, frameColor(item.b), Math.round(depthOf(item.b) * k), state.color === "author", k);
  item.size = [item.size[1] * c.width / c.height, item.size[1]];
  item.el.width = c.width; item.el.height = c.height;
  item.el.getContext("2d").drawImage(c, 0, 0);
  // 表示の大きさは毎フレーム transform の拡大率で決める。基準は高さ 100px
  item.base = 100;
  item.el.style.width = (100 * c.width / c.height) + "px"; item.el.style.height = "100px";
}
const inScope = b => state.scope === "all" || b.read_at.startsWith(state.scope);
const scoped = () => sorted.filter(it => inScope(it.b));
function visible(b) {
  if (state.pick) return b.id === state.pick;
  if (state.selected) return b.id === state.selected.b.id;
  if (state.highlight) return state.highlight.authors.includes(b.author) || b.rating >= state.highlight.rating;
  if (state.ratedOnly && !b.rating) return false;
  if (state.focus === null) return true;
  return colorKey(b) === state.focus;
}
function applyVisibility() {
  const [dropColor, dropOpacity] = THEME.drop;
  const front = state.pick || (state.selected && state.selected.b.id);
  axisLabels.forEach(s => s.visible = !front);
  items.forEach(it => {
    it.front = it.b.id === front;
    const on = visible(it.b);
    it.on = on;
    it.el.style.opacity = on ? 1 : (front || state.highlight ? .2 : .12);
    it.el.classList.toggle("off", !on && !front);
    it.drop.material.color.setHex(dropColor);
    it.drop.material.opacity = on ? dropOpacity : .04;
  });
}

const toPos = v => (v / 10) * 2 * R - R;
let trailLine = null, authorLines = null, authorPairs = [];
function drawTrail() {
  if (trailLine) { scene.remove(trailLine); trailLine.geometry.dispose(); trailLine = null; }
  if (!SETS[state.set].trail || scoped().length < 2) return;
  trailLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(scoped().map(() => new THREE.Vector3())),
    new THREE.LineBasicMaterial({ color: THEME.trail }));
  scene.add(trailLine);
}
// 同じ作家の本を、読んだ順に線でつなぐ
function drawAuthors() {
  if (authorLines) { scene.remove(authorLines); authorLines.geometry.dispose(); authorLines = null; }
  if (!state.authors) return;
  authorPairs = [];
  Object.values(scoped().reduce((g, it) => ((g[it.b.author] ||= []).push(it), g), {}))
    .forEach(list => list.slice(1).forEach((it, i) => authorPairs.push([list[i], it])));
  if (!authorPairs.length) return;
  authorLines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(authorPairs.flatMap(() => [new THREE.Vector3(), new THREE.Vector3()])),
    new THREE.LineBasicMaterial({ color: THEME.authors, transparent: true, opacity: .9 }));
  scene.add(authorLines);
}
function applyScope(scope) {
  state.scope = scope;
  scoped().forEach((it, i) => it.order = i);
  state.focus = null;
  computePalettes();
  updateTimeAxes();
  applySet(state.set);
  drawAuthors();
  refresh();
}
function placeItems(instant) {
  const set = SETS[state.set];
  items.forEach(it => {
    const v = set.axes.map((ax, k) => toPos(ax.get(it.b)) + (ax.time ? 0 : jitter(it.b.id, k)));
    it.target.set(v[0], v[1], v[2]);
    if (instant) it.pos.copy(it.target);
  });
}
function applySet(i, instant) {
  state.set = i;
  placeItems(instant);
  drawAxisLabels();
  drawTrail();
  renderUI();
  applyVisibility();
  if (state.selected) showDetail(state.selected);
}
let lapseMs = 100;
function startLapse() { lapseMs = Math.min(100, 9000 / Math.max(1, scoped().length)); state.lapseStart = performance.now(); }

// ---- 見る向き ----
const VIEWS = [["斜め", [150, 95, 170]], ["正面", [0, 0, 260]], ["上から", [0, 260, 0.01]], ["横から", [260, 0, 0]]];
function moveCamera(pos, look) { camTarget = new THREE.Vector3(...pos); lookTarget = look ? look.clone() : new THREE.Vector3(); }

// ---- クリックでアップと詳細 ----
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const stars = r => r ? "★".repeat(r) + "☆".repeat(5 - r) : "未評価";
const bars = b => SETS[state.set].axes.map(ax => {
  const v = ax.get(b);
  return `<div class="bar"><span>${esc(ax.lo)}→${esc(ax.hi)}</span><span><i style="width:${v * 10}%"></i></span><span>${v.toFixed(0)}</span></div>`;
}).join("");
function zoomTo(item) {
  const dir = camera.position.clone().sub(controls.target).normalize();
  if (dir.lengthSq() === 0) dir.set(150, 95, 170).normalize();
  camTarget = item.target.clone().add(dir.multiplyScalar(55));
  lookTarget = item.target.clone();
  controls.autoRotate = false;
}
function showDetail(item) {
  const b = item.b, el = document.getElementById("detail");
  const open = el.querySelector("details")?.open;
  el.innerHTML = `<button class="close" title="閉じる（Esc）">×</button>
    <div class="top"><img src="${esc(coverSrc(item))}" alt=""><div><h3>${esc(b.title)}</h3>${esc(b.author)}<br>
    <span class="meta">${stars(b.rating)}<br>${esc(b.genre)}<br>${b.read_at ? esc(b.read_at) + " 読了" : "読了日なし"}<br>
    ${b.pages || "?"}ページ ／ ${b.country ? esc(b.country) + "・" : ""}${b.year || "?"}年</span></div></div>
    ${bars(b)}
    ${b.note ? `<div class="review"><b>読み解き</b>　${esc(b.note)}</div>` : ""}
    ${b.review ? `<div class="review">${esc(b.review)}</div>` : ""}
    <details${open ? " open" : ""}><summary>位置を直す${b.edited ? "" : b.reading ? "（いまは読み解きでの位置）" : "（いまはジャンルと題名からの推定）"}</summary>
      ${Object.entries(DIMS).map(([k, [lo, hi]]) => `<div class="slider"><span>${lo}</span>
        <input type="range" min="0" max="10" step="0.5" value="${b.scores[k]}" data-k="${k}"><span>${hi}</span></div>`).join("")}
      <div class="fields">
        <span>ジャンル</span><select data-f="genre">${GENRES.map(g => `<option${g === b.genre ? " selected" : ""}>${g}</option>`).join("")}</select>
        <span>刊行年</span><input type="number" data-f="year" value="${b.year || ""}" min="0" max="${THIS_YEAR}" placeholder="原著の年">
      </div>
    </details>
    <div class="links">${b.url ? `<a href="${esc(b.url)}" target="_blank" rel="noopener">ブクログで見る ↗</a>` : ""}</div>`;
  el.querySelector(".close").onclick = clearSelection;
  coverFallback(el, item);
  el.querySelectorAll("input[type=range]").forEach(r => r.oninput = () => {
    b.scores[r.dataset.k] = +r.value; b.edited = true; placeItems(); zoomTo(item); save();
    el.querySelectorAll(".bar").forEach((n, i) => {
      const ax = SETS[state.set].axes[i], v = ax.get(b);
      n.querySelector("i").style.width = v * 10 + "%"; n.lastElementChild.textContent = v.toFixed(0);
    });
  });
  el.querySelector("[data-f=genre]").onchange = e => { b.genre = e.target.value; item.gen = makeCover(b); refresh(); save(); showDetail(item); };
  el.querySelector("[data-f=year]").onchange = e => { b.year = +e.target.value || 0; placeItems(); save(); showDetail(item); };
  el.style.display = "block";
  document.body.classList.add("detail-open");
}
function selectBook(item) {
  if (!state.selected) state.savedCam = camera.position.clone();
  const prev = state.selected;
  state.selected = item;
  if (prev && prev !== item) paint(prev);
  paint(item);
  zoomTo(item);
  showDetail(item);
  applyVisibility();
}
function clearSelection() {
  if (!state.selected) return;
  const prev = state.selected;
  state.selected = null;
  paint(prev);
  document.getElementById("detail").style.display = "none";
  document.body.classList.remove("detail-open");
  if (state.savedCam) moveCamera(state.savedCam.toArray());
  state.savedCam = null;
  applyVisibility();
}

// ---- 読みどころ（データから自動で書く） ----
const countBy = (list, f) => list.reduce((m, b) => { const k = f(b); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
const topOf = (m, n = 1) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n);
function cornerStats(set, list) {
  const groups = {};
  list.forEach(b => {
    const kx = set.axes[0].get(b) >= 5 ? 1 : 0, ky = set.axes[1].get(b) >= 5 ? 1 : 0;
    (groups[kx + "" + ky] ||= []).push(b);
  });
  return Object.entries(groups).map(([k, bs]) => {
    const rated = bs.filter(b => b.rating);
    return { label: `${k[0] === "1" ? set.axes[0].hi : set.axes[0].lo} × ${k[1] === "1" ? set.axes[1].hi : set.axes[1].lo}`, books: bs,
      avg: rated.length ? rated.reduce((s, b) => s + b.rating, 0) / rated.length : 0, n: rated.length,
      authors: topOf(countBy(bs.filter(b => b.rating >= 4), b => b.author), 2).map(([a]) => a) };
  });
}
function insightFor(set) {
  const list = scoped().map(it => it.b);
  if (!list.length) return "この期間の本はまだありません。";
  const readByMe = list.filter(b => b.reading).length >= list.length / 2;
  const estimated = list.some(b => !b.edited && !b.reading) && set.key !== "record";
  const tail = estimated ? "<br><span class='note'>読み解きの無い本の位置は、ジャンルと題名からの推定。本をクリックして「位置を直す」で動かせます。</span>" : "";
  if (readByMe && set.reading) return esc(set.reading) + tail;
  if (set.trail) {
    const g = topOf(countBy(list, b => b.genre))[0], a = topOf(countBy(list, b => b.author))[0];
    const how = list.some(b => b.read_at) ? "読んだ順" : "登録した順";
    return `${how}に線でつないだ ${list.length} 冊。いちばん多いのは${esc(g[0])}（${g[1]}冊）、作家では${esc(a[0])}（${a[1]}冊）。「上から」で見ると移り変わりが分かる。` + tail;
  }
  if (set.key === "record") {
    const rated = list.filter(b => b.rating), thick = [...list].sort((a, b) => b.pages - a.pages)[0];
    return (thick && thick.pages ? `平均 ${Math.round(list.reduce((s, b) => s + (b.pages || 0), 0) / list.length)} ページ、` : "") +
      (rated.length ? `★の平均は ${(rated.reduce((s, b) => s + b.rating, 0) / rated.length).toFixed(1)}。` : "★はまだありません。") +
      (thick && thick.pages ? `いちばん厚いのは『${esc(thick.title)}』（${thick.pages}ページ）。` : "") + "「横から」で見ると、時間と評価の波が分かる。";
  }
  const all = cornerStats(set, list), most = [...all].sort((a, b) => b.books.length - a.books.length)[0];
  const cs = all.filter(c => c.n >= Math.min(3, Math.ceil(list.length / 10)));
  const mostText = `いちばん多く読んでいるのは「${esc(most.label)}」（${most.books.length}冊）。`;
  if (!cs.length) return mostText + tail;
  const best = cs.sort((a, b) => b.avg - a.avg)[0];
  return `★の平均がいちばん高いのは「${esc(best.label)}」の側（★${best.avg.toFixed(1)}・${best.n}冊${best.authors.length ? "、" + best.authors.map(esc).join("、") : ""}）。` +
    (most.label !== best.label ? mostText : "") + tail;
}

// ---- UI ----
function btn(parent, text, on, onClick) {
  const b = document.createElement("button");
  b.textContent = text; if (on) b.className = "on"; b.onclick = onClick;
  parent.appendChild(b);
}
function renderUI() {
  const sets = document.getElementById("sets"); sets.innerHTML = "";
  SETS.forEach((s, i) => btn(sets, s.name, i === state.set, () => applySet(i)));
  const views = document.getElementById("views"); views.innerHTML = "";
  VIEWS.forEach(([n, p]) => btn(views, n, false, () => { clearSelection(); moveCamera(p); }));
  const scopes = document.getElementById("scopes"); scopes.innerHTML = "";
  [["all", "全期間"], ...YEARS.slice().reverse().map(y => [y, y])].forEach(([k, l]) => btn(scopes, l, state.scope === k, () => applyScope(k)));
  const colors = document.getElementById("colors"); colors.innerHTML = "";
  [["rating", "評価"], ["genre", "ジャンル"], ["year", "年"], ["author", "作家"]].forEach(([k, l]) =>
    btn(colors, l, state.color === k, () => { state.color = k; state.focus = null; refresh(); }));
  const inS = BOOKS.filter(inScope);
  document.querySelectorAll(".count").forEach(e => e.textContent = inS.length);
  const span = YEARS.length > 1 ? `${YEARS.length}年で読んだ` : "読んだ";
  document.getElementById("scopeLabel").textContent = state.scope === "all" ? span : `${state.scope}年に読んだ`;
  document.getElementById("source").textContent = SOURCE || "ブクログの記録から";
  document.getElementById("ratedOnly").className = state.ratedOnly ? "on" : "";
  document.getElementById("authors").className = state.authors ? "on" : "";
  document.getElementById("spin").className = controls.autoRotate ? "on" : "";

  const set = SETS[state.set], names = ["横軸", "縦軸", "奥行き"];
  document.getElementById("desc").innerHTML = set.axes.map((ax, i) =>
    `<div class="axis"><span class="dot" style="background:${THEME.axis[i]}"></span>
     <span><b>${names[i]}</b> ${esc(ax.lo)} ↔ ${esc(ax.hi)}<br><span class="note">${esc(ax.note)}</span></span></div>`).join("")
    + `<div class="insight">${insightFor(set)}</div>`;

  const legend = document.getElementById("legend");
  const entries = state.color === "rating"
    ? RATING_LABELS.map(([k, l]) => [k, l, palette()[k] || THEME.blank, inS.filter(b => b.rating === k).length])
    : Object.entries(palette()).map(([g, c]) => [g, g, c, inS.filter(b => colorKey(b) === g).length]);
  legend.innerHTML = `<div class="head">本の厚み＝ページ数<br>クリックでその色だけ表示</div>`;
  entries.filter(e => e[3]).forEach(([key, label, color, n]) => {
    const d = document.createElement("div");
    d.className = "item" + (state.focus !== null && state.focus !== key ? " dim" : "");
    d.innerHTML = `<span class="sw" style="background:${color}"></span>${esc(label)}<span style="margin-left:auto;padding-left:10px">${n}</span>`;
    d.onclick = () => { state.focus = state.focus === key ? null : key; refresh(); };
    legend.appendChild(d);
  });
}
function refresh() { items.forEach(paint); applyVisibility(); renderUI(); }
document.getElementById("ratedOnly").onclick = () => { state.ratedOnly = !state.ratedOnly; applyVisibility(); renderUI(); };
document.getElementById("authors").onclick = () => { state.authors = !state.authors; drawAuthors(); renderUI(); };
document.getElementById("lapse").onclick = startLapse;
document.getElementById("spin").onclick = () => { controls.autoRotate = !controls.autoRotate; renderUI(); };

// ---- 月ごと・年ごとの冊数（ジャンル別の積み上げ棒） ----
function monthChart(year) {
  const genres = Object.keys(THEME.genres);
  const per = m => BOOKS.filter(b => b.read_at.startsWith(year) && +b.read_at.slice(5, 7) === m);
  const max = Math.max(1, ...Array.from({ length: 12 }, (_, i) => per(i + 1).length));
  const h = Math.min(12, 130 / max);
  let html = `<div class="months">`;
  for (let m = 1; m <= 12; m++) {
    const list = per(m);
    html += `<div class="mcol"><div class="stack">${genres.flatMap(g =>
      list.filter(b => b.genre === g).map(() => `<div class="seg" style="height:${h}px;background:${THEME.genres[g]}"></div>`)).join("")}</div><span>${m}</span></div>`;
  }
  return html + `</div>`;
}
function yearChart() {
  const genres = Object.keys(THEME.genres);
  const max = Math.max(1, ...YEARS.map(y => BOOKS.filter(b => b.read_at.startsWith(y)).length));
  let html = `<div class="months years">`;
  for (const y of YEARS) {
    const list = BOOKS.filter(b => b.read_at.startsWith(y));
    html += `<div class="mcol"><b class="ycount">${list.length}</b><div class="stack">${genres.map(g => {
      const n = list.filter(b => b.genre === g).length;
      return n ? `<div class="seg" style="height:${n * 110 / max}px;background:${THEME.genres[g]}"></div>` : "";
    }).join("")}</div><span>${y}</span></div>`;
  }
  return html + `</div>`;
}
function qrBlock() {
  if (!/^https?:/.test(location.protocol) || typeof qrcode === "undefined") return "";
  const url = location.href.split("#")[0] + (USER_ID ? "#booklog=" + encodeURIComponent(USER_ID) : "");
  const q = qrcode(0, "M"); q.addData(url); q.make();
  return `<div class="qr">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}
    <div class="qr-text">この地図はここから見られます<div class="qr-url">${esc(url)}</div></div></div>`;
}

// ---- 発表モード（→ / PageDown で次、← で戻る、↓ でピックアップを飛ばす、Esc で抜ける） ----
// 中身は手元の本から毎回組み立てる
let STEPS = [];
function buildSteps() {
  const year = YEARS[YEARS.length - 1] || "all";
  const inYear = year === "all" ? BOOKS : BOOKS.filter(b => b.read_at.startsWith(year));
  const byRead = [...inYear].sort((a, b) => a.read_at.localeCompare(b.read_at));
  const best = byRead.filter(b => b.rating === 5).slice(0, 6);
  const bestList = best.length ? best : [...byRead].sort((a, b) => b.rating - a.rating).slice(0, 5);
  const picks = [...best].sort((a, b) => (b.review || "").length - (a.review || "").length).slice(0, 3);
  const weeks = year === "all" ? 0 : (year == THIS_YEAR ? (Date.now() - new Date(`${year}-01-01`)) / 6048e5 : 52);
  const pace = weeks ? `だいたい週に ${(inYear.length / weeks).toFixed(1)} 冊のペース。` : "";
  const g = topOf(countBy(inYear, b => b.genre), 2).map(([k]) => k);
  const authors = topOf(countBy(BOOKS, b => b.author), 3).filter(([, n]) => n >= 2);
  const yearsOf = a => { const ys = BOOKS.filter(b => b.author === a && b.read_at).map(b => b.read_at.slice(0, 4)).sort(); return ys.length ? (ys[0] === ys[ys.length - 1] ? `${ys[0]}年` : `${ys[0]}〜${ys[ys.length - 1].slice(2)}年`) : ""; };
  const S0 = SETS[0], TRAIL = SETS.findIndex(st => st.trail);
  const rated = BOOKS.some(b => b.rating);
  const corners = cornerStats(S0, BOOKS).filter(c => c.books.length).sort((a, b) => rated ? b.avg - a.avg : b.books.length - a.books.length).slice(0, 3);
  // 評価が無いときは、よく読んだ作家ごとに代表の一冊（題名のいちばん短いもの）を、読み解き付きで取り上げる
  const noted = picks.length ? picks : topOf(countBy(BOOKS.filter(b => b.note), b => b.author), 3)
    .map(([a]) => BOOKS.filter(b => b.author === a && b.note).sort((x, y) => x.title.length - y.title.length)[0]);
  const steps = [
    { kick: "01 ／ SELF INTRODUCTION", cover: true, scope: year, set: 0, color: "genre", view: "斜め", spin: true,
      title: "<span>本を読むのが</span><br><span>割と好きです</span>",
      body: `${year === "all" ? "これまでに" : year + "年に"}読み終えた本は <b>${inYear.length}冊</b>。${pace}ブクログに記録しています。` },
    { kick: "02 ／ THIS YEAR", scope: year, set: TRAIL, color: "genre", view: "上から", lapse: true,
      title: `${year === "all" ? "これまで" : year + "年"}はこんな本を<br>読みました`,
      body: `読み終えた順に1冊ずつ。多いのは${g.map(esc).join("と")}。` + (year === "all" ? "" : monthChart(year)) },
    ...(rated ? [{ kick: `03 ／ BEST ${bestList.length}`, scope: year, set: 0, color: "rating", focus: best.length ? 5 : null, view: "斜め", spin: true,
      title: best.length ? `特に面白かった${best.length}冊` : "評価の高かった本",
      body: "読んだ順に<ol>" + bestList.map(b => `<li>${esc(b.title)}（${esc(b.author)}）</li>`).join("") + "</ol>" }] : []),
    ...noted.map((b, i) => ({ kick: `PICK UP ${i + 1} ／ ${noted.length}`, optional: true, scope: year, set: 0, color: rated ? "rating" : "genre", pick: b.id,
      body: b.review ? esc(b.review.length > 160 ? b.review.slice(0, 160) + "…" : b.review)
        : b.note ? esc(b.note) : `${esc(b.genre)}・${b.pages || "?"}ページ。${esc(b.read_at)}に読了。` })),
  ];
  if (YEARS.length > 1) steps.push({ kick: `04 ／ ${YEARS.length} YEARS`, set: TRAIL, color: "genre", view: "上から", lapse: true,
    title: `${YEARS.length}年で見ると`,
    body: (authors.length ? "よく読んだ作家<ul>" + authors.map(([a, n]) => `<li>${esc(a)} ${n}冊（${yearsOf(a)}）</li>`).join("") + "</ul>" : "") + yearChart() });
  computePalettes();
  const hlAuthors = Object.keys(authorColors).filter(a => a !== "ほかの★5");
  steps.push({ kick: "05 ／ MY TASTE", set: 0, color: "author", highlight: { authors: hlAuthors, rating: 5 }, view: "正面",
    title: S0.name.replace(/^\S+\s/, ""),
    body: `<span class='soft'>正面から見た図。横は ${S0.axes[0].lo} ↔ ${S0.axes[0].hi}、縦は ${S0.axes[1].lo} ↔ ${S0.axes[1].hi}。</span>` +
      (BOOKS.filter(b => b.reading).length >= BOOKS.length / 2 && S0.reading ? `<p>${esc(S0.reading)}</p>` : "") +
      (corners.length ? "<ul class='corners'>" + corners.map(c => `<li><b>${esc(c.label)}</b>（${rated ? "★" + c.avg.toFixed(1) : c.books.length + "冊"}）<br>${
        c.authors.map(a => `<i class='chip' style='background:${authorColors[a] || "#b8c2cc"}'></i>${esc(a)}`).join("　") || c.books.slice(0, 2).map(b => "『" + esc(b.title) + "』").join("")}</li>`).join("") + "</ul>" : "") });
  steps.push({ kick: "06 ／ PLEASE TELL ME", cover: true, set: 1, color: "genre", view: "斜め", spin: true,
    title: "<span>おすすめの本を</span><br><span>教えてください！</span>",
    body: "たぶん好きなもの<ul>" + topOf(countBy(BOOKS.filter(b => !rated || b.rating >= 4), b => b.genre), 3)
      .map(([gn]) => `<li>${esc(gn)}（${[...new Set(BOOKS.filter(b => b.genre === gn && (!rated || b.rating >= 4)).map(b => b.author))].slice(-2).map(esc).join("、")}）</li>`).join("") + "</ul>{qr}" });
  steps.forEach(s => { if (s.focus === null) delete s.focus; });
  return steps;
}
function showStep(i, keepCamera) {
  if (!BOOKS.length) return;
  if (state.step < 0 || !STEPS.length) STEPS = buildSteps();
  state.step = Math.max(0, Math.min(STEPS.length - 1, i));
  const st = STEPS[state.step];
  document.body.classList.add("presenting");
  state.selected = null; document.getElementById("detail").style.display = "none";
  state.color = st.color; state.ratedOnly = !!st.ratedOnly; state.pick = st.pick || null;
  state.highlight = st.highlight || null;
  if ((st.scope || "all") !== state.scope) applyScope(st.scope || "all");
  state.focus = st.focus ?? null;
  applySet(st.set);
  refresh();
  if (!keepCamera) {
    controls.autoRotate = !!st.spin;
    if (st.pick) {
      const it = byId[st.pick];
      camTarget = it.target.clone().add(new THREE.Vector3(150, 95, 170).normalize().multiplyScalar(55));
      lookTarget = it.target.clone();
    } else moveCamera(VIEWS.find(([n]) => n === st.view)[1]);
    if (st.lapse) startLapse();
  }
  const cap = document.getElementById("caption");
  cap.className = "card" + (st.cover ? " cover" : "");
  const pit = st.pick && byId[st.pick], pb = pit && pit.b;
  const head = pb ? `<h2>${esc(pb.title)}</h2><div class="who">${esc(pb.author)} ／ ${stars(pb.rating)}</div>` : `<h2>${st.title}</h2>`;
  const body = pb ? `<div class="pick"><img src="${esc(coverSrc(pit))}" alt=""><div>${st.body}</div></div>` : st.body.replace("{qr}", qrBlock());
  cap.innerHTML = `<div class="kick">${st.kick}</div>${head}<div class="body">${body}</div>
    <div class="nav">
      <button data-go="prev"${state.step === 0 ? " disabled" : ""}>← 戻る</button>
      ${state.step < STEPS.length - 1 ? `<button data-go="next" class="on">次へ →</button>` : ""}
      ${st.optional ? `<button data-go="skip">ピックアップを飛ばす</button>` : ""}
      <button data-go="end">終わる</button>
      <span class="page">${state.step + 1} / ${STEPS.length}</span>
    </div>`;
  const go = { prev: prevStep, next: nextStep, skip: skipOptional, end: endPresentation };
  cap.querySelectorAll("[data-go]").forEach(b => b.onclick = () => go[b.dataset.go]());
  if (pit) coverFallback(cap, pit);
  shiftView();
}
const nextStep = () => showStep(state.step + 1);
const prevStep = () => showStep(state.step - 1);
function skipOptional() {
  let j = state.step + 1;
  while (j < STEPS.length - 1 && STEPS[j].optional) j++;
  showStep(j);
}
function endPresentation() {
  state.step = -1; state.pick = null; state.highlight = null;
  document.body.classList.remove("presenting");
  shiftView();
  controls.autoRotate = false;
  refresh();
}
document.getElementById("present").onclick = () => showStep(0);
document.getElementById("menuToggle").onclick = () => {
  const open = document.getElementById("panel").classList.toggle("open");
  document.getElementById("menuToggle").textContent = open ? "閉じる ▴" : "メニュー ▾";
};
addEventListener("keydown", e => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (document.getElementById("importer").classList.contains("open")) { if (e.key === "Escape") closeImporter(); return; }
  if (/^[1-9]$/.test(e.key) && +e.key <= SETS.length) applySet(+e.key - 1);
  if (e.key === " ") { e.preventDefault(); controls.autoRotate = !controls.autoRotate; renderUI(); }
  if (e.key === "p" || e.key === "P") showStep(0);
  if (e.key === "Escape") { if (state.selected) clearSelection(); else if (state.step >= 0) endPresentation(); }
  if (state.step < 0) return;
  if (["ArrowRight", "PageDown", "Enter"].includes(e.key)) nextStep();
  if (["ArrowLeft", "PageUp"].includes(e.key)) prevStep();
  if (e.key === "ArrowDown") skipOptional();
});

// ---- カーソルとクリック ----
const tip = document.getElementById("tip");
// 本は HTML の要素なので、指した要素から本を引く
// ドラッグ用にポインタが捕まえられていても当たるよう、座標から要素を引く
function hitAt(e) {
  const at = document.elementFromPoint(e.clientX, e.clientY);
  const el = at && at.closest(".book");
  const it = el && byId[el.dataset.id];
  return it && (state.selected || it.on) ? it.b : null;
}
shelf.addEventListener("pointermove", e => {
  if (e.pointerType === "touch") return;
  const b = hitAt(e);
  shelf.style.cursor = b ? "pointer" : "";
  if (!b || (state.selected && state.selected.b === b)) { tip.style.display = "none"; return; }
  tip.innerHTML = `<b>${esc(b.title)}</b><br>${esc(b.author)}<br>
    <span class="meta">${stars(b.rating)} ／ ${esc(b.genre)} ／ ${b.read_at ? esc(b.read_at) + " 読了 ／ " : ""}${b.pages || "?"}ページ</span>
    <div style="margin-top:6px">${bars(b)}</div>`;
  tip.style.display = "block";
  tip.style.left = Math.min(e.clientX + 16, innerWidth - 300) + "px";
  tip.style.top = Math.min(e.clientY + 16, innerHeight - 180) + "px";
});
shelf.addEventListener("pointerleave", () => { tip.style.display = "none"; });
let downAt = null;
shelf.addEventListener("pointerdown", e => { downAt = [e.clientX, e.clientY]; });
shelf.addEventListener("pointerup", e => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  const b = hitAt(e);
  tip.style.display = "none";
  if (b) selectBook(byId[b.id]); else clearSelection();
});
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; shiftView(); camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); topRenderer.setSize(innerWidth, innerHeight);
});

// ---- 毎フレーム ----
// 本の位置を画面に写して、HTML のキャンバスを動かす。カメラに正対する板（ビルボード）なので、拡大と移動だけで済む
const camUp = new THREE.Vector3(), pC = new THREE.Vector3(), pT = new THREE.Vector3();
// スマホでは立方体ごと縮めて収めるので本が小さくなる。幅が狭いほど本を大きめに描く
const bookScale = () => innerWidth <= 700 ? 1.6 : innerWidth <= 1000 ? 1.25 : 1;
function placeBooks() {
  camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
  items.forEach(it => {
    pC.copy(it.pos).project(camera);
    if (it.k <= 0 || pC.z > 1 || pC.z < -1) { it.el.style.display = "none"; return; }
    pT.copy(it.pos).addScaledVector(camUp, it.size[1] * it.k * bookScale() / 2).project(camera);
    const h = Math.abs(pT.y - pC.y) * innerHeight, sc = h / it.base;
    const x = (pC.x + 1) / 2 * innerWidth, y = (1 - pC.y) / 2 * innerHeight;
    const w = it.base * it.el.width / it.el.height;
    it.el.style.display = "block";
    it.el.style.transform = `translate(${(x - w * sc / 2).toFixed(1)}px, ${(y - h / 2).toFixed(1)}px) scale(${sc.toFixed(4)})`;
    it.el.style.zIndex = it.front ? 100000 : Math.round((1 - pC.z) * 40000);
  });
}
const easeBack = t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
function tick(now) {
  const lapse = state.lapseStart === null ? null : now - state.lapseStart;
  const inS = scoped();
  if (lapse !== null && lapse > inS.length * lapseMs + 400) state.lapseStart = null;
  let shown = inS.length;
  items.forEach(it => {
    let k = inScope(it.b) ? 1 : 0;
    if (k && state.lapseStart !== null) k = Math.max(0, Math.min(1, (lapse - it.order * lapseMs) / 300));
    if (state.lapseStart !== null && k > 0) k = easeBack(k);
    if (it.front) k *= 1.4;
    it.k = k;
    it.drop.visible = k > 0;
    it.pos.lerp(it.target, .08);
    const p = it.drop.geometry.attributes.position;
    p.setXYZ(0, it.pos.x, it.pos.y, it.pos.z);
    p.setXYZ(1, it.pos.x, -R, it.pos.z);
    p.needsUpdate = true;
  });
  if (state.lapseStart !== null) shown = Math.max(0, Math.min(inS.length, Math.ceil(lapse / lapseMs)));
  if (trailLine) {
    const p = trailLine.geometry.attributes.position;
    inS.forEach((it, i) => { if (i < p.count) p.setXYZ(i, it.pos.x, it.pos.y, it.pos.z); });
    p.needsUpdate = true;
    trailLine.geometry.setDrawRange(0, shown);
  }
  if (authorLines) {
    const p = authorLines.geometry.attributes.position;
    authorPairs.forEach(([a, b], i) => {
      p.setXYZ(2 * i, a.pos.x, a.pos.y, a.pos.z);
      p.setXYZ(2 * i + 1, b.pos.x, b.pos.y, b.pos.z);
    });
    p.needsUpdate = true;
  }
  if (camTarget) { camera.position.lerp(camTarget, .1); if (camera.position.distanceTo(camTarget) < .5) camTarget = null; }
  if (lookTarget) { controls.target.lerp(lookTarget, .1); if (controls.target.distanceTo(lookTarget) < .2) lookTarget = null; }
  controls.update();
  camera.updateMatrixWorld();
  placeBooks();
  renderer.render(scene, camera);
  topRenderer.render(labelScene, camera);
  requestAnimationFrame(tick);
}

// ---- データの出し入れ ----
let USER_ID = "";
function save() {
  try { localStorage.setItem(STORE, JSON.stringify({ books: BOOKS, source: SOURCE, user: USER_ID })); } catch (e) { console.warn(e); }
}
function toast(msg, ms = 3200) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.style.display = "block";
  clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = "none", ms);
}
// 取り込む。merge のときは同じ本は足さず、直した位置は引き継ぐ
function setBooks(list, source, { merge = false } = {}) {
  const prev = Object.fromEntries(BOOKS.map(b => [b.id, b]));
  list.forEach(b => {
    const p = prev[b.id];
    if (p && p.edited) { b.scores = p.scores; b.edited = true; b.genre = p.genre; }
    if (p && !b.cover && p.cover) b.cover = p.cover;
    if (p && !b.read_at && p.read_at) { b.read_at = p.read_at; b.rating = b.rating || p.rating; }
  });
  if (merge) {
    const ids = new Set(list.map(b => b.id));
    list = [...BOOKS.filter(b => !ids.has(b.id)), ...list];
  }
  BOOKS = list; SOURCE = source;
  clearSelection();
  if (state.step >= 0) endPresentation();
  STEPS = [];
  buildItems();
  state.focus = null;
  if (state.color === "rating" && !BOOKS.some(b => b.rating)) state.color = "genre";  // ★が一つも無ければジャンルで塗る
  const last = YEARS[YEARS.length - 1];
  applyScope(last && BOOKS.filter(b => b.read_at.startsWith(last)).length >= 8 ? last : "all");
  applySet(state.set, true);
  save();
  enrichBooks(BOOKS.filter(b => !b.cover || !b.year || !b.pages || b.author === "（作者不明）"), changed => {
    changed.forEach(b => { const it = byId[b.id]; if (it) { it.gen = makeCover(b); loadCover(it); } });
    updateYearSpan(); computePalettes(); placeItems(); refresh(); save();
  });
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE) || "null");
    if (d && d.books && d.books.length) { USER_ID = d.user || ""; setBooks(d.books.map(finishBook), d.source || ""); return true; }
  } catch (e) { console.warn(e); }
  return false;
}

// ---- 取り込みの窓 ----
const importer = document.getElementById("importer");
const setStatus = msg => document.getElementById("importStatus").textContent = msg;
const appUrl = () => location.href.split("#")[0];
function openImporter() {
  importer.classList.add("open");
  const bm = bookmarkletSource(appUrl());
  document.getElementById("bookmarklet").href = bm;
  document.getElementById("copyBm").onclick = () => navigator.clipboard.writeText(bm).then(() => setStatus("コードをコピーしました"));
  updateProfileLink();
}
function closeImporter() { importer.classList.remove("open"); setStatus(""); }
function updateProfileLink() {
  const el = document.getElementById("profileLink");
  el.innerHTML = USER_ID ? `ブクログに貼るリンク：<code>${esc(appUrl())}#booklog=${esc(encodeURIComponent(USER_ID))}</code>` : "";
}
importer.querySelector(".close").onclick = closeImporter;
importer.onclick = e => { if (e.target === importer) closeImporter(); };
document.getElementById("openImporter").onclick = openImporter;
document.getElementById("bookmarklet").onclick = e => { e.preventDefault(); setStatus("このボタンはブックマークバーへドラッグして使います"); };

async function readFile(f) {
  try {
    const text = decodeText(await f.arrayBuffer());
    const isJson = /\.json$/i.test(f.name) || /^\s*[[{]/.test(text);
    const r = isJson ? fromJSON(text) : fromBooklogCSV(text);
    if (!r.books.length) throw new Error("本が見つかりませんでした");
    USER_ID = "";
    setBooks(r.books, isJson ? "書き出したデータから" : "ブクログの記録から");
    closeImporter();
    toast(`${r.books.length}冊を取り込みました${r.skipped ? `（読み終わっていない ${r.skipped}冊は除外）` : ""}。表紙を探しています…`);
  } catch (e) { setStatus("読み込めませんでした：" + e.message); }
}
const drop = document.getElementById("drop");
document.getElementById("file").onchange = e => e.target.files[0] && readFile(e.target.files[0]);
["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => e.dataTransfer.files[0] && readFile(e.dataTransfer.files[0]));
addEventListener("dragover", e => e.preventDefault());
addEventListener("drop", e => { e.preventDefault(); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); });

async function loadUser(id) {
  setStatus("公開本棚を読み込んでいます…");
  try {
    const r = await fromBooklogUser(id);
    USER_ID = id;
    setBooks(r.books, `ブクログ @${id} の本棚から`);
    updateProfileLink();
    setStatus(`${r.books.length}冊を読み込みました${r.skipped ? `（読みたい・積読などの ${r.skipped}冊は除外）` : ""}`);
    toast(`@${id} の本棚から ${r.books.length}冊`);
    return true;
  } catch (e) {
    setStatus(`読み込めませんでした（${e.message}）。本棚が公開か確かめるか、CSV を使ってください。`);
    return false;
  }
}
document.getElementById("loadUser").onclick = () => {
  const id = document.getElementById("userId").value.trim().replace(/^.*booklog\.jp\/users\//, "").replace(/[/?#].*$/, "");
  if (id) loadUser(id);
};
document.getElementById("loadSample").onclick = () => {
  USER_ID = "";
  setBooks(SAMPLE_BOOKS.map(b => finishBook({ ...b, tags: [...b.tags] })), "サンプルの本棚");
  closeImporter();
};
document.getElementById("clearData").onclick = () => {
  if (!confirm("この端末に保存した本のデータを消しますか？")) return;
  localStorage.removeItem(STORE); BOOKS = []; SOURCE = ""; USER_ID = "";
  buildItems(); applyScope("all"); setStatus("消しました");
};
document.getElementById("exportJson").onclick = () => {
  const blob = new Blob([JSON.stringify({ app: "BOOK MAP", exported: new Date().toISOString(), books: BOOKS }, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "bookmap.json"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

// ブックマークレットから届いた本（ブクログの画面だけを受け付ける）
addEventListener("message", e => {
  if (!/^https:\/\/([a-z0-9-]+\.)?booklog\.jp$/.test(e.origin)) return;
  const d = e.data;
  if (!d || d.type !== "bookmap-import" || !Array.isArray(d.books)) return;
  e.source && e.source.postMessage("bookmap-ok", e.origin);
  if (handled.has(d.source)) return;
  handled.add(d.source);
  const books = fromScraped(d.books.slice(0, 3000));
  const merge = SOURCE.startsWith("ブクログの画面");
  setBooks(books, "ブクログの画面から", { merge });
  closeImporter();
  toast(`ブクログから ${books.length}冊${merge ? "を足しました" : "を持ってきました"}（合計 ${BOOKS.length}冊）`);
});
const handled = new Set();

// ---- はじめ ----
// URL の末尾で開き方を指定できる（例 #booklog=ID&set=2&view=上から&color=ジャンル&step=1）
const params = new URLSearchParams(location.hash.slice(1));
state.set = Math.max(0, Math.min(SETS.length - 1, (+params.get("set") || 1) - 1));
if (params.get("color")) state.color = ({ "評価": "rating", "ジャンル": "genre", "年": "year", "作家": "author" })[params.get("color")] || state.color;
buildItems();
applyScope("all");
(async () => {
  const user = params.get("booklog");
  let ok = false;
  if (user) ok = await loadUser(user);
  if (!ok) ok = load();
  if (!ok && params.get("from") !== "booklog") openImporter();
  if (params.get("scope") && (params.get("scope") === "all" || YEARS.includes(params.get("scope")))) applyScope(params.get("scope"));
  items.forEach(it => it.pos.copy(it.target));
  const startView = VIEWS.find(([n]) => n === params.get("view"));
  if (startView) camera.position.set(...startView[1]);
  if (params.get("step") && BOOKS.length) showStep(+params.get("step") - 1);
})();
document.fonts && document.fonts.ready.then(() => { drawAxisLabels(); applyVisibility(); });
requestAnimationFrame(tick);
