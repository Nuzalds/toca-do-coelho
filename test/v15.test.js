// Testes da v15: girar a tábua fina 360° (com sombra), escalada
// segurando o PULAR (o jeito antigo de apertar várias vezes não
// funcionava para a dona) e parede de gelo que não escala.
// Regras da dona: "girar a tábua 360 até decidir em qual posição colocar,
// vendo pelo menos a sombra dela"; "segurar o botão de pular colado na
// parede faz o coelho escalar"; "parede de gelo ele não consegue escalar".
const assert = require("node:assert");
const test = require("node:test");
const shaman = require("../server/shaman");
const P = require("../shared/physics");
const { MAPS } = require("../server/maps");

const approx = (a, b, eps = 0.01) => Math.abs(a - b) < eps;

// ---------- rotação: do mundo para o quadro local da tábua ----------
test("toLocalFrame: sem giro é só o deslocamento; girada, desfaz a rotação", () => {
  assert.deepEqual(P.toLocalFrame(3, 4, 1, 2, 0), { x: 2, z: 2 });
  // tábua girada 90° (comprimento no eixo z): o ponto (0, -1) do mundo
  // é o (1, 0) local — a ponta da tábua.
  const l = P.toLocalFrame(0, -1, 0, 0, Math.PI / 2);
  assert.ok(approx(l.x, 1) && approx(l.z, 0), `local ${JSON.stringify(l)}`);
  // 180°: o mundo (-1, 0) é o local (1, 0).
  const l2 = P.toLocalFrame(-1, 0, 0, 0, Math.PI);
  assert.ok(approx(l2.x, 1) && approx(l2.z, 0), `local ${JSON.stringify(l2)}`);
});

// ---------- ponto dentro da tábua girada ----------
test("pointInBox: tábua girada 90° tem o comprimento no eixo z", () => {
  const plank = { x: 0, z: 0, w: 4.5, d: 0.5, angle: Math.PI / 2 };
  assert.strictEqual(P.pointInBox(0, 2, plank), true, "2 m no z é em cima da tábua girada");
  assert.strictEqual(P.pointInBox(2, 0, plank), false, "2 m no x é fora da tábua girada");
  assert.strictEqual(P.pointInBox(0, 0, plank), true);
  // sem ângulo, é o retângulo de sempre
  const flat = { x: 0, z: 0, w: 4.5, d: 0.5 };
  assert.strictEqual(P.pointInBox(2, 0, flat), true);
  assert.strictEqual(P.pointInBox(0, 2, flat), false);
});

// ---------- retângulos girados se encostam (SAT) ----------
test("rotatedRectsOverlap: tábuas emendadas se encostam, longe não", () => {
  const a = { x: 0, z: 0, w: 4.5, d: 0.5, angle: 0 };
  assert.strictEqual(P.rotatedRectsOverlap(a, { x: 4.6, z: 0, w: 4.5, d: 0.5, angle: 0 }, 0.15), true, "pontas com 0,1 de vão + folga: encostam");
  assert.strictEqual(P.rotatedRectsOverlap(a, { x: 8, z: 0, w: 4.5, d: 0.5, angle: 0 }, 0.15), false, "longe: não encostam");
  // uma girada 90° cruzando a outra no meio
  assert.strictEqual(P.rotatedRectsOverlap(a, { x: 0, z: 0, w: 4.5, d: 0.5, angle: Math.PI / 2 }, 0.15), true, "cruzadas no meio: encostam");
  // girada 45° longe, na diagonal
  assert.strictEqual(P.rotatedRectsOverlap(a, { x: 6, z: 6, w: 4.5, d: 0.5, angle: Math.PI / 4 }, 0.15), false);
});

// ---------- ponto mais perto da linha central ----------
test("closestPointOnCenterline: ponta quando emendada, meio quando cruzada", () => {
  // tábua reta em (0,0), outra com centro em (5, 0): a ponta (2,25, 0)
  let j = P.closestPointOnCenterline(0, 0, 0, 4.5, 5, 0);
  assert.ok(approx(j.x, 2.25) && approx(j.z, 0), `junta ${JSON.stringify(j)}`);
  // centro da outra em (0, 3): o meio da tábua (0, 0)
  j = P.closestPointOnCenterline(0, 0, 0, 4.5, 0, 3);
  assert.ok(approx(j.x, 0) && approx(j.z, 0), `junta ${JSON.stringify(j)}`);
  // tábua girada 90° em (0,0), outra com centro em (0, 5): a ponta (0, 2,25)
  j = P.closestPointOnCenterline(0, 0, Math.PI / 2, 4.5, 0, 5);
  assert.ok(approx(j.x, 0) && approx(j.z, 2.25), `junta ${JSON.stringify(j)}`);
});

// ---------- prego com tábua girada ----------
test("prego girado: sozinha vai no meio; encostada girada vai na junta (local)", () => {
  // sozinha, girada 45°: prego no meio
  assert.deepEqual(shaman.nailFor([], "tabua-fina", 2, -3, Math.PI / 4), { dx: 0, dz: 0 });
  // tábua velha reta em (0,0); tábua nova girada 45° em (1, 0) — se cruzam:
  // a junta é o ponto da linha central da nova mais perto do centro da
  // velha, em coordenadas LOCAIS da nova: (-0,707, 0).
  const objects = [{ id: 1, item: "tabua", x: 0, z: 0, bottom: 0, top: 0.2 }];
  const nail = shaman.nailFor(objects, "tabua-fina", 1, 0, Math.PI / 4);
  assert.ok(nail, "tem prego");
  assert.ok(approx(nail.dx, -0.707), `dx ${nail.dx}`);
  assert.ok(approx(nail.dz, 0), `dz ${nail.dz}`);
  // girada longe de tudo: prego no meio
  const far = shaman.nailFor(objects, "tabua-fina", -8, -8, Math.PI / 3);
  assert.deepEqual(far, { dx: 0, dz: 0 });
  // sem ângulo, o cálculo é o de sempre (os testes da v10 cobrem os valores)
  const old = shaman.nailFor(objects, "tabua", 3, 0);
  assert.ok(approx(old.dx, -1.5), `junta reta dx ${old.dx}`);
});

// ---------- apoio embaixo da tábua girada ----------
test("supportInfo: a tábua girada apoia no retângulo girado dela", () => {
  const objects = [{ id: 1, item: "tabua", x: 0, z: 0, bottom: 0, top: 0.2, angle: Math.PI / 4 }];
  // (1, -1) cai dentro da tábua girada 45° (na diagonal dela)
  assert.strictEqual(shaman.supportTopAt(objects, [], 1, -1), 0.2);
  // (1,5, 0) cai fora (a tábua girada não chega lá na horizontal)
  assert.strictEqual(shaman.supportTopAt(objects, [], 1.5, 0), 0);
});

// ---------- pousar e andar em cima da tábua girada ----------
test("landingTop/abovePlatform: o coelho pousa na tábua girada", () => {
  const plats = [{ x: 0, z: 0, w: 4.5, d: 0.5, top: 1, angle: Math.PI / 2 }];
  // caindo em (0, 2) — em cima da tábua girada (comprimento no z)
  assert.strictEqual(P.landingTop(plats, 0, 2, 1.5, 0.9), 1);
  assert.strictEqual(P.landingTop(plats, 2, 0, 1.5, 0.9), null, "fora da tábua girada: não pousa");
  assert.strictEqual(P.abovePlatform(plats, 0, 2, 1.2), true);
  assert.strictEqual(P.abovePlatform(plats, 2, 0, 1.2), false);
});

// ---------- lado da tábua girada é sólido ----------
test("solidBlocked: a lateral da tábua girada bloqueia, sair é livre", () => {
  const box = [{ x: 0, z: 0, w: 4.5, d: 0.5, bottom: 0, top: 0.15, angle: Math.PI / 2 }];
  // andando no z para dentro da tábua girada (comprimento no z): bloqueia
  assert.strictEqual(P.solidBlocked(box, 0, 3, 0, 2, 0.35, 0, 0.9), true);
  // andando no x, ao lado dela (fora do vão): livre
  assert.strictEqual(P.solidBlocked(box, 2, 0, 1, 0, 0.35, 0, 0.9), false);
  // saindo de dentro dela para fora: livre
  assert.strictEqual(P.solidBlocked(box, 0, 0, 0, 3, 0.35, 0, 0.9), false);
  // por cima (pés acima do topo): livre
  assert.strictEqual(P.solidBlocked(box, 0, 3, 0, 2, 0.35, 0.2, 0.9), false);
});

// ---------- escalada segurando o PULAR (v15) ----------
test("canClimb: só sobe segurando o PULAR, colado, abaixo do teto e fora do gelo", () => {
  assert.strictEqual(P.canClimb(true, false, 0, false, true), true, "colado + segurando: sobe");
  assert.strictEqual(P.canClimb(false, false, 0, false, true), false, "sem segurar: não sobe");
  assert.strictEqual(P.canClimb(true, true, 0, false, true), false, "no chão: é pulo normal, não escalada");
  assert.strictEqual(P.canClimb(true, false, 0, false, false), false, "longe da parede: não sobe");
  assert.strictEqual(P.canClimb(true, false, 0, true, true), false, "no gelo: não escala");
  assert.strictEqual(P.canClimb(true, false, 2.5, false, true), false, "no teto (2,5): não sobe mais");
  assert.strictEqual(P.canClimb(true, false, 3, false, true), false, "acima do teto: não sobe");
  assert.strictEqual(P.WALL_CLIMB_SPEED, 2.2, "sobe 2,2 m/s — chega ao teto em ~1 s");
  assert.strictEqual(P.WALL_CLIMB_MAX_Y, 2.5, "teto da escalada 2,5 m (não alcança o platô de 3,2)");
});

// ---------- colado na parede (sonda, sem apertar direção) ----------
test("touchingWall: colado na cerca detecta, longe não", () => {
  const m1 = MAPS[0]; // Mar de Lava: cerca nos 4 lados
  // cerca norte: face em z=-9,65; o coelho encostado tem o centro em -9,3
  assert.strictEqual(P.touchingWall(m1, 0, -9.3, 0.35), true, "encostado na cerca norte");
  assert.strictEqual(P.touchingWall(m1, 0, -9.0, 0.35), false, "0,3 longe da cerca: não está colado");
  assert.strictEqual(P.touchingWall(m1, 0, 0, 0.35), false, "no meio do mapa: sem parede");
  assert.strictEqual(P.touchingWall(m1, -9.3, 0, 0.35), true, "encostado na cerca oeste");
  assert.strictEqual(P.touchingWall(m1, 9.3, 0, 0.35), true, "encostado na cerca leste");
});

// ---------- parede de gelo não escala ----------
test("mapa 7 (gelo) tem cerca e é escorregadio: a escalada é barrada pelo gelo", () => {
  const m7 = MAPS[6];
  assert.strictEqual(m7.name, "Lago Congelado");
  assert.strictEqual(m7.slippery, true, "o mapa 7 é gelo");
  assert.ok((m7.walls || []).length >= 4, "o mapa 7 tem a cerca nos 4 lados");
  // mesmo colado na cerca e segurando o PULAR, o gelo barra a escalada
  assert.strictEqual(P.touchingWall(m7, 0, -9.3, 0.35), true, "colado na cerca de gelo");
  assert.strictEqual(P.canClimb(true, false, 0, m7.slippery, true), false, "no gelo: canClimb é falso");
  // nos outros mapas a mesma situação escala
  assert.strictEqual(P.canClimb(true, false, 0, MAPS[0].slippery, true), true);
});
