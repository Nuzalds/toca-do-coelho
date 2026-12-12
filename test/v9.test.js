// Testes do PULO DA v9 — andando pula para frente, parado pula para cima.
// Regra da dona: "quando apertar pular e pra frente ele pular pra frente"
// (andando) e "ter como pular pra cima também" (parado, o pulo vertical
// de hoje continua existindo — não foi tirado, foi somado).
// O simulador aqui é o MESMO passo de client/game.js animate(): lateral
// com o impulso do pulo + correção no ar, paredes, pedras, gravidade e
// pouso — se alguém mudar o game.js e o pulo ficar mais longo, o teste
// da pedra/ilha falha.
const assert = require("node:assert");
const test = require("node:test");
const { MAPS, LOUNGE } = require("../server/maps");
const P = require("../shared/physics");

const R = 0.35, SPEED = 5, JUMP_V = 8, GRAVITY = 22;
const HOP_SPEED = 3.5, AIR_STEER = 1.5;

// O pulo andando nunca fica mais longo do que o pulo de hoje: o impulso
// (4) + a correção no ar (1) dá no máximo 5 m/s — a velocidade de andar
// no ar que já existia. Sem isso, o coelho passaria reto por cima das
// pedrinhas e das ilhas.
test("impulso + correção no ar não passa da velocidade de andar no ar", () => {
  assert.strictEqual(HOP_SPEED + AIR_STEER, SPEED);
  assert.strictEqual(P.hopDistance(HOP_SPEED, P.jumpAirTime(JUMP_V, GRAVITY)).toFixed(2), "2.55");
});

// Direção do pulo: a direção do MOVIMENTO; sem movimento, null (vertical).
test("hopDirection: andando dá a direção, parado dá null", () => {
  assert.deepStrictEqual(P.hopDirection(0, 0), null);
  assert.deepStrictEqual(P.hopDirection(1, 0), { x: 1, z: 0 });
  const d = P.hopDirection(2.2, -2.2);
  assert.ok(Math.abs(d.x - Math.SQRT1_2) < 0.001 && Math.abs(d.z + Math.SQRT1_2) < 0.001);
  assert.strictEqual(P.jumpAirTime(JUMP_V, GRAVITY).toFixed(3), "0.727");
});

// Simulador do passo do jogo (lateral + gravidade + pouso + queima).
function simJump(map, x0, z0, y0, hop, steer, dt = 1 / 60, maxSteps = 300) {
  const platforms = (map.platforms || []).map((p) => ({ x: p.x, z: p.z, w: p.w, d: p.d, top: p.top }));
  const boxes = platforms.map((p) => ({ x: p.x, z: p.z, w: p.w, d: p.d, bottom: 0, top: p.top }));
  let x = x0, z = z0, y = y0, vy = JUMP_V, grounded = false;
  let apex = y0, burned = false, maxFwd = 0;
  const hx = hop ? hop.x : 0, hz = hop ? hop.z : 0;
  const hs = hop ? HOP_SPEED : 0;
  for (let i = 0; i < maxSteps; i++) {
    const airborne = vy > 0 || !grounded;
    let vx, vz;
    if (hop) { vx = hx * hs + steer.x * AIR_STEER; vz = hz * hs + steer.z * AIR_STEER; }
    else { vx = steer.x * SPEED; vz = steer.z * SPEED; }
    let nx = x + vx * dt, nz = z + vz * dt;
    nx = Math.max(-9.5, Math.min(9.5, nx));
    nz = Math.max(-9.5, Math.min(9.5, nz));
    if (P.hitsWall(map, nx, z, R)) nx = x;
    if (P.hitsWall(map, nx, nz, R)) nz = z;
    const fixed = P.resolveCircleObstacles(map, nx, nz, R);
    nx = fixed.x; nz = fixed.z;
    nx = Math.max(-9.5, Math.min(9.5, nx));
    nz = Math.max(-9.5, Math.min(9.5, nz));
    if (P.hitsWall(map, nx, z, R)) nx = x;
    if (P.hitsWall(map, nx, nz, R)) nz = z;
    if (airborne && P.solidBlocked(boxes, x, z, nx, nz, R, y, 0.9)) { nx = x; nz = z; }
    x = nx; z = nz;
    const prevY = y;
    vy -= GRAVITY * dt;
    y += vy * dt;
    const top = P.landingTop(platforms, x, z, prevY, y);
    if (top !== null) { y = top; vy = 0; grounded = true; }
    else if (y <= 0) { y = 0; vy = 0; grounded = true; }
    else grounded = false;
    if (y > apex) apex = y;
    if (hop) maxFwd = Math.max(maxFwd, (x - x0) * hx + (z - z0) * hz);
    if ((P.inLava(map, x, z, y) || P.inThorns(map, x, z, y)) && !P.abovePlatform(platforms, x, z, y) && vy <= 0) burned = true;
    if (grounded) break;
  }
  return { x, y, z, apex, maxFwd, grounded, burned };
}

function insideAnyWall(map, x, z) {
  return (map.walls || []).some((w) => x >= w.x && x <= w.x + w.w && z >= w.z && z <= w.z + w.d);
}

// PARADO + PULAR = pulo para cima, reto, no lugar (o pulo de hoje).
test("parado, o pulo sobe reto e pousa no mesmo lugar", () => {
  const map = MAPS[0];
  const r = simJump(map, 0, 8, 0, null, { x: 0, z: 0 });
  assert.ok(r.grounded, "tem que pousar");
  assert.ok(Math.abs(r.x) < 0.05 && Math.abs(r.z - 8) < 0.05, `não pode andar: pousou em (${r.x}, ${r.z})`);
  assert.ok(r.apex > 1.3 && r.apex < 1.6, `ápice tem que ser ~1,45: ${r.apex}`);
  assert.strictEqual(r.burned, false);
});

// ANDANDO + PULAR = pulo para frente, em arco, na direção em que ia.
// (Para o leste, na margem sul do mapa 1: chão seguro, sem lava no caminho.)
test("andando, o pulo vai para frente em arco e pousa ~2,5 m à frente", () => {
  const map = MAPS[0];
  const r = simJump(map, 0, 8, 0, { x: 1, z: 0 }, { x: 0, z: 0 });
  assert.ok(r.grounded, "tem que pousar");
  assert.ok(r.maxFwd > 2.2 && r.maxFwd < 2.8, `tem que ir ~2,5 m para frente: ${r.maxFwd}`);
  assert.ok(Math.abs(r.z - 8) < 0.1, "não pode desviar para o lado");
  assert.ok(r.x > 2.5, "tem que pousar à frente");
  assert.ok(r.apex > 1.3 && r.apex < 1.6, "o arco tem que subir ~1,45");
  assert.strictEqual(r.burned, false);
});

// Soltar a direção no meio do pulo não para o salto: o impulso continua.
test("soltar a tecla no ar não corta o pulo para frente", () => {
  const map = MAPS[0];
  const r = simJump(map, 0, 8, 0, { x: 1, z: 0 }, { x: 0, z: 0 });
  assert.ok(r.maxFwd > 2.2, "o impulso leva o coelho mesmo sem segurar a tecla");
});

// Mapa 1: o pulo andando de pedrinha em pedrinha (diagonal 45°) pousa
// na pedra seguinte — o salto que atravessa o lago de lava.
test("mapa 1: pulo andando da pedra 1 pousa na pedra 2, sem queimar", () => {
  const map = MAPS[0];
  const dir = { x: Math.SQRT1_2, z: -Math.SQRT1_2 }; // (-7,4.2) -> (-4.8,2)
  const r = simJump(map, -7, 4.2, 0.2, dir, { x: 0, z: 0 });
  assert.ok(r.grounded, "tem que pousar");
  assert.ok(P.pointInCenteredRect(r.x, r.z, -4.8, 2, 1.4, 1.4), `tem que pousar na pedra 2: (${r.x}, ${r.z})`);
  assert.ok(Math.abs(r.y - 0.2) < 0.05, `tem que pousar no topo da pedra: y=${r.y}`);
  assert.strictEqual(r.burned, false);
});

// Mapa 1: segurando a direção no ar, o pulo também pousa na pedra 2.
test("mapa 1: pulo andando segurando a direção pousa na pedra 2", () => {
  const map = MAPS[0];
  const dir = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };
  const r = simJump(map, -7, 4.2, 0.2, dir, dir);
  assert.ok(P.pointInCenteredRect(r.x, r.z, -4.8, 2, 1.4, 1.4), `tem que pousar na pedra 2: (${r.x}, ${r.z})`);
  assert.strictEqual(r.burned, false);
});

// Mapa 2: o pulo andando da beirada da ilha 1 pousa na ilha 2 (mais alta).
test("mapa 2: pulo andando da beirada da ilha 1 pousa na ilha 2", () => {
  const map = MAPS[1];
  const dir = { x: -Math.SQRT1_2, z: -Math.SQRT1_2 }; // (-3,5) -> (-6,2)
  // da beirada da ilha 1, no rumo da ilha 2 (sem segurar a tecla no ar)
  const r = simJump(map, -3.9, 4.1, 0.4, dir, { x: 0, z: 0 });
  assert.ok(r.grounded, "tem que pousar");
  assert.ok(P.pointInCenteredRect(r.x, r.z, -6, 2, 2, 2), `tem que pousar na ilha 2: (${r.x}, ${r.z})`);
  assert.ok(Math.abs(r.y - 1.2) < 0.05, `tem que pousar no topo da ilha 2: y=${r.y}`);
  assert.strictEqual(r.burned, false);
});

// Mapa 2: do MEIO da ilha 1, o pulo sozinho não alcança a ilha 2 — é
// preciso segurar a direção no ar (igual ao pulo de hoje: sem segurar,
// o coelho nem saía do lugar). Isso documenta o limite, não é um bug.
test("mapa 2: do meio da ilha 1, o pulo só alcança a ilha 2 segurando a direção", () => {
  const map = MAPS[1];
  const dir = { x: -Math.SQRT1_2, z: -Math.SQRT1_2 };
  const sozinho = simJump(map, -3, 5, 0.4, dir, { x: 0, z: 0 });
  assert.strictEqual(P.pointInCenteredRect(sozinho.x, sozinho.z, -6, 2, 2, 2), false, "sozinho não alcança — cai no espinho");
  const segurando = simJump(map, -3, 5, 0.4, dir, dir);
  assert.ok(P.pointInCenteredRect(segurando.x, segurando.z, -6, 2, 2, 2), `segurando alcança: (${segurando.x}, ${segurando.z})`);
  assert.strictEqual(segurando.burned, false);
});

// Pulo para frente contra a cerca: o coelho para na cerca, nunca sai do
// mapa e nunca entra na parede. (No lounge: sem lava nem pedras no meio
// do caminho — o rumo norte a partir do nascimento é chão livre.)
test("pulo para frente contra a cerca não atravessa nem sai do mapa", () => {
  const map = LOUNGE;
  let x = 0, z = 6;
  for (let j = 0; j < 8; j++) {
    const r = simJump(map, x, z, 0, { x: 0, z: -1 }, { x: 0, z: 0 });
    assert.strictEqual(insideAnyWall(map, r.x, r.z), false, `não pode entrar na parede: (${r.x}, ${r.z})`);
    assert.ok(r.x >= -9.5 && r.x <= 9.5 && r.z >= -9.5 && r.z <= 9.5, "não pode sair da arena");
    assert.strictEqual(r.burned, false);
    if (Math.abs(r.z - z) < 0.05) break; // travou na cerca: chegou
    x = r.x; z = r.z;
  }
  assert.ok(z < -8.5, `tem que chegar perto da cerca do norte: z=${z}`);
});

// Pulo para frente contra a parede do labirinto: para na parede, sem entrar.
test("mapa 4: pulo para frente contra a parede do labirinto não atravessa", () => {
  const map = MAPS[3];
  const r = simJump(map, 3, -7, 0, { x: 1, z: 0 }, { x: 0, z: 0 });
  assert.ok(r.x < 4.35, `tem que parar antes da parede (x=4,7): x=${r.x}`);
  assert.strictEqual(insideAnyWall(map, r.x, r.z), false);
  assert.ok(r.grounded, "tem que pousar");
});

// ---------- escalada de parede (v9, jeito antigo de apertar várias vezes) ----------
// O pulo de parede só vale no ar, colado na parede (janela curta), com
// direção segurada para ela, e abaixo do teto (2,5 m).
test("escalada: pulo de parede só vale no ar, colado e abaixo do teto", () => {
  const MAX = 2.5, NOW = 10000;
  assert.strictEqual(P.canWallJump(true, 0, NOW + 100, NOW, MAX), false, "no chão é pulo normal, não de parede");
  assert.strictEqual(P.canWallJump(false, 0, NOW + 100, NOW, MAX), true, "no ar, colado e abaixo do teto: vale");
  assert.strictEqual(P.canWallJump(false, 0, NOW - 1, NOW, MAX), false, "janela vencida: não vale");
  assert.strictEqual(P.canWallJump(false, 0, 0, NOW, MAX), false, "nunca colou: não vale");
  assert.strictEqual(P.canWallJump(false, 2.5, NOW + 100, NOW, MAX), false, "no teto: não vale mais");
  assert.strictEqual(P.canWallJump(false, 3, NOW + 100, NOW, MAX), false, "acima do teto: não vale");
});

// A velocidade do pulo de parede é o pulo cheio (8) longe do teto, e vai
// encolhendo perto dele para o ápice não passar de 2,5 m.
test("escalada: velocidade do pulo de parede respeita o teto de 2,5 m", () => {
  const JUMP_V = 8, G = 22, MAX = 2.5;
  assert.strictEqual(P.wallJumpVelocity(0, G, MAX, JUMP_V), 8, "do chão: pulo cheio");
  assert.strictEqual(P.wallJumpVelocity(1, G, MAX, JUMP_V), 8, "a 1 m: ainda cabe o pulo cheio");
  const perto = P.wallJumpVelocity(2.4, G, MAX, JUMP_V);
  assert.ok(perto > 0 && perto < JUMP_V, `a 2,4 m o pulo encurta: vy=${perto}`);
  assert.ok(Math.abs(P.jumpApex(perto, G) - 0.1) < 0.02, `o ápice fica no teto: ${P.jumpApex(perto, G)}`);
  assert.strictEqual(P.wallJumpVelocity(2.5, G, MAX, JUMP_V), 0, "no teto: sem impulso");
});

// Subindo a parede pulinho por pulinho, o coelho chega perto do teto
// (2,5 m) e não passa dele: cada pulo de parede ganha altura, mas o ápice
// é sempre limitado — mesmo apertando sem parar (um pulo a cada 2 quadros,
// ~10 por segundo, como quem aperta PULAR sem parar).
test("escalada: pulos de parede encadeados chegam ao teto e não passam dele", () => {
  const G = 22, JUMP_V = 8, MAX = 2.5, DT = 0.05;
  let y = 0, vy = 0, now = 10000;
  for (let pulo = 0; pulo < 60; pulo++) {
    assert.ok(P.canWallJump(false, y, now + 100, now, MAX), `pulo ${pulo}: tem que poder pular de parede a y=${y}`);
    vy = P.wallJumpVelocity(y, G, MAX, JUMP_V);
    for (let q = 0; q < 2; q++) { vy -= G * DT; y += vy * DT; now += 50; }
    assert.ok(y <= MAX + 0.05, `nunca passa do teto: y=${y}`);
    if (y >= MAX - 0.2) break;
  }
  assert.ok(y >= MAX - 0.2, `tem que chegar perto do teto: y=${y}`);
});

// ---------- "colado na parede": o passo TENTADO, não a posição atual ----------
// BUG achado no teste de navegador da v9 (extra): a escalada não
// funcionava — o coelho só dava o pulo normal de 1,26 m, mesmo colado na
// parede apertando PULAR sem parar. Causa: o loop do jogo revertia o
// passo bloqueado ANTES de medir o "colado", e a 2ª checagem testava a
// posição atual — que nunca está dentro de uma parede. O "colado" tem
// que ser medido no passo tentado (stepHitsWall).
test("escalada: stepHitsWall detecta o passo tentado para dentro da parede", () => {
  const m4 = MAPS[3]; // Labirinto Verde: parede vertical x=4,7 (z -9,5..-5)
  // coelho a 4,0 andando para o leste, passo até 4,4: bate na parede.
  assert.strictEqual(P.stepHitsWall(m4, 4.0, -7.0, 4.4, -7.0, R), true, "passo para dentro da parede: colado");
  // andando para o outro lado (para longe da parede): não bate.
  assert.strictEqual(P.stepHitsWall(m4, 4.0, -7.0, 3.6, -7.0, R), false, "passo para longe da parede: livre");
  // parado (sem passo): não está colado.
  assert.strictEqual(P.stepHitsWall(m4, 4.0, -7.0, 4.0, -7.0, R), false, "parado: não está colado");
  // e a posição atual, sozinha, NÃO está dentro da parede — é por isso
  // que testar a posição atual (o bug) nunca marcava o "colado".
  assert.strictEqual(P.hitsWall(m4, 4.0, -7.0, R), false, "a posição atual não está na parede");
  // cerca norte do mapa 1: passo para o norte bate na cerca.
  const m1 = MAPS[0];
  assert.strictEqual(P.stepHitsWall(m1, 0, -9.0, 0, -9.4, R), true, "passo para o norte bate na cerca");
  assert.strictEqual(P.stepHitsWall(m1, 0, -9.0, 0, -8.6, R), false, "passo para o sul não bate na cerca");
});

// ---------- janela do "colado": cobre 3 quadros, não 150 ms fixos ----------
// BUG achado no teste de navegador da v9 (extra, rodada 3): a escalada
// não funcionava no computador — o coelho só dava o pulo normal de
// 1,26 m, mesmo colado na parede apertando PULAR sem parar. A sonda
// mostrou o motivo: o jogo roda a ~1 quadro por segundo no renderizador
// por software do teste, e a janela fixa de 150 ms expirava entre um
// quadro e outro (wallClingUntil sempre no passado). A janela agora
// cobre 3 quadros — num aparelho rápido continua 150 ms, num lento
// estica até 1 s (teto).
test("escalada: wallClingWindowMs cobre 3 quadros (150 ms no mínimo, 1 s no máximo)", () => {
  assert.strictEqual(P.wallClingWindowMs(16), 150, "60 fps (16 ms): 150 ms, como antes");
  assert.strictEqual(P.wallClingWindowMs(50), 150, "50 ms: 3x50=150, no mínimo");
  assert.strictEqual(P.wallClingWindowMs(200), 600, "quadro de 200 ms: 600 ms");
  assert.strictEqual(P.wallClingWindowMs(1000), 1000, "quadro de 1 s: teto de 1000 ms");
  assert.strictEqual(P.wallClingWindowMs(0), 150, "sem atraso: 150 ms");
});
