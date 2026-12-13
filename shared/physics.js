// Toca do Coelho — física e colisão em funções puras (sem Three.js),
// para o cliente usar e os testes conferirem.
// Unidades: o mundo tem 20 x 20 (x e z de -9.5 a 9.5).
// Pulo: velocidade 8, gravidade 22.
// Asas: voo até y = 2.5 (não alcança o platô do mapa 3, que tem altura 3,2).
// Pulo para frente (v9): quando o coelho pula ANDANDO, ele salta em arco
// para frente, na direção em que está indo — como um coelho de verdade.
// Parado, o pulo continua o de sempre: reto para cima, no lugar.
// Por isso a direção do pulo é a direção do MOVIMENTO (não a do olhar):
// sem movimento não há para frente — o pulo é vertical.

function jumpApex(jumpVelocity, gravity) {
  return (jumpVelocity * jumpVelocity) / (2 * gravity);
}

// Tempo no ar de um pulo: sobe e desce com a mesma gravidade.
function jumpAirTime(jumpVelocity, gravity) {
  return (2 * jumpVelocity) / gravity;
}

// Distância do pulo para frente: velocidade para frente x tempo no ar.
// Com velocidade 3,5 e tempo 0,73 s, o salto andando tem ~2,5 m — cabe nas
// pedrinhas do mapa 1 (vão de 1,7 m) e nas ilhas do mapa 2 (vão de 2,2 m),
// e com a correção no ar (até 1,5 m/s) chega a 3,6 m, igual ao pulo de hoje
// segurando a direção no ar: nenhum salto fica mais longo do que já era.
// E soltando tudo no ar o salto encurta até ~1,45 m, para mirar em coisas
// pequenas (trampolim, caixinha) sem passar reto por cima delas.
function hopDistance(hopSpeed, airTime) {
  return hopSpeed * airTime;
}

// Direção do pulo para frente a partir do movimento (dx, dz): devolve a
// direção normalizada, ou null quando o coelho está parado (aí o pulo é
// vertical, no lugar — sem direção para frente).
function hopDirection(dx, dz) {
  const len = Math.hypot(dx, dz);
  if (len < 0.001) return null;
  return { x: dx / len, z: dz / len };
}

// Rotação da tábua (v15): o grupo do Three.js gira com rotation.y =
// angle, que leva o ponto local (lx, lz) para o mundo (lx*cos + lz*sin,
// -lx*sin + lz*cos). Aqui é o inverso: do mundo para o local da peça —
// é isto que deixa a tábua GIRADA continuar sólida e andável (a
// colisão é testada no quadro local da tábua, como se ela não tivesse
// girado). Sem ângulo (0 ou ausente), é só a posição menos o centro.
function toLocalFrame(x, z, cx, cz, angle) {
  const dx = x - cx, dz = z - cz;
  const c = Math.cos(angle || 0), s = Math.sin(angle || 0);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

// Ponto dentro de um retângulo que pode estar girado (tábua girada):
// box = {x, z, w, d, angle}. Sem angle, é o pointInCenteredRect de sempre.
function pointInBox(x, z, box) {
  const l = toLocalFrame(x, z, box.x, box.z, box.angle || 0);
  return Math.abs(l.x) <= box.w / 2 && Math.abs(l.z) <= box.d / 2;
}

// Vértices de um retângulo girado (para o teste de encostar do prego).
function rotatedRectCorners(cx, cz, w, d, angle) {
  const c = Math.cos(angle || 0), s = Math.sin(angle || 0);
  const hw = w / 2, hd = d / 2;
  return [
    { x: cx + hw * c + hd * s, z: cz - hw * s + hd * c },
    { x: cx - hw * c + hd * s, z: cz + hw * s + hd * c },
    { x: cx - hw * c - hd * s, z: cz + hw * s - hd * c },
    { x: cx + hw * c - hd * s, z: cz - hw * s - hd * c },
  ];
}

// Dois retângulos girados se encostam? (SAT nos 4 eixos, com folga.)
// É o "encostada" do prego quando uma das tábuas está girada.
function rotatedRectsOverlap(a, b, slack) {
  const axes = [];
  for (const r of [a, b]) {
    const c = Math.cos(r.angle || 0), s = Math.sin(r.angle || 0);
    axes.push({ x: c, z: -s }); // eixo do comprimento
    axes.push({ x: s, z: c }); // eixo da largura
  }
  const ca = rotatedRectCorners(a.x, a.z, a.w + 2 * slack, a.d + 2 * slack, a.angle || 0);
  const cb = rotatedRectCorners(b.x, b.z, b.w + 2 * slack, b.d + 2 * slack, b.angle || 0);
  for (const ax of axes) {
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const p of ca) { const v = p.x * ax.x + p.z * ax.z; minA = Math.min(minA, v); maxA = Math.max(maxA, v); }
    for (const p of cb) { const v = p.x * ax.x + p.z * ax.z; minB = Math.min(minB, v); maxB = Math.max(maxB, v); }
    if (maxA < minB || maxB < minA) return false;
  }
  return true;
}

// Mola (v17): o xamã coloca NO AR (altura 0–6 m) e quem ENCOSTA
// nela voa bem alto — bem mais que o trampolim (2,75 m). O lançamento
// é para cima, com velocidade 16,5: o ápice é 16,5² / (2 x 22) = 6,2 m
// acima do ponto de contato. A mola não é sólida (não bloqueia o lado
// nem dá para pousar em cima): só o encostar lança.
const SPRING_H = 0.6;
const SPRING_MIN_Y = 0; // no chão (o xamã levanta ela no ar, até 6 m)
const SPRING_MAX_Y = 6;
const SPRING_DEFAULT_Y = 2.2;
const SPRING_LAUNCH_V = 16.5;
const SPRING_COOLDOWN_MS = 2500; // cada mola só lança de novo depois disto
const SPRING_BOOST_MS = 900; // o impulso vale por isto (nem asas nem escalada cortam)
function springLaunchVelocity(apexHeight, gravity) {
  return Math.sqrt(2 * (gravity || 22) * apexHeight);
}
function springApex(launchVelocity, gravity) {
  return (launchVelocity * launchVelocity) / (2 * (gravity || 22));
}
// Velocidade do lançamento a partir da altura y (v17): o coelho sobe até
// o teto da arena (6 m) — nunca acima dele. No chão, 16,25 (ápice em
// 6 m); a 3 m, 11,49 (ápice em 6 m); no teto, 0 (não lança). É o menor
// entre a velocidade nominal (16,5) e a velocidade para chegar ao teto.
function springLaunchVelocityFrom(y, gravity) {
  const g = gravity || 22;
  return Math.min(SPRING_LAUNCH_V, Math.sqrt(2 * g * Math.max(0, SPRING_MAX_Y - y)));
}
function clampSpringY(y) {
  if (!Number.isFinite(y)) return SPRING_DEFAULT_Y;
  return Math.max(SPRING_MIN_Y, Math.min(SPRING_MAX_Y, y));
}
// Encostou na mola? O coelho tem que estar perto no plano (a mola tem
// 0,8 de largura + o raio do coelho, 0,35) E com o corpo encostando no
// vão vertical dela [bottom, top] — por baixo, pelo lado ou por cima,
// tudo vale: encostou, voa.
function springTouch(px, pz, py, spring, radius, height) {
  const r = radius === undefined ? 0.35 : radius;
  const h = height === undefined ? 0.9 : height;
  if (Math.abs(px - spring.x) > 0.4 + r || Math.abs(pz - spring.z) > 0.4 + r) return false;
  return py < spring.top && py + h > spring.bottom;
}

// Tábuas do Transformice (v17): sem prego, a tábua colocada no ar CAI
// com a gravidade e GIRA (rodopia no ar) até bater no chão ou no apoio
// — e empurra o coelho que estiver no caminho, sem atravessar.
// Com prego VERMELHO, fica fixa no lugar (o comportamento de sempre).
// Com prego AMARELO, gira em volta do prego como um pêndulo (ponte que
// balança, gangorra).
const PLANK_FALL_G = 22; // mesma gravidade do pulo
const PLANK_H = 0.2; // altura da tábua normal (igual a SHAMAN_SOLID em server/shaman.js)
const PLANK_THIN_H = 0.15; // altura da tábua fina
const PLANK_SPIN_RATE = 2; // rad/s rodopiando enquanto cai
const PLANK_SWING_RATE = 1.5; // rad/s balançando no prego amarelo
const PLANK_SWING_MAX = 0.6; // rad (~34°): o balanço máximo
// Tempo até a tábua sem prego pousar (queda de y0 até restY).
function plankFallTime(y0, restY, gravity) {
  return Math.sqrt(2 * Math.max(0, y0 - restY) / (gravity || PLANK_FALL_G));
}
// Altura da tábua caindo: y0 - g t²/2, parada no descanso (restY).
function plankFallY(y0, restY, ageSeconds, gravity) {
  const g = gravity || PLANK_FALL_G;
  return Math.max(restY, y0 - 0.5 * g * ageSeconds * ageSeconds);
}
// Ângulo (giro) da tábua caindo: rodopia até pousar e PARA no ângulo em
// que pousou — depois disso ela é uma tábua parada, girada, como as
// outras (a colisão girada já existe desde a v15).
function plankFallAngle(a0, ageSeconds, landSeconds, spinRate) {
  const w = spinRate === undefined ? PLANK_SPIN_RATE : spinRate;
  const t = Math.min(ageSeconds, landSeconds);
  let a = (a0 + w * t) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a;
}
// Balanço do prego amarelo: pêndulo em volta do prego, amplitude `amp`
// (rad) e velocidade `rate` (rad/s). Determinístico do placedAt: todo
// mundo vê o mesmo balanço no mesmo instante.
function plankSwingAngle(ageSeconds, amp, rate) {
  return amp * Math.sin((rate === undefined ? PLANK_SWING_RATE : rate) * ageSeconds);
}
// Amplitude do balanço: o quanto a ponta da tábua pode descer sem bater
// no apoio embaixo do prego. `clearance` é a altura livre abaixo do
// prego; `radius` é a distância do prego até a ponta mais longe (metade
// do comprimento + o deslocamento do prego). Sem folga, quase não
// balança (gangorra no chão); com folga, balança até 0,6 rad.
function plankSwingAmp(clearance, radius) {
  if (!radius || radius <= 0) return 0;
  const free = Math.max(0, clearance - 0.05);
  return Math.min(PLANK_SWING_MAX, Math.asin(Math.min(1, free / radius)));
}
// Altura da superfície da tábua (para pousar em cima) no ponto (x, z).
// Tábua parada: o topo de sempre. Tábua de prego amarelo: a superfície
// balança — no prego é o topo, e ao longo da tábua sobe/desce com o
// balanço: altura = topo-no-prego + s * sin(ângulo), onde s é a
// distância do ponto até o prego, ao longo da tábua. `swing` é
// {pivotX, pivotZ, axisX, axisZ, top0, h, amp, rate, placedAt}.
// Tábua SEM PREGO que ainda está CAINDO: não é apoio (não dá para pousar
// nela) — devolve null. Depois de pousar, o topo é o descanso + altura.
// nowMs é o instante (para o balanço); sem ele, usa a data atual.
function platformTopAt(p, x, z, nowMs) {
  if (p.swing) {
    const s = p.swing;
    const now = nowMs === undefined ? Date.now() : nowMs;
    const age = Math.max(0, (now - (s.placedAt || now)) / 1000);
    const theta = plankSwingAngle(age, s.amp, s.rate);
    const along = (x - s.pivotX) * s.axisX + (z - s.pivotZ) * s.axisZ;
    return s.top0 + along * Math.sin(theta);
  }
  if ((p.kind === "tabua" || p.kind === "tabua-fina") && !p.nail && p.placedAt !== undefined) {
    const now = nowMs === undefined ? Date.now() : nowMs;
    const age = Math.max(0, (now - p.placedAt) / 1000);
    const tLand = plankFallTime(p.bottom || 0, p.restBottom !== undefined ? p.restBottom : 0);
    if (age < tLand) return null; // caindo: não é apoio
    return (p.restBottom !== undefined ? p.restBottom : 0) + (p.kind === "tabua-fina" ? PLANK_THIN_H : PLANK_H);
  }
  return p.top;
}

// Empurrão da tábua caindo (v17): o coelho que estiver no caminho da
// tábua é empurrado para fora do retângulo dela — sem atravessar. Devolve
// as saídas possíveis (do menor empurrão para o maior), cada uma como
// {x, z}, ou [] quando o coelho não está dentro do retângulo. O retângulo
// pode estar girado (a tábua rodopia enquanto cai): o empurrão é medido
// no quadro local dela. Quem chama escolhe a saída (a que não cai numa
// parede nem fora da arena; se nenhuma servir, o coelho sobe para cima
// da tábua).
function pushOutOfBox(px, pz, radius, box) {
  const l = toLocalFrame(px, pz, box.x, box.z, box.angle || 0);
  const hx = box.w / 2 + radius, hz = box.d / 2 + radius;
  if (Math.abs(l.x) >= hx || Math.abs(l.z) >= hz) return [];
  const penX = hx - Math.abs(l.x), penZ = hz - Math.abs(l.z);
  const toWorld = (lx, lz) => {
    const c = Math.cos(box.angle || 0), s = Math.sin(box.angle || 0);
    return { x: box.x + lx * c + lz * s, z: box.z - lx * s + lz * c };
  };
  const exits = [];
  const sx = l.x >= 0 ? 1 : -1, sz = l.z >= 0 ? 1 : -1;
  const ex = toWorld(sx * hx, l.z);
  const ez = toWorld(l.x, sz * hz);
  if (penX <= penZ) { exits.push(ex); exits.push(ez); }
  else { exits.push(ez); exits.push(ex); }
  return exits;
}

// Centro da tábua preso na arena (v17): a tábua tem que caber inteira
// dentro da arena (±9,5), girada ou não. Devolve o centro preso (ou o
// mesmo, quando já cabe).
function clampPlankCenter(item, x, z, angle) {
  const dims = { tabua: { w: 3, d: 0.8 }, "tabua-fina": { w: 4.5, d: 0.5 } }[item];
  if (!dims) return { x, z };
  const c = Math.abs(Math.cos(angle || 0)), s = Math.abs(Math.sin(angle || 0));
  const ex = (dims.w / 2) * c + (dims.d / 2) * s;
  const ez = (dims.w / 2) * s + (dims.d / 2) * c;
  return {
    x: Math.max(-9.5 + ex, Math.min(9.5 - ex, x)),
    z: Math.max(-9.5 + ez, Math.min(9.5 - ez, z)),
  };
}

// O retângulo da tábua (girado) encosta numa parede? (v17: a tábua sem
// prego não pode ser solta em cima de uma parede — ela atravessaria a
// parede ao cair. Testa os 4 cantos.)
function plankOverlapsWall(map, item, x, z, angle) {
  const dims = { tabua: { w: 3, d: 0.8 }, "tabua-fina": { w: 4.5, d: 0.5 } }[item];
  if (!dims) return false;
  const corners = rotatedRectCorners(x, z, dims.w, dims.d, angle || 0);
  return corners.some((c) => hitsWall(map, c.x, c.z, 0.05));
}

// Ponto da linha central da tábua (segmento de comprimento `len`, centro
// em (cx, cz), ângulo `angle`) mais perto do ponto (px, pz). É a junta
// do prego quando as tábuas se encostam giradas: a ponta, quando
// emendadas em linha; o cruzamento, quando se cruzam.
function closestPointOnCenterline(cx, cz, angle, len, px, pz) {
  const ux = Math.cos(angle || 0), uz = -Math.sin(angle || 0);
  let t = (px - cx) * ux + (pz - cz) * uz;
  t = Math.max(-len / 2, Math.min(len / 2, t));
  return { x: cx + ux * t, z: cz + uz * t };
}

// Escalada (v15): SEGURAR o PULAR colado na parede sobe sem parar, até
// o teto de 2,5 m — igual ao teto do voo das asas, e abaixo do platô do
// mapa 3 (3,2): escalando a cerca do vão atrás do platô ele não alcança
// o topo, então a toca continua só com a ajuda do xamã (ou balão), como
// manda a regra do mapa 3. Soltou o botão, cai de volta. No gelo não
// escala (slippery): a parede de gelo escorrega demais.
const WALL_CLIMB_SPEED = 2.2; // m/s subindo enquanto segurar o PULAR
const WALL_CLIMB_MAX_Y = 2.5;
function canClimb(holdingJump, grounded, y, slippery, touching) {
  return !!holdingJump && !grounded && y < WALL_CLIMB_MAX_Y && !slippery && !!touching;
}

// "Colado na parede" (v15): a parede está a até 0,2 além do encostado
// (o coelho tem raio `radius`). Sonda os 4 lados — não precisa apertar
// direção nenhuma, só estar colado na parede e segurar o PULAR.
function touchingWall(map, x, z, radius) {
  const probe = radius + 0.05, margin = 0.15;
  return hitsWall(map, x + probe, z, margin) || hitsWall(map, x - probe, z, margin) ||
    hitsWall(map, x, z + probe, margin) || hitsWall(map, x, z - probe, margin);
}

// Escalada de parede (v9, jeito antigo de apertar várias vezes): no ar, colado na parede
// e segurando a direção para ela, o pulo vale de novo — pulinho por
// pulinho o coelho sobe pela parede. A parede continua sólida (não dá
// para atravessar): o coelho só sobe pela face dela, e cai de volta
// quando para de pular. Só vale para paredes de verdade (cerca e
// labirinto): o lado de plataforma (platô, pedra, caixa, tábua) não
// conta, senão o coelho escalava o platô do mapa 3 sozinho, sem xamã.
// wallClingUntil é o instante até o qual o coelho está colado na parede
// (o loop renova a cada quadro em que ele aperta contra a parede).
// maxY é o teto da escalada: acima dele o pulo de parede não vale mais.
// (v15: o jogo não usa mais o pulo de parede — a dona não conseguiu
// escalar apertando várias vezes, e a escalada passou a ser SEGURAR o
// PULAR (ver canClimb). Estas funções ficam aqui, testadas, como as
// contas do mecanismo antigo.)
function canWallJump(grounded, y, wallClingUntil, now, maxY) {
  return !grounded && y < maxY && now < wallClingUntil;
}

// Balão subindo (v10): ao ser colocado ele SAI VOANDO PARA CIMA. Sobe
// 0,7 m por segundo a partir do topo 2,2 (o de sempre) até o teto de 6 m.
// O cliente soma o balanço de sempre (±0,2) por cima, para renderizar;
// aqui é só a base (sem balanço), para a física e o apoio não tremerem.
const BALLOON_BASE_TOP = 2.2;
const BALLOON_RISE_PER_SECOND = 0.7;
const BALLOON_MAX_TOP = 6.0;

function balloonTop(ageSeconds) {
  return Math.min(BALLOON_MAX_TOP, BALLOON_BASE_TOP + BALLOON_RISE_PER_SECOND * Math.max(0, ageSeconds));
}

function balloonTopAt(placedAtMs, nowMs) {
  return balloonTop((nowMs - placedAtMs) / 1000);
}

// Janela do "colado na parede" (v9, escalada): o loop marca o coelho
// como colado por esta janela depois de um passo bloqueado pela parede.
// Tem que cobrir pelo menos 3 quadros: num aparelho lento o intervalo
// entre quadros passa de 150 ms (o renderizador por software do teste
// chega a ~1 s por quadro) e a janela fixa de 150 ms expirava entre um
// quadro e outro — o pulo de parede nunca disparava. Num aparelho rápido
// (60 fps, quadro de ~16 ms) continua 150 ms, como antes. Teto de 1 s
// para o primeiro quadro depois de uma pausa longa não deixar a janela
// aberta para sempre.
function wallClingWindowMs(frameDtMs) {
  return Math.min(1000, Math.max(150, frameDtMs * 3));
}

// Velocidade do pulo de parede: o pulo normal (jumpV), mas limitada para
// o ápice não passar de maxY — com o teto em 2,5 (igual ao voo das asas),
// o coelho não alcança o platô do mapa 3 (3,2) escalando a cerca do vão
// atrás dele. Sem o limite, um pulo de parede a 2,4 de altura chegava a
// 3,66 e o coelho entrava na toca sozinho, sem precisar do xamã.
function wallJumpVelocity(y, gravity, maxY, jumpV) {
  const room = Math.max(0, maxY - y);
  return Math.min(jumpV, Math.sqrt(2 * gravity * room));
}

function pointInRect(x, z, rect) {
  return x >= rect.x && x <= rect.x + rect.w && z >= rect.z && z <= rect.z + rect.d;
}

// Retângulo centrado em (cx, cz) com largura w e profundidade d.
function pointInCenteredRect(x, z, cx, cz, w, d) {
  return Math.abs(x - cx) <= w / 2 && Math.abs(z - cz) <= d / 2;
}

function inLava(map, x, z, y) {
  if (y >= 0.5) return false;
  return (map.lava || []).some((lv) => pointInRect(x, z, lv));
}

function inPit(map, x, z, y) {
  if (y >= -0.5) return false;
  return (map.pits || []).some((p) => pointInRect(x, z, p));
}

// Espinhos (mapa 2): o chão inteiro é espinhoso, menos as áreas seguras
// (o nascimento, em thorns.safe). Encostar no espinho queima igual à
// lava: perde a cenoura e volta ao início. Acima de y = 0,5 (pulando ou
// sobre uma plataforma) não espeta — igual à lava.
function inThorns(map, x, z, y) {
  if (!map.thorns) return false;
  if (y >= 0.5) return false;
  for (const s of map.thorns.safe || []) {
    if (pointInRect(x, z, s)) return false;
  }
  return true;
}

// Círculos que bloqueiam (pedras, crateras): empurra o jogador para fora.
function resolveCircleObstacles(map, x, z, radius) {
  let nx = x, nz = z;
  for (const ob of map.obstacles || []) {
    const dx = nx - ob.x, dz = nz - ob.z;
    const dist = Math.hypot(dx, dz);
    const min = ob.r + radius;
    if (dist < min && dist > 0.0001) {
      nx = ob.x + (dx / dist) * min;
      nz = ob.z + (dz / dist) * min;
    }
  }
  return { x: nx, z: nz };
}

// Paredes (labirinto + borda da arena): se o ponto cair dentro de uma
// parede (com margem), volta para a posição anterior.
// PAREDE É PAREDE, sem exceção: bloqueia em QUALQUER altura — andando,
// pulando, voando com asas ou em cima de caixa empilhada (degrau). Não
// existe passar por cima de parede: a única forma de passar é contornar
// por onde o mapa permite (corredor, porta, volta). Por isso não há
// altura aqui: a parede é sólida do chão até onde o coelho alcançar.
function hitsWall(map, x, z, radius) {
  return (map.walls || []).some((w) =>
    x > w.x - radius && x < w.x + w.w + radius &&
    z > w.z - radius && z < w.z + w.d + radius
  );
}

// Passo TENTADO bateu numa parede? (v9, escalada) — olha o passo de
// (x0, z0) para (nx, nz), nos dois eixos, como o loop do jogo. Tem que
// ser o passo tentado, NÃO a posição atual: a posição atual nunca está
// dentro de uma parede (o loop reverte o passo que bateria nela), então
// testar a posição atual nunca detecta o coelho colado na parede. Foi
// assim que a escalada ficou sem funcionar no navegador: o "colado"
// nunca era marcado, o pulo de parede nunca disparava e o coelho só dava
// o pulo normal de 1,26 m, mesmo apertando para a parede sem parar.
function stepHitsWall(map, x0, z0, nx, nz, radius) {
  return hitsWall(map, nx, z0, radius) || hitsWall(map, nx, nz, radius);
}

// Plataformas sólidas (caixas do mapa + objetos do xamã).
// Cada uma: {x, z, w, d, top, angle?}. Retorna o topo mais alto em que o jogador
// pousa ao cair, ou null se não pousar em nenhuma. Com angle (tábua
// girada, v15), o teste é no quadro local da tábua. Com swing (tábua de
// prego amarelo, v17), o topo é a superfície balançando no ponto (x, z).
function landingTop(platforms, x, z, prevY, newY, nowMs) {
  let best = null;
  for (const p of platforms) {
    if (!pointInBox(x, z, p)) continue;
    const top = platformTopAt(p, x, z, nowMs);
    if (top === null) continue; // tábua caindo (v17): não é apoio
    if (prevY >= top - 0.15 && newY <= top) {
      if (best === null || top > best) best = top;
    }
  }
  return best;
}

// O jogador está sobre alguma plataforma (para não queimar na lava)?
function standingOn(platforms, x, z, y, nowMs) {
  return platforms.some((p) => {
    if (!pointInBox(x, z, p)) return false;
    const top = platformTopAt(p, x, z, nowMs);
    return top !== null && Math.abs(y - top) < 0.15; // tábua caindo: não é apoio
  });
}

// O jogador está sobre OU ACIMA de uma plataforma (pode pousar nela)?
// É isto que decide se ele queima na lava — não o standingOn.
// BUG achado no teste de navegador (rodada 6): a 60 fps o coelho subia só
// ~0,12 por quadro; no 2º quadro do pulo ele já estava 0,25 acima do topo
// da pedra (fora da tolerância de 0,15 do standingOn) e ainda abaixo de
// y = 0,5 (altura da lava) — queimava ao pular da própria pedra. Em
// câmera lenta (quadros de 0,05 s) o 1º quadro já passava de 0,5 e o bug
// não aparecia. Com abovePlatform o pulo inteiro (subida e descida) fica
// protegido enquanto o coelho estiver sobre a pedra; quem sai da pedra e
// cai na lava continua queimando, porque já não há plataforma embaixo.
function abovePlatform(platforms, x, z, y, nowMs) {
  return platforms.some((p) => {
    if (!pointInBox(x, z, p)) return false;
    const top = platformTopAt(p, x, z, nowMs);
    return top !== null && y >= top - 0.15; // tábua caindo: não é apoio
  });
}

// Coisas SÓLIDAS (v6): caixas do mapa, tábuas e caixas do xamã, trampolim.
// Cada uma ocupa um vão vertical [bottom, top] e um retângulo no chão.
// O coelho NÃO atravessa: se o corpo dele (de y até y + height) bate no
// vão da coisa, o movimento lateral é bloqueado. Mas se os pés já estão
// acima do topo (pulou para cima dela), ele passa por cima — é assim que
// se sobe nas peças. Parado EM CIMA (y = top) também não bloqueia.
// boxes: [{x, z, w, d, bottom, top, angle?}]. Com angle (tábua girada,
// v15), o teste é no quadro local da peça (a rotação preserva distâncias,
// então o raio e a margem valem do mesmo jeito).
function hitsSolidBox(boxes, x, z, radius, y, height) {
  return boxes.some((b) => {
    if (y >= b.top - 0.02 || y + height <= b.bottom) return false;
    const l = toLocalFrame(x, z, b.x, b.z, b.angle || 0);
    return l.x > -b.w / 2 - radius && l.x < b.w / 2 + radius &&
      l.z > -b.d / 2 - radius && l.z < b.d / 2 + radius;
  });
}

// Bloqueio com "saída" (v6): diz se o passo de (x0, z0) para (nx, nz)
// bate numa coisa sólida. Diferente do hitsSolidBox (que só diz se um
// ponto está dentro da margem), este olha a DIREÇÃO do passo:
// - de fora para dentro da margem: bloqueia (não atravessa);
// - já dentro da margem (o coelho caiu da beirada da plataforma e pousou
//   colado na lateral dela): só bloqueia se o passo for MAIS FUNDO, para
//   dentro; sair (afastar-se da coisa) é livre.
// Sem a saída, o coelho ficava grudado na lateral da plataforma depois
// de andar para fora da beirada dela: o passo para o norte caía exato na
// borda da margem (0,65) e o bloqueio não deixava ele sair dali.
// A "profundidade" d é a distância até o vão da coisa (0 na borda, maior
// para fora, negativa para dentro): sair é d aumentar.
function solidBlocked(boxes, x0, z0, nx, nz, radius, y, height) {
  return boxes.some((b) => {
    if (y >= b.top - 0.02 || y + height <= b.bottom) return false;
    // Tábua girada (v15): o passo é testado no quadro local da peça —
    // a "profundidade" e a saída valem do mesmo jeito, porque a rotação
    // preserva as distâncias.
    const p0 = toLocalFrame(x0, z0, b.x, b.z, b.angle || 0);
    const p1 = toLocalFrame(nx, nz, b.x, b.z, b.angle || 0);
    const xMin = -b.w / 2 - radius, xMax = b.w / 2 + radius;
    const zMin = -b.d / 2 - radius, zMax = b.d / 2 + radius;
    const inX0 = p0.x > xMin && p0.x < xMax, inZ0 = p0.z > zMin && p0.z < zMax;
    const inX1 = p1.x > xMin && p1.x < xMax, inZ1 = p1.z > zMin && p1.z < zMax;
    if (!inX1 || !inZ1) return false; // destino fora da margem: livre
    if (!inX0 || !inZ0) return true; // de fora para dentro: bloqueia
    // já estava dentro da margem: só bloqueia se for mais fundo
    const depth = (x, z) => Math.max(Math.abs(x) - b.w / 2, Math.abs(z) - b.d / 2);
    return depth(p1.x, p1.z) < depth(p0.x, p0.z) - 0.001;
  });
}
function dist3(ax, ay, az, bx, by, bz) {
  return Math.hypot(ax - bx, ay - by, az - bz);
}

// Grudar na parede para escalar (v16): devolve a posição colada na
// face da parede mais perto, quando a beirada do corpo está a até
// `maxGap` dela — ou null quando não há parede ao alcance. É o conserto
// da trava da escalada que a dona achou no jogo de verdade: ao andar
// até a cerca, o coelho para onde o último passo deixou ele — até 0,25 m
// da face (passo de andar: SPEED 5 x dt 0,05) — e a sonda "colado na
// parede" (touchingWall) só enxerga até 0,2 m. Parado a 0,204 m, por
// exemplo, segurar o PULAR sem direção nunca engatava a escalada: só
// saía o pulo normal de 1,26 m e caía. Com o grude, segurar o PULAR
// perto da parede puxa o coelho para a face e a escalada engata — a
// escalada continua só valendo colado na parede (o cliente só chama
// isto com o PULAR segurado e a subida do pulo já fria, então um toque
// rápido continua sendo só o pulo normal). Não vale no gelo (o cliente
// nem chama) nem para plataforma (só parede de verdade).
// Para cada parede, olha as 4 faces: o vão é a distância da beirada do
// corpo até a face; o coelho tem que estar na frente do vão da parede
// (o centro dentro do vão dela, com a folga do raio). Devolve o vão
// menor, já colado (centro = face ∓ raio).
function snapToWall(map, x, z, radius, maxGap) {
  let best = null;
  for (const w of map.walls || []) {
    // face norte (o coelho vem do sul, z maior): face em w.z + w.d
    if (x > w.x - radius && x < w.x + w.w + radius) {
      const gapN = (z - radius) - (w.z + w.d);
      if (gapN >= 0 && gapN <= maxGap && (!best || gapN < best.gap)) {
        best = { gap: gapN, x, z: w.z + w.d + radius };
      }
      const gapS = w.z - (z + radius);
      if (gapS >= 0 && gapS <= maxGap && (!best || gapS < best.gap)) {
        best = { gap: gapS, x, z: w.z - radius };
      }
    }
    // face oeste/leste (o coelho vem do leste/oeste)
    if (z > w.z - radius && z < w.z + w.d + radius) {
      const gapW = (x - radius) - (w.x + w.w);
      if (gapW >= 0 && gapW <= maxGap && (!best || gapW < best.gap)) {
        best = { gap: gapW, x: w.x + w.w + radius, z };
      }
      const gapE = w.x - (x + radius);
      if (gapE >= 0 && gapE <= maxGap && (!best || gapE < best.gap)) {
        best = { gap: gapE, x: w.x - radius, z };
      }
    }
  }
  return best ? { x: best.x, z: best.z } : null;
}

// Joystick virtual (v17, celular): o dedo arrasta o botão e o coelho
// anda na direção do arrasto — inclusive na DIAGONAL (o D-pad de 4
// direções não deixava andar/pular na diagonal). (x, z) é o arrasto em
// -1..1 (para cima na tela = z negativo, igual à tecla W). Zona morta
// 0,18: um tremidinho do dedo não anda o coelho. Devolve a direção
// normalizada + a força (0..1, para andar mais devagar com o botão
// pouco puxado), ou null quando o arrasto é muito pequeno.
const STICK_DEAD_ZONE = 0.18;
function stickDirection(x, z) {
  const len = Math.hypot(x, z);
  if (len < STICK_DEAD_ZONE) return null;
  const mag = Math.min(1, len);
  return { x: x / len, z: z / len, mag };
}

// Distância da câmera (v17): o fator multiplica a distância da câmera
// (12 de altura, 9,5 atrás). Em retrato (tela estreita) a câmera afasta
// para caber mais mapa na largura; em PAISAGEM no celular (tela baixa),
// a câmera afasta para o mapa INTEIRO caber na altura da tela — com o
// fator 1, a altura visível é ~16 m e o mapa (20 m) ficava cortado
// (o norte escondido atrás do HUD e o sul atrás dos controles). Com
// 1,45, a altura visível é ~23 m: o mapa inteiro cabe, com folga do HUD
// (os cantos do norte ficam abaixo dele) e dos controles. No computador
// (tela grande) nada muda (fator 1).
const LANDSCAPE_TOUCH_CAM_FACTOR = 1.45;
function camDistanceFactor(aspect, isTouch) {
  if (aspect >= 1) return isTouch ? LANDSCAPE_TOUCH_CAM_FACTOR : 1;
  return 1 + (1 - aspect) * 1.15;
}

// Balão com cordinha (v17): o balão tem uma cordinha pendurada e o
// coelho pode se prender nela e VOAR junto com o balão subindo — e quem
// pular EM CIMA do balão também viaja com ele (o balão carrega o
// coelho para cima). A cordinha tem 1,35 m: dentro do grupo do balão
// ela vai de 0,72 a 2,07, e o grupo fica em (topo - 2,2) — então a
// bolinha na ponta, a "alça" onde o coelho segura, fica em topo - 1,48.
// Pendurado nela, o coelho fica com os pés 2,3 m abaixo do topo do
// balão: o topo da cabeça dele é pés + 0,86, então a bolinha fica logo
// acima da cabeça dele, como quem segura a cordinha com as mãos para
// cima (com 1,6 m a bolinha ficaria na altura da barriga dele).
const BALLOON_STRING_LEN = 1.35;
const BALLOON_HANG_DROP = 2.3;
// Altura dos pés do coelho pendurado na cordinha (topo do balão - 2,3).
function balloonHangY(balloonTop) {
  return balloonTop - BALLOON_HANG_DROP;
}
// Dá para se prender na cordinha? O coelho tem que estar perto do balão
// (na horizontal, até 0,9 m do centro — a cesta tem 0,9 de largura) e
// ABAIXO da cesta (pelo menos 1,0 m abaixo do topo): quem já está perto
// do topo pula normal e pousa EM CIMA do balão, em vez de se prender na
// cordinha. E não pode estar longe demais embaixo (mais de 4,0 m abaixo
// do topo): a cordinha só desce 1,35 m da cesta, então de muito longe o
// coelho nem pulando alcança — o pulo sobe 1,45 m e a mão dele chega a
// ~1,2 m acima dos pés no ápice, então a bolinha (topo - 1,48) só está
// ao alcance enquanto o topo estiver até 4,0 m acima dos pés. Sem esse
// limite, ele agarrava a cordinha do chão com o balão lá em cima.
function nearBalloonString(px, pz, py, balloon, balloonTop) {
  const d = Math.hypot(px - balloon.x, pz - balloon.z);
  return d <= 0.9 && py < balloonTop - 1.0 && py >= balloonTop - 4.0;
}
// O coelho está em cima do balão (para viajar com ele)? Dentro da
// pegada da cesta (0,9 x 0,9) com a folga do corpo do coelho (0,35).
function onBalloonTop(px, pz, balloon) {
  return Math.abs(px - balloon.x) <= 0.8 && Math.abs(pz - balloon.z) <= 0.8;
}

if (typeof module !== "undefined") {
  module.exports = { jumpApex, jumpAirTime, hopDistance, hopDirection, canWallJump, wallJumpVelocity, wallClingWindowMs, canClimb, touchingWall, snapToWall, WALL_CLIMB_SPEED, WALL_CLIMB_MAX_Y, toLocalFrame, pointInBox, rotatedRectCorners, rotatedRectsOverlap, closestPointOnCenterline, BALLOON_BASE_TOP, BALLOON_RISE_PER_SECOND, BALLOON_MAX_TOP, balloonTop, balloonTopAt, pointInRect, pointInCenteredRect, inLava, inPit, inThorns, resolveCircleObstacles, hitsWall, stepHitsWall, landingTop, standingOn, abovePlatform, hitsSolidBox, solidBlocked, dist3, STICK_DEAD_ZONE, stickDirection, LANDSCAPE_TOUCH_CAM_FACTOR, camDistanceFactor, BALLOON_STRING_LEN, BALLOON_HANG_DROP, balloonHangY, nearBalloonString, onBalloonTop, SPRING_H, SPRING_MIN_Y, SPRING_MAX_Y, SPRING_DEFAULT_Y, SPRING_LAUNCH_V, SPRING_COOLDOWN_MS, SPRING_BOOST_MS, springLaunchVelocity, springLaunchVelocityFrom, springApex, clampSpringY, springTouch, PLANK_FALL_G, PLANK_H, PLANK_THIN_H, PLANK_SPIN_RATE, PLANK_SWING_RATE, PLANK_SWING_MAX, plankFallTime, plankFallY, plankFallAngle, plankSwingAngle, plankSwingAmp, platformTopAt, pushOutOfBox, clampPlankCenter, plankOverlapsWall };
}
if (typeof window !== "undefined") {
  window.TOCA_PHYSICS = { jumpApex, jumpAirTime, hopDistance, hopDirection, canWallJump, wallJumpVelocity, wallClingWindowMs, canClimb, touchingWall, snapToWall, WALL_CLIMB_SPEED, WALL_CLIMB_MAX_Y, toLocalFrame, pointInBox, rotatedRectCorners, rotatedRectsOverlap, closestPointOnCenterline, BALLOON_BASE_TOP, BALLOON_RISE_PER_SECOND, BALLOON_MAX_TOP, balloonTop, balloonTopAt, pointInRect, pointInCenteredRect, inLava, inPit, inThorns, resolveCircleObstacles, hitsWall, stepHitsWall, landingTop, standingOn, abovePlatform, hitsSolidBox, solidBlocked, dist3, STICK_DEAD_ZONE, stickDirection, LANDSCAPE_TOUCH_CAM_FACTOR, camDistanceFactor, BALLOON_STRING_LEN, BALLOON_HANG_DROP, balloonHangY, nearBalloonString, onBalloonTop, SPRING_H, SPRING_MIN_Y, SPRING_MAX_Y, SPRING_DEFAULT_Y, SPRING_LAUNCH_V, SPRING_COOLDOWN_MS, SPRING_BOOST_MS, springLaunchVelocity, springLaunchVelocityFrom, springApex, clampSpringY, springTouch, PLANK_FALL_G, PLANK_H, PLANK_THIN_H, PLANK_SPIN_RATE, PLANK_SWING_RATE, PLANK_SWING_MAX, plankFallTime, plankFallY, plankFallAngle, plankSwingAngle, plankSwingAmp, platformTopAt, pushOutOfBox, clampPlankCenter, plankOverlapsWall };
}
