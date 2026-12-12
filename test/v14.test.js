// Testes da v14: amigos (adicionar, ver online, convidar para jogar).
const assert = require("node:assert");
const test = require("node:test");
const { after } = require("node:test");

process.env.PORT = "0";
process.env.TOCA_TEST_ACCOUNTS = "1";
const { server, game } = require("../server/server");
const auth = require("../server/auth");
const { blankAccount } = require("../server/db");
const WebSocket = require("ws");

after(() => {
  try { server.close(); } catch { /* já fechado */ }
  if (game.timer) clearInterval(game.timer);
  if (game.snapshotTimer) clearInterval(game.snapshotTimer);
  if (game.startTimer) clearTimeout(game.startTimer);
});

function bufferMessages(ws) {
  ws._buffer = [];
  ws.on("message", (raw) => { ws._buffer.push(raw.toString()); });
  return ws;
}
function waitFor(ws, predicate, timeoutMs = 8000) {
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
async function connect() {
  await new Promise((r) => setTimeout(r, 100));
  const port = server.address().port;
  const ws = bufferMessages(new WebSocket(`ws://localhost:${port}`));
  await new Promise((resolve) => ws.on("open", resolve));
  await waitFor(ws, (d) => d.type === "hello");
  return ws;
}
// Descarta mensagens velhas de um tipo do buffer: o servidor manda a
// lista de amigos sozinho (ao aceitar um pedido, ao entrar/sair), então
// uma lista velha pode ficar no buffer e a espera devolveria a velha
// em vez da nova.
function drain(ws, type) {
  if (!ws._buffer) return;
  ws._buffer = ws._buffer.filter((raw) => {
    try { return JSON.parse(raw).type !== type; } catch { return true; }
  });
}
async function friendsList(ws) {
  drain(ws, "friendsList");
  ws.send(JSON.stringify({ type: "friendsList" }));
  return waitFor(ws, (d) => d.type === "friendsList");
}
async function register(ws, nick, password = "senha1234", answer = "Maria") {
  ws.send(JSON.stringify({ type: "register", nickname: nick, password, secretAnswer: answer }));
  const r = await waitFor(ws, (d) => d.type === "registerResult");
  assert.strictEqual(r.ok, true, r.reason);
  return r;
}
async function join(ws, nick) {
  ws.send(JSON.stringify({ type: "join", nickname: nick }));
  const j = await waitFor(ws, (d) => d.type === "joined");
  return j;
}

// Conta nova tem as listas de amigos vazias.
test("conta nova: sem amigos e sem pedidos", () => {
  const acc = blankAccount("Teste");
  assert.deepStrictEqual(acc.friends, []);
  assert.deepStrictEqual(acc.friendRequests, []);
});

test("servidor: A adiciona B, B aceita, os dois viram amigos", async () => {
  const wsA = await connect();
  const wsB = await connect();
  await register(wsA, "AmigoA");
  await register(wsB, "AmigoB");
  await join(wsA, "AmigoA");
  await join(wsB, "AmigoB");
  // A manda o pedido para B.
  wsA.send(JSON.stringify({ type: "friendAdd", nickname: "AmigoB" }));
  const add = await waitFor(wsA, (d) => d.type === "friendAddResult");
  assert.strictEqual(add.ok, true, add.reason);
  // B recebe o pedido em tempo real.
  const req = await waitFor(wsB, (d) => d.type === "friendRequest");
  assert.strictEqual(req.from, "AmigoA");
  // B vê o pedido na lista.
  const listB = await friendsList(wsB);
  assert.deepStrictEqual(listB.requests, [{ nickname: "AmigoA" }]);
  assert.deepStrictEqual(listB.friends, []);
  // B aceita: os dois viram amigos.
  wsB.send(JSON.stringify({ type: "friendAccept", nickname: "AmigoA" }));
  const acc = await waitFor(wsB, (d) => d.type === "friendAcceptResult");
  assert.strictEqual(acc.ok, true, acc.reason);
  // A é avisado em tempo real.
  const accepted = await waitFor(wsA, (d) => d.type === "friendAccepted");
  assert.strictEqual(accepted.by, "AmigoB");
  // Os dois se veem na lista de amigos.
  const listA = await friendsList(wsA);
  assert.strictEqual(listA.friends.length, 1);
  assert.strictEqual(listA.friends[0].nickname, "AmigoB");
  assert.strictEqual(listA.requests.length, 0);
  const listB2 = await friendsList(wsB);
  assert.strictEqual(listB2.friends.length, 1);
  assert.strictEqual(listB2.friends[0].nickname, "AmigoA");
  wsA.close(); wsB.close();
});

test("servidor: pedido recusado some sem avisar quem pediu", async () => {
  const wsA = await connect();
  const wsB = await connect();
  await register(wsA, "RecA2");
  await register(wsB, "RecB2");
  await join(wsA, "RecA2");
  await join(wsB, "RecB2");
  wsA.send(JSON.stringify({ type: "friendAdd", nickname: "RecB2" }));
  await waitFor(wsA, (d) => d.type === "friendAddResult");
  await waitFor(wsB, (d) => d.type === "friendRequest");
  // B recusa.
  wsB.send(JSON.stringify({ type: "friendDecline", nickname: "RecA2" }));
  const dec = await waitFor(wsB, (d) => d.type === "friendAcceptResult");
  assert.strictEqual(dec.ok, true);
  // O pedido sumiu da lista de B.
  const listB = await friendsList(wsB);
  assert.deepStrictEqual(listB.requests, []);
  assert.deepStrictEqual(listB.friends, []);
  // A NÃO recebe aviso nenhum (e não viraram amigos).
  const listA = await friendsList(wsA);
  assert.deepStrictEqual(listA.friends, []);
  wsA.close(); wsB.close();
});

test("servidor: adicionar a si mesmo, inexistente e repetido é recusado", async () => {
  const wsA = await connect();
  await register(wsA, "SoA");
  await join(wsA, "SoA");
  wsA.send(JSON.stringify({ type: "friendAdd", nickname: "SoA" }));
  const self = await waitFor(wsA, (d) => d.type === "friendAddResult");
  assert.strictEqual(self.ok, false);
  wsA.send(JSON.stringify({ type: "friendAdd", nickname: "Ninguem" }));
  const none = await waitFor(wsA, (d) => d.type === "friendAddResult");
  assert.strictEqual(none.ok, false);
  const wsB = await connect();
  await register(wsB, "SoB");
  wsA.send(JSON.stringify({ type: "friendAdd", nickname: "SoB" }));
  const ok1 = await waitFor(wsA, (d) => d.type === "friendAddResult");
  assert.strictEqual(ok1.ok, true, ok1.reason);
  // Pedido repetido: recusado.
  wsA.send(JSON.stringify({ type: "friendAdd", nickname: "SoB" }));
  const dup = await waitFor(wsA, (d) => d.type === "friendAddResult");
  assert.strictEqual(dup.ok, false);
  wsA.close(); wsB.close();
});

test("servidor: online/offline — amigo online aparece 🟢, offline ⚫", async () => {
  const wsA = await connect();
  const wsB = await connect();
  await register(wsA, "OnA");
  await register(wsB, "OnB");
  await join(wsA, "OnA");
  await join(wsB, "OnB");
  wsA.send(JSON.stringify({ type: "friendAdd", nickname: "OnB" }));
  await waitFor(wsA, (d) => d.type === "friendAddResult");
  await waitFor(wsB, (d) => d.type === "friendRequest");
  wsB.send(JSON.stringify({ type: "friendAccept", nickname: "OnA" }));
  await waitFor(wsB, (d) => d.type === "friendAcceptResult");
  // Os dois online: 🟢.
  const listA = await friendsList(wsA);
  assert.strictEqual(listA.friends[0].online, true);
  // B sai: A é avisado e B aparece ⚫.
  wsB.close();
  const off = await waitFor(wsA, (d) => d.type === "friendOffline");
  assert.strictEqual(off.nickname, "OnB");
  const listA2 = await friendsList(wsA);
  assert.strictEqual(listA2.friends[0].online, false);
  wsA.close();
});

test("servidor: convidar amigo online, aceitar entra na mesma sala; offline avisa", async () => {
  const wsA = await connect();
  const wsB = await connect();
  await register(wsA, "ConvA");
  await register(wsB, "ConvB");
  await join(wsA, "ConvA");
  await join(wsB, "ConvB");
  wsA.send(JSON.stringify({ type: "friendAdd", nickname: "ConvB" }));
  await waitFor(wsA, (d) => d.type === "friendAddResult");
  await waitFor(wsB, (d) => d.type === "friendRequest");
  wsB.send(JSON.stringify({ type: "friendAccept", nickname: "ConvA" }));
  await waitFor(wsB, (d) => d.type === "friendAcceptResult");
  // A convida B (online): B recebe o convite em tempo real.
  wsA.send(JSON.stringify({ type: "friendInvite", nickname: "ConvB" }));
  const sent = await waitFor(wsA, (d) => d.type === "friendInviteResult");
  assert.strictEqual(sent.ok, true, sent.reason);
  const inv = await waitFor(wsB, (d) => d.type === "friendInvite");
  assert.strictEqual(inv.from, "ConvA");
  // B aceita: A é avisado e os dois estão na mesma sala (um servidor =
  // uma sala: os dois já estão no mesmo jogo).
  wsB.send(JSON.stringify({ type: "friendInviteAccept", nickname: "ConvA" }));
  const acc = await waitFor(wsA, (d) => d.type === "friendInviteAccepted");
  assert.strictEqual(acc.by, "ConvB");
  // B recusa um segundo convite: A é avisado de leve.
  wsA.send(JSON.stringify({ type: "friendInvite", nickname: "ConvB" }));
  await waitFor(wsA, (d) => d.type === "friendInviteResult");
  await waitFor(wsB, (d) => d.type === "friendInvite");
  wsB.send(JSON.stringify({ type: "friendInviteDecline", nickname: "ConvA" }));
  const dec = await waitFor(wsA, (d) => d.type === "friendInviteResult");
  assert.strictEqual(dec.ok, false);
  assert.match(dec.reason, /não pode jogar agora/);
  // Convidar quem NÃO é amigo: recusado.
  const wsC = await connect();
  await register(wsC, "ConvC");
  await join(wsC, "ConvC");
  wsA.send(JSON.stringify({ type: "friendInvite", nickname: "ConvC" }));
  const notFriend = await waitFor(wsA, (d) => d.type === "friendInviteResult");
  assert.strictEqual(notFriend.ok, false);
  // Amigo offline: avisa que não está online.
  wsB.close();
  await new Promise((r) => setTimeout(r, 300));
  wsA.send(JSON.stringify({ type: "friendInvite", nickname: "ConvB" }));
  const off = await waitFor(wsA, (d) => d.type === "friendInviteResult");
  assert.strictEqual(off.ok, false);
  assert.match(off.reason, /não está online/);
  wsA.close(); wsC.close();
});

test("servidor: remover amigo tira dos dois lados", async () => {
  const wsA = await connect();
  const wsB = await connect();
  await register(wsA, "RemA");
  await register(wsB, "RemB");
  await join(wsA, "RemA");
  await join(wsB, "RemB");
  wsA.send(JSON.stringify({ type: "friendAdd", nickname: "RemB" }));
  await waitFor(wsA, (d) => d.type === "friendAddResult");
  await waitFor(wsB, (d) => d.type === "friendRequest");
  wsB.send(JSON.stringify({ type: "friendAccept", nickname: "RemA" }));
  await waitFor(wsB, (d) => d.type === "friendAcceptResult");
  // A remove B.
  wsA.send(JSON.stringify({ type: "friendRemove", nickname: "RemB" }));
  const rem = await waitFor(wsA, (d) => d.type === "friendRemoveResult");
  assert.strictEqual(rem.ok, true, rem.reason);
  const listA = await friendsList(wsA);
  assert.deepStrictEqual(listA.friends, []);
  const listB = await friendsList(wsB);
  assert.deepStrictEqual(listB.friends, []);
  wsA.close(); wsB.close();
});

test("servidor: convidado (sem conta) não tem amigos", async () => {
  const ws = await connect();
  await join(ws, "ConvidadoX");
  const list = await friendsList(ws);
  assert.strictEqual(list.needAccount, true);
  assert.deepStrictEqual(list.friends, []);
  ws.send(JSON.stringify({ type: "friendAdd", nickname: "Alguem" }));
  const add = await waitFor(ws, (d) => d.type === "friendAddResult");
  assert.strictEqual(add.ok, false);
  ws.close();
});
