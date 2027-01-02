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

/* I codici del catalogo, per ritrovare ogni pezzo dalla sua scheda. */
export const TV = {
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
  baule:bauleM, pianta, lampada:lampadaM, quadro,
  fornello, lavello, credenza, vasca, lavabo, specchiera,
  mensola, piedistallo, faretto, lampadario, candelabro, quadroOpera, statua };
