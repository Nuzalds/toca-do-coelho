// Testes da v12: total vitalício de cenouras + ranking geral.
const assert = require("node:assert");
const test = require("node:test");
const logic = require("../server/logic");
const { createStore, blankAccount, cleanAccount } = require("../server/db");

// O total vitalício começa em 0 e sobe +1 por cenoura pegada.
test("total vitalício: começa em 0, sobe +1 por cenoura (dourada conta 1)", () => {
  const ana = logic.createPlayer("Ana");
  assert.strictEqual(ana.totalCarrots, 0);
  logic.awardCarrot(ana, 101, 1);
  assert.strictEqual(ana.totalCarrots, 1);
  assert.strictEqual(ana.carrots, 1);
  // dourada: 3 pontos no placar, mas 1 cenoura coletada no total
  logic.awardCarrot(ana, 102, 3);
  assert.strictEqual(ana.score, 4);
  assert.strictEqual(ana.carrots, 2);
  assert.strictEqual(ana.totalCarrots, 2);
  // a mesma cenoura não conta duas vezes
  assert.strictEqual(logic.awardCarrot(ana, 101, 1), false);
  assert.strictEqual(ana.totalCarrots, 2);
});

// Comprar na loja abaixa a carteira, MAS o total vitalício não abaixa.
test("comprar abaixa o saldo, o total vitalício não abaixa", () => {
  const ana = logic.createPlayer("Ana");
  logic.awardCarrot(ana, 1, 1);
  logic.awardCarrot(ana, 2, 1);
  logic.awardCarrot(ana, 3, 1);
  logic.awardCarrot(ana, 4, 1);
  logic.awardCarrot(ana, 5, 1);
  assert.strictEqual(ana.carrots, 5);
  assert.strictEqual(ana.totalCarrots, 5);
  // lacinho rosa custa 2 (ver shared/items.js)
  const res = logic.buyItem(ana, "hat", "laco-rosa");
  assert.strictEqual(res.ok, true, res.reason);
  assert.strictEqual(ana.carrots, 3);
  assert.strictEqual(ana.totalCarrots, 5, "o total não pode abaixar na compra");
});

// Entrar na toca em 1º dá +2 na carteira (bônus), mas NÃO é cenoura
// coletada — o total vitalício não sobe com o bônus da toca.
test("bônus da toca (+2 na carteira) não sobe o total vitalício", () => {
  const ana = logic.createPlayer("Ana");
  logic.awardCarrot(ana, 1, 1);
  assert.strictEqual(ana.carrots, 1);
  assert.strictEqual(ana.totalCarrots, 1);
  logic.awardHoleEntry(ana, 0);
  assert.strictEqual(ana.carrots, 3); // +2 de bônus na carteira
  assert.strictEqual(ana.totalCarrots, 1, "o bônus da toca não é cenoura coletada");
});

// Nova partida zera o placar, mas o total vitalício fica.
test("nova partida zera o placar, o total vitalício fica", () => {
  const ana = logic.createPlayer("Ana");
  logic.awardCarrot(ana, 1, 1);
  logic.awardCarrot(ana, 2, 1);
  logic.resetMatchState(ana);
  assert.strictEqual(ana.score, 0);
  assert.strictEqual(ana.carrots, 2, "a carteira fica");
  assert.strictEqual(ana.totalCarrots, 2, "o total vitalício fica");
});

// O placar (scoreboard) mostra o total vitalício de cada um.
test("placar mostra o total vitalício", () => {
  const ana = logic.createPlayer("Ana");
  const beto = logic.createPlayer("Beto");
  logic.awardCarrot(ana, 1, 1);
  logic.awardCarrot(ana, 2, 1);
  logic.awardCarrot(beto, 3, 1);
  const board = logic.scoreboard([ana, beto]);
  assert.strictEqual(board[0].totalCarrots, 2);
  assert.strictEqual(board[1].totalCarrots, 1);
});

// Conta antiga (sem o campo totalCarrots): o total começa com o saldo.
test("migração: conta antiga sem total começa com o saldo atual", () => {
  const old = { nickname: "Velha", carrots: 7 }; // sem totalCarrots
  const clean = cleanAccount(old);
  assert.strictEqual(clean.totalCarrots, 7);
  const withTotal = { nickname: "Nova", carrots: 3, totalCarrots: 10 };
  assert.strictEqual(cleanAccount(withTotal).totalCarrots, 10);
  const acc = blankAccount("Teste");
  assert.strictEqual(acc.totalCarrots, 0);
});

// Ranking: top 10 por total, só apelido e total, sem senha nem dado sensível.
test("ranking: top 10 por total, só apelido e total", async () => {
  process.env.TOCA_TEST_ACCOUNTS = "1";
  const store = createStore();
  assert.strictEqual(store.enabled, true);
  // cria 12 contas com totais diferentes
  for (let i = 0; i < 12; i++) {
    const acc = blankAccount(`Jogador${i}`);
    acc.passwordHash = "hash";
    acc.totalCarrots = i * 3; // 0, 3, 6, ..., 33
    acc.carrots = i;
    await store.createAccount(acc);
  }
  const list = await store.ranking();
  assert.strictEqual(list.length, 10, "só os 10 primeiros");
  assert.strictEqual(list[0].nickname, "Jogador11");
  assert.strictEqual(list[0].totalCarrots, 33);
  assert.strictEqual(list[9].nickname, "Jogador2");
  assert.strictEqual(list[9].totalCarrots, 6);
  for (const row of list) {
    assert.deepStrictEqual(Object.keys(row).sort(), ["nickname", "totalCarrots"]);
  }
  await store.close();
});

// Ranking vazio: ninguém coletou nada ainda.
test("ranking vazio quando ninguém coletou", async () => {
  process.env.TOCA_TEST_ACCOUNTS = "1";
  const store = createStore();
  const list = await store.ranking();
  assert.deepStrictEqual(list, []);
  await store.close();
});
