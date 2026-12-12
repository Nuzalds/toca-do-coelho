// Testes da v11: mapa de gelo (7), cenoura dourada (3 pontos) e sons.
const assert = require("node:assert");
const test = require("node:test");
const logic = require("../server/logic");
const { MAPS } = require("../server/maps");
const TocaSounds = require("../client/sounds");

// Mapa 7 existe: Lago Congelado, gelo (escorrega), 7 cenouras.
test("mapa 7 existe: Lago Congelado, escorregadio, 7 cenouras", () => {
  assert.strictEqual(MAPS.length, 7);
  const m7 = MAPS[6];
  assert.strictEqual(m7.id, 7);
  assert.strictEqual(m7.name, "Lago Congelado");
  assert.strictEqual(m7.slippery, true);
  assert.strictEqual(m7.carrots.length, 7);
  // os outros mapas não escorregam
  for (const m of MAPS.slice(0, 6)) assert.strictEqual(m.slippery, undefined, `mapa ${m.id} não pode escorregar`);
  // a toca congelada fica na última plataforma, no alto
  assert.strictEqual(m7.hole.y, 3.2);
  // as plataformas sobem em degraus que o pulo alcança (0,5 por vez)
  const tops = m7.platforms.map((p) => p.top);
  for (let i = 1; i < tops.length - 1; i++) {
    assert.ok(tops[i] - tops[i - 1] <= 0.6, `degrau ${i} alto demais: ${tops[i - 1]} -> ${tops[i]}`);
  }
});

// Cenoura dourada: uma por mapa, num lugar fixo, com posição.
test("cenoura dourada: uma por mapa, em lugar fixo e difícil", () => {
  for (const m of MAPS) {
    assert.ok(m.goldenCarrot, `mapa ${m.id} precisa da cenoura dourada`);
    assert.ok(typeof m.goldenCarrot.x === "number");
    assert.ok(typeof m.goldenCarrot.z === "number");
    assert.ok(typeof m.goldenCarrot.y === "number");
    // a dourada não é uma das normais (posição diferente)
    const same = m.carrots.some((c) => c.x === m.goldenCarrot.x && c.z === m.goldenCarrot.z);
    assert.ok(!same, `dourada do mapa ${m.id} não pode estar no mesmo lugar que uma normal`);
  }
});

// Dourada vale 3 pontos (a normal vale 1); a moeda é +1 do mesmo jeito
// e conta para entrar na toca como as outras.
test("dourada vale 3 pontos, moeda +1, conta para a toca", () => {
  const ana = logic.createPlayer("Ana");
  assert.equal(logic.awardCarrot(ana, 101, 3), true);
  assert.equal(ana.score, 3);
  assert.equal(ana.mapScore, 3);
  assert.equal(ana.carrots, 1); // uma cenoura coletada (não 3)
  assert.equal(ana.takenCarrots.size, 1);
  assert.equal(logic.canEnterHole(ana), true); // a dourada conta para a toca
  // a mesma dourada não pontua duas vezes
  assert.equal(logic.awardCarrot(ana, 101, 3), false);
  assert.equal(ana.score, 3);
  // normal continua valendo 1
  const beto = logic.createPlayer("Beto");
  assert.equal(logic.awardCarrot(beto, 201), true);
  assert.equal(beto.score, 1);
  assert.equal(beto.mapScore, 1);
  assert.equal(beto.carrots, 1);
});

// Sons: os 6 efeitos existem, com notas, e a dourada é especial (mais
// notas e mais longa que a cenoura normal).
test("sons: 6 efeitos, com notas, dourada especial", () => {
  for (const name of ["jump", "carrot", "golden", "hole", "victory", "click"]) {
    const notes = TocaSounds.notesFor(name);
    assert.ok(Array.isArray(notes) && notes.length >= 1, `som ${name} precisa de notas`);
    for (const n of notes) {
      assert.ok(n.f > 0, `nota de ${name} precisa de frequência`);
      assert.ok(n.d > 0, `nota de ${name} precisa de duração`);
      assert.ok(n.t >= 0, `nota de ${name} precisa de início`);
    }
  }
  // som que não existe: null
  assert.strictEqual(TocaSounds.notesFor("inexistente"), null);
  // dourada: 4 notas (a normal tem 2) e dura mais
  const golden = TocaSounds.notesFor("golden");
  const carrot = TocaSounds.notesFor("carrot");
  assert.strictEqual(golden.length, 4);
  assert.strictEqual(carrot.length, 2);
  const dur = (notes) => Math.max(...notes.map((n) => n.t + n.d));
  assert.ok(dur(golden) > dur(carrot), "a dourada tem que durar mais que a normal");
  // vitória: fanfarra de 4 notas, a última mais longa
  const victory = TocaSounds.notesFor("victory");
  assert.strictEqual(victory.length, 4);
  assert.ok(victory[3].d > victory[0].d, "a última nota da vitória é a mais longa");
});

// Som mudo: com Game.musicMuted, nada toca (e não quebra sem Game).
test("sons obedecem ao mudo", () => {
  // sem Game no node: não está mudo, e sem áudio o playSound registra
  // e devolve true (o log só existe no navegador).
  assert.strictEqual(TocaSounds.isMuted(), false);
  assert.strictEqual(TocaSounds.playSound("carrot"), true);
  assert.strictEqual(TocaSounds.playSound("inexistente"), false);
  // com o mudo ligado, nada toca
  global.Game = { musicMuted: true };
  assert.strictEqual(TocaSounds.isMuted(), true);
  assert.strictEqual(TocaSounds.playSound("carrot"), false);
  assert.strictEqual(TocaSounds.playSound("jump"), false);
  delete global.Game;
  assert.strictEqual(TocaSounds.isMuted(), false);
});
