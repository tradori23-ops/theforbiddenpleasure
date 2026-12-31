/* LUX COMICS & MEDUSA COMICS — Service Worker
   Strategia mista:
   - loader.js e le pagine (navigazioni, es. apertura di index.html,
     admin.html...) vanno SEMPRE prima in rete. Sono i file che decidono
     quale versione di tutto il resto caricare (tramite il numero V dentro
     loader.js): se restassero in cache vecchia, un dispositivo potrebbe
     restare bloccato su una versione superata per sempre, anche dopo
     mille aggiornamenti di app.js/style.css — è successo davvero, da qui
     questa correzione. La cache qui serve solo come riserva se sei offline.
     v219: "prima in rete" ha un limite di attesa. Su 2G/3G o con segnale
     ballerino la rete può metterci 10-30 secondi solo per la pagina: se non
     risponde entro 3 secondi (2,5 per loader.js) si apre la copia salvata e
     la rete finisce di scaricare in sottofondo, così la volta dopo è già
     aggiornata. Mai bloccati su una versione vecchia: al massimo una
     apertura in ritardo.
   - v219: all'installazione si salva subito il "guscio" dell'app (pagine
     principali, app.js, style.css, intestazione e piè di pagina della
     versione in uso), quasi sempre senza traffico in più perché il
     browser li ha appena scaricati: dalla seconda apertura l'app parte
     dalla memoria del telefono anche dopo giorni.
   - Tutto il resto (style.css, app.js — già versionati con ?v=N — font,
     immagini, icone) resta "stale-while-revalidate": si serve subito
     dalla cache se c'è, e si aggiorna in background per la prossima
     volta — questo è ciò che rende le riaperture quasi istantanee.
   Il contenuto vero (catalogo, messaggi, notifiche) non passa mai da qui:
   arriva sempre live da Supabase, quindi resta sempre aggiornato
   indipendentemente da questa cache. */

/* v303: niente file vuoti. Il 13 dicembre 2026 GitHub ha mandato per qualche ora molti file vuoti (anche loader.js):
   salvati qui, il sito restava rotto (pagina bianca, immagini mancanti) finché non si cancellava la cronologia. Ora un
   file vuoto non si salva e una copia vuota non si usa; se la pagina o loader.js arrivano vuoti si apre la copia salvata;
   la memoria cambia nome (lux-comics-v6), così quella di prima, forse con dentro file vuoti, si butta da sola; e se la
   pagina «anticipata» (navigation preload) non arriva entro 4 secondi, la si chiede di nuovo. */

/* v254: le pagine arrivano prima (navigation preload: la rete parte mentre il service worker si sveglia) e
   le notifiche hanno l'icona nuova dell'app e, su Android, il distintivo del sigillo (sagoma bianca). */
var CACHE_NAME = 'lux-comics-v7'; // v353: la v6 poteva restare incollata a un loader.js vecchio (vedi sotto) // v303: prima «lux-comics-v5» (poteva avere dentro file vuoti)
var CORE_ASSETS = [
  './',
  './index.html'
];

var SHELL_PAGES = ['./schedario.html', './community.html', './contatti.html', './chat.html'];
var SHELL_FILES = ['./logo-sm.webp', './smallnox-calm.webp', './qrcode-lib.js', './manifest.json', './app-icon-192.png']; // (v254: l'icona dell'app)
var VERSIONED_FILES = ['app.js', 'style.css', 'chrome-top.html', 'chrome-footer.html', 'chrome-modals.html'];

// si salva solo una risposta buona e "diretta": una risposta arrivata dopo un
// reindirizzamento, usata poi per aprire una pagina, i browser la rifiutano
// v303: e piena: un file vuoto (GitHub a volte li ha mandati così) non si salva mai
function emptyBody(res){ return !!res && res.headers.get('content-length') === '0'; }
function okToSave(res){ return !!(res && res.ok && res.status === 200 && !res.redirected && !emptyBody(res)); }
// v303: si salva solo dopo aver visto che non è vuota davvero (non sempre il server dice quanto è lunga)
function saveIfFull(cache, key, res){
  if(!okToSave(res)) return Promise.resolve(false);
  return res.clone().arrayBuffer().then(function(b){
    if(!b || !b.byteLength) return false;
    return cache.put(key, res).then(function(){ return true; });
  }).catch(function(){ return false; });
}
function isEmptyResponse(res){
  if(!res || res.status !== 200) return Promise.resolve(false);
  if(emptyBody(res)) return Promise.resolve(true);
  return res.clone().arrayBuffer().then(function(b){ return !b || !b.byteLength; }, function(){ return false; });
}

// loader.js decide quale versione di tutto il resto caricare. Una sua copia
// salvata non deve MAI chiedere file che non sono salvati (offline sarebbe una
// pagina vuota): prima si salvano app.js, style.css e le parti condivise della
// sua versione, e solo se ci sono tutti si sostituisce la copia di loader.js.
function saveLoaderCoherently(cache, key, resp){
  return resp.clone().text().then(function(txt){
    var m = /var V = "(\d+)"/.exec(txt);
    if(!m) return;
    return Promise.all(VERSIONED_FILES.map(function(f){
      var abs = new URL('./' + f + '?v=' + m[1], self.location).href;
      return cache.match(abs).then(function(hit){
        if(hit) return;
        return fetch(abs).then(function(r){ return saveIfFull(cache, abs, r).then(function(ok){ if(!ok) throw new Error('manca ' + f); }); }); // (v303: mai vuoto)
      });
    })).then(function(){
      return cache.put(key, resp).then(function(){
        // v353: le versioni precedenti degli stessi file se ne vanno subito. Ogni
        // versione pesa più di 3 MB: tenendole tutte la memoria si riempie, cache.put
        // comincia a fallire e il sito resta incollato alla versione vecchia.
        VERSIONED_FILES.forEach(function(f){
          dropOlderVersions(cache, new URL('./' + f + '?v=' + m[1], self.location));
        });
      });
    });
  }).catch(function(){ /* manca qualcosa: resta la copia di prima, che è coerente */ });
}

// Il guscio dell'app: pagine principali, immagini fisse, e la versione indicata
// da loader.js. Ogni file è facoltativo: se la rete cade l'installazione va avanti.
function precacheShell(){
  return caches.open(CACHE_NAME).then(function(cache){
    return Promise.all(SHELL_PAGES.concat(SHELL_FILES).map(function(u){
      var abs = new URL(u, self.location).href;
      return cache.match(abs).then(function(hit){
        if(hit) return;
        return fetch(abs).then(function(res){ return saveIfFull(cache, abs, res); }).catch(function(){}); // (v303)
      });
    })).then(function(){
      return fetch('./loader.js').then(function(r){
        if(okToSave(r)) return saveLoaderCoherently(cache, new URL('./loader.js', self.location).href, r);
      }).catch(function(){});
    });
  });
}

self.addEventListener('install', function(event){
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache){
      // una per una (non addAll): un file che manca o che arriva reindirizzato non blocca gli altri
      return Promise.all(CORE_ASSETS.map(function(u){
        return fetch(u).then(function(res){ return saveIfFull(cache, u, res); }).catch(function(){}); // (v303)
      }));
    }).then(function(){
      // qualche secondo di pausa: la pagina che sta aprendo ha la precedenza sulla banda
      return new Promise(function(res){ setTimeout(res, 3000); });
    }).then(precacheShell)
  );
});

var OFFLINE_CATALOG_CACHE = 'lux-offline-catalog-v1'; // mai da cancellare agli aggiornamenti — è la cache dei verificati, deve sopravvivere

// File che il sito non usa più ma che le versioni precedenti tenevano in
// cache: occupano spazio sul telefono per niente (support-banner.png da solo
// pesava più di 3 MB, "app.js" senza ?v= era un doppione da 1 MB).
var OBSOLETE_PATHS = ['/app.js', '/support-banner.png', '/hero-bg.jpg'];

self.addEventListener('activate', function(event){
  event.waitUntil(
    (self.registration.navigationPreload ? self.registration.navigationPreload.enable().catch(function(){}) : Promise.resolve()) // v254
    .then(function(){ return caches.keys(); }).then(function(keys){
      return Promise.all(keys.filter(function(k){ return k !== CACHE_NAME && k !== OFFLINE_CATALOG_CACHE; }).map(function(k){ return caches.delete(k); }));
    }).then(function(){
      return caches.open(CACHE_NAME).then(function(cache){
        return cache.keys().then(function(reqs){
          // 1) file che il sito non usa più
          var doomed = reqs.filter(function(r){
            var u = new URL(r.url);
            return !u.search && OBSOLETE_PATHS.some(function(p){ return u.pathname.slice(-p.length) === p; });
          });
          // 2) per ogni file con ?v=N si tiene solo la versione più recente
          var newest = {};
          reqs.forEach(function(r){
            var u = new URL(r.url);
            var v = parseInt(u.searchParams.get('v'), 10);
            if(isNaN(v)) return;
            if(!newest[u.pathname] || v > newest[u.pathname]) newest[u.pathname] = v;
          });
          reqs.forEach(function(r){
            var u = new URL(r.url);
            var v = parseInt(u.searchParams.get('v'), 10);
            if(!isNaN(v) && v < newest[u.pathname]) doomed.push(r);
          });
          // 3) pagine salvate dalla v218 col "?..." nell'indirizzo (chat.html?user=…):
          // dalla v219 una pagina si salva una volta sola, senza "?"
          reqs.forEach(function(r){
            var u = new URL(r.url);
            if(u.search && !u.searchParams.has('v') && (/\.html$/.test(u.pathname) || /\/$/.test(u.pathname))) doomed.push(r);
          });
          return Promise.all(doomed.map(function(r){ return cache.delete(r); }));
        });
      }).catch(function(){});
    }).then(function(){ return self.clients.claim(); })
  );
});

/* I file con ?v=N nell'indirizzo (app.js, style.css, chrome-*.html) non
   cambiano mai: quando esce una versione nuova cambia l'indirizzo stesso.
   Quando ne salviamo una, le versioni vecchie dello stesso file si buttano. */
function dropOlderVersions(cache, url){
  cache.keys().then(function(reqs){
    reqs.forEach(function(r){
      var u = new URL(r.url);
      if(u.pathname === url.pathname && u.searchParams.has('v') && u.search !== url.search) cache.delete(r);
    });
  }).catch(function(){});
}

// Per gli altri file (immagini, icone, font del sito) il controllo in rete
// "ci sono novità?" si fa al massimo ogni 10 minuti per file, non a ogni
// singola pagina aperta.
var REVALIDATE_EVERY_MS = 10 * 60 * 1000;
var lastRevalidated = {};

// La risposta della rete se arriva entro "waitMs"; altrimenti la copia salvata
// (se c'è: senza copia si aspetta la rete). Senza rete: la copia, o la home.
function networkOrSavedCopy(net, key, waitMs, isNav){
  return new Promise(function(resolve){
    var done = false;
    function finish(r){ if(!done && r){ done = true; resolve(r); } }
    var timer = setTimeout(function(){
      caches.open(CACHE_NAME).then(function(cache){ return cache.match(key); }).then(finish, function(){});
    }, waitMs);
    net.then(function(response){
      // errore del server (per loader.js: qualunque errore) con una copia salvata → la copia
      var bad = !response || (response.type !== 'opaqueredirect' && !response.ok && (!isNav || response.status >= 500));
      return (bad ? Promise.resolve(false) : isEmptyResponse(response)).then(function(empty){ // v303: vuota = come un errore
      clearTimeout(timer);
      if(!bad && !empty) return finish(response);
      caches.open(CACHE_NAME).then(function(cache){ return cache.match(key); })
        .then(function(hit){ finish(hit || response || new Response('', { status: 504, statusText: 'Offline' })); },
              function(){ finish(response || new Response('', { status: 504, statusText: 'Offline' })); });
      });
    }, function(){
      clearTimeout(timer);
      caches.open(CACHE_NAME).then(function(cache){
        return cache.match(key).then(function(hit){
          if(hit || !isNav) return hit;
          return cache.match(self.location.origin + '/index.html').then(function(home){ return home || cache.match(self.location.origin + '/'); });
        });
      }).then(function(hit){
        // offline e nessuna copia: sempre una Response vera, mai undefined
        finish(hit || new Response(isNav ? 'Connessione assente e nessuna copia salvata disponibile.' : '', {
          status: isNav ? 503 : 504, statusText: 'Offline', headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        }));
      }, function(){ finish(new Response('', { status: 504, statusText: 'Offline' })); });
    });
  });
}

function isAlwaysFreshRequest(req, url){
  // Navigazioni = apertura di una pagina (index.html, admin.html, ecc.)
  if(req.mode === 'navigate') return true;
  // loader.js per nome file, indipendentemente dal path esatto
  if(/\/loader\.js$/.test(url.pathname)) return true;
  return false;
}

self.addEventListener('fetch', function(event){
  var req = event.request;
  if(req.method !== 'GET') return;

  var url = new URL(req.url);
  // le chiamate a Supabase (dati, autenticazione, storage) non passano
  // MAI dalla cache: devono essere sempre live, non è "la corazza" del sito
  if(url.origin !== self.location.origin) return;

  // v321: i video (lo studio) il browser li chiede a pezzi (Range): Safari vuole le risposte a pezzi, quindi
  // non passano dalla cache del service worker (li tiene la cache normale del browser)
  if(req.headers.has('range') || /\.(mp4|webm|m4v)$/i.test(url.pathname)) return;

  // Rete-prima per pagine e loader.js: se c'è connessione, sono SEMPRE
  // aggiornati. v219: se la rete non risponde entro pochi secondi si apre la
  // copia salvata; la risposta della rete, quando arriva, aggiorna la copia.
  if(isAlwaysFreshRequest(req, url)){
    var isNav = req.mode === 'navigate';
    // le pagine si salvano senza "?..." (chat.html?user=X e chat.html sono la stessa pagina)
    var key = isNav ? url.origin + url.pathname : req.url;
    // v254: la pagina già partita mentre il service worker si svegliava (navigation preload), se c'è
    var net = (isNav && event.preloadResponse) ? Promise.race([Promise.resolve(event.preloadResponse), new Promise(function(res){ setTimeout(function(){ res(null); }, 4000); })]) // (v303: al massimo 4 secondi)
      .then(function(r){ return r || fetch(req); }, function(){ return fetch(req); }) : fetch(req);
    event.waitUntil(net.then(function(response){
      if(!okToSave(response)) return;
      var copy = response.clone();
      return caches.open(CACHE_NAME).then(function(cache){
        if(isNav) return saveIfFull(cache, key, copy); // (v303: mai una pagina vuota)
        /* loader.js. Fino alla v352 qui si aspettavano 5 secondi, sperando che
           intanto fosse la pagina a scaricare i file della versione nuova. Ma
           se il browser spegne il service worker, o se si cambia pagina prima,
           quell'attesa non finisce mai: il loader salvato resta quello vecchio
           e il sito non si aggiorna PIÙ, per sempre. È successo davvero: il
           31 dicembre 2026 un browser era fermo alla v351 con la v352 online.
           Ora i file se li scarica saveLoaderCoherently, subito. */
        return saveLoaderCoherently(cache, key, copy);
      }).catch(function(){});
    }).catch(function(){}));
    event.respondWith(networkOrSavedCopy(net, key, isNav ? 3000 : 2500, isNav));
    return;
  }

  // Prima questo ramo riscaricava in sottofondo OGNI file a OGNI pagina
  // aperta, anche quelli già in cache e immutabili: circa 1-2 MB in più a
  // ogni cambio pagina (app.js da solo pesa 1 MB), che rubavano banda a
  // copertine e dati proprio mentre la pagina si stava caricando.
  var versioned = url.searchParams.has('v');
  event.respondWith(
    caches.open(CACHE_NAME).then(function(cache){
      return cache.match(req).then(function(cached){
        if(cached && emptyBody(cached)){ cache.delete(req); cached = undefined; } // (v303: una copia vuota non vale)
        if(cached && versioned) return cached; // immutabile: niente da ricontrollare
        var now = Date.now();
        if(cached && lastRevalidated[req.url] && now - lastRevalidated[req.url] < REVALIDATE_EVERY_MS) return cached;
        lastRevalidated[req.url] = now;
        var network = fetch(req).then(function(response){
          if(okToSave(response)){
            saveIfFull(cache, req, response.clone()).then(function(ok){ if(ok && versioned) dropOlderVersions(cache, url); }); // (v303: mai un file vuoto)
          }
          return response;
        }).catch(function(){
          // "cached" è già garantito falso qui sotto (altrimenti non
          // saremmo mai arrivati a usare "network") — stesso principio
          // del punto sopra: mai undefined, sempre una Response vera.
          return new Response('', { status: 504, statusText: 'Offline' });
        });
        // se l'abbiamo già in cache la serviamo subito; il fetch sopra
        // aggiorna la cache in background, al massimo ogni 10 minuti
        return cached || network;
      });
    })
  );
});


/* ============ NOTIFICHE PUSH ============
   v235: Safari (iPhone, iPad, Mac) vuole che OGNI notifica push si veda: se una
   non compare, toglie il permesso al sito. Quindi, se le opzioni della notifica
   danno errore, si riprova con una notifica semplice, e poi con una semplicissima.
   Il numero sull'icona dell'app (iPhone/iPad con l'app installata, iOS 16.4+)
   segue le notifiche non ancora aperte. */
function luxBadgeFromShown(){
  var nav = self.navigator;
  if(!nav || !('setAppBadge' in nav)) return Promise.resolve();
  return self.registration.getNotifications().then(function(list){
    return list.length ? nav.setAppBadge(list.length) : nav.clearAppBadge();
  }).catch(function(){});
}
self.addEventListener('push', function(event){
  var data = {};
  if(event.data){
    try { data = event.data.json(); }
    catch(e){ try { data = { body: event.data.text() }; } catch(e2){ data = {}; } }
  }
  if(!data || typeof data !== 'object') data = { body: data == null ? '' : String(data) };
  var title = data.title || 'LUX COMICS';
  var body = data.body || '';
  var options = {
    body: body,
    icon: data.icon || './app-icon-192.png', // avatar di chi ha fatto l'azione, quando c'è
    badge: './badge-96.png', // resta sempre il sigillo del sito: è la sagoma piccola in alto, un avatar lì sarebbe illeggibile (v254: la sua sagoma bianca, come vuole Android)
    image: data.image || undefined, // copertina del titolo, quando la notifica lo riguarda
    tag: data.tag || undefined, // stesso tag = si sostituiscono invece di accumularsi (es. più "mi piace" sullo stesso titolo)
    renotify: !!data.tag, // ...ma avvisano comunque di nuovo, non restano mute alla seconda volta
    actions: Array.isArray(data.actions) ? data.actions : undefined,
    data: { url: data.url || './', actionUrls: data.actionUrls || null }
  };
  var simple = { body: body, icon: './app-icon-192.png', tag: data.tag || undefined, data: options.data };
  event.waitUntil(
    self.registration.showNotification(title, options)
      .catch(function(){ return self.registration.showNotification(title, simple); })
      .catch(function(){ return self.registration.showNotification('LUX COMICS', { body: body }); })
      .then(function(){
        var nav = self.navigator;
        // se il server manda il numero giusto (data.badge) si usa quello, altrimenti le notifiche ancora da aprire
        if(typeof data.badge === 'number' && nav && 'setAppBadge' in nav){
          return (data.badge > 0 ? nav.setAppBadge(data.badge) : nav.clearAppBadge()).catch(function(){});
        }
        return luxBadgeFromShown();
      })
  );
});

self.addEventListener('notificationclick', function(event){
  event.notification.close();
  var ndata = event.notification.data || {};
  var url = ndata.url || './';
  // un pulsante dell'azione (es. "Rispondi") può avere un indirizzo diverso da quello di base
  if(event.action && ndata.actionUrls && ndata.actionUrls[event.action]) url = ndata.actionUrls[event.action];
  var target = url;
  try { target = new URL(url, self.registration.scope).href; } catch(e){}
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
      for (var i = 0; i < list.length; i++){
        var client = list[i];
        if('focus' in client){
          // una scheda già aperta va portata proprio al punto giusto, non solo messa a fuoco.
          // v235: Safari non sempre sa «navigate»: allora lo si chiede alla pagina stessa
          var ask = function(c){ try { c.postMessage({ type: 'lux-open', url: target }); } catch(e){} return c; };
          var go = ('navigate' in client)
            ? client.navigate(target).then(function(c){ return c || ask(client); }, function(){ return ask(client); })
            : Promise.resolve(ask(client));
          return go.then(function(c){ return (c && c.focus ? c : client).focus(); }).catch(function(){ return client.focus(); });
        }
      }
      if (clients.openWindow) return clients.openWindow(target);
    }).catch(function(){}).then(luxBadgeFromShown)
  );
});
