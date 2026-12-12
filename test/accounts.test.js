// Teste de integração do cadastro: sobe o servidor de verdade com as
// contas ligadas (TOCA_TEST_ACCOUNTS=1, guarda em memória — sem conexão
// de verdade com o MongoDB) e joga pelo WebSocket: criar conta, entrar,
// comprar, sair, entrar de novo e confirmar que a compra continua lá.
const assert = require("node:assert");
const test = require("node:test");
const { after } = require("node:test");

process.env.TOCA_TEST_ACCOUNTS = "1";
process.env.PORT = "0";
const { server, game } = require("../server/server");
const WebSocket = require("ws");

// Fecha o servidor no fim do arquivo mesmo se um teste falhar — sem
// isso o processo do teste ficava pendurado esperando para sempre.
after(() => {
  try { server.close(); } catch { /* já fechado */ }
  if (game.timer) clearInterval(game.timer);
  if (game.snapshotTimer) clearInterval(game.snapshotTimer);
  if (game.startTimer) clearTimeout(game.startTimer);
});

function waitFor(ws, predicate, timeoutMs = 8000) {
  // O servidor manda o `hello` assim que a conexão abre — antes de o
  // teste registrar o listener, a mensagem já teria passado. Por isso
  // o connect() guarda tudo que chega num buffer desde o início.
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

async function connect() {
  await new Promise((r) => setTimeout(r, 100));
  const port = server.address().port;
  const ws = new WebSocket(`ws://localhost:${port}`);
  ws._buffer = [];
  ws.on("message", (raw) => { ws._buffer.push(raw.toString()); });
  await new Promise((resolve) => ws.on("open", resolve));
  return ws;
}

function cleanup() {
  if (game.timer) clearInterval(game.timer);
  if (game.snapshotTimer) clearInterval(game.snapshotTimer);
}

test("contas: hello avisa que o cadastro está ativo", async () => {
  const ws = await connect();
  const hello = await waitFor(ws, (d) => d.type === "hello");
  assert.equal(hello.accountsEnabled, true, "com TOCA_TEST_ACCOUNTS=1 o cadastro está ativo");
  ws.close();
  cleanup();
});

test("contas: criar, recusar repetida, entrar com senha errada e certa", async () => {
  const ws = await connect();

  ws.send(JSON.stringify({ type: "register", nickname: "Ana", password: "cenoura123", secretAnswer: "Maria" }));
  const created = await waitFor(ws, (d) => d.type === "registerResult");
  assert.equal(created.ok, true, created.reason);
  assert.equal(created.nickname, "Ana");
  assert.equal(created.carrots, 0);
  assert.ok(created.owned.fur.includes("branco"));

  // Mesmo apelido, letra diferente: não cria outra conta.
  ws.send(JSON.stringify({ type: "register", nickname: "ana", password: "outra123", secretAnswer: "Maria" }));
  const dup = await waitFor(ws, (d) => d.type === "registerResult");
  assert.equal(dup.ok, false, "apelido repetido tem que ser recusado");

  // Senha curta: recusada.
  ws.send(JSON.stringify({ type: "register", nickname: "Beto", password: "abc", secretAnswer: "João" }));
  const short = await waitFor(ws, (d) => d.type === "registerResult");
  assert.equal(short.ok, false, "senha curta tem que ser recusada");

  // Entrar com a senha errada: recusado.
  ws.send(JSON.stringify({ type: "login", nickname: "Ana", password: "errada123" }));
  const wrong = await waitFor(ws, (d) => d.type === "loginResult");
  assert.equal(wrong.ok, false, "senha errada tem que ser recusada");

  // Entrar com a senha certa: volta com os dados da conta.
  ws.send(JSON.stringify({ type: "login", nickname: "Ana", password: "cenoura123" }));
  const logged = await waitFor(ws, (d) => d.type === "loginResult");
  assert.equal(logged.ok, true, logged.reason);
  assert.equal(logged.nickname, "Ana");
  assert.equal(logged.carrots, 0);

  // Conta que não existe: recusado.
  ws.send(JSON.stringify({ type: "login", nickname: "Ninguem", password: "cenoura123" }));
  const missing = await waitFor(ws, (d) => d.type === "loginResult");
  assert.equal(missing.ok, false, "conta que não existe tem que ser recusada");

  ws.close();
  cleanup();
});

test("contas: compra fica guardada e volta ao entrar de novo", async () => {
  // 1ª sessão: entra com a conta, ganha 3 cenouras e compra o chapéu.
  const ws = await connect();
  ws.send(JSON.stringify({ type: "login", nickname: "Ana", password: "cenoura123" }));
  await waitFor(ws, (d) => d.type === "loginResult" && d.ok);
  ws.send(JSON.stringify({ type: "join", nickname: "Ana" }));
  const joined = await waitFor(ws, (d) => d.type === "joined");
  assert.equal(joined.account, "Ana", "entrou com a conta");
  assert.equal(joined.nickname, "Ana");
  const mapStart = await waitFor(ws, (d) => d.type === "mapStart");
  assert.equal(mapStart.map.name, "Mar de Lava");
  const carrot = mapStart.carrots.find((c) => !c.taken);
  assert.ok(carrot, "o mapa tem cenouras");

  // Anda até a cenoura e pega (+1 cenoura).
  ws.send(JSON.stringify({ type: "move", x: carrot.x, y: carrot.y, z: carrot.z, hasCarrot: false }));
  await new Promise((r) => setTimeout(r, 150));
  ws.send(JSON.stringify({ type: "pickup", carrotId: carrot.id, x: carrot.x, y: carrot.y, z: carrot.z }));
  const taken = await waitFor(ws, (d) => d.type === "carrotTaken");
  assert.equal(taken.carrots, 1);

  // Entra na toca: 1º lugar, +2 de bônus (total 3 cenouras).
  const hole = mapStart.map.hole;
  ws.send(JSON.stringify({ type: "move", x: hole.x, y: hole.y, z: hole.z, hasCarrot: true }));
  await new Promise((r) => setTimeout(r, 150));
  ws.send(JSON.stringify({ type: "hole", x: hole.x, y: hole.y, z: hole.z }));
  const entry = await waitFor(ws, (d) => d.type === "holeEntry");
  assert.equal(entry.position, 1);
  assert.equal(entry.score, 3);

  // Compra o chapéu de festa (2 cenouras).
  ws.send(JSON.stringify({ type: "buy", category: "hat", itemId: "festa" }));
  const bought = await waitFor(ws, (d) => d.type === "buyResult");
  assert.equal(bought.ok, true, bought.reason);
  assert.equal(bought.carrots, 1, "gastou 2 das 3 cenouras");
  assert.ok(bought.owned.hat.includes("festa"));
  ws.close();
  await new Promise((r) => setTimeout(r, 200));
  cleanup();

  // 2ª sessão: entra de novo com a conta — a compra tem que estar lá.
  const ws2 = await connect();
  ws2.send(JSON.stringify({ type: "login", nickname: "Ana", password: "cenoura123" }));
  const logged2 = await waitFor(ws2, (d) => d.type === "loginResult");
  assert.equal(logged2.ok, true, logged2.reason);
  assert.equal(logged2.carrots, 1, "o saldo de cenouras voltou da conta");
  assert.ok(logged2.owned.hat.includes("festa"), "o chapéu comprado voltou da conta");
  ws2.send(JSON.stringify({ type: "join", nickname: "Ana" }));
  const joined2 = await waitFor(ws2, (d) => d.type === "joined");
  assert.equal(joined2.account, "Ana");
  assert.ok(joined2.owned.hat.includes("festa"), "o join com conta traz o chapéu");
  assert.equal(joined2.myCarrots, 1, "o join com conta traz o saldo");

  // Equipar o chapéu comprado funciona — e equipar um item que NÃO
  // comprou (coroa, 10 cenouras) é recusado.
  ws2.send(JSON.stringify({ type: "equip", category: "hat", itemId: "festa" }));
  const equipped = await waitFor(ws2, (d) => d.type === "equipResult");
  assert.equal(equipped.ok, true);
  assert.equal(equipped.appearance.hat, "festa");
  ws2.send(JSON.stringify({ type: "equip", category: "hat", itemId: "coroa" }));
  const notOwned = await waitFor(ws2, (d) => d.type === "equipResult");
  assert.equal(notOwned.ok, false, "não dá para equipar o que não comprou");

  ws2.close();
  await new Promise((r) => setTimeout(r, 200));
  cleanup();
});

test("contas: join com conta ignora o owned inventado pelo navegador", async () => {
  const ws = await connect();
  ws.send(JSON.stringify({ type: "login", nickname: "Ana", password: "cenoura123" }));
  await waitFor(ws, (d) => d.type === "loginResult" && d.ok);
  // O navegador tenta dizer que já tem a coroa (10 cenouras) — o
  // servidor tem que ignorar, porque a conta não tem a coroa.
  ws.send(JSON.stringify({
    type: "join", nickname: "Ana",
    owned: { fur: ["branco", "marrom"], hair: ["nenhum"], eyes: ["castanho"], ears: ["compridas"], hat: ["nenhum", "coroa"], clothes: ["nenhuma"], wings: ["nenhuma"] },
  }));
  const joined = await waitFor(ws, (d) => d.type === "joined");
  assert.ok(!joined.owned.hat.includes("coroa"), "o servidor não aceita item inventado na conta");
  assert.ok(joined.owned.hat.includes("festa"), "o servidor mantém o que a conta realmente tem");
  ws.close();
  await new Promise((r) => setTimeout(r, 200));
  cleanup();
  server.close();
});
