// Toca do Coelho — peças do xamã: empilhar e apoiar (v6).
// A caixa e a tábua são para CONSTRUIR: uma peça fica apoiada sobre a
// outra (caixa em cima de tábua, tábua em cima de caixa, caixa em cima de
// caixa...), e o coelho sobe em cima — não é fantasma, não atravessa.
// Cada peça sólida tem altura fixa e ocupa um vão vertical [bottom, top]:
// - tábua: 3,0 x 0,8, altura 0,2 (ponte/plataforma baixa)
// - caixa: 1,0 x 1,0, altura 1,0 (degrau)
// - trampolim: 1,2 x 1,2, altura 0,3 (v7: empilha como as outras — em
//   cima de caixa ou tábua — e continua impulsionando a partir da
//   altura onde foi colocado, para a construção crescer mais alto)
// O balão NÃO entra aqui: flutua (topo 2,2) e mantém o comportamento atual.
// Funções puras, para o servidor usar e os testes conferirem.

const SHAMAN_SOLID = {
  tabua: { w: 3, d: 0.8, h: 0.2 },
  caixa: { w: 1, d: 1, h: 1.0 },
  trampolim: { w: 1.2, d: 1.2, h: 0.3 },
};

function isSolidItem(item) {
  return item === "tabua" || item === "caixa" || item === "trampolim";
}

// A peça nova, colocada no ponto (x, z), apoia em quê? No topo mais alto
// entre as peças sólidas (e as plataformas do mapa) cujo vão o ponto cai
// dentro — com uma folguinha de 0,2 para o clique não precisar ser exato.
// Sem nada embaixo, o apoio é o chão (0).
// maxTop: só conta apoios com topo até essa altura — ao recalcular uma
// peça que perdeu o apoio, as peças que estão EM CIMA dela não contam
// (senão a peça de baixo "subia" para cima da de cima).
function supportTopAt(objects, platforms, x, z, exceptId, maxTop) {
  const ceiling = maxTop === undefined ? Infinity : maxTop;
  let best = 0;
  for (const o of objects || []) {
    if (o.id === exceptId) continue;
    if (!isSolidItem(o.item)) continue;
    if (o.top > ceiling + 0.01) continue;
    const dim = SHAMAN_SOLID[o.item];
    if (Math.abs(x - o.x) <= dim.w / 2 + 0.2 && Math.abs(z - o.z) <= dim.d / 2 + 0.2) {
      if (o.top > best) best = o.top;
    }
  }
  for (const p of platforms || []) {
    if (p.top > ceiling + 0.01) continue;
    if (Math.abs(x - p.x) <= p.w / 2 + 0.2 && Math.abs(z - p.z) <= p.d / 2 + 0.2) {
      if (p.top > best) best = p.top;
    }
  }
  return best;
}

// Onde a peça nova fica: bottom = apoio, top = apoio + altura.
function placeOn(objects, platforms, item, x, z) {
  const dim = SHAMAN_SOLID[item];
  if (!dim) return null;
  const bottom = supportTopAt(objects, platforms, x, z, null);
  return { bottom, top: bottom + dim.h };
}

// Uma peça perdeu o apoio (a peça de baixo expirou): ela DESCE até o
// apoio que ainda existe embaixo dela — não fica flutuando no ar. A ordem
// importa: de baixo para cima, para a peça de cima apoiar na que já desceu.
// Retorna true se alguma peça mudou de lugar.
function recomputeTops(objects, platforms) {
  const solids = (objects || []).filter((o) => isSolidItem(o.item));
  solids.sort((a, b) => a.bottom - b.bottom);
  let changed = false;
  for (const o of solids) {
    // o apoio só pode estar ABAIXO de onde a peça está agora (o.bottom):
    // a peça que estava em cima dela não é apoio, é carga.
    const bottom = supportTopAt(objects, platforms, o.x, o.z, o.id, o.bottom);
    const top = bottom + SHAMAN_SOLID[o.item].h;
    if (Math.abs(o.bottom - bottom) > 0.001 || Math.abs(o.top - top) > 0.001) {
      o.bottom = bottom;
      o.top = top;
      changed = true;
    }
  }
  return changed;
}

if (typeof module !== "undefined") {
  module.exports = { SHAMAN_SOLID, isSolidItem, supportTopAt, placeOn, recomputeTops };
}
