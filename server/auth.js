// Toca do Coelho — cadastro e login: validação + senha com hash.
// A senha NUNCA é guardada em texto puro: só o hash (bcrypt) vai para o
// banco. Nem o servidor nem nenhum arquivo vê a senha depois de criada.
// Usa bcryptjs (o algoritmo bcrypt, em JavaScript puro — sem compilação
// nativa — mesma API do bcrypt).
const bcrypt = require("bcryptjs");

const MIN_PASSWORD = 4;
const MAX_PASSWORD = 64;
const MAX_NICKNAME = 16;

// Apelido da conta: 1 a 16 caracteres, letras (com acento), números,
// espaço, _ e -. Devolve o apelido limpo ou o motivo da recusa.
function validateNickname(raw) {
  const nickname = String(raw || "").trim();
  if (!nickname) return { ok: false, reason: "Escolha um apelido." };
  if (nickname.length > MAX_NICKNAME) {
    return { ok: false, reason: `O apelido tem no máximo ${MAX_NICKNAME} letras.` };
  }
  if (!/^[\p{L}\p{N} _-]+$/u.test(nickname)) {
    return { ok: false, reason: "O apelido só pode ter letras, números, espaço, _ e -." };
  }
  return { ok: true, nickname };
}

// Senha da conta: 4 a 64 caracteres. É jogo de criança: sem exigência
// de letra maiúscula ou número — só não pode ser curta demais.
function validatePassword(raw) {
  const password = String(raw || "");
  if (password.length < MIN_PASSWORD) {
    return { ok: false, reason: `A senha tem no mínimo ${MIN_PASSWORD} letras.` };
  }
  if (password.length > MAX_PASSWORD) {
    return { ok: false, reason: "A senha é grande demais (máximo 64 letras)." };
  }
  return { ok: true, password };
}

// Chave única da conta: apelido em minúsculas — "Ana" e "ana" são a
// mesma conta, para ninguém roubar o apelido do outro mudando a letra.
function accountKey(nickname) {
  return String(nickname).trim().toLowerCase();
}

async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

async function checkPassword(password, hash) {
  if (!hash) return false;
  try {
    return await bcrypt.compare(String(password || ""), hash);
  } catch {
    return false;
  }
}

// ---------- recuperação de senha (v13, sem e-mail) ----------
// Código de recuperação: 8 letras/números, fácil de anotar. Sem 0, O, 1
// e I (que se confundem) para ninguém errar ao digitar.
const RECOVERY_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generateRecoveryCode() {
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += RECOVERY_CODE_ALPHABET[Math.floor(Math.random() * RECOVERY_CODE_ALPHABET.length)];
  }
  return code;
}

// Resposta da pergunta secreta: não diferencia maiúscula/minúscula,
// tira os espaços das pontas e ignora acento ("João" = "joao") — é jogo
// de criança, a conferência tem que ser generosa.
function normalizeSecretAnswer(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Pergunta secreta: "Qual o nome do seu melhor amigo ou amiga?"
// Resposta em texto livre, 1 a 64 letras.
function validateSecretAnswer(raw) {
  const answer = String(raw || "").trim();
  if (!answer) return { ok: false, reason: "Responda à pergunta secreta." };
  if (answer.length > 64) {
    return { ok: false, reason: "A resposta da pergunta secreta é grande demais (máximo 64 letras)." };
  }
  return { ok: true, answer };
}

// Tentativas erradas de recuperação: 5 erros e a conta trava por 15 min.
const RECOVERY_MAX_ATTEMPTS = 5;
const RECOVERY_LOCK_MS = 15 * 60 * 1000;

if (typeof module !== "undefined") {
  module.exports = { validateNickname, validatePassword, accountKey, hashPassword, checkPassword, MIN_PASSWORD, MAX_PASSWORD, MAX_NICKNAME, generateRecoveryCode, normalizeSecretAnswer, validateSecretAnswer, RECOVERY_MAX_ATTEMPTS, RECOVERY_LOCK_MS };
}
