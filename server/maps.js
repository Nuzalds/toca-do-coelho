// Toca do Coelho — definição dos 5 mapas.
// Mundo 20 x 20 (x e z de -9.5 a 9.5). O fundo de cada mapa é FIXO (não rola);
// só os coelhos se movem. A toca fica numa posição DIFERENTE em cada mapa.
// Coordenadas: spawn = onde o coelho nasce; hole = {x, z, y} (y = altura do topo
// onde fica a entrada da toca; y 0 = no chão).
// gravity: 22 = normal, 8 = lua leve (mapa 3).
// lava: retângulos que queimam (quem toca perde a cenoura e volta ao spawn).
// pits: buracos no chão (quem cai volta ao spawn e perde a cenoura).
// platforms: caixas sólidas {x, z, w, d, top} — dá para andar em cima.
// walls: paredes que bloqueiam o caminho {x, z, w, d} (labirinto).
// obstacles: círculos que bloqueiam {x, z, r} (pedras, árvores).

const MAPS = [
  {
    id: 1,
    name: "Mar de Lava",
    subtitle: "Atravesse a lava pulando nas pedras — ou peça ajuda ao xamã",
    background: "#2b1a12",
    floorColor: "#5a3a28",
    skyColor: "#ff7b2f",
    gravity: 22,
    spawn: { x: 0, z: 8 },
    hole: { x: -7, z: -7, y: 0 },
    carrots: [
      { x: 7, z: -6, y: 0.35 },
      { x: -3, z: -6, y: 0.35 },
      { x: 0, z: 6, y: 0.35 },
    ],
    lava: [
      // faixa de lava no meio do mapa, com pedras para pular
      { x: -9.5, z: -2, w: 19, d: 4 },
    ],
    platforms: [
      // pedras seguras sobre a lava (topo y = 0.2)
      { x: -6, z: 0, w: 2, d: 2, top: 0.2 },
      { x: -2, z: 0, w: 2, d: 2, top: 0.2 },
      { x: 2, z: 0, w: 2, d: 2, top: 0.2 },
      { x: 6, z: 0, w: 2, d: 2, top: 0.2 },
    ],
    pits: [],
    walls: [],
    obstacles: [
      { x: -8, z: 4, r: 1, kind: "pedra" },
      { x: 8, z: 4, r: 1, kind: "pedra" },
    ],
    tip: "Pule de pedra em pedra (WASD + ESPAÇO) ou peça uma tábua ao xamã para atravessar a lava.",
  },
  {
    id: 2,
    name: "Ilhas no Céu",
    subtitle: "Pule de plataforma em plataforma — cuidado com os buracos",
    background: "#8ecae6",
    floorColor: "#7fb069",
    skyColor: "#aee3ff",
    gravity: 22,
    spawn: { x: 0, z: 8 },
    hole: { x: 8, z: -8, y: 2.0 },
    carrots: [
      { x: -6, z: 6, y: 0.35 },
      { x: 0, z: 0, y: 1.35 },
      { x: 4, z: -4, y: 1.85 },
    ],
    lava: [],
    platforms: [
      { x: -4, z: 4, w: 3, d: 3, top: 0.5 },
      { x: 0, z: 0, w: 3, d: 3, top: 1.0 },
      { x: 4, z: -4, w: 3, d: 3, top: 1.5 },
      { x: 8, z: -8, w: 3, d: 3, top: 2.0 },
    ],
    pits: [
      // buracos no chão: cair aqui volta ao spawn
      { x: -9.5, z: -9.5, w: 6, d: 4 },
      { x: 3.5, z: -9.5, w: 6, d: 4 },
      { x: -9.5, z: 2, w: 2.5, d: 4 },
    ],
    walls: [],
    obstacles: [],
    tip: "Pule de ilha em ilha. A toca fica na ilha mais alta — dá para chegar pulando, com uma caixa do xamã ou voando com asas.",
  },
  {
    id: 3,
    name: "Lua Leve",
    subtitle: "Gravidade leve: pulos gigantes — dá para fazer sozinho",
    background: "#1b2a4a",
    floorColor: "#9aa5b1",
    skyColor: "#cdd7ff",
    gravity: 8,
    spawn: { x: 0, z: 8 },
    hole: { x: -8, z: 0, y: 0 },
    carrots: [
      { x: -7, z: 7, y: 0.35 },
      { x: 7, z: 7, y: 0.35 },
      { x: 0, z: -4, y: 1.85 },
    ],
    lava: [],
    platforms: [
      { x: 0, z: -4, w: 3, d: 3, top: 1.5 },
    ],
    pits: [],
    walls: [],
    obstacles: [
      { x: -5, z: 2, r: 1.2, kind: "cratera" },
      { x: 5, z: 2, r: 1.2, kind: "cratera" },
    ],
    tip: "Gravidade leve: segure o pulo e flutue. Ninguém precisa do xamã aqui — é só pular alto.",
  },
  {
    id: 4,
    name: "Toca no Alto",
    subtitle: "Só com a ajuda do xamã dá para entrar na toca",
    background: "#3d5a80",
    floorColor: "#6a994e",
    skyColor: "#bde0fe",
    gravity: 22,
    spawn: { x: 0, z: 8 },
    // A toca fica num platô alto (topo 3.0): pulo normal (1,45) não alcança,
    // nem asas (voo até 2,5). Só com caixas empilhadas ou balão do xamã.
    hole: { x: 0, z: -7.5, y: 3.0 },
    carrots: [
      { x: -6, z: 6, y: 0.35 },
      { x: 6, z: 6, y: 0.35 },
      { x: 0, z: 2, y: 0.35 },
    ],
    lava: [],
    platforms: [
      // platô alto da toca (não dá para subir pulando)
      { x: 0, z: -7.5, w: 4, d: 4, top: 3.0 },
    ],
    pits: [],
    walls: [],
    obstacles: [
      { x: -8, z: -4, r: 1, kind: "pedra" },
      { x: 8, z: -4, r: 1, kind: "pedra" },
    ],
    tip: "Dá para andar e pegar cenouras, mas a toca fica lá em cima. Só o xamã constrói o caminho: empilhe 2 caixas ou suba num balão dele.",
  },
  {
    id: 5,
    name: "Labirinto Verde",
    subtitle: "Ache o caminho até a cenoura e até a toca",
    background: "#14532d",
    floorColor: "#a7c957",
    skyColor: "#d8f3dc",
    gravity: 22,
    spawn: { x: 7, z: 8 },
    hole: { x: -8, z: 8, y: 0 },
    carrots: [
      { x: 8, z: -8, y: 0.35 },
      { x: -7, z: -7, y: 0.35 },
    ],
    lava: [],
    platforms: [],
    pits: [],
    walls: [
      // contorno do labirinto
      { x: -9.5, z: -9.5, w: 19, d: 0.6 },
      { x: -9.5, z: 8.9, w: 19, d: 0.6 },
      { x: -9.5, z: -9.5, w: 0.6, d: 19 },
      { x: 8.9, z: -9.5, w: 0.6, d: 19 },
      // paredes internas (com passagens)
      { x: -5, z: -9.5, w: 0.6, d: 3.5 },
      { x: -5, z: -3, w: 0.6, d: 5 },
      { x: 0, z: -2, w: 0.6, d: 11.5 },
      { x: 5, z: -9.5, w: 0.6, d: 1.5 },
      { x: 5, z: -6, w: 0.6, d: 8 },
      { x: -9.5, z: -5, w: 2.5, d: 0.6 },
      { x: -4, z: -5, w: 4, d: 0.6 },
    ],
    obstacles: [],
    tip: "Siga pelos corredores: a cenoura do fundo fica no canto noroeste e a toca no canto sudoeste.",
  },
];

const WORLD = { min: -9.5, max: 9.5, size: 19 };
const MAP_DURATION_SECONDS = 60;
const INTERMISSION_SECONDS = 5;
const MAX_PLAYERS = 10;
const JUMP_VELOCITY = 8;
const WINGS_MAX_Y = 2.5;

if (typeof module !== "undefined") {
  module.exports = { MAPS, WORLD, MAP_DURATION_SECONDS, INTERMISSION_SECONDS, MAX_PLAYERS, JUMP_VELOCITY, WINGS_MAX_Y };
}
