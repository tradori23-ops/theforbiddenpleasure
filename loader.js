// ============ LOADER — inietta il chrome condiviso (header, footer, modali) ============
// Ogni pagina del sito include questo file al posto del vecchio blocco unico.
// Così header/footer/modali restano scritti UNA SOLA VOLTA (in chrome-top.html,
// chrome-footer.html, chrome-modals.html) invece di essere copiati in ogni pagina:
// se li modifichi, li modifichi in un punto solo e tutte le pagine si aggiornano.
// v314 · LA TENDA. La mappa è una tenda davanti al sito: scelto un luogo, la pagina nuova parte coperta dalla stessa
// pergamena, che si alza (come una tenda) appena la pagina è pronta. Sulla mappa la pagina è tutta mappa: niente
// intestazione, niente menu ai lati, niente barra in basso (lux-map-full, prima ancora che arrivi lo stile).
(function () {
  var d = document.documentElement;
  if (document.getElementById("mapSection")) d.classList.add("lux-map-full");
  var c = null;
  try { c = JSON.parse(sessionStorage.getItem("lux_curtain") || "null"); if (c) sessionStorage.removeItem("lux_curtain"); } catch (e) { return; }
  if (!c || !(Date.now() - (+c.t || 0) < 8000) || document.getElementById("luxCurtain")) return;
  // solo sulla pagina scelta (non su un'altra aperta subito dopo)
  var nav = window.__LUXC && window.__LUXC.nav, here = nav && nav.page ? "/" + nav.page : location.pathname, want = String(c.p || "");
  here = here.replace(/index\.html$/, ""); want = want.replace(/index\.html$/, "");
  if (!want || here.slice(-want.length) !== want) return;
  try { if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
  var night = true;
  try {
    var th = localStorage.getItem("lux_theme");
    if (!th && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) th = "light";
    night = th !== "light";
  } catch (e) {}
  var el = document.createElement("div");
  el.id = "luxCurtain";
  el.className = "lux-curtain";
  el.setAttribute("aria-hidden", "true");
  // (lo stile è scritto qui: style.css non è ancora arrivato)
  el.style.cssText = "position:fixed;left:0;right:0;top:0;height:100vh;height:100lvh;z-index:2147483000;visibility:visible;pointer-events:auto;" +
    "background:" + (night ? "#4f3f2e url(mappa-pergamena-notte.webp)" : "#dbc9a4 url(mappa-pergamena.webp)") + " center/cover no-repeat;" +
    "box-shadow:inset 0 0 130px rgba(" + (night ? "8,5,2,.75" : "92,56,22,.5") + "),inset 0 0 28px rgba(" + (night ? "8,5,2,.7" : "80,46,16,.45") + "),0 16px 30px rgba(0,0,0,.42);" +
    "transform:translate3d(0,0,0);transition:transform .95s cubic-bezier(.65,0,.3,1);will-change:transform";
  var rod = document.createElement("div");
  rod.style.cssText = "position:absolute;left:-1%;right:-1%;bottom:0;height:16px;border-radius:8px;" +
    "background:linear-gradient(#8a6238,#5a3a1e 52%,#2c1a0c);box-shadow:0 5px 12px rgba(0,0,0,.45)";
  el.appendChild(rod);
  document.body.appendChild(el);
  var t0 = Date.now(), done = false, app = false;
  function lift() {
    if (done) return;
    done = true;
    setTimeout(function () {
      var go = function () {
        el.style.pointerEvents = "none";
        el.style.transform = "translate3d(0,-104%,0)";
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1150);
      };
      if (window.requestAnimationFrame) window.requestAnimationFrame(go); else setTimeout(go, 16);
    }, Math.max(0, 260 - (Date.now() - t0)));
  }
  function check() { if (app && d.classList.contains("lux-ready")) lift(); }
  // la chiama app.js quando la pagina è disegnata; se non arriva, la tenda si alza comunque
  window.luxCurtainLift = function () {
    app = true;
    check();
    if (!done && window.MutationObserver) new MutationObserver(check).observe(d, { attributes: true, attributeFilter: ["class"] });
  };
  setTimeout(lift, 4000);
})();
(async function () {
  "use strict";
  // v254: la barra del telefono subito del colore del sito (scura, o chiara col tema chiaro), non rosso vino come
  // scritto nelle pagine: così nell'app installata non cambia colore a ogni pagina (poi la segue app.js)
  try {
    var tcm = document.querySelector('meta[name="theme-color"]');
    var tcl = localStorage.getItem("lux_theme");
    if (!tcl && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) tcl = "light";
    if (tcm) tcm.setAttribute("content", tcl === "light" ? "#fdfbf7" : "#0b0607");
  } catch (err) {}

  // Riquadro rosso con gli errori: v212, SOLO per l'admin (app.js scrive
  // "lux_is_admin" quando entri con l'account admin) o con lux_debug=1 per una
  // diagnosi su un dispositivo senza accesso. I visitatori non vedono più
  // messaggi tecnici: gli errori restano comunque nella console del browser.
  // interruttore di diagnosi dall'indirizzo: ?debug=1 lo accende su questo
  // dispositivo, ?debug=0 lo spegne (comodo da iPhone, senza strumenti)
  try {
    var dbg = new URLSearchParams(location.search).get("debug");
    if (dbg === "1") localStorage.setItem("lux_debug", "1");
    else if (dbg === "0") localStorage.removeItem("lux_debug");
  } catch (err) {}
  // v236: alla prima visita la lingua del telefono o del computer, se il sito la parla
  // (prima si partiva sempre in italiano, anche chi non lo legge). Chi ha già scelto
  // una lingua la ritrova com'era; i motori di ricerca continuano a vedere l'italiano.
  // Se nessuna lingua del dispositivo è tra le 14 del sito: inglese. (v282: anche il rumeno)
  (function luxDetectLang() {
    try {
      if (localStorage.getItem("lux_lang")) return;
      if (/bot|crawl|spider|slurp|headless|lighthouse|bingpreview|facebookexternalhit|embedly/i.test(navigator.userAgent || "")) return;
      var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
      var known = false;
      for (var i = 0; i < list.length; i++) {
        var tag = String(list[i] || "").toLowerCase();
        if (!tag) continue;
        known = true;
        var base = tag.split(/[-_]/)[0], code = null;
        if (base === "pnb" || (base === "pa" && /arab|-pk/.test(tag))) code = "pnb"; // il panjabi del sito è quello del Pakistan
        else if (base === "mo") code = "ro"; // v282: il «moldavo» è il rumeno
        else if (/^(it|en|es|fr|de|pt|ro|ru|zh|ja|hi|bn|ar)$/.test(base)) code = base;
        if (code) {
          if (code !== "it") localStorage.setItem("lux_lang", code);
          return;
        }
      }
      if (known) localStorage.setItem("lux_lang", "en");
    } catch (e) {}
  })();
  function luxShowErrors() {
    try { return localStorage.getItem("lux_is_admin") === "1" || localStorage.getItem("lux_debug") === "1"; }
    catch (err) { return false; }
  }
  window.addEventListener('error', function (e) {
    if (!luxShowErrors()) return;
    var box = document.getElementById('__debugErrorBox');
    if (!box) {
      box = document.createElement('div');
      box.id = '__debugErrorBox';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;max-height:40vh;overflow:auto;background:#b00020;color:#fff;font-family:monospace;font-size:12px;padding:10px 40px 10px 12px;';
      var close = document.createElement('button');
      close.type = 'button';
      close.textContent = '×';
      close.setAttribute('aria-label', 'Chiudi');
      close.style.cssText = 'position:absolute;top:4px;right:6px;width:30px;height:30px;border:0;background:none;color:#fff;font-size:22px;line-height:1;cursor:pointer;';
      close.addEventListener('click', function () { box.parentNode && box.parentNode.removeChild(box); });
      box.appendChild(close);
      document.documentElement.appendChild(box);
    }
    if (box.querySelectorAll('.lux-err-line').length >= 5) return; // al massimo 5 righe
    var line = document.createElement('div');
    line.className = 'lux-err-line';
    line.style.cssText = 'border-top:1px solid rgba(255,255,255,0.3);padding-top:6px;margin-top:6px;';
    line.textContent = (e.message || 'Errore sconosciuto') + '  —  ' + (e.filename || '?') + ':' + (e.lineno || '?') + ':' + (e.colno || '?');
    box.appendChild(line);
  });

  // Numero di versione manuale: aumentalo di 1 ogni volta che carichi un
  // nuovo app.js/style.css e vuoi essere SICURO che tutti lo scarichino
  // subito, ignorando qualunque cache (browser, service worker, o CDN
  // davanti al dominio) — invece di aspettare che si aggiorni da sola.
  // Questo è l'UNICO punto da modificare: style.css e app.js prendono
  // entrambi la versione da qui, su ogni pagina, senza bisogno di
  // toccare anche l'HTML di ciascuna pagina.
  //
  // ATTENZIONE: controlla che questo numero sia più alto dell'ultimo che
  // hai visto live sul sito prima di caricare — questo file parte da una
  // copia salvata in sessione e potrebbe non riflettere bump fatti nel
  // frattempo direttamente su GitHub.
  var V = "349";

  // style.css iniettato qui (non più con un <link> scritto a mano in ogni
  // pagina) così la sua versione segue sempre la stessa V di app.js,
  // ovunque, senza doverla tenere sincronizzata a mano in più file.
  // v219: quanto è veloce la rete? "slow" = 2G o risparmio dati, "mid" = 3G.
  // Dove il browser non lo dice (iPhone), si stima dal tempo che ha
  // impiegato ad arrivare questa stessa pagina.
  var NET = (function () {
    try {
      var c = navigator.connection;
      if (c) {
        if (c.saveData) return "slow";
        // Chrome chiama "3g" anche un 2G vero (300 kbps, 800 ms): conta di più la banda stimata
        var et = c.effectiveType || "", dl = typeof c.downlink === "number" ? c.downlink : 0, rtt = typeof c.rtt === "number" ? c.rtt : 0;
        if (/(^|-)2g$/.test(et) || (dl > 0 && dl < 0.45) || rtt >= 900) return "slow";
        if (et === "3g" || (dl > 0 && dl < 2) || rtt >= 300) return "mid";
        if (et) return "fast";
      }
      var n = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      if (n && n.transferSize > 0) {
        var d = n.responseEnd - n.requestStart;
        if (d > 2200) return "slow";
        if (d > 900) return "mid";
      }
    } catch (e) {}
    return "fast";
  })();
  window.LUX_NET = NET;
  document.documentElement.setAttribute("data-net", NET);
  // Su rete lenta i caratteri del sito (v258: ospitati sul sito; v267: fonts.css e i file nella cartella principale) aspettano app.js: il testo si legge
  // subito coi caratteri del telefono e cambia aspetto un attimo dopo,
  // invece di rubare banda proprio a ciò che rende la pagina utilizzabile.
  var lateFonts = [];
  if (NET === "slow") {
    document.querySelectorAll('link[rel="stylesheet"][href*="fonts.css"]').forEach(function (l) {
      l.onload = null;
      l.media = "print";
      lateFonts.push(l);
    });
  }

  var cssLink = document.createElement("link");
  cssLink.rel = "stylesheet";
  cssLink.href = "style.css?v=" + V;
  // Avvio pulito: ogni pagina parte coperta dal suo colore di fondo (blocco
  // "luxBoot" nel <head>) e si scopre solo quando lo stile è arrivato E
  // l'intestazione è già al suo posto — niente lampo di pagina bianca senza
  // stile, niente intestazione che spunta dopo spingendo giù tutto il resto.
  var cssReady = new Promise(function (resolve) {
    cssLink.onload = resolve;
    cssLink.onerror = resolve; // anche se lo stile non arriva, la pagina non resta coperta
  });
  document.head.appendChild(cssLink);

  // Sfondo della home: si scarica e si decodifica per intero PRIMA di
  // mostrarlo (vedi .hero-bg::before in style.css), poi appare in
  // dissolvenza — mai più l'immagine che si disegna a quadretti. Parte
  // dopo lo stile, così non gli ruba banda: nel frattempo si vede
  // l'anteprima sfocata già contenuta nel CSS.
  // v219: parte DOPO app.js (vedi in fondo) — prima i suoi 240 KB arrivavano
  // insieme ad app.js e su 2G lo rallentavano di 10-15 secondi. Sui telefoni
  // si scarica la versione leggera; su 2G / risparmio dati niente foto: resta
  // l'anteprima sfocata, che pesa meno di 1 KB.
  var heroBg = document.getElementById("heroBg");
  var heroStarted = false;
  function startHero() {
    if (!heroBg || heroStarted || NET === "slow") return;
    heroStarted = true;
    var small = window.matchMedia && window.matchMedia("(max-width: 700px)").matches;
    var heroImg = new Image();
    var markHero = function () { heroBg.classList.add("is-ready"); };
    heroImg.onload = function () {
      if (heroImg.decode) heroImg.decode().then(markHero, markHero);
      else markHero();
    };
    heroImg.onerror = markHero;
    heroImg.src = small ? "hero-bg-m.webp" : "hero-bg.webp";
  }
  function afterApp() {
    document.documentElement.classList.remove("lux-cover-wait"); // v237: rete di sicurezza (app.js la toglie già da sé)
    lateFonts.forEach(function (l) { l.media = "all"; });
    lateFonts = [];
    startHero();
  }

  // Tema chiaro/scuro applicato subito, con lo stesso criterio di
  // initTheme() in app.js — chi usa il tema chiaro non vede prima la
  // versione scura per un attimo, in attesa che arrivi app.js.
  // v226: lingua e verso di scrittura subito, prima che la pagina si scopra
  // (arabo e panjabi vanno da destra a sinistra)
  function applyEarlyLang() {
    try {
      var l = localStorage.getItem("lux_lang");
      if (!l) return;
      document.documentElement.lang = l;
      if (["ar", "pnb"].indexOf(l) !== -1) document.documentElement.classList.add("lux-rtl");
    } catch (e) {}
  }
  function applyEarlyTheme() {
    try {
      var theme = localStorage.getItem("lux_theme");
      if (!theme && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) theme = "light";
      if (theme === "light") document.body.classList.add("theme-light");
    } catch (e) {}
  }
  // Il sigillo nell'intestazione compare insieme a lei, non dopo (prima lo
  // impostava solo app.js, che arriva per ultimo).
  function setLogos() {
    document.querySelectorAll('.seal-img[data-size="sm"]').forEach(function (img) { if (!img.getAttribute("src")) img.src = "logo-sm.webp"; });
    document.querySelectorAll('.seal-img[data-size="lg"]').forEach(function (img) { if (!img.getAttribute("src")) img.src = "logo-lg.webp"; });
  }
  function reveal() { document.documentElement.classList.add("lux-ready"); }

  // v237: chi non ha fatto l'accesso trova la copertina (la disegna app.js). Finché app.js
  // non arriva, al posto della pagina c'è già lo sfondo della copertina: così la home non
  // compare per un attimo prima di sparire sotto. Stesse regole di luxCoverWanted in app.js.
  // v248: la copertina c'è a ogni visita per tutti (con l'account: «Chi sta leggendo?»); già aperta in
  // questa visita, no — tranne l'albo richiuso e, da ospite, dopo 45 minuti con l'albo aperto (v252: in tutto).
  function luxCoverWait() {
    try {
      if (/access_token=/.test(location.hash || "")) return; // v242: dal link «nuova password»: si entra già nell'account
      var s = JSON.parse(localStorage.getItem("lux_session") || "null");
      // v254: dalle scorciatoie dell'icona (Continua a leggere, Ultimi capitoli, Cerca) si entra dritti, come dal QR
      var d0 = new Date(), seen = sessionStorage.getItem("lux_cover_ok") || localStorage.getItem("lux_cover_day") === d0.getFullYear() + "-" + (d0.getMonth() + 1) + "-" + d0.getDate(); // v288: la copertina una volta al giorno
      if (!/[?&]entrata=1(&|$)/.test(location.search || "") && ((seen && sessionStorage.getItem("lux_cover_lock") !== "1") || /[?&]app=(continua|novita|cerca)(&|$)/.test(location.search || ""))) { // (v312: dal castello della mappa, l'ingresso sì)
        if (s && s.access_token) return;
        var used = +(localStorage.getItem("lux_guest_ms") || 0); // v252: il tempo da ospite, in tutto, su questo dispositivo
        if (sessionStorage.getItem("lux_guest_reg") || used < 45 * 60 * 1000) return;
      }
    } catch (e) { return; }
    if (navigator.onLine === false) return;
    if (/bot|crawl|spider|slurp|headless|lighthouse|bingpreview|facebookexternalhit|embedly/i.test(navigator.userAgent || "")) return;
    if (document.getElementById("luxtifySection") || document.getElementById("legalSection") || document.getElementById("statusSection") || document.getElementById("blogSection") || document.getElementById("mapSection") || document.getElementById("rpSection")) return; // v263: il blog è aperto a tutti (v312: e la mappa; v314: e le Maschere)
    document.documentElement.classList.add("lux-cover-wait");
    // l'immagine della copertina parte subito (non su 2G: lì ha la precedenza app.js)
    if (NET !== "slow" && !/[?&](?:title=|radio(?:[=&]|$)|quiz(?:[=&]|$))/.test(location.search || "")) { // (v288: e dal link del quiz) // v252: dal link di un capitolo si va dritti alle pagine (la copertina, di solito, non c'è; v285: e dal link della Radio, alla Radio)
      // v294–v295: i disegni del portone gotico (la pietra in alta definizione solo sugli schermi grandi e molto definiti, come luxDoorPortalSrc in app.js)
      var w = window.innerWidth, h = window.innerHeight, wide = w >= h * 1.12;
      var k = wide ? Math.min((h - 8) / 1700, w * .44 / 1000) : Math.min((w - 6) / 1000, (h - 300) / 1140, .7);
      var hd = false;
      try { hd = 1000 * k * (window.devicePixelRatio || 1) > 1250 && !(navigator.connection && navigator.connection.saveData) && !(navigator.deviceMemory && navigator.deviceMemory <= 2); } catch (e) {}
      // v333: l'ingresso vero (i modelli realistici): la facciata di quest'ora (alta sul telefono, larga sul computer) e le ante; prima i disegni
      // del portone disegnato, che dalla v306 non si usavano più
      var dd = new Date(), hh = dd.getHours() + dd.getMinutes() / 60, mo = dd.getMonth(), day = hh >= [8, 7.5, 7, 6.5, 6, 5.5, 5.5, 6, 6.5, 7, 7.5, 8][mo] && hh < [16.8, 17.5, 18.2, 19.8, 20.4, 21, 21, 20.5, 19.6, 18.6, 17, 16.6][mo];
      var fo = /[?&]ora=(giorno|notte|alba|tramonto)/.exec(location.search || ""); if (fo) day = fo[1] !== "notte"; // (l'ora scelta nell'indirizzo, per le prove)
      [wide ? (day ? "ingresso-vera-larga-giorno.webp" : "ingresso-vera-larga.webp") : (day ? "ingresso-vera-alta-giorno.webp" : "ingresso-vera-alta.webp"), "ingresso-vera-anta-s.webp", "ingresso-vera-anta-d.webp"].forEach(function (f) { new Image().src = f; }); void hd;
    }
  }

  // Home: le sezioni sotto la copertina d'apertura restano coperte (con un
  // segnaposto discreto) finché catalogo, novità ed eventi non sono arrivati;
  // poi app.js le scopre tutte insieme, già al loro posto. Prima comparivano
  // in ordine sparso e spingevano giù quello che si stava guardando.
  function setupHomeLoading() {
    if (!document.getElementById("heroBg")) return;
    var hero = document.getElementById("testo") || document.querySelector(".hero");
    if (!hero || !hero.parentNode) return;
    document.body.classList.add("home-loading");
    if (!document.getElementById("homeSkeleton")) {
      var sk = document.createElement("div");
      sk.id = "homeSkeleton";
      sk.setAttribute("aria-hidden", "true");
      sk.innerHTML = '<div class="hs-title"></div><div class="hs-card"></div><div class="hs-row"><div></div><div></div></div>';
      hero.parentNode.insertBefore(sk, hero.nextSibling);
    }
    // rete di sicurezza: se app.js non arriva, la pagina si mostra comunque
    // (su 2G app.js può metterci 15-20 secondi: meglio non scoprire prima
    // sezioni ancora vuote)
    setTimeout(function () {
      document.body.classList.remove("home-loading");
      var s2 = document.getElementById("homeSkeleton");
      if (s2 && s2.parentNode) s2.parentNode.removeChild(s2);
    }, NET === "slow" ? 25000 : (NET === "mid" ? 12000 : 8000));
  }

  // Barra in basso dell'app (solo telefono, vedi style.css): si attiva qui,
  // prima che la pagina si scopra, così non compare a scatti dopo. Su Luxtify
  // (che ha già la sua barra) e su Amministra non c'è.
  function setupAppTabbar() {
    var bar = document.getElementById("appTabbar");
    if (!bar) return;
    var page = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    // v211: anche Amministra ha la versione app (barra in basso, intestazione compatta)
    if (document.body.classList.contains("lx-page") || page === "luxtify.html") {
      ["appTabbar", "appTuSheet", "appTuBackdrop"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el && el.parentNode) el.parentNode.removeChild(el);
      });
      return;
    }
    document.body.classList.add("has-app-tabbar");
    // v223: da computer la pagina riempie lo schermo (menu a sinistra, Taccuino
    // a destra, colonna larga) e Messaggi ha la scheda del contatto. Amministra
    // resta com'è. Su telefono e tablet non cambia niente (vedi style.css).
    if (page !== "admin.html") document.body.classList.add("lux-wide", "lux-chat3");
    var map = { "index.html": "home", "schedario.html": "schedario", "dossier.html": "schedario",
                "community.html": "community", "contatti.html": "messaggi", "chat.html": "messaggi", "terre.html": "terre" };
    var key = map[page] || "tu";
    if (page === "regno.html" && /[?&]r=t-/.test(location.search)) key = "terre"; // v330: la pagina di una terra nobile
    var cur = bar.querySelector('[data-tab="' + key + '"]');
    if (!cur) return;
    if (cur.tagName === "A") cur.setAttribute("aria-current", "page");
    else cur.classList.add("is-section"); // le pagine raggiungibili da "Tu"
  }

  function replaceSlot(id, html) {
    var slot = document.getElementById(id);
    if (!slot) return; // (v285: una pagina senza questo pezzo, come Luxtify: va bene così; prima un errore rosso)
    // v344: stesso risultato di slot.outerHTML = html (stessi nodi, stesso posto),
    // ma ogni pezzo iniettato resta marchiato con data-chrome. Serve alla
    // navigazione senza ricaricare: lo slot qui sparisce, e senza un segno
    // addosso l'intestazione non si distinguerebbe dal contenuto della pagina
    // e verrebbe portata via al primo cambio di pagina.
    var parent = slot.parentNode;
    var tpl = document.createElement("template");
    tpl.innerHTML = html;
    var nodes = Array.prototype.slice.call(tpl.content.childNodes);
    parent.insertBefore(tpl.content, slot);
    parent.removeChild(slot);
    nodes.forEach(function (n) { if (n.nodeType === 1) n.setAttribute("data-chrome", id); });
  }
  // Etichetta visibile con la versione caricata — angolo in basso a
  // sinistra, piccola e discreta — così sappiamo sempre con certezza se
  // il sito sta mostrando l'ultima versione, senza controllare altrove.
  // v204: il numero di versione non è più un'etichetta fissa in basso a
  // sinistra: si legge nelle impostazioni (foglio "Tu" su telefono, in fondo
  // al menu da computer). app.js lo prende da qui.
  window.LUX_VERSION = V;

  // Verifica dell'età (soluzione temporanea) — widget esterno Common Ninja,
  // iniettato qui così parte su ogni pagina senza doverlo copiare a mano
  // in ciascun file HTML. Le impostazioni del widget (una volta sola per
  // sessione, aspetto, testo) si gestiscono dalla dashboard Common Ninja,
  // non da qui.
  //
  // Il sito è multi-pagina: loader.js gira di nuovo a ogni cambio pagina,
  // quindi senza questo controllo il widget si reiniettava — e si
  // ripresentava — a ogni singola pagina aperta.
  // v224: compare al massimo una volta ogni 30 giorni su ogni dispositivo
  // (la data resta nel browser), e mai a chi ha già confermato l'età sul
  // sito con l'interruttore 18+ (lux_age_ok). Prima ricompariva a ogni
  // nuova visita, cioè ogni volta che si riapriva il browser o l'app.
  // v219: con la memoria del browser bloccata (alcune modalità private)
  // questa riga fermava tutto il caricamento: ora al massimo si salta il widget
  var ageShown = true;
  try {
    var ageEvery = 30 * 24 * 60 * 60 * 1000;
    var ageOk = localStorage.getItem('lux_age_ok') === '1';
    var ageLast = parseInt(localStorage.getItem('lux_age_verify_at') || '0', 10) || 0;
    var ageThisVisit = !!sessionStorage.getItem('lux_age_verify_shown');
    ageShown = ageOk || ageThisVisit || (Date.now() - ageLast >= 0 && Date.now() - ageLast < ageEvery);
    if (!ageShown) {
      sessionStorage.setItem('lux_age_verify_shown', '1');
      localStorage.setItem('lux_age_verify_at', String(Date.now()));
    }
  } catch (e) {}
  if(!ageShown){
    var ninjaScript = document.createElement('script');
    ninjaScript.src = 'https://cdn.commoninja.com/sdk/latest/commonninja.js';
    ninjaScript.defer = true;
    document.head.appendChild(ninjaScript);
    var ninjaDiv = document.createElement('div');
    ninjaDiv.className = 'commonninja_component pid-9e95d41c-4e88-4295-9e10-33ca7dbb7d0b';
    document.body.appendChild(ninjaDiv);
  }

  if (document.getElementById("chrome-top-slot") || document.getElementById("chrome-footer-slot") || document.getElementById("chrome-modals-slot")) try { // v285: (Luxtify non li usa: niente da scaricare)
    var [topHtml, footerHtml, modalsHtml] = await Promise.all([
      fetch("chrome-top.html?v=" + V).then(function (r) { return r.text(); }),
      fetch("chrome-footer.html?v=" + V).then(function (r) { return r.text(); }),
      fetch("chrome-modals.html?v=" + V).then(function (r) { return r.text(); })
    ]);
    replaceSlot("chrome-top-slot", topHtml);
    replaceSlot("chrome-footer-slot", footerHtml);
    replaceSlot("chrome-modals-slot", modalsHtml);
  } catch (err) {
    console.error("[loader] impossibile caricare header/footer/modali condivisi:", err);
    // Non blocchiamo comunque il caricamento di app.js: meglio una pagina
    // con qualche pezzo mancante che una pagina completamente morta.
  }
  luxCoverWait();
  applyEarlyLang();
  applyEarlyTheme();
  setLogos();
  // v223: «Condividi» mostra le app (WhatsApp, Telegram, Instagram, Facebook…)
  document.body.classList.add("lux-share-a");
  setupAppTabbar();
  setupHomeLoading();
  cssReady.then(function () {
    // Il lettore applica subito lo stile a tutta la pagina (ancora coperta):
    // così i caratteri del sito iniziano a scaricarsi, e le transizioni
    // dei pulsanti non "animano" il passaggio da pagina grezza a pagina
    // finita davanti agli occhi di chi guarda.
    void document.body.offsetWidth;
    // Si aspettano anche i caratteri del sito (al massimo 0,8 s), così il
    // testo non cambia forma e non si sposta subito dopo essere apparso.
    var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    var maxWait = new Promise(function (resolve) { setTimeout(resolve, 800); });
    Promise.race([fontsReady, maxWait]).then(function () {
      void document.body.offsetWidth;
      reveal();
    });
  });
  // app.js si aspetta che TUTTO il DOM (header, sezione, footer, modali)
  // sia già presente quando parte: lo carichiamo solo ora, a iniezione completata.
  // v209: le traduzioni non italiane sono file a parte. Si carica solo quella
  // scelta, PRIMA di app.js (async=false mantiene l'ordine); se non arriva,
  // app.js parte lo stesso in italiano.
  var luxLang = null;
  try { luxLang = localStorage.getItem("lux_lang"); } catch (e) {}
  if (luxLang && /^(en|es|fr|de|pt|ro|ru|zh|ja|hi|bn|ar|pnb)$/.test(luxLang)) {
    var ls = document.createElement("script");
    ls.src = "lang-" + luxLang + ".js?v=" + V;
    ls.async = false;
    document.body.appendChild(ls);
  }
  var s = document.createElement("script");
  s.src = "app.js?v=" + V;
  s.async = false;
  s.onload = s.onerror = function () { setTimeout(afterApp, 0); };
  // rete veloce: la foto può partire anche prima, non toglie quasi niente ad app.js
  if (NET === "fast") setTimeout(startHero, 1200);
  document.body.appendChild(s);
})();
