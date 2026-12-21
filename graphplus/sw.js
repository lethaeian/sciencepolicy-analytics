/* Graph+ 関数電卓 — Service Worker
 *
 * スコープは /graphplus/ 配下のみ。サイト本体（政策分析ページ）や
 * 他のウィジェットには一切干渉しない。
 *
 * 方針:
 *   - 外部と通信しないアプリなので、シェル一式を事前キャッシュして
 *     完全にオフラインで動くようにする。履歴・関数・設定は端末の localStorage にだけ残る。
 *   - HTML は network-first。更新版があれば取りに行き、無ければ手元の版を返す。
 */

var VERSION = "v13";
var CACHE = "graphplus-shell-" + VERSION;

var SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest?v=12",
  "./icon-192.png?v=12",
  "./icon-512.png?v=12",
  "./icon-maskable-512.png?v=12",
  "./apple-touch-icon.png?v=12"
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
        if(key.indexOf("graphplus-shell-") === 0 && key !== CACHE) return caches.delete(key);
      }));
    }).then(function(){
      return self.clients.claim();
    }).then(function(){
      // 古い画面のまま開きっぱなしの窓を、こちら側から読み込み直させる。
      return self.clients.matchAll({ type:"window" }).then(function(list){
        list.forEach(function(client){
          if(client && typeof client.navigate === "function"){
            try{ client.navigate(client.url).catch(function(){}); }
            catch(e){ /* 未対応の環境では次回起動時に更新される */ }
          }
        });
      });
    })
  );
});

self.addEventListener("fetch", function(event){
  var req = event.request;
  if(req.method !== "GET") return;

  var url;
  try{ url = new URL(req.url); }catch(e){ return; }

  // Google Fonts だけは手元に残し、オフラインでも同じ書体で表示する。
  if(url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com"){
    event.respondWith(
      caches.match(req).then(function(hit){
        var net = fetch(req).then(function(res){
          if(res && (res.ok || res.type === "opaque")){
            var copy = res.clone();
            caches.open(CACHE).then(function(cache){ cache.put(req, copy); });
          }
          return res;
        }).catch(function(){ return hit; });
        return hit || net;
      })
    );
    return;
  }

  // 自分のスコープ外には介入しない。
  if(url.origin !== self.location.origin) return;
  if(url.pathname.indexOf(new URL("./", self.location.href).pathname) !== 0) return;

  if(req.mode === "navigate"){
    event.respondWith(
      // HTTPキャッシュを経由すると配信側の max-age の間だけ古いHTMLが返る。常に取り直す。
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
