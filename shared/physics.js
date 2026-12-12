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
// girada, v15), o teste é no quadro local da tábua.
function landingTop(platforms, x, z, prevY, newY) {
  let best = null;
  for (const p of platforms) {
    if (!pointInBox(x, z, p)) continue;
    if (prevY >= p.top - 0.15 && newY <= p.top) {
      if (best === null || p.top > best) best = p.top;
    }
  }
  return best;
}

// O jogador está sobre alguma plataforma (para não queimar na lava)?
function standingOn(platforms, x, z, y) {
  return platforms.some(
    (p) => pointInBox(x, z, p) && Math.abs(y - p.top) < 0.15
  );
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
function abovePlatform(platforms, x, z, y) {
  return platforms.some(
    (p) => pointInBox(x, z, p) && y >= p.top - 0.15
  );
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

if (typeof module !== "undefined") {
  module.exports = { jumpApex, jumpAirTime, hopDistance, hopDirection, canWallJump, wallJumpVelocity, wallClingWindowMs, canClimb, touchingWall, snapToWall, WALL_CLIMB_SPEED, WALL_CLIMB_MAX_Y, toLocalFrame, pointInBox, rotatedRectCorners, rotatedRectsOverlap, closestPointOnCenterline, BALLOON_BASE_TOP, BALLOON_RISE_PER_SECOND, BALLOON_MAX_TOP, balloonTop, balloonTopAt, pointInRect, pointInCenteredRect, inLava, inPit, inThorns, resolveCircleObstacles, hitsWall, stepHitsWall, landingTop, standingOn, abovePlatform, hitsSolidBox, solidBlocked, dist3 };
}
if (typeof window !== "undefined") {
  window.TOCA_PHYSICS = { jumpApex, jumpAirTime, hopDistance, hopDirection, canWallJump, wallJumpVelocity, wallClingWindowMs, canClimb, touchingWall, snapToWall, WALL_CLIMB_SPEED, WALL_CLIMB_MAX_Y, toLocalFrame, pointInBox, rotatedRectCorners, rotatedRectsOverlap, closestPointOnCenterline, BALLOON_BASE_TOP, BALLOON_RISE_PER_SECOND, BALLOON_MAX_TOP, balloonTop, balloonTopAt, pointInRect, pointInCenteredRect, inLava, inPit, inThorns, resolveCircleObstacles, hitsWall, stepHitsWall, landingTop, standingOn, abovePlatform, hitsSolidBox, solidBlocked, dist3 };
}
