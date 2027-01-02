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
  g.userData.gira = pale;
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
export function letto(){
  var g = new T.Group();
  g.add(box(1.4,0.35,2.0,C.legno,0,0.2,0));
  g.add(box(1.34,0.22,1.4,C.panno,0,0.46,0.25));
  g.add(box(1.2,0.18,0.45,C.muro,0,0.48,-0.7));
  g.add(box(1.4,0.7,0.12,C.legno2,0,0.5,-1.0));
  return g;
}
export function tavolo(){
  var g = new T.Group();
  g.add(box(1.5,0.12,0.95,C.legno,0,0.78,0));
  [[-0.65,-0.38],[0.65,-0.38],[-0.65,0.38],[0.65,0.38]].forEach(function(p){
    g.add(box(0.12,0.76,0.12,C.legno2,p[0],0.38,p[1]));
  });
  return g;
}
export function sedia(){
  var g = new T.Group();
  g.add(box(0.5,0.09,0.5,C.legno,0,0.46,0));
  g.add(box(0.5,0.7,0.09,C.legno2,0,0.8,-0.2));
  [[-0.2,-0.2],[0.2,-0.2],[-0.2,0.2],[0.2,0.2]].forEach(function(p){
    g.add(box(0.08,0.44,0.08,C.legno2,p[0],0.22,p[1]));
  });
  return g;
}
export function camino(){
  var g = new T.Group();
  g.add(box(1.8,2.4,0.6,C.pietra,0,1.2,0,'piatto'));
  g.add(box(1.0,0.9,0.66,C.buio,0,0.45,0.02));
  var f = new T.Mesh(new T.ConeGeometry(0.35,0.6,6), new T.MeshBasicMaterial({color:0xff9a3c}));
  f.position.set(0,0.4,0.08); g.add(f);
  g.add(box(2.0,0.14,0.8,C.legno,0,1.6,0.06));
  return g;
}
export function libreria(){
  var g = new T.Group();
  g.add(box(1.5,2.1,0.42,C.legno2,0,1.05,0));
  var col = [0x8c3f3a,0x4f6b8a,0x6f9455,0xc9a24d,0x7a5334];
  for(var r=0;r<4;r++){
    g.add(box(1.4,0.06,0.38,C.legno,0,0.4+r*0.5,0.01));
    for(var i=0;i<7;i++){
      var h = 0.26 + (i%3)*0.06;
      g.add(box(0.12,h,0.28,col[(i+r)%5],-0.58+i*0.18,0.43+r*0.5+h/2,0.02));
    }
  }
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
export function fornello(){
  var g = new T.Group();
  g.add(box(1.1,0.9,0.7,C.pietra,0,0.45,0,'piatto'));
  g.add(box(1.14,0.08,0.74,C.buio,0,0.93,0));
  [[-0.25,-0.16],[0.25,-0.16],[-0.25,0.16],[0.25,0.16]].forEach(function(p){
    g.add(cil(0.14,0.14,0.04,10,0x2c1f18,p[0],0.99,p[1]));
  });
  g.add(box(0.5,0.5,0.06,C.buio,0,0.5,0.37));
  return g;
}
export function lavello(){
  var g = new T.Group();
  g.add(box(1.2,0.88,0.66,C.legno,0,0.44,0));
  g.add(box(1.24,0.09,0.7,C.pietra,0,0.92,0));
  g.add(box(0.66,0.1,0.44,0x8fa3b3,0,0.93,0));
  g.add(cil(0.04,0.04,0.38,6,C.pietra,0,1.14,-0.22));
  g.add(box(0.28,0.05,0.05,C.pietra,0.0,1.32,-0.12));
  return g;
}
export function credenza(){
  var g = new T.Group();
  g.add(box(1.3,1.9,0.5,C.legno,0,0.95,0));
  g.add(box(1.2,0.06,0.46,C.legno2,0,1.0,0.03));
  [0.5,1.45].forEach(function(y){
    g.add(box(0.56,0.7,0.06,C.legno2,-0.31,y,0.26)); g.add(box(0.56,0.7,0.06,C.legno2,0.31,y,0.26));
  });
  for(var i=0;i<5;i++) g.add(box(0.1,0.22,0.22,[0x8c3f3a,0x6f9455,0xc9a24d,0x4f6b8a,0xe0849c][i],-0.45+i*0.22,1.14,0.05));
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
export function divano(){
  var g = new T.Group();
  g.add(box(2.0,0.45,0.85,C.panno,0,0.3,0));
  g.add(box(2.0,0.7,0.2,C.panno,0,0.62,-0.33));
  g.add(box(0.2,0.55,0.85,C.panno,-0.9,0.55,0)); g.add(box(0.2,0.55,0.85,C.panno,0.9,0.55,0));
  [-0.5,0.5].forEach(function(x){ g.add(box(0.5,0.12,0.5,C.panno2,x,0.56,0.05)); });
  return g;
}

/* ————— BAGNO ————— */
export function vasca(){
  var g = new T.Group();
  g.add(box(1.7,0.6,0.85,C.muro,0,0.3,0,'piatto'));
  g.add(box(1.5,0.12,0.68,C.acqua,0,0.54,0));
  [[-0.72,-0.34],[0.72,-0.34],[-0.72,0.34],[0.72,0.34]].forEach(function(p){
    g.add(box(0.1,0.16,0.1,C.legno2,p[0],0.08,p[1]));
  });
  g.add(cil(0.04,0.04,0.3,6,C.oro,-0.78,0.72,0));
  return g;
}
export function lavabo(){
  var g = new T.Group();
  g.add(cil(0.12,0.16,0.75,8,C.muro,0,0.38,0));
  g.add(cil(0.38,0.3,0.24,12,C.muro,0,0.86,0,'piatto'));
  g.add(cil(0.3,0.26,0.05,12,0x8fa3b3,0,0.94,0));
  g.add(cil(0.035,0.035,0.26,6,C.oro,0,1.05,-0.2));
  g.add(box(0.5,0.62,0.05,0xd7e4ec,0,1.6,-0.26));
  return g;
}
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

export const FUORI = { casetta, casona, torre, castello, cappella, mulino,
  albero, pino, cespuglio, roccia, pozzo, fontana, staccionata, lampione, stendardo };
export const DENTRO = { letto, tavolo, sedia, divano, tavolino, camino, libreria, tappeto,
  baule:bauleM, pianta, lampada:lampadaM, quadro,
  fornello, lavello, credenza, vasca, lavabo, specchiera,
  mensola, piedistallo, faretto, lampadario, candelabro, quadroOpera, statua };
