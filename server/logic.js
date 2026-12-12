// Toca do Coelho — regras do jogo em funções puras (dá para testar sem servidor).
// Regras da Vanuza:
// - Cenoura vale 1 ponto para quem pegou.
// - Só o PRIMEIRO a entrar na toca ganha 2 pontos de bônus.
// - Quem entrar depois também conta na ordem de chegada (2º, 3º... até 10º),
//   mas não ganha os 2 pontos.
// - Vence quem tiver mais pontos no final dos 4 mapas.
// - Placar: pontos de cada jogador + média de pontos por mapa.
// - Xamã: o campeão do mapa anterior vira o xamã do próximo mapa.
//   No mapa 1 (sem campeão anterior), o xamã é o primeiro jogador que entrou.
// - Sala: no máximo 10 jogadores.

const { CATALOG, findItem, DEFAULT_APPEARANCE, freshOwned } = require("../shared/items");
const { MAPS, MAX_PLAYERS } = require("./maps");

function createPlayer(nickname) {
  return {
    nickname,
    score: 0, // pontos (vale para o ranking)
    carrots: 0, // cenouras (moeda da loja; não diminui o ranking)
    totalCarrots: 0, // cenouras coletadas NA VIDA (v12): só sobe, nunca abaixa (nem gastando na loja)
    mapsPlayed: 0,
    mapScore: 0, // pontos feitos no mapa atual
    arrivals: [], // posição de chegada em cada mapa (1 = primeiro...)
    owned: freshOwned(),
    appearance: { ...DEFAULT_APPEARANCE },
    isShaman: false,
    hasCarrot: false, // visual: mostra a cenoura nas costas do coelho
    takenCarrots: new Set(), // cenouras PEGAS neste mapa (coleta por jogador)
    enteredHole: false, // já entrou na toca neste mapa (conta uma só vez)
    x: 0, z: 0, y: 0,
  };
}

// Pode pegar esta cenoura? Coleta POR JOGADOR (v6+cenouras): cada um pega
// a sua — quem já pegou esta não pega de novo, mas os outros ainda podem
// pegar a mesma. Não há limite de quantas carregar: as cenouras vêm
// antes da toca, e o coelho busca todas as do mapa antes de entrar nela.
function canPickCarrot(player, carrotId) {
  return !player.takenCarrots.has(carrotId);
}

// Pegar uma cenoura: +1 ponto (e +1 cenoura na moeda). A DOURADA (v11)
// vale 3 pontos (points=3) — mas a moeda é +1 cenoura do mesmo jeito
// (uma cenoura coletada) e conta para entrar na toca como as outras.
// O TOTAL VITALÍCIO (v12) também sobe +1 por cenoura pegada (a dourada
// conta como 1 cenoura coletada; os 3 pontos dela são só do placar).
// Devolve false se o jogador já tinha pegado esta (não pontua duas
// vezes a mesma). Sem carrotId (testes antigos), só pontua.
function awardCarrot(player, carrotId, points) {
  if (carrotId !== undefined) {
    if (player.takenCarrots.has(carrotId)) return false;
    player.takenCarrots.add(carrotId);
  }
  const pts = points === undefined ? 1 : points;
  player.score += pts;
  player.carrots += 1;
  player.totalCarrots = (player.totalCarrots || 0) + 1;
  player.mapScore += pts;
  player.hasCarrot = true;
  return true;
}

// Pode entrar na toca? Precisa ter pegado pelo menos 1 cenoura neste
// mapa (as cenouras vêm antes da toca) e ainda não ter entrado nele.
function canEnterHole(player) {
  return player.takenCarrots.size >= 1 && !player.enteredHole;
}

// Entrar na toca. Retorna a posição de chegada (1, 2, 3...).
// Só o 1º ganha +2 de bônus. Conta uma só vez por mapa.
function awardHoleEntry(player, arrivalsSoFar) {
  const position = arrivalsSoFar + 1;
  player.arrivals.push(position);
  if (position === 1) {
    player.score += 2;
    player.carrots += 2;
    player.mapScore += 2;
  }
  player.hasCarrot = false;
  player.enteredHole = true;
  return position;
}

// Quem venceu o mapa: mais pontos feitos no mapa; empate = quem chegou primeiro.
function mapWinner(players) {
  const ranked = [...players].sort((a, b) => {
    if (b.mapScore !== a.mapScore) return b.mapScore - a.mapScore;
    const aFirst = a.arrivals.length ? a.arrivals[a.arrivals.length - 1] : 99;
    const bFirst = b.arrivals.length ? b.arrivals[b.arrivals.length - 1] : 99;
    return aFirst - bFirst;
  });
  return ranked[0] || null;
}

// Escolhe o xamã do próximo mapa: campeão do mapa anterior; se não houver
// campeão (ninguém pontuou), mantém o xamã atual; se não houver xamã,
// o primeiro jogador da lista.
function chooseShaman(players, previousWinner, currentShaman) {
  if (previousWinner) return previousWinner.nickname;
  if (currentShaman) return currentShaman;
  return players.length ? players[0].nickname : null;
}

// Ranking geral: mais pontos primeiro; desempate por melhor chegada.
function ranking(players) {
  return [...players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const bestA = a.arrivals.length ? Math.min(...a.arrivals) : 99;
    const bestB = b.arrivals.length ? Math.min(...b.arrivals) : 99;
    return bestA - bestB;
  });
}

// Média de pontos por mapa (1 casa decimal).
function averagePoints(player) {
  if (!player.mapsPlayed) return 0;
  return Math.round((player.score / player.mapsPlayed) * 10) / 10;
}

// Linha do placar: posição, nome, pontos, média, melhor chegada, cenouras.
function scoreboard(players) {
  return ranking(players).map((p, i) => ({
    posicao: i + 1,
    nickname: p.nickname,
    pontos: p.score,
    media: averagePoints(p),
    melhorChegada: p.arrivals.length ? Math.min(...p.arrivals) : null,
    chegadas: [...p.arrivals],
    cenouras: p.carrots,
    totalCarrots: p.totalCarrots || 0, // cenouras coletadas na vida (v12)
    xama: !!p.isShaman,
  }));
}

// Loja: comprar um item com cenouras. Não mexe no ranking (só na moeda).
// Retorna {ok, reason} — reason em português para mostrar na tela.
function buyItem(player, category, itemId) {
  const item = findItem(category, itemId);
  if (!item) return { ok: false, reason: "Item não existe." };
  if (!CATALOG[category]) return { ok: false, reason: "Categoria inválida." };
  // Conta antiga sem esta categoria no `owned` (ex.: "glasses", que
  // chegou na v8): começa com os grátis dela, em vez de quebrar no push.
  if (!Array.isArray(player.owned[category])) player.owned[category] = freshOwned()[category];
  if (player.owned[category].includes(itemId)) {
    player.appearance[category] = itemId;
    return { ok: true, reason: "Item já era seu — equipado!" };
  }
  if (player.carrots < item.price) {
    return { ok: false, reason: `Faltam cenouras: custa ${item.price} e você tem ${player.carrots}.` };
  }
  player.carrots -= item.price;
  player.owned[category].push(itemId);
  player.appearance[category] = itemId;
  return { ok: true, reason: `${item.name} comprado por ${item.price} cenouras!` };
}

// Equipar um item já comprado.
function equipItem(player, category, itemId) {
  if (!(player.owned[category] || []).includes(itemId)) {
    return { ok: false, reason: "Você ainda não tem esse item." };
  }
  player.appearance[category] = itemId;
  return { ok: true, reason: "Equipado!" };
}

// Zera a PARTIDA de um jogador (pontos, chegadas, cenouras do mapa) mas
// MANTÉM a carteira: cenouras (moeda da loja), itens comprados, aparência
// e a conta — e o TOTAL VITALÍCIO (v12) também fica (é para a vida toda,
// não é da partida). É o que acontece quando começa uma nova partida depois do
// lounge (v7) — e no "Jogar de novo": o que o jogador ganhou fica com
// ele, só o placar recomeça.
function resetMatchState(player) {
  player.score = 0;
  player.mapsPlayed = 0;
  player.mapScore = 0;
  player.arrivals = [];
  player.isShaman = false;
  player.hasCarrot = false;
  player.takenCarrots = new Set();
  player.enteredHole = false;
  player.x = 0;
  player.z = 0;
  player.y = 0;
}

// Sala cheia?
function roomIsFull(playerCount) {
  return playerCount >= MAX_PLAYERS;
}

function totalMaps() {
  return MAPS.length;
}

if (typeof module !== "undefined") {
  module.exports = { createPlayer, canPickCarrot, awardCarrot, canEnterHole, awardHoleEntry, mapWinner, chooseShaman, ranking, averagePoints, scoreboard, buyItem, equipItem, resetMatchState, roomIsFull, totalMaps };
}
