// Testes das peças do xamã (v6): empilhar, apoiar e colisão sólida.
// O coelho não é fantasma: caixa e tábua são para construir, uma em cima
// da outra, e o coelho sobe em cima — sem atravessar.
const assert = require("node:assert");
const test = require("node:test");
const shaman = require("../server/shaman");
const P = require("../shared/physics");

test("empilhar: caixa sobre caixa, caixa sobre tábua, tábua sobre caixa", () => {
  const objects = [];
  const plats = [];
  // 1ª caixa no chão
  let p = shaman.placeOn(objects, plats, "caixa", 1, 1);
  assert.deepEqual(p, { bottom: 0, top: 1.0, ridesBalloon: null });
  objects.push({ id: 1, item: "caixa", x: 1, z: 1, ...p });
  // 2ª caixa no mesmo lugar: apoia na 1ª
  p = shaman.placeOn(objects, plats, "caixa", 1.1, 1);
  assert.deepEqual(p, { bottom: 1.0, top: 2.0, ridesBalloon: null });
  objects.push({ id: 2, item: "caixa", x: 1.1, z: 1, ...p });
  // tábua em cima da pilha de 2 caixas
  p = shaman.placeOn(objects, plats, "tabua", 1, 1);
  assert.deepEqual(p, { bottom: 2.0, top: 2.2, ridesBalloon: null });
  // tábua no chão, longe de tudo
  p = shaman.placeOn(objects, plats, "tabua", -5, -5);
  assert.deepEqual(p, { bottom: 0, top: 0.2, ridesBalloon: null });
  objects.push({ id: 3, item: "tabua", x: -5, z: -5, ...p });
  // caixa em cima da tábua
  p = shaman.placeOn(objects, plats, "caixa", -5, -5);
  assert.deepEqual(p, { bottom: 0.2, top: 1.2, ridesBalloon: null });
  // caixa longe de tudo começa no chão
  p = shaman.placeOn(objects, plats, "caixa", 5, 5);
  assert.deepEqual(p, { bottom: 0, top: 1.0, ridesBalloon: null });
});

test("empilhar: tábua apoia na ponta (a tábua tem 3 de comprimento)", () => {
  const objects = [{ id: 1, item: "tabua", x: 0, z: 0, bottom: 0, top: 0.2 }];
  // caixa perto da ponta da tábua (x = 1,4, dentro dos 3,0 de comprimento)
  const p = shaman.placeOn(objects, [], "caixa", 1.4, 0);
  assert.deepEqual(p, { bottom: 0.2, top: 1.2, ridesBalloon: null });
  // caixa fora da tábua (x = 2,0, além da ponta + folga) cai no chão
  const q = shaman.placeOn(objects, [], "caixa", 2.0, 0);
  assert.deepEqual(q, { bottom: 0, top: 1.0, ridesBalloon: null });
});

test("empilhar: caixa apoia numa plataforma do mapa (platô da Toca no Alto)", () => {
  const plats = [{ x: 0, z: -7.5, w: 3.4, d: 3.4, top: 3.2 }];
  const p = shaman.placeOn([], plats, "caixa", 0, -7.5);
  assert.deepEqual(p, { bottom: 3.2, top: 4.2, ridesBalloon: null });
  // fora do platô, no chão
  const q = shaman.placeOn([], plats, "caixa", 5, 5);
  assert.deepEqual(q, { bottom: 0, top: 1.0, ridesBalloon: null });
});

test("apoio sumiu: a peça de cima DESCE até o apoio que sobrou (não flutua)", () => {
  const objects = [
    { id: 1, item: "caixa", x: 1, z: 1, bottom: 0, top: 1.0 },
    { id: 2, item: "caixa", x: 1, z: 1, bottom: 1.0, top: 2.0 },
    { id: 3, item: "tabua", x: 1, z: 1, bottom: 2.0, top: 2.2 },
  ];
  // a caixa de baixo expirou: a pilha inteira desce um nível
  const rest = objects.slice(1);
  const changed = shaman.recomputeTops(rest, []);
  assert.equal(changed, true);
  assert.deepEqual({ bottom: rest[0].bottom, top: rest[0].top }, { bottom: 0, top: 1.0 });
  // (v17) A tábua sem prego não teleporta: ela CAI do lugar onde está
  // (bottom 2) até o apoio que sobrou (restBottom 1) — a queda recomeça
  // (placedAt é agora) e a simulação chega em 1.
  assert.strictEqual(rest[1].restBottom, 1.0);
  assert.strictEqual(rest[1].bottom, 2.0);
  const tLand = P.plankFallTime(rest[1].bottom, rest[1].restBottom);
  assert.ok(Math.abs(P.plankFallY(rest[1].bottom, rest[1].restBottom, tLand) - 1.0) < 0.001);
  // nada mudou se nada expirou
  assert.equal(shaman.recomputeTops(rest, []), false);
});

test("colisão sólida: o coelho não atravessa caixa nem tábua, mas sobe em cima", () => {
  const boxes = [
    { x: 0, z: 0, w: 1, d: 1, bottom: 0, top: 1.0 }, // caixa no chão
    { x: 3, z: 0, w: 3, d: 0.8, bottom: 1.0, top: 1.2 }, // tábua sobre caixa
  ];
  // andando no chão contra a caixa: bloqueia
  assert.equal(P.hitsSolidBox(boxes, 0.6, 0, 0.35, 0, 0.9), true);
  // pulando por cima (pés acima do topo): passa
  assert.equal(P.hitsSolidBox(boxes, 0.6, 0, 0.35, 1.05, 0.9), false);
  // parado EM CIMA da caixa: não bloqueia (senão o coelho travava nela)
  assert.equal(P.hitsSolidBox(boxes, 0, 0, 0.35, 1.0, 0.9), false);
  // no chão, ao lado da caixa (fora do vão): não bloqueia
  assert.equal(P.hitsSolidBox(boxes, 2, 0, 0.35, 0, 0.9), false);
  // em cima da caixa (y=1,0), andando contra a tábua empilhada (1,0–1,2): bloqueia
  assert.equal(P.hitsSolidBox(boxes, 2.0, 0, 0.35, 1.0, 0.9), true);
  // pulando da caixa para cima da tábua (pés acima de 1,2): passa
  assert.equal(P.hitsSolidBox(boxes, 2.0, 0, 0.35, 1.25, 0.9), false);
  // plataforma do mapa: pedra de 0,2 no chão bloqueia quem anda, não quem pula
  const stones = [{ x: 0, z: 0, w: 1.4, d: 1.4, bottom: 0, top: 0.2 }];
  assert.equal(P.hitsSolidBox(stones, 0.9, 0, 0.35, 0, 0.9), true);
  assert.equal(P.hitsSolidBox(stones, 0.9, 0, 0.35, 0.25, 0.9), false);
});

test("pulo na caixa: subindo reto ao lado da peça, os pés passam do topo e o coelho anda por cima", () => {
  // Achado no teste de navegador (v6): pulando na diagonal contra a caixa,
  // o coelho deslizava para o lado enquanto subia e passava reto pela
  // beirada sem nunca pousar em cima. O cliente agora cancela o movimento
  // lateral por inteiro no ar quando bate na peça — ele sobe reto ao lado
  // dela e só anda quando os pés já estão acima do topo. A física que
  // sustenta isso: com os pés abaixo do topo o lado bloqueia; com os pés
  // acima, o caminho por cima está livre.
  const box = [{ x: 2, z: 7, w: 1, d: 1, bottom: 0, top: 1.0 }];
  // no chão, encostado na face sul, tentando andar para o norte: bloqueia
  assert.equal(P.hitsSolidBox(box, 2, 7.72, 0.35, 0, 0.9), true);
  // subindo (pés a 0,4, depois 0,75): ainda bloqueia — não entra na peça
  assert.equal(P.hitsSolidBox(box, 2, 7.72, 0.35, 0.4, 0.9), true);
  assert.equal(P.hitsSolidBox(box, 2, 7.72, 0.35, 0.75, 0.9), true);
  // pés acima do topo (1,05): o lado libera e o coelho anda por cima
  assert.equal(P.hitsSolidBox(box, 2, 7.72, 0.35, 1.05, 0.9), false);
  assert.equal(P.hitsSolidBox(box, 2.23, 7.37, 0.35, 1.5, 0.9), false);
  // pousando: o topo da caixa segura o coelho (landingTop)
  assert.equal(P.landingTop([{ x: 2, z: 7, w: 1, d: 1, top: 1.0 }], 2.23, 7.37, 1.1, 0.95), 1.0);
});

test("solidBlocked: de fora bloqueia entrar, de dentro deixa sair (não gruda na lateral)", () => {
  // Plataforma do mapa 3 (0,2) 2x2 topo 1,0. O coelho anda para fora da
  // beirada norte dela e cai em (0, 0,9) — dentro da margem lateral
  // (a face fica em z=1,0 e a margem vai até z=0,65). Sem a saída, o passo
  // para o norte caía exato na borda da margem e ele ficava grudado ali.
  const platform = [{ x: 0, z: 2, w: 2, d: 2, bottom: 0, top: 1.0 }];
  // andando no chão contra a plataforma, de fora (entra na margem): bloqueia
  assert.equal(P.solidBlocked(platform, 0, 4, 0, 3.2, 0.35, 0, 0.9), true);
  // colado na lateral (0, 0,9), andando para o norte (para fora): livre
  assert.equal(P.solidBlocked(platform, 0, 0.9, 0, 0.65, 0.35, 0, 0.9), false);
  // colado na lateral, andando para o sul (para dentro): bloqueia
  assert.equal(P.solidBlocked(platform, 0, 0.9, 0, 1.15, 0.35, 0, 0.9), true);
  // colado na lateral, andando para o lado (deslizando na face): livre
  assert.equal(P.solidBlocked(platform, 0, 0.9, 0.25, 0.9, 0.35, 0, 0.9), false);
  // pulando por cima (pés acima do topo): livre, como no hitsSolidBox
  assert.equal(P.solidBlocked(platform, 0, 4, 0, 3.2, 0.35, 1.05, 0.9), false);
  // parado em cima da plataforma: livre
  assert.equal(P.solidBlocked(platform, 0, 2, 0.25, 2, 0.35, 1.0, 0.9), false);
  // caixa do xamã: de fora bloqueia entrar, de dentro deixa sair
  const box = [{ x: 2, z: 7, w: 1, d: 1, bottom: 0, top: 1.0 }];
  assert.equal(P.solidBlocked(box, 2, 8.2, 2, 7.7, 0.35, 0, 0.9), true);
  assert.equal(P.solidBlocked(box, 2, 7.7, 2, 8.2, 0.35, 0, 0.9), false);
});
