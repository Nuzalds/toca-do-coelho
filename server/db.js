// Toca do Coelho — onde as contas ficam guardadas.
// A conta guarda: apelido, HASH da senha (nunca a senha), cenouras
// (moeda), itens comprados e aparência. Os pontos do ranking NÃO ficam
// na conta: cada partida começa do zero, como sempre foi.
//
// De onde vem o banco:
// - Se MONGODB_URI estiver configurada (variável de ambiente, no .env ou
//   no Render): usa o MongoDB Atlas da dona do jogo.
// - Senão, usa um guarda em memória (só vale para testes — as contas
//   somem quando o servidor reinicia) e as contas ficam DESATIVADAS no
//   jogo, a não ser que TOCA_TEST_ACCOUNTS=1 (só para os testes).
// Sem MONGODB_URI o jogo continua funcionando como convidado, sem travar
// e sem obrigar login.
//
// A string de conexão NUNCA aparece aqui: ela vem de process.env e só
// existe no .env local ou nas configurações do Render.

const { DEFAULT_APPEARANCE } = require("../shared/items");

const DB_NAME = "toca-do-coelho";
const COLLECTION = "users";

function blankAccount(nickname) {
  return {
    nickname,
    key: String(nickname).trim().toLowerCase(),
    passwordHash: "",
    carrots: 0,
    owned: { fur: ["branco", "marrom"], hair: ["nenhum"], eyes: ["castanho"], ears: ["compridas"], hat: ["nenhum"], clothes: ["nenhuma"], wings: ["nenhuma"] },
    appearance: { ...DEFAULT_APPEARANCE },
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function cleanAccount(doc) {
  // Devolve só os campos que o jogo usa — e NUNCA o hash da senha.
  if (!doc) return null;
  return {
    nickname: doc.nickname,
    carrots: Number(doc.carrots) || 0,
    owned: doc.owned || blankAccount(doc.nickname).owned,
    appearance: doc.appearance || { ...DEFAULT_APPEARANCE },
  };
}

// ---------- guarda em memória (testes; contas somem ao reiniciar) ----------
function createMemoryStore(enabled) {
  const accounts = new Map();
  return {
    enabled,
    async createAccount(account) {
      if (accounts.has(account.key)) return null; // apelido já tem conta
      accounts.set(account.key, { ...account });
      return cleanAccount(account);
    },
    async findAccount(key) {
      const doc = accounts.get(String(key).toLowerCase());
      return doc ? { ...doc } : null;
    },
    async updateAccount(key, fields) {
      const doc = accounts.get(String(key).toLowerCase());
      if (!doc) return false;
      Object.assign(doc, fields, { updatedAt: new Date() });
      return true;
    },
    async close() { /* nada para fechar */ },
    // só para os testes conferirem o que foi salvo
    _count() { return accounts.size; },
  };
}

// ---------- MongoDB Atlas (contas de verdade) ----------
function createMongoStore(uri) {
  let client = null;
  let connectPromise = null;

  async function collection() {
    if (!connectPromise) {
      const { MongoClient } = require("mongodb");
      client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
      connectPromise = client.connect().then(() => client.db(DB_NAME).collection(COLLECTION));
    }
    return connectPromise;
  }

  return {
    enabled: true,
    async createAccount(account) {
      const col = await collection();
      const doc = { ...account, createdAt: new Date(), updatedAt: new Date() };
      const res = await col.insertOne(doc).catch((err) => {
        if (err && err.code === 11000) return null; // apelido já tem conta
        throw err;
      });
      if (!res) return null;
      return cleanAccount(doc);
    },
    async findAccount(key) {
      const col = await collection();
      const doc = await col.findOne({ key: String(key).toLowerCase() });
      return doc || null;
    },
    async updateAccount(key, fields) {
      const col = await collection();
      const res = await col.updateOne(
        { key: String(key).toLowerCase() },
        { $set: { ...fields, updatedAt: new Date() } }
      );
      return res.matchedCount > 0;
    },
    async close() {
      if (client) { await client.close().catch(() => {}); client = null; connectPromise = null; }
    },
  };
}

function createStore() {
  const uri = process.env.MONGODB_URI || "";
  if (uri) return createMongoStore(uri);
  // Sem banco: contas desativadas no jogo (só convidado), exceto nos
  // testes automatizados, que ligam TOCA_TEST_ACCOUNTS=1.
  const enabled = process.env.TOCA_TEST_ACCOUNTS === "1";
  return createMemoryStore(enabled);
}

if (typeof module !== "undefined") {
  module.exports = { createStore, blankAccount, cleanAccount };
}
