// JSON API between the web app's logic (web-core.js) and the SwiftUI front end.
// Swift calls GP.* functions; each returns nothing or a JSON string. Math and messages are
// handed over as the same small HTML fragments the web app renders (frac, sqrt, pw, sub, …),
// which MathMarkup.swift lays out natively.

// The web app redraws the DOM after every change; here Swift redraws, so only persist.
render = function () { save(); };
drawGraph = function () {};
renderSheet = function () {};

var GP = (function () {
  function calcModel() {
    var hs = C.hist, n = C.mode === 'result' ? hs.length - 1 : hs.length, cur;
    var hist = hs.slice(0, n).map(function (e, i) {
      return { i: i, expr: mathH(e.root), res: formHTML(e.forms[e.fi]), multi: e.forms.length > 1 };
    });
    if (C.mode === 'result') {
      var i = hs.length - 1, e = hs[i];
      cur = { final: true, i: i, expr: mathH(e.root), res: formHTML(e.forms[e.fi]),
              toggle: e.forms.length > 1 ? (e.fi === 0 ? '小数で表示' : '厳密値で表示') : null };
    } else {
      cur = { final: false, expr: mathH(C.ed.root, C.ed.cur),
              res: C.err ? null : (preview() || null), err: C.err ? errText(C.err) : null };
    }
    return { hist: hist, cur: cur };
  }

  function readoutModel() {
    var tr = G.trace;
    if (G.pick && tr) return { kind: 'pick', title: G.pick.kind === 'area' ? '面積' : '∫dx',
      sub: (G.pick.step ? '上端' : '下端') + 'をグラフ上でタップ', html: '<span class="k">x</span> ' + fs(tr.x), stepper: true, go: true };
    if (G.msg) return { kind: 'msg', html: G.msg, stepper: false, go: false };
    if (tr && fnOf(tr.fi)) {
      var y = snap(fnOf(tr.fi)(tr.x));
      return { kind: 'trace', fi: tr.fi, html: '<b style="color:var(--c' + (tr.fi + 1) + ')">y<sub>' + (tr.fi + 1) + '</sub></b>  <span class="k">x</span> ' + fs(tr.x) + '  <span class="k">y</span> ' + fs(y), stepper: true, go: false };
    }
    return { kind: 'hint', html: '<span class="k">タップでトレース・ドラッグで移動・ピンチで拡大縮小</span>', stepper: false, go: false };
  }

  function graphModel() {
    return {
      funcs: G.funcs.map(function (f, i) {
        var ed = !!(G.edit && G.fsel === i);
        return { on: f.on, empty: !f.root.items.length, editing: ed, html: mathH(f.root, ed ? G.edit.cur : null) };
      }),
      ferr: G.ferr || null,
      tool: G.pick ? G.pick.kind : (G.tool || null),
      tools: TOOLS.filter(function (t) { return t[0] !== '|'; }).map(function (t) { return { k: t[0], l: t[1] }; }),
      readout: readoutModel()
    };
  }

  function tableModel() {
    var act = activeFuncs().slice(0, 4), rows = [];
    if (act.length) for (var r = 0; r < 60; r++) {
      var x = snap(G.tStart + r * G.tStep);
      rows.push([fs(x, 6)].concat(act.map(function (i) { return fs(fnOf(i)(x), 7); })));
    }
    return { cols: act, rows: rows, start: minus(G.tStart), step: G.tStep, steps: [0.1, 0.25, 0.5, 1, 2] };
  }

  function eqModel() {
    var t = eqT(), v = eqV(), cc = t.kind === 'poly' ? t.deg + 1 : t.m + 1, rows = v.length / cc, cells = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cc; c++) {
      var i = r * cc + c, sel = i === E.sel;
      cells.push({ i: i, lab: 'abcd'[c] + (rows > 1 ? SUBN[r] : ''), sel: sel, editing: sel && !!E.ed,
                   html: sel && E.ed ? mathH(E.ed.root, E.ed.cur) : '<span class="m">' + fHTML(v[i]) + '</span>' });
    }
    var out = eqSolve();
    return { types: EQT.map(function (q) { return q.n; }), ti: E.ti, template: eqTemplate(t), rows: rows, cols: cc,
             cells: cells, err: E.err || null, out: out };
  }

  function sheetModel() {
    var vars = ['x', 'y'].concat('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')).map(function (k) {
      return { k: k, v: fs(S.vars[k], 10), ins: k === 'x' ? 'x' : k === 'y' ? 'yv' : 'L:' + k };
    });
    return { kind: U.sheet, tab: U.sheetTab, ans: fs(S.ans, 10), vars: vars,
             cats: CATS.map(function (c) { return { k: c[0], s: c[1], d: c[2] }; }) };
  }

  function keyList(rows) {
    return rows.map(function (r) { return r.map(function (k) {
      return { a: k.a, l: k.l, a2: k.a2 || null, l2: k.l2 || null, c: k.c || '' };
    }); });
  }

  var api = {
    state: function () {
      var m = { mode: U.mode, second: U.second, angle: S.angle, exact: S.exact, norm: S.norm,
                keys: !(U.mode === 'table' || (U.mode === 'graph' && !G.edit)), sheet: U.sheet ? sheetModel() : null };
      if (U.mode === 'calc') m.calc = calcModel();
      else if (U.mode === 'graph') m.graph = graphModel();
      else if (U.mode === 'table') m.table = tableModel();
      else m.eq = eqModel();
      return JSON.stringify(m);
    },
    keys: function () { return JSON.stringify({ f: keyList(FK), n: keyList(MK) }); },
    // a keypad press, resolving the 2nd layer the way the web keypad does
    press: function (a, a2) {
      if (a === 'second') { U.second = !U.second; return; }
      var x = U.second && a2 ? a2 : a; U.second = false; dispatch(x);
    },
    action: function (a) { U.second = false; dispatch(a); },
    setMode: function (m) { setMode(m); },
    // taps inside the display, mirroring the web app's #disp click handler
    tap: function (kind, v) {
      switch (kind) {
        case 'load': loadHist(+v); C.rec = -1; break;
        case 'fmt': var h = C.hist[+v]; h.fi = (h.fi + 1) % h.forms.length; break;
        case 'angle': S.angle = { Rad: 'Deg', Deg: 'Grad', Grad: 'Rad' }[S.angle]; break;
        case 'exact': S.exact = !S.exact; break;
        case 'tool': graphTool(v); break;
        case 'step': stepTrace(+v); break;
        case 'go': pickStep(); break;
        case 'vis': var f = G.funcs[+v]; f.on = !f.on; if (G.trace && activeFuncs().indexOf(G.trace.fi) < 0) G.trace = null; break;
        case 'edit': var i = +v; if (!(G.edit && G.fsel === i)) editFunc(i); break;
        case 'done': finishEdit(); break;
        case 'tstart': G.tStart = snap(G.tStart + (+v) * G.tStep * 4); break;
        case 'tstep': G.tStep = +v; break;
        case 'eqt': eqCommit() || (E.ed = null); E.ti = +v; E.sel = 0; E.err = null; break;
        case 'cell': if (!eqCommit()) E.ed = null; E.sel = +v; break;
      }
      save();
    },
    sheet: function (kind, tab) { U.sheet = kind; if (tab) U.sheetTab = tab; },
    closeSheet: function () { U.sheet = null; },
    sheetTab: function (t) { U.sheetTab = t; },
    insert: function (a) { U.sheet = null; U.second = false; dispatch(a); },
    storeVar: function (k) { S.vars[k] = S.ans; save(); },
    setting: function (k, v) { if (k === 'exact') S.exact = v === '1'; else S[k] = v; save(); },
    clearHist: function () { C.hist = []; C.mode = 'edit'; C.ed.clear(); save(); },
    clearVars: function () { Object.keys(S.vars).forEach(function (k) { S.vars[k] = 0; }); S.ans = 0; save(); },

    // ---- graph plotting: Swift draws, JS samples the functions ----
    win: function () { return JSON.stringify(G.win); },
    setWin: function (xmin, xmax, ymin, ymax) { G.win.xmin = xmin; G.win.xmax = xmax; G.win.ymin = ymin; G.win.ymax = ymax; },
    zoom: function (f, px, py, W, H) { zoomAt(Object.assign({}, G.win), f, px, py, W, H); },
    // pinch: zoom from the window the gesture started with
    zoomFrom: function (xmin, xmax, ymin, ymax, f, px, py, W, H) { zoomAt({ xmin: xmin, xmax: xmax, ymin: ymin, ymax: ymax }, f, px, py, W, H); },
    resetWin: function () { Object.assign(G.win, WIN0); },
    saveNow: function () { save(); },
    // curves, shaded area and markers, all in pixel coordinates of a W×H plot
    plot: function (W, H) {
      var w = G.win, sx = W / (w.xmax - w.xmin), sy = H / (w.ymax - w.ymin);
      var X = function (x) { return (x - w.xmin) * sx; }, Y = function (y) { return H - (y - w.ymin) * sy; };
      var curves = [];
      activeFuncs().forEach(function (i) {
        var f = fnOf(i), segs = [], seg = null, prev = 0;
        for (var p = 0; p <= W; p += 1) {
          var y = f(w.xmin + p / sx);
          if (!isFinite(y)) { seg = null; continue; }
          var yp = Y(y);
          if (seg && ((yp < 0 && prev > H) || (yp > H && prev < 0))) seg = null;
          yp = Math.max(-H * 3, Math.min(H * 4, yp));
          if (!seg) { seg = []; segs.push(seg); }
          seg.push(Math.round(p * 10) / 10, Math.round(yp * 10) / 10); prev = yp;
        }
        curves.push({ i: i, segs: segs });
      });
      var area = null;
      if (G.area) {
        var A = G.area, f = fnOf(A.fi), g = A.gi != null ? fnOf(A.gi) : function () { return 0; };
        if (f && g) {
          var n = Math.max(2, Math.ceil((A.b - A.a) * sx)), pts = [];
          for (var k = 0; k <= n; k++) { var x = A.a + (A.b - A.a) * k / n; pts.push(X(x), Y(f(x))); }
          for (k = n; k >= 0; k--) { x = A.a + (A.b - A.a) * k / n; pts.push(X(x), Y(g(x))); }
          area = pts.map(function (v) { return isFinite(v) ? Math.max(-H * 3, Math.min(H * 4, v)) : 0; });
        }
      }
      var trace = null;
      if (G.trace) { var tf = fnOf(G.trace.fi); if (tf) { var ty = tf(G.trace.x); if (isFinite(ty)) trace = { fi: G.trace.fi, x: X(G.trace.x), y: Y(ty) }; } }
      var pick = G.pick && G.pick.step === 1 ? X(G.pick.a) : null;
      return JSON.stringify({ win: w, curves: curves, area: area, trace: trace, pick: pick });
    },
    // a tap on the plot (pixel position in a W×H plot), the web app's tapAt
    plotTap: function (px, py, W, H) {
      var w = G.win, x = w.xmin + px / W * (w.xmax - w.xmin), y = w.ymax - py / H * (w.ymax - w.ymin);
      var act = activeFuncs(); if (!act.length) return;
      var st = tstep(), xs = snap(Math.round(x / st) * st);
      if (G.pick) { G.trace.x = xs; pickStep(); return; }
      var best = act[0], bd = Infinity;
      act.forEach(function (i) { var d = Math.abs(fnOf(i)(xs) - y); if (d < bd) { bd = d; best = i; } });
      G.trace = { fi: best, x: xs }; G.msg = null; G.tool = 'trace';
    }
  };
  return api;
})();
