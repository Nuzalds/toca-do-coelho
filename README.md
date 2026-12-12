# 🐰 Toca do Coelho

Jogo 3D multiplayer: coelhos pegam cenouras e entram na toca. 4 mapas, xamã que ajuda os outros, personalização do coelho com itens comprados com cenouras. Nada de dinheiro de verdade.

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
- **Cenouras fixas, em lugar difícil, e cada jogador pega a sua:** cada mapa tem um número fixo de cenouras — mapa 1 = 1, mapa 2 = 2, mapa 3 = 3, mapa 4 = 4 — cada uma num ponto fixo de difícil acesso (em cima de pedra alta, do outro lado da lava, no fim de um corredor do labirinto, no platô). Nada de cenoura aleatória. Quando um coelho pega uma cenoura, ela só some para ele: os outros ainda podem pegar a MESMA cenoura, cada um ganha o seu ponto. Para entrar na toca é preciso ter pego pelo menos 1 cenoura naquele mapa.
- **Primeiro a entrar na toca = +2 pontos de bônus.** Quem entra depois conta na ordem de chegada (2º, 3º... até 10º), mas sem o bônus.
- **Vence quem tiver mais pontos no final dos 4 mapas.** O placar mostra pontos, média de pontos por mapa, chegadas e cenouras — com o líder em destaque.
- **Sala: no máximo 10 jogadores.**

## Os 4 mapas

A câmera SEGUE o coelho (o mapa anda junto com ele) — no celular, a câmera afasta um pouco para caber mais mapa na tela. A toca fica numa posição diferente em cada mapa e é uma entrada EM PÉ (monte de terra com porta em arco e uma cenourinha no topo), virada para onde os coelhos nascem. Cada mapa tem textura própria no chão, cerca de madeira ao redor e decoração do tema (flores, árvores, nuvens, pedras).

## Novidades da v8 — roupas refeitas, lacinhos, óculos e auréola de anjo

- **Roupas refeitas:** as roupas antigas quase não apareciam (ficavam escondidas dentro do corpo do coelho) — agora todas têm detalhe próprio e ficam por cima do corpo: **Camiseta Azul** com listra branca e bolsinho, **Vestido de Festa** (o antigo "Vestido Rosa", mesmo preço) com saia rodada, cintura dourada e lacinho no peito, **Casaco Verde** com gola creme e 3 botões, **Fantasia de Super-Coelho** com emblema dourado no peito e capa. Nada saiu da loja: quem já tinha comprado uma roupa continua com ela. Novas: **Pijama Azul** (5, com estrelinhas) e **Fantasia de Abelha** (6, listras pretas e anteninhas).
- **Lacinhos (chapéu):** Lacinho Rosa (2), Lacinho Azul (3) e Lacinho Vermelho (3) — no topo da cabeça, ao lado da orelha.
- **Óculos (categoria nova):** Óculos Redondos (3), Óculos de Sol (4, com lente escura) e Óculos de Coração (5, rosa) — vestem sobre os olhos, sem mudar a cor deles.
- **Auréola de Anjo (chapéu):** anel dourado brilhante flutuando sobre a cabeça (5) — não tapa o rosto.
- **Conta antiga:** quem já tinha conta continua com tudo — a categoria nova de óculos chega com o "Sem óculos" grátis, e as roupas antigas continuam valendo.

## Novidades da v7 — trampolim empilhável, mapa de 2 min, lounge com chat, telão e emotes

- **Mapa dura 2 minutos:** era 60 s por mapa, agora são 120 s. A regra de terminar 15 s depois do primeiro entrar na toca continua.
- **Trampolim empilhável:** o trampolim pode ir EM CIMA de caixa ou tábua — e continua impulsionando a partir da altura onde foi colocado, então a construção cresce mais alto (o impulso é o mesmo, vy=11, mas sai de 1,3 em cima da caixa em vez de 0,3 no chão — 1 m mais alto). Se o apoio de baixo sumir, o trampolim desce junto, igual às outras peças.
- **Fim da partida — vencedor + lounge:** quando o último mapa (4º) acaba, aparece o vencedor da partida (quem fez mais pontos, com o placar final) e TODOS os jogadores vão para um lounge de espera — uma salinha nova, visual de descanso, com os coelhos reunidos num tapete, 4 sofás e um telão na parede. Depois de 60 s no lounge (contagem visível), começa uma nova partida — ou antes, quando todos clicarem em "✅ Pronto!". O placar zera na nova partida, mas as cenouras (moeda da loja), os itens e a aparência ficam com cada um. No lounge ninguém é xamã (o menu do xamã some).
- **Chat no lounge:** no lounge, um chat onde os jogadores conversam (mensagens por WebSocket, com o apelido de cada um). O chat é só do lounge — no meio da partida não tem chat. No máximo 200 letras por mensagem; quem digita não anda o coelho (as teclas viram texto, não comando do jogo).
- **Telão de música no lounge:** um telão onde qualquer jogador cola um link do YouTube e o vídeo toca para todo mundo (aceita youtube.com/watch?v=, youtu.be, /embed/, /shorts/ e music.youtube.com). Link inválido: avisa e não quebra nada. Se o navegador bloquear o play automático, o próprio player do YouTube mostra o botão de play no vídeo. Dá para parar o vídeo ("Parar", para todo mundo) ou fechar o telão só para si (✕).
- **Emotes dos coelhos:** no lounge E no jogo, o botão 😀 no HUD abre a barra de emotes: 💃 Dançar (o coelho gira dançando), 🎤 Cantar (o coelho balança cantando, com uma notinha ♪ em cima da cabeça) e 6 emoticons — ❤️ 😂 😮 👏 🎉 😴 — que aparecem em cima da cabeça do coelho por 4 segundos. Os outros jogadores veem os emotes uns dos outros.

## Novidades da v6 — só 4 mapas, peças sólidas, layout do celular e música

- **Só 4 mapas:** a Lua Leve saiu (sem graça). Agora são: 1 Mar de Lava, 2 Ilhas no Céu (espinhos + um caminho só), 3 Toca no Alto e 4 Labirinto Verde. O placar mostra a média sobre 4 mapas.
- **O coelho não é fantasma:** caixa, tábua, plataforma do mapa e trampolim são SÓLIDOS — o coelho não passa por dentro. Ele sobe em cima das peças (pulando) e o xamã empilha de verdade: caixa em cima de tábua, tábua em cima de caixa, caixa em cima de caixa — uma peça fica apoiada sobre a outra, formando escada. Se a peça de baixo sumir (tempo acabou), a de cima desce até o apoio que sobrou, sem ficar flutuando.
- **Paredes SÓLIDAS, sem exceção:** o coelho não atravessa parede de jeito nenhum — nem andando, nem pulando, nem por degrau de caixa empilhada, nem voando. Vale para a cerca de madeira da borda da arena (o coelho não sai do mapa) e para as paredes do labirinto (o coelho anda pelos corredores, não corta caminho por dentro da parede) — inclusive nos cantos e junções, onde ele poderia "escorregar" para dentro. A única forma de passar por uma parede é contornar por onde o mapa permite (corredor, porta, volta). As pedras do mapa 1 continuam podendo ser puladas por cima (não são parede), e as plataformas continuam subíveis.
- **Cenouras fixas e por jogador:** cada mapa tem 1, 2, 3 ou 4 cenouras fixas em lugares difíceis (mapa 1: 1 cenoura do outro lado da lava; mapa 2: 2 nas ilhas 4 e 5; mapa 3: 2 no chão e 1 na pedrinha do meio; mapa 4: 4, uma em cada canto do labirinto). Cada jogador pode pegar cada cenoura — a mesma cenoura vale para todos, e só some para quem já pegou. Para entrar na toca é preciso ter pego pelo menos 1 cenoura no mapa. Cenoura continua valendo 1 ponto e o primeiro na toca +2.
- **No celular:** o menu do xamã foi para embaixo à direita (onde estava o PULAR) e o botão PULAR ficou menor e mais perto do D-pad. No computador nada muda.
- **Música de fundo:** "Monkeys Spinning Monkeys", de Kevin MacLeod (incompetech.com, CC BY 3.0) — toca em loop depois de entrar no jogo, volume baixo/médio. O botão 🔊/🔇 no HUD liga e desliga o som (a escolha fica guardada). O crédito aparece na tela inicial e aqui embaixo. O MP3 não vai para o repositório (só aceita texto): o jogo carrega do endereço externo; se não carregar, o jogo segue normal, sem música e sem erro.

## Novidades da v5 — mapa 2 refeito: espinhos em tudo e um caminho só

- **Espinhos em todo o mapa 2:** o chão inteiro é coberto de espinhos pontudos (verdes escuros, bem diferentes da lava laranja do mapa 1) — só o nascimento é seguro. **Encostar no espinho faz o mesmo que a lava: perde a cenoura que estiver carregando e volta ao início.**
- **Só UM caminho para pular:** as plataformas formam uma única cadeia em zigue-zague do nascimento até a toca — 6 ilhas de 2,0 × 2,0, subindo 0,4 → 1,2 → 1,8 → 2,4 → 2,4 → 2,4. Não há rota alternativa nem atalho: nenhum pulo alcança uma ilha que não seja a próxima da cadeia (o vão entre as bordas é maior que o alcance de um pulo). As 2 cenouras ficam nas ilhas do caminho (4ª e 5ª ilha) e a toca fica na última ilha.
- O xamã continua podendo ajudar (regra global), e dá para voar com asas — mas a rota de plataformas é uma só. Os outros 4 mapas não mudaram.

## Novidades da v4 — mapas mais difíceis e 3D mais realista

- **Dificuldade progressiva:** o mapa 1 é o mais fácil e o 4 o mais difícil. Todos os mapas continuam possíveis de completar (cenouras + toca), com a ajuda do xamã onde a regra já exige.
- **3D mais realista:** luz do sol e sombras (o coelho, as árvores e as pedras projetam sombra no chão), luz diferente em cada mapa (o Mar de Lava é quente e alaranjado), texturas de madeira, pedra e terra desenhadas no jogo, pedras com faces (não mais bolas lisas) e árvores com frutinhas.
- **Plano de fundo ilustrado por mapa:** um cenário desenhado fixo atrás da área de jogo — céu com vulcões no Mar de Lava, nuvens e ilhas flutuantes nas Ilhas, penhasco com pinheiros na Toca no Alto e floresta no Labirinto. O fundo fica PARADO, só os coelhos se movem.
- **Caixas do xamã empilham de verdade:** uma caixa colocada em cima de outra sobe 1,0 — é assim que se constrói a escada até a toca do mapa 3 (2 caixas + pulo = 3,45, alcança o platô de 3,2).

| Mapa | Nome | Toca | Como passar |
|---|---|---|---|
| 1 | Mar de Lava | (-7, -7) no chão | Lago de lava bem mais largo (11) com 5 pedras pequenas em diagonal a 45° — pule de pedra em pedra (ou peça uma tábua ao xamã). Quem toca na lava se queima: perde a cenourinha das costas e volta ao início (as cenouras já pegas continuam valendo). A única cenoura fica do outro lado da lava (7, -6). |
| 2 | Ilhas no Céu | (6,5, -7) no alto (alt. 2,4) | **v5: espinhos em tudo e um caminho só.** Chão todo de espinhos — encostar espeta: perde a cenourinha das costas e volta ao início (igual à lava; as cenouras já pegas continuam valendo). 6 ilhas de 2,0 em cadeia única subindo 0,4 → 1,2 → 1,8 → 2,4, com as 2 cenouras no caminho (4ª e 5ª ilha) e a toca na última ilha. Sem atalho: só a próxima ilha da cadeia é alcançável num pulo. |
| 3 | Toca no Alto | (0, -7,5) no alto (alt. 3,2) | Platô mais alto e mais estreito. A toca só é alcançável com a ajuda do xamã: 2 caixas empilhadas + pulo, ou balão + pulo. Pulo e asas não alcançam. As 3 cenouras: 2 no chão (lados oeste e leste) e 1 na pedrinha do meio. |
| 4 | Labirinto Verde | (-8, 8) no chão | Labirinto maior, com mais paredes, 4 becos sem saída e caminho bem mais longo (60 unidades do início até a toca, passando pelas 4 cenouras — uma em cada canto). As paredes são sólidas: o coelho anda pelos corredores, não corta caminho por dentro da parede. |

Prévias dos mapas (vistas de cima, desenhadas a partir dos dados reais do jogo): `previews/mapa-1-mar-de-lava.png` … `previews/mapa-4-labirinto-verde.png`. Para gerar de novo: `node -e "require('fs').writeFileSync('scripts/maps.json', JSON.stringify(require('./server/maps.js').MAPS))" && python3 scripts/render-maps.py`.

## Xamã

- Um coelho com poderes de ajudar os outros: invoca objetos no mapa.
- **Quem vira xamã:** o campeão do mapa anterior vira o xamã do próximo mapa. No mapa 1, o xamã é o primeiro jogador que entrou.
- O xamã é fácil de reconhecer: fica **em pé, é maior que os outros coelhos (1,35x), usa chapéu de mago roxo com faixa dourada, carrega um cajado com bola dourada e tem um anel dourado no chão** (além da faixa dourada com pena).
- O menu do xamã fica no **canto superior direito**, recolhível (botão Recolher/Abrir), e some enquanto a loja está aberta — nunca tapa o meio da tela.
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
| Chapéu | Sem chapéu (grátis), Festa (2), Palha (3), Boné Vermelho (4), Cartola (5), Coroa Dourada (10), Lacinho Rosa (2), Lacinho Azul (3), Lacinho Vermelho (3), Auréola de Anjo (5) |
| Roupinha | Sem roupinha (grátis), Camiseta Azul (3), Vestido de Festa (4), Casaco Verde (5), Fantasia de Super-Coelho (8), Pijama Azul (5), Fantasia de Abelha (6) |
| Óculos | Sem óculos (grátis), Redondos (3), De Sol (4), De Coração (5) |
| Asas | Sem asas (grátis), Brancas (6), Borboleta (8) — **com asas, segure ESPAÇO para voar** |

Comprar gasta cenouras, mas **não diminui os pontos do ranking**. Os itens comprados ficam salvos no navegador do jogador.

**Provador da loja:** antes de comprar, o botão **Provar** mostra o coelho vestindo o item na prévia 3D da loja — sem gastar nada. **Comprar** gasta as cenouras (ou **Vestir**, se o item já for seu). **Sair** fecha a loja. A prova acaba quando o item é comprado/vestido ou quando a loja fecha.

## Cadastro e login (conta)

- **Criar conta / Entrar:** só apelido + senha (jogo de criança — sem e-mail).
- A senha é guardada **só com hash (bcrypt)** — nunca em texto puro.
- Com conta, **cenouras, itens comprados e aparência ficam guardados no banco** e voltam quando o jogador entra de novo — a compra nunca mais se perde ao recarregar.
- Sem conta, joga como **convidado** (tudo salvo só no navegador, como antes).
- O banco é o **MongoDB Atlas** da dona do jogo (cluster Cluster0, gratuito), ligado pela variável `MONGODB_URI` (no `.env` ou no Render). **Sem `MONGODB_URI` o jogo continua funcionando como convidado** — os botões de conta somem da tela inicial.
- No celular, apelido, senha e botões ficam visíveis sem rolar.

## Testes

```bash
npm test   # testes: regras, mapas, física, peças do xamã, cadastro e integração com o servidor (63 testes, incluindo os 11 da v7: trampolim empilhável, mapa de 2 min, lounge, chat, telão e emotes)
```

O teste de navegador de verdade da v7 está em `teste-jogo/play-v7.js` (31 checks: trampolim empilhado impulsiona 1 m mais alto, mapa de 2 min, lounge com vencedor/placar, chat entre 2 jogadores, telão do YouTube, dança/canto/emoticon visíveis para o outro jogador, próxima partida pelo "Pronto!", e o layout do lounge no celular 390×844). O teste da v6 está em `teste-jogo/play-v6.js`; os anteriores, em `teste-jogo/play-v3.js` (27 checks), `play-verify-cadastro.js` (cadastro) e `play2.js` (partida completa).

## Na web (já no ar)

- Repositório: https://github.com/nuzalds/toca-do-coelho (branch main).
- Serviço no Render (Free, Oregon): https://toca-do-coelho-3cry.onrender.com — com `MONGODB_URI` nas variáveis de ambiente (Atlas Cluster0, usuário `toca-do-coelho`, rede 0.0.0.0/0 liberada).
- **Depois de mudar o código, é preciso subir de novo para o GitHub e o Render atualizar o deploy** (o Render pode demorar ~1 min para acordar, porque o plano gratuito dorme sem uso).

## Música

Música de fundo: **Monkeys Spinning Monkeys — Kevin MacLeod (incompetech.com) — CC BY 3.0**.

## Futuro (não implementado)

- Placar histórico entre partidas (também depende do banco).
