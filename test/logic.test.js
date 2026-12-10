// Testes das regras do Toca do Coelho (node --test test/).
const assert = require("node:assert");
const test = require("node:test");
const logic = require("../server/logic");
const { MAPS, JUMP_VELOCITY, WINGS_MAX_Y } = require("../server/maps");
const P = require("../shared/physics");
const { SHAMAN_ITEMS } = require("../shared/items");

function player(name) {
  const p = logic.createPlayer(name);
  p.nickname = name;
  return p;
}

test("cenoura vale 1 ponto (e 1 cenoura na moeda)", () => {
  const p = player("Ana");
  logic.awardCarrot(p);
  assert.equal(p.score, 1);
  assert.equal(p.carrots, 1);
  assert.equal(p.mapScore, 1);
  assert.equal(p.hasCarrot, true);
});

test("só o PRIMEIRO a entrar na toca ganha +2 de bônus", () => {
  const a = player("Ana"), b = player("Beto"), c = player("Cris");
  const posA = logic.awardHoleEntry(a, 0);
  const posB = logic.awardHoleEntry(b, 1);
  const posC = logic.awardHoleEntry(c, 2);
  assert.equal(posA, 1);
  assert.equal(posB, 2);
  assert.equal(posC, 3);
  assert.equal(a.score, 2); // só o 1º ganha o bônus
  assert.equal(b.score, 0);
  assert.equal(c.score, 0);
  // ordem de chegada registrada no placar
  assert.deepEqual(a.arrivals, [1]);
  assert.deepEqual(b.arrivals, [2]);
  assert.deepEqual(c.arrivals, [3]);
});

test("placar: pontos, média por mapa e melhor chegada; líder em 1º", () => {
  const a = player("Ana"), b = player("Beto");
  a.score = 5; a.mapsPlayed = 2; a.arrivals = [1, 2]; a.carrots = 5;
  b.score = 3; b.mapsPlayed = 2; b.arrivals = [2, 1]; b.carrots = 3;
  const board = logic.scoreboard([b, a]);
  assert.equal(board[0].nickname, "Ana");
  assert.equal(board[0].media, 2.5);
  assert.equal(board[0].melhorChegada, 1);
  assert.equal(board[1].media, 1.5);
  assert.equal(logic.averagePoints({ score: 7, mapsPlayed: 3 }), 2.3);
});

test("campeão do mapa vira o xamã do próximo; sem campeão, mantém o atual", () => {
  const a = player("Ana"), b = player("Beto");
  a.mapScore = 4; b.mapScore = 2;
  assert.equal(logic.mapWinner([a, b]).nickname, "Ana");
  assert.equal(logic.chooseShaman([a, b], logic.mapWinner([a, b]), "Beto"), "Ana");
  assert.equal(logic.chooseShaman([a, b], null, "Beto"), "Beto");
  assert.equal(logic.chooseShaman([a, b], null, null), "Ana"); // mapa 1: primeiro jogador
});

test("loja: sem cenouras não compra; comprando, gasta só a moeda (não o ranking)", () => {
  const p = player("Ana");
  let r = logic.buyItem(p, "hat", "coroa"); // 10 cenouras
  assert.equal(r.ok, false);
  p.carrots = 10; p.score = 10;
  r = logic.buyItem(p, "hat", "coroa");
  assert.equal(r.ok, true);
  assert.equal(p.carrots, 0);
  assert.equal(p.score, 10); // o ranking não diminui
  assert.equal(p.appearance.hat, "coroa");
  // comprar de novo só equipa (não cobra 2 vezes)
  p.carrots = 5;
  r = logic.buyItem(p, "hat", "coroa");
  assert.equal(r.ok, true);
  assert.equal(p.carrots, 5);
  // equipar item que não tem dá erro
  assert.equal(logic.equipItem(p, "wings", "borboleta").ok, false);
});

test("sala: no máximo 10 jogadores", () => {
  assert.equal(logic.roomIsFull(9), false);
  assert.equal(logic.roomIsFull(10), true);
  assert.equal(logic.totalMaps(), 5);
});

test("5 mapas: toca em posição diferente em cada um", () => {
  assert.equal(MAPS.length, 5);
  const holes = MAPS.map((m) => `${m.hole.x},${m.hole.z}`);
  assert.equal(new Set(holes).size, 5);
  for (const m of MAPS) {
    assert.ok(m.carrots.length >= 2, `mapa ${m.id} precisa de cenouras`);
    assert.ok(m.spawn, `mapa ${m.id} precisa de spawn`);
  }
});

test("cenouras nunca nascem na lava, num buraco ou dentro de parede", () => {
  for (const m of MAPS) {
    for (const c of m.carrots) {
      assert.equal(P.inLava(m, c.x, c.z, 0), false, `cenoura na lava no mapa ${m.id}`);
      assert.equal(P.inPit(m, c.x, c.z, -1), false, `cenoura num buraco no mapa ${m.id}`);
      assert.equal(P.hitsWall(m, c.x, c.z, 0.3), false, `cenoura dentro de parede no mapa ${m.id}`);
    }
    assert.equal(P.hitsWall(m, m.hole.x, m.hole.z, 0.3), false, `toca dentro de parede no mapa ${m.id}`);
  }
});

test("mapa 4: a toca no alto NÃO é alcançável pulando nem voando — só com o xamã", () => {
  const m4 = MAPS[3];
  const apex = P.jumpApex(JUMP_VELOCITY, m4.gravity);
  assert.ok(apex < m4.hole.y, `pulo (${apex}) não alcança o platô (${m4.hole.y})`);
  assert.ok(WINGS_MAX_Y < m4.hole.y, `asas (até ${WINGS_MAX_Y}) não alcançam o platô`);
  // 2 caixas empilhadas (2,0) + pulo (1,45) alcançam 3,0
  assert.ok(2.0 + apex >= m4.hole.y, "2 caixas + pulo alcançam a toca");
  // balão (2,2) + pulo também
  assert.ok(2.2 + apex >= m4.hole.y, "balão + pulo alcançam a toca");
});

test("mapa 1: as pedras sobre a lava ficam a distância de pulo", () => {
  const m1 = MAPS[0];
  // atravessar: da borda (z=2) até a pedra 1, entre pedras, até a outra borda (z=-2)
  const jumpDistance = 5 * (2 * JUMP_VELOCITY / m1.gravity); // velocidade * tempo no ar
  const stones = m1.platforms.map((p) => p.z).sort((a, b) => b - a);
  let prev = 2; // borda sul da lava
  for (const z of stones) {
    assert.ok(prev - (z + 1) <= jumpDistance, `pedra em z=${z} longe demais`);
    prev = z - 1;
  }
  assert.ok(prev - (-2) <= jumpDistance, "última pedra longe da borda norte");
});

test("mapa 5 (labirinto): dá para chegar do início até as cenouras e até a toca", () => {
  const m5 = MAPS[4];
  // BFS numa grade de 0,5 sobre o mapa (paredes bloqueiam)
  function reachable(from, to) {
    const step = 0.5, N = 38;
    const key = (x, z) => `${Math.round(x / step)},${Math.round(z / step)}`;
    const seen = new Set([key(from.x, from.z)]);
    const queue = [{ x: from.x, z: from.z }];
    while (queue.length) {
      const cur = queue.shift();
      if (Math.hypot(cur.x - to.x, cur.z - to.z) < 1) return true;
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const nx = cur.x + dx, nz = cur.z + dz;
        if (nx < -9.5 || nx > 9.5 || nz < -9.5 || nz > 9.5) continue;
        if (P.hitsWall(m5, nx, nz, 0.35)) continue;
        const k = key(nx, nz);
        if (!seen.has(k)) { seen.add(k); queue.push({ x: nx, z: nz }); }
      }
    }
    return false;
  }
  for (const c of m5.carrots) {
    assert.ok(reachable(m5.spawn, c), `cenoura (${c.x},${c.z}) inalcançável no labirinto`);
    assert.ok(reachable(c, m5.hole), `da cenoura (${c.x},${c.z}) não dá para chegar à toca`);
  }
});

test("física: pulo, pouso em plataforma e lava", () => {
  assert.ok(Math.abs(P.jumpApex(8, 22) - 1.45) < 0.02);
  assert.ok(P.jumpApex(8, 8) > 3.5, "na lua o pulo é bem mais alto");
  const plats = [{ x: 0, z: 0, w: 3, d: 3, top: 1.0 }];
  assert.equal(P.landingTop(plats, 0, 0, 1.2, 0.8), 1.0);
  assert.equal(P.landingTop(plats, 5, 5, 1.2, 0.8), null);
  const m1 = MAPS[0];
  assert.equal(P.inLava(m1, 0, 0, 0), true);
  assert.equal(P.inLava(m1, 0, 5, 0), false);
  assert.equal(P.inLava(m1, 0, 0, 1), false, "em cima de plataforma não queima");
});

test("lava: pular da pedra a 60 fps não queima (bug da rodada 6)", () => {
  // A 60 fps o coelho sobe ~0,12 por quadro: no 2º quadro do pulo ele já
  // estava 0,25 acima do topo da pedra (fora da tolerância de 0,15 do
  // standingOn) e ainda abaixo de y = 0,5 — queimava ao pular da própria
  // pedra. abovePlatform protege o pulo inteiro enquanto houver pedra embaixo.
  const m1 = MAPS[0];
  const stone = [{ x: 2, z: 0, w: 2, d: 2, top: 0.2 }];
  const burns = (x, z, y) => P.inLava(m1, x, z, y) && !P.abovePlatform(stone, x, z, y);
  // subida do pulo da pedra, quadro a quadro a 60 fps
  let y = 0.2, vy = 8;
  for (let i = 0; i < 45; i++) {
    vy -= 22 / 60; y += vy / 60;
    assert.equal(burns(2, 0, y), false, `queimou no quadro ${i} da subida (y=${y.toFixed(2)})`);
    if (y <= 0.2 && i > 5) break; // pousou de volta
  }
  // descida para a pedra a 60 fps (vy ~ -6): nenhum quadro queima
  y = 0.6; vy = -6;
  for (let i = 0; i < 10; i++) {
    y += vy / 60;
    assert.equal(burns(2, 0, y), false, `queimou na descida para a pedra (y=${y.toFixed(2)})`);
    if (y <= 0.2) break;
  }
  // parado sobre a pedra não queima
  assert.equal(burns(2, 0, 0.2), false);
  // quem sai da pedra e cai na lava continua queimando
  assert.equal(burns(4.5, 0, 0.2), true, "fora da pedra, na lava, tem que queimar");
  assert.equal(burns(0, 0, 0), true, "no meio da lava, sem pedra, tem que queimar");
});

test("itens do xamã existem e são 4 ferramentas de ajuda", () => {
  const ids = SHAMAN_ITEMS.map((i) => i.id);
  assert.deepEqual(ids, ["tabua", "caixa", "balao", "trampolim"]);
});
