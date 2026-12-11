// Loja: a prévia do coelho tem que ficar FIXA no topo enquanto a lista
// de itens rola para baixo (regra da dona do jogo, 2026-12-10).
// O cabeçalho da loja (#shopHead) é sticky dentro do painel rolável
// (#shop) e tem fundo opaco — sem isso, a prévia some ao rolar.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'client', 'style.css'), 'utf8');

test('loja: prévia do coelho está dentro do cabeçalho fixo #shopHead', () => {
  assert.ok(html.includes('<div id="shopHead">'), 'falta o <div id="shopHead"> na loja');
  // #shopHead não tem <div> aninhado: o conteúdo até o primeiro </div>
  // é o cabeçalho inteiro — a prévia tem que estar nele, e a lista não.
  const head = html.split('id="shopHead"')[1].split('</div>')[0];
  assert.ok(head.includes('id="shopPreview"'), 'a prévia (#shopPreview) tem que estar dentro de #shopHead');
  assert.ok(!head.includes('id="shopItems"'), 'a lista (#shopItems) NÃO pode estar dentro de #shopHead — ela é o que rola');
  assert.ok(head.includes('id="tryLabel"'), 'o rótulo da prova tem que ficar junto da prévia');
});

test('loja: #shopHead é sticky com fundo opaco', () => {
  const rule = css.match(/#shopHead\s*\{[^}]*\}/);
  assert.ok(rule, 'falta a regra #shopHead no style.css');
  assert.match(rule[0], /position:\s*sticky/, '#shopHead tem que ser position: sticky');
  // top negativo = o padding do painel: o cabeçalho gruda na borda do
  // painel e cobre a faixa do padding, senão uma linha cortada aparece
  // por cima do título ao rolar
  assert.match(rule[0], /top:\s*-14px/, '#shopHead tem que grudar na borda do painel (top: -14px, o padding)');
  assert.match(rule[0], /margin:\s*-14px -14px 0/, '#shopHead tem que cobrir a largura toda do painel (margens negativas)');
  assert.match(rule[0], /background:\s*#fff/, '#shopHead tem que ter fundo branco opaco, senão os itens aparecem através');
});

test('loja: o painel continua rolável e o Sair continua fixo no rodapé', () => {
  // #shop aparece em duas regras (base + celular): basta uma ter overflow.
  const shopRules = [...css.matchAll(/#shop\s*\{[^}]*\}/g)].map((m) => m[0]);
  assert.ok(shopRules.length > 0, 'falta a regra #shop no style.css');
  assert.ok(shopRules.some((r) => /overflow-y:\s*auto/.test(r)), '#shop tem que continuar com overflow-y: auto');
  const close = css.match(/#btnCloseShop\s*\{[^}]*\}/);
  assert.ok(close && /position:\s*sticky/.test(close[0]), '#btnCloseShop (Sair) tem que continuar sticky no rodapé');
});
