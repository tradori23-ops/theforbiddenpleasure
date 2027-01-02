
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FUORI, DENTRO, C } from './villaggio-modelli.js?v=398';
import { VOCI } from './villaggio-lingue.js?v=398';

/* ——— le parole ——— */
let LINGUA = 'it';
function quale(){
  let l = '';
  try { l = (window.LUX_V && window.LUX_V.lingua && window.LUX_V.lingua()) || ''; } catch(e){}
  l = String(l || document.documentElement.lang || 'it').toLowerCase();
  if(l.indexOf('pnb') === 0 || l.indexOf('pa') === 0) return 'pnb';
  const due = l.slice(0, 2);
  return VOCI['v.titolo'][due] ? due : 'it';
}
function vt(k, sost){
  const r = VOCI[k];
  let v = r ? (r[LINGUA] || r.it) : k;
  if(sost) Object.keys(sost).forEach(function(x){ v = v.split('{' + x + '}').join(sost[x]); });
  return v;
}
/* le scritte fisse della pagina portano l'etichetta addosso: data-vi="chiave" */
function traduciPagina(){
  document.querySelectorAll('[data-vi]').forEach(function(el){
    const k = el.getAttribute('data-vi');
    if(el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.placeholder = vt(k);
    else el.textContent = vt(k);
  });
  document.querySelectorAll('[data-vi-ph]').forEach(function(el){ el.placeholder = vt(el.getAttribute('data-vi-ph')); });
}

const NOMI = {};
const GRUPPI = {
  case:   ['casetta','casona','torre','castello','cappella','mulino'],
  piazza: ['pozzo','fontana','staccionata','lampione','stendardo'],
  natura: ['albero','pino','cespuglio','roccia'],
  alberi: ['quercia','betulla','pinosilvestre','abete','faggio','ippocastano','acero','cipresso','olivo','salice','cedro','melo','ciliegio','palma','tasso','magnolia'],   // collezione 14 del catalogo
  muri:   ['@muro','@porta','@togli'],
  pavimenti: ['#legno','#pietra','#cotto','#cotto2','#marmo','#spazza'],
  mobili: ['letto','lettosingolo','lettocastello','divano','poltrona','tavolo','sedia','scrivania',
            'armadio','cassettiera','libreria','tavolino','camino','tappeto','baule','pianta','quadro'],
  opere:  ['quadroOpera','statua','mensola','piedistallo'],
  luci:   ['lampadario','faretto','candelabro','lampada'],
  cucina: ['fornello','lavello','credenza'],
  bagno:  ['vasca','lavabo','gabinetto','specchiera']
};
const ETICH = {};
function rifaiParole(){
  LINGUA = quale();
  Object.keys(VOCI).forEach(function(k){ if(k.indexOf('.') < 0) NOMI[k] = vt(k); });
  ['case','piazza','natura','alberi','muri','pavimenti','mobili','opere','luci','cucina','bagno']
    .forEach(function(g){ ETICH[g] = vt('g.' + g); });
}
const DI_FUORI = ['case','piazza','natura','alberi'], DI_DENTRO = ['muri','pavimenti','mobili','opere','luci','cucina','bagno'];
const PAV = { legno:0x7a5334, pietra:0xb9a98c, cotto:0xb5633f, cotto2:0x8a6b4a, marmo:0xe8e4da };
const PRATO = 44;

const scenaEl = document.getElementById('scena');
const azioni  = document.getElementById('azioni');
const aiuto   = document.getElementById('aiuto');

/* ——— tre.js ——— */
/* Su un telefono la scheda grafica è quella che è: meno pixel, ombre più piccole
   e solo le cose grandi che le proiettano. A occhio non cambia niente, ma il
   telefono smette di scaldare e la batteria dura. */
const TELEFONO = (matchMedia && matchMedia('(pointer:coarse)').matches) || innerWidth < 760;
const ren = new T.WebGLRenderer({ antialias: !TELEFONO, powerPreference:'high-performance' });
ren.setPixelRatio(Math.min(devicePixelRatio, TELEFONO ? 1.5 : 2));
ren.shadowMap.enabled = true; ren.shadowMap.type = TELEFONO ? T.PCFShadowMap : T.PCFSoftShadowMap;
scenaEl.appendChild(ren.domElement);
/* Sui telefoni, cambiando applicazione il sistema può togliere la scheda grafica
   sotto i piedi: senza questo, tornando indietro si trovava un riquadro nero. */
ren.domElement.addEventListener('webglcontextlost', function(e){
  e.preventDefault();
  aiuto.hidden = false; aiuto.textContent = vt('v.preparando');
});
ren.domElement.addEventListener('webglcontextrestored', function(){
  for(const k in stampi) delete stampi[k];
  for(const k in texOpere) delete texOpere[k];
  if(modo === 'dentro' && casa) apriCasa(casa); else rifai();
  sporco = true; piazzaCam();
  aiuto.textContent = modo === 'dentro' ? vt('a.dentro') : vt('a.inizio');
});
/* quando la pagina non si vede, non si disegna: batteria */
document.addEventListener('visibilitychange', function(){ if(!document.hidden) sporco = true; });

const scena = new T.Scene();
scena.background = new T.Color(0x9fc4d8);
scena.fog = new T.Fog(0x9fc4d8, 62, 150);

const cam = new T.PerspectiveCamera(42, 1, 0.5, 300);
const sole = new T.DirectionalLight(0xfff2de, 1.55);
sole.position.set(16, 26, 12); sole.castShadow = true;
sole.shadow.mapSize.set(TELEFONO ? 1024 : 1536, TELEFONO ? 1024 : 1536);
const d = 26;
sole.shadow.camera.left = -d; sole.shadow.camera.right = d;
sole.shadow.camera.top = d; sole.shadow.camera.bottom = -d;
sole.shadow.camera.far = 80; sole.shadow.bias = -0.0015;
scena.add(sole);
scena.add(new T.HemisphereLight(0xdceaf5, 0x7e8a5e, 1.05));

/* prato */
const fuori = new T.Group(); scena.add(fuori);
const prato = new T.Mesh(new T.CircleGeometry(PRATO, 56), new T.MeshLambertMaterial({ color: C.erba }));
prato.rotation.x = -Math.PI/2; prato.receiveShadow = true; prato.name = 'prato';
fuori.add(prato);
(function chiazze(){
  let r = 7771;
  const rnd = () => (r = (r*1103515245+12345) & 0x7fffffff) / 0x7fffffff;
  for(let i=0;i<26;i++){
    const rr = 2 + rnd()*6, a = rnd()*Math.PI*2, dd = rnd()*(PRATO-7);
    const m = new T.Mesh(new T.CircleGeometry(rr, 14),
      new T.MeshLambertMaterial({ color: i%2 ? C.terra : 0x7d9a5c, transparent:true, opacity:.5 }));
    m.rotation.x = -Math.PI/2; m.position.set(Math.cos(a)*dd, 0.02 + i*0.001, Math.sin(a)*dd);
    m.receiveShadow = false; fuori.add(m);
  }
})();

/* dentro casa */
const dentro = new T.Group(); dentro.visible = false; scena.add(dentro);
let mura4 = [], stanza = null, soffitto = null;
let interni = {};        // per ogni casa: { muri:[{d,i,j,porta}], pav:[{i,j,m}] }
let borgo = { nome:'', cap:'' };
const OPERE = [];
const statueCaricate = {};      // id → modello 3D portato dall'utente
const texOpere = {}, texLoader = new T.TextureLoader();
let luci = [];
let attrezzo = null;     // muro | porta | togli | pav:<materiale> | spazza
const CELLA = 1.3, HMURO = 2.6;
let muriBassi = true;   // come una casa di bambole: così si vede dentro tutte le stanze

/* segno sotto il dito */
const segno = new T.Mesh(new T.RingGeometry(0.55, 0.78, 22),
  new T.MeshBasicMaterial({ color:0xc9a24d, transparent:true, opacity:.85, side:T.DoubleSide }));
segno.rotation.x = -Math.PI/2; segno.position.y = 0.05; segno.visible = false; scena.add(segno);

/* alone di selezione */
const alone = new T.Mesh(new T.RingGeometry(0.9, 1.12, 26),
  new T.MeshBasicMaterial({ color:0xffd97a, transparent:true, opacity:.95, side:T.DoubleSide }));
alone.rotation.x = -Math.PI/2; alone.position.y = 0.06; alone.visible = false; scena.add(alone);

/* ——— stato ——— */
let cose = [];           // { id, tipo, x, z, s, r, dove }  dove: 'fuori' o l'id della casa
let nid = 1, sel = null, scelto = null, modo = 'fuori', casa = null;
let storia = [];
const oggetti = new Map();   // id → Object3D

/* ——— telecamera ——— */
const vista = { az: 0.85, el: 0.78, dist: 38, tx:0, ty:0, tz:0 };
/* Camminare dentro casa: in piedi, a occhi d'uomo. I muri stanno su una griglia,
   quindi so già dove si passa e dove no — e dalle porte si passa solo mirandole. */
let modoCam = 'orbita';
const ALTO = 1.62, PASSO = 3.1, RAGGIO = 0.3;
const uomo = { x:0, z:0, ang:0, su:0, avanti:0, lato:0 };
/* quanto lontano serve stare per far entrare un'area L×P nello schermo di chi guarda:
   su un telefono stretto serve molto più spazio che su un iPad */
function inquadra(L, P){
  const vfov = cam.fov * Math.PI / 180;
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * Math.max(0.35, cam.aspect));
  const d = Math.max((L / 2) / Math.tan(hfov / 2), (P / 2) / Math.tan(vfov / 2)) * 1.18 + 2.5;
  return Math.max(9, Math.min(62, d));   // né col naso attaccato né a un chilometro
}
let sporco = true;
function tocca(){ sporco = true; }
function piazzaCam(){
  sporco = true;
  if(modoCam === 'cammina'){
    cam.position.set(uomo.x, ALTO, uomo.z);
    cam.lookAt(uomo.x + Math.sin(uomo.ang) * Math.cos(uomo.su),
               ALTO + Math.sin(uomo.su),
               uomo.z + Math.cos(uomo.ang) * Math.cos(uomo.su));
    return;
  }
  const el = Math.max(0.16, Math.min(1.45, vista.el));
  cam.position.set(
    vista.tx + Math.cos(vista.az) * Math.cos(el) * vista.dist,
    vista.ty + Math.sin(el) * vista.dist,
    vista.tz + Math.sin(vista.az) * Math.cos(el) * vista.dist);
  cam.lookAt(vista.tx, vista.ty, vista.tz);
}

/* ——— costruisci / ricostruisci ——— */
/* Ogni pezzo si costruiva da capo a ogni ridisegno: con sessanta pezzi erano
   centinaia di geometrie nuove ogni volta. Ora il modello si fa una volta e si
   copia: la copia condivide geometrie e colori, quindi costa quasi niente. */
const stampi = {};
const OMBRA_GRANDE = new Set(['casetta','casona','torre','castello','cappella','mulino',
  'albero','pino','fontana','pozzo','stendardo','statua','piedistallo','letto','libreria','camino',
  'lettosingolo','lettocastello','armadio','divano','credenza',
  'quercia','betulla','pinosilvestre','abete','faggio','ippocastano','acero','cipresso','olivo','salice','cedro','melo','ciliegio','palma','tasso','magnolia']);
function crea(tipo){
  if(!stampi[tipo]){
    const f = FUORI[tipo] || DENTRO[tipo];
    if(!f) return null;
    const m = f();
    if(TELEFONO && !OMBRA_GRANDE.has(tipo)) m.traverse(function(x){ if(x.isMesh) x.castShadow = false; });
    stampi[tipo] = m;
  }
  return stampi[tipo].clone(true);
}
function telaDi(o){ let t = null; o.traverse(x => { if(x.name === 'tela') t = x; }); return t; }
function vestiQuadro(o, n){
  const tela = telaDi(o); if(!tela || !n) return;
  const op = OPERE.find(x => String(x.n) === String(n));
  const via = op && op.img; if(!via) return;
  if(!texOpere[n]) texOpere[n] = texLoader.load(via, t => { t.colorSpace = T.SRGBColorSpace; });
  tela.material = new T.MeshLambertMaterial({ map: texOpere[n] });
}
let mulini = 0;
function rifai(){
  mulini = 0;
  oggetti.forEach(o => o.parent && o.parent.remove(o));
  oggetti.clear();
  luci.forEach(l => l.parent && l.parent.remove(l)); luci = [];
  let quanteLuci = 0;
  cose.forEach(c => {
    const dove = c.dove === 'fuori' ? fuori : (c.dove === casa ? dentro : null);
    if(!dove) return;
    const o = crea(c.tipo); if(!o) return;
    o.position.set(c.x, 0, c.z); o.scale.setScalar(c.s); o.rotation.y = c.r;
    o.userData.id = c.id; o.userData.tipo = c.tipo;
    if(c.tipo === 'mulino') mulini++;
    if(c.opera) vestiQuadro(o, c.opera);
    if(statueCaricate[c.id]){                      // la statua che ha portato l'utente
      const v = o.getObjectByName('vuoto'); if(v) o.remove(v);
      const m = statueCaricate[c.id].clone(true);
      m.position.y = (o.userData.appoggio || 1.2); o.add(m);
    }
    if(o.userData.luce && quanteLuci < 14){        // la corrente la mettiamo noi
      const L = o.userData.luce;
      const pl = new T.PointLight(L.col, L.forza, L.raggio * c.s, 2);
      pl.position.set(c.x, L.y * c.s, c.z);
      dove.add(pl); luci.push(pl); quanteLuci++;
    }
    dove.add(o); oggetti.set(c.id, o);
  });
  segnaSel();
  sporco = true;
}
function segnaSel(){
  const c = cose.find(x => x.id === sel);
  const o = c && oggetti.get(sel);
  alone.visible = !!o;
  if(o){
    const r = (c.tipo === 'castello' ? 3.6 : c.tipo === 'casona' ? 3.0 : 1.5) * c.s;
    alone.scale.setScalar(r); alone.position.set(c.x, 0.06, c.z);
  }
  azioni.style.display = o ? 'flex' : 'none';
  azioni.querySelector('[data-a=entra]').hidden = !(c && modo === 'fuori' && DENTRABILI.has(c.tipo));
  azioni.querySelector('[data-a=opera]').hidden = !(c && c.tipo === 'quadroOpera');
  azioni.querySelector('[data-a=statua]').hidden = !(c && c.tipo === 'statua');
}
const DENTRABILI = new Set(['casetta','casona','torre','castello','cappella','mulino']);

/* ——— stanza ——— */
function apriCasa(id){
  const c = cose.find(x => x.id === id); if(!c) return;
  modo = 'dentro'; casa = id; sel = null;
  const mod = crea(c.tipo), dim = mod.userData.dentro || { L:4, P:4, H:2.4 };
  dentro.clear(); mura4 = []; soffitto = null;
  let L = dim.L * c.s * 1.9, P = dim.P * c.s * 1.9; const H = HMURO;
  const nx = Math.max(2, Math.round(L / CELLA)), nz = Math.max(2, Math.round(P / CELLA));
  L = nx * CELLA; P = nz * CELLA;
  const pav = new T.Mesh(new T.BoxGeometry(L, 0.2, P), new T.MeshLambertMaterial({ color: C.legno2 }));
  pav.position.y = -0.1; pav.receiveShadow = true; pav.name = 'prato'; dentro.add(pav);
  const mm = new T.MeshLambertMaterial({ color: C.muro });
  const sp = 0.2;
  const pareti = [
    { g:new T.BoxGeometry(L, H, sp), p:[0, H/2, -P/2], n:[0,0,-1] },
    { g:new T.BoxGeometry(L, H, sp), p:[0, H/2,  P/2], n:[0,0, 1] },
    { g:new T.BoxGeometry(sp, H, P), p:[-L/2, H/2, 0], n:[-1,0,0] },
    { g:new T.BoxGeometry(sp, H, P), p:[ L/2, H/2, 0], n:[ 1,0,0] }
  ];
  pareti.forEach(w => {
    const m = new T.Mesh(w.g, mm); m.position.set(...w.p); m.receiveShadow = true; m.castShadow = false;
    m.userData.n = new T.Vector3(...w.n); dentro.add(m); mura4.push(m);
  });
  stanza = { L:L, P:P, nx:nx, nz:nz };
  /* Dentro non arriva il sole: senza una luce sua, i muri color crema prendono
     il verde dell'erba riflessa e la stanza sembra una scatola buia. */
  const amb = new T.AmbientLight(0xfff3e4, 0.52); dentro.add(amb);
  const lampione2 = new T.PointLight(0xfff0d8, 0.85, Math.max(L, P) * 2.2, 2);
  lampione2.position.set(0, H * 0.92, 0); dentro.add(lampione2);
  /* il soffitto si vede solo camminando: dall'alto coprirebbe tutto */
  soffitto = new T.Mesh(new T.BoxGeometry(L + 0.4, 0.18, P + 0.4),
    new T.MeshLambertMaterial({ color: 0xd8c9ad }));
  soffitto.position.y = H + 0.09; soffitto.visible = false; dentro.add(soffitto);
  // un po' di prato intorno, se no la stanza sembra sospesa nel cielo
  const orlo = new T.Mesh(new T.CircleGeometry(Math.max(L,P) * 2.6, 40),
    new T.MeshLambertMaterial({ color: C.erba }));
  orlo.rotation.x = -Math.PI/2; orlo.position.y = -0.22; orlo.receiveShadow = true;
  orlo.name = 'prato'; dentro.add(orlo);
  dentro.add(gMuri); dentro.add(gPav); rifaiStanza();
  dentro.visible = true; fuori.visible = false;
  vista.tx = 0; vista.ty = 0.8; vista.tz = 0; vista.dist = inquadra(L, P); vista.el = cam.aspect < 0.85 ? 1.06 : 0.8;
  document.getElementById('titolo').textContent = vt('v.dentro', { x: NOMI[c.tipo] || '' });
  document.getElementById('bEsci').hidden = false;
  document.getElementById('bMuri').hidden = false;
  document.getElementById('bCammina').hidden = false;
  document.getElementById('bEntra').hidden = true; fermaEntrata();
  document.getElementById('bPiantina').hidden = false;
  document.getElementById('bMuri').textContent = muriBassi ? vt('v.muribassi') : vt('v.murialti');
  scelto = null; attrezzo = null; mostraTabs(DI_DENTRO); mostraGruppo('muri'); spentiBottoni();
  aiuto.textContent = vt('a.dentro');
  rifai(); piazzaCam();
}
function chiudiCasa(){
  modo = 'fuori'; casa = null; sel = null; dentro.visible = false; fuori.visible = true;
  vista.tx = 0; vista.ty = 0; vista.tz = 0; vista.dist = inquadra(26, 20); vista.el = 0.78;
  document.getElementById('titolo').textContent = vt('v.titolo');
  document.getElementById('bEsci').hidden = true;
  document.getElementById('bMuri').hidden = true;
  document.getElementById('bCammina').hidden = true;
  document.getElementById('bEntra').hidden = false;
  document.getElementById('bPiantina').hidden = true;
  scelto = null; attrezzo = null; stanza = null; mostraTabs(DI_FUORI); mostraGruppo('case'); spentiBottoni();
  aiuto.textContent = vt('a.inizio');
  rifai(); piazzaCam();
}
/* le pareti davanti alla telecamera si abbassano, come nei Sims */
const versoCam = new T.Vector3();
function muraGiu(){
  if(modo !== 'dentro') return false;
  cam.getWorldDirection(versoCam);
  let cambiato = false;
  mura4.forEach(m => {
    const v = m.userData.n.dot(versoCam) < 0.12;
    if(m.visible !== v){ m.visible = v; cambiato = true; }
  });
  return cambiato;
}

/* ——— la griglia della stanza ——— */
function vicino(x, z){
  if(!stanza) return null;
  const { nx, nz, L, P } = stanza;
  let fx = (x + L/2) / CELLA, fz = (z + P/2) / CELLA;
  let i = Math.max(0, Math.min(nx-1, Math.floor(fx))), j = Math.max(0, Math.min(nz-1, Math.floor(fz)));
  const ax = fx - i, az = fz - j;
  const cand = [ {d:'v', i:i,   j:j, q:ax},   {d:'v', i:i+1, j:j, q:1-ax},
                 {d:'h', i:i,   j:j, q:az},   {d:'h', i:i,   j:j+1, q:1-az} ];
  cand.sort((a,b) => a.q - b.q);
  for(const c of cand){                       // i muri di fuori non si toccano
    if(c.d === 'v' && (c.i === 0 || c.i === nx)) continue;
    if(c.d === 'h' && (c.j === 0 || c.j === nz)) continue;
    return { d:c.d, i:c.i, j:c.j };
  }
  return null;
}
function cella(x, z){
  if(!stanza) return null;
  const { nx, nz, L, P } = stanza;
  const i = Math.floor((x + L/2) / CELLA), j = Math.floor((z + P/2) / CELLA);
  return (i >= 0 && i < nx && j >= 0 && j < nz) ? { i, j } : null;
}
function chiave(m){ return m.d + m.i + '_' + m.j; }
/* l'angolo di griglia più vicino: i muri partono e finiscono lì, così vengono dritti */
function angolo(x, z){
  const { nx, nz, L, P } = stanza;
  return { i: Math.max(0, Math.min(nx, Math.round((x + L/2) / CELLA))),
           j: Math.max(0, Math.min(nz, Math.round((z + P/2) / CELLA))) };
}
/* da un angolo all'altro, in linea retta sull'asse più lungo */
function filo(a, b){
  const { nx, nz } = stanza, out = [];
  const di = Math.abs(b.i - a.i), dj = Math.abs(b.j - a.j);
  if(di >= dj){
    if(a.j <= 0 || a.j >= nz) return out;          // quello è il muro di fuori
    for(let i = Math.min(a.i, b.i); i < Math.max(a.i, b.i); i++) out.push({ d:'h', i:i, j:a.j, porta:0 });
  } else {
    if(a.i <= 0 || a.i >= nx) return out;
    for(let j = Math.min(a.j, b.j); j < Math.max(a.j, b.j); j++) out.push({ d:'v', i:a.i, j:j, porta:0 });
  }
  return out;
}
function dentroDati(){
  if(!interni[casa]) interni[casa] = { muri:[], pav:[] };
  return interni[casa];
}
const gMuri = new T.Group(), gPav = new T.Group();
function rifaiStanza(){
  sporco = true;
  if(!stanza) return;
  const { nx, nz, L, P } = stanza, D = dentroDati();
  gMuri.clear(); gPav.clear();
  const matMuro = new T.MeshLambertMaterial({ color: C.muro });
  const HM = muriBassi ? HMURO * 0.46 : HMURO;
  D.muri.forEach(m => {
    const x = (m.i - nx/2) * CELLA, z = (m.j - nz/2) * CELLA;
    const cx = m.d === 'v' ? x : x + CELLA/2;
    const cz = m.d === 'v' ? z + CELLA/2 : z;
    const lungo = m.d === 'v' ? [0.16, CELLA] : [CELLA, 0.16];
    if(m.porta){
      const sp = (lungo[1] - 0.8) / 2, sp2 = (lungo[0] - 0.8) / 2;
      const off = m.d === 'v' ? [[0, -(0.8/2 + sp/2)], [0, (0.8/2 + sp/2)]]
                              : [[-(0.8/2 + sp2/2), 0], [(0.8/2 + sp2/2), 0]];
      off.forEach(o => {
        const g2 = m.d === 'v' ? new T.BoxGeometry(0.16, HM, sp) : new T.BoxGeometry(sp2, HM, 0.16);
        const w = new T.Mesh(g2, matMuro); w.position.set(cx + o[0], HM/2, cz + o[1]);
        w.castShadow = true; w.receiveShadow = true; gMuri.add(w);
      });
      if(HM > 2.2){
        const arch = new T.Mesh(m.d === 'v' ? new T.BoxGeometry(0.16, 0.7, 0.8) : new T.BoxGeometry(0.8, 0.7, 0.16), matMuro);
        arch.position.set(cx, HM - 0.35, cz); arch.castShadow = true; gMuri.add(arch);
      }
    } else {
      const w = new T.Mesh(new T.BoxGeometry(lungo[0], HM, lungo[1]), matMuro);
      w.position.set(cx, HM/2, cz); w.castShadow = true; w.receiveShadow = true; gMuri.add(w);
    }
  });
  D.pav.forEach(t => {
    const m = new T.Mesh(new T.BoxGeometry(CELLA, 0.07, CELLA),
      new T.MeshLambertMaterial({ color: PAV[t.m] || PAV.legno }));
    m.position.set((t.i - nx/2 + 0.5) * CELLA, 0.05, (t.j - nz/2 + 0.5) * CELLA);
    m.receiveShadow = true; gPav.add(m);
  });
}
let filoDa = null, muriPrima = null;
function iniziaFilo(p){
  if(attrezzo !== 'muro' || !stanza) return false;
  filoDa = angolo(p.x, p.z); muriPrima = dentroDati().muri.slice();
  return true;
}
function tiraFilo(p){
  if(!filoDa || !stanza) return;
  const D = dentroDati(), a = angolo(p.x, p.z);
  const nuovi = filo(filoDa, a).filter(n => !muriPrima.some(w => chiave(w) === chiave(n)));
  D.muri = muriPrima.concat(nuovi);
  rifaiStanza();
}
function chiudiFilo(){ filoDa = null; muriPrima = null; }

function usaAttrezzo(p){
  if(!attrezzo || !stanza) return;
  const D = dentroDati();
  if(attrezzo === 'muro' || attrezzo === 'porta' || attrezzo === 'togli'){
    const m = vicino(p.x, p.z); if(!m) return;
    const k = chiave(m), t = D.muri.find(w => chiave(w) === k);
    if(attrezzo === 'muro'){ if(!t) D.muri.push({ d:m.d, i:m.i, j:m.j, porta:0 }); }
    else if(attrezzo === 'porta'){ if(t) t.porta = t.porta ? 0 : 1; }
    else { if(t) D.muri = D.muri.filter(w => chiave(w) !== k); }
  } else {
    const c = cella(p.x, p.z); if(!c) return;
    const t = D.pav.find(x => x.i === c.i && x.j === c.j);
    if(attrezzo === 'spazza'){ D.pav = D.pav.filter(x => !(x.i === c.i && x.j === c.j)); }
    else if(t) t.m = attrezzo.slice(4);
    else D.pav.push({ i:c.i, j:c.j, m: attrezzo.slice(4) });
  }
  rifaiStanza();
}

/* ——— il nome e il CAP del villaggio ——— */
function capDaNome(n){
  let h = 7;
  for(const ch of (n || 'borgo')) h = (h * 31 + ch.codePointAt(0)) % 99991;
  const lettere = (n || 'NX').replace(/[^a-zA-Z]/g,'').toUpperCase().slice(0,2) || 'NX';
  return lettere + '-' + String(1000 + (h % 9000));
}
function dipingiCartello(){
  document.getElementById('cartNome').textContent = borgo.nome || vt('v.sennome');
  document.getElementById('cartCap').textContent = vt('v.cap') + ' ' + (borgo.cap || '—');
}

/* ——— camminare: cosa ferma e cosa lascia passare ——— */
function muroFra(a, b){
  const D = dentroDati();
  let d, i, j;
  if(a.i !== b.i){ d = 'v'; i = Math.max(a.i, b.i); j = a.j; }
  else { d = 'h'; i = a.i; j = Math.max(a.j, b.j); }
  return D.muri.filter(function(m){ return m.d === d && m.i === i && m.j === j; })[0] || null;
}
function passa(x0, z0, x1, z1){
  if(!stanza) return true;
  const { nx, nz, L, P } = stanza;
  if(Math.abs(x1) > L/2 - RAGGIO || Math.abs(z1) > P/2 - RAGGIO) return false;  // i muri di fuori
  const a = cella(x0, z0), b = cella(x1, z1);
  if(!a || !b) return false;
  if(a.i === b.i && a.j === b.j) return true;
  const m = muroFra(a, b);
  if(!m) return true;
  if(!m.porta) return false;
  // dalla porta si passa solo se ci si è messi davanti
  const centro = m.d === 'v' ? (m.j - nz/2 + 0.5) * CELLA : (m.i - nx/2 + 0.5) * CELLA;
  const dove = m.d === 'v' ? z1 : x1;
  return Math.abs(dove - centro) < 0.42;
}
function ingombro(x, z){
  const r = RAGGIO;
  return cose.some(function(c){
    if(c.dove !== casa) return false;
    const f = IMPRONTE[c.tipo]; if(!f) return false;
    const g = Math.max(f[0], f[1]) * c.s * 0.42;
    if(g < 0.3) return false;
    return Math.hypot(c.x - x, c.z - z) < g + r;
  });
}
function spostaUomo(dx, dz){
  let nx2 = uomo.x + dx;
  if(passa(uomo.x, uomo.z, nx2, uomo.z) && !ingombro(nx2, uomo.z)) uomo.x = nx2;
  let nz2 = uomo.z + dz;
  if(passa(uomo.x, uomo.z, uomo.x, nz2) && !ingombro(uomo.x, nz2)) uomo.z = nz2;
}
function entraACamminare(){
  if(modoCam === 'cammina' || !stanza) return;
  modoCam = 'cammina';
  uomo.x = 0; uomo.z = Math.max(-(stanza.P/2 - 0.9), -1.2); uomo.ang = 0; uomo.su = 0;
  uomo.avanti = 0; uomo.lato = 0;
  if(ingombro(uomo.x, uomo.z)){ uomo.z += 0.9; }
  muriBassi = false; rifaiStanza();
  mura4.forEach(function(m){ m.visible = true; });
  if(soffitto) soffitto.visible = true;
  document.getElementById('leva').hidden = false;
  document.getElementById('bMuri').hidden = true;
  document.getElementById('bCammina').textContent = vt('v.smetti');
  document.getElementById('bCammina').classList.add('vivo');
  document.getElementById('barra').hidden = true;
  sel = null; segnaSel(); spentiBottoni();
  aiuto.textContent = vt('a.cammina');
  piazzaCam();
}
function smettiDiCamminare(){
  if(modoCam !== 'cammina') return;
  modoCam = 'orbita';
  muriBassi = true; rifaiStanza();
  if(soffitto) soffitto.visible = false;
  document.getElementById('leva').hidden = true;
  document.getElementById('bMuri').hidden = false;
  document.getElementById('bCammina').textContent = vt('v.cammina');
  document.getElementById('bCammina').classList.remove('vivo');
  if(posso) document.getElementById('barra').hidden = false;
  aiuto.textContent = vt('a.dentro');
  vista.dist = inquadra(stanza.L, stanza.P); vista.el = cam.aspect < 0.85 ? 1.06 : 0.8;
  piazzaCam();
}

/* ——— memoria ——— */
function tappa(){ storia.push(JSON.stringify({ c:cose, d:interni })); if(storia.length > 30) storia.shift();
  document.getElementById('bAnnulla').disabled = false; }
function annulla(){
  if(!storia.length) return;
  const q = JSON.parse(storia.pop()); cose = q.c; interni = q.d; sel = null;
  if(modo === 'dentro') rifaiStanza();
  document.getElementById('bAnnulla').disabled = !storia.length;
  rifai(); salva();
}
const V = window.LUX_V || {};
const qs = new URLSearchParams(location.search);
let villaggioId = qs.get('v') || null;
let regnoKey = qs.get('r') || null;
let posso = false, caricato = false, inSalvataggio = false, daSalvare = false;
const vStato = document.getElementById('vStato');

function dici(t, guaio){ if(vStato){ vStato.textContent = t || ''; vStato.className = 'vstato' + (guaio ? ' guaio' : ''); } }
function rest(percorso, opt){
  opt = opt || {};
  opt.headers = Object.assign(opt.body ? V.chiaviPost() : V.chiavi(), opt.headers || {});
  return fetch(V.url + '/rest/v1/' + percorso, opt);
}
function stato(){ return { c:cose, n:nid, d:interni }; }

let attesa = null;
function salva(){
  if(!posso || !villaggioId || !caricato) return;
  clearTimeout(attesa);
  attesa = setTimeout(mandaSu, 1100);
  dici(vt('s.dasalvare'));
}
function mandaSu(){
  if(!posso || !villaggioId) return;
  if(inSalvataggio){ daSalvare = true; return; }
  inSalvataggio = true;
  rest('villaggi?id=eq.' + villaggioId, {
    method: 'PATCH',
    headers: { 'Prefer': 'return=minimal' },
    body: JSON.stringify({ nome: borgo.nome, cap: borgo.cap, dati: stato() })
  }).then(function(r){
    inSalvataggio = false;
    if(!r.ok){ dici(vt('s.nonsalvo'), 1); return; }
    dici(vt('s.salvato'));
    setTimeout(function(){ if(vStato && vStato.textContent === vt('s.salvato')) dici(''); }, 2200);
    if(daSalvare){ daSalvare = false; mandaSu(); }
  }, function(){ inSalvataggio = false; dici(vt('s.norete'), 1); });
}
function rimetti(d){
  if(!d || !d.c) return false;
  cose = d.c; nid = d.n || 1; interni = d.d || {};
  return true;
}
/* ——— tocco ——— */
const ray = new T.Raycaster(), punto = new T.Vector2();
function versoScena(e){
  const r = ren.domElement.getBoundingClientRect();
  punto.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  punto.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  ray.setFromCamera(punto, cam);
}
function suolo(e){
  versoScena(e);
  const base = modo === 'dentro' ? dentro : fuori;
  const pp = base.children.filter(x => x.name === 'prato');
  const h = pp.length ? ray.intersectObjects(pp, false) : [];
  return h.length ? h[0].point : null;
}
function colpito(e){
  versoScena(e);
  const base = modo === 'dentro' ? dentro : fuori;
  const h = ray.intersectObjects(base.children, true);
  for(const x of h){
    let o = x.object;
    while(o && !o.userData.id) o = o.parent;
    if(o && o.userData.id) return o.userData.id;
  }
  return null;
}

const dita = new Map();
let gira = null, pizzica = null, mosse = 0, premuto = null, pennello = false;
let entrando = false;   // il modo «tocca la casa in cui vuoi entrare»
scenaEl.addEventListener('pointerdown', e => {
  if(e.target.closest && e.target.closest('.sopra')) return;   // i pannelli si tengono il tocco
  if(modoCam === 'cammina'){
    guardo = { x:e.clientX, y:e.clientY, ang:uomo.ang, su:uomo.su };
    scenaEl.setPointerCapture(e.pointerId);
    return;
  }
  dita.set(e.pointerId, { x:e.clientX, y:e.clientY });
  scenaEl.setPointerCapture(e.pointerId);
  mosse = 0;
  if(dita.size === 2){
    const p = [...dita.values()];
    pizzica = { d:Math.hypot(p[0].x-p[1].x, p[0].y-p[1].y), dist:vista.dist,
                cx:(p[0].x+p[1].x)/2, cy:(p[0].y+p[1].y)/2, tx:vista.tx, tz:vista.tz };
    gira = null; return;
  }
  if(attrezzo && modo === 'dentro'){
    const p = suolo(e);
    if(p){
      tappa();
      if(attrezzo === 'muro'){ iniziaFilo(p); tiraFilo(p); }
      else usaAttrezzo(p);
      salva(); pennello = true; return;
    }
  }
  gira = { x:e.clientX, y:e.clientY, az:vista.az, el:vista.el };
  premuto = { x:e.clientX, y:e.clientY };
});
let guardo = null;
scenaEl.addEventListener('pointermove', e => {
  if(modoCam === 'cammina'){
    if(guardo){
      uomo.ang = guardo.ang - (e.clientX - guardo.x) * 0.0055;
      uomo.su = Math.max(-0.9, Math.min(0.9, guardo.su - (e.clientY - guardo.y) * 0.0045));
      piazzaCam();
    }
    return;
  }
  if(dita.has(e.pointerId)) dita.set(e.pointerId, { x:e.clientX, y:e.clientY });
  if(pizzica && dita.size >= 2){
    const p = [...dita.values()];
    const dd = Math.hypot(p[0].x-p[1].x, p[0].y-p[1].y);
    vista.dist = Math.max(5, Math.min(110, pizzica.dist * (pizzica.d / dd))); vista.toccata = 1;
    const cx = (p[0].x+p[1].x)/2, cy = (p[0].y+p[1].y)/2;
    const k = vista.dist * 0.0022;
    const ax = Math.cos(vista.az), az2 = Math.sin(vista.az);
    vista.tx = pizzica.tx - ( (cx-pizzica.cx) * -az2 + (cy-pizzica.cy) * -ax ) * k;
    vista.tz = pizzica.tz - ( (cx-pizzica.cx) *  ax + (cy-pizzica.cy) * -az2 ) * k;
    piazzaCam(); return;
  }
  if(pennello){ const p = suolo(e); if(p){ if(attrezzo === 'muro') tiraFilo(p); else usaAttrezzo(p); } return; }
  if(gira){
    const dx = e.clientX - gira.x, dy = e.clientY - gira.y;
    mosse = Math.max(mosse, Math.hypot(dx, dy));
    if(mosse > 6){
      vista.az = gira.az + dx * 0.0072;
      vista.el = Math.max(0.16, Math.min(1.45, gira.el + dy * 0.0055));
      piazzaCam();
    }
  }
  if(scelto && dita.size === 0){
    const p = suolo(e); segno.visible = !!p; if(p) segno.position.set(p.x, 0.05, p.z);
  }
});
function su(e){
  if(modoCam === 'cammina'){ guardo = null; return; }
  dita.delete(e.pointerId);
  if(dita.size < 2) pizzica = null;
  if(pennello){ pennello = false; chiudiFilo(); gira = null; premuto = null; salva(); return; }
  if(gira && mosse <= 6 && premuto){
    const p = suolo(e);
    if(scelto && p){
      tappa();
      let px = p.x, pz = p.z;
      if(modo === 'dentro' && stanza){   // niente mobili che escono dai muri
        const mx = stanza.L/2 - 0.75, mz = stanza.P/2 - 0.75;
        px = Math.max(-mx, Math.min(mx, px)); pz = Math.max(-mz, Math.min(mz, pz));
      }
      const nuovo = { id:'o'+(nid++), tipo:scelto, x:+px.toFixed(2), z:+pz.toFixed(2), s:1, r:0,
                      dove: modo === 'dentro' ? casa : 'fuori' };
      cose.push(nuovo);
      sel = null; rifai(); salva();
      if(scelto === 'quadroOpera') apriScelta(nuovo.id);
    } else {
      const id = colpito(e);
      if(entrando){
        const c = id && cose.find(x => x.id === id);
        if(c && DENTRABILI.has(c.tipo)){ fermaEntrata(); apriCasa(id); gira = null; premuto = null; return; }
        aiuto.textContent = c ? vt('a.nonapre')
                              : vt('a.entraquale');
        gira = null; premuto = null; return;
      }
      sel = id; segnaSel();
    }
  }
  gira = null; premuto = null;
}
scenaEl.addEventListener('pointerup', su);
scenaEl.addEventListener('pointercancel', e => { dita.delete(e.pointerId); gira = null; pizzica = null; });
scenaEl.addEventListener('wheel', e => {
  e.preventDefault();
  vista.dist = Math.max(5, Math.min(110, vista.dist * (e.deltaY < 0 ? 0.9 : 1.1))); vista.toccata = 1;
  piazzaCam();
}, { passive:false });

/* ——— comandi ——— */
document.querySelectorAll('.sopra').forEach(el => el.addEventListener('pointerdown', e => e.stopPropagation()));
azioni.addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b || !sel) return;
  const c = cose.find(x => x.id === sel); if(!c) return;
  const a = b.getAttribute('data-a');
  if(a === 'entra'){ apriCasa(sel); return; }
  if(a === 'opera'){ apriScelta(sel); return; }
  if(a === 'statua'){ statuaPer = sel; document.getElementById('fileStatua').click(); return; }
  tappa();
  if(a === 'ruota') c.r = (c.r + Math.PI/8) % (Math.PI*2);
  if(a === 'su')  c.s = Math.min(2.2, c.s * 1.15);
  if(a === 'giu') c.s = Math.max(0.45, c.s / 1.15);
  if(a === 'via'){ cose = cose.filter(x => x.id !== sel); sel = null; }
  rifai(); salva();
});
document.getElementById('bAnnulla').addEventListener('click', annulla);
function fermaEntrata(){
  entrando = false;
  const b = document.getElementById('bEntra');
  b.classList.remove('vivo'); b.textContent = vt('v.entra');
}
document.getElementById('bEntra').addEventListener('click', function(){
  if(entrando){ fermaEntrata(); aiuto.textContent = vt('a.inizio'); return; }
  entrando = true; spentiBottoni(); sel = null; segnaSel();
  this.classList.add('vivo'); this.textContent = vt('v.sceglicasa');
  aiuto.textContent = vt('a.entraquale');
});
document.getElementById('bEsci').addEventListener('click', function(){ smettiDiCamminare(); chiudiCasa(); });
document.getElementById('bCammina').addEventListener('click', function(){
  if(modoCam === 'cammina') smettiDiCamminare();
  else if(stanza) entraACamminare();
  else aiuto.textContent = vt('a.nonstanza');
});

/* la leva: il pollice sinistro per muoversi */
(function leva(){
  const el = document.getElementById('leva'), pal = document.getElementById('levaPallina');
  let dito = null;
  function metti(e){
    const r = el.getBoundingClientRect(), rg = r.width / 2;
    let dx = e.clientX - (r.left + rg), dy = e.clientY - (r.top + rg);
    const d = Math.hypot(dx, dy), max = rg - 22;
    if(d > max){ dx = dx / d * max; dy = dy / d * max; }
    pal.style.transform = 'translate(' + dx.toFixed(0) + 'px,' + dy.toFixed(0) + 'px)';
    uomo.lato = dx / max; uomo.avanti = -dy / max;
  }
  el.addEventListener('pointerdown', function(e){ e.stopPropagation(); dito = e.pointerId; el.setPointerCapture(e.pointerId); metti(e); });
  el.addEventListener('pointermove', function(e){ if(dito === e.pointerId) metti(e); });
  function mollo(e){ if(dito !== e.pointerId) return; dito = null;
    pal.style.transform = 'translate(0,0)'; uomo.lato = 0; uomo.avanti = 0; }
  el.addEventListener('pointerup', mollo);
  el.addEventListener('pointercancel', mollo);
})();

/* con la tastiera, per chi è al computer */
addEventListener('keydown', function(e){
  if(modoCam !== 'cammina') return;
  const k = e.key.toLowerCase();
  if(k === 'w' || k === 'arrowup') uomo.avanti = 1;
  else if(k === 's' || k === 'arrowdown') uomo.avanti = -1;
  else if(k === 'a' || k === 'arrowleft') uomo.lato = -1;
  else if(k === 'd' || k === 'arrowright') uomo.lato = 1;
  else if(k === 'escape') smettiDiCamminare();
  else return;
  e.preventDefault();
});
addEventListener('keyup', function(e){
  if(modoCam !== 'cammina') return;
  const k = e.key.toLowerCase();
  if(k === 'w' || k === 's' || k === 'arrowup' || k === 'arrowdown') uomo.avanti = 0;
  if(k === 'a' || k === 'd' || k === 'arrowleft' || k === 'arrowright') uomo.lato = 0;
});
document.getElementById('bMuri').addEventListener('click', function(){
  muriBassi = !muriBassi;
  this.textContent = muriBassi ? vt('v.muribassi') : vt('v.murialti');
  rifaiStanza();
});

/* ——— quale opera appendere ——— */
let quadroIn = null, statuaPer = null;
function apriScelta(id){
  quadroIn = id;
  const box = document.getElementById('listaOpere');
  box.innerHTML = OPERE.length
    ? OPERE.map(o => '<button data-o="' + esc(o.n) + '"><img src="' + esc(o.img) + '" alt=""><span>' + esc(o.t) + '</span></button>').join('')
    : '<p style="color:var(--fioco);font-size:13.5px;margin:0">' + esc(vt('o.vuoto')) + '</p>';
  document.getElementById('sceltaOpera').hidden = false;
}
document.getElementById('listaOpere').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b || !quadroIn) return;
  const c = cose.find(x => x.id === quadroIn);
  if(c){ tappa(); c.opera = b.getAttribute('data-o'); rifai(); salva(); }
  document.getElementById('sceltaOpera').hidden = true; quadroIn = null;
});
document.getElementById('bOperaNo').addEventListener('click', () => {
  document.getElementById('sceltaOpera').hidden = true; quadroIn = null;
});

/* ——— la statua la porta l'utente ——— */
const gltf = new GLTFLoader();
document.getElementById('fileStatua').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; if(!f || !statuaPer) return;
  const url = URL.createObjectURL(f);
  aiuto.textContent = vt('st.apro');
  gltf.load(url, g => {
    URL.revokeObjectURL(url);
    const m = g.scene;
    const scat = new T.Box3().setFromObject(m), dim = new T.Vector3();
    scat.getSize(dim);
    const k = 1.5 / Math.max(0.001, Math.max(dim.x, dim.y, dim.z));   // alta circa un metro e mezzo
    m.scale.setScalar(k);
    const c2 = new T.Box3().setFromObject(m);
    m.position.y -= c2.min.y;                                          // appoggiata, non infilata
    m.traverse(x => { if(x.isMesh){ x.castShadow = true; x.receiveShadow = true; } });
    statueCaricate[statuaPer] = m;
    aiuto.textContent = vt('st.messa');
    const dove = statuaPer;
    rifai();
    mandaStatua(f, dove);
    statuaPer = null;
  }, undefined, () => {
    URL.revokeObjectURL(url);
    aiuto.textContent = vt('st.nonglb');
    statuaPer = null;
  });
  e.target.value = '';
});

function mandaStatua(file, cosaId){
  if(!posso || !villaggioId) return;
  const via = 'villaggi/' + villaggioId + '/statue/' + cosaId + '.glb';
  dici(vt('st.carico'));
  fetch(V.url + '/storage/v1/object/' + via, {
    method: 'POST',
    headers: Object.assign(V.chiavi(), { 'x-upsert': 'true', 'Content-Type': 'model/gltf-binary' }),
    body: file
  }).then(function(r){
    if(!r.ok){ dici(vt('st.noncarica'), 1); return; }
    const c = cose.find(x => x.id === cosaId);
    if(c){ c.glb = via; salva(); }
    dici(vt('st.caricata'));
  }, function(){ dici(vt('st.noncarica'), 1); });
}
/* le statue già caricate si riaprono da sole */
function riapriStatue(){
  cose.filter(c => c.glb && !statueCaricate[c.id]).forEach(function(c){
    gltf.load(V.url + '/storage/v1/object/public/' + c.glb, function(g){
      const m = g.scene, scat = new T.Box3().setFromObject(m), dim = new T.Vector3();
      scat.getSize(dim);
      m.scale.setScalar(1.5 / Math.max(0.001, Math.max(dim.x, dim.y, dim.z)));
      const c2 = new T.Box3().setFromObject(m);
      m.position.y -= c2.min.y;
      m.traverse(x => { if(x.isMesh){ x.castShadow = true; x.receiveShadow = true; } });
      statueCaricate[c.id] = m; rifai();
    }, undefined, function(){});
  });
}

/* ——— nome e CAP ——— */
document.getElementById('bNome').addEventListener('click', () => {
  document.getElementById('inNome').value = borgo.nome || '';
  document.getElementById('inCap').value = borgo.cap || '';
  document.getElementById('pannelloNome').hidden = false;
});
document.getElementById('bCapAuto').addEventListener('click', () => {
  document.getElementById('inCap').value = capDaNome(document.getElementById('inNome').value);
});
document.getElementById('bNomeOk').addEventListener('click', () => {
  borgo.nome = document.getElementById('inNome').value.trim();
  borgo.cap = document.getElementById('inCap').value.trim() || capDaNome(borgo.nome);
  document.getElementById('pannelloNome').hidden = true;
  dipingiCartello(); salva();
});

/* ——— il Registro delle Residenze: modulo e piantina col sigillo ——— */
const IMPRONTE = {   // quanto occupa ogni cosa vista dall'alto, in metri circa
  letto:[1.65,2.1], tavolo:[1.65,0.85], sedia:[0.48,0.52], divano:[2.05,0.85], tavolino:[0.95,0.62],
  camino:[1.8,0.6], libreria:[1.05,0.32], tappeto:[2.2,1.5], baule:[1.0,0.6], pianta:[0.5,0.5],
  lampada:[0.7,0.7], quadro:[0.9,0.1], fornello:[0.75,0.55], lavello:[1.2,0.66], credenza:[1.8,0.6],
  vasca:[1.65,0.75], lavabo:[0.85,0.5], specchiera:[0.8,0.1], mensola:[1.6,0.34], piedistallo:[0.95,0.95],
  lettosingolo:[1.0,2.0], lettocastello:[1.1,2.1], poltrona:[0.85,0.85], scrivania:[1.3,0.65],
  armadio:[1.2,0.55], cassettiera:[1.05,0.5], gabinetto:[0.52,0.7],
  statua:[0.95,0.95], quadroOpera:[1.25,0.12], faretto:[0.3,0.5], lampadario:[1.1,1.1], candelabro:[0.6,0.6]
};
const INCHIOSTRO = '#4a3520', CARTA = '#f0e3c4', CARTA2 = '#e3d2ac';
const TINTA = { legno:'#c9a87c', pietra:'#cfc6b2', cotto:'#d49877', cotto2:'#b09madeup', marmo:'#eee9dd' };
TINTA.cotto2 = '#b49b79';

function protocollo(t){
  let h = 11;
  for(const ch of t) h = (h * 33 + ch.codePointAt(0)) % 999983;
  return 'LX-' + String(100000 + (h % 899999));
}
function sigillo(cx, cy, r){
  let p = '';
  p += '<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="#8c2f33" opacity=".92"/>';
  p += '<circle cx="'+cx+'" cy="'+cy+'" r="'+(r-5)+'" fill="none" stroke="#f0d9a0" stroke-width="1.4" opacity=".85"/>';
  p += '<circle cx="'+cx+'" cy="'+cy+'" r="'+(r-11)+'" fill="none" stroke="#f0d9a0" stroke-width="0.8" opacity=".6"/>';
  // la stella del mattino: otto punte
  let st = '';
  const punte = 8;
  for(let i = 0; i < punte * 2; i++){
    const ang = i * Math.PI / punte - Math.PI / 2;
    const lung = i % 2 ? r * 0.24 : r * 0.56;
    st += (i ? 'L' : 'M') + (cx + Math.cos(ang) * lung).toFixed(1) + ' ' + (cy + Math.sin(ang) * lung).toFixed(1);
  }
  p += '<path d="' + st + 'Z" fill="#f0d9a0" opacity=".95"/>';
  p += '<path id="giro" fill="none" d="M ' + (cx - (r-16)) + ' ' + cy + ' a ' + (r-16) + ' ' + (r-16) + ' 0 1 1 ' + ((r-16)*2) + ' 0 a ' + (r-16) + ' ' + (r-16) + ' 0 1 1 -' + ((r-16)*2) + ' 0"/>';
  p += '<text font-family="Georgia,serif" font-size="7.4" fill="#f7e9c8" letter-spacing="2.1">'
     + '<textPath href="#giro" startOffset="3%">LVX COMICS · THE MORNINGSTAR ROYAL HOUSE · REGISTRO</textPath></text>';
  return p;
}
function disegnaPianta(x0, y0, larg, alt){
  if(!stanza) return '';
  const { nx, nz } = stanza, D = dentroDati();
  const k = Math.min(larg / (nx * CELLA), alt / (nz * CELLA));
  const W = nx * CELLA * k, H = nz * CELLA * k;
  const ox = x0 + (larg - W) / 2, oy = y0 + (alt - H) / 2;
  const px = (i) => ox + i * CELLA * k, py = (j) => oy + j * CELLA * k;
  let g = '';
  g += '<rect x="'+ox.toFixed(1)+'" y="'+oy.toFixed(1)+'" width="'+W.toFixed(1)+'" height="'+H.toFixed(1)+'" fill="'+CARTA2+'"/>';
  D.pav.forEach(t => {
    g += '<rect x="'+px(t.i).toFixed(1)+'" y="'+py(t.j).toFixed(1)+'" width="'+(CELLA*k).toFixed(1)+'" height="'+(CELLA*k).toFixed(1)
       + '" fill="'+(TINTA[t.m]||TINTA.legno)+'" opacity=".75"/>';
  });
  for(let i = 1; i < nx; i++) g += '<line x1="'+px(i).toFixed(1)+'" y1="'+oy.toFixed(1)+'" x2="'+px(i).toFixed(1)+'" y2="'+(oy+H).toFixed(1)+'" stroke="'+INCHIOSTRO+'" stroke-width=".3" opacity=".18"/>';
  for(let j = 1; j < nz; j++) g += '<line x1="'+ox.toFixed(1)+'" y1="'+py(j).toFixed(1)+'" x2="'+(ox+W).toFixed(1)+'" y2="'+py(j).toFixed(1)+'" stroke="'+INCHIOSTRO+'" stroke-width=".3" opacity=".18"/>';
  // i mobili, come impronte
  cose.filter(c => c.dove === casa).forEach(c => {
    const f = IMPRONTE[c.tipo]; if(!f) return;
    const w = f[0] * k * c.s, h = f[1] * k * c.s;
    const cx2 = ox + (c.x + nx * CELLA / 2) * k, cy2 = oy + (c.z + nz * CELLA / 2) * k;
    g += '<g transform="translate('+cx2.toFixed(1)+' '+cy2.toFixed(1)+') rotate('+(-c.r * 180 / Math.PI).toFixed(1)+')">'
       + '<rect x="'+(-w/2).toFixed(1)+'" y="'+(-h/2).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)
       + '" rx="1.5" fill="none" stroke="'+INCHIOSTRO+'" stroke-width="1" opacity=".75"/></g>';
  });
  // muri interni e porte
  const SP = 2.6;
  D.muri.forEach(m => {
    const a = m.d === 'v' ? [px(m.i), py(m.j), px(m.i), py(m.j+1)] : [px(m.i), py(m.j), px(m.i+1), py(m.j)];
    if(m.porta){
      const vx = (a[2]-a[0]), vy = (a[3]-a[1]), len = Math.hypot(vx,vy), t = (len - 0.8*k) / 2 / len;
      g += '<line x1="'+a[0].toFixed(1)+'" y1="'+a[1].toFixed(1)+'" x2="'+(a[0]+vx*t).toFixed(1)+'" y2="'+(a[1]+vy*t).toFixed(1)+'" stroke="'+INCHIOSTRO+'" stroke-width="'+SP+'"/>';
      g += '<line x1="'+(a[2]-vx*t).toFixed(1)+'" y1="'+(a[3]-vy*t).toFixed(1)+'" x2="'+a[2].toFixed(1)+'" y2="'+a[3].toFixed(1)+'" stroke="'+INCHIOSTRO+'" stroke-width="'+SP+'"/>';
      const mx = (a[0]+a[2])/2, my = (a[1]+a[3])/2, rr = 0.75*k;
      g += '<path d="M'+(mx).toFixed(1)+' '+(my).toFixed(1)+' m'+(-rr/2).toFixed(1)+' 0 a'+rr.toFixed(1)+' '+rr.toFixed(1)+' 0 0 1 '+rr.toFixed(1)+' '+(-rr*0.02).toFixed(1)+'" fill="none" stroke="'+INCHIOSTRO+'" stroke-width=".7" opacity=".55"/>';
    } else {
      g += '<line x1="'+a[0].toFixed(1)+'" y1="'+a[1].toFixed(1)+'" x2="'+a[2].toFixed(1)+'" y2="'+a[3].toFixed(1)+'" stroke="'+INCHIOSTRO+'" stroke-width="'+SP+'"/>';
    }
  });
  g += '<rect x="'+ox.toFixed(1)+'" y="'+oy.toFixed(1)+'" width="'+W.toFixed(1)+'" height="'+H.toFixed(1)+'" fill="none" stroke="'+INCHIOSTRO+'" stroke-width="4"/>';
  // misure e nord
  g += '<text x="'+(ox+W/2).toFixed(1)+'" y="'+(oy+H+17).toFixed(1)+'" text-anchor="middle" font-family="Georgia,serif" font-size="9.5" fill="'+INCHIOSTRO+'" opacity=".8">'
     + (nx*CELLA).toFixed(1).replace('.',',') + ' ' + esc(vt('d.metri')) + '</text>';
  g += '<text x="'+(ox-10).toFixed(1)+'" y="'+(oy+H/2).toFixed(1)+'" text-anchor="middle" font-family="Georgia,serif" font-size="9.5" fill="'+INCHIOSTRO+'" opacity=".8" transform="rotate(-90 '+(ox-10).toFixed(1)+' '+(oy+H/2).toFixed(1)+')">'
     + (nz*CELLA).toFixed(1).replace('.',',') + ' ' + esc(vt('d.metri')) + '</text>';
  g += '<g opacity=".7"><path d="M'+(ox+W-16)+' '+(oy+26)+' l6 14 l-6 -4 l-6 4 Z" fill="'+INCHIOSTRO+'"/>'
     + '<text x="'+(ox+W-16)+'" y="'+(oy+18)+'" text-anchor="middle" font-family="Georgia,serif" font-size="9" fill="'+INCHIOSTRO+'">N</text></g>';
  return g;
}
function piantina(dati){
  const W = 740, H = 1020;
  const prot = protocollo(dati.res + dati.borgo + dati.cap + dati.uso);
  const riga = (et, v, y) =>
    '<text x="62" y="'+y+'" font-family="Georgia,serif" font-size="10.5" fill="'+INCHIOSTRO+'" opacity=".62" letter-spacing="1.6">'+et+'</text>'
  + '<text x="62" y="'+(y+19)+'" font-family="Georgia,serif" font-size="16" fill="'+INCHIOSTRO+'">'+esc(v)+'</text>';
  const riga2 = (et, v, y) =>
    '<text x="400" y="'+y+'" font-family="Georgia,serif" font-size="10.5" fill="'+INCHIOSTRO+'" opacity=".62" letter-spacing="1.6">'+et+'</text>'
  + '<text x="400" y="'+(y+19)+'" font-family="Georgia,serif" font-size="16" fill="'+INCHIOSTRO+'">'+esc(v)+'</text>';
  return '<svg viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg">'
   + '<defs><filter id="grana"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3"/>'
   + '<feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope="0.07"/></feComponentTransfer></filter></defs>'
   + '<rect width="'+W+'" height="'+H+'" fill="'+CARTA+'"/>'
   + '<rect width="'+W+'" height="'+H+'" filter="url(#grana)"/>'
   + '<rect x="22" y="22" width="'+(W-44)+'" height="'+(H-44)+'" fill="none" stroke="'+INCHIOSTRO+'" stroke-width="2.4" opacity=".75"/>'
   + '<rect x="30" y="30" width="'+(W-60)+'" height="'+(H-60)+'" fill="none" stroke="'+INCHIOSTRO+'" stroke-width=".8" opacity=".5"/>'
   + '<text x="'+(W/2)+'" y="78" text-anchor="middle" font-family="Georgia,serif" font-size="12" fill="'+INCHIOSTRO+'" opacity=".7" letter-spacing="5">THE MORNINGSTAR ROYAL HOUSE</text>'
   + '<text x="'+(W/2)+'" y="112" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="26" fill="'+INCHIOSTRO+'" letter-spacing="2.5">' + esc(vt('d.registro')) + '</text>'
   + '<line x1="62" y1="130" x2="'+(W-62)+'" y2="130" stroke="'+INCHIOSTRO+'" stroke-width="1" opacity=".5"/>'
   + riga(vt('d.residente'), dati.res, 164) + riga2(vt('d.casato'), dati.casato, 164)
   + riga(vt('d.villaggio'), dati.borgo, 216) + riga2(vt('d.cap'), dati.cap, 216)
   + riga(vt('d.destinazione'), dati.uso, 268) + riga2(vt('d.alloggio'), dati.alloggio, 268)
   + '<line x1="62" y1="296" x2="'+(W-62)+'" y2="296" stroke="'+INCHIOSTRO+'" stroke-width=".8" opacity=".4"/>'
   + '<text x="62" y="322" font-family="Georgia,serif" font-size="10.5" fill="'+INCHIOSTRO+'" opacity=".62" letter-spacing="1.6">' + esc(vt('d.pianta')) + '</text>'
   + disegnaPianta(62, 338, W - 124, 406)
   + '<line x1="62" y1="784" x2="'+(W-62)+'" y2="784" stroke="'+INCHIOSTRO+'" stroke-width=".8" opacity=".4"/>'
   + '<text x="62" y="814" font-family="Georgia,serif" font-size="10.5" fill="'+INCHIOSTRO+'" opacity=".62" letter-spacing="1.6">' + esc(vt('d.protocollo')) + '</text>'
   + '<text x="62" y="836" font-family="Georgia,serif" font-size="17" fill="'+INCHIOSTRO+'">'+prot+'</text>'
   + '<text x="62" y="872" font-family="Georgia,serif" font-size="10.5" fill="'+INCHIOSTRO+'" opacity=".62" letter-spacing="1.6">' + esc(vt('d.depositata')) + '</text>'
   + '<text x="62" y="894" font-family="Georgia,serif" font-size="17" fill="'+INCHIOSTRO+'">'+dati.data+'</text>'
   + '<text x="62" y="948" font-family="Georgia,serif" font-style="italic" font-size="12.5" fill="'+INCHIOSTRO+'" opacity=".7">' + esc(vt('d.vidimata')) + '</text>'
   + sigillo(W - 150, 880, 76)
   + '<text x="'+(W-150)+'" y="976" text-anchor="middle" font-family="Georgia,serif" font-size="10" fill="'+INCHIOSTRO+'" opacity=".7" letter-spacing="2.4">' + esc(vt('d.sigillo')) + '</text>'
   + '</svg>';
}
function deposita(dati){
  if(!posso || !villaggioId || !casa) return;
  const prot = protocollo(dati.res + dati.borgo + dati.cap + dati.uso);
  rest('residenze', { method:'POST',
    headers:{ 'Prefer':'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ villaggio: villaggioId, casa: casa, protocollo: prot,
      residente: dati.res, casato: dati.casato, uso: dati.uso,
      nome_borgo: dati.borgo, cap: dati.cap, alloggio: dati.alloggio, piantina: dati })
  }).then(function(r){
    dici(r.ok ? vt('s.depok') : vt('s.depno'), r.ok ? 0 : 1);
  }, function(){ dici(vt('s.depno'), 1); });
}
function esc(t){ return String(t||'').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

document.getElementById('bPiantina').addEventListener('click', () => {
  const c = cose.find(x => x.id === casa);
  document.getElementById('mBorgo').value = borgo.nome || '';
  capAMano = !!borgo.nome;
  document.getElementById('mCap').value = borgo.nome ? (borgo.cap || capDaNome(borgo.nome)) : '';
  document.getElementById('mErr').hidden = true;
  document.getElementById('moduloRes').hidden = false;
});
document.getElementById('bResNo').addEventListener('click', () => { document.getElementById('moduloRes').hidden = true; });
/* il CAP segue il nome del villaggio, finché non lo scrivi tu a mano */
let capAMano = false;
document.getElementById('mCap').addEventListener('input', () => { capAMano = true; });
document.getElementById('mBorgo').addEventListener('input', function(){
  if(!capAMano) document.getElementById('mCap').value = capDaNome(this.value);
});
document.getElementById('bPiantNo').addEventListener('click', () => { document.getElementById('pannelloPiantina').hidden = true; });
document.getElementById('bResOk').addEventListener('click', () => {
  const res = document.getElementById('mRes').value.trim();
  const bg  = document.getElementById('mBorgo').value.trim();
  const err = document.getElementById('mErr');
  if(!res || !bg){ err.textContent = vt('m.errore'); err.hidden = false; return; }
  borgo.nome = bg;
  borgo.cap = document.getElementById('mCap').value.trim() || capDaNome(bg);
  dipingiCartello(); salva();
  const c = cose.find(x => x.id === casa);
  const dati = { res:res, casato:document.getElementById('mCasato').value.trim() || '—',
    borgo:bg, cap:borgo.cap, uso: vt(document.getElementById('mUso').value),
    alloggio: c ? NOMI[c.tipo] : 'Alloggio',
    data: new Date().toLocaleDateString(LINGUA === 'pnb' ? 'pa' : LINGUA, { day:'2-digit', month:'long', year:'numeric' }) };
  document.getElementById('moduloRes').hidden = true;
  document.getElementById('fogli').innerHTML = piantina(dati);
  document.getElementById('pannelloPiantina').hidden = false;
  deposita(dati);
});

/* ——— tavolozza ——— */
function spentiBottoni(){
  document.querySelectorAll('.pz').forEach(x => x.setAttribute('aria-pressed','false'));
  scelto = null; attrezzo = null; segno.visible = false;
}
function mostraTabs(lista){
  document.querySelectorAll('#tabs button').forEach(b =>
    b.hidden = lista.indexOf(b.getAttribute('data-g')) < 0);
}
function mostraGruppo(g){
  document.querySelectorAll('#tabs button').forEach(b =>
    b.setAttribute('aria-pressed', String(b.getAttribute('data-g') === g)));
  document.querySelectorAll('.grp').forEach(d => d.hidden = d.getAttribute('data-g') !== g);
}
function costruisciTavolozza(){
  const tabs = document.getElementById('tabs'), tav = document.getElementById('tavolozza');
  Object.keys(GRUPPI).forEach(g => {
    const b = document.createElement('button'); b.textContent = ETICH[g];
    b.setAttribute('data-g', g); b.setAttribute('aria-pressed', String(g === 'case')); tabs.appendChild(b);
    const box = document.createElement('div'); box.className = 'grp'; box.setAttribute('data-g', g);
    box.hidden = g !== 'case';
    GRUPPI[g].forEach(k => {
      const p = document.createElement('button'); p.className = 'pz';
      p.setAttribute('data-p', k); p.setAttribute('aria-pressed','false'); p.textContent = NOMI[k];
      box.appendChild(p);
    });
    tav.appendChild(box);
  });
  tabs.addEventListener('click', e => { const b = e.target.closest('button'); if(b) mostraGruppo(b.getAttribute('data-g')); });
  tav.addEventListener('click', e => {
    const b = e.target.closest('.pz'); if(!b) return;
    const era = b.getAttribute('aria-pressed') === 'true';
    spentiBottoni();
    if(!era){
      b.setAttribute('aria-pressed','true');
      const k = b.getAttribute('data-p');
      if(k[0] === '@'){ attrezzo = k.slice(1); }
      else if(k[0] === '#'){ attrezzo = k === '#spazza' ? 'spazza' : 'pav:' + k.slice(1); }
      else scelto = k;
    }
    aiuto.textContent =
      attrezzo === 'muro'   ? vt('a.muro') :
      attrezzo === 'porta'  ? vt('a.porta') :
      attrezzo === 'togli'  ? vt('a.togli') :
      attrezzo === 'spazza' ? vt('a.spazza') :
      attrezzo              ? vt('a.pav') :
      scelto ? (modo === 'dentro' ? vt('a.posapav') : vt('a.posaprato'))
             : vt('a.tocca');
  });
  mostraTabs(DI_FUORI);
}


/* ——— misura e giro ——— */
function misura(){
  const r = scenaEl.getBoundingClientRect();
  ren.setSize(r.width, r.height, false);
  cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix();
}
addEventListener('resize', () => {
  misura();
  if(!vista.toccata){ vista.dist = modo === 'dentro' && stanza ? inquadra(stanza.L, stanza.P) : inquadra(26, 20); }
  piazzaCam();
});
let t0 = 0;
function giro(t){
  requestAnimationFrame(giro);
  const dt = (t - t0) / 1000; t0 = t;
  fuori.children.forEach(o => { if(o.userData && o.userData.tipo === 'mulino'){
    const p = o.children.find(x => x.name === 'pale'); if(p) p.rotation.z += dt * 0.6; } });
  if(mulini && modo === 'fuori') sporco = true;
  if(modoCam === 'cammina'){
    if(uomo.avanti || uomo.lato){
      const p = PASSO * Math.min(0.05, dt);
      const sa = Math.sin(uomo.ang), ca = Math.cos(uomo.ang);
      spostaUomo((sa * uomo.avanti + ca * uomo.lato) * p,
                 (ca * uomo.avanti - sa * uomo.lato) * p);
      piazzaCam();
    }
  } else if(muraGiu()) sporco = true;
  if(!sporco) return;
  sporco = false;
  ren.render(scena, cam);
}

/* ——— via ——— */
function spegniLaMatita(){      // chi guarda e basta non vede gli attrezzi
  document.getElementById('barra').hidden = true;
  document.getElementById('azioni').style.display = 'none';
  ['bNome','bPiantina','bAnnulla'].forEach(function(k){ var b = document.getElementById(k); if(b) b.hidden = true; });
  aiuto.textContent = vt('a.visita');
}
function prepara(riga){
  villaggioId = riga.id;
  borgo.nome = riga.nome || '';
  borgo.cap = riga.cap || capDaNome(borgo.nome);
  regnoKey = riga.regno_key || regnoKey;
  rimetti(riga.dati);
  var nuovo = !cose.length;
  if(nuovo) semina();
  dipingiCartello();
  misura();
  if(!vista.pronta){ vista.dist = inquadra(26, 20); vista.pronta = 1; }
  caricato = true;
  rifai(); piazzaCam(); riapriStatue();
  if(nuovo && posso) mandaSu();   // un villaggio appena fondato va scritto subito
  var c = document.getElementById('carico'); if(c) c.remove();
  requestAnimationFrame(giro);
  caricaOpere();
}
function semina(){
  [['casetta',-7,2],['casetta',6,5],['castello',0,-4],['torre',9,-3],['cappella',-9,-5],
   ['mulino',13,4],['pozzo',0,3],['fontana',4,7],['albero',-12,1],['albero',11,-8],['pino',-4,9],
   ['pino',14,-1],['cespuglio',-3,5],['roccia',8,10],['stendardo',-3,-2],['lampione',3,2]]
  .forEach(function(x){ cose.push({ id:'o'+(nid++), tipo:x[0], x:x[1], z:x[2], s:1, r:Math.random()*6, dove:'fuori' }); });
}
function nonCeLa(t){
  var c = document.getElementById('carico');
  if(c) c.innerHTML = '<div style="text-align:center;max-width:420px;padding:20px">' + t + '</div>';
}
/* La sessione arriva con comodo. Se decidessi subito quale villaggio aprire,
   chi è appena entrato finirebbe sul villaggio di un altro: quindi do alla
   sessione qualche istante per farsi viva, poi scelgo. */
function aspettaSessione(){
  return new Promise(function(ris){
    var giri = 0;
    (function guarda(){
      var sess = V.sessione && V.sessione();
      if((sess && sess.user) || ++giri > 16) return ris(sess);
      setTimeout(guarda, 250);
    })();
  });
}
function avvia(){
  rifaiParole(); costruisciTavolozza(); traduciPagina();
  if(!V.url){ nonCeLa(vt('e.motore')); return; }
  aspettaSessione().then(scegliVillaggio);
}
function scegliVillaggio(sess){
  var mio = sess && sess.user && sess.user.id;
  var dove = villaggioId ? 'villaggi?select=*&id=eq.' + encodeURIComponent(villaggioId)
           : regnoKey   ? 'villaggi?select=*&regno_key=eq.' + encodeURIComponent(regnoKey) + '&order=aggiornato.desc&limit=1'
           : mio        ? 'villaggi?select=*&proprietario=eq.' + mio + '&order=aggiornato.desc&limit=1'
                        : 'villaggi?select=*&order=aggiornato.desc&limit=1';
  rest(dove).then(function(r){ return r.ok ? r.json() : []; }).then(function(righe){
    if(righe && righe.length) return righe[0];
    if(!mio) return null;
    return rest('villaggi', { method:'POST', headers:{ 'Prefer':'return=representation' },
      body: JSON.stringify({ proprietario: mio, regno_key: regnoKey || null, nome:'', cap:'' })
    }).then(function(r){ return r.ok ? r.json().then(function(a){ return a[0]; }) : null; });
  }).then(function(riga){
    if(!riga){
      nonCeLa(vt('e.nessuno'));
      return;
    }
    return rest('rpc/lux_puo_villaggio', { method:'POST', body: JSON.stringify({ v_id: riga.id }) })
      .then(function(r){ return r.ok ? r.json() : false; })
      .then(function(ok){ posso = !!ok; prepara(riga); if(!posso) spegniLaMatita(); });
  }).catch(function(){ nonCeLa(vt('e.raggiungere')); });
}

/* le opere vere del regno, da appendere ai quadri */
function caricaOpere(){
  if(!regnoKey) return;
  rest('rpc/lux_home_realm_works', { method:'POST', body: JSON.stringify({ p_max: 40 }) })
    .then(function(r){ return r.ok ? r.json() : []; })
    .then(function(righe){
      var mie = (righe || []).filter(function(w){ return w.realm_key === regnoKey; }).slice(0, 12);
      if(!mie.length) return;
      OPERE.length = 0;
      mie.forEach(function(w){
        OPERE.push({ n: w.id, t: w.title || 'Senza titolo',
          img: w.cover ? (V.url + '/storage/v1/object/public/realm-files/' + w.cover) : '',
          url: 'regno.html?r=' + encodeURIComponent(w.realm_key) + '#w-' + w.id });
      });
    }).catch(function(){});
}

/* Il motore del sito e questo file partono insieme e non si aspettano: se il ponte
   è già acceso parto subito, se no resto in ascolto E guardo ogni tanto, perché il
   segnale può essere passato un istante prima che fossi pronto ad ascoltarlo. */
let partito = false;
function quandoPronto(){
  if(partito || !window.LUX_V || !window.LUX_V.url) return false;
  partito = true;
  Object.assign(V, window.LUX_V);
  avvia();
  return true;
}
if(!quandoPronto()){
  document.addEventListener('lux-villaggio-pronto', quandoPronto, { once:true });
  let tentativi = 0;
  const aspetta = setInterval(function(){
    if(quandoPronto() || ++tentativi > 60){
      clearInterval(aspetta);
      if(!partito) nonCeLa(vt('e.motore'));
    }
  }, 250);
}


