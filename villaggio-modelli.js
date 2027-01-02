/* I modellini del villaggio: geometria costruita a mano, niente file esterni.
   Stile: facce piatte, colori della mappa di Lux, tutto poggiato a terra (y = 0). */
import * as T from 'three';

export const C = {
  muro:0xe6d7bb, muro2:0xd6c4a2, tetto:0x8c3f3a, tetto2:0x6f302c, legno:0x7a5334,
  legno2:0x5d3f27, pietra:0xb9a98c, pietra2:0x9b9488, oro:0xc9a24d, vetro:0xf3d98a,
  foglia:0x6f9455, foglia2:0x86ab68, acqua:0x6f9ec4, terra:0xcdbd94, erba:0x8da86a,
  panno:0xc6533f, panno2:0xe0849c, buio:0x3a2a1d
};

const mat = {};
export function M(col, opt){
  var k = col + '|' + (opt || '');
  if(!mat[k]) mat[k] = new T.MeshLambertMaterial({ color: col, flatShading: opt === 'piatto' });
  return mat[k];
}
function box(w,h,d,col,x,y,z,piatto){
  var m = new T.Mesh(new T.BoxGeometry(w,h,d), M(col,piatto));
  m.position.set(x||0, y||0, z||0); m.castShadow = true; m.receiveShadow = true; return m;
}
function cil(rt,rb,h,seg,col,x,y,z,piatto){
  var m = new T.Mesh(new T.CylinderGeometry(rt,rb,h,seg), M(col,piatto));
  m.position.set(x||0, y||0, z||0); m.castShadow = true; m.receiveShadow = true; return m;
}
function sfera(r,col,x,y,z){
  var m = new T.Mesh(new T.IcosahedronGeometry(r,1), M(col,'piatto'));
  m.position.set(x||0,y||0,z||0); m.castShadow = true; m.receiveShadow = true; return m;
}
/* un tetto a due falde: prisma triangolare */
function falde(w,h,d,col){
  var s = new T.Shape();
  s.moveTo(-w/2,0); s.lineTo(w/2,0); s.lineTo(0,h); s.lineTo(-w/2,0);
  var g = new T.ExtrudeGeometry(s, { depth:d, bevelEnabled:false });
  g.translate(0,0,-d/2); g.rotateY(0);
  var m = new T.Mesh(g, M(col,'piatto')); m.castShadow = true; m.receiveShadow = true; return m;
}
function piram(r,h,seg,col,x,y,z){
  var m = new T.Mesh(new T.ConeGeometry(r,h,seg), M(col,'piatto'));
  m.position.set(x||0,y||0,z||0); m.castShadow = true; m.receiveShadow = true; return m;
}

/* ————— CASE (con stanza dentro) ————— */
function casaBase(L, P, H, tetH, col){
  var g = new T.Group();
  var mura = new T.Group(); mura.name = 'mura';
  var sp = 0.18;
  mura.add(box(L, H, sp, col, 0, H/2, -P/2));          // dietro
  mura.add(box(L, H, sp, col, 0, H/2,  P/2));          // davanti
  mura.add(box(sp, H, P, col, -L/2, H/2, 0));
  mura.add(box(sp, H, P, col,  L/2, H/2, 0));
  g.add(mura);
  var pav = new T.Mesh(new T.BoxGeometry(L, 0.12, P), M(C.legno2));
  pav.position.y = 0.06; pav.receiveShadow = true; pav.name = 'pavimento'; g.add(pav);
  var t = falde(L + 0.5, tetH, P + 0.5, C.tetto);
  t.position.y = H; t.rotation.y = 0; t.name = 'tetto';
  var tg = new T.Group(); tg.name = 'tetto'; tg.add(t); g.add(tg);
  // porta e finestre, sulla parete davanti
  var porta = box(0.9, 1.6, 0.08, C.legno, 0, 0.8, P/2 + 0.04); g.add(porta);
  [-L/4 - 0.3, L/4 + 0.3].forEach(function(x){
    g.add(box(0.7, 0.7, 0.07, C.vetro, x, H*0.62, P/2 + 0.04));
  });
  g.userData.dentro = { L:L, P:P, H:H };
  return g;
}
export function casetta(){
  var g = casaBase(3.6, 3.0, 2.2, 1.3, C.muro);
  g.add(box(0.5, 1.0, 0.5, C.muro2, 1.1, 2.7, -0.7));
  return g;
}
export function casona(){
  var g = casaBase(5.2, 4.2, 2.7, 1.7, C.muro);
  g.add(box(0.6, 1.2, 0.6, C.muro2, 1.7, 3.3, -1.0));
  return g;
}
export function torre(){
  var g = new T.Group();
  var mura = new T.Group(); mura.name = 'mura';
  var c = cil(1.5, 1.6, 5.0, 12, C.muro, 0, 2.5, 0, 'piatto'); mura.add(c);
  g.add(mura);
  var pav = new T.Mesh(new T.CylinderGeometry(1.45,1.45,0.12,12), M(C.legno2));
  pav.position.y = 0.06; pav.receiveShadow = true; pav.name='pavimento'; g.add(pav);
  var tg = new T.Group(); tg.name = 'tetto';
  tg.add(piram(2.0, 1.8, 12, C.tetto, 0, 5.9, 0));
  g.add(tg);
  g.add(box(0.8, 1.5, 0.12, C.legno, 0, 0.75, 1.55));
  [1.8, 3.4].forEach(function(y){ g.add(box(0.5,0.7,0.1,C.vetro, 0, y, 1.55)); });
  var ast = cil(0.05,0.05,1.2,6,C.legno2,0,7.4,0); g.add(ast);
  var ban = box(0.8,0.5,0.04,C.tetto,0.4,7.6,0); g.add(ban);
  g.userData.dentro = { L:2.6, P:2.6, H:5.0, tondo:1 };
  return g;
}
export function castello(){
  var g = new T.Group();
  var mura = new T.Group(); mura.name = 'mura';
  var L = 6.0, P = 4.4, H = 3.2, sp = 0.26;
  mura.add(box(L,H,sp,C.muro,0,H/2,-P/2)); mura.add(box(L,H,sp,C.muro,0,H/2,P/2));
  mura.add(box(sp,H,P,C.muro,-L/2,H/2,0)); mura.add(box(sp,H,P,C.muro,L/2,H/2,0));
  g.add(mura);
  var pav = new T.Mesh(new T.BoxGeometry(L,0.12,P), M(C.pietra)); pav.position.y=0.06;
  pav.receiveShadow=true; pav.name='pavimento'; g.add(pav);
  var tg = new T.Group(); tg.name = 'tetto';
  // merlature
  for(var i = -3; i <= 3; i++){
    tg.add(box(0.55,0.5,0.3,C.muro2, i*0.85, H+0.25, -P/2));
    tg.add(box(0.55,0.5,0.3,C.muro2, i*0.85, H+0.25,  P/2));
  }
  // torri d'angolo
  [[-L/2,-P/2],[L/2,-P/2],[-L/2,P/2],[L/2,P/2]].forEach(function(p){
    tg.add(cil(0.85,0.9,4.4,10,C.muro,p[0],2.2,p[1],'piatto'));
    tg.add(piram(1.2,1.4,10,C.tetto,p[0],5.1,p[1]));
  });
  g.add(tg);
  g.add(box(1.3,2.2,0.12,C.legno,0,1.1,P/2+0.06));
  [-1.8,1.8].forEach(function(x){ g.add(box(0.6,0.8,0.1,C.vetro,x,2.1,P/2+0.06)); });
  g.userData.dentro = { L:L, P:P, H:H };
  return g;
}
export function cappella(){
  var g = casaBase(3.0, 4.4, 2.6, 2.0, C.muro);
  var cr = new T.Group();
  cr.add(box(0.12,1.0,0.12,C.oro,0,5.1,0)); cr.add(box(0.6,0.12,0.12,C.oro,0,5.3,0));
  g.add(cr);
  return g;
}
export function mulino(){
  var g = new T.Group();
  var mura = new T.Group(); mura.name='mura';
  mura.add(cil(1.3,1.8,3.6,10,C.muro,0,1.8,0,'piatto')); g.add(mura);
  var pav = new T.Mesh(new T.CylinderGeometry(1.7,1.7,0.12,10), M(C.legno2));
  pav.position.y=0.06; pav.receiveShadow=true; pav.name='pavimento'; g.add(pav);
  var tg = new T.Group(); tg.name='tetto'; tg.add(piram(1.7,1.4,10,C.tetto,0,4.3,0)); g.add(tg);
  var pale = new T.Group(); pale.name='pale';
  for(var i=0;i<4;i++){
    var b = box(0.22,2.1,0.07,C.legno,0,1.05,0);
    var w = new T.Group(); w.add(b); w.rotation.z = i * Math.PI/2; pale.add(w);
  }
  pale.position.set(0,3.9,1.45); g.add(pale);
  g.add(box(0.9,1.6,0.1,C.legno,0,0.8,1.55));
  g.userData.dentro = { L:2.8, P:2.8, H:3.6, tondo:1 };
  return g;
}

/* ————— FUORI, senza interno ————— */
export function albero(){
  var g = new T.Group();
  g.add(cil(0.16,0.22,1.5,7,C.legno,0,0.75,0));
  g.add(sfera(1.15,C.foglia,0,2.3,0));
  g.add(sfera(0.72,C.foglia2,-0.5,2.9,0.3));
  return g;
}
export function pino(){
  var g = new T.Group();
  g.add(cil(0.14,0.2,1.1,6,C.legno,0,0.55,0));
  g.add(piram(1.15,1.7,7,C.foglia,0,1.8,0));
  g.add(piram(0.9,1.4,7,C.foglia2,0,2.7,0));
  g.add(piram(0.6,1.0,7,C.foglia,0,3.5,0));
  return g;
}
export function cespuglio(){
  var g = new T.Group();
  g.add(sfera(0.5,C.foglia,0,0.42,0)); g.add(sfera(0.38,C.foglia2,0.45,0.32,0.15));
  g.add(sfera(0.34,C.foglia,-0.4,0.3,-0.1));
  return g;
}
export function roccia(){
  var g = new T.Group();
  var r = sfera(0.75,C.pietra2,0,0.45,0); r.scale.set(1,0.75,1.15); g.add(r);
  var r2 = sfera(0.38,C.pietra,0.6,0.26,0.3); r2.scale.set(1,0.8,1); g.add(r2);
  return g;
}
export function pozzo(){
  var g = new T.Group();
  g.add(cil(0.85,0.9,0.9,10,C.pietra,0,0.45,0,'piatto'));
  var acq = new T.Mesh(new T.CylinderGeometry(0.72,0.72,0.06,10), M(C.acqua));
  acq.position.y = 0.88; g.add(acq);
  g.add(box(0.12,1.5,0.12,C.legno,-0.75,1.6,0)); g.add(box(0.12,1.5,0.12,C.legno,0.75,1.6,0));
  g.add(falde(2.1,0.7,1.2,C.tetto).translateY(2.35));
  return g;
}
export function fontana(){
  var g = new T.Group();
  g.add(cil(1.5,1.6,0.5,14,C.pietra,0,0.25,0,'piatto'));
  var a = new T.Mesh(new T.CylinderGeometry(1.32,1.32,0.08,14), M(C.acqua)); a.position.y=0.48; g.add(a);
  g.add(cil(0.2,0.26,1.1,8,C.pietra,0,1.0,0));
  g.add(cil(0.7,0.7,0.12,12,C.pietra,0,1.6,0));
  g.add(sfera(0.22,C.acqua,0,1.9,0));
  return g;
}
export function staccionata(){
  var g = new T.Group();
  for(var i=-2;i<=2;i++) g.add(box(0.12,0.9,0.12,C.legno,i*0.8,0.45,0));
  g.add(box(4.2,0.1,0.07,C.legno,0,0.72,0)); g.add(box(4.2,0.1,0.07,C.legno,0,0.42,0));
  return g;
}
export function lampione(){
  var g = new T.Group();
  g.add(cil(0.09,0.14,2.4,6,C.legno2,0,1.2,0));
  g.add(box(0.42,0.5,0.42,C.buio,0,2.6,0));
  var l = new T.Mesh(new T.BoxGeometry(0.3,0.34,0.3), new T.MeshBasicMaterial({color:0xffd97a}));
  l.position.y = 2.6; g.add(l);
  return g;
}
export function stendardo(){
  var g = new T.Group();
  g.add(cil(0.07,0.09,3.2,6,C.legno2,0,1.6,0));
  var b = box(1.1,0.75,0.05,C.tetto,0.58,2.7,0); g.add(b);
  g.add(sfera(0.12,C.oro,0,3.3,0));
  return g;
}

/* ————— MOBILI (dentro casa) ————— */
export function camino(){
  var g = new T.Group();
  g.add(box(1.8,2.4,0.6,C.pietra,0,1.2,0,'piatto'));
  g.add(box(1.0,0.9,0.66,C.buio,0,0.45,0.02));
  var f = new T.Mesh(new T.ConeGeometry(0.35,0.6,6), new T.MeshBasicMaterial({color:0xff9a3c}));
  f.position.set(0,0.4,0.08); g.add(f);
  g.add(box(2.0,0.14,0.8,C.legno,0,1.6,0.06));
  return g;
}
export function tappeto(){
  var m = new T.Mesh(new T.BoxGeometry(2.2,0.04,1.5), M(C.panno2));
  m.position.y = 0.09; m.receiveShadow = true;
  var g = new T.Group(); g.add(m); return g;
}
export function bauleM(){
  var g = new T.Group();
  g.add(box(1.0,0.5,0.6,C.legno,0,0.32,0));
  g.add(box(1.04,0.12,0.64,C.legno2,0,0.62,0));
  g.add(box(0.14,0.18,0.06,C.oro,0,0.5,0.32));
  return g;
}
export function pianta(){
  var g = new T.Group();
  g.add(cil(0.26,0.2,0.4,8,C.panno,0,0.27,0));
  g.add(sfera(0.42,C.foglia,0,0.85,0));
  g.add(sfera(0.26,C.foglia2,0.2,1.1,0.1));
  return g;
}
export function lampadaM(){
  var g = new T.Group();
  g.add(cil(0.05,0.18,1.4,8,C.legno2,0,0.7,0));
  g.add(cil(0.34,0.22,0.4,10,C.vetro,0,1.55,0));
  return g;
}
export function quadro(){
  var g = new T.Group();
  g.add(box(0.9,0.7,0.08,C.oro,0,1.6,0));
  g.add(box(0.76,0.56,0.1,C.panno2,0,1.6,0.01));
  return g;
}


/* ————— CUCINA ————— */
export function lavello(){
  var g = new T.Group();
  g.add(box(1.2,0.88,0.66,C.legno,0,0.44,0));
  g.add(box(1.24,0.09,0.7,C.pietra,0,0.92,0));
  g.add(box(0.66,0.1,0.44,0x8fa3b3,0,0.93,0));
  g.add(cil(0.04,0.04,0.38,6,C.pietra,0,1.14,-0.22));
  g.add(box(0.28,0.05,0.05,C.pietra,0.0,1.32,-0.12));
  return g;
}
export function tavolino(){
  var g = new T.Group();
  g.add(box(0.95,0.1,0.62,C.legno,0,0.42,0));
  [[-0.4,-0.24],[0.4,-0.24],[-0.4,0.24],[0.4,0.24]].forEach(function(p){
    g.add(box(0.09,0.4,0.09,C.legno2,p[0],0.2,p[1]));
  });
  return g;
}
/* ————— BAGNO ————— */
export function specchiera(){
  var g = new T.Group();
  g.add(box(0.8,1.0,0.07,C.oro,0,1.5,0));
  g.add(box(0.66,0.86,0.09,0xd7e4ec,0,1.5,0.01));
  return g;
}


/* ————— QUELLO CHE DIAMO NOI: mensole, piedistalli, corrente e luce ————— */
export function mensola(){
  var g = new T.Group();
  g.add(box(1.6,0.09,0.34,C.legno,0,1.55,0));
  g.add(box(0.1,0.34,0.3,C.legno2,-0.68,1.38,0)); g.add(box(0.1,0.34,0.3,C.legno2,0.68,1.38,0));
  g.add(box(1.6,0.09,0.34,C.legno,0,1.05,0));
  g.add(box(0.1,0.34,0.3,C.legno2,-0.68,0.88,0)); g.add(box(0.1,0.34,0.3,C.legno2,0.68,0.88,0));
  return g;
}
export function piedistallo(){
  var g = new T.Group();
  g.add(box(0.95,0.14,0.95,C.pietra,0,0.07,0,'piatto'));
  g.add(box(0.7,0.95,0.7,C.pietra,0,0.62,0,'piatto'));
  g.add(box(0.95,0.14,0.95,C.pietra,0,1.16,0,'piatto'));
  g.userData.appoggio = 1.23;   // qui sopra si posa la statua
  return g;
}
export function faretto(){
  var g = new T.Group();
  g.add(box(0.12,0.12,0.5,C.buio,0,2.5,0));
  g.add(cil(0.17,0.22,0.3,10,C.buio,0,2.3,0.2,'piatto'));
  var l = new T.Mesh(new T.CircleGeometry(0.16,10), new T.MeshBasicMaterial({color:0xfff0c4}));
  l.position.set(0,2.18,0.2); l.rotation.x = -Math.PI/2; g.add(l);
  g.userData.luce = { y:2.1, col:0xffe6b0, forza:1.1, raggio:7 };
  return g;
}
export function lampadario(){
  /* appeso alto: in una stanza in cui si cammina, a 1,7 m ci si sbatteva la testa */
  var g = new T.Group();
  g.add(cil(0.03,0.03,0.5,6,C.legno2,0,2.45,0));
  g.add(cil(0.55,0.42,0.12,12,C.legno,0,2.18,0,'piatto'));
  for(var i=0;i<4;i++){
    var a = i*Math.PI/2;
    g.add(cil(0.07,0.09,0.24,8,C.vetro,Math.cos(a)*0.42,2.04,Math.sin(a)*0.42));
  }
  var b = new T.Mesh(new T.IcosahedronGeometry(0.16,0), new T.MeshBasicMaterial({color:0xffe6b0}));
  b.position.y = 2.06; g.add(b);
  g.userData.luce = { y:2.1, col:0xffdfa8, forza:1.3, raggio:9 };
  return g;
}
export function candelabro(){
  var g = new T.Group();
  g.add(cil(0.22,0.3,0.1,10,C.oro,0,0.05,0));
  g.add(cil(0.06,0.06,1.0,8,C.oro,0,0.55,0));
  for(var i=-1;i<=1;i++){
    var x = i*0.3, y = 1.05 + (i===0?0.18:0);
    g.add(cil(0.05,0.05,0.26,7,0xf0e6cf,x,y+0.13,0));
    var f = new T.Mesh(new T.ConeGeometry(0.05,0.14,6), new T.MeshBasicMaterial({color:0xffb347}));
    f.position.set(x,y+0.33,0); g.add(f);
  }
  g.userData.luce = { y:1.3, col:0xffc77a, forza:0.8, raggio:6 };
  return g;
}
/* il quadro: la cornice è nostra, dentro ci va l'opera */
export function quadroOpera(){
  var g = new T.Group();
  g.add(box(1.25,1.0,0.09,C.oro,0,1.6,0));
  var tela = new T.Mesh(new T.PlaneGeometry(1.05,0.8), new T.MeshLambertMaterial({ color:0x2a1f1a }));
  tela.position.set(0,1.6,0.05); tela.name = 'tela'; g.add(tela);
  g.userData.opera = 1;
  return g;
}
/* la statua: il piedistallo lo diamo noi, il marmo lo porta l'utente */
export function statua(){
  var g = new T.Group();
  var p = piedistallo(); g.add(p);
  var seg = new T.Mesh(new T.IcosahedronGeometry(0.34,0),
    new T.MeshLambertMaterial({ color:0xb9b2a6, flatShading:true, transparent:true, opacity:.5 }));
  seg.position.y = 1.6; seg.name = 'vuoto'; g.add(seg);
  g.userData.statua = 1; g.userData.appoggio = 1.23;
  return g;
}


/* ————— CATALOGO MATERIALI (Master Asset Catalogue, collezioni 01 e 13) —————
   Le 60 tinte di base del catalogo, con i nomi del catalogo. Le tinte storiche
   del villaggio restano in C: qui non si tocca nulla di quello che c'era. */
export const MAT = {
  ash:0xD4B17C, bark:0x72513B, beech:0xC79A71, birch:0xE6C59A, birchBark:0xE8DED0,
  blue:0x536B91, book:0x796245, brass:0xB58C42, brick:0xA6543F, bronze:0x936B38,
  canvas:0xD9C7A2, cedar:0xAC6A4D, ceramic:0xEDE2D0, cherry:0xA85D38, chestnut:0xA8723E,
  cream:0xE7D9BA, ebony:0x302823, ember:0xFF9F37, fir:0xB77D50, glass:0xA9C6CA,
  gold:0xC9A14E, granite:0x85827F, grass:0x779147, green:0x697A49, grey:0xA6A6A1,
  iron:0x363B3E, larch:0xBC8346, leafAutumn:0xC85B32, leafDark:0x365442, leafGreen:0x6B903B,
  leafLime:0xA4B853, leafOlive:0x87987A, leatherBlack:0x35332E, leatherGreen:0x43543B,
  leatherRuby:0x6E292E, limestone:0xBFAE91, mahogany:0x79503B, maple:0xE3C399,
  marbleBlack:0x393A3E, marbleWhite:0xEDE6DA, oak:0x9F7344, obsidian:0x262334,
  pine:0xDBA962, pink:0xDFA1B8, plaster:0xE3D7C0, purple:0x7052A0, ruby:0x842C39,
  sandstone:0xCA9D65, silver:0xB8BEC4, slate:0x515866, soil:0x98734D, spruce:0xE3BC83,
  steel:0x777F85, straw:0xCBB16A, teak:0x9F6635, terracotta:0xA8513E, walnut:0x694633,
  water:0x69A6B0, wool:0xB6A17B
};

/* ————— COLLEZIONE 14 · ALBERI E VEGETAZIONE —————
   Le misure sono quelle del catalogo in metri, portate alla scala del villaggio:
   qui fuori le case sono stilizzate a circa 0,72 del vero, e gli alberi seguono
   la stessa scala perche' i rapporti restino giusti. Dentro casa invece si resta
   in metri veri (muri 2,60 m). Ogni funzione porta il suo codice TV. */
const S = 0.72;

/* ————— strumenti per gli alberi del catalogo —————
   Le tavole mostrano chiome fatte di tanti ciuffi a facce nette in due o tre toni,
   non palle lisce, e tronchi che si aprono in rami ben visibili. Questi tre
   attrezzi servono a tutti gli alberi e tengono bassi i triangoli: ogni ciuffo
   e' un icosaedro senza suddivisioni, 20 triangoli. */
function blocco(r, col, x, y, z, sx, sy, sz){
  var m = new T.Mesh(new T.IcosahedronGeometry(r, 0), M(col, 'piatto'));
  m.position.set(x, y, z);
  m.scale.set(sx || 1, sy || 1, sz || 1);
  m.rotation.set(x * 1.7 + 0.4, y * 1.3, z * 1.9);   // ogni ciuffo girato diverso
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
/* n ciuffi sparsi dentro un ellissoide: la chioma gonfia delle tavole */
function chioma(g, n, cx, cy, cz, rx, ry, rz, rag, toni, schiac){
  for(var i = 0; i < n; i++){
    var t = (i + 0.5) / n, yy = 1 - 2 * t;
    var rr = Math.sqrt(Math.max(0, 1 - yy * yy));
    var a = i * 2.39996;                              // angolo aureo: si distribuiscono da soli
    var r = rag * (0.74 + ((i * 37) % 13) / 26);
    g.add(blocco(r, toni[i % toni.length],
      cx + Math.cos(a) * rr * rx, cy + yy * ry, cz + Math.sin(a) * rr * rz,
      1, schiac === undefined ? 0.92 : schiac, 1));
  }
}
/* tronco conico che si apre in rami visibili */
function tronco(g, h, rb, rt, col, nr, apert, yr){
  g.add(cil(rt, rb, h, 7, col, 0, h / 2, 0, 'piatto'));
  for(var i = 0; i < nr; i++){
    var a = (i / nr) * Math.PI * 2 + 0.6, lu = h * 0.62;
    var b = cil(rt * 0.42, rt * 0.85, lu, 5, col,
      Math.cos(a) * lu * 0.24, (yr === undefined ? h * 0.8 : yr) + lu * 0.34, Math.sin(a) * lu * 0.24);
    b.rotation.z = -Math.cos(a) * apert; b.rotation.x = Math.sin(a) * apert;
    g.add(b);
  }
}

/* TV-14-01 · Quercia inglese · 8 × 8 × 9 m — chioma larga e gonfia, tronco grosso che si apre */
export function quercia(){
  var g = new T.Group(), H = 9*S;
  tronco(g, H*0.46, 0.62*S, 0.34*S, MAT.bark, 3, 0.62, H*0.34);
  chioma(g, 14, 0, H*0.72, 0, 2.55*S, 1.05*S, 2.55*S, 1.12*S,
    [MAT.leafGreen, MAT.leafDark, MAT.leafLime, MAT.leafGreen]);
  return g;
}

/* TV-14-02 · Betulla bianca · 4 × 4 × 8 m — fusto bianco coi segni, chioma rada e chiara */
export function betulla(){
  var g = new T.Group(), H = 8*S;
  g.add(cil(0.09*S, 0.17*S, H*0.96, 7, MAT.birchBark, 0, H*0.48, 0, 'piatto'));
  [0.20,0.33,0.46,0.58,0.70].forEach(function(f){
    g.add(box(0.19*S, 0.05*S, 0.19*S, MAT.bark, 0, H*f, 0));
  });
  for(var i=0;i<4;i++){                                 // rametti sottili verso l'alto
    var a = i*1.57 + 0.4, lu = 1.5*S;
    var b = cil(0.03*S, 0.055*S, lu, 4, MAT.birchBark, Math.cos(a)*lu*0.22, H*(0.62+i*0.07), Math.sin(a)*lu*0.22);
    b.rotation.z = -Math.cos(a)*0.5; b.rotation.x = Math.sin(a)*0.5; g.add(b);
  }
  chioma(g, 13, 0, H*0.76, 0, 1.12*S, 0.95*S, 1.12*S, 0.42*S,
    [MAT.leafLime, MAT.leafLime, MAT.leafGreen], 0.85);
  return g;
}

/* TV-14-03 · Pino silvestre · 5 × 5 × 10 m — fusto rossiccio nudo, ombrello piatto in cima */
export function pinosilvestre(){
  var g = new T.Group(), H = 10*S;
  g.add(cil(0.17*S, 0.34*S, H*0.78, 7, MAT.cedar, 0, H*0.39, 0, 'piatto'));
  for(var i=0;i<3;i++){                                 // rami corti, che restano sotto la chioma
    var a = i*2.094 + 0.5, lu = 1.15*S;
    var b = cil(0.07*S, 0.12*S, lu, 5, MAT.cedar, Math.cos(a)*lu*0.34, H*0.76, Math.sin(a)*lu*0.34);
    b.rotation.z = -Math.cos(a)*1.02; b.rotation.x = Math.sin(a)*1.02; g.add(b);
  }
  chioma(g, 13, 0, H*0.86, 0, 1.70*S, 0.34*S, 1.70*S, 0.80*S,
    [MAT.leafDark, MAT.leafGreen, MAT.leafDark], 0.50);
  return g;
}

/* TV-14-04 · Abete rosso · 5 × 5 × 11 m — cono fitto a molti piani */
export function abete(){
  var g = new T.Group(), H = 11*S;
  g.add(cil(0.13*S, 0.26*S, H*0.22, 6, MAT.bark, 0, H*0.11, 0, 'piatto'));
  for(var i=0;i<7;i++){
    var f = i/7;
    g.add(piram((1.95 - f*1.55)*S, (1.85 - f*0.75)*S, 8, i%2 ? MAT.leafDark : MAT.leafGreen, 0, H*(0.20 + f*0.80), 0));
  }
  return g;
}

/* TV-14-05 · Faggio · 7 × 7 × 9 m — chioma tonda e densa, tronco liscio grigio */
export function faggio(){
  var g = new T.Group(), H = 9*S;
  tronco(g, H*0.40, 0.44*S, 0.26*S, MAT.grey, 3, 0.45, H*0.30);
  chioma(g, 15, 0, H*0.70, 0, 2.25*S, 1.45*S, 2.25*S, 1.05*S,
    [MAT.leafGreen, MAT.leafDark, MAT.leafGreen, MAT.leafLime]);
  return g;
}

/* TV-14-06 · Ippocastano · 8 × 8 × 9 m — chioma larga con le candele bianche */
export function ippocastano(){
  var g = new T.Group(), H = 9*S;
  tronco(g, H*0.42, 0.52*S, 0.30*S, MAT.chestnut, 4, 0.66, H*0.32);
  chioma(g, 14, 0, H*0.70, 0, 2.5*S, 1.2*S, 2.5*S, 1.08*S,
    [MAT.leafGreen, MAT.leafDark, MAT.leafGreen]);
  for(var i=0;i<8;i++){
    var a = i*0.785, rr = (1.1 + (i%3)*0.6)*S;
    g.add(cil(0.05*S, 0.17*S, 0.72*S, 5, MAT.cream, Math.cos(a)*rr, H*(0.80 + (i%2)*0.05), Math.sin(a)*rr));
  }
  return g;
}

/* TV-14-07 · Acero · 7 × 7 × 8 m — massa di foglie rosso-arancio */
export function acero(){
  var g = new T.Group(), H = 8*S;
  tronco(g, H*0.40, 0.38*S, 0.22*S, MAT.bark, 3, 0.70, H*0.30);
  chioma(g, 15, 0, H*0.70, 0, 2.3*S, 1.15*S, 2.3*S, 1.0*S,
    [MAT.leafAutumn, MAT.ruby, MAT.leafAutumn, MAT.ember]);
  return g;
}

/* TV-14-08 · Cipresso · 2,4 × 2,4 × 10 m — fiamma stretta e scura */
export function cipresso(){
  var g = new T.Group(), H = 10*S;
  g.add(cil(0.12*S, 0.19*S, H*0.16, 6, MAT.bark, 0, H*0.08, 0, 'piatto'));
  chioma(g, 16, 0, H*0.56, 0, 0.50*S, 2.75*S, 0.50*S, 0.60*S,
    [MAT.leafDark, MAT.leafGreen, MAT.leafDark], 1.0);
  g.add(blocco(0.38*S, MAT.leafDark, 0, H*0.93, 0, 1, 1.5, 1));
  return g;
}

/* TV-14-09 · Olivo · 5 × 5 × 5 m — tronco contorto, chioma argentata bassa e larga */
export function olivo(){
  var g = new T.Group(), H = 5*S;
  var t = cil(0.30*S, 0.50*S, H*0.34, 7, MAT.grey, 0, H*0.17, 0, 'piatto');
  t.rotation.z = 0.14; g.add(t);
  [[-1,0.50],[1,0.34],[0.25,-0.50]].forEach(function(d){
    var b = cil(0.13*S, 0.22*S, H*0.34, 5, MAT.grey, d[0]*0.30*S, H*0.44, d[0]*0.15*S);
    b.rotation.z = -d[0]*d[1]; g.add(b);
  });
  chioma(g, 13, 0, H*0.72, 0, 1.85*S, 0.62*S, 1.85*S, 0.72*S,
    [MAT.leafOlive, MAT.leafOlive, MAT.leafDark, MAT.grey], 0.80);
  return g;
}

/* TV-14-10 · Salice piangente · 8 × 8 × 7 m — cupola e tende di foglie che ricadono */
export function salice(){
  var g = new T.Group(), H = 7*S;
  tronco(g, H*0.38, 0.46*S, 0.26*S, MAT.bark, 2, 0.40, H*0.28);
  chioma(g, 8, 0, H*0.78, 0, 1.95*S, 0.62*S, 1.95*S, 1.02*S,
    [MAT.leafLime, MAT.leafGreen, MAT.leafLime], 0.85);
  for(var i=0;i<12;i++){                                // tende continue che scendono fin quasi a terra
    var a = i*0.5236, rr = (1.35 + (i%3)*0.42)*S;
    for(var k=0;k<4;k++){
      g.add(blocco((0.46 - k*0.055)*S, k%2 ? MAT.leafLime : MAT.leafGreen,
        Math.cos(a)*(rr + k*0.07*S), H*(0.72 - k*0.125), Math.sin(a)*(rr + k*0.07*S), 0.62, 1.35, 0.62));
    }
  }
  return g;
}

/* TV-14-11 · Cedro del Libano · 9 × 9 × 10 m — ripiani orizzontali sovrapposti */
export function cedro(){
  var g = new T.Group(), H = 10*S;
  tronco(g, H*0.46, 0.58*S, 0.34*S, MAT.bark, 3, 1.25, H*0.34);
  [[0.50, 2.9, -0.30],[0.63, 2.7, 0.35],[0.75, 2.1, -0.25],[0.86, 1.4, 0.20]].forEach(function(pi, i){
    chioma(g, 7, pi[2]*S, H*pi[0], -pi[2]*0.6*S, pi[1]*S, 0.16*S, pi[1]*0.8*S, 0.66*S,
      i%2 ? [MAT.leafDark, MAT.leafGreen] : [MAT.leafGreen, MAT.leafDark], 0.45);
  });
  return g;
}

/* TV-14-12 · Melo · 4,8 × 4,8 × 4,8 m — chioma tonda e chiara con le mele rosse */
export function melo(){
  var g = new T.Group(), H = 4.8*S;
  tronco(g, H*0.40, 0.30*S, 0.18*S, MAT.bark, 3, 0.75, H*0.30);
  chioma(g, 13, 0, H*0.70, 0, 1.55*S, 0.95*S, 1.55*S, 0.74*S,
    [MAT.leafGreen, MAT.leafLime, MAT.leafGreen]);
  for(var i=0;i<7;i++){
    var a = i*0.897;
    g.add(blocco(0.14*S, MAT.ruby, Math.cos(a)*1.25*S, H*(0.62 + (i%3)*0.09), Math.sin(a)*1.25*S));
  }
  return g;
}

/* TV-14-13 · Ciliegio in fiore · 5,8 × 5,8 × 5,5 m — nuvola rosa sopra i rami scuri */
export function ciliegio(){
  var g = new T.Group(), H = 5.5*S;
  tronco(g, H*0.38, 0.34*S, 0.20*S, MAT.bark, 4, 0.85, H*0.28);
  chioma(g, 16, 0, H*0.74, 0, 1.95*S, 0.85*S, 1.95*S, 0.80*S,
    [MAT.pink, MAT.pink, MAT.cream, MAT.pink]);
  return g;
}

/* TV-14-14 · Palma · 5 × 5 × 8 m — fusto a scaglie e fronde lunghe che ricadono */
export function palma(){
  var g = new T.Group(), H = 8*S;
  var t = cil(0.17*S, 0.28*S, H*0.84, 7, MAT.bark, 0, H*0.42, 0, 'piatto');
  t.rotation.z = 0.06; g.add(t);
  for(var i=0;i<7;i++) g.add(box(0.46*S, 0.07*S, 0.46*S, MAT.soil, 0, H*(0.14 + i*0.095), 0));
  for(var j=0;j<9;j++){
    var a = (j/9)*Math.PI*2, sn = new T.Group();
    var f1 = box(1.45*S, 0.08*S, 0.80*S, j%2 ? MAT.leafGreen : MAT.leafDark, 0.72*S, 0, 0);
    f1.rotation.z = -0.14; sn.add(f1);
    var f2 = box(1.35*S, 0.07*S, 0.52*S, j%2 ? MAT.leafDark : MAT.leafGreen, 1.95*S, -0.46*S, 0);
    f2.rotation.z = -0.70; sn.add(f2);
    var f3 = box(0.75*S, 0.06*S, 0.30*S, j%2 ? MAT.leafGreen : MAT.leafDark, 2.75*S, -1.25*S, 0);
    f3.rotation.z = -1.02; sn.add(f3);
    sn.position.set(Math.cos(a)*0.22*S, H*0.85, Math.sin(a)*0.22*S);
    sn.rotation.y = -a; g.add(sn);
  }
  g.add(blocco(0.30*S, MAT.leafDark, 0, H*0.87, 0));
  for(var k=0;k<3;k++) g.add(blocco(0.16*S, MAT.straw, Math.cos(k*2.1)*0.42*S, H*0.79, Math.sin(k*2.1)*0.42*S));
  return g;
}

/* TV-14-15 · Tasso · 5 × 5 × 5 m — massa scurissima e fitta con le bacche rosse */
export function tasso(){
  var g = new T.Group(), H = 5*S;
  g.add(cil(0.20*S, 0.34*S, H*0.26, 7, MAT.bark, 0, H*0.13, 0, 'piatto'));
  chioma(g, 17, 0, H*0.62, 0, 1.55*S, 1.35*S, 1.55*S, 0.80*S,
    [MAT.leafDark, MAT.leafDark, MAT.leafGreen]);
  for(var i=0;i<6;i++){
    var a = i*1.047;
    g.add(blocco(0.11*S, MAT.ruby, Math.cos(a)*1.30*S, H*(0.55 + (i%3)*0.10), Math.sin(a)*1.30*S));
  }
  return g;
}

/* TV-14-16 · Magnolia in fiore · 4,8 × 4,8 × 5,2 m — rami aperti, fiori grandi in punta */
export function magnolia(){
  var g = new T.Group(), H = 5.2*S;
  g.add(cil(0.16*S, 0.29*S, H*0.42, 6, MAT.grey, 0, H*0.21, 0, 'piatto'));
  for(var i=0;i<6;i++){
    var a = (i/6)*Math.PI*2 + 0.25, lu = 1.9*S;
    var b = cil(0.055*S, 0.10*S, lu, 5, MAT.grey, Math.cos(a)*lu*0.26, H*0.52 + lu*0.32, Math.sin(a)*lu*0.26);
    b.rotation.z = -Math.cos(a)*0.72; b.rotation.x = Math.sin(a)*0.72; g.add(b);
    var px = Math.cos(a)*1.35*S, pz = Math.sin(a)*1.35*S, py = H*0.86;
    for(var k=0;k<3;k++){                                  // il fiore in punta, a petali
      var aa = a + k*2.1;
      g.add(blocco(0.30*S, k===1 ? MAT.cream : MAT.pink,
        px + Math.cos(aa)*0.20*S, py + (k-1)*0.12*S, pz + Math.sin(aa)*0.20*S, 1.2, 0.7, 1.2));
    }
    if(i%2) g.add(blocco(0.34*S, MAT.leafGreen, Math.cos(a+0.5)*0.85*S, H*0.70, Math.sin(a+0.5)*0.85*S));
  }
  g.add(blocco(0.34*S, MAT.pink, 0, H*0.96, 0, 1.2, 0.8, 1.2));
  return g;
}


/* ————— COLLEZIONE 03 · ARREDO DI CASA —————
   Dentro casa si sta in metri veri (i muri sono alti 2,60 m), quindi le misure
   del catalogo entrano tali e quali, senza la riduzione che si usa fuori.
   Ogni funzione porta il suo codice TV e segue la tavola illustrata. */

function piedi(g, L, P, h, col, sp){                  // quattro piedi uguali
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(q){
    g.add(box(sp, h, sp, col, q[0]*(L/2 - sp/2), h/2, q[1]*(P/2 - sp/2)));
  });
}
function pomello(g, x, y, z){ g.add(box(0.075, 0.075, 0.045, MAT.gold, x, y, z)); }
function lettoBase(g, L, P, hTesta, hPiedi, colLegno, colCoperta){
  var sp = 0.105, hMat = 0.44;
  [[-1,-1,hTesta],[1,-1,hTesta],[-1,1,hPiedi],[1,1,hPiedi]].forEach(function(q){
    g.add(box(sp, q[2], sp, colLegno, q[0]*(L/2-sp/2), q[2]/2, q[1]*(P/2-sp/2)));
    g.add(box(sp*1.35, 0.07, sp*1.35, colLegno, q[0]*(L/2-sp/2), q[2]+0.035, q[1]*(P/2-sp/2)));  // il cappello
  });
  g.add(box(L-0.2, hTesta*0.46, 0.07, colLegno, 0, hTesta*0.66, -(P/2-0.05)));    // testata
  g.add(box(L-0.2, hPiedi*0.40, 0.07, colLegno, 0, hPiedi*0.60,  (P/2-0.05)));    // pediera
  g.add(box(0.07, 0.12, P-0.2, colLegno, -(L/2-0.04), hMat-0.10, 0));             // sponde
  g.add(box(0.07, 0.12, P-0.2, colLegno,  (L/2-0.04), hMat-0.10, 0));
  g.add(box(L-0.16, 0.17, P-0.18, MAT.cream, 0, hMat+0.085, 0));                  // materasso
  g.add(box(L-0.13, 0.13, P*0.46, colCoperta, 0, hMat+0.24, P*0.24));             // la coperta sulla metà bassa
  return hMat;
}

/* TV-03-01 · Letto singolo · 1 × 2 × 0,95 m */
export function lettosingolo(){
  var g = new T.Group(), h = lettoBase(g, 1.0, 2.0, 0.86, 0.44, MAT.walnut, MAT.green);
  g.add(box(0.52, 0.13, 0.30, MAT.cream, 0, h+0.25, -0.72));                      // il guanciale
  return g;
}

/* TV-03-02 · Letto matrimoniale · 1,65 × 2,1 × 1,05 m */
export function letto(){
  var g = new T.Group(), h = lettoBase(g, 1.65, 2.1, 0.96, 0.48, MAT.walnut, MAT.ruby);
  g.add(box(1.34, 0.11, 0.07, MAT.walnut, 0, 0.90, -1.0));                        // l'arco della testata
  [-0.36, 0.36].forEach(function(x){ g.add(box(0.56, 0.14, 0.32, MAT.cream, x, h+0.26, -0.76)); });
  return g;
}

/* TV-03-03 · Letto a castello · 1,1 × 2,1 × 1,85 m */
export function lettocastello(){
  var g = new T.Group(), L = 1.1, P = 2.1, sp = 0.12;
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(q){
    g.add(box(sp, 1.85, sp, MAT.walnut, q[0]*(L/2-sp/2), 0.925, q[1]*(P/2-sp/2)));
    g.add(box(sp*1.3, 0.08, sp*1.3, MAT.walnut, q[0]*(L/2-sp/2), 1.89, q[1]*(P/2-sp/2)));
  });
  [0.42, 1.18].forEach(function(y, i){                                            // i due piani
    g.add(box(L-0.18, 0.10, P-0.16, MAT.walnut, 0, y, 0));
    g.add(box(L-0.16, 0.15, P-0.18, MAT.blue, 0, y+0.12, 0));                     // materasso blu
    g.add(box(0.5, 0.12, 0.28, MAT.cream, 0, y+0.24, -(P/2-0.32)));
    g.add(box(0.06, 0.10, P-0.16, MAT.walnut, -(L/2-0.04), y+0.06, 0));
    if(i) g.add(box(0.06, 0.34, P*0.52, MAT.walnut, (L/2-0.04), y+0.30, -P*0.16)); // parapetto in alto
  });
  for(var r=0;r<5;r++)                                                            // la scaletta
    g.add(box(0.06, 0.05, 0.40, MAT.walnut, L/2+0.07, 0.34 + r*0.22, P/2-0.34));
  [-0.18, 0.18].forEach(function(dz){ g.add(box(0.07, 1.42, 0.07, MAT.walnut, L/2+0.07, 0.71, P/2-0.34+dz)); });
  return g;
}

/* TV-03-04 · Divano · 2,05 × 0,85 × 0,85 m */
export function divano(){
  var g = new T.Group(), L = 2.05, P = 0.85;
  piedi(g, L-0.12, P-0.1, 0.16, MAT.walnut, 0.09);
  g.add(box(L-0.34, 0.20, P-0.08, MAT.green, 0, 0.26, 0.02));                     // seduta
  for(var i=-1;i<=1;i++) g.add(box(0.54, 0.14, P-0.16, MAT.green, i*0.56, 0.43, 0.03)); // tre cuscini
  g.add(box(L-0.34, 0.46, 0.17, MAT.green, 0, 0.60, -(P/2-0.09)));                // schienale
  [-1,1].forEach(function(s){ g.add(box(0.16, 0.42, P, MAT.walnut, s*(L/2-0.08), 0.37, 0)); }); // braccioli di legno
  [-0.62, 0.66].forEach(function(x){ g.add(box(0.34, 0.12, 0.26, MAT.cream, x, 0.56, -0.16)); });
  g.add(box(0.20, 0.26, 0.40, MAT.ruby, -(L/2-0.08), 0.52, 0.06));                // il plaid sul bracciolo
  return g;
}

/* TV-03-05 · Poltrona · 0,85 × 0,85 × 0,95 m */
export function poltrona(){
  var g = new T.Group(), L = 0.85, P = 0.85;
  piedi(g, L-0.12, P-0.1, 0.15, MAT.walnut, 0.085);
  g.add(box(L-0.26, 0.22, P-0.12, MAT.leatherRuby, 0, 0.26, 0.02));
  g.add(box(L-0.30, 0.13, P-0.20, MAT.leatherRuby, 0, 0.43, 0.03));
  g.add(box(L-0.26, 0.56, 0.18, MAT.leatherRuby, 0, 0.66, -(P/2-0.09)));          // schienale alto
  [-1,1].forEach(function(s){
    g.add(box(0.15, 0.34, P-0.06, MAT.leatherRuby, s*(L/2-0.075), 0.38, 0.01));   // braccioli imbottiti
    g.add(box(0.13, 0.30, 0.16, MAT.leatherRuby, s*(L/2-0.075), 0.70, -(P/2-0.10))); // le orecchie
  });
  g.add(box(0.30, 0.12, 0.22, MAT.cream, 0, 0.56, -0.12));
  return g;
}

/* TV-03-06 · Tavolo da pranzo · 1,65 × 0,85 × 0,78 m */
export function tavolo(){
  var g = new T.Group(), L = 1.65, P = 0.85, h = 0.78;
  g.add(box(L, 0.085, P, MAT.oak, 0, h-0.04, 0));                                 // piano spesso
  [-1,1].forEach(function(s){
    g.add(box(0.12, h-0.09, 0.12, MAT.oak, s*(L/2-0.17), (h-0.09)/2, -(P/2-0.14)));
    g.add(box(0.12, h-0.09, 0.12, MAT.oak, s*(L/2-0.17), (h-0.09)/2,  (P/2-0.14)));
    g.add(box(0.10, 0.09, P-0.2, MAT.oak, s*(L/2-0.17), 0.30, 0));                // traversa di testa
  });
  g.add(box(L-0.42, 0.08, 0.10, MAT.oak, 0, 0.26, 0));                            // traversa lunga
  g.add(box(L-0.5, 0.012, 0.34, MAT.cream, 0, h+0.008, 0));                       // la tovaglietta
  g.add(box(L-0.5, 0.014, 0.05, MAT.ruby, 0, 0.792, -0.13));
  g.add(cil(0.09, 0.11, 0.17, 8, MAT.grey, 0, h+0.09, 0));                        // il vaso
  g.add(blocco(0.12, MAT.cream, 0, h+0.22, 0, 1, 0.9, 1));
  [-0.42, 0.42].forEach(function(x){                                              // le due candele
    g.add(cil(0.022, 0.022, 0.20, 5, MAT.cream, x, h+0.11, 0));
    g.add(cil(0.05, 0.06, 0.03, 6, MAT.brass, x, h+0.015, 0));
  });
  return g;
}

/* TV-03-07 · Sedia · 0,48 × 0,52 × 0,95 m */
export function sedia(){
  var g = new T.Group(), L = 0.48, P = 0.52;
  [[-1,-1],[1,-1]].forEach(function(q){ g.add(box(0.055, 0.92, 0.055, MAT.walnut, q[0]*(L/2-0.03), 0.46, -(P/2-0.03))); });
  [[-1,1],[1,1]].forEach(function(q){ g.add(box(0.055, 0.44, 0.055, MAT.walnut, q[0]*(L/2-0.03), 0.22, (P/2-0.03))); });
  g.add(box(L, 0.06, P, MAT.walnut, 0, 0.47, 0));
  g.add(box(L-0.05, 0.05, P-0.05, MAT.green, 0, 0.525, 0));                       // la seduta imbottita
  g.add(box(L, 0.10, 0.06, MAT.walnut, 0, 0.88, -(P/2-0.03)));                    // traversa alta
  g.add(box(L-0.12, 0.07, 0.05, MAT.walnut, 0, 0.66, -(P/2-0.03)));
  [-0.10, 0.10].forEach(function(x){ g.add(box(0.06, 0.30, 0.04, MAT.walnut, x, 0.74, -(P/2-0.03))); });
  return g;
}

/* TV-03-08 · Scrivania · 1,3 × 0,65 × 0,78 m */
export function scrivania(){
  var g = new T.Group(), L = 1.3, P = 0.65, h = 0.78;
  g.add(box(L, 0.07, P, MAT.oak, 0, h-0.035, 0));
  g.add(box(0.44, h-0.14, P-0.06, MAT.oak, L/2-0.24, (h-0.14)/2+0.07, 0));        // cassettiera a destra
  [0.34, 0.56].forEach(function(y){
    g.add(box(0.40, 0.17, 0.03, MAT.walnut, L/2-0.24, y, P/2-0.02));
    pomello(g, L/2-0.24, y, P/2+0.01);
  });
  [[-1,-1],[-1,1]].forEach(function(q){ g.add(box(0.07, h-0.07, 0.07, MAT.oak, -(L/2-0.06), (h-0.07)/2, q[1]*(P/2-0.06))); });
  g.add(box(0.07, 0.06, P-0.18, MAT.oak, -(L/2-0.06), 0.14, 0));
  g.add(box(0.26, 0.004, 0.19, MAT.cream, -0.28, h+0.002, 0.06));                 // il foglio
  g.add(box(0.19, 0.055, 0.14, MAT.ruby, -0.04, h+0.028, -0.14));                 // il libro rosso
  g.add(box(0.09, 0.07, 0.09, MAT.iron, -0.40, h+0.035, -0.14));                  // il calamaio
  g.add(cil(0.006, 0.010, 0.26, 4, MAT.cream, -0.40, h+0.19, -0.14));             // la penna d'oca
  g.add(box(0.14, 0.22, 0.14, MAT.brass, 0.10, h+0.11, -0.16));                   // la lanterna
  g.add(box(0.10, 0.12, 0.10, MAT.ember, 0.10, h+0.10, -0.16));
  return g;
}

/* TV-03-09 · Armadio · 1,2 × 0,55 × 1,9 m */
export function armadio(){
  var g = new T.Group(), L = 1.2, P = 0.55, H = 1.9;
  piedi(g, L-0.06, P-0.06, 0.12, MAT.walnut, 0.10);
  g.add(box(L, H-0.30, P, MAT.walnut, 0, 0.12 + (H-0.30)/2, 0));
  g.add(box(L+0.07, 0.11, P+0.06, MAT.walnut, 0, H-0.15, 0));                     // cornice
  g.add(box(L-0.22, 0.16, P+0.02, MAT.walnut, 0, H-0.05, 0));                     // il colmo curvo
  g.add(box(L-0.40, 0.09, P, MAT.walnut, 0, H+0.03, 0));
  [-1,1].forEach(function(s){
    g.add(box(L/2-0.07, H-0.44, 0.03, MAT.oak, s*(L/4-0.005), 0.12+(H-0.30)/2, P/2+0.005)); // le due ante
    pomello(g, s*0.075, 0.95, P/2+0.03);
    [0.52, 1.46].forEach(function(y){ g.add(box(0.04, 0.10, 0.03, MAT.iron, s*(L/2-0.045), y, P/2+0.01)); }); // cerniere
  });
  return g;
}

/* TV-03-10 · Cassettiera · 1,05 × 0,5 × 0,9 m */
export function cassettiera(){
  var g = new T.Group(), L = 1.05, P = 0.5, H = 0.9;
  g.add(box(L-0.06, 0.12, P-0.04, MAT.walnut, 0, 0.06, 0));                       // zoccolo
  g.add(box(L, H-0.22, P, MAT.walnut, 0, 0.12 + (H-0.22)/2, 0));
  g.add(box(L+0.06, 0.06, P+0.05, MAT.walnut, 0, H-0.03, 0));                     // piano sporgente
  [0.28, 0.50, 0.72].forEach(function(y){
    g.add(box(L-0.12, 0.18, 0.025, MAT.oak, 0, y, P/2+0.005));
    [-0.24, 0.24].forEach(function(x){ g.add(box(0.10, 0.045, 0.035, MAT.gold, x, y, P/2+0.02)); });
  });
  return g;
}

/* TV-03-11 · Libreria aperta · 1,05 × 0,32 × 1,6 m */
export function libreria(){
  var g = new T.Group(), L = 1.05, P = 0.32, H = 1.6;
  [-1,1].forEach(function(s){ g.add(box(0.06, H, P, MAT.walnut, s*(L/2-0.03), H/2, 0)); });
  g.add(box(L, 0.06, P, MAT.walnut, 0, H-0.03, 0));
  g.add(box(L, 0.07, P, MAT.walnut, 0, 0.035, 0));
  g.add(box(L-0.12, 0.03, 0.02, MAT.walnut, 0, 0.16, -(P/2-0.01)));               // fregio in basso
  var piani = [0.42, 0.86, 1.28];
  piani.forEach(function(y, i){
    g.add(box(L-0.12, 0.05, P-0.03, MAT.walnut, 0, y, 0));
    var toni = [MAT.ruby, MAT.blue, MAT.leafDark, MAT.book, MAT.gold, MAT.green, MAT.cream];
    for(var k=0;k<7;k++){                                                          // i libri
      var alt = 0.20 + ((k*7+i*3)%5)*0.022;
      g.add(box(0.055, alt, P-0.09, toni[(k+i)%toni.length], -L/2+0.12 + k*0.075, y + 0.025 + alt/2, 0.01));
    }
  });
  g.add(cil(0.07, 0.09, 0.10, 7, MAT.terracotta, 0.34, 1.38, 0));                  // la pianta in cima
  g.add(blocco(0.12, MAT.leafGreen, 0.34, 1.52, 0, 1, 0.85, 1));
  g.add(sfera(0.09, MAT.brass, -0.30, 0.52, 0.02));                                // il mappamondo in basso
  return g;
}

/* TV-03-12 · Banco di cucina · 1,8 × 0,6 × 0,9 m */
export function credenza(){
  var g = new T.Group(), L = 1.8, P = 0.6, H = 0.9;
  g.add(box(L-0.08, 0.10, P-0.04, MAT.walnut, 0, 0.05, 0));
  g.add(box(L, H-0.20, P, MAT.walnut, 0, 0.10 + (H-0.20)/2, 0));
  g.add(box(L+0.06, 0.09, P+0.05, MAT.limestone, 0, H-0.045, 0));                  // il piano di pietra
  [-1,1].forEach(function(s){
    g.add(box(L/2-0.10, H-0.34, 0.025, MAT.oak, s*(L/4-0.01), 0.46, P/2+0.005));    // sportelli
    pomello(g, s*0.10, 0.46, P/2+0.02);
    g.add(box(0.05, 0.14, 0.03, MAT.iron, s*(L/2-0.07), 0.62, P/2+0.012));
    g.add(box(0.05, 0.14, 0.03, MAT.iron, s*(L/2-0.07), 0.30, P/2+0.012));
  });
  g.add(cil(0.012, 0.012, L-0.5, 6, MAT.iron, 0, H+0.42, -(P/2-0.06)).rotateZ(Math.PI/2)); // il tubo appendi-utensili
  g.add(box(0.16, 0.14, 0.05, MAT.iron, -0.38, H+0.31, -(P/2-0.06)));               // padella
  g.add(box(0.05, 0.16, 0.04, MAT.brass, -0.10, H+0.30, -(P/2-0.06)));              // mestolo
  g.add(box(0.13, 0.22, 0.03, MAT.cream, 0.30, H+0.27, -(P/2-0.06)));               // canovaccio
  g.add(cil(0.09, 0.11, 0.18, 8, MAT.terracotta, 0.62, H+0.09, 0.02));              // la brocca
  g.add(box(0.20, 0.05, 0.15, MAT.ruby, -0.54, H+0.025, 0.04));                     // il libro
  return g;
}

/* TV-03-13 · Stufa · 0,75 × 0,55 × 1,6 m */
export function fornello(){
  var g = new T.Group(), L = 0.75, P = 0.55;
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(q){
    g.add(box(0.09, 0.16, 0.09, MAT.iron, q[0]*(L/2-0.06), 0.08, q[1]*(P/2-0.06)));
  });
  g.add(box(L, 0.58, P, MAT.iron, 0, 0.45, 0));                                     // il corpo
  g.add(box(L+0.05, 0.06, P+0.04, MAT.iron, 0, 0.77, 0));                           // la piastra
  g.add(box(L-0.22, 0.30, 0.03, MAT.marbleBlack, 0, 0.44, P/2+0.005));              // lo sportello
  g.add(box(L-0.34, 0.18, 0.02, MAT.ember, 0, 0.44, P/2+0.02));                     // il fuoco che si vede
  g.add(box(0.07, 0.04, 0.04, MAT.brass, 0.18, 0.44, P/2+0.035));
  g.add(cil(0.055, 0.055, 0.78, 7, MAT.iron, 0, 1.19, -0.10));                      // il tubo
  g.add(cil(0.075, 0.075, 0.06, 7, MAT.iron, 0, 1.58, -0.10));
  g.add(cil(0.10, 0.12, 0.13, 8, MAT.steel, -0.17, 0.865, 0.02));                   // il bollitore
  g.add(cil(0.04, 0.05, 0.05, 6, MAT.steel, -0.17, 0.955, 0.02));
  g.add(box(0.02, 0.09, 0.14, MAT.steel, -0.17, 0.99, 0.02));
  return g;
}

/* TV-03-14 · Lavabo · 0,85 × 0,5 × 0,85 m */
export function lavabo(){
  var g = new T.Group(), L = 0.85, P = 0.5, H = 0.85;
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(q){
    g.add(box(0.075, H-0.06, 0.075, MAT.oak, q[0]*(L/2-0.05), (H-0.06)/2, q[1]*(P/2-0.05)));
  });
  g.add(box(L, 0.06, P, MAT.oak, 0, H-0.03, 0));                                    // piano
  g.add(box(L-0.14, 0.05, P-0.1, MAT.oak, 0, 0.26, 0));                             // ripiano basso
  [-1,1].forEach(function(s){ g.add(box(0.06, 0.05, P-0.12, MAT.oak, s*(L/2-0.05), 0.50, 0)); });
  g.add(cil(0.20, 0.15, 0.14, 10, MAT.ceramic, -0.12, H+0.07, 0));                  // il catino
  g.add(cil(0.17, 0.13, 0.03, 10, MAT.cream, -0.12, H+0.14, 0));
  g.add(cil(0.07, 0.09, 0.19, 8, MAT.ceramic, 0.26, H+0.095, -0.02));               // la brocca
  g.add(cil(0.045, 0.05, 0.04, 8, MAT.ceramic, 0.26, H+0.21, -0.02));
  g.add(box(0.22, 0.06, 0.16, MAT.cream, 0.20, 0.31, 0.02));                        // la biancheria piegata
  g.add(box(0.03, 0.24, 0.13, MAT.cream, L/2-0.03, 0.62, 0.06));                    // l'asciugamano
  return g;
}

/* TV-03-15 · Vasca da bagno · 1,65 × 0,75 × 0,65 m */
export function vasca(){
  var g = new T.Group(), L = 1.65, P = 0.75, hC = 0.20, hV = 0.44;
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(q){                              // i piedini dorati
    g.add(cil(0.045, 0.065, hC, 6, MAT.gold, q[0]*(L/2-0.22), hC/2, q[1]*(P/2-0.16)));
  });
  g.add(box(L-P, hV, P, MAT.ceramic, 0, hC + hV/2, 0));                            // il corpo
  [-1,1].forEach(function(t){
    g.add(cil(P/2, P/2-0.04, hV, 12, MAT.ceramic, t*(L/2 - P/2), hC + hV/2, 0, 'piatto'));
  });
  var rim = hC + hV;                                                               // il bordo arrotolato, tutt'attorno
  [-1,1].forEach(function(t){
    g.add(box(L-P, 0.075, 0.075, MAT.ceramic, 0, rim, t*(P/2 - 0.03)));
    g.add(cil(P/2+0.025, P/2+0.025, 0.075, 12, MAT.ceramic, t*(L/2 - P/2), rim, 0, 'piatto'));
  });
  g.add(box(L-P-0.10, 0.05, P-0.16, MAT.cream, 0, rim-0.055, 0));                  // il fondo chiaro, incassato
  [-1,1].forEach(function(t){ g.add(cil(P/2-0.09, P/2-0.09, 0.05, 10, MAT.cream, t*(L/2-P/2), rim-0.055, 0)); });
  g.add(cil(0.028, 0.028, 0.17, 6, MAT.gold, L/2-0.12, rim+0.085, 0));             // i rubinetti
  g.add(box(0.13, 0.03, 0.03, MAT.gold, L/2-0.18, rim+0.16, 0));
  [-0.09, 0.09].forEach(function(dz){ g.add(cil(0.018, 0.018, 0.07, 5, MAT.gold, L/2-0.12, rim+0.04, dz)); });
  g.add(box(0.035, 0.24, 0.30, MAT.cream, -(L/2-0.01), rim-0.09, 0.05));           // l'asciugamano sul bordo
  g.add(box(0.04, 0.045, 0.30, MAT.ruby, -(L/2-0.01), rim-0.17, 0.05));
  return g;
}

/* TV-03-16 · Gabinetto · 0,52 × 0,7 × 0,92 m */
export function gabinetto(){
  var g = new T.Group(), L = 0.52;
  g.add(box(L-0.18, 0.40, 0.26, MAT.ceramic, 0, 0.20, 0.04));                      // la colonna
  g.add(box(L-0.06, 0.06, 0.32, MAT.ceramic, 0, 0.03, 0.05));                      // la base a terra
  g.add(cil(L/2-0.02, L/2-0.06, 0.20, 10, MAT.ceramic, 0, 0.50, 0.10, 'piatto'));  // la tazza
  g.add(cil(L/2-0.05, L/2-0.05, 0.05, 10, MAT.cream, 0, 0.585, 0.10));             // l'interno chiaro
  var sed = cil(L/2-0.005, L/2-0.005, 0.035, 10, MAT.oak, 0, 0.617, 0.10, 'piatto');
  g.add(sed);                                                                       // l'assetto di legno, sottile
  g.add(cil(L/2-0.07, L/2-0.07, 0.04, 10, MAT.cream, 0, 0.622, 0.10));             // il buco
  g.add(box(L-0.08, 0.035, 0.20, MAT.oak, 0, 0.72, -0.12));                        // il coperchio alzato
  g.add(box(L-0.05, 0.30, 0.17, MAT.ceramic, 0, 0.88, -0.255));                    // la cassetta alta
  g.add(box(L+0.01, 0.045, 0.20, MAT.ceramic, 0, 1.045, -0.255));
  g.add(cil(0.010, 0.010, 0.24, 4, MAT.gold, 0.17, 0.90, -0.17));                  // la catena
  g.add(box(0.045, 0.085, 0.045, MAT.gold, 0.17, 0.765, -0.17));
  return g;
}

/* I codici del catalogo, per ritrovare ogni pezzo dalla sua scheda. */
export const TV = {
  'TV-03-01':'lettosingolo', 'TV-03-02':'letto', 'TV-03-03':'lettocastello', 'TV-03-04':'divano',
  'TV-03-05':'poltrona', 'TV-03-06':'tavolo', 'TV-03-07':'sedia', 'TV-03-08':'scrivania',
  'TV-03-09':'armadio', 'TV-03-10':'cassettiera', 'TV-03-11':'libreria', 'TV-03-12':'credenza',
  'TV-03-13':'fornello', 'TV-03-14':'lavabo', 'TV-03-15':'vasca', 'TV-03-16':'gabinetto',
  'TV-14-01':'quercia', 'TV-14-02':'betulla', 'TV-14-03':'pinosilvestre', 'TV-14-04':'abete',
  'TV-14-05':'faggio', 'TV-14-06':'ippocastano', 'TV-14-07':'acero', 'TV-14-08':'cipresso',
  'TV-14-09':'olivo', 'TV-14-10':'salice', 'TV-14-11':'cedro', 'TV-14-12':'melo',
  'TV-14-13':'ciliegio', 'TV-14-14':'palma', 'TV-14-15':'tasso', 'TV-14-16':'magnolia'
};

export const FUORI = { casetta, casona, torre, castello, cappella, mulino,
  albero, pino, cespuglio, roccia, pozzo, fontana, staccionata, lampione, stendardo,
  /* collezione 14 del catalogo */
  quercia, betulla, pinosilvestre, abete, faggio, ippocastano, acero, cipresso,
  olivo, salice, cedro, melo, ciliegio, palma, tasso, magnolia };
export const DENTRO = { letto, tavolo, sedia, divano, tavolino, camino, libreria, tappeto,
  /* collezione 03 */ lettosingolo, lettocastello, poltrona, scrivania, armadio, cassettiera, gabinetto,
  baule:bauleM, pianta, lampada:lampadaM, quadro,
  fornello, lavello, credenza, vasca, lavabo, specchiera,
  mensola, piedistallo, faretto, lampadario, candelabro, quadroOpera, statua };
