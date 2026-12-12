// Testes da v13: recuperação de senha sem e-mail (código + pergunta secreta).
const assert = require("node:assert");
const test = require("node:test");
const { after } = require("node:test");

process.env.PORT = "0";
process.env.TOCA_TEST_ACCOUNTS = "1";
const { server, game } = require("../server/server");
const auth = require("../server/auth");
const { blankAccount, cleanAccount } = require("../server/db");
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

// ---------- funções puras (auth.js) ----------
test("código de recuperação: 8 letras/números, sem 0/O/1/I, diferente a cada vez", () => {
  const a = auth.generateRecoveryCode();
  const b = auth.generateRecoveryCode();
  assert.strictEqual(a.length, 8);
  assert.match(a, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.notStrictEqual(a, b);
});

test("resposta da pergunta: não diferencia maiúscula, tira espaço e ignora acento", () => {
  assert.strictEqual(auth.normalizeSecretAnswer("  Maria  "), "maria");
  assert.strictEqual(auth.normalizeSecretAnswer("JOÃO"), "joao");
  assert.strictEqual(auth.normalizeSecretAnswer("Ana Luísa"), "ana luisa");
  assert.strictEqual(auth.normalizeSecretAnswer(""), "");
});

test("pergunta secreta: vazia é recusada, grande demais é recusada", () => {
  assert.strictEqual(auth.validateSecretAnswer("").ok, false);
  assert.strictEqual(auth.validateSecretAnswer("   ").ok, false);
  assert.strictEqual(auth.validateSecretAnswer("x".repeat(65)).ok, false);
  assert.strictEqual(auth.validateSecretAnswer("Maria").ok, true);
});

// ---------- conta (db.js) ----------
test("conta nova tem os campos de recuperação; conta antiga não tem (hasRecovery false)", () => {
  const acc = blankAccount("Teste");
  assert.strictEqual(acc.recoveryCodeHash, "");
  assert.strictEqual(acc.secretAnswerHash, "");
  assert.strictEqual(acc.recoveryAttempts, 0);
  assert.strictEqual(acc.recoveryLockedUntil, 0);
  assert.strictEqual(cleanAccount(acc).hasRecovery, false);
  // conta antiga (sem os campos): hasRecovery false, sem quebrar
  const old = { nickname: "Velha", carrots: 5 };
  assert.strictEqual(cleanAccount(old).hasRecovery, false);
});

// ---------- fluxo de verdade (WebSocket) ----------
test("servidor: cria conta com pergunta, mostra o código, recupera só com a pergunta", async () => {
  const ws = await connect();
  ws.send(JSON.stringify({ type: "register", nickname: "RecA", password: "senha1234", secretAnswer: "Maria" }));
  const reg = await waitFor(ws, (d) => d.type === "registerResult");
  assert.strictEqual(reg.ok, true, reg.reason);
  assert.strictEqual(reg.hasRecovery, true);
  assert.match(reg.recoveryCode, /^[A-HJ-NP-Z2-9]{8}$/, "o código vem na resposta para anotar");
  // O código NÃO fica em texto aberto: o login não devolve o código.
  ws.send(JSON.stringify({ type: "login", nickname: "RecA", password: "senha1234" }));
  const login = await waitFor(ws, (d) => d.type === "loginResult");
  assert.strictEqual(login.ok, true, login.reason);
  assert.strictEqual(login.hasRecovery, true);
  assert.strictEqual(login.recoveryCode, undefined, "o código não pode voltar no login");
  // Recupera SÓ com a pergunta secreta (sem usar o código).
  const ws2 = await connect();
  ws2.send(JSON.stringify({ type: "recover", nickname: "RecA", answer: "maria", newPassword: "novaSenha1" }));
  const rec = await waitFor(ws2, (d) => d.type === "recoverResult");
  assert.strictEqual(rec.ok, true, rec.reason);
  // Entra com a senha nova.
  const ws3 = await connect();
  ws3.send(JSON.stringify({ type: "login", nickname: "RecA", password: "novaSenha1" }));
  const login2 = await waitFor(ws3, (d) => d.type === "loginResult");
  assert.strictEqual(login2.ok, true, login2.reason);
  // A senha velha não entra mais.
  const ws4 = await connect();
  ws4.send(JSON.stringify({ type: "login", nickname: "RecA", password: "senha1234" }));
  const login3 = await waitFor(ws4, (d) => d.type === "loginResult");
  assert.strictEqual(login3.ok, false);
  ws.close(); ws2.close(); ws3.close(); ws4.close();
});

test("servidor: recupera só com o código (sem a pergunta)", async () => {
  const ws = await connect();
  ws.send(JSON.stringify({ type: "register", nickname: "RecB", password: "senha1234", secretAnswer: "João" }));
  const reg = await waitFor(ws, (d) => d.type === "registerResult");
  assert.strictEqual(reg.ok, true, reg.reason);
  const code = reg.recoveryCode;
  // O código funciona mesmo em minúsculas (a conferência ignora a caixa).
  const ws2 = await connect();
  ws2.send(JSON.stringify({ type: "recover", nickname: "RecB", code: code.toLowerCase(), newPassword: "outraSenha2" }));
  const rec = await waitFor(ws2, (d) => d.type === "recoverResult");
  assert.strictEqual(rec.ok, true, rec.reason);
  const ws3 = await connect();
  ws3.send(JSON.stringify({ type: "login", nickname: "RecB", password: "outraSenha2" }));
  const login = await waitFor(ws3, (d) => d.type === "loginResult");
  assert.strictEqual(login.ok, true, login.reason);
  ws.close(); ws2.close(); ws3.close();
});

test("servidor: código errado e resposta errada são recusados; senha não muda", async () => {
  const ws = await connect();
  ws.send(JSON.stringify({ type: "register", nickname: "RecC", password: "senha1234", secretAnswer: "Pedro" }));
  const reg = await waitFor(ws, (d) => d.type === "registerResult");
  assert.strictEqual(reg.ok, true, reg.reason);
  // Código errado.
  const ws2 = await connect();
  ws2.send(JSON.stringify({ type: "recover", nickname: "RecC", code: "AAAAAAAA", newPassword: "hacker123" }));
  const rec1 = await waitFor(ws2, (d) => d.type === "recoverResult");
  assert.strictEqual(rec1.ok, false);
  assert.match(rec1.reason, /Restam \d+ tentativa/);
  // Resposta errada.
  ws2.send(JSON.stringify({ type: "recover", nickname: "RecC", answer: "Paulo", newPassword: "hacker123" }));
  const rec2 = await waitFor(ws2, (d) => d.type === "recoverResult");
  assert.strictEqual(rec2.ok, false);
  // A senha original continua valendo.
  const ws3 = await connect();
  ws3.send(JSON.stringify({ type: "login", nickname: "RecC", password: "senha1234" }));
  const login = await waitFor(ws3, (d) => d.type === "loginResult");
  assert.strictEqual(login.ok, true, login.reason);
  ws.close(); ws2.close(); ws3.close();
});

test("servidor: 5 tentativas erradas travam a recuperação por 15 minutos", async () => {
  const ws = await connect();
  ws.send(JSON.stringify({ type: "register", nickname: "RecD", password: "senha1234", secretAnswer: "Ana" }));
  const reg = await waitFor(ws, (d) => d.type === "registerResult");
  assert.strictEqual(reg.ok, true, reg.reason);
  const ws2 = await connect();
  for (let i = 0; i < 5; i++) {
    ws2.send(JSON.stringify({ type: "recover", nickname: "RecD", code: "ZZZZZZZZ", newPassword: "hacker123" }));
    const r = await waitFor(ws2, (d) => d.type === "recoverResult");
    assert.strictEqual(r.ok, false, `tentativa ${i + 1} tinha que falhar`);
  }
  // Travada: mesmo o código CERTO é recusado enquanto durar a trava.
  ws2.send(JSON.stringify({ type: "recover", nickname: "RecD", code: reg.recoveryCode, newPassword: "novaSenha9" }));
  const locked = await waitFor(ws2, (d) => d.type === "recoverResult");
  assert.strictEqual(locked.ok, false);
  assert.match(locked.reason, /Muitas tentativas|travou/);
  ws.close(); ws2.close();
});

test("servidor: conta antiga ganha código e pergunta no setupRecovery", async () => {
  // Simula uma conta antiga: cria direto no banco, sem os campos de recuperação.
  const { store } = require("../server/server");
  const old = blankAccount("RecVelha");
  delete old.recoveryCodeHash; delete old.secretAnswerHash;
  old.passwordHash = await auth.hashPassword("senha1234");
  await store.createAccount(old);
  // Login: avisa que falta configurar a recuperação.
  const ws = await connect();
  ws.send(JSON.stringify({ type: "login", nickname: "RecVelha", password: "senha1234" }));
  const login = await waitFor(ws, (d) => d.type === "loginResult");
  assert.strictEqual(login.ok, true, login.reason);
  assert.strictEqual(login.hasRecovery, false);
  assert.strictEqual(login.needsRecoverySetup, true);
  // Configura: responde à pergunta e ganha um código novo.
  ws.send(JSON.stringify({ type: "setupRecovery", secretAnswer: "Lúcia" }));
  const setup = await waitFor(ws, (d) => d.type === "setupRecoveryResult");
  assert.strictEqual(setup.ok, true, setup.reason);
  assert.match(setup.recoveryCode, /^[A-HJ-NP-Z2-9]{8}$/);
  // Agora recupera com a pergunta (com acento diferente, vale igual).
  const ws2 = await connect();
  ws2.send(JSON.stringify({ type: "recover", nickname: "RecVelha", answer: "lucia", newPassword: "senhaNova3" }));
  const rec = await waitFor(ws2, (d) => d.type === "recoverResult");
  assert.strictEqual(rec.ok, true, rec.reason);
  // "Meu código": gera um código NOVO (o antigo para de valer).
  ws.send(JSON.stringify({ type: "newRecoveryCode" }));
  const nc = await waitFor(ws, (d) => d.type === "newRecoveryCodeResult");
  assert.strictEqual(nc.ok, true, nc.reason);
  assert.match(nc.recoveryCode, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.notStrictEqual(nc.recoveryCode, setup.recoveryCode);
  const ws3 = await connect();
  ws3.send(JSON.stringify({ type: "recover", nickname: "RecVelha", code: setup.recoveryCode, newPassword: "outraSenha4" }));
  const oldCode = await waitFor(ws3, (d) => d.type === "recoverResult");
  assert.strictEqual(oldCode.ok, false, "o código antigo não pode mais valer");
  ws.close(); ws2.close(); ws3.close();
});

test("servidor: criar conta sem a pergunta secreta é recusado", async () => {
  const ws = await connect();
  ws.send(JSON.stringify({ type: "register", nickname: "RecE", password: "senha1234" }));
  const reg = await waitFor(ws, (d) => d.type === "registerResult");
  assert.strictEqual(reg.ok, false);
  assert.match(reg.reason, /pergunta secreta/i);
  ws.close();
});
