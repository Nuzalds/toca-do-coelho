// Teste de integração do Toca do Coelho: sobe o servidor de verdade e joga
// pelo protocolo WebSocket (entrar, pegar cenoura, entrar na toca, comprar,
// colocar item de xamã, virar de mapa). Não é teste de navegador — o teste
// visual jogando de verdade precisa ser feito no navegador depois.
const assert = require("node:assert");
const test = require("node:test");
const { after } = require("node:test");
const http = require("node:http");

process.env.PORT = "0";
const { server, game, endMap } = require("../server/server");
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

function waitFor(ws, predicate, timeoutMs = 8000) {
  // O servidor manda o `hello` assim que a conexão abre — antes de o
  // teste registrar o listener, a mensagem já teria passado. Por isso
  // o teste guarda tudo que chega num buffer desde a criação do socket.
  // O buffer guarda a string bruta: quando uma espera consome uma
  // mensagem (pelo buffer ou pelo listener), ela sai do buffer — sem
  // isso, a próxima espera do mesmo tipo devolveria a mensagem velha.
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

// Primeiro teste do arquivo: a sala está limpa (o servidor acabou de
// subir), então o primeiro jogador é o xamã e o mapa 1 começa em 1,5 s.
// Tem que rodar antes dos outros: depois que um mapa começa, quem entra
// no meio da partida não recebe mapStart.
test("servidor: xamã empilha caixas — a 2ª no mesmo lugar sobe 1,0 (escada do mapa 4)", async () => {
  await new Promise((r) => setTimeout(r, 100));
  const port = server.address().port;
  const ws = bufferMessages(new WebSocket(`ws://localhost:${port}`));
  await new Promise((resolve) => ws.on("open", resolve));
  ws.send(JSON.stringify({ type: "join", nickname: "Pilha", appearance: { fur: "branco", hair: "nenhum", eyes: "castanho", ears: "compridas", hat: "nenhum", clothes: "nenhuma", wings: "nenhuma" } }));
  const mapStart = await waitFor(ws, (d) => d.type === "mapStart");
  assert.equal(mapStart.shaman, "Pilha", "o primeiro jogador é o xamã");

  ws.send(JSON.stringify({ type: "place", item: "caixa", x: 1, z: 1 }));
  const first = await waitFor(ws, (d) => d.type === "objectPlaced");
  assert.equal(first.object.top, 1.0);

  await new Promise((r) => setTimeout(r, 1100)); // espera o intervalo entre itens (1 s)
  ws.send(JSON.stringify({ type: "place", item: "caixa", x: 1.1, z: 1 }));
  const second = await waitFor(ws, (d) => d.type === "objectPlaced" && d.object.id !== first.object.id);
  assert.equal(second.object.top, 2.0, "a 2ª caixa empilha em cima da 1ª");

  await new Promise((r) => setTimeout(r, 1100));
  ws.send(JSON.stringify({ type: "place", item: "caixa", x: 5, z: 5 }));
  const third = await waitFor(ws, (d) => d.type === "objectPlaced" && d.object.id !== second.object.id);
  assert.equal(third.object.top, 1.0, "caixa longe das outras começa no chão");

  ws.close();
  if (game.timer) clearInterval(game.timer);
  if (game.snapshotTimer) clearInterval(game.snapshotTimer);
});

test("servidor: entra como convidado, joga, compra e vira de mapa", async () => {
  // server.js já escuta na porta 0 (aleatória) ao ser carregado
  await new Promise((r) => setTimeout(r, 100));
  const port = server.address().port;

  // a página abre e não tem mais "Transformice"
  const page = await get(`http://localhost:${port}/`);
  assert.equal(page.status, 200);
  assert.ok(page.body.includes("Toca do Coelho"));
  assert.ok(!page.body.includes("Transformice"), "ainda tem Transformice na página");
  const js = await get(`http://localhost:${port}/client/game.js`);
  assert.equal(js.status, 200);

  const ws = new WebSocket(`ws://localhost:${port}`);
  await new Promise((resolve) => ws.on("open", resolve));

  ws.send(JSON.stringify({ type: "join", nickname: "Ana", appearance: { fur: "branco", hair: "nenhum", eyes: "castanho", ears: "compridas", hat: "nenhum", clothes: "nenhuma", wings: "nenhuma" } }));
  const joined = await waitFor(ws, (d) => d.type === "joined");
  assert.equal(joined.nickname, "Ana");
  assert.equal(joined.totalMaps, 5);

  const mapStart = await waitFor(ws, (d) => d.type === "mapStart");
  assert.equal(mapStart.mapIndex, 0);
  assert.equal(mapStart.shaman, "Ana", "no mapa 1, o primeiro jogador é o xamã");
  assert.equal(mapStart.map.name, "Mar de Lava");
  const carrot = mapStart.carrots.find((c) => !c.taken);
  assert.ok(carrot, "o mapa tem cenouras");

  // anda até a cenoura e pega (+1 ponto)
  ws.send(JSON.stringify({ type: "move", x: carrot.x, y: carrot.y, z: carrot.z, hasCarrot: false }));
  await new Promise((r) => setTimeout(r, 150));
  ws.send(JSON.stringify({ type: "pickup", carrotId: carrot.id, x: carrot.x, y: carrot.y, z: carrot.z }));
  const taken = await waitFor(ws, (d) => d.type === "carrotTaken");
  assert.equal(taken.by, "Ana");
  assert.equal(taken.score, 1);

  // entra na toca com a cenoura: 1º lugar, +2 de bônus
  const hole = mapStart.map.hole;
  ws.send(JSON.stringify({ type: "move", x: hole.x, y: hole.y, z: hole.z, hasCarrot: true }));
  await new Promise((r) => setTimeout(r, 150));
  ws.send(JSON.stringify({ type: "hole", x: hole.x, y: hole.y, z: hole.z }));
  const entry = await waitFor(ws, (d) => d.type === "holeEntry");
  assert.equal(entry.nickname, "Ana");
  assert.equal(entry.position, 1);
  assert.equal(entry.bonus, 2);
  assert.equal(entry.score, 3);

  // compra um chapéu com as cenouras ganhas (3 cenouras, chapéu de festa = 2)
  ws.send(JSON.stringify({ type: "buy", category: "hat", itemId: "festa" }));
  const bought = await waitFor(ws, (d) => d.type === "buyResult");
  assert.equal(bought.ok, true);
  assert.equal(bought.carrots, 1);

  // xamã coloca uma caixa no mapa
  ws.send(JSON.stringify({ type: "place", item: "caixa", x: 1, z: 1 }));
  const placed = await waitFor(ws, (d) => d.type === "objectPlaced");
  assert.equal(placed.object.item, "caixa");
  assert.equal(placed.object.top, 1.0);

  // virar de mapa: placar com a Ana em 1º e ela continua xamã (foi a campeã)
  endMap();
  const mapEnd = await waitFor(ws, (d) => d.type === "mapEnd");
  assert.equal(mapEnd.winner, "Ana");
  assert.equal(mapEnd.nextShaman, "Ana");
  assert.equal(mapEnd.scoreboard[0].nickname, "Ana");
  assert.equal(mapEnd.scoreboard[0].pontos, 3);
  assert.equal(mapEnd.scoreboard[0].posicao, 1);
  // Bug corrigido: a média é calculada com o mapa já contado (3 pts / 1 mapa).
  assert.equal(mapEnd.scoreboard[0].media, 3);

  ws.close();
  // Não fecha o servidor aqui: o próximo teste usa o mesmo servidor.
  if (game.timer) clearInterval(game.timer);
  if (game.snapshotTimer) clearInterval(game.snapshotTimer);
});

test("servidor: join respeita os itens já comprados (owned enviado)", async () => {
  await new Promise((r) => setTimeout(r, 100));
  const port = server.address().port;
  const ws = new WebSocket(`ws://localhost:${port}`);
  await new Promise((resolve) => ws.on("open", resolve));

  // Jogador volta com o save do navegador: já tem o pelo Cinza comprado.
  ws.send(JSON.stringify({
    type: "join", nickname: "Beto",
    appearance: { fur: "cinza", hair: "nenhum", eyes: "castanho", ears: "compridas", hat: "nenhum", clothes: "nenhuma", wings: "nenhuma" },
    owned: { fur: ["branco", "marrom", "cinza"], hair: ["nenhum"], eyes: ["castanho"], ears: ["compridas"], hat: ["nenhum"], clothes: ["nenhuma"], wings: ["nenhuma"] },
  }));
  const joined = await waitFor(ws, (d) => d.type === "joined");
  assert.equal(joined.nickname, "Beto");

  // Equipar o Cinza tem que funcionar (o servidor aceitou o owned).
  ws.send(JSON.stringify({ type: "equip", category: "fur", itemId: "cinza" }));
  const equipped = await waitFor(ws, (d) => d.type === "equipResult");
  assert.equal(equipped.ok, true, "join deveria ter respeitado o owned enviado");
  assert.equal(equipped.appearance.fur, "cinza");
  assert.ok(equipped.owned.fur.includes("cinza"));

  // Item que não existe no catálogo não entra no owned.
  ws.close();
  const ws2 = new WebSocket(`ws://localhost:${port}`);
  await new Promise((resolve) => ws2.on("open", resolve));
  ws2.send(JSON.stringify({
    type: "join", nickname: "Celia",
    owned: { fur: ["branco", "marrom", "invisivel"], hair: ["nenhum"], eyes: ["castanho"], ears: ["compridas"], hat: ["nenhum"], clothes: ["nenhuma"], wings: ["nenhuma"] },
  }));
  await waitFor(ws2, (d) => d.type === "joined");
  ws2.send(JSON.stringify({ type: "equip", category: "fur", itemId: "invisivel" }));
  const bad = await waitFor(ws2, (d) => d.type === "equipResult");
  assert.equal(bad.ok, false, "item fora do catálogo não pode ser equipado");

  ws2.close();
  // Não fecha o servidor aqui: o próximo teste usa o mesmo servidor.
  if (game.timer) clearInterval(game.timer);
  if (game.snapshotTimer) clearInterval(game.snapshotTimer);
});

test("servidor: sem banco, o cadastro é recusado e o convidado continua funcionando", async () => {
  await new Promise((r) => setTimeout(r, 100));
  const port = server.address().port;
  const ws = bufferMessages(new WebSocket(`ws://localhost:${port}`));
  await new Promise((resolve) => ws.on("open", resolve));

  const hello = await waitFor(ws, (d) => d.type === "hello");
  assert.equal(hello.accountsEnabled, false, "sem MONGODB_URI o cadastro fica desativado");

  // Criar conta sem banco: recusado, sem travar nada.
  ws.send(JSON.stringify({ type: "register", nickname: "SemBanco", password: "cenoura123" }));
  const refused = await waitFor(ws, (d) => d.type === "registerResult");
  assert.equal(refused.ok, false, "sem banco o cadastro tem que ser recusado");
  ws.send(JSON.stringify({ type: "login", nickname: "SemBanco", password: "cenoura123" }));
  const loginRefused = await waitFor(ws, (d) => d.type === "loginResult");
  assert.equal(loginRefused.ok, false, "sem banco o login tem que ser recusado");

  // Convidado: entra e joga normalmente.
  ws.send(JSON.stringify({ type: "join", nickname: "SemBanco" }));
  const joined = await waitFor(ws, (d) => d.type === "joined");
  assert.equal(joined.nickname, "SemBanco");
  assert.equal(joined.account, null, "convidado não tem conta");

  ws.close();
  if (game.timer) clearInterval(game.timer);
  if (game.snapshotTimer) clearInterval(game.snapshotTimer);
});

test("servidor: jogador que sai antes do mapa começar não trava a sala", async () => {
  await new Promise((r) => setTimeout(r, 100));
  const port = server.address().port;
  // Primeiro jogador entra e sai rápido, antes do startMap (1,5 s).
  const ws1 = new WebSocket(`ws://localhost:${port}`);
  await new Promise((resolve) => ws1.on("open", resolve));
  ws1.send(JSON.stringify({ type: "join", nickname: "SaiRapido" }));
  await waitFor(ws1, (d) => d.type === "joined");
  ws1.close();
  await new Promise((r) => setTimeout(r, 2500)); // passa o tempo do startMap pendente

  // O próximo jogador tem que entrar numa sala saudável: vira o xamã do mapa 1.
  const ws2 = new WebSocket(`ws://localhost:${port}`);
  await new Promise((resolve) => ws2.on("open", resolve));
  ws2.send(JSON.stringify({ type: "join", nickname: "EntraDepois" }));
  const joined2 = await waitFor(ws2, (d) => d.type === "joined");
  assert.equal(joined2.nickname, "EntraDepois");
  const mapStart = await waitFor(ws2, (d) => d.type === "mapStart");
  assert.equal(mapStart.mapIndex, 0);
  assert.equal(mapStart.shaman, "EntraDepois", "a sala não pode ficar sem xamã nem sem temporizador");

  ws2.close();
  server.close();
  if (game.timer) clearInterval(game.timer);
  if (game.snapshotTimer) clearInterval(game.snapshotTimer);
});
