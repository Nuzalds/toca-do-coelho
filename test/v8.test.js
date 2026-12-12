// Loja v8: roupas refeitas, lacinhos, óculos e auréola de anjo.
// - Nada foi removido: quem já comprou continua com o item (o id é o
//   que vale; só o nome/visual do "Vestido Rosa" mudou para "Vestido
//   de Festa", com o mesmo id e preço).
// - Óculos é categoria NOVA: conta/save antigo chega sem ela — o jogo
//   completa com o grátis, sem quebrar a compra nem o save.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CATALOG, findItem, DEFAULT_APPEARANCE, freshOwned } = require('../shared/items');
const logic = require('../server/logic');

test('v8: o catálogo tem 8 categorias (óculos é a nova)', () => {
  assert.deepEqual(Object.keys(CATALOG), ['fur', 'hair', 'eyes', 'ears', 'hat', 'clothes', 'wings', 'glasses']);
});

test('v8: óculos — 4 opções, preços 3/4/5', () => {
  assert.deepEqual(CATALOG.glasses.map((i) => [i.id, i.price]), [
    ['nenhum', 0], ['redondos', 3], ['sol', 4], ['coracao', 5],
  ]);
  assert.equal(findItem('glasses', 'redondos').name, 'Óculos Redondos');
  assert.equal(findItem('glasses', 'sol').name, 'Óculos de Sol');
  assert.equal(findItem('glasses', 'coracao').name, 'Óculos de Coração');
});

test('v8: chapéus — 3 lacinhos (2/3/3) e a auréola (5)', () => {
  assert.deepEqual(
    ['laco-rosa', 'laco-azul', 'laco-vermelho', 'aureola'].map((id) => [id, findItem('hat', id).price]),
    [['laco-rosa', 2], ['laco-azul', 3], ['laco-vermelho', 3], ['aureola', 5]],
  );
  assert.equal(findItem('hat', 'laco-rosa').name, 'Lacinho Rosa');
  assert.equal(findItem('hat', 'aureola').name, 'Auréola de Anjo');
});

test('v8: roupas — nada saiu, vestido virou "Vestido de Festa", entraram pijama e abelha', () => {
  assert.deepEqual(CATALOG.clothes.map((i) => [i.id, i.name, i.price]), [
    ['nenhuma', 'Sem roupinha', 0],
    ['camiseta', 'Camiseta Azul', 3],
    ['vestido', 'Vestido de Festa', 4],
    ['casaco', 'Casaco Verde', 5],
    ['super', 'Fantasia de Super-Coelho', 8],
    ['pijama', 'Pijama Azul', 5],
    ['abelha', 'Fantasia de Abelha', 6],
  ]);
});

test('v8: aparência padrão e itens grátis incluem óculos', () => {
  assert.equal(DEFAULT_APPEARANCE.glasses, 'nenhum');
  const owned = freshOwned();
  assert.deepEqual(owned.glasses, ['nenhum']);
  // freshOwned devolve cópia nova: mexer numa não mexe na outra
  owned.glasses.push('sol');
  assert.deepEqual(freshOwned().glasses, ['nenhum']);
});

test('v8: dá para comprar CADA item novo (desconta certo e veste)', () => {
  const news = [
    ['hat', 'laco-rosa', 2], ['hat', 'laco-azul', 3], ['hat', 'laco-vermelho', 3], ['hat', 'aureola', 5],
    ['glasses', 'redondos', 3], ['glasses', 'sol', 4], ['glasses', 'coracao', 5],
    ['clothes', 'pijama', 5], ['clothes', 'abelha', 6],
  ];
  for (const [cat, id, price] of news) {
    const p = logic.createPlayer('V8');
    p.carrots = price;
    const r = logic.buyItem(p, cat, id);
    assert.equal(r.ok, true, `${cat}/${id}: ${r.reason}`);
    assert.equal(p.carrots, 0, `${cat}/${id} tem que descontar ${price}`);
    assert.equal(p.appearance[cat], id, `${cat}/${id} tem que vestir`);
    assert.ok(p.owned[cat].includes(id), `${cat}/${id} tem que ficar na lista de comprados`);
  }
});

test('v8: comprar item novo SEM cenouras suficientes falha sem gastar', () => {
  const p = logic.createPlayer('V8');
  p.carrots = 4;
  const r = logic.buyItem(p, 'hat', 'aureola');
  assert.equal(r.ok, false);
  assert.match(r.reason, /Faltam cenouras/);
  assert.equal(p.carrots, 4);
  assert.equal(p.appearance.hat, 'nenhum');
});

test('v8: jogador antigo sem "glasses" no owned compra óculos sem quebrar', () => {
  const p = logic.createPlayer('Antigo');
  delete p.owned.glasses; // conta/save de antes da v8
  p.carrots = 3;
  const r = logic.buyItem(p, 'glasses', 'redondos');
  assert.equal(r.ok, true, r.reason);
  assert.equal(p.carrots, 0);
  assert.equal(p.appearance.glasses, 'redondos');
  // e equipar um óculos já comprado também funciona
  p.appearance.glasses = 'nenhum';
  assert.equal(logic.equipItem(p, 'glasses', 'redondos').ok, true);
  assert.equal(p.appearance.glasses, 'redondos');
});

test('v8: o coelho desenha cada item novo (player.js tem o desenho)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'client', 'player.js'), 'utf8');
  // lacinhos, auréola, óculos de sol/coração, pijama e abelha aparecem
  // pelo id; os óculos redondos são o ramo padrão da armação (o código
  // só distingue "sol" e "coracao") — confere a armação genérica.
  for (const id of ['laco-rosa', 'laco-azul', 'laco-vermelho', 'aureola', 'sol', 'coracao', 'pijama', 'abelha']) {
    assert.ok(src.includes(`"${id}"`), `player.js não desenha ${id}`);
  }
  assert.ok(src.includes('appearance.glasses'), 'player.js tem que ler appearance.glasses');
  assert.ok(src.includes('TorusGeometry(0.062'), 'player.js tem que desenhar a armação dos óculos');
});

test('v8: a loja mostra a categoria Óculos (nome no CATEGORY_NAMES)', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
  assert.ok(html.includes('glasses: "Óculos"'), 'falta glasses no CATEGORY_NAMES da loja');
  assert.ok(html.includes('freshOwned()'), 'a loja tem que completar o save antigo com freshOwned()');
});
