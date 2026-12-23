/* KABINETT – Service Worker
   - Offline-Cache der App-Dateien (die App startet auch ohne Netz; Online-Spiel braucht natürlich Netz).
   - HTML/JS/CSS: "erst Netz, dann Cache" (Updates kommen sofort an, Offline klappt trotzdem).
   - Icons/Bilder: "erst Cache".  Supabase-Bibliothek (CDN): wird beim ersten Mal mitgespeichert.
   - Neue Version: VERSION erhöhen -> installieren.js zeigt "Neue Version verfügbar" -> Klick aktiviert sie.
   WICHTIG: Bei jeder veröffentlichten Änderung an index.html/inhalte*.js/online/* die VERSION hochzählen. */
const VERSION = 'kabinett-v24';
const STIMMEN_CACHE = 'stimmen-v1';   // KI-Sprachclips: eigener Cache, bleibt bei neuen Versionen erhalten
const DATEIEN = [
  './', './index.html', './inhalte.js', './inhalte2.js', './inhalte3.js', './inhalte4.js', './inhalte5.js', './inhalte6.js', './inhalte7.js', './look.css', './manifest.json', './icon.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './online/config.js', './online/netz.js', './online/lobby.js', './online/online.css', './online/installieren.js', './stimmen/index.json'
];

self.addEventListener('install', function(e){
  // einzeln laden, damit eine fehlende Datei nicht alles verhindert
  e.waitUntil(caches.open(VERSION).then(function(c){
    return Promise.all(DATEIEN.map(function(u){ return c.add(u).catch(function(){}); }));
  }));
  // Kein skipWaiting hier: die neue Version wartet, bis der Spieler "Neu laden" tippt (kein Abbruch mitten im Spiel).
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k.indexOf('kabinett-') === 0 && k !== VERSION; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('message', function(e){
  if(e.data === 'SKIP_WAITING') self.skipWaiting();
  if(e.data === 'VERSION' && e.source) e.source.postMessage({typ: 'VERSION', version: VERSION});
});

function netzDannCache(req){
  return new Promise(function(res){
    let fertig = false;
    const aus = setTimeout(function(){          // sehr langsames Netz: Cache nehmen
      caches.match(req).then(function(c){ if(c && !fertig){ fertig = true; res(c); } });
    }, 4000);
    fetch(req).then(function(r){
      clearTimeout(aus);
      if(r && r.ok){ const k = r.clone(); caches.open(VERSION).then(function(c){ c.put(req, k); }); }
      if(!fertig){ fertig = true; res(r); }
    }).catch(function(){
      clearTimeout(aus);
      caches.match(req).then(function(c){ if(!fertig){ fertig = true; res(c || Response.error()); } });
    });
  });
}
function cacheDannNetz(req){
  return caches.match(req).then(function(c){
    return c || fetch(req).then(function(r){
      if(r && (r.ok || r.type === 'opaque')){ const k = r.clone(); caches.open(VERSION).then(function(cc){ cc.put(req, k); }); }
      return r;
    });
  });
}

// Sprachclips (mp3, ~10 MB): beim ersten Abspielen in den Cache legen, danach cache-first. Range-Anfragen (Safari/iOS) werden aus dem Cache beantwortet.
function rangeAntwort(req, r){
  const rg = req.headers.get('range');
  if(!rg || !r || r.status !== 200) return r;
  const m = /bytes=(\d*)-(\d*)/.exec(rg);
  if(!m) return r;
  return r.blob().then(function(b){
    const size = b.size;
    const s = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
    const e = (m[1] === '' || m[2] === '') ? size - 1 : Math.min(Number(m[2]), size - 1);
    if(s > e || s >= size) return new Response(null, {status: 416, headers: {'Content-Range': 'bytes */' + size}});
    return new Response(b.slice(s, e + 1), {status: 206, headers: {'Content-Type': r.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': 'bytes ' + s + '-' + e + '/' + size, 'Content-Length': String(e - s + 1)}});
  });
}
function clipCacheFirst(req){
  const key = new Request(req.url);
  return caches.open(STIMMEN_CACHE).then(function(c){
    return c.match(key).then(function(hit){
      return hit || fetch(key).then(function(r){ if(r && r.ok) c.put(key, r.clone()); return r; });
    });
  }).then(function(r){ return rangeAntwort(req, r); });
}
self.addEventListener('fetch', function(e){
  const req = e.request;
  if(req.method !== 'GET') return;
  const u = new URL(req.url);
  if(u.protocol !== 'http:' && u.protocol !== 'https:') return;
  if(u.hostname.indexOf('supabase.co') !== -1) return;                     // Realtime/API nie anfassen
  if(u.origin === location.origin){
    if(/\/stimmen\/.+\.mp3$/.test(u.pathname)) return e.respondWith(clipCacheFirst(req));
    if(/\/(icons\/|icon\.svg)/.test(u.pathname)) return e.respondWith(cacheDannNetz(req));
    return e.respondWith(netzDannCache(req));
  }
  if(u.hostname === 'cdn.jsdelivr.net') return e.respondWith(cacheDannNetz(req));
});
