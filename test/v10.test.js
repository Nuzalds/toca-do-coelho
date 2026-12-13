// Testes da v10: 2 mapas novos (Céu e Nuvens, Noite e Lua), tábua fina,
// prego (no meio e na junta) e balão subindo.
const assert = require("node:assert");
const test = require("node:test");
const shaman = require("../server/shaman");
const P = require("../shared/physics");
const { MAPS } = require("../server/maps");
const { SHAMAN_ITEMS } = require("../shared/items");

// Os mapas novos existem e o jogo agora tem 7 mapas (v11 acrescentou o 7).
test("mapas 5 e 6 existem (jogo com 7 mapas)", () => {
  assert.strictEqual(MAPS.length, 7);
  const m5 = MAPS[4];
  const m6 = MAPS[5];
  assert.strictEqual(m5.id, 5);
  assert.strictEqual(m5.name, "Céu e Nuvens");
  assert.strictEqual(m6.id, 6);
  assert.strictEqual(m6.name, "Noite e Lua");
});

// Escada de cenouras: 5 no mapa 5 e 6 no mapa 6, todas por jogador.
test("cenouras fixas por jogador: 5 no mapa 5 e 6 no mapa 6", () => {
  assert.strictEqual(MAPS[4].carrots.length, 5);
  assert.strictEqual(MAPS[5].carrots.length, 6);
  // cada cenoura tem posição e está sobre uma plataforma (ou perto dela)
  for (const m of [MAPS[4], MAPS[5]]) {
    for (const c of m.carrots) {
      assert.ok(typeof c.x === "number" && typeof c.z === "number");
      assert.ok(typeof c.y === "number");
    }
  }
});

// Os vãos do mapa 5 são grandes demais para o pulo (o salto subindo
// chega a no máximo ~3,2 m): sem o xamã não dá para atravessar.
test("mapa 5: os vãos em X pedem ponte do xamã (maiores que o pulo subindo)", () => {
  const m5 = MAPS[4];
  const plats = m5.platforms;
  // distância entre centros de plataformas vizinhas na rota principal
  const route = [plats[0], plats[1], plats[2], plats[3], plats[4], plats[5]];
  let needsShaman = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i], b = route[i + 1];
    const gap = Math.hypot(b.x - a.x, b.z - a.z) - (a.w / 2 + b.w / 2);
    if (gap > 3.2) needsShaman++;
  }
  assert.ok(needsShaman >= 2, `esperava ao menos 2 vãos impossíveis sem ponte, achei ${needsShaman}`);
  // a toca fica na última plataforma, no alto
  assert.strictEqual(m5.hole.y, 4.6);
});

// Mapa 6: plataformas subindo, tochas acesas e a toca no alto.
test("mapa 6: plataformas em alturas diferentes, tochas e toca no alto", () => {
  const m6 = MAPS[5];
  const tops = m6.platforms.map((p) => p.top);
  assert.ok(Math.max(...tops) >= 5.0, "a plataforma mais alta tem que passar de 5 m");
  assert.ok(m6.torches && m6.torches.length >= 3, "tem que ter tochas");
  for (const t of m6.torches) {
    assert.ok(typeof t.x === "number" && typeof t.z === "number" && typeof t.y === "number");
  }
  assert.strictEqual(m6.hole.y, 5.2);
});

// Tábua fina: entra no menu do xamã (tecla 5) e é sólida.
test("tábua fina: item do xamã [5], sólida, 4,5 x 0,5", () => {
  const thin = SHAMAN_ITEMS.find((it) => it.id === "tabua-fina");
  assert.ok(thin, "tábua fina está no menu do xamã");
  assert.strictEqual(thin.key, "5");
  assert.ok(shaman.isSolidItem("tabua-fina"));
  assert.ok(shaman.isPlankItem("tabua-fina"));
  assert.deepEqual(shaman.SHAMAN_SOLID["tabua-fina"], { w: 4.5, d: 0.5, h: 0.15 });
  // as outras continuam sólidas
  assert.ok(shaman.isSolidItem("tabua"));
  assert.ok(shaman.isSolidItem("caixa"));
  assert.ok(shaman.isSolidItem("trampolim"));
  assert.ok(!shaman.isSolidItem("balao"));
});

// Prego no meio: tábua sozinha, sem nada encostado — prego no centro.
test("prego no meio: tábua sozinha ganha prego no centro (0, 0)", () => {
  assert.deepEqual(shaman.nailFor([], "tabua", 0, 0), { dx: 0, dz: 0 });
  assert.deepEqual(shaman.nailFor([], "tabua-fina", 2, -3), { dx: 0, dz: 0 });
  // item que não é tábua não tem prego
  assert.strictEqual(shaman.nailFor([], "caixa", 0, 0), null);
  assert.strictEqual(shaman.nailFor([], "balao", 0, 0), null);
});

// Prego na junta: tábua encostada em outra — o prego vai na junta.
test("prego na junta: tábua encostada em outra ganha prego na beira", () => {
  // tábua velha em (0, 0); tábua nova em (3, 0) — as pontas se encostam
  // (a tábua tem 3 de comprimento: de -1,5 a +1,5; a nova, de 1,5 a 4,5).
  const objects = [{ id: 1, item: "tabua", x: 0, z: 0, bottom: 0, top: 0.2 }];
  const nail = shaman.nailFor(objects, "tabua", 3, 0);
  assert.ok(nail, "tem prego");
  assert.ok(Math.abs(nail.dx - (-1.5)) < 0.01, `prego na junta (dx=-1,5), veio ${nail.dx}`);
  assert.strictEqual(nail.dz, 0);
  // tábua fina encostada na tábua normal: a junta também é a beira
  const nailThin = shaman.nailFor(objects, "tabua-fina", 3.75, 0);
  assert.ok(nailThin, "tem prego na junta da fina");
  assert.ok(Math.abs(nailThin.dx - (-2.25)) < 0.01, `prego na beira da fina (dx=-2,25), veio ${nailThin.dx}`);
  // tábua longe de tudo: prego no meio
  const nailFar = shaman.nailFor(objects, "tabua", -8, -8);
  assert.deepEqual(nailFar, { dx: 0, dz: 0 });
});

// Tábua pregada fica FIXA: o apoio de baixo sumiu e ela não desce.
test("tábua pregada fica fixa no alto mesmo sem o apoio de baixo", () => {
  const objects = [
    { id: 1, item: "caixa", x: 1, z: 1, bottom: 0, top: 1.0 },
    { id: 2, item: "tabua", x: 1, z: 1, bottom: 1.0, top: 1.2, fixed: true, nail: { dx: 0, dz: 0 } },
  ];
  // a caixa de baixo expirou (saiu da lista)
  const rest = objects.slice(1);
  const changed = shaman.recomputeTops(rest, []);
  assert.strictEqual(changed, false, "a tábua pregada não se mexeu");
  assert.strictEqual(rest[0].bottom, 1.0);
  assert.strictEqual(rest[0].top, 1.2);
  // sem prego, a mesma tábua CAI até o chão (v17: não teleporta — a queda
  // recomeça do lugar onde ela está e o descanso é o chão)
  const loose = [{ id: 2, item: "tabua", x: 1, z: 1, bottom: 1.0, top: 1.2, fixed: false }];
  const changedLoose = shaman.recomputeTops(loose, []);
  assert.strictEqual(changedLoose, true);
  assert.strictEqual(loose[0].restBottom, 0);
  assert.strictEqual(loose[0].bottom, 1.0);
  const tLandLoose = P.plankFallTime(loose[0].bottom, loose[0].restBottom);
  assert.ok(Math.abs(P.plankFallY(loose[0].bottom, loose[0].restBottom, tLandLoose) - 0) < 0.001);
});

// Balão subindo: começa em 2,2, sobe 0,7 por segundo e para em 6,0.
test("balão sobe: 2,2 no começo, 0,7/s, teto em 6,0", () => {
  assert.strictEqual(P.BALLOON_BASE_TOP, 2.2);
  assert.strictEqual(P.BALLOON_RISE_PER_SECOND, 0.7);
  assert.strictEqual(P.BALLOON_MAX_TOP, 6.0);
  assert.strictEqual(P.balloonTop(0), 2.2);
  assert.ok(Math.abs(P.balloonTop(1) - 2.9) < 0.001);
  assert.ok(Math.abs(P.balloonTop(5) - 5.7) < 0.001);
  assert.strictEqual(P.balloonTop(10), 6.0);
  assert.strictEqual(P.balloonTop(100), 6.0);
  assert.strictEqual(P.balloonTop(-1), 2.2);
  const placedAt = 1000000;
  assert.strictEqual(P.balloonTopAt(placedAt, placedAt), 2.2);
  assert.ok(Math.abs(P.balloonTopAt(placedAt, placedAt + 2000) - 3.6) < 0.001);
});

// Tábua no balão: placeOn devolve ridesBalloon e ela sobe com ele.
test("tábua no balão sobe junto com ele", () => {
  const now = 5000000;
  const objects = [];
  // Balão colocado agora (o servidor coloca o balão direto, com topo
  // 2,2 — placeOn é só para as peças sólidas): topo 2,2.
  objects.push({ id: 1, item: "balao", x: 0, z: 0, placedAt: now, bottom: 0, top: 2.2 });
  // tábua em cima do balão: apoia no topo dele e viaja com ele
  const plank = shaman.placeOn(objects, [], "tabua", 0, 0, now);
  assert.strictEqual(plank.ridesBalloon, 1);
  assert.strictEqual(plank.bottom, 2.2);
  assert.ok(Math.abs(plank.top - 2.4) < 0.001, `topo ${plank.top}`);
  objects.push({ id: 2, item: "tabua", x: 0, z: 0, fixed: false, ridesBalloon: 1, ...plank });
  // 5 s depois o balão está em 5,7 e a tábua subiu junto
  const changed = shaman.recomputeTops(objects, [], now + 5000);
  assert.strictEqual(changed, true);
  assert.ok(Math.abs(objects[1].bottom - 5.7) < 0.001, `tábua subiu para ${objects[1].bottom}`);
  assert.ok(Math.abs(objects[1].top - 5.9) < 0.001);
  // balão sumiu: a tábua perde o apoio e CAI até o chão (v17: a queda
  // recomeça do lugar onde ela está — o descanso é o chão)
  const rest = [objects[1]];
  const dropped = shaman.recomputeTops(rest, [], now + 6000);
  assert.strictEqual(dropped, true);
  assert.strictEqual(rest[0].ridesBalloon, null);
  assert.strictEqual(rest[0].restBottom, 0);
  assert.strictEqual(rest[0].bottom, 5.7); // ainda caindo de 5,7
  const tLandDrop = P.plankFallTime(rest[0].bottom, rest[0].restBottom);
  assert.ok(Math.abs(P.plankFallY(rest[0].bottom, rest[0].restBottom, tLandDrop) - 0) < 0.001);
});

// Tábua fina empilha como as outras: em cima de caixa e de tábua.
test("tábua fina empilha: em cima de caixa e de tábua", () => {
  const objects = [];
  let p = shaman.placeOn(objects, [], "caixa", 1, 1);
  assert.deepEqual(p, { bottom: 0, top: 1.0, ridesBalloon: null });
  objects.push({ id: 1, item: "caixa", x: 1, z: 1, ...p });
  p = shaman.placeOn(objects, [], "tabua-fina", 1, 1);
  assert.strictEqual(p.ridesBalloon, null);
  assert.strictEqual(p.bottom, 1.0);
  assert.ok(Math.abs(p.top - 1.15) < 0.001, `topo ${p.top}`);
  objects.push({ id: 2, item: "tabua-fina", x: 1, z: 1, ...p });
  p = shaman.placeOn(objects, [], "tabua", 1, 1);
  assert.strictEqual(p.ridesBalloon, null);
  assert.strictEqual(p.bottom, 1.15);
  assert.ok(Math.abs(p.top - 1.35) < 0.001, `topo ${p.top}`);
});
