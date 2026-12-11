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
//   no máximo 10 por mapa, somem depois de 30 s (balão: 20 s). Tábua,
//   caixa e trampolim EMPILHAM (v7): o trampolim pode ir em cima de
//   caixa ou tábua e continua impulsionando da altura onde foi colocado.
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
// TOCA_OBJECT_LIFETIME_SECONDS: só para os testes de navegador — o tempo
// de vida das peças do xamã em segundos (o jogo de verdade usa 30 s,
// balão 20 s). Sem a variável, vale o limite normal. Existe pelo mesmo
// motivo do TOCA_MAP_DURATION: no renderizador de software tudo demora
// muito mais que 30 s e as peças sumiriam no meio do teste.
const OBJECT_LIFETIME_OVERRIDE = parseInt(process.env.TOCA_OBJECT_LIFETIME_SECONDS || "", 10) || 0;
const logic = require("./logic");
const { SHAMAN_ITEMS, SHAMAN_LIMITS, CATALOG } = require("../shared/items");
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
  objects: [], // {id, item, x, z, bottom, top, expiresAt} — bottom/top: vão vertical da peça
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
  // Remove objetos do xamã vencidos. Se uma peça de baixo sumiu, as de
  // cima DESCEM até o apoio que sobrou (não ficam flutuando no ar).
  const now = Date.now();
  const before = game.objects.length;
  game.objects = game.objects.filter((o) => o.expiresAt > now);
  const dropped = game.objects.length !== before
    ? shaman.recomputeTops(game.objects, map().platforms)
    : false;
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
async function saveAccount(player) {
  if (!player.accountKey) return;
  try {
    await store.updateAccount(player.accountKey, {
      carrots: player.carrots,
      owned: player.owned,
      appearance: player.appearance,
    });
  } catch (err) {
    console.log("Não consegui salvar a conta no banco:", err && err.message);
  }
}

// ---------- WebSocket ----------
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
      const key = auth.accountKey(nick.nickname);
      try {
        const existing = await store.findAccount(key);
        if (existing) {
          send(ws, { type: "registerResult", ok: false, reason: "Esse apelido já tem conta. Tente entrar ou escolha outro apelido." });
          return;
        }
        const account = blankAccount(nick.nickname);
        account.passwordHash = await auth.hashPassword(pass.password);
        const created = await store.createAccount(account);
        if (!created) {
          send(ws, { type: "registerResult", ok: false, reason: "Esse apelido já tem conta. Tente entrar ou escolha outro apelido." });
          return;
        }
        ws.accountKey = key;
        ws.accountNickname = nick.nickname;
        send(ws, { type: "registerResult", ok: true, reason: `Conta criada! Bem-vindo, ${nick.nickname}!`, nickname: nick.nickname, carrots: 0, owned: created.owned, appearance: created.appearance });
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
        send(ws, { type: "loginResult", ok: true, reason: `Olá de volta, ${account.nickname}!`, nickname: account.nickname, carrots: account.carrots, owned: account.owned, appearance: account.appearance });
      } catch (err) {
        console.log("Erro ao entrar na conta:", err && err.message);
        send(ws, { type: "loginResult", ok: false, reason: "Não consegui entrar na conta agora. Tente de novo." });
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
      send(ws, {
        type: "joined", nickname, account: p.accountKey ? p.nickname : null,
        myCarrots: p.carrots, owned: p.owned, appearance: p.appearance,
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
      const d = Math.hypot(player.x - carrot.x, (player.y || 0) - carrot.y, player.z - carrot.z);
      if (d > 2) return;
      logic.awardCarrot(player, carrot.id);
      saveAccount(player); // conta: a cenoura ganha já fica guardada
      broadcast({ type: "carrotTaken", carrotId: carrot.id, by: player.nickname, score: player.score, carrots: player.carrots });
      return;
    }

    if (data.type === "hole") {
      const hole = map().hole;
      // Para entrar na toca é preciso ter pegado pelo menos 1 cenoura
      // neste mapa (as cenouras vêm antes da toca) e ainda não ter
      // entrado neste mapa — cada um conta uma só vez.
      if (game.phase !== "playing" || !logic.canEnterHole(player)) return;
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
      const x = Math.max(-9.5, Math.min(9.5, Number(data.x) || 0));
      const z = Math.max(-9.5, Math.min(9.5, Number(data.z) || 0));
      // Peças de construção (tábua, caixa e trampolim — v7): uma fica
      // apoiada sobre a outra — caixa em cima de tábua, tábua em cima de
      // caixa, TRAMPOLIM em cima de caixa ou tábua. É assim que o xamã
      // constrói a escada até a toca do mapa 3 (2 caixas = 2,0 + pulo
      // 1,45 = 3,45, alcança o platô de 3,2) — e com o trampolim em cima
      // da pilha o impulso sai da altura onde ele foi colocado, então a
      // construção cresce ainda mais alto. O apoio pode ser outra peça
      // ou uma plataforma do mapa.
      let bottom = 0;
      let top;
      if (data.item === "tabua" || data.item === "caixa" || data.item === "trampolim") {
        const placed = shaman.placeOn(game.objects, map().platforms, data.item, x, z);
        bottom = placed.bottom;
        top = placed.top;
      } else {
        // Balão flutua (topo 2,2): comportamento atual, sem empilhar.
        top = 2.2;
      }
      const lifetime = OBJECT_LIFETIME_OVERRIDE > 0 ? OBJECT_LIFETIME_OVERRIDE
        : data.item === "balao" ? SHAMAN_LIMITS.balloonLifetimeSeconds : SHAMAN_LIMITS.objectLifetimeSeconds;
      player._lastPlace = now;
      const obj = { id: game.nextObjectId++, item: data.item, x, z, bottom, top, expiresAt: now + lifetime * 1000 };
      game.objects.push(obj);
      broadcast({ type: "objectPlaced", object: obj });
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
    const p = game.players.get(ws);
    if (!p) return;
    saveAccount(p); // conta: guarda o que o jogador tinha ao sair
    game.players.delete(ws);
    // Saiu do lounge: tira o "Pronto!" dele — se os que ficaram já
    // estavam todos prontos, a partida começa antes da contagem.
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
  });
});

server.listen(PORT, () => {
  console.log(`Toca do Coelho rodando em http://localhost:${PORT}`);
});

if (typeof module !== "undefined") {
  module.exports = { server, game, startMap, endMap, resetGame, startLounge, startNewMatch, store };
}
