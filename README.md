# 🐰 Toca do Coelho

Jogo 3D multiplayer: coelhos pegam cenouras e entram na toca. 5 mapas, xamã que ajuda os outros, personalização do coelho com itens comprados com cenouras. Nada de dinheiro de verdade.

## Rodar no computador

```bash
npm install
npm start
# abrir http://localhost:3000
```

Só precisa do Node 18+. Não precisa de banco de dados: entra como convidado, só com um apelido.

## Como jogar

| Tecla | Ação |
|---|---|
| WASD / setas | Andar |
| ESPAÇO | Pular |
| ESPAÇO segurado (com asas) | Voar — sobe até 2,5 de altura |
| 1, 2, 3, 4 (xamã) | Escolher tábua, caixa, balão ou trampolim |
| Clique no chão (xamã) | Colocar o item escolhido |

- **Cenoura = 1 ponto** para quem pegou.
- **Primeiro a entrar na toca = +2 pontos de bônus.** Quem entra depois conta na ordem de chegada (2º, 3º... até 10º), mas sem o bônus.
- **Vence quem tiver mais pontos no final dos 5 mapas.** O placar mostra pontos, média de pontos por mapa, chegadas e cenouras — com o líder em destaque.
- **Sala: no máximo 10 jogadores.**

## Os 5 mapas

O fundo de cada mapa é fixo (não rola) — só os coelhos se movem. A toca fica numa posição diferente em cada mapa.

| Mapa | Nome | Toca | Como passar |
|---|---|---|---|
| 1 | Mar de Lava | (-7, -7) no chão | Pule de pedra em pedra sobre a lava (ou peça uma tábua ao xamã). Quem toca na lava se queima: perde a cenoura e volta ao início. |
| 2 | Ilhas no Céu | (8, -8) no alto (alt. 2) | Pule de plataforma em plataforma; cuidado com os buracos. Dá para chegar pulando, com caixa do xamã ou voando com asas. |
| 3 | Lua Leve | (-8, 0) no chão | Gravidade leve: pulos gigantes. Dá para fazer sozinho, sem xamã. |
| 4 | Toca no Alto | (0, -7.5) no alto (alt. 3) | Dá para andar e pegar cenouras, mas a toca só é alcançável com a ajuda do xamã (2 caixas empilhadas ou balão). Pulo e asas não alcançam. |
| 5 | Labirinto Verde | (-8, 8) no chão | Ache o caminho pelos corredores até a cenoura e a toca. |

Prévias dos mapas (vistas de cima, desenhadas a partir dos dados reais do jogo): `previews/mapa-1-mar-de-lava.png` … `previews/mapa-5-labirinto-verde.png`. Para gerar de novo: `node -e "require('fs').writeFileSync('scripts/maps.json', JSON.stringify(require('./server/maps.js').MAPS))" && python3 scripts/render-maps.py`.

## Xamã

- Um coelho com poderes de ajudar os outros: invoca objetos no mapa.
- **Quem vira xamã:** o campeão do mapa anterior vira o xamã do próximo mapa. No mapa 1, o xamã é o primeiro jogador que entrou.
- O xamã usa uma faixa dourada com pena, para todo mundo reconhecer.
- **Itens do xamã** (só durante a rodada em que é xamã; no máximo 10 por mapa; somem depois de 30 s, balão 20 s):
  - **Tábua (1):** ponte sobre a lava ou plataforma para andar.
  - **Caixa (2):** degrau para subir — empilhe 2 para chegar bem alto.
  - **Balão (3):** plataforma flutuante que sobe e desce.
  - **Trampolim (4):** impulsiona o coelho para bem alto.

## Personalização do coelho

Tudo pago **só com cenouras** (a moeda do jogo, ganha jogando). Nada de dinheiro de verdade. A aparência escolhida aparece no coelho dentro do jogo (o seu e o dos outros jogadores).

| Categoria | Opções e preços (cenouras) |
|---|---|
| Cor do pelo | Branco (grátis), Marrom (grátis), Cinza (2), Caramelo (2), Preto (3), Rosa (4), Dourado (6) |
| Cabelo | Sem cabelo (grátis), Topete (2), Franja (2), Moicano (3), Cabelo comprido (3), Trancinhas (4) |
| Cor dos olhos | Castanho (grátis), Azul (2), Verde (2), Âmbar (3), Violeta (3) |
| Orelhas | Compridas (grátis), Caídas (2), Curtinhas (2), Uma dobrada (3) |
| Chapéu | Sem chapéu (grátis), Festa (2), Palha (3), Boné Vermelho (4), Cartola (5), Coroa Dourada (10) |
| Roupinha | Sem roupinha (grátis), Camiseta Azul (3), Vestido Rosa (4), Casaco Verde (5), Fantasia de Super-Coelho (8) |
| Asas | Sem asas (grátis), Brancas (6), Borboleta (8) — **com asas, segure ESPAÇO para voar** |

Comprar gasta cenouras, mas **não diminui os pontos do ranking**. Os itens comprados ficam salvos no navegador do jogador.

## Cadastro e login (conta)

- **Criar conta / Entrar:** só apelido + senha (jogo de criança — sem e-mail).
- A senha é guardada **só com hash (bcrypt)** — nunca em texto puro.
- Com conta, **cenouras, itens comprados e aparência ficam guardados no banco** e voltam quando o jogador entra de novo — a compra nunca mais se perde ao recarregar.
- Sem conta, joga como **convidado** (tudo salvo só no navegador, como antes).
- O banco é o **MongoDB Atlas** da dona do jogo (cluster Cluster0, gratuito), ligado pela variável `MONGODB_URI` (no `.env` ou no Render). **Sem `MONGODB_URI` o jogo continua funcionando como convidado** — os botões de conta somem da tela inicial.
- No celular, apelido, senha e botões ficam visíveis sem rolar.

## Testes

```bash
npm test   # 29 testes: regras, mapas, física, cadastro e integração com o servidor
```

O teste de navegador de verdade (criar conta, comprar, recarregar, entrar de novo) está em `teste-jogo/play-accounts.js`.

## Para colocar na web (falta fazer)

1. **Criar o repositório no GitHub** (o conector não cria repositórios — criar na web): `toca-do-coelho`. Subir tudo **menos `node_modules/`**.
2. **Criar o serviço no Render** (grátis, como o da Zaza): Web Service, Node, `npm install` + `npm start`. O servidor serve a página e o jogo no mesmo endereço, então não precisa de mais nada.
3. **Ligar o banco no deploy:** nas variáveis de ambiente do Render, colocar `MONGODB_URI` com a string de conexão do Atlas (vai direto no Render — **nunca no chat nem no código**). No Atlas, em **Network Access, liberar o acesso (0.0.0.0/0)**, senão o servidor do Render não consegue conectar.
4. Testar jogando de verdade no navegador (andar, pular, pegar cenoura, entrar na toca, voar com asas, xamã colocando itens) — ainda não foi feito em navegador de verdade.

## Futuro (não implementado)

- Placar histórico entre partidas (também depende do banco).
