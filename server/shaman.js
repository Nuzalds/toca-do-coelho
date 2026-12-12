// Toca do Coelho — peças do xamã: empilhar e apoiar (v6), prego e balão (v10).
// A caixa e a tábua são para CONSTRUIR: uma peça fica apoiada sobre a
// outra (caixa em cima de tábua, tábua em cima de caixa, caixa em cima de
// caixa...), e o coelho sobe em cima — não é fantasma, não atravessa.
// Cada peça sólida tem altura fixa e ocupa um vão vertical [bottom, top]:
// - tábua: 3,0 x 0,8, altura 0,2 (ponte/plataforma baixa)
// - tábua fina: 4,5 x 0,5, altura 0,15 (v10: ponte comprida e fina para
//   os vãos grandes dos mapas de céu e de noite)
// - caixa: 1,0 x 1,0, altura 1,0 (degrau)
// - trampolim: 1,2 x 1,2, altura 0,3 (v7: empilha como as outras — em
//   cima de caixa ou tábua — e continua impulsionando a partir da
//   altura onde foi colocado, para a construção crescer mais alto)
// O balão NÃO entra aqui como sólido: flutua e SOBE (v10, ver balloonTop).
// Mas uma tábua colocada EM CIMA do balão viaja com ele (ridesBalloon).
// Funções puras, para o servidor usar e os testes conferirem.

const SHAMAN_SOLID = {
  tabua: { w: 3, d: 0.8, h: 0.2 },
  "tabua-fina": { w: 4.5, d: 0.5, h: 0.15 },
  caixa: { w: 1, d: 1, h: 1.0 },
  trampolim: { w: 1.2, d: 1.2, h: 0.3 },
};

function isSolidItem(item) {
  return item === "tabua" || item === "tabua-fina" || item === "caixa" || item === "trampolim";
}

function isPlankItem(item) {
  return item === "tabua" || item === "tabua-fina";
}

// Balão subindo (v10): ao ser colocado ele SAI VOANDO PARA CIMA — ver
// balloonTop/balloonTopAt em shared/physics.js (o cliente usa os mesmos).
const P = require("../shared/physics");
const { BALLOON_BASE_TOP, BALLOON_RISE_PER_SECOND, BALLOON_MAX_TOP, balloonTop, balloonTopAt } = P;

// O apoio de uma peça nova no ponto (x, z): o topo mais alto entre as
// peças sólidas, os balões (topo atual, que sobe) e as plataformas do mapa
// cujo vão o ponto cai dentro — com uma folguinha de 0,2 para o clique
// não precisar ser exato. Sem nada embaixo, o apoio é o chão (0).
// maxTop: só conta apoios com topo até essa altura — ao recalcular uma
// peça que perdeu o apoio, as peças que estão EM CIMA dela não contam
// (senão a peça de baixo "subia" para cima da de cima).
// Devolve {top, balloonId}: balloonId é o balão que dá o apoio (quando o
// apoio é um balão, a tábua viaja com ele); null quando não é balão.
function supportInfo(objects, platforms, x, z, exceptId, maxTop, nowMs) {
  const ceiling = maxTop === undefined ? Infinity : maxTop;
  const now = nowMs === undefined ? Date.now() : nowMs;
  let best = 0;
  let balloonId = null;
  for (const o of objects || []) {
    if (o.id === exceptId) continue;
    if (o.item === "balao") {
      // Balão: apoio flutuante — o topo dele agora (sobe com o tempo).
      const top = balloonTopAt(o.placedAt || now, now);
      if (top > ceiling + 0.01) continue;
      if (Math.abs(x - o.x) <= 0.45 + 0.2 && Math.abs(z - o.z) <= 0.45 + 0.2) {
        if (top > best) { best = top; balloonId = o.id; }
      }
      continue;
    }
    if (!isSolidItem(o.item)) continue;
    if (o.top > ceiling + 0.01) continue;
    const dim = SHAMAN_SOLID[o.item];
    // Tábua girada (v15): o ponto tem que cair dentro do retângulo
    // GIRADO da peça (o teste é no quadro local dela) — com a folguinha
    // de 0,2 de sempre.
    const l = P.toLocalFrame(x, z, o.x, o.z, o.angle || 0);
    if (Math.abs(l.x) <= dim.w / 2 + 0.2 && Math.abs(l.z) <= dim.d / 2 + 0.2) {
      if (o.top > best) { best = o.top; balloonId = null; }
    }
  }
  for (const p of platforms || []) {
    if (p.top > ceiling + 0.01) continue;
    if (Math.abs(x - p.x) <= p.w / 2 + 0.2 && Math.abs(z - p.z) <= p.d / 2 + 0.2) {
      if (p.top > best) { best = p.top; balloonId = null; }
    }
  }
  return { top: best, balloonId };
}

function supportTopAt(objects, platforms, x, z, exceptId, maxTop, nowMs) {
  return supportInfo(objects, platforms, x, z, exceptId, maxTop, nowMs).top;
}

// Onde a peça nova fica: bottom = apoio, top = apoio + altura.
// ridesBalloon: o id do balão que dá o apoio (a tábua viaja com ele);
// null quando o apoio não é balão.
function placeOn(objects, platforms, item, x, z, nowMs) {
  const dim = SHAMAN_SOLID[item];
  if (!dim) return null;
  const info = supportInfo(objects, platforms, x, z, null, undefined, nowMs);
  return { bottom: info.top, top: info.top + dim.h, ridesBalloon: info.balloonId };
}

// PREGO (v10): ao confirmar a tábua, o prego vai
// NO MEIO dela (prendendo a tábua no lugar). Se tiver uma tábua ENCOSTADA
// na outra, o prego vai NA JUNTA das duas (unindo as duas tábuas).
// Devolve o prego como {dx, dz} (deslocamento a partir do centro da tábua
// nova) ou null quando o item não é tábua. "Encostada" = os retângulos
// (com 0,15 de folga) se tocam. A junta é o meio do trecho onde as duas
// tábuas se encostam: para duas tábuas lado a lado no eixo x, é a beira
// que elas dividem (o meio entre a beira da velha e a beira da nova).
// (v15, tábua GIRADA): o prego é devolvido no quadro LOCAL da tábua nova
// — assim ele gira junto com ela no desenho. Quando uma das tábuas está
// girada, "encostada" é o teste SAT dos retângulos girados, e a junta é
// o ponto da linha central da tábua nova mais perto do centro da velha
// (a ponta, quando emendadas em linha; o cruzamento, quando se cruzam).
// Sem giro (angle 0 dos dois lados), o cálculo é o de sempre, igualzinho.
function nailFor(objects, item, x, z, angle) {
  if (!isPlankItem(item)) return null;
  const dim = SHAMAN_SOLID[item];
  const ang = Number.isFinite(angle) ? angle : 0;
  const hw = dim.w / 2 + 0.15;
  const hd = dim.d / 2 + 0.15;
  let joint = null;
  for (const o of objects || []) {
    if (!isPlankItem(o.item)) continue;
    const od = SHAMAN_SOLID[o.item];
    const oang = Number.isFinite(o.angle) ? o.angle : 0;
    if (Math.abs(ang) < 0.001 && Math.abs(oang) < 0.001) {
      // (v10, sem giro) — o cálculo de sempre, na junta das beiras.
      const ohw = od.w / 2 + 0.15;
      const ohd = od.d / 2 + 0.15;
      // retângulos (com folga) se tocam?
      if (Math.abs(x - o.x) > hw + ohw || Math.abs(z - o.z) > hd + ohd) continue;
      // a junta é o meio entre as beiras que se encostam (sem a folga):
      // a beira da velha virada para a nova e a beira da nova virada para
      // a velha. Quando as tábuas se encostam de verdade, as duas beiras
      // são o mesmo ponto — o prego fica bem na junta.
      const ahw = dim.w / 2, ahd = dim.d / 2;
      const aohw = od.w / 2, aohd = od.d / 2;
      const mx = x > o.x
        ? ((o.x + aohw) + (x - ahw)) / 2
        : x < o.x
          ? ((o.x - aohw) + (x + ahw)) / 2
          : x;
      const mz = z > o.z
        ? ((o.z + aohd) + (z - ahd)) / 2
        : z < o.z
          ? ((o.z - aohd) + (z + ahd)) / 2
          : z;
      joint = { dx: mx - x, dz: mz - z };
      break;
    }
    // (v15, com giro) — as tábuas se encostam?
    if (!P.rotatedRectsOverlap(
      { x, z, w: dim.w, d: dim.d, angle: ang },
      { x: o.x, z: o.z, w: od.w, d: od.d, angle: oang }, 0.15)) continue;
    const j = P.closestPointOnCenterline(x, z, ang, dim.w, o.x, o.z);
    const local = P.toLocalFrame(j.x - x, j.z - z, 0, 0, ang);
    joint = { dx: local.x, dz: local.z };
    break;
  }
  return joint || { dx: 0, dz: 0 };
}

// Uma peça perdeu o apoio (a peça de baixo foi retirada ou sumiu): ela
// DESCE até o apoio que ainda existe embaixo dela — não fica flutuando
// no ar. A ordem importa: de baixo para cima, para a peça de cima apoiar
// na que já desceu.
// EXCEÇÕES (v10, prego):
// - tábua PREGADA (fixed): fica FIXA no lugar mesmo se o apoio de baixo
//   sumir — o prego segura ela no alto até o fim do mapa (v16). Não desce.
// - tábua no BALÃO (ridesBalloon): SOBE com o balão (o topo acompanha o
//   balão). Se o balão sumiu, ela perde o apoio e DESCE como as outras
//   (o prego segurava ela no balão, não no ar).
// Retorna true se alguma peça mudou de lugar.
function recomputeTops(objects, platforms, nowMs) {
  const now = nowMs === undefined ? Date.now() : nowMs;
  const solids = (objects || []).filter((o) => isSolidItem(o.item));
  solids.sort((a, b) => a.bottom - b.bottom);
  let changed = false;
  for (const o of solids) {
    // Tábua pregada e fora do balão: fixa, não se mexe.
    if (isPlankItem(o.item) && o.fixed && !o.ridesBalloon) continue;
    if (o.ridesBalloon) {
      // Tábua no balão: acompanha o balão. Se o balão sumiu, perde o
      // apoio e cai no cálculo normal abaixo (desce até o próximo apoio).
      const balloon = (objects || []).find((b) => b.id === o.ridesBalloon && b.item === "balao");
      if (balloon) {
        const top = balloonTopAt(balloon.placedAt || now, now);
        const bottom = top;
        const newTop = bottom + SHAMAN_SOLID[o.item].h;
        if (Math.abs(o.bottom - bottom) > 0.001 || Math.abs(o.top - newTop) > 0.001) {
          o.bottom = bottom;
          o.top = newTop;
          changed = true;
        }
        continue;
      }
      o.ridesBalloon = null;
    }
    // o apoio só pode estar ABAIXO de onde a peça está agora (o.bottom):
    // a peça que estava em cima dela não é apoio, é carga.
    const bottom = supportTopAt(objects, platforms, o.x, o.z, o.id, o.bottom, now);
    const top = bottom + SHAMAN_SOLID[o.item].h;
    if (Math.abs(o.bottom - bottom) > 0.001 || Math.abs(o.top - top) > 0.001) {
      o.bottom = bottom;
      o.top = top;
      changed = true;
    }
  }
  return changed;
}

// Itens sem prazo (v16): a peça fica até o FIM DO MAPA — não some mais
// em 30 s (balão: 20 s). O servidor limpa os objetos na troca de mapa
// (ver startMap em server.js). expiresAt null = sem prazo, nunca expira;
// com prazo (só em testes antigos), expira quando o prazo passa.
function isExpired(obj, nowMs) {
  return obj.expiresAt != null && obj.expiresAt <= nowMs;
}

// Retirar uma peça (v16, segurar para remover): tira a peça de id `id`
// da lista e devolve ela — ou null quando não achou. Quem chama tem que
// recalcular os apoios depois (recomputeTops), senão as peças que estavam
// em cima dela ficam flutuando no ar.
function removeObjectById(objects, id) {
  const idx = (objects || []).findIndex((o) => o.id === id);
  if (idx < 0) return null;
  return objects.splice(idx, 1)[0];
}

if (typeof module !== "undefined") {
  module.exports = { SHAMAN_SOLID, isSolidItem, isPlankItem, BALLOON_BASE_TOP, BALLOON_RISE_PER_SECOND, BALLOON_MAX_TOP, balloonTop, balloonTopAt, supportInfo, supportTopAt, placeOn, nailFor, recomputeTops, isExpired, removeObjectById };
}
