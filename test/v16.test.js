// Testes da v16: itens do xamã ficam até o fim do mapa, segurar para
// remover um item, e a escalada que GRUDA na parede (o conserto da trava
// que a dona achou no jogo de verdade: andando até a cerca, o coelho
// parava a 0,204 m da face e a sonda "colado" só enxerga até 0,2 m —
// segurar o PULAR sem direção nunca engatava a escalada, só saía o pulo
// normal de 1,26 m).
const assert = require("node:assert");
const test = require("node:test");
const shaman = require("../server/shaman");
const P = require("../shared/physics");
const { MAPS } = require("../server/maps");

const approx = (a, b, eps = 0.01) => Math.abs(a - b) < eps;
const map1 = MAPS[0]; // Mar de Lava — cerca norte em z = -9,65 (face), centro colado em -9,3
const map4 = MAPS[3]; // Labirinto Verde

// ---------- grudar na parede: a cerca norte ----------
test("snapToWall: colado na cerca norte não mexe (vão 0)", () => {
  assert.deepEqual(P.snapToWall(map1, 0, -9.3, 0.35, 0.5), { x: 0, z: -9.3 });
});

test("snapToWall: o caso da dona — parado a 0,204 m da face gruda nela", () => {
  // (0, -9,096): foi onde o coelho parou andando até a cerca no teste de
  // navegador (sonda-v16) — 4 mm fora da janela da sonda "colado".
  const snap = P.snapToWall(map1, 0, -9.096, 0.35, 0.5);
  assert.ok(snap, "tem que grudar");
  assert.ok(approx(snap.x, 0) && approx(snap.z, -9.3), `grudou em ${JSON.stringify(snap)}`);
});

test("snapToWall: vão de 0,3 m da cerca também gruda", () => {
  const snap = P.snapToWall(map1, 0, -9.0, 0.35, 0.5);
  assert.ok(snap, "tem que grudar");
  assert.ok(approx(snap.z, -9.3), `grudou em ${JSON.stringify(snap)}`);
});

test("snapToWall: longe da parede (0,6 m) não gruda", () => {
  assert.strictEqual(P.snapToWall(map1, 0, -8.7, 0.35, 0.5), null);
});

test("snapToWall: no meio do mapa, sem parede perto, não gruda", () => {
  assert.strictEqual(P.snapToWall(map1, 0, 0, 0.35, 0.5), null);
});

test("snapToWall: cerca sul, leste e oeste grudam do mesmo jeito", () => {
  const s = P.snapToWall(map1, 0, 9.096, 0.35, 0.5);
  assert.ok(s && approx(s.z, 9.3), `sul ${JSON.stringify(s)}`);
  const e = P.snapToWall(map1, 9.096, 0, 0.35, 0.5);
  assert.ok(e && approx(e.x, 9.3), `leste ${JSON.stringify(e)}`);
  const w = P.snapToWall(map1, -9.096, 0, 0.35, 0.5);
  assert.ok(w && approx(w.x, -9.3), `oeste ${JSON.stringify(w)}`);
});

test("snapToWall: parede do labirinto (divisória) também gruda", () => {
  // Divisória vertical em x -5,3..-4,7, z -9,5..-6,5: coelho a 0,3 m da
  // face leste dela (x = -4,7 + 0,35 + 0,3 = -4,05), em z = -8.
  const snap = P.snapToWall(map4, -4.05, -8, 0.35, 0.5);
  assert.ok(snap, "tem que grudar na divisória");
  assert.ok(approx(snap.x, -4.35) && approx(snap.z, -8), `grudou em ${JSON.stringify(snap)}`);
});

test("snapToWall: fora do vão da parede (de lado) não gruda", () => {
  // Ao lado da ponta da divisória (z = -6, fora do vão -9,5..-6,5).
  assert.strictEqual(P.snapToWall(map4, -4.05, -5.5, 0.35, 0.5), null);
});

// ---------- a escalada engata no caso da dona ----------
test("escalada: no caso da dona, a sonda sozinha falha mas o grude engata", () => {
  // Coelho a 0,204 m da cerca, no ar, subida do pulo já fria (vy 1,4),
  // segurando o PULAR, mapa sem gelo.
  const touching = P.touchingWall(map1, 0, -9.096, 0.35);
  assert.strictEqual(touching, false, "a sonda sozinha NÃO enxerga (o bug)");
  const snap = P.snapToWall(map1, 0, -9.096, 0.35, 0.5);
  assert.ok(snap, "o grude enxerga");
  assert.strictEqual(
    P.canClimb(true, false, 0, false, !!snap), true,
    "com o grude, a escalada engata");
});

test("escalada: o grude não vale no gelo nem no chão nem acima do teto", () => {
  const snap = P.snapToWall(map1, 0, -9.096, 0.35, 0.5);
  assert.ok(snap);
  // gelo: canClimb recusa mesmo com parede ao alcance
  assert.strictEqual(P.canClimb(true, false, 0, true, !!snap), false, "gelo não escala");
  // no chão: não escala (o pulo é que manda)
  assert.strictEqual(P.canClimb(true, true, 0, false, !!snap), false, "no chão não escala");
  // acima do teto de 2,5: não escala
  assert.strictEqual(P.canClimb(true, false, 2.6, false, !!snap), false, "acima do teto não escala");
  // sem segurar o PULAR: não escala
  assert.strictEqual(P.canClimb(false, false, 0, false, !!snap), false, "sem segurar não escala");
});

// ---------- itens sem prazo (ficam até o fim do mapa) ----------
test("isExpired: sem prazo (null) nunca expira; com prazo, só depois dele", () => {
  assert.strictEqual(shaman.isExpired({ expiresAt: null }, Date.now()), false);
  assert.strictEqual(shaman.isExpired({ expiresAt: Date.now() + 60000 }, Date.now()), false);
  assert.strictEqual(shaman.isExpired({ expiresAt: Date.now() - 1000 }, Date.now()), true);
  assert.strictEqual(shaman.isExpired({}, Date.now()), false, "sem o campo, nunca expira");
});

// ---------- retirar uma peça ----------
test("removeObjectById: tira a peça certa e devolve ela; some, não acha", () => {
  const objects = [
    { id: 1, item: "caixa", x: 0, z: 0 },
    { id: 2, item: "tabua", x: 2, z: 0 },
    { id: 3, item: "balao", x: 4, z: 0 },
  ];
  const removed = shaman.removeObjectById(objects, 2);
  assert.deepEqual(removed, { id: 2, item: "tabua", x: 2, z: 0 });
  assert.deepEqual(objects.map((o) => o.id), [1, 3]);
  assert.strictEqual(shaman.removeObjectById(objects, 99), null);
  assert.deepEqual(objects.map((o) => o.id), [1, 3], "nada muda quando não acha");
});

test("remover a peça de baixo faz a de cima descer (recomputeTops)", () => {
  // Duas caixas empilhadas: a de cima (topo 2,0) apoia na de baixo.
  const objects = [
    { id: 1, item: "caixa", x: 0, z: 0, bottom: 0, top: 1 },
    { id: 2, item: "caixa", x: 0, z: 0, bottom: 1, top: 2 },
  ];
  shaman.removeObjectById(objects, 1);
  const changed = shaman.recomputeTops(objects, [], Date.now());
  assert.strictEqual(changed, true);
  assert.ok(approx(objects[0].bottom, 0) && approx(objects[0].top, 1),
    `a caixa de cima desceu: ${JSON.stringify(objects[0])}`);
});
