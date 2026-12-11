// Toca do Coelho — física e colisão em funções puras (sem Three.js),
// para o cliente usar e os testes conferirem.
// Unidades: o mundo tem 20 x 20 (x e z de -9.5 a 9.5).
// Pulo: velocidade 8, gravidade 22 (normal) ou 8 (mapa da lua).
// Asas: voo até y = 2.5 (não alcança o platô do mapa 4, que tem altura 3).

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

// Paredes (labirinto): se o ponto cair dentro de uma parede (com margem),
// volta para a posição anterior.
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

// Distância 3D (para pegar cenoura / entrar na toca).
function dist3(ax, ay, az, bx, by, bz) {
  return Math.hypot(ax - bx, ay - by, az - bz);
}

if (typeof module !== "undefined") {
  module.exports = { jumpApex, pointInRect, pointInCenteredRect, inLava, inPit, inThorns, resolveCircleObstacles, hitsWall, landingTop, standingOn, abovePlatform, dist3 };
}
if (typeof window !== "undefined") {
  window.TOCA_PHYSICS = { jumpApex, pointInRect, pointInCenteredRect, inLava, inPit, inThorns, resolveCircleObstacles, hitsWall, landingTop, standingOn, abovePlatform, dist3 };
}
