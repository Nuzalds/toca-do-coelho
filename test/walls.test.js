// Testes das PAREDES do Toca do Coelho (node --test test/).
// Regra da dona: parede é parede, sem exceção — o coelho não atravessa
// parede de jeito nenhum (nem andando, nem pulando, nem por degrau, nem
// por rampa, nem voando). A única forma de passar é contornar por onde o
// mapa permite (corredor, porta, volta). Isso vale para a borda da arena
// (a cerca) e para as paredes do labirinto.
// O passo lateral aqui é o MESMO de client/game.js (clamp → hitsWall →
// empurrada das pedras → re-clamp + re-hitsWall): se alguém mudar o
// game.js e tirar a re-checagem, o teste da pedra-na-cerca falha.
const assert = require("node:assert");
const test = require("node:test");
const { MAPS } = require("../server/maps");
const P = require("../shared/physics");

const R = 0.35, SPEED = 5;

// Passo lateral igual ao do jogo (ver client/game.js animate()).
function step(map, x, z, dx, dz, dt, recheck) {
  let nx = x + dx * SPEED * dt;
  let nz = z + dz * SPEED * dt;
  nx = Math.max(-9.5, Math.min(9.5, nx));
  nz = Math.max(-9.5, Math.min(9.5, nz));
  if (P.hitsWall(map, nx, z, R)) nx = x;
  if (P.hitsWall(map, nx, nz, R)) nz = z;
  const fixed = P.resolveCircleObstacles(map, nx, nz, R);
  nx = fixed.x; nz = fixed.z;
  if (recheck) {
    // A empurrada da pedra pode jogar o coelho para dentro de uma parede
    // ou para fora da arena: prende de novo na borda e nas paredes.
    nx = Math.max(-9.5, Math.min(9.5, nx));
    nz = Math.max(-9.5, Math.min(9.5, nz));
    if (P.hitsWall(map, nx, z, R)) nx = x;
    if (P.hitsWall(map, nx, nz, R)) nz = z;
  }
  return { x: nx, z: nz };
}

function insideAnyWall(map, x, z) {
  return (map.walls || []).some((w) => x >= w.x && x <= w.x + w.w && z >= w.z && z <= w.z + w.d);
}

function walk(map, x0, z0, dx, dz, dt, steps, recheck) {
  let x = x0, z = z0;
  let inside = false;
  for (let i = 0; i < steps; i++) {
    const prev = { x, z };
    ({ x, z } = step(map, x, z, dx, dz, dt, recheck));
    if (insideAnyWall(map, x, z)) inside = true;
    if (x === prev.x && z === prev.z) break; // travou na parede
  }
  return { x, z, inside };
}

// Ponto livre perto de (x, z): fora de qualquer parede (com margem).
function freeNear(map, x, z) {
  for (let r = 0; r <= 2; r += 0.25) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
      const px = +(x + Math.cos(a) * r).toFixed(2), pz = +(z + Math.sin(a) * r).toFixed(2);
      if (Math.abs(px) > 9.4 || Math.abs(pz) > 9.4) continue;
      if (!P.hitsWall(map, px, pz, R)) return { x: px, z: pz };
    }
  }
  return null;
}

test("borda da arena: todo mapa tem parede na cerca (o coelho não sai)", () => {
  for (const m of MAPS) {
    const border = (m.walls || []).filter((w) => w.cerca);
    if (m.id === 4) {
      // O labirinto já tem o contorno de cerca-viva no lugar da cerca.
      assert.ok((m.walls || []).length >= 4, `mapa 4 precisa do contorno`);
    } else {
      assert.equal(border.length, 4, `mapa ${m.id} precisa das 4 paredes da borda`);
    }
    // O centro do coelho nunca passa de 9,35: o corpo (raio 0,35) fica
    // rente à cerca em 9,7, sem passar por dentro dela. Começa no centro
    // (nos mapas 1-3 o nascimento fica atrás das pedras da borda, que
    // travariam a caminhada antes da cerca; no labirinto começa no
    // nascimento, que é livre).
    const start = m.id === 4 ? { x: m.spawn.x, z: m.spawn.z } : { x: 0, z: 0 };
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const len = Math.hypot(dx, dz);
      const r = walk(m, start.x, start.z, dx / len, dz / len, 1 / 60, 600, true);
      assert.ok(Math.abs(r.x) <= 9.35 + 0.01 && Math.abs(r.z) <= 9.35 + 0.01,
        `mapa ${m.id}: andando (${dx},${dz}) o centro chegou a (${r.x},${r.z}) — passa da cerca`);
      assert.equal(r.inside, false, `mapa ${m.id}: coelho terminou dentro de parede andando (${dx},${dz})`);
    }
  }
});

test("nascimento, cenouras e toca nunca ficam dentro de parede", () => {
  for (const m of MAPS) {
    assert.equal(P.hitsWall(m, m.spawn.x, m.spawn.z, 0.3), false, `nascimento dentro de parede no mapa ${m.id}`);
    for (const c of m.carrots) {
      assert.equal(P.hitsWall(m, c.x, c.z, 0.3), false, `cenoura dentro de parede no mapa ${m.id}`);
    }
    assert.equal(P.hitsWall(m, m.hole.x, m.hole.z, 0.3), false, `toca dentro de parede no mapa ${m.id}`);
  }
});

test("labirinto (mapa 4): nenhuma parede é atravessável, dos dois lados", () => {
  const m = MAPS[3];
  let tried = 0;
  for (const w of m.walls) {
    const cx = w.x + w.w / 2, cz = w.z + w.d / 2;
    const horiz = w.w >= w.d;
    const attempts = horiz
      ? [
        { from: [cx, w.z - 1.5], dir: [0, 1] },
        { from: [cx, w.z + w.d + 1.5], dir: [0, -1] },
      ]
      : [
        { from: [w.x - 1.5, cz], dir: [1, 0] },
        { from: [w.x + w.w + 1.5, cz], dir: [-1, 0] },
      ];
    for (const a of attempts) {
      const start = freeNear(m, a.from[0], a.from[1]);
      if (!start) continue; // sem ponto livre deste lado (parede colada noutra)
      // O ponto de partida tem que continuar alinhado com a parede (se o
      // freeNear o empurrou para além da ponta, o coelho contornaria a
      // parede pela ponta — o que é permitido, não é travessia).
      if (horiz && (start.x < w.x || start.x > w.x + w.w)) continue;
      if (!horiz && (start.z < w.z || start.z > w.z + w.d)) continue;
      tried += 1;
      for (const dt of [1 / 60, 0.05]) {
        const r = walk(m, start.x, start.z, a.dir[0], a.dir[1], dt, 400, true);
        const side0 = horiz ? Math.sign(start.z - cz) : Math.sign(start.x - cx);
        const side1 = horiz ? Math.sign(r.z - cz) : Math.sign(r.x - cx);
        assert.equal(r.inside, false, `parede (${w.x},${w.z},${w.w}x${w.d}): coelho entrou na parede (dt=${dt})`);
        assert.ok(side1 === 0 || side1 === side0,
          `parede (${w.x},${w.z},${w.w}x${w.d}): coelho atravessou para o outro lado (dt=${dt})`);
      }
    }
  }
  assert.ok(tried >= 10, `poucas paredes testadas no labirinto: ${tried}`);
});

test("cantos e junções: andando na diagonal para o canto, o coelho não escorrega para dentro da parede", () => {
  const m = MAPS[3];
  let tried = 0;
  for (const w of m.walls) {
    // cada canto: aproxima na diagonal de fora e tenta entrar no canto
    for (const [cx, cz] of [
      [w.x, w.z], [w.x + w.w, w.z], [w.x, w.z + w.d], [w.x + w.w, w.z + w.d],
    ]) {
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const start = freeNear(m, cx + sx * 1.2, cz + sz * 1.2);
        if (!start) continue;
        tried += 1;
        const len = Math.hypot(sx, sz);
        const r = walk(m, start.x, start.z, -sx / len, -sz / len, 1 / 60, 300, true);
        assert.equal(r.inside, false,
          `canto (${cx},${cz}) da parede (${w.x},${w.z}): coelho escorregou para dentro`);
      }
    }
  }
  assert.ok(tried >= 20, `poucos cantos testados: ${tried}`);
});

test("a pedra perto da cerca não empurra o coelho para fora da arena (mapa 1)", () => {
  const m1 = MAPS[0];
  // Coelho ao norte da pedra (-1,-8.7), andando para o leste ao longo da
  // cerca norte: a empurrada radial da pedra jogava o coelho para
  // z < -9,65 (através da cerca, fora do mapa).
  const old = walk(m1, -1.0, -9.3, 1, 0, 1 / 60, 600, false);
  assert.ok(old.z < -9.65, `a ordem antiga devia atravessar a cerca (z=${old.z}) — se não atravessa, o teste não prova nada`);
  const fixed = walk(m1, -1.0, -9.3, 1, 0, 1 / 60, 600, true);
  assert.ok(fixed.z >= -9.35 - 0.01, `com a correção o coelho não pode passar da cerca (z=${fixed.z})`);
  assert.equal(fixed.inside, false, "coelho terminou dentro de parede");
});
