// Toca do Coelho — definição dos 4 mapas (v6: a Lua Leve saiu, sem graça;
// dificuldade progressiva — o mapa 1 é o mais fácil e o 4, o mais difícil).
// Mundo 20 x 20 (x e z de -9.5 a 9.5). O fundo de cada mapa é FIXO (não rola);
// só os coelhos se movem. A toca fica numa posição DIFERENTE em cada mapa.
// Coordenadas: spawn = onde o coelho nasce; hole = {x, z, y} (y = altura do topo
// onde fica a entrada da toca; y 0 = no chão).
// gravity: 22 = normal em todos os mapas.
// lava: retângulos que queimam (quem toca perde a cenoura e volta ao spawn).
// pits: buracos no chão (só visuais — o coelho anda por cima).
// platforms: caixas sólidas {x, z, w, d, top} — dá para andar em cima.
// walls: paredes que bloqueiam o caminho {x, z, w, d} (labirinto e borda
// da arena). PAREDE É PAREDE, sem exceção: bloqueia em QUALQUER altura
// — andando, pulando, voando com asas ou em cima de caixa empilhada
// (degrau). A única forma de passar é contornar por onde o mapa permite
// (corredor, porta, volta). cerca: true = parede da borda, que usa a
// cerca de madeira como visual (não desenha cerca-viva por cima).
// obstacles: círculos que bloqueiam {x, z, r} (pedras, árvores).
// sun/ambient: luz de cada mapa (sol quente na lava, céu claro nas ilhas...).

const MAPS = [
  {
    id: 1,
    name: "Mar de Lava",
    subtitle: "Atravesse o lago de lava pulando nas pedrinhas — ou peça ajuda ao xamã",
    background: "#2b1a12",
    floorColor: "#5a3a28",
    skyColor: "#ff7b2f",
    sun: { color: 0xffd9a0, intensity: 1.25 },
    ambient: { color: 0xff9a66, intensity: 0.4 },
    gravity: 22,
    spawn: { x: 0, z: 8 },
    hole: { x: -7, z: -7, y: 0 },
    // 1 CENOURA (v6+cenouras): fixa, na margem norte — atravessar o lago
    // de lava (pedras ou ajuda do xamã) e andar até o canto nordeste.
    carrots: [
      { x: 7, z: -6, y: 0.35 },
    ],
    // CENOURA DOURADA (v11): uma por mapa, num lugar difícil, vale 3
    // pontos (a normal vale 1). Cada jogador pega a sua. Fica na margem
    // norte, pertinho da toca, do outro lado do lago de lava.
    goldenCarrot: { x: -8.5, z: -6.5, y: 0.35 },
    lava: [
      // lago de lava largo no meio do mapa: não dá para atravessar num pulo só
      { x: -9.5, z: -5.5, w: 19, d: 11 },
      // poças de lava perto da toca, nos cantos do norte
      { x: -9.5, z: -9.5, w: 5, d: 2 },
      { x: 4.5, z: -9.5, w: 5, d: 2 },
    ],
    platforms: [
      // pedrinhas em diagonal sobre o lago (1,4 x 1,4, topo y = 0.2):
      // os pulos são a 45° (passo 2,2 em x e z), uma das 8 direções que
      // o jogador consegue segurar no teclado — o zigue-zague 3,-2 da
      // v4 inicial pedia 57° e o coelho errava a pedra (rodada 4)
      { x: -7, z: 4.2, w: 1.4, d: 1.4, top: 0.2 },
      { x: -4.8, z: 2, w: 1.4, d: 1.4, top: 0.2 },
      { x: -2.6, z: -0.2, w: 1.4, d: 1.4, top: 0.2 },
      { x: -0.4, z: -2.4, w: 1.4, d: 1.4, top: 0.2 },
      { x: 1.8, z: -4.6, w: 1.4, d: 1.4, top: 0.2 },
    ],
    pits: [],
    walls: [
      // BORDA DA ARENA: a cerca de madeira é a parede — o coelho não sai
      // do mapa nem com o corpo (antes o centro parava em ±9,5 e o corpo
      // de raio 0,35 passava 0,15 da cerca em ±9,7). Com a parede na
      // cerca, o centro para em ±9,3 e o corpo fica rente à cerca.
      { x: -9.7, z: -9.75, w: 19.4, d: 0.1, cerca: true }, // norte
      { x: -9.7, z: 9.65, w: 19.4, d: 0.1, cerca: true }, // sul
      { x: -9.75, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // oeste
      { x: 9.65, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // leste
    ],
    obstacles: [
      { x: -8.5, z: 8, r: 1, kind: "pedra" },
      { x: 8.5, z: 8, r: 1, kind: "pedra" },
      { x: -1, z: -8.7, r: 1, kind: "pedra" },
      { x: 3, z: -8, r: 1, kind: "pedra" },
    ],
    tip: "Pule de pedrinha em pedrinha na diagonal (WASD + ESPAÇO) ou peça uma tábua ao xamã para atravessar a lava.",
  },
  {
    id: 2,
    name: "Ilhas no Céu",
    subtitle: "Só um caminho de ilha em ilha — o chão todo é espinho!",
    background: "#8ecae6",
    floorColor: "#7fb069",
    skyColor: "#aee3ff",
    sun: { color: 0xffffff, intensity: 1.35 },
    ambient: { color: 0xffffff, intensity: 0.6 },
    gravity: 22,
    spawn: { x: 0, z: 8 },
    hole: { x: 6.5, z: -7, y: 2.4 },
    // 2 CENOURAS (v6+cenouras): fixas, nas ilhas 4 e 5 — no meio e no fim
    // do único caminho de ilhas.
    carrots: [
      { x: 0, z: -4, y: 2.75 },
      { x: 3, z: -7, y: 2.75 },
    ],
    // CENOURA DOURADA (v11): na ilha da toca, ao lado da toca — o fim do
    // caminho de ilhas. Vale 3 pontos.
    goldenCarrot: { x: 7.2, z: -7.2, y: 2.75 },
    lava: [],
    // ESPINHOS EM TUDO (v5): o chão do mapa 2 é espinhoso — quem encosta
    // perde a cenoura e volta ao início, igual à lava (ver shared/physics
    // inThorns). Só o nascimento é seguro (thorns.safe); o resto do
    // caminho são as ilhas (plataformas). Acima de y = 0,5 (pulando ou
    // sobre uma plataforma) não espeta.
    thorns: {
      safe: [{ x: -1.8, z: 6.2, w: 3.6, d: 3.3 }],
    },
    platforms: [
      // UM CAMINHO SÓ (v5): cadeia única em zigue-zague do nascimento até
      // a toca. Cada pulo é reto ou diagonal a 45° — uma das 8 direções
      // que o jogador consegue segurar no teclado (o zigue-zague 3,-2 da
      // v4 inicial pedia 57° e o coelho errava a pedra, rodada 4).
      // Plataformas 2,0 x 2,0; vãos de ~1,4 na diagonal e 1,0 no reto.
      // A 1ª ilha é mais baixa (topo 0,4): o pulo da beirada do nascimento
      // chega nela com folga, sem espetar no espinho do caminho.
      { x: -3, z: 5, w: 2, d: 2, top: 0.4 },
      { x: -6, z: 2, w: 2, d: 2, top: 1.2 },
      { x: -3, z: -1, w: 2, d: 2, top: 1.8 },
      { x: 0, z: -4, w: 2, d: 2, top: 2.4 },
      { x: 3, z: -7, w: 2, d: 2, top: 2.4 },
      { x: 6.5, z: -7, w: 2, d: 2, top: 2.4 },
    ],
    pits: [],
    walls: [
      // BORDA DA ARENA: a cerca de madeira é a parede (ver mapa 1).
      { x: -9.7, z: -9.75, w: 19.4, d: 0.1, cerca: true }, // norte
      { x: -9.7, z: 9.65, w: 19.4, d: 0.1, cerca: true }, // sul
      { x: -9.75, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // oeste
      { x: 9.65, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // leste
    ],
    obstacles: [],
    tip: "O chão todo é espinho! Siga o único caminho de ilha em ilha: pule em diagonal ou reto, sempre para a próxima ilha. Quem cai no espinho perde a cenoura e volta ao início.",
  },
  {
    id: 3,
    name: "Toca no Alto",
    subtitle: "Só com a ajuda do xamã dá para entrar na toca",
    background: "#3d5a80",
    floorColor: "#6a994e",
    skyColor: "#bde0fe",
    sun: { color: 0xfff2cc, intensity: 1.2 },
    ambient: { color: 0xffffff, intensity: 0.5 },
    gravity: 22,
    spawn: { x: 0, z: 8 },
    // A toca fica num platô mais alto (topo 3,2): pulo normal (1,45) não
    // alcança, nem asas (voo até 2,5). Só com caixas empilhadas do xamã
    // (2 caixas = 2,0 + pulo 1,45 = 3,45) ou balão (2,2 + pulo = 3,65).
    // O topo é 3,2 (e não 3,3) porque o pulo é integrado por quadros: num
    // aparelho lento o pulo chega a 3,26 — com 3,3 o coelho não passava.
    hole: { x: 0, z: -7.5, y: 3.2 },
    // 3 CENOURAS (v6+cenouras): fixas — uma de cada lado do mapa e uma em
    // cima da pedrinha do meio (precisa pular para pegar).
    carrots: [
      { x: -6, z: 6, y: 0.35 },
      { x: 6, z: 6, y: 0.35 },
      { x: 0, z: 2, y: 1.35 },
    ],
    // CENOURA DOURADA (v11): em cima do platô, ao lado da toca — só
    // chega lá com a ajuda do xamã (ou balão). Vale 3 pontos.
    goldenCarrot: { x: 1, z: -8.5, y: 3.55 },
    lava: [],
    platforms: [
      // platô mais alto e mais estreito da toca (não dá para subir pulando)
      { x: 0, z: -7.5, w: 3.4, d: 3.4, top: 3.2 },
      // pedrinha com a cenoura do meio (precisa pular para pegar)
      { x: 0, z: 2, w: 2, d: 2, top: 1.0 },
    ],
    pits: [
      // buracos nas laterais do caminho até o platô (só visuais)
      { x: -9.5, z: -6, w: 3.5, d: 4 },
      { x: 6, z: -6, w: 3.5, d: 4 },
    ],
    walls: [
      // BORDA DA ARENA: a cerca de madeira é a parede (ver mapa 1).
      { x: -9.7, z: -9.75, w: 19.4, d: 0.1, cerca: true }, // norte
      { x: -9.7, z: 9.65, w: 19.4, d: 0.1, cerca: true }, // sul
      { x: -9.75, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // oeste
      { x: 9.65, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // leste
    ],
    obstacles: [
      { x: -3, z: 0, r: 1, kind: "pedra" },
      { x: 3, z: -2, r: 1, kind: "pedra" },
    ],
    tip: "Dá para andar e pegar cenouras, mas a toca fica lá em cima. Só o xamã constrói o caminho: empilhe 2 caixas no mesmo lugar ou suba num balão dele.",
  },
  {
    id: 4,
    name: "Labirinto Verde",
    subtitle: "Ache o caminho até a cenoura e até a toca",
    background: "#14532d",
    floorColor: "#a7c957",
    skyColor: "#d8f3dc",
    sun: { color: 0xffffff, intensity: 1.25 },
    ambient: { color: 0xe8f5d8, intensity: 0.55 },
    gravity: 22,
    spawn: { x: 7, z: 8 },
    hole: { x: -8, z: 8, y: 0 },
    // 4 CENOURAS (v6+cenouras): fixas, nos cantos e corredores do
    // labirinto — nordeste, noroeste, leste e sul.
    carrots: [
      { x: 8, z: -8, y: 0.35 },
      { x: -7, z: -7, y: 0.35 },
      { x: 7, z: -3, y: 0.35 },
      { x: -4, z: 7, y: 0.35 },
    ],
    // CENOURA DOURADA (v11): no beco sem saída do noroeste — o canto
    // mais longe da toca. Vale 3 pontos.
    goldenCarrot: { x: -8, z: -8, y: 0.35 },
    lava: [],
    platforms: [],
    pits: [],
    walls: [
      // contorno do labirinto
      { x: -9.5, z: -9.5, w: 19, d: 0.6 },
      { x: -9.5, z: 8.9, w: 19, d: 0.6 },
      { x: -9.5, z: -9.5, w: 0.6, d: 19 },
      { x: 8.9, z: -9.5, w: 0.6, d: 19 },
      // divisórias verticais (com passagens)
      { x: -5.3, z: -9.5, w: 0.6, d: 3 },
      { x: -5.3, z: -3, w: 0.6, d: 4 },
      { x: -5.3, z: 4, w: 0.6, d: 5.5 },
      { x: -0.3, z: -9.5, w: 0.6, d: 2.5 },
      { x: -0.3, z: -4, w: 0.6, d: 4 },
      { x: -0.3, z: 3, w: 0.6, d: 6.5 },
      { x: 4.7, z: -9.5, w: 0.6, d: 4.5 },
      { x: 4.7, z: -2, w: 0.6, d: 5 },
      { x: 4.7, z: 7, w: 0.6, d: 2.5 },
      // divisórias horizontais (com passagens)
      { x: -9.5, z: -5.3, w: 3.5, d: 0.6 },
      { x: -2, z: -5.3, w: 5, d: 0.6 },
      { x: -9.5, z: -0.3, w: 1.5, d: 0.6 },
      { x: -4, z: -0.3, w: 5, d: 0.6 },
      { x: 5, z: -0.3, w: 4.5, d: 0.6 },
      { x: -9.5, z: 4.7, w: 2.5, d: 0.6 },
      { x: -2, z: 4.7, w: 5, d: 0.6 },
      { x: 6, z: 4.7, w: 3.5, d: 0.6 },
      // becos sem saída (o labirinto tem que enganar)
      { x: -9.5, z: -7.8, w: 2.0, d: 0.6 },
      { x: 2.2, z: -0.3, w: 0.6, d: 2.8 },
      { x: 6, z: 2, w: 2.5, d: 0.6 },
      { x: -7.8, z: -0.3, w: 0.6, d: 2.8 },
    ],
    obstacles: [],
    tip: "São 4 cenouras escondidas nos corredores: nordeste, noroeste, leste e sul — e a toca no sudoeste. Cuidado com os becos sem saída!",
  },
  {
    id: 5,
    name: "Céu e Nuvens",
    subtitle: "Plataformas altas no céu — só com pontes do xamã dá para atravessar",
    background: "#f4a988",
    floorColor: "#f7c8a0",
    skyColor: "#ffd9c0",
    sun: { color: 0xfff2cc, intensity: 1.2 },
    ambient: { color: 0xffffff, intensity: 0.55 },
    gravity: 22,
    spawn: { x: 0, z: 8 },
    hole: { x: 3, z: -7.5, y: 4.6 },
    // 5 CENOURAS (v10): fixas, uma por plataforma do caminho (A, B, D, E)
    // e uma na plataforma lateral G. A escada continua: 5 no mapa 5.
    carrots: [
      { x: 0, z: 4.5, y: 0.95 },
      { x: 0, z: -0.5, y: 1.75 },
      { x: -5.5, z: -4.5, y: 3.35 },
      { x: 4.5, z: 0.5, y: 2.55 },
      { x: 0, z: -4.5, y: 4.15 },
    ],
    // CENOURA DOURADA (v11): na plataforma C — no meio do caminho, mas
    // só chega lá com ponte de tábua fina. Vale 3 pontos.
    goldenCarrot: { x: -5.5, z: -0.5, y: 2.55 },
    lava: [],
    // Plataformas 2x2 subindo 0,8 por vez (o pulo de 1,26 alcança), com
    // vãos de 4 a 5,5 m no centro: os vãos em X (B-C e D-E, 3,5 m de
    // beira a beira) são maiores que o salto subindo (~3,2 m) — sem ponte
    // de tábua fina do xamã não dá para atravessar. Os vãos em Z (A-B e
    // C-D, 2 a 3 m) o coelho pula sozinho, e a tábua fina também ajuda.
    // Todas as plataformas ficam na "zona segura" (centro a 4 m ou mais
    // da cerca) ou acima de 3,8 m, para a escalada de parede da v9 (teto
    // 2,5 m) não virar atalho sem xamã. A toca fica na plataforma F
    // (topo 4,6).
    platforms: [
      { x: 0, z: 4.5, w: 2, d: 2, top: 0.6 },
      { x: 0, z: -0.5, w: 2, d: 2, top: 1.4 },
      { x: -5.5, z: -0.5, w: 2, d: 2, top: 2.2 },
      { x: -5.5, z: -4.5, w: 2, d: 2, top: 3.0 },
      { x: 0, z: -4.5, w: 2, d: 2, top: 3.8 },
      { x: 3, z: -7.5, w: 3, d: 3, top: 4.6 },
      { x: 4.5, z: 0.5, w: 2, d: 2, top: 2.2 },
    ],
    pits: [],
    walls: [
      // BORDA DA ARENA: a cerca de madeira é a parede (ver mapa 1).
      { x: -9.7, z: -9.75, w: 19.4, d: 0.1, cerca: true }, // norte
      { x: -9.7, z: 9.65, w: 19.4, d: 0.1, cerca: true }, // sul
      { x: -9.75, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // oeste
      { x: 9.65, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // leste
    ],
    obstacles: [],
    tip: "O céu é alto e os vãos são grandes — só com pontes de tábua fina do xamã dá para atravessar. Peça uma ponte e pule para a próxima nuvem!",
  },
  {
    id: 6,
    name: "Noite e Lua",
    subtitle: "Plataformas flutuantes na noite — o xamã constrói o caminho",
    background: "#0b1e3a",
    floorColor: "#1a2f4a",
    skyColor: "#16294d",
    sun: { color: 0xcfe8ff, intensity: 0.9 },
    ambient: { color: 0x8fa8c8, intensity: 0.45 },
    gravity: 22,
    spawn: { x: 0, z: 8 },
    hole: { x: 2, z: -7.5, y: 5.2 },
    // 6 CENOURAS (v10): fixas, uma por plataforma do caminho (A, B, C, D,
    // E) e uma na lateral G. A escada continua: 6 no mapa 6.
    carrots: [
      { x: 0, z: 4.5, y: 1.35 },
      { x: 4, z: 3, y: 2.35 },
      { x: -2, z: 1, y: 3.35 },
      { x: 4, z: -2, y: 4.35 },
      { x: -3, z: -5, y: 5.35 },
      { x: 4, z: -1, y: 3.35 },
    ],
    // CENOURA DOURADA (v11): na plataforma da toca, ao lado da toca — o
    // ponto mais alto da noite. Vale 3 pontos.
    goldenCarrot: { x: 2.5, z: -8, y: 5.55 },
    lava: [],
    // Plataformas 2x2 subindo 1,0 por vez (o pulo de 1,26 alcança), com
    // vãos de 4 a 7,6 m no centro: os vãos maiores (B-C, C-D, D-E) precisam
    // de DUAS tábuas finas pregadas na junta, ou do balão subindo. Mesma
    // regra de segurança do mapa 5 (zona segura ou acima de 3,8 m).
    platforms: [
      { x: 0, z: 4.5, w: 2, d: 2, top: 1.0 },
      { x: 4, z: 3, w: 2, d: 2, top: 2.0 },
      { x: -2, z: 1, w: 2, d: 2, top: 3.0 },
      { x: 4, z: -2, w: 2, d: 2, top: 4.0 },
      { x: -3, z: -5, w: 2, d: 2, top: 5.0 },
      { x: 2, z: -7.5, w: 3, d: 3, top: 5.2 },
      { x: 4, z: -1, w: 2, d: 2, top: 3.0 },
    ],
    // Tochas acesas nas plataformas A, C e F (só enfeite com luz).
    torches: [
      { x: 0, z: 4.5, y: 1.0 },
      { x: -2, z: 1, y: 3.0 },
      { x: 2, z: -7.5, y: 5.2 },
    ],
    pits: [],
    walls: [
      // BORDA DA ARENA: a cerca de madeira é a parede (ver mapa 1).
      { x: -9.7, z: -9.75, w: 19.4, d: 0.1, cerca: true }, // norte
      { x: -9.7, z: 9.65, w: 19.4, d: 0.1, cerca: true }, // sul
      { x: -9.75, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // oeste
      { x: 9.65, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // leste
    ],
    obstacles: [],
    tip: "A noite é escura e as plataformas flutuam longe — o xamã precisa construir pontes de tábua fina (duas pregadas juntas atravessam os vãos maiores) e o balão dele sobe até o céu!",
  },
  {
    id: 7,
    name: "Lago Congelado",
    subtitle: "Gelo escorregadio — cuidado para não deslizar para fora do caminho!",
    background: "#b8d8e8",
    floorColor: "#dceef7",
    skyColor: "#a8d0e8",
    sun: { color: 0xffffff, intensity: 1.1 },
    ambient: { color: 0xcfe8ff, intensity: 0.5 },
    gravity: 22,
    spawn: { x: 0, z: 8 },
    hole: { x: 0, z: -8, y: 3.2 },
    slippery: true, // v11: o chão é gelo — o coelho DESLIZA (atrito baixo)
    // 7 CENOURAS (v11): a escada continua — 7 no mapa 7, uma por
    // plataforma do caminho em zigue-zague. Os vãos são puláveis, mas no
    // gelo é difícil parar no lugar certo: o desafio é o deslize.
    carrots: [
      { x: 0, z: 5, y: 0.85 },
      { x: 4, z: 2, y: 1.35 },
      { x: 0, z: -1, y: 1.85 },
      { x: 4, z: -3.5, y: 2.35 },
      { x: 0, z: -6, y: 2.85 },
      { x: 4, z: -8, y: 3.35 },
      { x: 0, z: -8, y: 3.55 },
    ],
    // CENOURA DOURADA (v11): na plataforma lateral do oeste — fora do
    // caminho, no gelo liso. Vale 3 pontos.
    goldenCarrot: { x: -5, z: 0, y: 1.35 },
    lava: [],
    // Plataformas de gelo 2x2 subindo 0,5 por vez (o pulo de 1,26
    // alcança), em zigue-zague. A toca congelada fica na plataforma G
    // (3x3, topo 3,2). A plataforma H é a lateral do oeste (dourada).
    platforms: [
      { x: 0, z: 5, w: 2, d: 2, top: 0.5 },
      { x: 4, z: 2, w: 2, d: 2, top: 1.0 },
      { x: 0, z: -1, w: 2, d: 2, top: 1.5 },
      { x: 4, z: -3.5, w: 2, d: 2, top: 2.0 },
      { x: 0, z: -6, w: 2, d: 2, top: 2.5 },
      { x: 4, z: -8, w: 2, d: 2, top: 3.0 },
      { x: 0, z: -8, w: 3, d: 3, top: 3.2 },
      { x: -5, z: 0, w: 2, d: 2, top: 1.0 },
    ],
    pits: [],
    walls: [
      // BORDA DA ARENA: a cerca de madeira é a parede (ver mapa 1).
      { x: -9.7, z: -9.75, w: 19.4, d: 0.1, cerca: true }, // norte
      { x: -9.7, z: 9.65, w: 19.4, d: 0.1, cerca: true }, // sul
      { x: -9.75, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // oeste
      { x: 9.65, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // leste
    ],
    obstacles: [
      // pinheiros com neve nas bordas (só enfeite, o coelho contorna)
      { kind: "arvore", x: -8, z: 6, r: 0.6 },
      { kind: "arvore", x: 8, z: 6, r: 0.6 },
      { kind: "arvore", x: -8, z: -6, r: 0.6 },
      { kind: "arvore", x: 8, z: -6, r: 0.6 },
    ],
    tip: "O chão é gelo e escorrega de verdade! Ande devagar e pare antes da beirada — no gelo o coelho desliza e não para na hora. A toca congelada fica no fim do caminho!",
  },
];

const WORLD = { min: -9.5, max: 9.5, size: 19 };
// v7: cada mapa dura 2 minutos (era 60 s). O mapa também termina 15 s
// depois do primeiro entrar na toca.
const MAP_DURATION_SECONDS = 120;
const INTERMISSION_SECONDS = 5;
const MAX_PLAYERS = 10;
const JUMP_VELOCITY = 8;
const WINGS_MAX_Y = 2.5;

// LOUNGE (v7): a salinha de espera depois do último mapa. Não é um mapa
// da partida (não entra em MAPS nem na rotação): é onde os coelhos
// descansam, conversam no chat, pedem música no telão e dançam, enquanto
// esperam a próxima partida. Sem lava, sem cenouras, sem toca — só a
// borda da arena (o coelho não sai da sala) e sofás para contornar.
const LOUNGE = {
  id: 0,
  name: "Lounge",
  subtitle: "Descanso entre partidas — converse, peça música e dance!",
  background: "#3d2b1f",
  floorColor: "#b08954",
  skyColor: "#f4a261",
  sun: { color: 0xffe8c2, intensity: 1.0 },
  ambient: { color: 0xffe8c2, intensity: 0.6 },
  gravity: 22,
  spawn: { x: 0, z: 6 },
  hole: { x: 0, z: -8, y: 0 },
  carrots: [],
  lava: [],
  platforms: [],
  pits: [],
  walls: [
    { x: -9.7, z: -9.75, w: 19.4, d: 0.1, cerca: true }, // norte
    { x: -9.7, z: 9.65, w: 19.4, d: 0.1, cerca: true }, // sul
    { x: -9.75, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // oeste
    { x: 9.65, z: -9.7, w: 0.1, d: 19.4, cerca: true }, // leste
  ],
  // sofás nos cantos (só contornar — o coelho não atravessa)
  obstacles: [
    { x: -7.5, z: -6, r: 1.6, kind: "sofa" },
    { x: 7.5, z: -6, r: 1.6, kind: "sofa" },
    { x: 7.5, z: 6, r: 1.6, kind: "sofa" },
    { x: -7.5, z: 6, r: 1.6, kind: "sofa" },
  ],
  tip: "Descanse, converse e dance — a próxima partida começa já já!",
};

if (typeof module !== "undefined") {
  module.exports = { MAPS, LOUNGE, WORLD, MAP_DURATION_SECONDS, INTERMISSION_SECONDS, MAX_PLAYERS, JUMP_VELOCITY, WINGS_MAX_Y };
}
