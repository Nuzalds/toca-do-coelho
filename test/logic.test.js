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
    // só vale desistir CAINDO: no começo do pulo (subindo) o y ainda
    // está abaixo do alvo — com subida 0,8 a v5 caía aqui no quadro 0.
    if (vy < 0 && y < rise - 0.5) return false;
  }
  return false;
}

// Vão entre as bordas de duas plataformas quadradas, na direção do pulo
// (reto: metade da largura de cada uma; diagonal 45°: metade da diagonal).
function edgeGap(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const adx = Math.abs(dx), adz = Math.abs(dz);
  if (adx < 0.01) return adz - (a.d / 2 + b.d / 2);
  if (adz < 0.01) return adx - (a.w / 2 + b.w / 2);
  return Math.hypot(dx, dz) - (Math.hypot(a.w, a.d) / 2 + Math.hypot(b.w, b.d) / 2);
}
// O pulo entre a e b é numa das 8 direções que o jogador consegue segurar?
function jumpDirectionOk(a, b) {
  const adx = Math.abs(b.x - a.x), adz = Math.abs(b.z - a.z);
  return Math.abs(adx - adz) < 0.01 || adx < 0.01 || adz < 0.01;
}
// Alcance máximo de um pulo: velocidade 5 por 2*8/22 s no ar.
const JUMP_RANGE = 5 * (2 * JUMP_VELOCITY / 22);

test("mapa 2 (v5): espinhos em tudo e UM CAMINHO SÓ de ilha em ilha", () => {
  const m2 = MAPS[1];
  assert.equal(m2.name, "Ilhas no Céu");
  // espinhos no chão todo, menos o nascimento
  assert.ok(m2.thorns, "mapa 2 tem espinhos");
  assert.equal(P.inThorns(m2, 0, 0, 0), true, "o chão do mapa 2 espeta");
  assert.equal(P.inThorns(m2, 5, -5, 0), true, "longe do caminho também espeta");
  assert.equal(P.inThorns(m2, 0, 8, 0), false, "o nascimento é seguro");
  assert.equal(P.inThorns(m2, 0, 0, 0.6), false, "pulando por cima não espeta");
  // parado na 1ª ilha (y = 0,4 < 0,5) o espinho "alcança", mas a regra
  // completa protege: inThorns && !abovePlatform
  assert.equal(P.inThorns(m2, -3, 5, 0.4) && !P.abovePlatform(m2.platforms, -3, 5, 0.4), false, "parado na 1ª ilha não espeta");
  for (const m of MAPS) {
    if (m.id !== 2) assert.equal(P.inThorns(m, 0, 0, 0), false, `mapa ${m.id} não tem espinho`);
  }
  assert.deepEqual(m2.pits, [], "v5: sem buracos — o perigo é o espinho");
  // as cenouras ficam nas ilhas (na altura do topo + 0,35), nunca no espinho
  for (const c of m2.carrots) {
    assert.equal(P.inThorns(m2, c.x, c.z, c.y), false, `cenoura (${c.x},${c.z}) no espinho`);
  }
  // cadeia única, na ordem do arquivo: do nascimento até a toca
  const plats = m2.platforms;
  assert.equal(plats.length, 6, "v5: cadeia com 6 ilhas");
  for (const p of plats) assert.ok(p.w === 2 && p.d === 2, "ilhas 2,0 x 2,0 na v5");
  // a toca fica na última ilha
  const last = plats[plats.length - 1];
  assert.equal(m2.hole.x, last.x);
  assert.equal(m2.hole.z, last.z);
  assert.equal(m2.hole.y, last.top);
  // o nascimento só alcança a 1ª ilha: vão do retângulo seguro até a
  // borda da ilha (a 2ª ilha fica a mais de 2,5 — fora do alcance do pulo)
  const pad = m2.thorns.safe[0];
  const padGap = (p) => {
    const cx = Math.max(pad.x, Math.min(p.x, pad.x + pad.w));
    const cz = Math.max(pad.z, Math.min(p.z, pad.z + pad.d));
    return Math.max(0, Math.hypot(p.x - cx, p.z - cz) - Math.hypot(p.w, p.d) / 2);
  };
  assert.ok(padGap(plats[0]) <= 1, `nascimento longe demais da 1ª ilha (vão ${padGap(plats[0]).toFixed(2)})`);
  for (let i = 1; i < plats.length; i++) {
    assert.ok(padGap(plats[i]) > 2.5, `nascimento alcança a ilha ${i + 1} direto (vão ${padGap(plats[i]).toFixed(2)})`);
  }
  // cada passo da cadeia é pulável (simulador a 60 fps) e numa das 8 direções
  assert.ok(jumpCanLand(padGap(plats[0]), plats[0].top, Math.min(plats[0].w, plats[0].d), m2.gravity),
    `não dá para pular do nascimento para a 1ª ilha (vão ${padGap(plats[0]).toFixed(2)})`);
  for (let i = 1; i < plats.length; i++) {
    const prev = plats[i - 1], p = plats[i];
    assert.ok(jumpDirectionOk(prev, p), `ilha (${p.x},${p.z}) fora das 8 direções`);
    const gap = edgeGap(prev, p);
    const rise = p.top - prev.top;
    assert.ok(jumpCanLand(gap, rise, Math.min(p.w, p.d), m2.gravity),
      `não dá para pular para (${p.x},${p.z}) — vão ${gap.toFixed(2)}, subida ${rise}`);
  }
  // rota ÚNICA: nenhum par de ilhas que não seja vizinho na cadeia pode
  // ser pulado — o vão entre as bordas é maior que o alcance de um pulo
  // (3,64), então nem desviando no ar dá para chegar lá.
  for (let i = 0; i < plats.length; i++) {
    for (let j = i + 2; j < plats.length; j++) {
      const gap = edgeGap(plats[i], plats[j]);
      assert.ok(gap > JUMP_RANGE,
        `atalho entre a ilha ${i + 1} e a ${j + 1}: vão ${gap.toFixed(2)} cabe num pulo`);
    }
  }
});

test("espinho: pular da ilha por cima do espinho não espeta; cair nele espeta", () => {
  const m2 = MAPS[1];
  const plats = m2.platforms;
  // a punição do espinho é a mesma da lava: pisar nele a y < 0,5 e fora
  // de plataforma. Parado sobre a ilha, ou voando por cima, não espeta.
  const espeta = (x, z, y) => P.inThorns(m2, x, z, y) && !P.abovePlatform(plats, x, z, y);
  assert.equal(espeta(0, 0, 0), true, "no meio do espinho tem que espetar");
  assert.equal(espeta(0, 8, 0), false, "no nascimento não espeta");
  assert.equal(espeta(-3, 5, 0.4), false, "parado na 1ª ilha não espeta");
  assert.equal(espeta(-3, 5, 1.2), false, "voando por cima da ilha não espeta");
  assert.equal(espeta(0, 0, 0.6), false, "a 0,6 de altura o espinho não alcança");
  // pulo do nascimento para a 1ª ilha, quadro a quadro a 60 fps: o coelho
  // pula de dentro do nascimento (como o piloto e um jogador fazem — o
  // pulo é apertado já na beirada) e nunca espeta no caminho.
  let y = 0, vy = 8, x = -1.0, z = 7.0;
  for (let i = 0; i < 45; i++) {
    vy -= 22 / 60; y += vy / 60;
    x -= (5 / Math.SQRT2) / 60; z -= (5 / Math.SQRT2) / 60;
    assert.equal(espeta(x, z, y), false, `espetou no quadro ${i} do pulo (x=${x.toFixed(2)}, y=${y.toFixed(2)})`);
    if (y <= 0.4 && i > 5) break;
  }
  // pulando da ilha 1 para a 2 (subida de 0,8) também não espeta
  y = 0.4; vy = 8; x = -3; z = 5;
  for (let i = 0; i < 45; i++) {
    vy -= 22 / 60; y += vy / 60;
    x -= (5 / Math.SQRT2) / 60; z -= (5 / Math.SQRT2) / 60;
    assert.equal(espeta(x, z, y), false, `espetou no quadro ${i} do pulo 1→2 (y=${y.toFixed(2)})`);
    if (y <= 1.2 && i > 5) break;
  }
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
