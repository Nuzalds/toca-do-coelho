// Toca do Coelho — física e colisão em funções puras (sem Three.js),
// para o cliente usar e os testes conferirem.
// Unidades: o mundo tem 20 x 20 (x e z de -9.5 a 9.5).
// Pulo: velocidade 8, gravidade 22.
// Asas: voo até y = 2.5 (não alcança o platô do mapa 3, que tem altura 3,2).

function jumpApex(jumpVelocity, gravity) {
  return (jumpVelocity * jumpVelocity) / (2 * gravity);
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

// Plataformas sólidas (caixas do mapa + objetos do xamã).
// Cada uma: {x, z, w, d, top}. Retorna o topo mais alto em que o jogador
// pousa ao cair, ou null se não pousar em nenhuma.
function landingTop(platforms, x, z, prevY, newY) {
  let best = null;
  for (const p of platforms) {
    if (!pointInCenteredRect(x, z, p.x, p.z, p.w, p.d)) continue;
    if (prevY >= p.top - 0.15 && newY <= p.top) {
      if (best === null || p.top > best) best = p.top;
    }
  }
  return best;
}

// O jogador está sobre alguma plataforma (para não queimar na lava)?
function standingOn(platforms, x, z, y) {
  return platforms.some(
    (p) => pointInCenteredRect(x, z, p.x, p.z, p.w, p.d) && Math.abs(y - p.top) < 0.15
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
    (p) => pointInCenteredRect(x, z, p.x, p.z, p.w, p.d) && y >= p.top - 0.15
  );
}

// Coisas SÓLIDAS (v6): caixas do mapa, tábuas e caixas do xamã, trampolim.
// Cada uma ocupa um vão vertical [bottom, top] e um retângulo no chão.
// O coelho NÃO atravessa: se o corpo dele (de y até y + height) bate no
// vão da coisa, o movimento lateral é bloqueado. Mas se os pés já estão
// acima do topo (pulou para cima dela), ele passa por cima — é assim que
// se sobe nas peças. Parado EM CIMA (y = top) também não bloqueia.
// boxes: [{x, z, w, d, bottom, top}].
function hitsSolidBox(boxes, x, z, radius, y, height) {
  return boxes.some((b) => {
    if (y >= b.top - 0.02 || y + height <= b.bottom) return false;
    return x > b.x - b.w / 2 - radius && x < b.x + b.w / 2 + radius &&
      z > b.z - b.d / 2 - radius && z < b.z + b.d / 2 + radius;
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
    const xMin = b.x - b.w / 2 - radius, xMax = b.x + b.w / 2 + radius;
    const zMin = b.z - b.d / 2 - radius, zMax = b.z + b.d / 2 + radius;
    const inX0 = x0 > xMin && x0 < xMax, inZ0 = z0 > zMin && z0 < zMax;
    const inX1 = nx > xMin && nx < xMax, inZ1 = nz > zMin && nz < zMax;
    if (!inX1 || !inZ1) return false; // destino fora da margem: livre
    if (!inX0 || !inZ0) return true; // de fora para dentro: bloqueia
    // já estava dentro da margem: só bloqueia se for mais fundo
    const depth = (x, z) => Math.max(Math.abs(x - b.x) - b.w / 2, Math.abs(z - b.z) - b.d / 2);
    return depth(nx, nz) < depth(x0, z0) - 0.001;
  });
}
function dist3(ax, ay, az, bx, by, bz) {
  return Math.hypot(ax - bx, ay - by, az - bz);
}

if (typeof module !== "undefined") {
  module.exports = { jumpApex, pointInRect, pointInCenteredRect, inLava, inPit, inThorns, resolveCircleObstacles, hitsWall, landingTop, standingOn, abovePlatform, hitsSolidBox, solidBlocked, dist3 };
}
if (typeof window !== "undefined") {
  window.TOCA_PHYSICS = { jumpApex, pointInRect, pointInCenteredRect, inLava, inPit, inThorns, resolveCircleObstacles, hitsWall, landingTop, standingOn, abovePlatform, hitsSolidBox, solidBlocked, dist3 };
}
