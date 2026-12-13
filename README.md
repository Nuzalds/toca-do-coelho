# 🐰 Toca do Coelho

Jogo 3D multiplayer: coelhos pegam cenouras e entram na toca. 4 mapas, xamã que ajuda os outros, personalização do coelho com itens comprados com cenouras. Nada de dinheiro de verdade.

## Rodar no computador

```bash
npm install
npm start
# abrir http://localhost:3000
```

Só precisa do Node 18+. Não precisa de banco de dados: entra como convidado, só com um apelido.

## Tecnologias

- **JavaScript** — a língua principal do jogo, no servidor e no navegador.
- **Node.js** — faz o servidor do jogo rodar.
- **Three.js** — o 3D: coelhos, mapas, toca e cenário.
- **HTML e CSS** — a tela inicial, os botões, o HUD e a loja.
- **WebSocket** — o multiplayer em tempo real (todo mundo joga junto).
- **MongoDB Atlas** — guarda as contas, as cenouras e os itens comprados.
- **GitHub** — guarda o código e as versões do jogo.
- **Render** — o servidor na nuvem onde o jogo fica no ar.

## Como jogar

| Tecla | Ação |
|---|---|
| WASD / setas | Andar — **duas teclas juntas andam na diagonal** (ex.: W+A) e o pulo vai na diagonal junto |
| Joystick (celular) | Arrastar o dedo no joystick anda em qualquer direção, inclusive na diagonal — o D-pad de 4 direções saiu; o botão PULAR fica do lado dele |
| ESPAÇO (andando) | Pular para frente, na direção em que está indo |
| ESPAÇO (parado) | Pular para cima, no lugar |
| ESPAÇO segurado (com asas) | Voar — sobe até 2,5 de altura |
| ESPAÇO (colado na parede) | Escalar a parede: SEGURAR o PULAR colado na parede sobe sem parar até 2,5 m (perto da parede, o coelho gruda nela para escalar; no gelo não escala) |
| PULAR embaixo do balão | Se prender na cordinha do balão e voar junto com ele subindo — PULAR de novo (ou andar para longe) solta |
| PULAR em cima do balão | Pousar na cesta e viajar com o balão subindo — PULAR pula para fora dele |
| 1, 2, 3, 4, 5, 6 (xamã) | Escolher tábua, caixa, balão, trampolim, tábua fina ou **mola** (tocar de novo desmarca) |
| N (xamã, com tábua) | Trocar o tipo de prego: 🔴 vermelho (fixa) → 🟡 amarelo (balança) → ⬜ sem prego (a tábua cai) — o botão no menu do xamã faz o mesmo |
| Rodinha do mouse / ▲▼ (xamã) | Levantar ou abaixar o fantasma da tábua ou da mola no ar (até 6 m acima do apoio) |
| Clique no chão (xamã) | Colocar o item escolhido (sem nada marcado, não coloca nada) |
| SEGURAR sobre um item (xamã) | Tirar o item colocado (segurar ~0,8 s; o item fica transparente enquanto segura) |
| 🚪 Sair do lounge | No lounge, volta para a tela inicial (sai da sala; os outros continuam jogando) |

- **Cenoura = 1 ponto** para quem pegou.
- **Cenouras fixas, em lugar difícil, e cada jogador pega a sua:** cada mapa tem um número fixo de cenouras — mapa 1 = 1, mapa 2 = 2, mapa 3 = 3, mapa 4 = 4 — cada uma num ponto fixo de difícil acesso (em cima de pedra alta, do outro lado da lava, no fim de um corredor do labirinto, no platô). Nada de cenoura aleatória. Quando um coelho pega uma cenoura, ela só some para ele: os outros ainda podem pegar a MESMA cenoura, cada um ganha o seu ponto. Para entrar na toca é preciso ter pego pelo menos 1 cenoura naquele mapa.
- **Primeiro a entrar na toca = +2 pontos de bônus.** Quem entra depois conta na ordem de chegada (2º, 3º... até 10º), mas sem o bônus.
- **Vence quem tiver mais pontos no final dos 7 mapas.** O placar mostra pontos, média de pontos por mapa, chegadas e cenouras — com o líder em destaque.
- **Sala: no máximo 10 jogadores.**

## Os 7 mapas

A câmera SEGUE o coelho (o mapa anda junto com ele) — no celular, a câmera afasta um pouco para caber mais mapa na tela, e com o celular virado na horizontal (paisagem) ela afasta mais para o mapa INTEIRO caber na tela. A toca fica numa posição diferente em cada mapa e é uma entrada EM PÉ (monte de terra com porta em arco e uma cenourinha no topo), virada para onde os coelhos nascem. Cada mapa tem textura própria no chão, cerca de madeira ao redor e decoração do tema (flores, árvores, nuvens, pedras).

## Novidades da v17 — joystick no celular, pulo na diagonal, balão com cordinha, sair do lounge, mola e tábuas com física de verdade

- **Mola (novo item do xamã, tecla 6):** o xamã coloca uma **mola** — uma espiral vermelha bem visível, diferente do trampolim — **no ar, na altura que ele quiser** (a rodinha do mouse ou os botões ▲▼ levantam o fantasma até 6 m acima do apoio; no chão também vale). Ela fica parada no ar até o fim do mapa, como os outros itens. **Quem encostar nela voa bem alto** — até ~6 m, bem mais alto que o trampolim (2,75 m) — e cai de volta normalmente, sem atravessar parede nem teto. O lançamento não relança o coelho sem parar: depois de voar, a mesma mola só lança de novo quando ele pousar. A mola conta no limite de 10 itens por mapa e sai segurando ~0,8 s sobre ela, como os outros itens. Som de \"boing\" sintetizado (sem arquivo, obedece o mudo).

- **Joystick virtual no celular (no lugar do D-pad):** o D-pad de 4 direções saiu — agora tem um **joystick**: é só arrastar o dedo nele para andar em **qualquer direção, inclusive na diagonal**. O botão do joystick acompanha o dedo e volta sozinho ao centro quando solta; pouco puxado = devagar, puxado até o fim = velocidade cheia. O botão **PULAR** continua separado, do lado do joystick — dá para andar com um dedo e pular com o outro ao mesmo tempo.
- **Pulo na diagonal:** com o joystick na diagonal + PULAR, o coelho pula na diagonal (a mesma distância do pulo para frente, 2,55 m). No computador, **duas teclas de direção juntas + ESPAÇO** pulam na diagonal também (ex.: W+A pula para o noroeste). O pulo para frente e o pulo para cima (v9) continuam iguais, e a escalada segurando o PULAR (v15/v16) não mudou.
- **Balão com cordinha:** o balão do xamã agora tem uma **cordinha visível** pendurada embaixo da cesta, com uma bolinha na ponta. **Aperte PULAR embaixo da cesta** para se prender na cordinha e **voar junto com o balão subindo** (até 6 m, como sempre) — o jogo avisa "Você se prendeu na cordinha do balão! Aperte PULAR para soltar". **PULAR de novo solta** (o coelho cai de onde está), e andar para longe da cordinha também solta. **Pular EM CIMA do balão** também leva o coelho junto para cima (ele viaja na cesta, e o PULAR pula para fora). Só o xamã coloca balões, como sempre; o balão continua subindo até 6 m e ficando até o fim do mapa.
- **Sair do lounge:** no lounge tem o botão **"🚪 Sair do lounge"** — clica e volta para a tela inicial (sai da sala); **os outros continuam jogando normalmente**. O botão só aparece no lounge, nunca no meio do jogo — e no meio do jogo o servidor recusa o "sair".
- **Celular virado (paisagem): o mapa inteiro cabe na tela:** com o celular na horizontal, a câmera afasta mais (fator 1,45) para os 4 cantos do mapa ficarem dentro da tela — o norte não fica atrás do HUD e o sul não fica atrás dos controles. O menu do xamã e o lounge rolam por dentro (nada passa da tela) e o joystick e o PULAR ficam juntos à esquerda, como no retrato.
- **Barra de emotes não cobre mais nada:** a barra de emotes agora desce para o **rodapé** quando abre (numa só fileira que rola para o lado) e os controles de toque somem enquanto ela está aberta — antes ela ficava no meio da tela e cobria o painel do lounge e o menu do xamã na parte de baixo do celular. Escolheu um emote, a barra fecha sozinha e os controles voltam. O aviso de início de mapa também desceu de 60 para 70 px no celular, para não cobrir 8 px do HUD.
- **Tábuas com física de verdade (como no Transformice — só a mecânica, sem nome, arte ou código dele):** a tábua **sem prego** colocada no ar agora **CAI com a gravidade, gira no ar e para no chão** (antes ela ficava flutuando parada) — e pode empurrar o coelho para o lado sem atravessar ele. **Prego vermelho 🔴** (o de sempre): prende a tábua no lugar — ela não se mexe nem gira; o prego vai no meio, ou na junta quando encosta em outra tábua. **Prego amarelo 🟡** (novo): prende a tábua num ponto só — ela **gira em volta desse ponto, como um pêndulo** (dá para fazer ponte que balança e gangorra; a amplitude depende da folga abaixo do prego — sem folga, quase não balança). O xamã escolhe o tipo de prego na hora de colocar: tecla **N** no computador ou o botão 🔴/🟡/⬜ no menu do xamã; a cor aparece no fantasma antes de confirmar. Vale para a tábua normal e para a tábua fina. Pregar tábua na outra continua funcionando (o prego vai na junta) e monta estruturas maiores. A tábua sem prego não pode ser solta em cima de uma parede (o servidor recusa — ela atravessaria a parede ao cair); com prego (vermelho ou amarelo) pode. A tábua caindo não sai da arena nem esmaga o coelho para fora do mapa. O trampolim em cima da tábua, a caixa e o balão continuam como estão. Para colocar a tábua no ar sem prego (e ver ela cair), levante o fantasma com a rodinha do mouse ou os botões ▲▼ — sem levantar, ela vai para o chão.

## Novidades da v16 — itens ficam até o fim do mapa, segurar para remover e escalada que gruda na parede

- **Itens do xamã ficam até o fim do mapa:** a tábua, a caixa, o balão e o trampolim não somem mais depois de 30 s (balão: 20 s) — ficam no mapa até o mapa acabar. O balão continua subindo até 6 m e fica lá em cima. O limite continua 10 itens por mapa.
- **Segurar para remover:** se o xamã quiser tirar um item que já colocou, é só **ficar segurando sobre ele (~0,8 s, com o mouse ou com o dedo)** — o item fica transparente enquanto segura (o aviso) e some quando completa. Um toque rápido continua colocando como sempre — só o segurar remove. Só o xamã remove os itens dele. Se uma peça estava em cima da que saiu, ela desce até o apoio que sobrou (a tábua pregada continua fixa no alto, como sempre).
- **Escalada que gruda na parede:** segurar o PULAR colado na parede às vezes não subia até em cima — o coelho parava onde o último passo deixou ele (até 0,25 m da cerca) e a escalada nem engatava, só saía o pulo normal. Agora, segurando o PULAR perto da parede (até 0,5 m), o coelho **gruda na face da parede e escala liso até 2,5 m**. Um toque rápido continua sendo só o pulo normal, e a parede de gelo continua sem escalar.

## Novidades da v15 — girar a tábua 360°, escalada segurando o PULAR e gelo sem escalada

- **Girar a tábua (fina e normal) antes de colocar:** o xamã gira o fantasma da tábua 360° enquanto mira — tecla **R** gira para um lado e **Q** para o outro (segurar gira sem parar, 15° por aperto) no computador; no celular, o botão **↻** aparece na tela enquanto o fantasma estiver ativo. O fantasma mostra também a **sombra dele no chão** (um plano escuro do tamanho da tábua, que gira junto), para mirar onde a tábua vai cair antes de confirmar. A tábua colocada fica girada de verdade no jogo: sólida, dá para andar em cima dela e empilhar, na diagonal ou na vertical.
- **Escalada segurando o PULAR:** o jeito antigo de apertar PULAR várias vezes colado na parede não funcionava bem — agora é só **segurar o PULAR apertado (ESPAÇO no computador, botão PULAR no celular) colado numa parede** e o coelho vai escalando sem parar até 2,5 m de altura (lá em cima, fica pendurado enquanto segurar). Soltou o botão, para de subir e cai/escorrega de volta. Não precisa apertar direção nenhuma — basta estar colado na parede. A parede continua sólida (não atravessa) e não dá para sair da arena. O teto de 2,5 m é o mesmo de antes: escalando a cerca do vão atrás do platô do mapa 3, o coelho não alcança o topo, então a toca continua só com a ajuda do xamã (ou balão), como manda a regra do mapa 3.
- **Parede de gelo NÃO escala:** no Lago Congelado (mapa 7), segurar o PULAR colado numa parede de gelo não sobe nada — o coelho escorrega demais. Nos outros mapas a escalada funciona normal.

## Novidades da v14 — amigos (adicionar, ver online, convidar para jogar)

- **Adicionar amigo:** no painel "👥 Amigos" (botão no HUD, na tela inicial e no lounge), um campo para buscar jogador pelo apelido e um botão "➕ Adicionar". Isso envia um PEDIDO DE AMIZADE — não adiciona direto: a outra pessoa precisa aceitar (é jogo de criança e não pode estranho sair adicionando ninguém). O jogador recebe o pedido em tempo real, com ✅ Aceitar / ❌ Recusar. Aceito, os dois viram amigos (cada um ganha o outro na lista).
- **Lista de amigos:** mostra os amigos com o status 🟢 online ou ⚫ offline (o servidor sabe quem está conectado — entra e sai em tempo real), com botão 🗑️ Remover (tira dos dois lados).
- **Convidar para jogar:** com o amigo ONLINE, o botão "🎮 Convidar" manda um convite; o amigo recebe "Fulano te convidou para jogar" com ✅ Aceitar / ❌ Recusar. Aceitando, os dois entram na MESMA sala para jogar juntos (a sala é única — um servidor = uma sala — então aceitar confirma que já estão juntos). Se o amigo estiver offline, o botão some e o servidor avisa "não está online agora".
- **Segurança:** só amigos podem se convidar (convidar quem não é amigo é recusado); pedido de amizade recusado some sem avisar nada constrangedor (quem pediu não fica sabendo); convite recusado avisa de leve ("não pode jogar agora"); nada de e-mail, nada de dado pessoal — só apelido e online/offline. Os convites e pedidos chegam em tempo real (WebSocket, como o chat do lounge). Convidado (sem conta) não tem amigos — precisa criar uma conta.
- Salas continuam com no máximo 10 jogadores.

## Novidades da v13 — recuperação de senha sem e-mail (código + pergunta secreta)

- **Código de recuperação:** ao criar a conta, o jogo mostra um código de 8 letras/números (sem 0, O, 1 e I, que se confundem) e diz para GUARDAR — com botão "📋 Copiar código". O jogo não entra sozinho nesse momento: a pessoa anota o código e clica em "Jogar". No banco fica só o HASH do código (nunca em texto aberto).
- **Pergunta secreta:** ao criar a conta, a pessoa responde "Qual o nome do seu melhor amigo ou amiga?" (resposta em texto livre). A conferência não diferencia maiúscula/minúscula, tira os espaços das pontas e ignora acento ("João" = "joao"). A resposta também fica só com hash no banco.
- **"Esqueci a senha" na tela de entrar:** a pessoa digita o apelido + o código de recuperação OU a resposta da pergunta secreta — qualquer um dos dois certos deixa criar uma senha nova (4 a 64 letras, mesmas regras de hoje). A pergunta aparece escrita na tela, para lembrar o que responder. Código ou resposta errados: mensagem clara e a senha não muda.
- **Segurança:** 5 tentativas erradas travam a recuperação por 15 minutos (mesmo o código certo é recusado enquanto durar a trava). Nada de e-mail em lugar nenhum.
- **"Meu código de recuperação" (área da conta 👤):** como o código fica só com hash, não dá para mostrar o antigo de novo — o botão gera um código NOVO (o antigo para de valer) para anotar. A área da conta também mostra o apelido e o total de cenouras.
- **Contas antigas (sem código nem pergunta):** no próximo login, o jogo avisa que falta configurar a recuperação e a área da conta (👤) mostra o formulário para responder à pergunta e ganhar um código. O login normal não muda.

## Novidades da v12 — total vitalício de cenouras e ranking geral

- **Total de cenouras coletadas (vitalício):** cada conta agora guarda quantas cenouras já coletou NA VIDA. Sobe +1 a cada cenoura pegada (a dourada conta como 1 cenoura coletada; os 3 pontos dela são só do placar). Esse número NUNCA ABAIXA quando a pessoa gasta cenouras na loja — a carteira (saldo para gastar) continua diminuindo na compra, como sempre, mas o total só sobe. O bônus de entrar na toca em 1º (+2 na carteira) não conta como cenoura coletada. Convidado (sem conta): o total vale só na sessão.
- **Contas antigas:** quem já tinha conta antes da v12 começa o total com o saldo atual — não existe histórico de quanto já gastaram, então é a melhor aproximação possível.
- **🏆 Ranking geral:** botão "🏆 Ranking" na tela inicial, no HUD (durante o jogo) e no lounge — abre a lista dos 10 que mais coletaram cenouras na vida (posição, apelido e total). O servidor só devolve apelido e total — nada de senha nem dado sensível. A sua posição aparece marcada com "(você)".
- **Onde o total aparece:** na tela inicial depois de entrar ("Total de cenouras: X"), no cabeçalho da loja ("Total coletado na vida: X — não abaixa quando gasta") e no placar do lounge (coluna "Total 🥕").

## Novidades da v11 — mapa de gelo, cenoura dourada e sons

- **Mapa 7 — Lago Congelado:** tema gelo e neve — céu azul claro de inverno, sol branco, neve caindo, pinheiros com neve e montanhas geladas. O chão é GELO DE VERDADE: o coelho desliza (atrito baixo, difícil de parar) — anda devagar e pare antes da beirada, senão ele desliza e cai. Plataformas de gelo subindo em degraus até a toca congelada, no alto. Tem 7 cenouras.
- **Cenoura dourada:** uma cenoura DOURADA e brilhando em cada mapa, num lugar difícil (na margem da lava, no alto, na plataforma lateral...). Vale **3 pontos** (a normal vale 1) — e conta como cenoura para poder entrar na toca. Dá para reconhecer de longe: dourada, com brilho e um anel de luz pulsando em volta, e um som especial quando pega.
- **Sons (efeitos sintetizados, sem arquivo nenhum):** pulo, pegar cenoura, pegar cenoura dourada (som especial, mais longo), entrar na toca, vitória no fim da partida e clique de botão. Tudo feito com WebAudio (notinhas geradas na hora, sem baixar música de ninguém). Os sons obedecem ao botão de mudo que já existe (🔊/🔇) — se o som estiver desligado, nada de efeito. E só tocam depois que a jogadora entra no jogo (o navegador não deixa tocar som antes de um toque).
- O jogo agora tem 7 mapas: o placar mostra a média sobre 7 mapas e o HUD mostra "Mapa X/7". O campeão de cada mapa continua virando o xamã do próximo.

## Novidades da v10 — 2 mapas novos, tábua fina, prego e balão que sobe

- **Mapa 5 — Céu e Nuvens:** céu salmão com nuvens grandes e plataformas altas de terra com grama, subindo em degraus. Os vãos entre as plataformas são grandes demais para o pulo (até 7,6 m) — só dá para atravessar com ponte de tábua fina do xamã. Tem 5 cenouras e a toca no alto, na última plataforma.
- **Mapa 6 — Noite e Lua:** noite escura, lua cheia grande, estrelas, morcegos e tochas acesas nas plataformas. Plataformas flutuantes em alturas diferentes, subindo até 5,2 m — também muito dependente do xamã. Tem 6 cenouras e a toca no alto.
- **Tábua fina [5]:** tábua comprida e fina (4,5 m), para construir pontes nos vãos grandes — sólida, dá para andar em cima, empilha e fixa com prego como as outras. Entra no menu do xamã junto com os outros itens (tecla 5).
- **Tábua fantasma (transparente) para mirar:** quando o xamã escolhe uma tábua (normal ou fina), ela aparece TRANSPARENTE no lugar onde ele está mirando e acompanha o mouse/dedo sem colocar de verdade — dá para testar onde colocar. Ao confirmar (soltar o mouse/dedo), a tábua fica DA COR (sólida, de verdade, no lugar escolhido). Vale no computador e no celular.
- **Prego no meio (ou na junta):** ao confirmar a tábua, o prego vai NO MEIO dela, prendendo a tábua no lugar. Se tiver uma tábua ENCOSTADA na outra, o prego vai NA JUNTA das duas, unindo as duas tábuas. A tábua pregada fica fixa no lugar (não cai nem se mexe) até sumir no tempo normal — mesmo no alto. O prego aparece cravado na tábua, dá para ver.
- **Balão que sobe:** ao ser colocado, o balão SAI VOANDO PARA CIMA (sobe 0,7 m por segundo, até 6 m de altura) — antes ele ficava parado. Se uma tábua for colocada em cima dele, ela sobe junto com o balão (dá para subir no alto com ele). O balão continua sumindo no tempo normal (20 s).
- O jogo agora tem 6 mapas: o placar mostra a média sobre 6 mapas e o HUD mostra "Mapa X/6". O campeão de cada mapa continua virando o xamã do próximo.

## Novidades da v9 — pulo para frente andando, pulo para cima parado

- **Andando + PULAR = salto para frente:** quando o coelho está andando e aperta PULAR, ele salta em arco para a frente, na direção em que está indo — como um coelho de verdade (e inclina o corpinho para frente no salto). O salto sozinho leva ~2,5 m; segurando a direção no ar, chega a ~3,6 m — igual ao pulo de hoje: nenhum salto ficou mais longo do que já era.
- **Parado + PULAR = salto para cima:** parado, o pulo continua o de sempre — reto para cima, no lugar, sem inclinar. Os dois jeitos valem no teclado (ESPAÇO) e no celular (botão PULAR).
- **Soltar a tecla no ar não para o salto:** o impulso continua — o coelho não para no meio do ar. Para mirar em coisas pequenas (trampolim, caixinha), dá para corrigir a direção no ar ou saltar de mais longe.
- **Trampolim:** o impulso do trampolim continua para cima, e o coelho segue indo para frente, mas mais devagar — o resto virou altura.
- As paredes continuam sólidas sem exceção: o salto não atravessa parede nem cerca, e quem errar a pedra ou a ilha continua queimando/espentando como antes.
- **Escalada de parede:** com o coelho colado na parede, **segurar o PULAR apertado** (ESPAÇO no computador, botão PULAR no celular) faz o coelho ir escalando a parede para cima, sem parar, até 2,5 m de altura (igual ao voo das asas) — soltou o botão, ele para e cai de volta. (Na v9 a escalada era apertando PULAR várias vezes; na v15 mudou para segurar, porque o jeito de apertar várias vezes não estava funcionando direito.) A parede continua sólida (não dá para atravessar) e a borda da arena continua segurando o coelho dentro: subir na cerca não deixa ele escapar. Por isso o platô do mapa 3 (3,2 m) continua só com a ajuda do xamã (ou balão): escalando a cerca do vão atrás do platô, o coelho não alcança o topo. O lado do platô, das pedras e das caixas não é parede: por ali não dá para escalar, só pulando em cima como antes. No mapa de gelo (Lago Congelado), a parede de gelo não escala — o coelho escorrega (ver v15).
- **Aba do xamã: dá para desmarcar tudo:** tocar de novo no item já marcado (no botão ou na tecla 1–5) desmarca — com nada marcado, o toque/clique no chão não coloca item nenhum. Vale no computador e no celular.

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
- **Itens do xamã** (só durante a rodada em que é xamã; no máximo 10 por mapa; ficam até o fim do mapa; segurar sobre um item colocado tira ele):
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
npm test   # testes: regras, mapas, física, peças do xamã, cadastro e integração com o servidor (187 testes, incluindo os 15 da v17 — joystick, pulo na diagonal, balão com cordinha, sair do lounge e câmera na rotação — e os 17 da mola e das tábuas)
```

O teste de navegador de verdade da v17 está em `teste-jogo/play-v17.js` (48 checks: pulo diagonal no computador e no celular com o joystick, balão levando o coelho pendurado na cordinha e em cima da cesta, sair do lounge com 2 jogadores, mapa inteiro visível em paisagem, barra de emotes sem cobrir o menu do xamã nem o lounge, banner sem cobrir o HUD, e regressão da escalada). O teste da mola está em `teste-jogo/play-v17-mola.js` (18 checks: mola no ar e no chão, lançamento a ~6 m, som \"boing\", remoção por segurar, e regressão do pulo diagonal e do balão) e o das tábuas em `teste-jogo/play-v17-tabuas.js` (24 checks: tábua sem prego caindo e rodopiando, prego vermelho fixando, prego amarelo balançando, tábua na outra, tábua sem prego recusada em cima de parede, e regressão do pulo diagonal). O teste da v16 está em `teste-jogo/play-v16.js` (38 checks); os anteriores, em `teste-jogo/play-v15.js`, `play-v14.js`, `play-v9.js` e os demais `play-v*.js`.

## Na web (já no ar)

- Repositório: https://github.com/nuzalds/toca-do-coelho (branch main).
- Serviço no Render (Free, Oregon): https://toca-do-coelho-3cry.onrender.com — com `MONGODB_URI` nas variáveis de ambiente (Atlas Cluster0, usuário `toca-do-coelho`, rede 0.0.0.0/0 liberada).
- **Depois de mudar o código, é preciso subir de novo para o GitHub e o Render atualizar o deploy** (o Render pode demorar ~1 min para acordar, porque o plano gratuito dorme sem uso).

## Música

Música de fundo: **Monkeys Spinning Monkeys — Kevin MacLeod (incompetech.com) — CC BY 3.0**.

## Futuro (não implementado)

- Placar histórico entre partidas (também depende do banco).
