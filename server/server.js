// Toca do Coelho — servidor do jogo.
// Só Node + ws (+ mongodb e bcryptjs quando há contas). Sem express.
// Contas (apelido + senha): quando MONGODB_URI está configurada, o
// cadastro/login usa o MongoDB Atlas; sem ela, o jogo é só CONVIDADO,
// só com um apelido, e o save fica no navegador do jogador.
// A senha NUNCA é guardada em texto puro: só o hash (bcrypt) vai para
// o banco. A string de conexão vem de MONGODB_URI no .env — nunca
// escrita no código.
//
// Regras:
// - Sala: no máximo 10 jogadores.
// - 4 mapas. Cenoura = 1 ponto. Só o PRIMEIRO a entrar na toca ganha +2.
// - Cenouras FIXAS (1 no mapa 1, 2 no 2, 3 no 3, 4 no 4), em lugar
//   difícil; coleta POR JOGADOR — cada um pega a sua, a mesma cenoura
//   vale para os outros também. Para entrar na toca é preciso ter pegado
//   pelo menos 1 cenoura no mapa (uma só vez por mapa).
// - Quem entra depois conta na ordem de chegada (2º, 3º... até 10º).
// - O mapa termina no tempo (2 min) ou 15 s depois do primeiro entrar na toca.
// - Depois do último mapa: mostra o vencedor e todo mundo vai para o
//   LOUNGE (v7) — uma salinha com chat, telão de música (YouTube) e
//   emotes — por 60 s (ou antes, quando todos clicam em "Pronto!"), e
//   aí começa uma nova partida (o placar zera, as cenouras ficam).
// - Xamã: o campeão do mapa anterior vira o xamã do próximo; no mapa 1,
//   o xamã é o primeiro jogador que entrou.
// - Itens do xamã (tábua, caixa, balão, trampolim): só o xamã coloca,
//   no máximo 10 por mapa, FICAM ATÉ O FIM DO MAPA (v16: antes sumiam
//   em 30 s, balão 20 s). O xamã tira um item SEGURANDO sobre ele (v16).
//   Tábua, caixa e trampolim EMPILHAM (v7): o trampolim pode ir em cima
//   de caixa ou tábua e continua impulsionando da altura onde foi colocado.
// - Loja: itens de aparência comprados com cenouras (moeda do jogo).

const http = require("http");
const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");
const { MAPS, LOUNGE, MAP_DURATION_SECONDS, INTERMISSION_SECONDS, MAX_PLAYERS } = require("./maps");

// Duração do mapa em segundos. TOCA_MAP_DURATION só existe para os testes
// de navegador (o renderizador de software é ~15x mais lento que um celular
// de verdade) — o jogo de verdade sempre usa 120 s (2 min por mapa).
const MAP_DURATION = Math.max(10, parseInt(process.env.TOCA_MAP_DURATION || "", 10) || MAP_DURATION_SECONDS);
// TOCA_LOUNGE_SECONDS: só para os testes de navegador — o tempo no lounge
// em segundos (o jogo de verdade usa 60 s). Sem a variável, vale 60 s.
const LOUNGE_SECONDS = Math.max(5, parseInt(process.env.TOCA_LOUNGE_SECONDS || "", 10) || require("./lounge").LOUNGE_SECONDS);
const logic = require("./logic");
const { SHAMAN_ITEMS, SHAMAN_LIMITS, CATALOG } = require("../shared/items");
const P = require("../shared/physics"); // física pura (mola, tábua caindo, prego)
const shaman = require("./shaman"); // empilhar/apoiar as peças do xamã (v6)
const lounge = require("./lounge"); // lounge: chat, telão, emotes (v7)
const { createStore, blankAccount } = require("./db");
const auth = require("./auth");

// Contas: MongoDB Atlas quando MONGODB_URI está configurada; senão o
// jogo é só convidado (o guarda em memória só vale para os testes).
const store = createStore();
console.log(store.enabled
  ? "Contas ativadas (banco de dados configurado)."
  : "Contas desativadas — jogo só como convidado (sem MONGODB_URI).");

// TOCA_SEED_OLD_ACCOUNT: só para os testes de navegador — cria uma
// conta ANTIGA (sem código nem pergunta de recuperação) no banco em
// memória, para testar a migração da v13. Formato: "apelido:senha".
// (Síncrono de propósito: a conta existe antes do servidor aceitar
// conexões, sem corrida com o teste.)
if (process.env.TOCA_SEED_OLD_ACCOUNT && store.enabled) {
  const [seedNick, seedPass] = String(process.env.TOCA_SEED_OLD_ACCOUNT).split(":");
  if (seedNick && seedPass) {
    const bcryptjs = require("bcryptjs");
    const account = blankAccount(seedNick);
    delete account.recoveryCodeHash;
    delete account.secretAnswerHash;
    account.passwordHash = bcryptjs.hashSync(seedPass, 10);
    store.createAccount(account).catch(() => {});
  }
}

const PORT = Number(process.env.PORT || 3000);
// TOCA_START_MAP: só para os testes automatizados — começa o jogo num
// mapa específico (0 a 4) em vez do mapa 1. Sem a variável, é sempre 0.
const START_MAP = Math.min(MAPS.length - 1, Math.max(0, Number(process.env.TOCA_START_MAP || 0)));
const ROOT = path.join(__dirname, "..");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".md": "text/markdown; charset=utf-8",
};

// ---------- arquivos estáticos (nunca serve node_modules nem .env) ----------
function serveFile(req, res) {
  let urlPath = decodeURIComponent(req.url.split("?")[0]);
  if (urlPath === "/") urlPath = "/client/index.html";
  const file = path.normalize(path.join(ROOT, urlPath));
  if (!file.startsWith(ROOT) || file.includes("node_modules") || path.basename(file).startsWith(".env")) {
    res.writeHead(403); res.end("Proibido");
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end("Não encontrado"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
}

const server = http.createServer(serveFile);
const wss = new WebSocket.Server({ server });

// ---------- estado do jogo ----------
const game = {
  phase: "lobby", // lobby | playing | intermission | lounge
  mapIndex: 0,
  timeLeft: MAP_DURATION,
  arrivals: 0,
  finishCountdown: null, // segundos restantes após o 1º entrar na toca
  shaman: null,
  players: new Map(), // ws -> player
  carrots: [], // {id, x, z, y, taken}
  objects: [], // {id, item, x, z, bottom, top, expiresAt} — bottom/top: vão vertical da peça; expiresAt null = fica até o fim do mapa (v16)
  nextObjectId: 1,
  nextCarrotId: 1,
  timer: null,
  // lounge (v7): contagem até a próxima partida, quem já clicou em
  // "Pronto!", o vídeo do telão e o placar final da partida que acabou.
  loungeTimeLeft: 0,
  loungeReady: new Set(), // apelidos prontos para a próxima partida
  screenVideoId: null, // id do vídeo do YouTube no telão (null = telão vazio)
  screenBy: null, // quem colocou o vídeo no telão
  lastWinner: null,
  lastFinalBoard: [],
};

function map() { return MAPS[game.mapIndex]; }

function publicPlayer(p) {
  return {
    nickname: p.nickname, x: p.x, y: p.y, z: p.z,
    hasCarrot: p.hasCarrot, isShaman: p.isShaman,
    score: p.score, carrots: p.carrots,
    appearance: p.appearance,
  };
}

function broadcast(msg) {
  const text = JSON.stringify(msg);
  for (const ws of game.players.keys()) {
    if (ws.readyState === WebSocket.OPEN) ws.send(text);
  }
}

function send(ws, msg) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function spawnCarrots() {
  game.carrots = map().carrots.map((c) => ({
    id: game.nextCarrotId++, x: c.x, z: c.z, y: c.y, taken: false,
  }));
  // CENOURA DOURADA (v11): uma por mapa, vale 3 pontos (a normal vale
  // 1). É uma cenoura como as outras (cada jogador pega a sua, conta
  // para entrar na toca), só que dourada e valendo mais.
  const g = map().goldenCarrot;
  if (g) {
    game.carrots.push({ id: game.nextCarrotId++, x: g.x, z: g.z, y: g.y, taken: false, golden: true });
  }
}

function startMap(index) {
  // Se todo mundo saiu antes do mapa começar, volta para o lobby em vez
  // de travar a sala num mapa sem jogadores e sem temporizador.
  if (!game.players.size) { game.phase = "lobby"; return; }
  game.mapIndex = index;
  game.phase = "playing";
  game.timeLeft = MAP_DURATION;
  game.arrivals = 0;
  game.finishCountdown = null;
  game.objects = [];
  for (const p of game.players.values()) {
    p.mapScore = 0;
    p.hasCarrot = false;
    p.takenCarrots = new Set(); // cenouras pegas neste mapa (coleta por jogador)
    p.enteredHole = false;
    p.x = map().spawn.x; p.z = map().spawn.z; p.y = 0;
  }
  // Xamã: o campeão do mapa anterior vira o xamã do próximo; no 1º mapa
  // (ou quando ainda não há xamã — por exemplo, começando direto num
  // mapa que não é o 1), é o primeiro jogador que entrou.
  if (!game.shaman) {
    const first = [...game.players.values()][0];
    game.shaman = first ? first.nickname : null;
  }
  for (const p of game.players.values()) p.isShaman = p.nickname === game.shaman;
  spawnCarrots();
  broadcast({
    type: "mapStart", mapIndex: index, map: map(), shaman: game.shaman,
    carrots: game.carrots, timeLeft: game.timeLeft,
  });
}

function endMap() {
  // Incrementa os mapas jogados ANTES de montar o placar, senão a média
  // de pontos por mapa sai 0 no fim do 1º mapa.
  for (const p of game.players.values()) p.mapsPlayed += 1;
  const winner = logic.mapWinner([...game.players.values()]);
  const board = logic.scoreboard([...game.players.values()]);
  // O campeão deste mapa vira o xamã do próximo.
  game.shaman = logic.chooseShaman([...game.players.values()], winner, game.shaman);
  for (const p of game.players.values()) { p.mapScore = 0; p.hasCarrot = false; }
  game.phase = "intermission";
  broadcast({ type: "mapEnd", scoreboard: board, winner: winner ? winner.nickname : null, nextShaman: game.shaman });
  setTimeout(() => {
    if (game.mapIndex + 1 >= MAPS.length) {
      const finalBoard = logic.scoreboard([...game.players.values()]);
      broadcast({ type: "gameEnd", scoreboard: finalBoard, winner: finalBoard[0] ? finalBoard[0].nickname : null });
      startLounge(finalBoard);
    } else {
      startMap(game.mapIndex + 1);
    }
  }, INTERMISSION_SECONDS * 1000);
}

// ---------- lounge (v7) ----------
// Acabou o último mapa: mostra o vencedor e leva TODOS para o lounge —
// uma salinha com chat, telão de música e emotes — por 60 s (ou antes,
// quando todos clicarem em "Pronto!"). O placar final fica guardado para
// quem entrar no lounge depois (joined manda junto).
function startLounge(finalBoard) {
  if (!game.players.size) { game.phase = "lobby"; return; }
  game.phase = "lounge";
  game.loungeTimeLeft = LOUNGE_SECONDS;
  game.loungeReady = new Set();
  game.screenVideoId = null;
  game.screenBy = null;
  game.lastWinner = finalBoard[0] ? finalBoard[0].nickname : null;
  game.lastFinalBoard = finalBoard;
  game.objects = [];
  game.carrots = [];
  // No lounge ninguém é xamã (o menu do xamã some e o chapéu sai):
  // sem isso, o servidor continuava dizendo que o xamã do último mapa
  // era o xamã, e o menu voltava a aparecer no lounge a cada estado.
  // O game.shaman (apelido) fica guardado: é o campeão do último mapa,
  // que vira o xamã do 1º mapa da próxima partida (regra do campeão).
  // Só as marcas de cada jogador são apagadas durante o descanso.
  // Os coelhos nascem em roda no meio do lounge (não todos no mesmo ponto).
  const players = [...game.players.values()];
  players.forEach((p, i) => {
    p.isShaman = false;
    const angle = players.length > 1 ? (i / players.length) * Math.PI * 2 : 0;
    p.x = LOUNGE.spawn.x + Math.cos(angle) * 1.5;
    p.z = LOUNGE.spawn.z + Math.sin(angle) * 1.5;
    p.y = 0;
    p.hasCarrot = false;
  });
  broadcast({
    type: "lounge", map: LOUNGE, winner: game.lastWinner,
    scoreboard: finalBoard, countdown: game.loungeTimeLeft,
  });
}

// Acabou o descanso: começa uma NOVA partida. O placar zera, mas as
// cenouras (moeda da loja), os itens e a aparência ficam com cada um.
function startNewMatch() {
  if (!game.players.size) { game.phase = "lobby"; return; }
  for (const p of game.players.values()) logic.resetMatchState(p);
  game.shaman = null;
  game.loungeReady = new Set();
  game.screenVideoId = null;
  game.screenBy = null;
  game.lastWinner = null;
  game.lastFinalBoard = [];
  startMap(START_MAP);
}

// Começa antes da contagem acabar? Só quando TODOS os jogadores da sala
// já clicaram em "Pronto!" (e tem pelo menos 1 jogador).
function maybeStartEarly() {
  if (game.phase !== "lounge") return;
  if (game.players.size > 0 && game.loungeReady.size >= game.players.size) startNewMatch();
}

function tick() {
  // No lounge, o relógio conta até a próxima partida (60 s).
  if (game.phase === "lounge") {
    game.loungeTimeLeft -= 1;
    if (game.loungeTimeLeft <= 0) { startNewMatch(); return; }
    return;
  }
  if (game.phase !== "playing") return;
  if (game.finishCountdown !== null) {
    game.finishCountdown -= 1;
    if (game.finishCountdown <= 0) { endMap(); return; }
  } else {
    game.timeLeft -= 1;
    if (game.timeLeft <= 0) { endMap(); return; }
  }
  // Remove objetos do xamã vencidos (v16: nenhum vence mais — ficam até
  // o fim do mapa; o filtro só tira os que têm prazo, se algum dia voltar
  // a ter). Se uma peça de baixo sumiu, as de cima DESCEM até o apoio que
  // sobrou (não ficam flutuando no ar) — menos as tábuas pregadas (v10,
  // fixas) e as que viajam no balão (v10, sobem com ele). O recomputeTops
  // roda todo segundo (não só quando algo expira) para a tábua no balão
  // subir junto, sem solavanco.
  const now = Date.now();
  const before = game.objects.length;
  game.objects = game.objects.filter((o) => !shaman.isExpired(o, now));
  const dropped = shaman.recomputeTops(game.objects, map().platforms, now);
  if (game.objects.length !== before || dropped) broadcast({ type: "objects", objects: game.objects });
}

function snapshot() {
  broadcast({
    type: "state", phase: game.phase, mapIndex: game.mapIndex,
    timeLeft: game.timeLeft, finishCountdown: game.finishCountdown,
    shaman: game.shaman, carrots: game.carrots, objects: game.objects,
    players: [...game.players.values()].map(publicPlayer),
    loungeTimeLeft: game.loungeTimeLeft, ready: [...game.loungeReady],
    screenVideoId: game.screenVideoId, screenBy: game.screenBy,
  });
}

function resetGame() {
  for (const p of game.players.values()) {
    // O placar zera, mas a carteira fica: cenouras, itens e aparência.
    logic.resetMatchState(p);
    p.x = MAPS[START_MAP].spawn.x; p.z = MAPS[START_MAP].spawn.z;
  }
  game.shaman = null;
  game.loungeReady = new Set();
  game.screenVideoId = null;
  game.screenBy = null;
  game.lastWinner = null;
  game.lastFinalBoard = [];
  startMap(START_MAP);
}

// ---------- contas ----------
// Salva cenouras, itens e aparência da conta no banco. Só para quem
// entrou com conta; convidado continua com o save do navegador.
// O TOTAL VITALÍCIO (v12) também é salvo — ele só sobe, nunca abaixa
// (a compra desconta só a carteira, não o total).
async function saveAccount(player) {
  if (!player.accountKey) return;
  try {
    await store.updateAccount(player.accountKey, {
      carrots: player.carrots,
      totalCarrots: player.totalCarrots || 0,
      owned: player.owned,
      appearance: player.appearance,
    });
  } catch (err) {
    console.log("Não consegui salvar a conta no banco:", err && err.message);
  }
}

// Conta antiga (criada antes da v12, sem o total): o total começa com
// o saldo atual — não existe histórico de quanto já gastaram. Grava a
// migração no banco para não precisar calcular de novo.
async function migrateTotalCarrots(account) {
  if (Number.isFinite(Number(account.totalCarrots))) return Number(account.totalCarrots);
  const total = Number(account.carrots) || 0;
  try { await store.updateAccount(account.key, { totalCarrots: total }); } catch (err) {
    console.log("Não consegui migrar o total de cenouras:", err && err.message);
  }
  return total;
}

// ---------- amigos (v14) ----------
// Amigos só existem para quem tem CONTA (convidado não tem identidade
// para guardar a amizade). Só apelido e online/offline — nada de
// e-mail nem dado pessoal. Tudo em tempo real pelo WebSocket.
// A sala é ÚNICA (um servidor = uma sala, no máximo 10): aceitar um
// convite confirma que os dois já estão juntos na mesma sala.
// (Ficam aqui fora do ws.on("message") para o join e o close usarem também.)
// Acha a conexão de um jogador online pela chave da conta.
function wsByAccountKey(key) {
  for (const [otherWs, p] of game.players.entries()) {
    if (p.accountKey === key) return otherWs;
  }
  return null;
}
function isOnline(key) { return !!wsByAccountKey(key); }
// Avisa os amigos online que este jogador entrou/saiu (🟢/⚫).
async function notifyFriendsPresence(key, nickname, online) {
  try {
    const me = await store.findAccount(key);
    if (!me) return;
    for (const f of (me.friends || [])) {
      const fws = wsByAccountKey(f.key);
      if (fws) send(fws, { type: online ? "friendOnline" : "friendOffline", nickname });
    }
  } catch (err) { console.log("Não consegui avisar os amigos:", err && err.message); }
}
// Devolve a lista de amigos com online/offline + pedidos recebidos.
async function sendFriendsList(targetWs, key) {
  try {
    const me = await store.findAccount(key);
    if (!me) { send(targetWs, { type: "friendsList", friends: [], requests: [] }); return; }
    const friends = (me.friends || []).map((f) => ({ nickname: f.nickname, online: isOnline(f.key) }));
    const requests = (me.friendRequests || []).map((r) => ({ nickname: r.nickname }));
    send(targetWs, { type: "friendsList", friends, requests });
  } catch (err) {
    console.log("Não consegui buscar os amigos:", err && err.message);
    send(targetWs, { type: "friendsList", friends: [], requests: [] });
  }
}

// ---------- WebSocket ----------
// (v17) Tira o jogador da sala: guarda a conta dele, avisa os amigos
// online que ele saiu (⚫), tira o "Pronto!" dele (se os que ficaram já
// estavam todos prontos, a partida começa antes da contagem), avisa os
// outros (o jogador sumiu) e, se ele era o xamã, passa o xamã para
// outro. Se a sala ficou vazia, volta tudo para o começo. Usado quando
// o jogador SAI DO LOUNGE (botão "🚪 Sair", mensagem "leave") e quando
// a conexão cai — um só caminho para os dois, para não deixar o coelho
// dele preso no mapa. Devolve o jogador removido, ou null se ele já
// não estava na sala.
function removePlayer(ws) {
  const p = game.players.get(ws);
  if (!p) return null;
  saveAccount(p); // conta: guarda o que o jogador tinha ao sair
  // Amigos (v14): avisa os amigos online que saí (⚫).
  if (p.accountKey) notifyFriendsPresence(p.accountKey, p.nickname, false);
  game.players.delete(ws);
  game.loungeReady.delete(p.nickname);
  maybeStartEarly();
  broadcast({ type: "playerLeft", nickname: p.nickname });
  if (p.isShaman && game.players.size) {
    game.shaman = [...game.players.values()][0].nickname;
    for (const pl of game.players.values()) pl.isShaman = pl.nickname === game.shaman;
    broadcast({ type: "shamanChanged", shaman: game.shaman });
  }
  if (!game.players.size) {
    game.phase = "lobby";
    game.shaman = null;
    game.mapIndex = START_MAP;
    game.objects = [];
    game.carrots = [];
    game.loungeReady = new Set();
    game.screenVideoId = null;
    game.screenBy = null;
    game.lastWinner = null;
    game.lastFinalBoard = [];
    if (game.timer) { clearInterval(game.timer); game.timer = null; }
    if (game.snapshotTimer) { clearInterval(game.snapshotTimer); game.snapshotTimer = null; }
    // Cancela o início de mapa pendente: sem isso, ele disparava depois
    // com a sala vazia e travava o jogo (sem xamã, sem temporizador).
    if (game.startTimer) { clearTimeout(game.startTimer); game.startTimer = null; }
  }
  return p;
}

wss.on("connection", (ws) => {
  // Diz ao navegador se o cadastro existe neste servidor, para ele
  // mostrar (ou esconder) os botões de conta na tela inicial.
  send(ws, { type: "hello", accountsEnabled: store.enabled });

  ws.on("message", async (raw) => {
    let data;
    try { data = JSON.parse(raw); } catch { return; }
    const player = game.players.get(ws);

    if (data.type === "register") {
      if (!store.enabled) {
        send(ws, { type: "registerResult", ok: false, reason: "O cadastro não está ativado neste servidor — jogue como convidado." });
        return;
      }
      const nick = auth.validateNickname(data.nickname);
      if (!nick.ok) { send(ws, { type: "registerResult", ok: false, reason: nick.reason }); return; }
      const pass = auth.validatePassword(data.password);
      if (!pass.ok) { send(ws, { type: "registerResult", ok: false, reason: pass.reason }); return; }
      // Pergunta secreta (v13): obrigatória ao criar a conta — é a
      // segunda chance de recuperar a senha, junto com o código.
      const secret = auth.validateSecretAnswer(data.secretAnswer);
      if (!secret.ok) { send(ws, { type: "registerResult", ok: false, reason: secret.reason }); return; }
      const key = auth.accountKey(nick.nickname);
      try {
        const existing = await store.findAccount(key);
        if (existing) {
          send(ws, { type: "registerResult", ok: false, reason: "Esse apelido já tem conta. Tente entrar ou escolha outro apelido." });
          return;
        }
        const account = blankAccount(nick.nickname);
        account.passwordHash = await auth.hashPassword(pass.password);
        // Código de recuperação (v13): 8 letras/números, mostrado UMA
        // VEZ aqui para a pessoa anotar — no banco fica só o HASH.
        const recoveryCode = auth.generateRecoveryCode();
        account.recoveryCodeHash = await auth.hashPassword(recoveryCode);
        account.secretAnswerHash = await auth.hashPassword(auth.normalizeSecretAnswer(secret.answer));
        const created = await store.createAccount(account);
        if (!created) {
          send(ws, { type: "registerResult", ok: false, reason: "Esse apelido já tem conta. Tente entrar ou escolha outro apelido." });
          return;
        }
        ws.accountKey = key;
        ws.accountNickname = nick.nickname;
        send(ws, { type: "registerResult", ok: true, reason: `Conta criada! Bem-vindo, ${nick.nickname}!`, nickname: nick.nickname, carrots: 0, totalCarrots: 0, hasRecovery: true, recoveryCode, owned: created.owned, appearance: created.appearance });
      } catch (err) {
        console.log("Erro ao criar conta:", err && err.message);
        send(ws, { type: "registerResult", ok: false, reason: "Não consegui criar a conta agora. Tente de novo." });
      }
      return;
    }

    if (data.type === "login") {
      if (!store.enabled) {
        send(ws, { type: "loginResult", ok: false, reason: "O cadastro não está ativado neste servidor — jogue como convidado." });
        return;
      }
      const nick = auth.validateNickname(data.nickname);
      if (!nick.ok) { send(ws, { type: "loginResult", ok: false, reason: nick.reason }); return; }
      const key = auth.accountKey(nick.nickname);
      try {
        const account = await store.findAccount(key);
        if (!account) {
          send(ws, { type: "loginResult", ok: false, reason: "Não achei uma conta com esse apelido. Confira o apelido ou crie uma conta." });
          return;
        }
        const okPass = await auth.checkPassword(data.password, account.passwordHash);
        if (!okPass) {
          send(ws, { type: "loginResult", ok: false, reason: "Senha errada. Tente de novo." });
          return;
        }
        const alreadyIn = [...game.players.values()].some((p) => p.accountKey === key);
        if (alreadyIn) {
          send(ws, { type: "loginResult", ok: false, reason: "Essa conta já está jogando em outra janela." });
          return;
        }
        ws.accountKey = key;
        ws.accountNickname = account.nickname;
        const totalCarrots = await migrateTotalCarrots(account);
        // Conta antiga sem recuperação (v13): avisa para configurar
        // (código + pergunta) na próxima vez que entrar.
        const hasRecovery = !!(account.recoveryCodeHash && account.secretAnswerHash);
        send(ws, { type: "loginResult", ok: true, reason: `Olá de volta, ${account.nickname}!`, nickname: account.nickname, carrots: account.carrots, totalCarrots, hasRecovery, needsRecoverySetup: !hasRecovery, owned: account.owned, appearance: account.appearance });
      } catch (err) {
        console.log("Erro ao entrar na conta:", err && err.message);
        send(ws, { type: "loginResult", ok: false, reason: "Não consegui entrar na conta agora. Tente de novo." });
      }
      return;
    }

    // ---------- recuperação de senha (v13, sem e-mail) ----------
    // "Esqueci a senha": apelido + código de recuperação OU resposta da
    // pergunta secreta ("Qual o nome do seu melhor amigo ou amiga?").
    // Qualquer um dos dois certos deixa criar uma senha nova (4–64).
    // 5 tentativas erradas travam a recuperação por 15 minutos.
    if (data.type === "recover") {
      if (!store.enabled) {
        send(ws, { type: "recoverResult", ok: false, reason: "A recuperação não está ativada neste servidor." });
        return;
      }
      const nick = auth.validateNickname(data.nickname);
      if (!nick.ok) { send(ws, { type: "recoverResult", ok: false, reason: nick.reason }); return; }
      const pass = auth.validatePassword(data.newPassword);
      if (!pass.ok) { send(ws, { type: "recoverResult", ok: false, reason: pass.reason }); return; }
      const key = auth.accountKey(nick.nickname);
      try {
        const account = await store.findAccount(key);
        if (!account) {
          send(ws, { type: "recoverResult", ok: false, reason: "Não achei uma conta com esse apelido." });
          return;
        }
        if (!account.recoveryCodeHash || !account.secretAnswerHash) {
          send(ws, { type: "recoverResult", ok: false, reason: "Essa conta ainda não tem recuperação configurada. Entre com a senha e configure na área da conta." });
          return;
        }
        // Travada? (5 erros = 15 min sem tentar.)
        if (account.recoveryLockedUntil && account.recoveryLockedUntil > Date.now()) {
          const minutes = Math.ceil((account.recoveryLockedUntil - Date.now()) / 60000);
          send(ws, { type: "recoverResult", ok: false, reason: `Muitas tentativas erradas. Tente de novo em ${minutes} minuto(s).` });
          return;
        }
        // Vale o código OU a resposta — qualquer um dos dois certos abre.
        const code = String(data.code || "").trim().toUpperCase();
        const answer = auth.normalizeSecretAnswer(data.answer || "");
        let okCode = false, okAnswer = false;
        if (code) okCode = await auth.checkPassword(code, account.recoveryCodeHash);
        if (!okCode && answer) okAnswer = await auth.checkPassword(answer, account.secretAnswerHash);
        if (!okCode && !okAnswer) {
          const attempts = (Number(account.recoveryAttempts) || 0) + 1;
          const fields = { recoveryAttempts: attempts };
          if (attempts >= auth.RECOVERY_MAX_ATTEMPTS) {
            fields.recoveryLockedUntil = Date.now() + auth.RECOVERY_LOCK_MS;
            fields.recoveryAttempts = 0;
          }
          await store.updateAccount(key, fields);
          const left = auth.RECOVERY_MAX_ATTEMPTS - attempts;
          send(ws, { type: "recoverResult", ok: false, reason: left > 0 ? `Código ou resposta errados. Restam ${left} tentativa(s).` : "Código ou resposta errados. Muitas tentativas — a recuperação travou por 15 minutos." });
          return;
        }
        // Acertou: senha nova + zera as tentativas e a trava.
        await store.updateAccount(key, {
          passwordHash: await auth.hashPassword(pass.password),
          recoveryAttempts: 0,
          recoveryLockedUntil: 0,
        });
        send(ws, { type: "recoverResult", ok: true, reason: "Senha nova criada! Agora entre com ela." });
      } catch (err) {
        console.log("Erro ao recuperar a senha:", err && err.message);
        send(ws, { type: "recoverResult", ok: false, reason: "Não consegui recuperar a senha agora. Tente de novo." });
      }
      return;
    }

    // Configurar a recuperação (conta antiga, sem código nem pergunta, ou
    // trocar a pergunta): responde à pergunta secreta e ganha um código
    // novo na hora (o código antigo para de valer). Precisa estar logado.
    if (data.type === "setupRecovery") {
      const accountKey = ws.accountKey || (player && player.accountKey);
      if (!accountKey) {
        send(ws, { type: "setupRecoveryResult", ok: false, reason: "Entre na conta primeiro." });
        return;
      }
      const secret = auth.validateSecretAnswer(data.secretAnswer);
      if (!secret.ok) { send(ws, { type: "setupRecoveryResult", ok: false, reason: secret.reason }); return; }
      try {
        const recoveryCode = auth.generateRecoveryCode();
        await store.updateAccount(accountKey, {
          recoveryCodeHash: await auth.hashPassword(recoveryCode),
          secretAnswerHash: await auth.hashPassword(auth.normalizeSecretAnswer(secret.answer)),
          recoveryAttempts: 0,
          recoveryLockedUntil: 0,
        });
        send(ws, { type: "setupRecoveryResult", ok: true, reason: "Recuperação configurada! Guarde o código.", recoveryCode });
      } catch (err) {
        console.log("Erro ao configurar a recuperação:", err && err.message);
        send(ws, { type: "setupRecoveryResult", ok: false, reason: "Não consegui configurar agora. Tente de novo." });
      }
      return;
    }

    // "Meu código de recuperação": gera um código NOVO e mostra (o antigo
    // para de valer). O código fica só com hash no banco, então não dá
    // para mostrar o antigo de novo — gera-se um novo para anotar.
    // Precisa estar logado.
    if (data.type === "newRecoveryCode") {
      const accountKey = ws.accountKey || (player && player.accountKey);
      if (!accountKey) {
        send(ws, { type: "newRecoveryCodeResult", ok: false, reason: "Entre na conta primeiro." });
        return;
      }
      try {
        const recoveryCode = auth.generateRecoveryCode();
        await store.updateAccount(accountKey, {
          recoveryCodeHash: await auth.hashPassword(recoveryCode),
          recoveryAttempts: 0,
          recoveryLockedUntil: 0,
        });
        send(ws, { type: "newRecoveryCodeResult", ok: true, reason: "Código novo gerado! Anote — o antigo parou de valer.", recoveryCode });
      } catch (err) {
        console.log("Erro ao gerar o código:", err && err.message);
        send(ws, { type: "newRecoveryCodeResult", ok: false, reason: "Não consegui gerar o código agora. Tente de novo." });
      }
      return;
    }

    // ---------- amigos (v14) ----------
    const myKey = ws.accountKey || (player && player.accountKey);

    if (data.type === "friendsList") {
      if (!myKey) { send(ws, { type: "friendsList", friends: [], requests: [], needAccount: true }); return; }
      await sendFriendsList(ws, myKey);
      return;
    }

    if (data.type === "friendAdd") {
      if (!myKey) { send(ws, { type: "friendAddResult", ok: false, reason: "Crie uma conta para adicionar amigos." }); return; }
      const nick = auth.validateNickname(data.nickname);
      if (!nick.ok) { send(ws, { type: "friendAddResult", ok: false, reason: nick.reason }); return; }
      const targetKey = auth.accountKey(nick.nickname);
      if (targetKey === myKey) { send(ws, { type: "friendAddResult", ok: false, reason: "Você não pode adicionar a si mesmo." }); return; }
      try {
        const target = await store.findAccount(targetKey);
        if (!target) { send(ws, { type: "friendAddResult", ok: false, reason: "Não achei um jogador com esse apelido." }); return; }
        const me = await store.findAccount(myKey);
        if (!me) { send(ws, { type: "friendAddResult", ok: false, reason: "Não achei a sua conta." }); return; }
        if ((me.friends || []).some((f) => f.key === targetKey)) {
          send(ws, { type: "friendAddResult", ok: false, reason: `${target.nickname} já é seu amigo.` });
          return;
        }
        if ((target.friendRequests || []).some((r) => r.key === myKey)) {
          send(ws, { type: "friendAddResult", ok: false, reason: `Você já mandou um pedido para ${target.nickname}.` });
          return;
        }
        // O pedido vai para a conta do outro (mesmo offline — ele vê
        // quando entrar). Se ele estiver online, avisa na hora.
        const requests = [...(target.friendRequests || []), { key: myKey, nickname: me.nickname }];
        await store.updateAccount(targetKey, { friendRequests: requests });
        const targetWs = wsByAccountKey(targetKey);
        if (targetWs) send(targetWs, { type: "friendRequest", from: me.nickname });
        send(ws, { type: "friendAddResult", ok: true, reason: `Pedido enviado para ${target.nickname}!` });
      } catch (err) {
        console.log("Erro ao adicionar amigo:", err && err.message);
        send(ws, { type: "friendAddResult", ok: false, reason: "Não consegui enviar o pedido agora. Tente de novo." });
      }
      return;
    }

    if (data.type === "friendAccept" || data.type === "friendDecline") {
      if (!myKey) { send(ws, { type: "friendAcceptResult", ok: false, reason: "Entre na conta primeiro." }); return; }
      const nick = auth.validateNickname(data.nickname);
      if (!nick.ok) { send(ws, { type: "friendAcceptResult", ok: false, reason: nick.reason }); return; }
      const fromKey = auth.accountKey(nick.nickname);
      try {
        const me = await store.findAccount(myKey);
        if (!me) { send(ws, { type: "friendAcceptResult", ok: false, reason: "Não achei a sua conta." }); return; }
        const req = (me.friendRequests || []).find((r) => r.key === fromKey);
        if (!req) { send(ws, { type: "friendAcceptResult", ok: false, reason: "Esse pedido não existe mais." }); return; }
        // Tira o pedido da minha lista (aceitando ou recusando).
        await store.updateAccount(myKey, { friendRequests: (me.friendRequests || []).filter((r) => r.key !== fromKey) });
        if (data.type === "friendDecline") {
          // Recusado: some sem avisar nada constrangedor (o outro não fica sabendo).
          send(ws, { type: "friendAcceptResult", ok: true, reason: "Pedido recusado." });
          await sendFriendsList(ws, myKey);
          return;
        }
        // Aceito: os dois viram amigos (cada um ganha o outro na lista).
        const from = await store.findAccount(fromKey);
        if (!from) { send(ws, { type: "friendAcceptResult", ok: false, reason: "Não achei a conta de quem pediu." }); return; }
        await store.updateAccount(myKey, { friends: [...(me.friends || []), { key: fromKey, nickname: from.nickname }] });
        await store.updateAccount(fromKey, { friends: [...(from.friends || []), { key: myKey, nickname: me.nickname }] });
        send(ws, { type: "friendAcceptResult", ok: true, reason: `Você e ${from.nickname} agora são amigos!` });
        const fromWs = wsByAccountKey(fromKey);
        if (fromWs) {
          send(fromWs, { type: "friendAccepted", by: me.nickname });
          await sendFriendsList(fromWs, fromKey);
        }
        await sendFriendsList(ws, myKey);
      } catch (err) {
        console.log("Erro ao responder o pedido:", err && err.message);
        send(ws, { type: "friendAcceptResult", ok: false, reason: "Não consegui responder agora. Tente de novo." });
      }
      return;
    }

    if (data.type === "friendRemove") {
      if (!myKey) { send(ws, { type: "friendRemoveResult", ok: false, reason: "Entre na conta primeiro." }); return; }
      const nick = auth.validateNickname(data.nickname);
      if (!nick.ok) { send(ws, { type: "friendRemoveResult", ok: false, reason: nick.reason }); return; }
      const otherKey = auth.accountKey(nick.nickname);
      try {
        const me = await store.findAccount(myKey);
        const other = await store.findAccount(otherKey);
        if (me) await store.updateAccount(myKey, { friends: (me.friends || []).filter((f) => f.key !== otherKey) });
        if (other) await store.updateAccount(otherKey, { friends: (other.friends || []).filter((f) => f.key !== myKey) });
        send(ws, { type: "friendRemoveResult", ok: true, reason: `${nick.nickname} não é mais seu amigo.` });
        const otherWs = wsByAccountKey(otherKey);
        if (otherWs) await sendFriendsList(otherWs, otherKey);
        await sendFriendsList(ws, myKey);
      } catch (err) {
        console.log("Erro ao remover amigo:", err && err.message);
        send(ws, { type: "friendRemoveResult", ok: false, reason: "Não consegui remover agora. Tente de novo." });
      }
      return;
    }

    if (data.type === "friendInvite") {
      if (!myKey) { send(ws, { type: "friendInviteResult", ok: false, reason: "Crie uma conta para convidar amigos." }); return; }
      const nick = auth.validateNickname(data.nickname);
      if (!nick.ok) { send(ws, { type: "friendInviteResult", ok: false, reason: nick.reason }); return; }
      const targetKey = auth.accountKey(nick.nickname);
      try {
        const me = await store.findAccount(myKey);
        if (!me || !(me.friends || []).some((f) => f.key === targetKey)) {
          send(ws, { type: "friendInviteResult", ok: false, reason: "Só dá para convidar um amigo." });
          return;
        }
        const targetWs = wsByAccountKey(targetKey);
        if (!targetWs) {
          send(ws, { type: "friendInviteResult", ok: false, reason: `${nick.nickname} não está online agora.` });
          return;
        }
        send(targetWs, { type: "friendInvite", from: me.nickname });
        send(ws, { type: "friendInviteResult", ok: true, reason: `Convite enviado para ${nick.nickname}!` });
      } catch (err) {
        console.log("Erro ao convidar:", err && err.message);
        send(ws, { type: "friendInviteResult", ok: false, reason: "Não consegui convidar agora. Tente de novo." });
      }
      return;
    }

    if (data.type === "friendInviteAccept" || data.type === "friendInviteDecline") {
      if (!myKey) return;
      const nick = auth.validateNickname(data.nickname);
      if (!nick.ok) return;
      const fromKey = auth.accountKey(nick.nickname);
      try {
        const me = await store.findAccount(myKey);
        if (!me) return;
        const fromWs = wsByAccountKey(fromKey);
        if (!fromWs) return;
        if (data.type === "friendInviteAccept") {
          // Aceitou: os dois já estão na mesma sala (a sala é única) —
          // confirma para quem convidou que o amigo vem jogar junto.
          send(fromWs, { type: "friendInviteAccepted", by: me.nickname });
          send(ws, { type: "friendInviteResult", ok: true, reason: `Você vai jogar com ${nick.nickname}!` });
        } else {
          // Recusou: avisa de leve, sem constrangimento.
          send(fromWs, { type: "friendInviteResult", ok: false, reason: `${me.nickname} não pode jogar agora.` });
        }
      } catch (err) { console.log("Erro ao responder o convite:", err && err.message); }
      return;
    }

    if (data.type === "ranking") {
      // RANKING GERAL (v12): os 10 que mais coletaram cenouras na vida.
      // Vale para todo mundo ver (até convidado) — só apelido e total.
      try {
        const list = await store.ranking();
        send(ws, { type: "ranking", ranking: list });
      } catch (err) {
        console.log("Não consegui buscar o ranking:", err && err.message);
        send(ws, { type: "ranking", ranking: [] });
      }
      return;
    }

    if (data.type === "join") {
      if (player) return;
      if (logic.roomIsFull(game.players.size)) {
        send(ws, { type: "roomFull", message: "A sala está cheia (10 coelhos). Tente de novo daqui a pouco." });
        return;
      }
      let nickname = String(data.nickname || "").trim().slice(0, 16) || "Coelho";
      const taken = new Set([...game.players.values()].map((p) => p.nickname));
      if (taken.has(nickname)) {
        let n = 2;
        while (taken.has(`${nickname}${n}`)) n += 1;
        nickname = `${nickname}${n}`;
      }
      const p = logic.createPlayer(nickname);
      if (ws.accountKey) {
        // Quem entrou com conta: o BANCO é a verdade — cenouras, itens
        // e aparência vêm de lá, e o que o navegador mandar é ignorado.
        // É assim que a compra sobrevive ao recarregar a página.
        try {
          const account = await store.findAccount(ws.accountKey);
          if (account) {
            p.nickname = account.nickname;
            nickname = account.nickname;
            p.accountKey = ws.accountKey;
            p.carrots = Number(account.carrots) || 0;
            // Total vitalício (v12): vem do banco; conta antiga sem o
            // campo começa com o saldo atual (migração da v12).
            p.totalCarrots = await migrateTotalCarrots(account);
            for (const [cat, list] of Object.entries(CATALOG)) {
              const saved = Array.isArray(account.owned && account.owned[cat]) ? account.owned[cat] : [];
              p.owned[cat] = [...new Set(saved.filter((id) => list.some((it) => it.id === id)))];
              if (!p.owned[cat].length) p.owned[cat] = logic.createPlayer(nickname).owned[cat];
            }
            if (account.appearance) {
              for (const [cat, id] of Object.entries(account.appearance)) {
                if (p.owned[cat] && p.owned[cat].includes(id)) p.appearance[cat] = id;
              }
            }
          }
        } catch (err) {
          console.log("Não consegui carregar a conta no banco:", err && err.message);
        }
      }
      // Itens já comprados (salvos no navegador do jogador): o cliente
      // envia o `owned` dele; o servidor só aceita itens que existem no
      // catálogo, para ninguém inventar item que não comprou.
      if (!p.accountKey && data.owned && typeof data.owned === "object") {
        for (const [cat, list] of Object.entries(CATALOG)) {
          const sent = Array.isArray(data.owned[cat]) ? data.owned[cat] : [];
          const valid = sent.filter((id) => list.some((it) => it.id === id));
          p.owned[cat] = [...new Set([...p.owned[cat], ...valid])];
        }
      }
      if (!p.accountKey && data.appearance) {
        for (const [cat, id] of Object.entries(data.appearance)) {
          if (p.owned[cat] && p.owned[cat].includes(id)) p.appearance[cat] = id;
        }
      }
      // No lounge, o coelho nasce na salinha (não no mapa da partida).
      const curMap = game.phase === "lounge" ? LOUNGE : map();
      p.x = curMap.spawn.x; p.z = curMap.spawn.z;
      game.players.set(ws, p);
      // Amigos (v14): avisa os amigos online que entrei (🟢).
      if (p.accountKey) notifyFriendsPresence(p.accountKey, p.nickname, true);
      send(ws, {
        type: "joined", nickname, account: p.accountKey ? p.nickname : null,
        myCarrots: p.carrots, totalCarrots: p.totalCarrots || 0, owned: p.owned, appearance: p.appearance,
        catalog: require("../shared/items").CATALOG,
        shamanItems: SHAMAN_ITEMS, totalMaps: MAPS.length,
        phase: game.phase, mapIndex: game.mapIndex, map: curMap,
        timeLeft: game.timeLeft,
        shaman: game.phase === "lounge" ? null : game.shaman, carrots: game.carrots,
        // Quem entra no meio do lounge já recebe o vencedor, o placar e
        // o telão — sem isso, ele chegava numa sala vazia de informação.
        lounge: game.phase === "lounge" ? {
          winner: game.lastWinner, scoreboard: game.lastFinalBoard,
          countdown: game.loungeTimeLeft,
          screenVideoId: game.screenVideoId, screenBy: game.screenBy,
        } : null,
      });
      broadcast({ type: "playerJoined", nickname });
      if (game.phase === "lobby") {
        game.phase = "playing";
        game.timer = game.timer || setInterval(tick, 1000);
        game.snapshotTimer = game.snapshotTimer || setInterval(snapshot, 100);
        game.startTimer = game.startTimer || setTimeout(() => startMap(START_MAP), 1500);
      }
      return;
    }

    if (!player) return;

    if (data.type === "move") {
      player.x = Number(data.x) || 0;
      player.y = Number(data.y) || 0;
      player.z = Number(data.z) || 0;
      return;
    }

    if (data.type === "pickup") {
      const carrot = game.carrots.find((c) => c.id === data.carrotId);
      if (!carrot || game.phase !== "playing") return;
      // Coleta POR JOGADOR (v6+cenouras): a cenoura é FIXA e cada um pega
      // a sua — quem já pegou esta não pega de novo, mas os outros ainda
      // podem pegar a mesma. A cenoura NÃO some do mapa nem reaparece em
      // outro lugar: ela só some para quem já pegou.
      if (!logic.canPickCarrot(player, carrot.id)) return;
      // A posição vem na mensagem (o coelho está ali NA HORA da coleta):
      // a posição guardada pode estar até 100 ms atrasada (o cliente só
      // manda "move" 10x por segundo) e um pulo/teleporte deixaria a
      // coleta ser recusada à toa. A distância é conferida com a posição
      // da hora da coleta, não com a guardada.
      if (typeof data.x === "number" && typeof data.z === "number") {
        player.x = data.x; player.z = data.z; player.y = data.y || 0;
      }
      const d = Math.hypot(player.x - carrot.x, (player.y || 0) - carrot.y, player.z - carrot.z);
      if (d > 2) return;
      // CENOURA DOURADA (v11): vale 3 pontos (a normal vale 1). A moeda
      // é +1 cenoura do mesmo jeito (uma cenoura coletada) e conta para
      // entrar na toca como as outras.
      logic.awardCarrot(player, carrot.id, carrot.golden ? 3 : 1);
      saveAccount(player); // conta: a cenoura ganha já fica guardada
      broadcast({ type: "carrotTaken", carrotId: carrot.id, by: player.nickname, score: player.score, carrots: player.carrots, golden: !!carrot.golden });
      return;
    }

    if (data.type === "hole") {
      const hole = map().hole;
      // Para entrar na toca é preciso ter pegado pelo menos 1 cenoura
      // neste mapa (as cenouras vêm antes da toca) e ainda não ter
      // entrado neste mapa — cada um conta uma só vez.
      if (game.phase !== "playing" || !logic.canEnterHole(player)) return;
      // A posição vem na mensagem (mesmo motivo da coleta: a guardada
      // pode estar até 100 ms atrasada).
      if (typeof data.x === "number" && typeof data.z === "number") {
        player.x = data.x; player.z = data.z; player.y = data.y || 0;
      }
      const d = Math.hypot(player.x - hole.x, (player.y || 0) - hole.y, player.z - hole.z);
      if (d > 2) return;
      const position = logic.awardHoleEntry(player, game.arrivals);
      game.arrivals += 1;
      saveAccount(player); // conta: o bônus da toca já fica guardado
      broadcast({ type: "holeEntry", nickname: player.nickname, position, bonus: position === 1 ? 2 : 0, score: player.score });
      if (position === 1 && game.finishCountdown === null) {
        game.finishCountdown = 15;
        broadcast({ type: "holeOpened", seconds: 15, message: "A toca foi aberta! 15 segundos para os outros chegarem." });
      }
      return;
    }

    if (data.type === "burned") {
      // Caiu na lava, no espinho ou num buraco: perde a cenoura e volta
      // ao início. A mensagem muda conforme o perigo (o cliente avisa
      // qual foi em data.hazard).
      player.hasCarrot = false;
      player.x = map().spawn.x; player.z = map().spawn.z; player.y = 0;
      const message = data.hazard === "espinho"
        ? "Você se espetou nos espinhos! Voltou ao início sem a cenoura."
        : "Você se queimou! Voltou ao início sem a cenoura.";
      send(ws, { type: "respawned", message });
      return;
    }

    if (data.type === "buy") {
      const result = logic.buyItem(player, data.category, data.itemId);
      if (result.ok) saveAccount(player); // conta: a compra fica guardada na hora
      send(ws, { type: "buyResult", ...result, carrots: player.carrots, appearance: player.appearance, owned: player.owned });
      return;
    }

    if (data.type === "equip") {
      const result = logic.equipItem(player, data.category, data.itemId);
      if (result.ok) saveAccount(player);
      send(ws, { type: "equipResult", ...result, appearance: player.appearance, owned: player.owned });
      return;
    }

    if (data.type === "place") {
      if (!player.isShaman || game.phase !== "playing") {
        send(ws, { type: "placeResult", ok: false, reason: "Só o xamã pode colocar objetos." });
        return;
      }
      const now = Date.now();
      if (player._lastPlace && now - player._lastPlace < SHAMAN_LIMITS.placeCooldownMs) return;
      if (game.objects.length >= SHAMAN_LIMITS.maxObjectsPerMap) {
        send(ws, { type: "placeResult", ok: false, reason: "Limite de objetos deste mapa atingido." });
        return;
      }
      const item = SHAMAN_ITEMS.find((i) => i.id === data.item);
      if (!item) return;
      let x = Math.max(-9.5, Math.min(9.5, Number(data.x) || 0));
      let z = Math.max(-9.5, Math.min(9.5, Number(data.z) || 0));
      // Ângulo da tábua (v15, girar 360°): o xamã gira o fantasma antes
      // de confirmar; sem ângulo (ou inválido), a tábua fica reta (0),
      // como sempre. Normalizado para 0..2π.
      const rawAngle = Number(data.angle);
      const angle = Number.isFinite(rawAngle) ? ((rawAngle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) : 0;
      // Peças de construção (tábua, tábua fina, caixa e trampolim — v7/v10):
      // uma fica apoiada sobre a outra — caixa em cima de tábua, tábua em
      // cima de caixa, TRAMPOLIM em cima de caixa ou tábua. É assim que o
      // xamã constrói a escada até a toca do mapa 3 (2 caixas = 2,0 + pulo
      // 1,45 = 3,45, alcança o platô de 3,2) — e com o trampolim em cima
      // da pilha o impulso sai da altura onde ele foi colocado, então a
      // construção cresce ainda mais alto. O apoio pode ser outra peça,
      // um balão (a tábua viaja com ele, v10) ou uma plataforma do mapa.
      // Tábua (normal ou fina) ganha PREGO automático (v10): no meio dela,
      // ou na junta quando encosta noutra tábua — e fica FIXA no alto
      // (não desce quando o apoio de baixo some), até o fim do mapa (v16).
      let bottom = 0;
      let top;
      let nail = null, fixed = false, ridesBalloon = null, restBottom = 0;
      if (data.item === "tabua" || data.item === "tabua-fina" || data.item === "caixa" || data.item === "trampolim") {
        // (v17) Não empilha em cima de tábua CAINDO (sem prego, ainda no
        // ar): espera ela pousar para colocar em cima dela.
        const info0 = shaman.supportInfo(game.objects, map().platforms, x, z, null, undefined, now);
        if (info0.movingSupport) {
          send(ws, { type: "placeResult", ok: false, reason: "Espera a tábua parar de cair para colocar em cima dela." });
          return;
        }
        const placed = shaman.placeOn(game.objects, map().platforms, data.item, x, z, now);
        bottom = placed.bottom;
        top = placed.top;
        ridesBalloon = placed.ridesBalloon;
        restBottom = placed.bottom;
        if (shaman.isPlankItem(data.item)) {
          // (v17) Altura da tábua: o xamã pode levantar o fantasma
          // (rodinha do mouse ou ▲▼ no celular) e soltar a tábua NO AR —
          // ela cai até o apoio (sem prego), balança no prego amarelo ou
          // fica fixa no prego vermelho. Sem altura (ou inválida), fica
          // no apoio, como sempre. A tábua cabe inteira na arena (o
          // centro é preso para ela não sair da arena).
          const clamped = P.clampPlankCenter(data.item, x, z, angle);
          x = clamped.x; z = clamped.z;
          const rawY = Number(data.y);
          const liftY = Number.isFinite(rawY) ? rawY : placed.bottom;
          bottom = Math.max(placed.bottom, Math.min(placed.bottom + 6, liftY));
          top = bottom + shaman.SHAMAN_SOLID[data.item].h;
          // (v17) Tipo de prego: vermelho FIXA a tábua no lugar (o de
          // sempre); amarelo prende num ponto só e ela BALANÇA em volta
          // dele (ponte que balança, gangorra); sem prego ela CAI com a
          // gravidade, girando, até o apoio. O prego vai no meio dela,
          // ou na junta quando encosta noutra tábua (regra da v10).
          const mode = ["none", "red", "yellow"].includes(data.nailMode) ? data.nailMode : "red";
          // (v17) Tábua sem prego não pode ficar em cima de uma parede
          // (ela atravessaria a parede ao cair): prega ela (vermelho ou
          // amarelo) ou coloca em outro lugar.
          if (mode === "none" && P.plankOverlapsWall(map(), data.item, x, z, angle)) {
            send(ws, { type: "placeResult", ok: false, reason: "A tábua sem prego não pode ficar em cima de uma parede — prega ela (vermelho ou amarelo) ou coloca em outro lugar." });
            return;
          }
          if (mode === "none") {
            nail = null;
            fixed = false;
          } else {
            const n = shaman.nailFor(game.objects, data.item, x, z, angle);
            nail = n ? { dx: n.dx, dz: n.dz, color: mode } : { dx: 0, dz: 0, color: mode };
            fixed = mode === "red" && !ridesBalloon; // vermelho e fora do balão: fixa no lugar
          }
        }
      } else if (data.item === "mola") {
        // Mola (v17): fica NO AR, na altura que o xamã escolheu (0,6–6 m)
        // — não precisa de apoio no chão. Quem encostar nela voa bem alto.
        const y = P.clampSpringY(Number(data.y));
        bottom = y;
        top = y + P.SPRING_H;
        restBottom = y;
      } else {
        // Balão flutua e SOBE (v10, topo 2,2 na hora de colocar, até 6 m):
        // o topo atual é calculado de placedAt (ver balloonTop). (v16) O
        // balão não some mais em 20 s: sobe até 6 m e fica lá até o fim
        // do mapa.
        top = 2.2;
        restBottom = 0;
      }
      // (v16) Sem prazo: o item fica até o fim do mapa (o servidor limpa
      // os objetos na troca de mapa). expiresAt null = nunca expira.
      player._lastPlace = now;
      const obj = { id: game.nextObjectId++, item: data.item, x, z, angle, bottom, top, restBottom, expiresAt: null, placedAt: now, nail, fixed, ridesBalloon };
      game.objects.push(obj);
      broadcast({ type: "objectPlaced", object: obj });
      return;
    }

    // Retirar um item do xamã (v16, segurar para remover): só o xamã, só
    // durante o mapa. Tira a peça e recalcula os apoios — as peças que
    // estavam em cima dela DESCEM até o apoio que sobrou (igual quando
    // uma peça de baixo sumia). Avisa todo mundo com a lista nova.
    if (data.type === "removeObject") {
      if (!player.isShaman || game.phase !== "playing") return;
      const removed = shaman.removeObjectById(game.objects, Number(data.id));
      if (!removed) return;
      shaman.recomputeTops(game.objects, map().platforms, Date.now());
      broadcast({ type: "objects", objects: game.objects });
      return;
    }

    // ---------- lounge (v7): chat, telão, emotes, pronto ----------
    if (data.type === "chat") {
      // O chat é SÓ do lounge: no meio da partida, ninguém fica digitando.
      if (game.phase !== "lounge") return;
      const v = lounge.validateChatText(data.text);
      if (!v.ok) { send(ws, { type: "chatResult", ok: false, reason: v.reason }); return; }
      const now = Date.now();
      if (player._lastChat && now - player._lastChat < 1000) return; // anti-spam
      player._lastChat = now;
      broadcast({ type: "chat", nickname: player.nickname, text: v.text });
      return;
    }

    if (data.type === "screen") {
      // Telão: qualquer jogador do lounge cola um link do YouTube e o
      // vídeo toca para todo mundo. Link inválido: avisa e não quebra nada.
      if (game.phase !== "lounge") return;
      const id = lounge.extractYouTubeId(data.url || "");
      if (!id) {
        send(ws, { type: "screenResult", ok: false, reason: "Esse link não é de um vídeo do YouTube. Cole um link do YouTube (youtube.com ou youtu.be)." });
        return;
      }
      game.screenVideoId = id;
      game.screenBy = player.nickname;
      broadcast({ type: "screen", videoId: id, by: player.nickname });
      return;
    }

    if (data.type === "screenStop") {
      if (game.phase !== "lounge") return;
      game.screenVideoId = null;
      game.screenBy = null;
      broadcast({ type: "screen", videoId: null, by: player.nickname });
      return;
    }

    if (data.type === "emote") {
      // Dançar, fingir que canta ou mandar um emoticon (que aparece em
      // cima da cabeça por 4 s). Vale no lounge E no jogo — todo mundo vê.
      const v = lounge.validateEmote(data.kind, data.emoji);
      if (!v.ok) return;
      const now = Date.now();
      if (player._lastEmote && now - player._lastEmote < 800) return; // anti-spam
      player._lastEmote = now;
      broadcast({ type: "emote", nickname: player.nickname, kind: v.kind, emoji: v.emoji || null });
      return;
    }

    if (data.type === "leave") {
      // SAIR DO LOUNGE (v17): o jogador sai da sala e volta para a tela
      // inicial — os outros continuam jogando normalmente. Só vale no
      // lounge: o botão "🚪 Sair" só aparece lá, nunca no meio do jogo.
      // O servidor tira o jogador da sala (mesma função de quando a
      // conexão cai) e avisa o navegador para recarregar (tela inicial).
      if (game.phase !== "lounge") return;
      const left = removePlayer(ws);
      if (left) send(ws, { type: "left" });
      return;
    }

    if (data.type === "ready") {
      // "Pronto!": quando TODOS os jogadores do lounge já clicaram, a
      // próxima partida começa antes da contagem acabar. Clicar de novo
      // cancela (o jogador pode voltar atrás).
      if (game.phase !== "lounge") return;
      if (game.loungeReady.has(player.nickname)) game.loungeReady.delete(player.nickname);
      else game.loungeReady.add(player.nickname);
      broadcast({ type: "readyUpdate", ready: [...game.loungeReady], total: game.players.size });
      maybeStartEarly();
      return;
    }

    if (data.type === "restart") {
      resetGame();
      return;
    }
  });

  ws.on("close", () => {
    // Conexão caiu (ou o jogador fechou a aba): tira ele da sala com a
    // mesma função do "sair do lounge" (v17). Se ele já tinha saído
    // pelo botão, removePlayer devolve null e não faz nada de novo.
    removePlayer(ws);
  });
});

server.listen(PORT, () => {
  console.log(`Toca do Coelho rodando em http://localhost:${PORT}`);
});

if (typeof module !== "undefined") {
  module.exports = { server, game, startMap, endMap, resetGame, startLounge, startNewMatch, store, removePlayer };
}
