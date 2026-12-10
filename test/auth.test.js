// Testes do cadastro: validação, hash da senha e guarda de contas.
// Tudo com banco simulado (em memória) — sem conexão de verdade.
const assert = require("node:assert");
const test = require("node:test");
const auth = require("../server/auth");
const { createStore, blankAccount, cleanAccount } = require("../server/db");

test("apelido: aceita normal, recusa vazio, grande e com símbolo", () => {
  assert.equal(auth.validateNickname("Coelhinha").ok, true);
  assert.equal(auth.validateNickname("  Ana  ").nickname, "Ana", "tira os espaços das pontas");
  assert.equal(auth.validateNickname("João Silva").ok, true, "espaço e acento valem");
  assert.equal(auth.validateNickname("").ok, false, "vazio não vale");
  assert.equal(auth.validateNickname("   ").ok, false, "só espaço não vale");
  assert.equal(auth.validateNickname("a".repeat(17)).ok, false, "17 letras não vale");
  assert.equal(auth.validateNickname("a".repeat(16)).ok, true, "16 letras vale");
  assert.equal(auth.validateNickname("Ana!").ok, false, "! não vale");
  assert.equal(auth.validateNickname("Ana@x").ok, false, "@ não vale");
  assert.equal(auth.validateNickname("Coelho_1-2").ok, true, "_ e - valem");
});

test("senha: recusa curta, aceita normal", () => {
  assert.equal(auth.validatePassword("abc").ok, false, "3 letras não vale");
  assert.equal(auth.validatePassword("abcd").ok, true, "4 letras vale");
  assert.equal(auth.validatePassword("cenoura123").ok, true);
  assert.equal(auth.validatePassword("a".repeat(65)).ok, false, "65 letras não vale");
});

test("senha: hash não é a senha, e só a senha certa confere", async () => {
  const hash = await auth.hashPassword("cenoura123");
  assert.ok(hash, "gerou o hash");
  assert.notEqual(hash, "cenoura123", "o hash não pode ser a senha em texto puro");
  assert.ok(hash.startsWith("$2"), "é hash bcrypt");
  assert.equal(await auth.checkPassword("cenoura123", hash), true, "a senha certa confere");
  assert.equal(await auth.checkPassword("cenoura124", hash), false, "a senha errada não confere");
  assert.equal(await auth.checkPassword("cenoura123", ""), false, "sem hash não confere");
  assert.equal(await auth.checkPassword("cenoura123", "lixo"), false, "hash inválido não confere");
});

test("chave da conta: apelido não distingue maiúscula de minúscula", () => {
  assert.equal(auth.accountKey("Ana"), "ana");
  assert.equal(auth.accountKey("  ANA "), "ana");
  assert.equal(auth.accountKey("Coelho"), "coelho");
});

test("guarda em memória: cria, recusa apelido repetido, acha e atualiza", async () => {
  const store = createStore(); // sem MONGODB_URI e sem TOCA_TEST_ACCOUNTS
  assert.equal(store.enabled, false, "sem banco, as contas ficam desativadas no jogo");
  const account = blankAccount("Ana");
  account.passwordHash = await auth.hashPassword("cenoura123");
  const created = await store.createAccount(account);
  assert.ok(created, "criou a conta");
  assert.equal(created.nickname, "Ana");
  assert.equal(created.passwordHash, undefined, "o que sai do guarda nunca tem o hash");
  assert.equal(created.carrots, 0, "conta nova começa com 0 cenouras");
  assert.deepEqual(created.owned.fur, ["branco", "marrom"]);
  assert.equal(created.appearance.fur, "branco");

  const dup = blankAccount("ana"); // mesmo apelido, letra diferente
  dup.passwordHash = await auth.hashPassword("outra123");
  assert.equal(await store.createAccount(dup), null, "apelido repetido não cria outra conta");

  const found = await store.findAccount("ANA");
  assert.ok(found, "acha a conta sem distinguir maiúscula");
  assert.equal(found.passwordHash, account.passwordHash, "o hash fica guardado para conferir o login");
  assert.equal(await store.findAccount("Beto"), null, "conta que não existe é null");

  assert.equal(await store.updateAccount("ana", { carrots: 5 }), true);
  assert.equal((await store.findAccount("ana")).carrots, 5, "atualizou as cenouras");
  assert.equal(await store.updateAccount("beto", { carrots: 5 }), false, "não atualiza conta que não existe");
});

test("cleanAccount nunca devolve o hash da senha", () => {
  const account = blankAccount("Ana");
  account.passwordHash = "hash-secreto";
  const cleaned = cleanAccount(account);
  assert.equal(cleaned.passwordHash, undefined);
  assert.equal(JSON.stringify(cleaned).includes("hash-secreto"), false, "o hash não pode vazar no JSON");
});

test("createStore com TOCA_TEST_ACCOUNTS=1 liga as contas (só para testes)", () => {
  process.env.TOCA_TEST_ACCOUNTS = "1";
  try {
    const store = createStore();
    assert.equal(store.enabled, true, "com a variável de teste, as contas ficam ativas");
  } finally {
    delete process.env.TOCA_TEST_ACCOUNTS;
  }
});
