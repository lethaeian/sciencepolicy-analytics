/* BOOK MAP — Service Worker
 *
 * スコープは /bookmap/ 配下のみ。サイトのほかのページには干渉しない。
 *
 * 方針:
 *   - 画面一式（HTML・スクリプト・three.js・アイコン）を事前キャッシュし、電波が無くても前回の地図を開けるようにする。
 *   - HTML は network-first。更新版があれば取りに行き、無ければ手元の版を返す。
 *   - ブクログの API・表紙・書誌 API など外部への通信には介入しない（いつも最新の本棚を読む）。
 */

var VERSION = "v3";
var CACHE = "bookmap-shell-" + VERSION;

var SHELL = [
  "./",
  "./index.html",
  "./app.js",
  "./booklog.js",
  "./sample.js",
  "./vendor/three.min.js",
  "./vendor/OrbitControls.js",
  "./vendor/qrcode.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", function(event){
  event.waitUntil(
    caches.open(CACHE).then(function(cache){
      return cache.addAll(SHELL);
    }).then(function(){
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function(event){
  event.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(key){
        if(key.indexOf("bookmap-shell-") === 0 && key !== CACHE) return caches.delete(key);
      }));
    }).then(function(){
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function(event){
  var req = event.request;
  if(req.method !== "GET") return;

  var url;
  try{ url = new URL(req.url); }catch(e){ return; }

  // 外部（ブクログ・表紙・書誌 API）と、自分のスコープ外には介入しない。
  if(url.origin !== self.location.origin) return;
  if(url.pathname.indexOf(new URL("./", self.location.href).pathname) !== 0) return;

  if(req.mode === "navigate"){
    event.respondWith(
      fetch(req, { cache:"no-store" }).then(function(res){
        var copy = res.clone();
        caches.open(CACHE).then(function(cache){ cache.put("./index.html", copy); });
        return res;
      }).catch(function(){
        return caches.match("./index.html").then(function(hit){
          return hit || caches.match("./");
        });
      })
    );
    return;
  }

  // スクリプトは更新を早く届けたいので network-first、そのほかは cache-first。
  var isCode = /\.(js|webmanifest)$/.test(url.pathname) && url.pathname.indexOf("/vendor/") < 0;
  if(isCode){
    event.respondWith(
      fetch(req, { cache:"no-cache" }).then(function(res){
        if(res && res.status === 200){
          var copy = res.clone();
          caches.open(CACHE).then(function(cache){ cache.put(req, copy); });
        }
        return res;
      }).catch(function(){ return caches.match(req); })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(function(hit){
      if(hit) return hit;
      return fetch(req).then(function(res){
        if(res && res.status === 200 && res.type === "basic"){
          var copy = res.clone();
          caches.open(CACHE).then(function(cache){ cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});
