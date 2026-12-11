// Toca do Coelho — lounge: chat, telão e emotes (v7).
// Funções puras, para o servidor usar e os testes conferirem.
// O lounge é a salinha depois do último mapa: os coelhos descansam,
// conversam, pedem música no telão e dançam enquanto esperam a próxima
// partida (60 s, ou antes, quando todos clicam em "Pronto!").

// Tempo no lounge antes da próxima partida começar sozinha (segundos).
// TOCA_LOUNGE_SECONDS (no servidor) só existe para os testes de
// navegador — o jogo de verdade sempre usa 60 s.
const LOUNGE_SECONDS = 60;

// Emoticons que aparecem em cima da cabeça do coelho (4 s).
const EMOJIS = ["❤️", "😂", "😮", "👏", "🎉", "😴"];

// Extrai o id do vídeo de um link do YouTube (11 caracteres).
// Aceita: youtube.com/watch?v=, youtu.be/, youtube.com/embed/,
// youtube.com/shorts/, music.youtube.com/watch?v= (e m.youtube.com).
// Devolve null se não for um link válido de vídeo do YouTube.
function extractYouTubeId(url) {
  if (typeof url !== "string") return null;
  const text = url.trim();
  if (!text) return null;
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\./, "").replace(/^m\./, "");
  if (host === "youtu.be") {
    const id = parsed.pathname.replace(/^\//, "").split("/")[0];
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  }
  if (host === "youtube.com" || host === "music.youtube.com") {
    if (parsed.pathname === "/watch") {
      const id = parsed.searchParams.get("v") || "";
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    const embed = parsed.pathname.match(/^\/(embed|shorts)\/([A-Za-z0-9_-]{11})/);
    if (embed) return embed[2];
    return null;
  }
  return null;
}

// Valida uma mensagem do chat do lounge. Devolve {ok, text} ou
// {ok: false, reason} (reason em português, para mostrar na tela).
function validateChatText(text) {
  if (typeof text !== "string") return { ok: false, reason: "Escreva alguma coisa." };
  const clean = text.trim();
  if (!clean) return { ok: false, reason: "Escreva alguma coisa." };
  if (clean.length > 200) return { ok: false, reason: "Mensagem muito longa (no máximo 200 letras)." };
  return { ok: true, text: clean };
}

// Valida um emote. kind: "dance" (dançar), "sing" (fingir que canta) ou
// "emoji" (um dos 6 emoticons, que aparece em cima da cabeça por 4 s).
function validateEmote(kind, emoji) {
  if (kind === "dance" || kind === "sing") return { ok: true, kind, emoji: null };
  if (kind === "emoji") {
    if (EMOJIS.includes(emoji)) return { ok: true, kind, emoji };
    return { ok: false, reason: "Emoticon inválido." };
  }
  return { ok: false, reason: "Emote inválido." };
}

if (typeof module !== "undefined") {
  module.exports = { LOUNGE_SECONDS, EMOJIS, extractYouTubeId, validateChatText, validateEmote };
}
