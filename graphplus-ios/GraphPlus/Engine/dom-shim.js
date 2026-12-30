// Stand-ins for the browser objects the web app's script touches, so it runs unchanged in
// JavaScriptCore. Every DOM call lands on an inert proxy; nothing here draws anything.
// Storage goes to native code (UserDefaults) through __native, which Swift installs first.
var window = globalThis;
var __inert = new Proxy(function () {}, {
  get: function (t, k) {
    if (k === Symbol.toPrimitive) return function () { return ''; };
    return __inert;
  },
  set: function () { return true; },
  apply: function () { return __inert; },
  construct: function () { return __inert; }
});
var document = __inert;
var ResizeObserver = __inert, MutationObserver = __inert;
var matchMedia = __inert, getComputedStyle = __inert;
var devicePixelRatio = 1;
var localStorage = {
  getItem: function (k) { var v = __native.get(k); return v == null || v === '' ? null : String(v); },
  setItem: function (k, v) { __native.set(k, String(v)); }
};
// The web app debounces saves with setTimeout; Swift decides when to persist, so run now.
var setTimeout = function (f) { f(); return 0; };
var clearTimeout = function () {};
