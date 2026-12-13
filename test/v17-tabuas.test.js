// Testes das tábuas do Transformice (v17): sem prego, a tábua colocada
// no ar CAI com a gravidade, gira e bate no chão, nas paredes e nos
// coelhos (empurra sem atravessar). Prego vermelho FIXA a tábua no
// lugar. Prego amarelo prende num ponto só e ela BALANÇA em volta dele
// (ponte que balança, gangorra). Pregar tábua na outra continua
// funcionando. Vale para a tábua normal e para a tábua fina.
// Rode com: npm test
const assert = require("node:assert");
const test = require("node:test");

const P = require("../shared/physics");
const shaman = require("../server/shaman");
const { MAPS } = require("../server/maps");

// ---------- 1. tábua sem prego cai e para no chão ----------
// Queda livre com g = 22 (a mesma gravidade do pulo): de 3 m, pousa em
// ~0,52 s e para no descanso (não atravessa o chão).
test("tábua sem prego: cai com a gravidade e para no chão", () => {
  const tLand = P.plankFallTime(3, 0);
  assert.ok(Math.abs(tLand - Math.sqrt(6 / 22)) < 0.001, `tempo de queda ${tLand}`);
  assert.strictEqual(P.plankFallY(3, 0, 0), 3, "no começo, está onde foi colocada");
  assert.ok(P.plankFallY(3, 0, tLand / 2) < 3 && P.plankFallY(3, 0, tLand / 2) > 0, "no meio da queda, está descendo");
  assert.ok(Math.abs(P.plankFallY(3, 0, tLand) - 0) < 0.001, "quando pousa, está no chão");
  assert.strictEqual(P.plankFallY(3, 0, tLand + 1), 0, "depois de pousar, não atravessa o chão");
  // caindo numa caixa (descanso em 1 m): para em 1 m, não no chão
  assert.ok(Math.abs(P.plankFallY(3, 1, P.plankFallTime(3, 1)) - 1) < 0.001);
});

// ---------- 2. tábua sem prego gira (rodopia) enquanto cai ----------
// A tábua rodopia a 2 rad/s enquanto cai e PARA no ângulo em que pousou
// — depois disso ela é uma tábua parada, girada, como as outras.
test("tábua sem prego: rodopia enquanto cai e para no ângulo do pouso", () => {
  const tLand = P.plankFallTime(3, 0);
  assert.strictEqual(P.plankFallAngle(0, 0, tLand), 0, "no começo, não girou");
  assert.ok(Math.abs(P.plankFallAngle(0, tLand / 2, tLand) - P.PLANK_SPIN_RATE * tLand / 2) < 0.001);
  const landed = P.plankFallAngle(0, tLand, tLand);
  assert.strictEqual(P.plankFallAngle(0, tLand + 5, tLand), landed, "depois de pousar, o ângulo não muda mais");
  assert.ok(landed > 0 && landed < 2 * Math.PI, "o ângulo do pouso é um giro válido");
});

// ---------- 3. tábua caindo NÃO é apoio ----------
// Enquanto a tábua sem prego está caindo, não dá para pousar nela nem
// empilhar em cima dela — ela está se mexendo. Depois de pousar, o topo
// é o descanso + altura.
test("tábua caindo: não é apoio (nem pouso, nem empilhar)", () => {
  const now = 5000000;
  // tábua colocada no ar agora (3 m, descanso no chão): ainda caindo
  const falling = { kind: "tabua", x: 0, z: 0, w: 3, d: 0.8, top: 3.2, bottom: 3, restBottom: 0, placedAt: now, nail: null };
  assert.strictEqual(P.platformTopAt(falling, 0, 0, now + 100), null, "caindo: não é apoio");
  assert.strictEqual(P.landingTop([falling], 0, 0, 3.5, 2.5, now + 100), null, "caindo: não dá para pousar");
  // 1 s depois, já pousou: o topo é o descanso + altura
  assert.ok(Math.abs(P.platformTopAt(falling, 0, 0, now + 1000) - 0.2) < 0.001, "pousou: o topo é o chão + 0,2");
  // o servidor também não deixa empilhar em cima dela enquanto cai
  const obj = { id: 1, item: "tabua", x: 0, z: 0, bottom: 3, top: 3.2, restBottom: 0, placedAt: now, nail: null, angle: 0 };
  const info = shaman.supportInfo([obj], [], 0, 0, null, undefined, now + 100);
  assert.strictEqual(info.movingSupport, true, "a tábua caindo é o apoio mais alto: espera pousar");
  assert.strictEqual(shaman.plankLanded(obj, now + 100), false, "ainda caindo");
  assert.strictEqual(shaman.plankLanded(obj, now + 1000), true, "1 s depois, pousou");
});

// ---------- 4. prego vermelho fixa a tábua no lugar ----------
// A tábua de prego vermelho não se mexe nem gira — nem quando o apoio
// de baixo some (o prego segura ela no alto até o fim do mapa).
test("prego vermelho: fixa a tábua (não cai, não gira, não desce)", () => {
  const now = 5000000;
  const objects = [
    { id: 1, item: "caixa", x: 1, z: 1, bottom: 0, top: 1.0 },
    { id: 2, item: "tabua", x: 1, z: 1, bottom: 1.0, top: 1.2, nail: { dx: 0, dz: 0, color: "red" }, fixed: true, placedAt: now },
  ];
  // a caixa de baixo sumiu: a tábua pregada fica no alto
  const rest = objects.slice(1);
  const changed = shaman.recomputeTops(rest, [], now + 1000);
  assert.strictEqual(changed, false, "a tábua de prego vermelho não se mexeu");
  assert.strictEqual(rest[0].bottom, 1.0);
  assert.strictEqual(rest[0].top, 1.2);
  // o topo dela é o topo guardado (não balança, não cai)
  assert.strictEqual(shaman.plankCurrentTop(rest[0], now + 1000), 1.2);
  assert.strictEqual(shaman.plankLanded(rest[0], now + 1000), true, "com prego, não cai");
});

// ---------- 5. prego amarelo balança em volta do ponto (sem cair) ----------
// A tábua de prego amarelo gira em volta do prego como um pêndulo: o
// topo no prego é o mais alto e as pontas sobem/descem com o balanço.
// Ela NÃO cai (o prego segura) e NÃO desce quando o apoio some.
test("prego amarelo: balança em volta do ponto sem cair", () => {
  const now = 5000000;
  // o balanço é um pêndulo: ângulo = amplitude * sin(velocidade * idade)
  assert.strictEqual(P.plankSwingAngle(0, 0.5, 1.5), 0, "no começo, o balanço é zero");
  assert.ok(Math.abs(P.plankSwingAngle(0.5, 0.5, 1.5) - 0.5 * Math.sin(0.75)) < 0.001);
  assert.ok(Math.abs(P.plankSwingAngle(1, 0.5, 1.5)) <= 0.5, "o balanço nunca passa da amplitude");
  // a amplitude: sem folga embaixo do prego, quase não balança; com
  // folga, balança até 0,6 rad (~34°)
  assert.strictEqual(P.plankSwingAmp(0, 1.5), 0, "sem folga, não balança");
  assert.ok(P.plankSwingAmp(0.2, 1.5) > 0 && P.plankSwingAmp(0.2, 1.5) < 0.6, "pouca folga, balança pouco");
  assert.strictEqual(P.plankSwingAmp(5, 1.5), P.PLANK_SWING_MAX, "muita folga, balança até o máximo (0,6 rad)");
  // o topo na tábua balançando: no prego é o topo; na ponta, sobe/desce
  const swing = { pivotX: 0, pivotZ: 0, axisX: 1, axisZ: 0, top0: 1.2, h: 0.2, amp: 0.5, rate: 1.5, placedAt: now };
  const p = { kind: "tabua", x: 0, z: 0, w: 3, d: 0.8, top: 1.2, swing };
  assert.ok(Math.abs(P.platformTopAt(p, 0, 0, now) - 1.2) < 0.001, "no prego, o topo é 1,2");
  const topEnd = P.platformTopAt(p, 1.5, 0, now + 500);
  assert.ok(topEnd > 1.2, "na ponta, com o balanço, o topo sobe");
  // a tábua amarela não desce quando o apoio de baixo some
  const objects = [
    { id: 1, item: "caixa", x: 1, z: 1, bottom: 0, top: 1.0 },
    { id: 2, item: "tabua", x: 1, z: 1, bottom: 1.0, top: 1.2, nail: { dx: 0, dz: 0, color: "yellow" }, fixed: false, placedAt: now },
  ];
  const rest = objects.slice(1);
  assert.strictEqual(shaman.recomputeTops(rest, [], now + 1000), false, "a tábua amarela não desce (o prego segura)");
  assert.strictEqual(rest[0].bottom, 1.0);
});

// ---------- 6. pregar tábua na outra continua funcionando ----------
// A junta continua colocando o prego onde as tábuas se encostam — e a
// tábua pregada na outra fica fixa (não cai).
test("tábua na outra: o prego vai na junta e a estrutura fica fixa", () => {
  const objects = [];
  // 1ª tábua no chão (pregada no meio)
  const p1 = shaman.placeOn(objects, [], "tabua", 0, 0);
  objects.push({ id: 1, item: "tabua", x: 0, z: 0, angle: 0, nail: { dx: 0, dz: 0, color: "red" }, fixed: true, ...p1 });
  // 2ª tábua encostada na 1ª (em linha, na beira): o prego vai na junta
  // (o meio entre as beiras que se encostam) — fora do centro da tábua
  const nail = shaman.nailFor(objects, "tabua", 1.5, 0, 0);
  assert.ok(nail, "a 2ª tábua ganha prego");
  assert.ok(Math.abs(nail.dx) >= 0.5, "o prego está fora do centro, na junta");
  assert.ok(Math.abs(nail.dx) <= 1.5, "o prego está dentro da tábua");
  assert.ok(Math.abs(1.5 + nail.dx - 0.75) < 0.001, "o prego fica no meio entre as beiras (x=0,75)");
  // a tábua pregada na outra apoia nela (não no chão)
  const p2 = shaman.placeOn(objects, [], "tabua", 1.5, 0);
  assert.ok(Math.abs(p2.bottom - 0.2) < 0.001, "a 2ª tábua apoia na 1ª (topo 0,2)");
});

// ---------- 7. tábua não atravessa parede nem sai da arena ----------
// A tábua sem prego não pode ser solta em cima de uma parede (ela
// atravessaria a parede ao cair) — e o centro dela é preso para caber
// inteira na arena, girada ou não.
test("tábua: não atravessa parede e cabe inteira na arena", () => {
  const map4 = MAPS[3]; // Labirinto Verde (tem paredes no meio)
  // no meio do mapa 1, sem parede: não encosta em parede
  assert.strictEqual(P.plankOverlapsWall(MAPS[0], "tabua", 0, 0, 0), false);
  // em cima de uma parede do labirinto: encosta (não pode soltar sem prego)
  const wall = map4.walls && map4.walls[0];
  if (wall) {
    assert.strictEqual(P.plankOverlapsWall(map4, "tabua", wall.x, wall.z, 0), true, "em cima da parede, não pode soltar sem prego");
  }
  // o centro é preso: a tábua na beira da arena cabe inteira dentro
  const c = P.clampPlankCenter("tabua", 9.5, 0, 0);
  assert.ok(c.x + 1.5 <= 9.5, "a tábua cabe inteira na arena (não sai pela beira)");
  assert.ok(c.x - 1.5 >= -9.5);
  // girada a 45°, a tábua cabe inteira dentro (os 4 cantos dentro da arena)
  const c45 = P.clampPlankCenter("tabua", 9.5, 0, Math.PI / 4);
  const corners45 = P.rotatedRectCorners(c45.x, c45.z, 3, 0.8, Math.PI / 4);
  assert.ok(corners45.every((k) => Math.abs(k.x) <= 9.5 && Math.abs(k.z) <= 9.5), "girada a 45°, os 4 cantos cabem na arena");
  // no meio, não muda nada
  assert.deepStrictEqual(P.clampPlankCenter("tabua", 0, 0, 0), { x: 0, z: 0 });
});

// ---------- 8. tábua caindo empurra o coelho (sem atravessar) ----------
// O coelho no caminho da tábua caindo é empurrado para fora do retângulo
// dela — a saída é a de menor empurrão. Fora do retângulo, não empurra.
test("tábua caindo: empurra o coelho para fora (sem atravessar)", () => {
  const box = { x: 0, z: 0, w: 3, d: 0.8, angle: 0 };
  // o coelho no meio da tábua: é empurrado para a beira mais perto
  const exits = P.pushOutOfBox(0, 0, 0.35, box);
  assert.ok(exits.length >= 1, "tem saída para o coelho");
  // a 1ª saída é a de menor empurrão (o lado mais perto: a beira curta)
  const d0 = Math.hypot(exits[0].x - 0, exits[0].z - 0);
  assert.ok(d0 < 1, "a saída é perto (empurra para fora, não para longe)");
  // fora do retângulo, não empurra
  assert.deepStrictEqual(P.pushOutOfBox(5, 0, 0.35, box), []);
  // tábua girada: o empurrão é no quadro local dela (não atravessa)
  const exitsRot = P.pushOutOfBox(0, 0, 0.35, { x: 0, z: 0, w: 3, d: 0.8, angle: Math.PI / 4 });
  assert.ok(exitsRot.length >= 1, "girada, também empurra");
});

// ---------- 9. tábua fina também cai e balança ----------
// A física vale para a tábua normal e para a tábua fina (4,5 m).
test("tábua fina: também cai, gira e balança como a normal", () => {
  const now = 5000000;
  const thin = { kind: "tabua-fina", x: 0, z: 0, w: 4.5, d: 0.5, top: 3.15, bottom: 3, restBottom: 0, placedAt: now, nail: null };
  assert.strictEqual(P.platformTopAt(thin, 0, 0, now + 100), null, "caindo: não é apoio");
  assert.ok(Math.abs(P.platformTopAt(thin, 0, 0, now + 1000) - 0.15) < 0.001, "pousou: o topo é o chão + 0,15");
  assert.ok(Math.abs(P.plankFallY(3, 0, P.plankFallTime(3, 0)) - 0) < 0.001, "a fina cai igual à normal");
  const swing = { pivotX: 0, pivotZ: 0, axisX: 1, axisZ: 0, top0: 1.15, h: 0.15, amp: 0.5, rate: 1.5, placedAt: now };
  const p = { kind: "tabua-fina", x: 0, z: 0, w: 4.5, d: 0.5, top: 1.15, swing };
  assert.ok(Math.abs(P.platformTopAt(p, 0, 0, now) - 1.15) < 0.001, "a fina balança no prego");
});
