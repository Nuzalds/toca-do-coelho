// Testes das novidades da v17: joystick virtual (no lugar do D-pad),
// pulo na diagonal, balão com cordinha (voar junto), sair do lounge e
// responsividade ao girar o celular (mapa inteiro visível em paisagem).
// Rode com: npm test
const assert = require("node:assert");
const test = require("node:test");
const { after } = require("node:test");
const http = require("node:http");

const P = require("../shared/physics");
const { MAPS, LOUNGE } = require("../server/maps");

const R = 0.35, SPEED = 5, JUMP_V = 8, GRAVITY = 22;
const HOP_SPEED = 3.5, AIR_STEER = 1.5;

// ---------- 1. joystick virtual (shared/physics.js: stickDirection) ----------
// O joystick devolve a direção do arrasto normalizada + a força (mag):
// pouco puxado = devagar, puxado até o fim = velocidade cheia. No centro
// (zona morta de 0,18) o coelho fica parado — sem isso, o dedo tremendo
// no meio do joystick andava sozinho.
test("joystick: parado no centro (zona morta) e devagar quando pouco puxado", () => {
  assert.strictEqual(P.stickDirection(0, 0), null);
  assert.strictEqual(P.stickDirection(0.05, 0.05), null, "dentro da zona morta não anda");
  assert.strictEqual(P.stickDirection(0.17, 0), null);
  const half = P.stickDirection(0.5, 0);
  assert.deepStrictEqual(half, { x: 1, z: 0, mag: 0.5 });
});

test("joystick: empurrado até o fim anda na velocidade cheia", () => {
  assert.deepStrictEqual(P.stickDirection(1, 0), { x: 1, z: 0, mag: 1 });
  assert.deepStrictEqual(P.stickDirection(-1, 0), { x: -1, z: 0, mag: 1 });
  assert.deepStrictEqual(P.stickDirection(0, -1), { x: 0, z: -1, mag: 1 });
});

test("joystick: na diagonal devolve a diagonal normalizada (x e z iguais)", () => {
  const d = P.stickDirection(1, 1);
  assert.ok(Math.abs(d.x - Math.SQRT1_2) < 0.001 && Math.abs(d.z - Math.SQRT1_2) < 0.001);
  assert.strictEqual(d.mag, 1);
  const d2 = P.stickDirection(-1, -1);
  assert.ok(Math.abs(d2.x + Math.SQRT1_2) < 0.001 && Math.abs(d2.z + Math.SQRT1_2) < 0.001);
  assert.strictEqual(d2.mag, 1);
});

// ---------- 2. pulo na diagonal ----------
// O pulo segue a direção do MOVIMENTO (regra da v9): com o joystick na
// diagonal (ou duas teclas juntas no computador, ex.: W+A), o pulo vai
// na diagonal. A direção do pulo é a mesma função da v9 — o que muda é
// a entrada: antes o D-pad só tinha 4 direções, agora o joystick tem
// qualquer direção.
// Simulador copiado de test/v9.test.js: o MESMO passo de client/game.js
// animate() (lateral com o impulso do pulo + correção no ar, paredes,
// pedras, gravidade e pouso).
function simJump(map, x0, z0, y0, hop, steer, dt = 1 / 60, maxSteps = 300) {
  const platforms = (map.platforms || []).map((p) => ({ x: p.x, z: p.z, w: p.w, d: p.d, top: p.top }));
  const boxes = platforms.map((p) => ({ x: p.x, z: p.z, w: p.w, d: p.d, bottom: 0, top: p.top }));
  let x = x0, z = z0, y = y0, vy = JUMP_V, grounded = false;
  let apex = y0, burned = false;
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
    if ((P.inLava(map, x, z, y) || P.inThorns(map, x, z, y)) && !P.abovePlatform(platforms, x, z, y) && vy <= 0) burned = true;
    if (grounded) break;
  }
  return { x, y, z, apex, grounded, burned };
}

test("pulo diagonal: joystick na diagonal + PULAR anda na diagonal a mesma distância do pulo para frente", () => {
  // Joystick empurrado na diagonal (cima + esquerda): direção normalizada.
  const stick = P.stickDirection(-1, -1);
  assert.ok(Math.abs(stick.x + Math.SQRT1_2) < 0.001 && Math.abs(stick.z + Math.SQRT1_2) < 0.001);
  assert.strictEqual(stick.mag, 1);
  // O pulo segue a direção do movimento (regra da v9): a mesma diagonal.
  const dir = P.hopDirection(stick.x, stick.z);
  assert.ok(Math.abs(dir.x + Math.SQRT1_2) < 0.001 && Math.abs(dir.z + Math.SQRT1_2) < 0.001);
  // No lounge (piso plano, sem lava): o pulo diagonal anda 2,55 m na
  // diagonal — 1,80 m em cada eixo — e pousa no chão, sem queimar.
  const r = simJump(LOUNGE, 0, 6, 0, dir, { x: 0, z: 0 });
  assert.strictEqual(r.grounded, true);
  assert.strictEqual(r.burned, false);
  assert.ok(Math.abs(r.x - (-1.8)) < 0.15, `x=${r.x}`);
  assert.ok(Math.abs(r.z - (6 - 1.8)) < 0.15, `z=${r.z}`);
  assert.ok(r.apex > 1.3 && r.apex < 1.6, `o arco tem que subir ~1,45: apex=${r.apex}`);
  // E a distância na diagonal é a mesma do pulo para frente (2,55 m):
  // o pulo diagonal não ficou nem mais longo nem mais curto.
  const fwd = P.hopDistance(HOP_SPEED, P.jumpAirTime(JUMP_V, GRAVITY));
  assert.strictEqual(fwd.toFixed(2), "2.55");
  const diag = Math.hypot(r.x - 0, r.z - 6);
  assert.ok(Math.abs(diag - 2.55) < 0.15, `distância na diagonal=${diag}`);
});

test("pulo diagonal no computador: duas teclas juntas (W+A) dão a mesma diagonal", () => {
  // WASD: W (z -1) + A (x -1) = direção (-1, -1) normalizada.
  const dir = P.hopDirection(-1, -1);
  assert.ok(Math.abs(dir.x + Math.SQRT1_2) < 0.001 && Math.abs(dir.z + Math.SQRT1_2) < 0.001);
});

test("pulo para frente e para cima (v9) continuam iguais", () => {
  const fwd = simJump(LOUNGE, 0, 6, 0, { x: 0, z: -1 }, { x: 0, z: 0 });
  assert.strictEqual(fwd.grounded, true);
  assert.ok(Math.abs(fwd.z - (6 - 2.55)) < 0.1, `z=${fwd.z}`);
  assert.strictEqual(fwd.x, 0);
  const up = simJump(LOUNGE, 0, 6, 0, null, { x: 0, z: 0 });
  assert.strictEqual(up.grounded, true);
  assert.ok(Math.abs(up.x) < 0.01 && Math.abs(up.z - 6) < 0.01, "parado pula no lugar");
  assert.ok(up.apex > 1.3 && up.apex < 1.6, `pulo para cima tem a mesma altura: apex=${up.apex}`);
});

// ---------- 3. balão com cordinha ----------
// O balão continua subindo até 6 m e ficando até o fim do mapa (v16).
test("balão sobe 0,7 m/s até 6 m e para lá (v16 continua)", () => {
  const t0 = 1000000;
  assert.strictEqual(P.balloonTopAt(t0, t0), 2.2);
  assert.strictEqual(P.balloonTopAt(t0, t0 + 3000), 4.3);
  assert.strictEqual(P.balloonTopAt(t0, t0 + 10000), 6);
  assert.strictEqual(P.balloonTopAt(t0, t0 + 60000), 6);
});

test("pendurado na cordinha: os pés ficam 2,3 m abaixo do topo do balão", () => {
  // A bolinha na ponta da cordinha fica em topo - 1,48 e o topo da
  // cabeça do coelho é pés + 0,86: com os pés em topo - 2,3 a bolinha
  // fica logo acima da cabeça dele, como quem segura a cordinha.
  assert.strictEqual(P.balloonHangY(6), 3.7);
  assert.ok(Math.abs(P.balloonHangY(3.5) - 1.2) < 0.001);
  assert.strictEqual(P.BALLOON_STRING_LEN, 1.35);
});

test("nearBalloonString: só pega a cordinha embaixo da cesta, perto dela", () => {
  const bal = { x: 0, z: 0 };
  // Debaixo da cesta, com os pés no chão, balão recém-colocado (topo 2,2):
  assert.strictEqual(P.nearBalloonString(0, 0, 0, bal, 2.2), true);
  // Longe na horizontal: não alcança a cordinha.
  assert.strictEqual(P.nearBalloonString(2, 0, 0, bal, 2.2), false);
  assert.strictEqual(P.nearBalloonString(0, 1, 0, bal, 2.2), false);
  // Perto do topo (pés a menos de 1 m do topo): pula normal e pousa EM
  // CIMA do balão, em vez de se prender na cordinha.
  assert.strictEqual(P.nearBalloonString(0, 0, 5.5, bal, 6), false);
  // Longe demais embaixo (balão já subiu, pés no chão): nem pulando
  // alcança a cordinha — a cordinha só desce 1,35 m da cesta.
  assert.strictEqual(P.nearBalloonString(0, 0, 0, bal, 6), false);
  // No limite: pés a 4,0 m do topo ainda alcançam (pulo + braço).
  assert.strictEqual(P.nearBalloonString(0, 0, 2.0, bal, 6), true);
  assert.strictEqual(P.nearBalloonString(0, 0, 1.9, bal, 6), false);
});

test("onBalloonTop: só está em cima do balão dentro da pegada da cesta", () => {
  const bal = { x: 0, z: 0 };
  assert.strictEqual(P.onBalloonTop(0, 0, bal), true);
  assert.strictEqual(P.onBalloonTop(0.5, 0.5, bal), true);
  assert.strictEqual(P.onBalloonTop(1.5, 0, bal), false);
  assert.strictEqual(P.onBalloonTop(0, -1, bal), false);
});

// ---------- 4. câmera ao girar o celular ----------
// Retrato (tela estreita): a câmera afasta para caber mais mapa na
// largura (regra de sempre). Paisagem no celular (tela baixa): a câmera
// afasta para o mapa INTEIRO caber na altura — com o fator 1, a altura
// visível é ~16 m e o mapa (20 m) ficava cortado. No computador nada
// muda (fator 1, na horizontal ou na vertical).
test("câmera na rotação: retrato afasta, paisagem no celular afasta para o mapa inteiro caber, computador não muda", () => {
  const portrait = P.camDistanceFactor(390 / 844, true);
  assert.ok(portrait > 1.5 && portrait < 1.7, `retrato=${portrait}`);
  assert.strictEqual(P.camDistanceFactor(844 / 390, true), 1.45);
  assert.strictEqual(P.LANDSCAPE_TOUCH_CAM_FACTOR, 1.45);
  assert.strictEqual(P.camDistanceFactor(16 / 9, false), 1);
  assert.ok(Math.abs(P.camDistanceFactor(390 / 844, false) - portrait) < 0.001, "retrato no computador usa a mesma conta");
});

// ---------- 5. página e CSS: joystick no lugar do D-pad, botão de sair ----------
// O servidor serve a página e o CSS — o teste lê os dois e confere que
// o D-pad saiu, o joystick e o botão de sair entraram e a regra de tela
// baixa (celular virado) existe.
process.env.PORT = "0";
const { server, game, startLounge, removePlayer } = require("../server/server");
const WebSocket = require("ws");

// Fecha o servidor no fim do arquivo mesmo se um teste falhar — sem
// isso o processo do teste ficava pendurado esperando para sempre.
after(() => {
  try { server.close(); } catch { /* já fechado */ }
  if (game.timer) clearInterval(game.timer);
  if (game.snapshotTimer) clearInterval(game.snapshotTimer);
  if (game.startTimer) clearTimeout(game.startTimer);
});

function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = "";
      res.on("data", (c) => { body += c; });
      res.on("end", () => resolve({ status: res.statusCode, body }));
    }).on("error", reject);
  });
}

test("página: joystick no lugar do D-pad e botão de sair do lounge", async () => {
  await new Promise((r) => setTimeout(r, 100));
  const port = server.address().port;
  const page = await get(`http://localhost:${port}/`);
  assert.strictEqual(page.status, 200);
  assert.ok(page.body.includes('id="joystick"'), "tem o joystick");
  assert.ok(page.body.includes('id="stickKnob"'), "tem o botão do joystick");
  assert.ok(page.body.includes('id="btnLeaveLounge"'), "tem o botão de sair do lounge");
  assert.ok(!page.body.includes('id="dpad"'), "o D-pad saiu da página");
  assert.ok(!page.body.includes('data-key="w"'), "as setas do D-pad saíram");
  assert.ok(page.body.includes("joystick"), "o 'Como jogar' fala do joystick");
  assert.ok(page.body.includes("cordinha"), "o 'Como jogar' explica a cordinha do balão");
  const css = await get(`http://localhost:${port}/client/style.css`);
  assert.strictEqual(css.status, 200);
  assert.ok(css.body.includes("@media (max-height: 500px)"), "tem a regra de tela baixa (celular virado)");
  assert.ok(css.body.includes("#joystick"), "tem o estilo do joystick");
  assert.ok(css.body.includes("body.emotes-open"), "a barra de emotes esconde os controles quando abre");
  assert.ok(!css.body.includes("#dpad"), "o estilo do D-pad saiu");
  const gameJs = await get(`http://localhost:${port}/client/game.js`);
  assert.strictEqual(gameJs.status, 200);
  assert.ok(gameJs.body.includes("balloonRide"), "o jogo sabe da carona no balão");
  assert.ok(gameJs.body.includes("stickDirection"), "o jogo usa a direção do joystick");
  assert.ok(gameJs.body.includes('type: "leave"'), "o jogo manda o 'leave' ao sair do lounge");
});

// ---------- 6. sair do lounge (WebSocket) ----------
// Mesmos ajudantes de test/integration.test.js: o servidor manda o
// `hello` assim que a conexão abre, então o teste guarda tudo que chega
// num buffer desde a criação do socket.
function waitFor(ws, predicate, timeoutMs = 8000) {
  const buf = ws._buffer || [];
  const idx = buf.findIndex((raw) => {
    try { return predicate(JSON.parse(raw)); } catch { return false; }
  });
  if (idx >= 0) return Promise.resolve(JSON.parse(buf.splice(idx, 1)[0]));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.removeListener("message", onMsg);
      reject(new Error("tempo esgotado esperando mensagem do servidor"));
    }, timeoutMs);
    function onMsg(raw) {
      const str = raw.toString();
      let data;
      try { data = JSON.parse(str); } catch { return; }
      if (predicate(data)) {
        clearTimeout(timer);
        ws.removeListener("message", onMsg);
        if (ws._buffer) {
          const i = ws._buffer.indexOf(str);
          if (i >= 0) ws._buffer.splice(i, 1);
        }
        resolve(data);
      }
    }
    ws.on("message", onMsg);
  });
}

function bufferMessages(ws) {
  ws._buffer = [];
  ws.on("message", (raw) => { ws._buffer.push(raw.toString()); });
  return ws;
}

const APPEARANCE = { fur: "branco", hair: "nenhum", eyes: "castanho", ears: "compridas", hat: "nenhum", clothes: "nenhuma", wings: "nenhuma" };

async function joinPlayer(port, nickname) {
  const ws = bufferMessages(new WebSocket(`ws://localhost:${port}`));
  await new Promise((resolve) => ws.on("open", resolve));
  ws.send(JSON.stringify({ type: "join", nickname, appearance: APPEARANCE }));
  return ws;
}

test("sair do lounge: no meio do jogo o 'leave' é recusado (o botão só existe no lounge)", async () => {
  await new Promise((r) => setTimeout(r, 100));
  const port = server.address().port;
  const a = await joinPlayer(port, "SaidaA");
  const b = await joinPlayer(port, "SaidaB");
  await waitFor(a, (d) => d.type === "mapStart");
  assert.strictEqual(game.phase, "playing");
  assert.strictEqual(game.players.size, 2);
  a.send(JSON.stringify({ type: "leave" }));
  await new Promise((r) => setTimeout(r, 500));
  const gotLeft = (a._buffer || []).some((raw) => {
    try { return JSON.parse(raw).type === "left"; } catch { return false; }
  });
  assert.strictEqual(gotLeft, false, "no meio do jogo não recebe 'left'");
  assert.strictEqual(game.players.size, 2, "os dois continuam na sala");
  // Deixa os dois conectados para o próximo teste (lounge).
  global.__v17wsA = a;
  global.__v17wsB = b;
});

test("sair do lounge: no lounge o 'leave' tira o jogador da sala e os outros continuam", async () => {
  const a = global.__v17wsA;
  const b = global.__v17wsB;
  assert.ok(a && b, "os dois jogadores do teste anterior continuam conectados");
  startLounge([]);
  await waitFor(b, (d) => d.type === "lounge");
  assert.strictEqual(game.phase, "lounge");
  a.send(JSON.stringify({ type: "leave" }));
  const left = await waitFor(a, (d) => d.type === "left");
  assert.strictEqual(left.type, "left");
  const gone = await waitFor(b, (d) => d.type === "playerLeft" && d.nickname === "SaidaA");
  assert.strictEqual(gone.nickname, "SaidaA", "os outros veem que ele saiu");
  assert.strictEqual(game.players.size, 1, "só sobra o outro jogador");
  assert.strictEqual(game.phase, "lounge", "o lounge continua para quem ficou");
  // Quem saiu fechou a aba: não tira mais ninguém da sala.
  a.close();
  await new Promise((r) => setTimeout(r, 300));
  assert.strictEqual(game.players.size, 1);
  b.close();
  await new Promise((r) => setTimeout(r, 300));
  assert.strictEqual(game.players.size, 0);
});

test("removePlayer: jogador que não está na sala devolve null e não quebra nada", () => {
  assert.strictEqual(removePlayer({}), null);
  assert.strictEqual(typeof removePlayer, "function");
});
