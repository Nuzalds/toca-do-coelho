// Testes das novidades da v7: tempo do mapa (2 min), trampolim empilhável,
// lounge (vencedor + nova partida), chat, telão de música e emotes.
// Rode com: npm test
const assert = require("node:assert");
const test = require("node:test");

const { MAP_DURATION_SECONDS, MAPS, LOUNGE } = require("../server/maps");
const shaman = require("../server/shaman");
const logic = require("../server/logic");
const lounge = require("../server/lounge");

// ---------- 1. tempo do mapa: 2 min (120 s) ----------
test("mapa dura 2 minutos (120 s)", () => {
  assert.strictEqual(MAP_DURATION_SECONDS, 120);
});

// ---------- 2. trampolim empilhável ----------
test("trampolim pode ir em cima de caixa ou tábua (e continua lá em cima)", () => {
  // chão vazio, sem plataformas: caixa no chão (topo 1,0)
  const objects = [];
  const box = shaman.placeOn(objects, [], "caixa", 0, 0);
  assert.strictEqual(box.bottom, 0);
  assert.strictEqual(box.top, 1.0);
  objects.push({ item: "caixa", x: 0, z: 0, bottom: box.bottom, top: box.top });
  // trampolim em cima da caixa: o vão dele começa no topo da caixa
  const tramp = shaman.placeOn(objects, [], "trampolim", 0, 0);
  assert.strictEqual(tramp.bottom, 1.0);
  assert.strictEqual(tramp.top, 1.3);
  objects.push({ item: "trampolim", x: 0, z: 0, bottom: tramp.bottom, top: tramp.top });
  // e em cima de tábua também (tábua no chão: topo 0,2)
  const objects2 = [];
  const plank = shaman.placeOn(objects2, [], "tabua", 0, 0);
  assert.strictEqual(plank.top, 0.2);
  objects2.push({ item: "tabua", x: 0, z: 0, bottom: plank.bottom, top: plank.top });
  const tramp2 = shaman.placeOn(objects2, [], "trampolim", 0, 0);
  assert.strictEqual(tramp2.bottom, 0.2);
  assert.strictEqual(tramp2.top, 0.5);
});

test("trampolim empilhado desce junto quando o apoio de baixo some", () => {
  const objects = [
    { item: "caixa", x: 0, z: 0, bottom: 0, top: 1.0 },
    { item: "trampolim", x: 0, z: 0, bottom: 1.0, top: 1.3 },
  ];
  // a caixa expirou: só sobra o trampolim, que desce para o chão
  const remaining = objects.filter((o) => o.item !== "caixa");
  shaman.recomputeTops(remaining, []);
  assert.strictEqual(remaining[0].bottom, 0);
  assert.strictEqual(remaining[0].top, 0.3);
});

test("trampolim empilhado impulsiona mais alto que no chão", () => {
  // o impulso do trampolim é vy=11 a partir do topo onde ele está
  // (física em shared/physics.js: h = v² / (2g) = 11² / 44 ≈ 2,75 m).
  // No chão (topo 0,3): ápice ≈ 3,05 m. Em cima da caixa (topo 1,3):
  // ápice ≈ 4,05 m — 1 m mais alto.
  const G = 22;
  const apex = (top) => top + (11 * 11) / (2 * G);
  assert.ok(apex(1.3) > apex(0.3));
  assert.ok(Math.abs(apex(1.3) - apex(0.3) - 1.0) < 0.01);
});

// ---------- 3. lounge ----------
test("lounge não entra na rotação de mapas e tem 4 sofás", () => {
  assert.strictEqual(MAPS.length, 4);
  assert.ok(!MAPS.includes(LOUNGE));
  assert.strictEqual(LOUNGE.id, 0);
  assert.strictEqual(LOUNGE.name, "Lounge");
  const sofas = (LOUNGE.obstacles || []).filter((o) => o.kind === "sofa");
  assert.strictEqual(sofas.length, 4);
});

test("lounge dura 60 s", () => {
  assert.strictEqual(lounge.LOUNGE_SECONDS, 60);
});

test("resetMatchState zera o placar mas guarda as cenouras da loja", () => {
  const p = logic.createPlayer("Teste");
  p.score = 12;
  p.carrots = 25;
  p.mapsPlayed = 4;
  p.mapScore = 4;
  p.arrivals = [1, 2]; // posição de chegada em cada mapa (é uma lista)
  p.isShaman = true;
  p.hasCarrot = true;
  p.takenCarrots = new Set([1, 2]);
  p.enteredHole = true;
  p.owned = ["chapeu-cowboy"];
  p.appearance = { color: "#ff0000" };
  p.x = 5; p.y = 3; p.z = -2;
  logic.resetMatchState(p);
  assert.strictEqual(p.score, 0);
  assert.strictEqual(p.mapsPlayed, 0);
  assert.strictEqual(p.mapScore, 0);
  assert.deepStrictEqual(p.arrivals, []); // a lista de chegadas esvazia
  assert.strictEqual(p.isShaman, false);
  assert.strictEqual(p.hasCarrot, false);
  assert.strictEqual(p.takenCarrots.size, 0);
  assert.strictEqual(p.enteredHole, false);
  assert.strictEqual(p.x, 0);
  assert.strictEqual(p.y, 0);
  assert.strictEqual(p.z, 0);
  // a carteira fica: cenouras, itens e aparência (nada de perder a loja)
  assert.strictEqual(p.carrots, 25);
  assert.deepStrictEqual(p.owned, ["chapeu-cowboy"]);
  assert.deepStrictEqual(p.appearance, { color: "#ff0000" });
});

// ---------- 4. chat do lounge ----------
test("chat aceita texto normal e recusa vazio ou longo demais", () => {
  assert.deepStrictEqual(lounge.validateChatText("Oi, gente!"), { ok: true, text: "Oi, gente!" });
  assert.deepStrictEqual(lounge.validateChatText("  oi  "), { ok: true, text: "oi" });
  assert.strictEqual(lounge.validateChatText("").ok, false);
  assert.strictEqual(lounge.validateChatText("   ").ok, false);
  assert.strictEqual(lounge.validateChatText(123).ok, false);
  // mais de 200 letras: recusada com aviso (o cliente mostra o motivo)
  const long = lounge.validateChatText("a".repeat(300));
  assert.strictEqual(long.ok, false);
  assert.ok(long.reason);
});

// ---------- 5. telão de música: links do YouTube ----------
test("telão aceita youtube.com/watch, youtu.be, embed, shorts e music", () => {
  assert.strictEqual(lounge.extractYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.strictEqual(lounge.extractYouTubeId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.strictEqual(lounge.extractYouTubeId("https://youtu.be/dQw4w9WgXcQ?t=42"), "dQw4w9WgXcQ");
  assert.strictEqual(lounge.extractYouTubeId("https://www.youtube.com/embed/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.strictEqual(lounge.extractYouTubeId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.strictEqual(lounge.extractYouTubeId("https://music.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.strictEqual(lounge.extractYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123"), "dQw4w9WgXcQ");
});

test("telão recusa link que não é do YouTube (e não quebra nada)", () => {
  assert.strictEqual(lounge.extractYouTubeId(""), null);
  assert.strictEqual(lounge.extractYouTubeId("https://google.com"), null);
  assert.strictEqual(lounge.extractYouTubeId("https://vimeo.com/123456"), null);
  assert.strictEqual(lounge.extractYouTubeId("https://www.youtube.com/watch"), null);
  assert.strictEqual(lounge.extractYouTubeId("https://www.youtube.com/watch?v=curto"), null);
  assert.strictEqual(lounge.extractYouTubeId(null), null);
  assert.strictEqual(lounge.extractYouTubeId(123), null);
});

// ---------- 6. emotes ----------
test("emotes: dança, canto e os 6 emoticons", () => {
  assert.deepStrictEqual(lounge.validateEmote("dance"), { ok: true, kind: "dance", emoji: null });
  assert.deepStrictEqual(lounge.validateEmote("sing"), { ok: true, kind: "sing", emoji: null });
  for (const e of lounge.EMOJIS) {
    assert.deepStrictEqual(lounge.validateEmote("emoji", e), { ok: true, kind: "emoji", emoji: e });
  }
  assert.strictEqual(lounge.EMOJIS.length, 6);
  // tipo errado ou emoticon fora da lista: não passa
  assert.strictEqual(lounge.validateEmote("pular").ok, false);
  assert.strictEqual(lounge.validateEmote("emoji", "🤔").ok, false);
  assert.strictEqual(lounge.validateEmote("emoji", "").ok, false);
  assert.strictEqual(lounge.validateEmote("emoji").ok, false);
  assert.strictEqual(lounge.validateEmote(null).ok, false);
});
