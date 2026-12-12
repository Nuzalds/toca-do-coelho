// Testes do NOVO SISTEMA DE CENOURAS (node --test test/).
// Regra da dona (v6+cenouras): cenouras FIXAS, em lugar difícil, e cada
// jogador pode pegar cada cenoura (coleta por jogador). Quantidade cresce
// por mapa — 1 no mapa 1, 2 no mapa 2, 3 no mapa 3, 4 no mapa 4 — para
// cada mapa demorar mais que o anterior. Não muda: cenoura vale 1 ponto,
// primeiro na toca +2, mapa dura 120 s (v7, era 60 s) ou 15 s depois do
// primeiro entrar.
const assert = require("node:assert");
const test = require("node:test");
const logic = require("../server/logic");
const { MAPS } = require("../server/maps");
const P = require("../shared/physics");

test("quantidade de cenouras cresce por mapa: 1, 2, 3, 4, 5, 6, 7", () => {
  assert.deepEqual(MAPS.map((m) => m.carrots.length), [1, 2, 3, 4, 5, 6, 7]);
  for (let i = 1; i < MAPS.length; i++) {
    assert.ok(MAPS[i].carrots.length > MAPS[i - 1].carrots.length,
      `mapa ${i + 1} tem que ter mais cenouras que o mapa ${i}`);
  }
});

test("cenouras em pontos FIXOS e difíceis (as posições são as do mapa)", () => {
  const expected = {
    1: [[7, -6]], // margem norte, do outro lado da lava
    2: [[0, -4], [3, -7]], // ilhas 4 e 5, no meio e no fim do caminho
    3: [[-6, 6], [6, 6], [0, 2]], // uma de cada lado + em cima da pedrinha
    4: [[8, -8], [-7, -7], [7, -3], [-4, 7]], // cantos e corredores do labirinto
    5: [[0, 4.5], [0, -0.5], [-5.5, -4.5], [4.5, 0.5], [0, -4.5]], // uma por plataforma do caminho (A, B, D, G, E)
    6: [[0, 4.5], [4, 3], [-2, 1], [4, -2], [-3, -5], [4, -1]], // uma por plataforma do caminho (A, B, C, D, E) + lateral G
    7: [[0, 5], [4, 2], [0, -1], [4, -3.5], [0, -6], [4, -8], [0, -8]], // uma por plataforma do caminho de gelo (A–G)
  };
  for (const m of MAPS) {
    assert.deepEqual(
      m.carrots.map((c) => [c.x, c.z]),
      expected[m.id],
      `cenouras do mapa ${m.id} mudaram de lugar`
    );
    // lugar difícil: nunca na lava, num buraco ou dentro de parede
    for (const c of m.carrots) {
      assert.equal(P.inLava(m, c.x, c.z, 0), false, `cenoura na lava no mapa ${m.id}`);
      assert.equal(P.inPit(m, c.x, c.z, -1), false, `cenoura num buraco no mapa ${m.id}`);
      assert.equal(P.hitsWall(m, c.x, c.z, 0.3), false, `cenoura dentro de parede no mapa ${m.id}`);
    }
  }
  // mapa 2: as cenouras ficam EM CIMA das ilhas (precisa pular o caminho)
  const m2 = MAPS[1];
  for (const c of m2.carrots) {
    const onIsland = (m2.platforms || []).some((p) =>
      P.pointInCenteredRect(c.x, c.z, p.x, p.z, p.w, p.d) && Math.abs(c.y - (p.top + 0.35)) < 0.01);
    assert.ok(onIsland, `cenoura (${c.x},${c.z}) do mapa 2 não está em cima de uma ilha`);
  }
  // mapa 3: a cenoura do meio fica em cima da pedrinha (precisa pular)
  const m3 = MAPS[2];
  const mid = m3.carrots.find((c) => c.x === 0 && c.z === 2);
  assert.ok(mid && Math.abs(mid.y - 1.35) < 0.01, "cenoura do meio do mapa 3 tem que estar na pedrinha (y 1,35)");
});

test("coleta POR JOGADOR: a mesma cenoura vale para cada um (e só uma vez por jogador)", () => {
  const ana = logic.createPlayer("Ana");
  const beto = logic.createPlayer("Beto");
  // Ana pega a cenoura 1: +1 ponto
  assert.equal(logic.canPickCarrot(ana, 1), true);
  assert.equal(logic.awardCarrot(ana, 1), true);
  assert.equal(ana.score, 1);
  assert.equal(ana.carrots, 1);
  // Ana NÃO pega a mesma de novo (não pontua duas vezes a mesma)
  assert.equal(logic.canPickCarrot(ana, 1), false);
  assert.equal(logic.awardCarrot(ana, 1), false);
  assert.equal(ana.score, 1);
  // Beto AINDA PODE pegar a MESMA cenoura: +1 ponto para ele também
  assert.equal(logic.canPickCarrot(beto, 1), true);
  assert.equal(logic.awardCarrot(beto, 1), true);
  assert.equal(beto.score, 1);
  // Ana pode pegar outra cenoura (não há limite de quantas carregar)
  assert.equal(logic.canPickCarrot(ana, 2), true);
  assert.equal(logic.awardCarrot(ana, 2), true);
  assert.equal(ana.score, 2);
});

test("toca: precisa ter pegado pelo menos 1 cenoura no mapa; conta uma só vez", () => {
  const p = logic.createPlayer("Ana");
  assert.equal(logic.canEnterHole(p), false, "sem cenoura não entra na toca");
  logic.awardCarrot(p, 1);
  assert.equal(logic.canEnterHole(p), true, "com 1 cenoura já pode entrar");
  const pos = logic.awardHoleEntry(p, 0);
  assert.equal(pos, 1);
  assert.equal(p.score, 3, "1 da cenoura + 2 de bônus por ser o primeiro");
  assert.equal(logic.canEnterHole(p), false, "depois de entrar, não conta de novo");
  // Mesmo depois de entrar, ainda pode pegar outras cenouras do mapa
  assert.equal(logic.canPickCarrot(p, 2), true);
});

test("mapa 4 (labirinto): dá para pegar as 4 cenouras e chegar à toca", () => {
  const m = MAPS[3];
  // BFS numa grade de 0,5 (paredes bloqueiam), como no teste do labirinto
  function pathLength(from, to) {
    const step = 0.5;
    const key = (x, z) => `${Math.round(x / step)},${Math.round(z / step)}`;
    const dist = new Map([[key(from.x, from.z), 0]]);
    const queue = [{ x: from.x, z: from.z }];
    while (queue.length) {
      const cur = queue.shift();
      const d = dist.get(key(cur.x, cur.z));
      if (Math.hypot(cur.x - to.x, cur.z - to.z) < 1) return d * step;
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const nx = cur.x + dx, nz = cur.z + dz;
        if (nx < -9.5 || nx > 9.5 || nz < -9.5 || nz > 9.5) continue;
        if (P.hitsWall(m, nx, nz, 0.35)) continue;
        const k = key(nx, nz);
        if (!dist.has(k)) { dist.set(k, d + 1); queue.push({ x: nx, z: nz }); }
      }
    }
    return null;
  }
  let from = m.spawn;
  let total = 0;
  for (const c of m.carrots) {
    const len = pathLength(from, c);
    assert.ok(len !== null, `cenoura (${c.x},${c.z}) inalcançável no labirinto`);
    total += len;
    from = c;
  }
  const last = pathLength(from, m.hole);
  assert.ok(last !== null, "da última cenoura não dá para chegar à toca");
  total += last;
  assert.ok(total >= 50, `caminho total do labirinto curto demais: ${total} (pede 50+)`);
});
