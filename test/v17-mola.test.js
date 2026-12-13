// Testes da mola (v17): o xamã coloca a mola no ar e quem encosta nela
// voa bem alto — bem mais que o trampolim. A mola fica parada no ar onde
// o xamã colocar, até o fim do mapa (regra da v16), conta no limite de 10
// itens por mapa e sai segurando ~0,8 s (regra da v16, só o xamã).
// Rode com: npm test
const assert = require("node:assert");
const test = require("node:test");

const P = require("../shared/physics");
const { SHAMAN_ITEMS, SHAMAN_LIMITS } = require("../shared/items");
const shaman = require("../server/shaman");

// ---------- 1. a mola existe no menu do xamã (tecla 6) ----------
// O xamã escolhe a mola com a tecla 6 (ou no botão do menu), junto com
// tábua, caixa, balão, trampolim e tábua fina.
test("mola: item do xamã [6], com nome e ajuda", () => {
  const mola = SHAMAN_ITEMS.find((i) => i.id === "mola");
  assert.ok(mola, "a mola tem que existir no menu do xamã");
  assert.strictEqual(mola.key, "6");
  assert.strictEqual(mola.name, "Mola");
  assert.ok(mola.desc && mola.desc.length > 0, "a mola tem texto de ajuda");
  assert.ok(!shaman.isSolidItem("mola"), "a mola NÃO é sólida (não bloqueia o lado)");
  assert.ok(!shaman.isPlankItem("mola"), "a mola não é tábua (não ganha prego)");
});

// ---------- 2. a mola pode ficar no ar (0–6 m) ----------
// O xamã escolhe a altura (rodinha do mouse ou ▲▼ no celular): a mola
// fica parada no ar onde ele colocar — não precisa de apoio no chão.
test("mola: altura no ar de 0 a 6 m (clampSpringY)", () => {
  assert.strictEqual(P.clampSpringY(0), 0, "no chão fica no chão");
  assert.strictEqual(P.clampSpringY(2.2), 2.2, "no ar fica onde o xamã colocou");
  assert.strictEqual(P.clampSpringY(6), 6, "o teto é 6 m");
  assert.strictEqual(P.clampSpringY(9), 6, "acima de 6 m prende em 6 m");
  assert.strictEqual(P.clampSpringY(-1), 0, "abaixo de 0 prende no chão");
  assert.strictEqual(P.clampSpringY(NaN), P.SPRING_DEFAULT_Y, "sem altura, vai para a altura padrão");
  assert.strictEqual(P.SPRING_H, 0.6, "a mola tem 0,6 de altura");
});

// ---------- 3. encostou na mola, voa bem alto ----------
// O lançamento é para cima, com velocidade 16,5: o ápice é 6,2 m acima
// do ponto de contato — bem mais alto que o trampolim (vy 11, 2,75 m).
// O coelho cai de volta normalmente (a gravidade não muda).
test("mola: encostar lança bem alto (mais que o trampolim)", () => {
  const spring = { x: 0, z: 0, bottom: 2.2, top: 2.8 };
  // o coelho encostando na mola (pelo lado, por baixo ou por cima)
  assert.strictEqual(P.springTouch(0, 0, 2.0, spring, 0.35, 0.9), true, "encostou por baixo, voa");
  assert.strictEqual(P.springTouch(0.5, 0, 2.3, spring, 0.35, 0.9), true, "encostou pelo lado, voa");
  assert.strictEqual(P.springTouch(0, 0, 2.7, spring, 0.35, 0.9), true, "encostou por cima, voa");
  // longe da mola, não lança
  assert.strictEqual(P.springTouch(3, 0, 2.3, spring, 0.35, 0.9), false, "longe, não lança");
  assert.strictEqual(P.springTouch(0, 0, 0, spring, 0.35, 0.9), false, "no chão, longe da mola no ar, não lança");
  // a altura do lançamento: 6,2 m acima do contato (trampolim: 2,75 m)
  const apex = P.springApex(P.SPRING_LAUNCH_V);
  assert.ok(Math.abs(apex - 6.2) < 0.05, `ápice ${apex} tem que ser ~6,2 m`);
  assert.ok(apex > 2.75, "a mola é bem mais forte que o trampolim");
  // a velocidade do lançamento: 16,5 (trampolim: 11)
  assert.strictEqual(P.SPRING_LAUNCH_V, 16.5);
  assert.ok(P.SPRING_LAUNCH_V > 11, "mais forte que o trampolim");
});

// ---------- 4. o lançamento não atravessa parede nem teto ----------
// O teto da arena é 6 m: a mola só vai até 6 m e o lançamento para no
// teto — o coelho nunca sai da arena por cima (a velocidade é calculada
// para o ápice ser o teto, não acima dele).
test("mola: o lançamento para no teto da arena (6 m)", () => {
  // no chão, o lançamento leva até o teto (6 m) — nunca acima
  const v0 = P.springLaunchVelocityFrom(0);
  assert.ok(Math.abs(P.springApex(v0) - 6) < 0.05, `do chão, o ápice é 6 m (teto), não ${P.springApex(v0)}`);
  assert.ok(v0 <= P.SPRING_LAUNCH_V, "a velocidade não passa da nominal (16,5)");
  // a 3 m, o lançamento é menor (só até o teto)
  const v3 = P.springLaunchVelocityFrom(3);
  assert.ok(v3 < v0, "a 3 m, o lançamento é menor que no chão");
  assert.ok(Math.abs(P.springApex(v3) - 3) < 0.05, "a 3 m, sobe 3 m (até o teto)");
  // no teto, não lança
  assert.strictEqual(P.springLaunchVelocityFrom(6), 0);
  assert.strictEqual(P.springLaunchVelocityFrom(7), 0, "acima do teto, não lança");
});

// ---------- 5. cooldown: a mesma mola não lança sem parar ----------
// Depois de lançar, a mesma mola só lança de novo 2,5 s depois — senão
// o coelho quicava sem parar em cima dela. O impulso vale 0,9 s.
test("mola: cooldown de 2,5 s por mola e impulso de 0,9 s", () => {
  assert.strictEqual(P.SPRING_COOLDOWN_MS, 2500);
  assert.strictEqual(P.SPRING_BOOST_MS, 900);
  assert.ok(P.SPRING_BOOST_MS < P.SPRING_COOLDOWN_MS, "o impulso acaba antes do próximo lançamento");
});

// ---------- 6. a mola conta no limite de 10 itens por mapa ----------
// O limite do xamã (10 itens por mapa) vale para a mola também.
test("mola: conta no limite de 10 itens do xamã por mapa", () => {
  assert.strictEqual(SHAMAN_LIMITS.maxObjectsPerMap, 10);
  assert.ok(SHAMAN_ITEMS.some((i) => i.id === "mola"), "a mola está na lista de itens do limite");
});

// ---------- 7. a mola fica até o fim do mapa (não some) ----------
// Regra da v16: os itens do xamã não somem com o tempo. A mola não
// expira — isExpired só vale para itens com expiresAt.
test("mola: não expira (fica até o fim do mapa, regra da v16)", () => {
  const mola = { id: 1, item: "mola", x: 0, z: 0, bottom: 2.2, top: 2.8, expiresAt: null, placedAt: Date.now() };
  assert.strictEqual(shaman.isExpired(mola, Date.now() + 60000), false, "1 minuto depois, a mola continua lá");
  assert.strictEqual(shaman.isExpired(mola, Date.now() + 120000), false, "2 minutos depois, a mola continua lá");
});

// ---------- 8. a mola não é apoio nem bloqueio ----------
// A mola não é sólida: não dá para pousar em cima dela nem ela bloqueia
// o lado — só o encostar lança. O coelho passa por ela (e voa).
test("mola: não bloqueia o lado nem serve de apoio", () => {
  // solidBlocked só olha as caixas sólidas — a mola não entra na lista
  // (ver solidBoxes no cliente: só tábua, caixa e trampolim são sólidos).
  assert.ok(!shaman.isSolidItem("mola"));
  // o apoio de uma peça em cima da mola é o chão (a mola não é apoio)
  const objects = [{ id: 1, item: "mola", x: 0, z: 0, bottom: 2.2, top: 2.8 }];
  const info = shaman.supportInfo(objects, [], 0, 0);
  assert.strictEqual(info.top, 0, "a mola não é apoio: o apoio é o chão");
});
