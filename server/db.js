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

const { DEFAULT_APPEARANCE, freshOwned } = require("../shared/items");

const DB_NAME = "toca-do-coelho";
const COLLECTION = "users";

function blankAccount(nickname) {
  return {
    nickname,
    key: String(nickname).trim().toLowerCase(),
    passwordHash: "",
    carrots: 0,
    totalCarrots: 0, // cenouras coletadas NA VIDA (v12): só sobe, nunca abaixa
    // Recuperação de senha (v13, sem e-mail): código e resposta da
    // pergunta secreta ficam só com HASH (nunca em texto aberto).
    recoveryCodeHash: "",
    secretAnswerHash: "",
    recoveryAttempts: 0, // tentativas erradas seguidas (5 = trava 15 min)
    recoveryLockedUntil: 0, // até quando está travada (0 = não travada)
    // Amigos (v14): lista de amigos e pedidos recebidos (ainda não
    // respondidos). Só apelido e chave — nada de dado pessoal.
    friends: [], // [{key, nickname}] — amizade é mútua (os dois têm o outro)
    friendRequests: [], // [{key, nickname}] — pedidos que chegaram e esperam resposta
    owned: freshOwned(),
    appearance: { ...DEFAULT_APPEARANCE },
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function cleanAccount(doc) {
  // Devolve só os campos que o jogo usa — e NUNCA o hash da senha,
  // nem o hash do código nem o da pergunta secreta.
  if (!doc) return null;
  return {
    nickname: doc.nickname,
    carrots: Number(doc.carrots) || 0,
    // Conta antiga (criada antes da v12, sem o campo): o total começa
    // com o saldo atual — não existe histórico de quanto já gastaram.
    totalCarrots: Number.isFinite(Number(doc.totalCarrots)) ? Number(doc.totalCarrots) : (Number(doc.carrots) || 0),
    // Já tem recuperação (código + pergunta)? Conta antiga não tem.
    hasRecovery: !!(doc.recoveryCodeHash && doc.secretAnswerHash),
    // Amigos (v14): só apelido — a lista com online/offline vem do servidor.
    friends: Array.isArray(doc.friends) ? doc.friends : [],
    friendRequests: Array.isArray(doc.friendRequests) ? doc.friendRequests : [],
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
    // RANKING GERAL (v12): os 10 que mais coletaram cenouras na vida —
    // só apelido e total, nada de senha nem dado sensível.
    async ranking() {
      return [...accounts.values()]
        .map((a) => ({ nickname: a.nickname, totalCarrots: Number(a.totalCarrots) || 0 }))
        .sort((a, b) => b.totalCarrots - a.totalCarrots || a.nickname.localeCompare(b.nickname))
        .slice(0, 10);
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
    // RANKING GERAL (v12): os 10 que mais coletaram cenouras na vida —
    // só apelido e total, nada de senha nem dado sensível.
    async ranking() {
      const col = await collection();
      const docs = await col.find({}, { projection: { nickname: 1, totalCarrots: 1, carrots: 1 } })
        .sort({ totalCarrots: -1, nickname: 1 })
        .limit(10)
        .toArray();
      // Conta antiga sem o campo: vale o saldo atual (mesma migração da v12).
      return docs.map((d) => ({
        nickname: d.nickname,
        totalCarrots: Number.isFinite(Number(d.totalCarrots)) ? Number(d.totalCarrots) : (Number(d.carrots) || 0),
      }));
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
