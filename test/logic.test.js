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
  assert.equal(m4.hole.y, 3.3, "platô da toca subiu para 3,3 na v4");
  const apex = P.jumpApex(JUMP_VELOCITY, m4.gravity);
  assert.ok(apex < m4.hole.y, `pulo (${apex}) não alcança o platô (${m4.hole.y})`);
  assert.ok(WINGS_MAX_Y < m4.hole.y, `asas (até ${WINGS_MAX_Y}) não alcançam o platô`);
  // 1 caixa só (1,0) + pulo (1,45) = 2,45 NÃO alcança 3,3
  assert.ok(1.0 + apex < m4.hole.y, "1 caixa + pulo não basta");
  // 2 caixas empilhadas (2,0) + pulo (1,45) = 3,45 alcançam 3,3
  assert.ok(2.0 + apex >= m4.hole.y, "2 caixas empilhadas + pulo alcançam a toca");
  // balão (2,2) + pulo também
  assert.ok(2.2 + apex >= m4.hole.y, "balão + pulo alcançam a toca");
});

test("mapa 1: o lago de lava é mais largo que 1 pulo, mas a cadeia de pedras atravessa", () => {
  const m1 = MAPS[0];
  const jumpDistance = 5 * (2 * JUMP_VELOCITY / m1.gravity); // velocidade * tempo no ar
  const lake = m1.lava[0];
  assert.ok(lake.d > jumpDistance, `lago (${lake.d}) tem que ser mais largo que 1 pulo (${jumpDistance.toFixed(2)})`);
  // pedras em diagonal, da borda sul até a borda norte
  const stones = [...m1.platforms].sort((a, b) => b.z - a.z);
  assert.ok(stones.length >= 5, "v4: pelo menos 5 pedras");
  for (const s of stones) assert.ok(s.w <= 1.5 && s.d <= 1.5, "pedras menores na v4");
  let prev = stones[0];
  const southEdge = lake.z + lake.d;
  const entryGap = southEdge - (prev.z + prev.d / 2);
  assert.ok(entryGap <= jumpDistance, `entrada na 1ª pedra longe demais (${entryGap})`);
  for (let i = 1; i < stones.length; i++) {
    const s = stones[i];
    const gap = Math.hypot(s.x - prev.x, s.z - prev.z) - 1.4;
    assert.ok(gap <= jumpDistance, `pedra (${s.x},${s.z}) longe demais (vão ${gap.toFixed(2)})`);
    // o pulo tem que ser numa das 8 direções que o jogador consegue
    // segurar no teclado (reto ou diagonal 45°): o zigue-zague 3,-2 da
    // v4 inicial pedia 57° e o coelho errava a pedra (rodada 4)
    const dx = Math.abs(s.x - prev.x), dz = Math.abs(s.z - prev.z);
    assert.ok(Math.abs(dx - dz) < 0.01 || dx < 0.01 || dz < 0.01,
      `pedra (${s.x},${s.z}) fora das 8 direções (deslocamento ${dx.toFixed(2)},${dz.toFixed(2)})`);
    prev = s;
  }
  assert.ok(Math.abs(prev.z - lake.z) - prev.d / 2 <= jumpDistance, "última pedra longe da borda norte");
});

// Simulador de pulo a 60 fps: corre a 5 u/s até estar sobre o alvo, solta
// a tecla e cai — a mesma coisa que um jogador faz. O pouso usa a regra
// real do jogo (landingTop: prevY >= topo - 0,15 e newY <= topo).
function jumpCanLand(gap, rise, depth, gravity) {
  const dt = 1 / 60;
  let x = 0, y = 0, vy = JUMP_VELOCITY, prevY = 0;
  for (let i = 0; i < 300; i++) {
    const vx = x < gap ? 5 : 0;
    x += vx * dt;
    prevY = y;
    vy -= gravity * dt;
    y += vy * dt;
    if (vy < 0 && prevY >= rise - 0.15 && y <= rise) return x >= gap && x <= gap + depth;
    if (y < rise - 0.5) return false;
  }
  return false;
}

test("mapa 2: a cadeia de plataformas subindo é pulável (simulador a 60 fps)", () => {
  const m2 = MAPS[1];
  const plats = [...m2.platforms].sort((a, b) => b.z - a.z);
  assert.ok(plats.length >= 5, "v4: cadeia com 5 plataformas");
  let prev = { x: 0, z: 8, top: 0, w: 0 };
  for (const p of plats) {
    assert.ok(p.w <= 2.4 && p.d <= 2.4, "plataformas menores na v4");
    const gap = prev.w === 0 ? 0 : Math.max(0, Math.hypot(p.x - prev.x, p.z - prev.z) - (prev.w / 2 + p.w / 2));
    const rise = p.top - prev.top;
    assert.ok(jumpCanLand(gap, rise, Math.min(p.w, p.d), m2.gravity),
      `não dá para pular de (${prev.x},${prev.z},topo ${prev.top}) para (${p.x},${p.z},topo ${p.top}) — vão ${gap.toFixed(2)}, subida ${rise}`);
    prev = p;
  }
  // a toca fica na última plataforma
  assert.equal(m2.hole.x, plats[plats.length - 1].x);
  assert.equal(m2.hole.z, plats[plats.length - 1].z);
  assert.equal(m2.hole.y, plats[plats.length - 1].top);
});

test("mapa 3: 7 crateras, sem tapar o nascimento, as cenouras nem a toca", () => {
  const m3 = MAPS[2];
  const craters = m3.obstacles.filter((o) => o.kind === "cratera");
  assert.equal(craters.length, 7, "v4: 7 crateras (eram 2)");
  for (const c of craters) {
    assert.ok(Math.abs(c.x) < 9.5 && Math.abs(c.z) < 9.5, "cratera dentro do mapa");
    assert.ok(Math.hypot(c.x - m3.spawn.x, c.z - m3.spawn.z) > c.r + 0.8, "cratera no nascimento");
    assert.ok(Math.hypot(c.x - m3.hole.x, c.z - m3.hole.z) > c.r + 0.8, "cratera na toca");
    for (const carrot of m3.carrots) {
      assert.ok(Math.hypot(c.x - carrot.x, c.z - carrot.z) > c.r + 0.8, "cratera na cenoura");
    }
  }
});

test("mapa 5 (labirinto): dá para chegar do início até as cenouras e até a toca, com caminho longo", () => {
  const m5 = MAPS[4];
  // BFS numa grade de 0,5 sobre o mapa (paredes bloqueiam), devolvendo a
  // distância em unidades — o caminho tem que ser LONGO na v4.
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
        if (P.hitsWall(m5, nx, nz, 0.35)) continue;
        const k = key(nx, nz);
        if (!dist.has(k)) { dist.set(k, d + 1); queue.push({ x: nx, z: nz }); }
      }
    }
    return null;
  }
  const legs = [];
  let from = m5.spawn;
  for (const c of m5.carrots) {
    const len = pathLength(from, c);
    assert.ok(len !== null, `cenoura (${c.x},${c.z}) inalcançável no labirinto`);
    legs.push(len);
    from = c;
  }
  const last = pathLength(from, m5.hole);
  assert.ok(last !== null, "da última cenoura não dá para chegar à toca");
  legs.push(last);
  const total = legs.reduce((a, b) => a + b, 0);
  assert.ok(total >= 50, `caminho total do labirinto curto demais: ${total} (v4 pede 50+)`);
  // becos sem saída: células livres com um só vizinho livre (grade 1,0)
  const step = 1.0;
  const free = (x, z) => !P.hitsWall(m5, x, z, 0.35);
  let deadEnds = 0;
  for (let ix = 0; ix < 19; ix++) {
    for (let iz = 0; iz < 19; iz++) {
      const x = -9.5 + (ix + 0.5) * step, z = -9.5 + (iz + 0.5) * step;
      if (!free(x, z)) continue;
      const neighbors = [[step, 0], [-step, 0], [0, step], [0, -step]]
        .filter(([dx, dz]) => free(x + dx, z + dz)).length;
      if (neighbors === 1) deadEnds++;
    }
  }
  assert.ok(deadEnds >= 3, `labirinto precisa de becos sem saída (achados: ${deadEnds})`);
});

test("física: pulo, pouso em plataforma e lava", () => {
  assert.ok(Math.abs(P.jumpApex(8, 22) - 1.45) < 0.02);
  assert.ok(P.jumpApex(8, 8) > 3.5, "na lua o pulo é bem mais alto");
  const plats = [{ x: 0, z: 0, w: 3, d: 3, top: 1.0 }];
  assert.equal(P.landingTop(plats, 0, 0, 1.2, 0.8), 1.0);
  assert.equal(P.landingTop(plats, 5, 5, 1.2, 0.8), null);
  const m1 = MAPS[0];
  assert.equal(P.inLava(m1, 0, 0, 0), true);
  assert.equal(P.inLava(m1, 0, 6, 0), false, "fora do lago (borda sul em z=5,5)");
  assert.equal(P.inLava(m1, 0, 0, 1), false, "em cima de plataforma não queima");
});

test("lava: pular da pedra a 60 fps não queima (bug da rodada 6)", () => {
  // A 60 fps o coelho sobe ~0,12 por quadro: no 2º quadro do pulo ele já
  // estava 0,25 acima do topo da pedra (fora da tolerância de 0,15 do
  // standingOn) e ainda abaixo de y = 0,5 — queimava ao pular da própria
  // pedra. abovePlatform protege o pulo inteiro enquanto houver pedra embaixo.
  const m1 = MAPS[0];
  const stone = [{ x: 2, z: 0, w: 1.4, d: 1.4, top: 0.2 }]; // pedra da v4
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
