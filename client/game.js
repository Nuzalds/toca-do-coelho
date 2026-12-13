// Toca do Coelho — jogo no navegador (Three.js).
// Câmera e fundo FIXOS (não rolam): só os coelhos se movem.
// Controles: WASD/setas = andar, ESPAÇO = pular (ou VOAR, com asas: segure
// ESPAÇO para subir). Colado numa parede, SEGURE ESPAÇO para escalar
// (v15; no gelo não escala; v16: perto da parede ele gruda nela para
// escalar). No celular (v17): JOYSTICK para andar em qualquer direção,
// inclusive na diagonal — o D-pad de 4 direções saiu — e PULAR do lado
// dele. Xamã: teclas 1-5 escolhem o item, clique no chão coloca;
// SEGURAR sobre um item colocado tira ele (v16); R/Q giram a tábua
// fantasma (v15). Os itens ficam até o fim do mapa (v16). Balão com
// cordinha (v17): o coelho se prende na cordinha e voa junto, ou pula
// em cima do balão e viaja com ele. No lounge (v17): botão "Sair" volta
// para a tela inicial.
// Tábua (normal ou fina): o fantasma transparente segue o mouse/dedo e
// soltar confirma (v10).

const Game = {
  scene: null, camera: null, renderer: null,
  map: null, mapGroup: null,
  myNick: null, myRabbit: null, myAnimated: null,
  pos: { x: 0, y: 0, z: 8, vy: 0, grounded: true, hopX: 0, hopZ: 1, hopSpeed: 0, hopActive: false, svx: 0, svz: 0 },
  keys: {},
  hasCarrot: false, // visual: mostra a cenoura nas costas do coelho
  takenCarrots: new Set(), // cenouras que EU já peguei neste mapa (coleta por jogador)
  pickedThisMap: 0, // quantas cenouras eu peguei neste mapa
  myTotalCarrots: 0, // cenouras coletadas NA VIDA (v12): só sobe, nunca abaixa
  enteredHole: false, // já entrei na toca neste mapa (conta uma só vez)
  carriedCarrot: null,
  carrots: new Map(), // id -> {mesh, data}
  remotes: new Map(), // nickname -> {group, animated, x, y, z, tx, ty, tz, emote, isShaman}
  shamanObjects: new Map(), // id -> {mesh, data}
  ghost: null, // tábua/mola fantasma (v10/v17): {item, x, z, angle, mesh} ou null (v15: angle gira 360°)
  ghostLift: 0, // altura no ar do fantasma (v17, tábua e mola): 0–6 m acima do apoio
  nailMode: "red", // tipo de prego da tábua (v17): "red" fixa, "yellow" balança, "none" cai
  removeHold: null, // segurar para remover (v16): {id, mesh, startX, startY, fired, hintTimer, fireTimer} ou null
  stick: { x: 0, z: 0, active: false }, // joystick virtual (v17, celular): direção do arrasto (-1..1) + força
  balloonRide: null, // voando no balão (v17): {mode: "hang"|"top", id} ou null
  springBoost: null, // impulso da mola (v17): {at} — 0,9 s sem cortar o voo
  springLastById: {}, // última vez que cada mola lançou (cooldown de 2,5 s por mola)
  isShaman: false,
  selectedShamanItem: "tabua",
  shamanMenuOpen: false, // o menu do xamã começa recolhido (não tapa o jogo)
  shopOpen: false,
  flying: false,
  joined: false,
  previewMode: true,
  previewRabbit: null,
  lastMoveSent: 0,
  lastBurn: 0,
  lavaFlash: 0,
  // câmera que SEGUE o coelho (o mapa anda junto com ele)
  camTarget: { x: 0, y: 0, z: 8 },
  camDistFactor: 1,
  wallMeshes: [],
  lavaMeshes: [],
  cloudMeshes: [],
  occluders: [],
  music: null, // áudio da música de fundo (v6)
  musicMuted: false, // botão 🔊/🔇 no HUD; a escolha fica guardada
  musicFailed: false, // o MP3 não carregou: o jogo segue sem música
  phase: "lobby", // lobby | playing | intermission | lounge
  myEmote: null, // {kind, until} — minha dança/canto/emoticon (v7)
  floaters: [], // emoticons e notinhas flutuando em cima das cabeças (v7)
  screenVideoId: null, // vídeo do YouTube no telão do lounge (v7)
  telaoHidden: false, // fechei o telão só para mim (não para os outros)
  readyMe: false, // já cliquei em "Pronto!" no lounge (v7)
};

// A escolha de som guardada no navegador (ligado é o padrão).
try { Game.musicMuted = localStorage.getItem("toca-do-coelho-music") === "off"; } catch (e) { /* sem localStorage */ }

const SPEED = 5;
const JUMP_V = 8;
// Pulo para frente (v9): velocidade do salto andando (m/s). Com o tempo
// no ar do pulo (0,73 s), dá ~2,5 m para frente — e com a correção no ar
// (AIR_STEER) chega a 5 m/s, igual a andar no ar hoje: nenhum salto fica
// mais longo do que já era. Soltando tudo no ar, o salto encurta até
// ~1,45 m, para mirar em coisas pequenas sem passar reto por cima delas.
// No trampolim o impulso vira altura, então o coelho continua indo para
// frente, mas mais devagar (2,5 m/s).
const HOP_SPEED = 3.5;
const AIR_STEER = 1.5;
const TRAMPOLINE_HOP_SPEED = 2.5;
const WINGS_MAX_Y = 2.5;
// Mola (v17): o lançamento usa a física pura (shared/physics.js —
// springLaunchVelocityFrom). Cooldown por mola: depois de lançar, a
// mesma mola só lança de novo 2,5 s depois (P.SPRING_COOLDOWN_MS, senão
// o coelho quicava sem parar em cima dela). O impulso dura 0,9 s
// (P.SPRING_BOOST_MS: o coelho não pode cortar o voo pulando, escalando
// ou voando nesse tempo — senão perdia a altura).
// Altura do corpo do coelho para a colisão lateral (orelhas não contam):
// se o vão da coisa sólida bate nesse corpo, o coelho não passa.
const RABBIT_HEIGHT = 0.9;
// Girar a tábua fantasma (v15): cada aperto gira 15° — 24 apertos dão
// a volta completa (360°). Segurar a tecla gira sem parar.
const GHOST_ROTATE_STEP = Math.PI / 12;

// Música de fundo (v6): "Monkeys Spinning Monkeys", de Kevin MacLeod
// (incompetech.com, CC BY 3.0 — crédito na tela inicial e no README).
// O MP3 não vai para o repositório (só aceita texto): o jogo carrega do
// endereço externo, em loop. Se não carregar, o jogo segue normal.
const MUSIC_URL = "https://incompetech.com/music/royalty-free/mp3-royaltyfree/Monkeys%20Spinning%20Monkeys.mp3";

function initThree() {
  const canvas = document.getElementById("game");
  Game.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  Game.renderer.setSize(window.innerWidth, window.innerHeight);
  Game.scene = new THREE.Scene();
  Game.scene.background = new THREE.Color(0x8ecae6);
  // Câmera que SEGUE o coelho: ele fica sempre no meio da tela e o mapa
  // anda junto. Sem isso, no celular o coelho andava para fora da tela e
  // "sumia". A distância cresce em telas estreitas (retrato) para caber
  // mais mapa na tela.
  Game.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 120);
  Game.camTarget = { x: Game.pos ? Game.pos.x : 0, y: 0, z: Game.pos ? Game.pos.z : 8 };
  updateCamDistance();
  updateCamera(0);
  const light = new THREE.DirectionalLight(0xffffff, 1.1);
  light.position.set(10, 15, 10);
  // Sombras: um mapa de sombra 1024 cobrindo o mapa inteiro (±13).
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.left = -13;
  light.shadow.camera.right = 13;
  light.shadow.camera.top = 13;
  light.shadow.camera.bottom = -13;
  light.shadow.camera.near = 1;
  light.shadow.camera.far = 40;
  light.shadow.bias = -0.0005;
  Game.sunLight = light;
  Game.scene.add(light);
  const amb = new THREE.AmbientLight(0xffffff, 0.5);
  Game.ambientLight = amb;
  Game.scene.add(amb);
  Game.renderer.shadowMap.enabled = true;
  Game.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  window.addEventListener("resize", () => {
    Game.camera.aspect = window.innerWidth / window.innerHeight;
    Game.camera.updateProjectionMatrix();
    Game.renderer.setSize(window.innerWidth, window.innerHeight);
    updateCamDistance();
  });
}

// Em tela estreita (celular em pé) a câmera afasta para caber mais mapa.
// Em paisagem no celular (v17) a câmera afasta para o mapa INTEIRO caber
// na altura da tela (ver camDistanceFactor em shared/physics.js).
function updateCamDistance() {
  const aspect = window.innerWidth / window.innerHeight;
  Game.camDistFactor = window.TOCA_PHYSICS
    ? window.TOCA_PHYSICS.camDistanceFactor(aspect, isTouchDevice())
    : (aspect >= 1 ? 1 : 1 + (1 - aspect) * 1.15);
}

// A câmera persegue o coelho com suavidade (sem solavanco).
function updateCamera(dt) {
  const k = dt > 0 ? 1 - Math.exp(-dt * 6) : 1;
  Game.camTarget.x += (Game.pos.x - Game.camTarget.x) * k;
  Game.camTarget.y += (Game.pos.y - Game.camTarget.y) * k;
  Game.camTarget.z += (Game.pos.z - Game.camTarget.z) * k;
  const f = Game.camDistFactor;
  Game.camera.position.set(
    Game.camTarget.x,
    Game.camTarget.y + 12 * f,
    Game.camTarget.z + 9.5 * f
  );
  Game.camera.lookAt(Game.camTarget.x, Game.camTarget.y + 0.4, Game.camTarget.z);
}

// Paredes, plataformas e o monte da toca que ficam ENTRE a câmera e o
// coelho ficam transparentes — o coelho nunca some atrás de nada.
const _fadeRay = typeof THREE !== "undefined" ? new THREE.Raycaster() : null;
const _fadeDir = typeof THREE !== "undefined" ? new THREE.Vector3() : null;
function updateOccluders() {
  if (!Game.occluders.length || !Game.myRabbit || !_fadeRay) return;
  const target = Game.myRabbit.position;
  _fadeDir.copy(target).sub(Game.camera.position);
  const dist = _fadeDir.length();
  if (dist < 0.5) return;
  _fadeDir.normalize();
  _fadeRay.set(Game.camera.position, _fadeDir);
  _fadeRay.far = dist + 0.5;
  const hits = new Set(_fadeRay.intersectObjects(Game.occluders, false).map((h) => h.object));
  for (const mesh of Game.occluders) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const want = hits.has(mesh) ? 0.22 : 1;
    for (const m of mats) {
      if (m.transparent) m.opacity += (want - m.opacity) * 0.4;
    }
  }
}

// Prévia do coelho na tela inicial (gira devagar, num canvas próprio).
function startPreview(appearance) {
  const canvas = document.getElementById("preview");
  // No celular a prévia é mais baixa, para apelido, senha e botões
  // caberem na tela sem rolar (ver o CSS da #startScreen).
  const previewH = window.innerWidth < 600 ? 140 : 220;
  Game.previewRenderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  Game.previewRenderer.setSize(canvas.clientWidth || 520, previewH);
  Game.previewScene = new THREE.Scene();
  Game.previewScene.background = new THREE.Color(0x8ecae6);
  Game.previewCamera = new THREE.PerspectiveCamera(50, (canvas.clientWidth || 520) / previewH, 0.1, 100);
  Game.previewCamera.position.set(0, 1.6, 3.6);
  Game.previewCamera.lookAt(0, 0.6, 0);
  const light = new THREE.DirectionalLight(0xffffff, 1.1);
  light.position.set(2, 4, 3);
  Game.previewScene.add(light);
  Game.previewScene.add(new THREE.AmbientLight(0xffffff, 0.5));
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 32),
    new THREE.MeshStandardMaterial({ color: 0x7fb069 })
  );
  disc.rotation.x = -Math.PI / 2;
  Game.previewScene.add(disc);
  const built = buildRabbit(appearance, false);
  Game.previewRabbit = built.group;
  Game.previewScene.add(built.group);
  Game.previewMode = true;
  const clock = new THREE.Clock();
  (function loop() {
    if (!Game.previewMode) return;
    requestAnimationFrame(loop);
    Game.previewRabbit.rotation.y += clock.getDelta() * 0.8;
    Game.previewRenderer.render(Game.previewScene, Game.previewCamera);
  })();
}

function refreshPreview(appearance) {
  if (!Game.previewRabbit || !Game.previewScene) return;
  Game.previewScene.remove(Game.previewRabbit);
  const built = buildRabbit(appearance, false);
  Game.previewRabbit = built.group;
  Game.previewScene.add(built.group);
}

function enterGame(map, appearance) {
  setupGameScene(map, appearance);
}

// Monta a cena 3D e entra no jogo (partida ou lounge): câmera, luz,
// coelho, HUD e controles. Usado pelo enterGame e pelo enterLounge.
function setupGameScene(map, appearance) {
  Game.previewMode = false;
  initThree();
  Game.map = map;
  Game.scene.background = new THREE.Color(map.skyColor);
  loadMap(map);
  const built = buildRabbit(appearance, Game.isShaman);
  Game.myRabbit = built.group;
  Game.myAnimated = built.animated;
  Game.pos = { x: map.spawn.x, y: 0, z: map.spawn.z, vy: 0, grounded: true, hopActive: false, hopX: 0, hopZ: 1, hopSpeed: 0, svx: 0, svz: 0 };
  Game.myRabbit.position.set(Game.pos.x, 0, Game.pos.z);
  // a câmera começa já no coelho (não atravessa o mapa no 1º quadro)
  Game.camTarget = { x: Game.pos.x, y: 0, z: Game.pos.z };
  Game.scene.add(Game.myRabbit);
  Game.joined = true;
  startMusic(); // a música só começa depois de entrar no jogo (o navegador só deixa tocar som depois de um toque)
  if (typeof TocaSounds !== "undefined") TocaSounds.unlock(); // destrava os efeitos sonoros (v11) — já houve um gesto (entrar no jogo)
  document.getElementById("startScreen").style.display = "none";
  document.getElementById("gameContainer").style.display = "block";
  document.getElementById("hud").style.display = "flex";
  // Controles de toque só aparecem em telas de toque (celular/tablet);
  // no computador eles ficam escondidos e não atrapalham teclado/mouse.
  if (isTouchDevice()) document.getElementById("touchControls").style.display = "flex";
  bindKeys();
  bindTouch();
  Game.clock = new THREE.Clock();
  requestAnimationFrame(animate);
}

// ---------- lounge (v7) ----------
// Entra no lounge: a salinha depois do último mapa, com o vencedor, o
// chat, o telão e os emotes. Pode acontecer no meio da partida (o último
// mapa acabou) ou ao entrar no jogo (a sala já estava no lounge).
function enterLounge(data) {
  Game.phase = "lounge";
  Game.isShaman = false; // no lounge ninguém é xamã (o menu some)
  Game.telaoHidden = false;
  Game.readyMe = false;
  if (!Game.joined) {
    // Entrei direto no lounge (a sala já estava descansando).
    setupGameScene(data.map, Game.myAppearance || {});
    // Nasce junto com os outros, em roda no tapete (o servidor já
    // espalhou as posições; a primeira atualização de estado ajusta).
    Game.pos = { x: data.map.spawn.x, y: 0, z: data.map.spawn.z, vy: 0, grounded: true, hopActive: false, hopX: 0, hopZ: 1, hopSpeed: 0, svx: 0, svz: 0 };
    Game.myRabbit.position.set(Game.pos.x, 0, Game.pos.z);
    Game.camTarget = { x: Game.pos.x, y: 0, z: Game.pos.z };
  } else {
    // A partida acabou e todo mundo foi para o lounge.
    Game.map = data.map;
    loadMap(data.map);
    Game.pos = { x: data.map.spawn.x, y: 0, z: data.map.spawn.z, vy: 0, grounded: true, hopActive: false, hopX: 0, hopZ: 1, hopSpeed: 0, svx: 0, svz: 0 };
    Game.camTarget = { x: Game.pos.x, y: 0, z: Game.pos.z };
    detachBalloonRide(); // no lounge ninguém voa no balão
    dropCarriedCarrot();
    Game.hasCarrot = false;
    Game.takenCarrots = new Set();
    Game.pickedThisMap = 0;
    Game.enteredHole = false;
    rebuildMyRabbit(); // tira o visual de xamã (no lounge ninguém é xamã)
  }
  // O placar de fim de mapa some: o lounge mostra o placar final.
  document.getElementById("scoreboard").style.display = "none";
  document.getElementById("lounge").style.display = "block";
  document.getElementById("chatLog").innerHTML = "";
  updateLoungePanel(data.scoreboard || [], data.winner, data.countdown);
  updateShamanMenu();
  updateHud({ lounge: true, loungeTimeLeft: data.countdown });
  if (data.screenVideoId) setScreen(data.screenVideoId, data.screenBy);
  toast(`Fim de jogo! Campeão: ${data.winner || "—"} — bem-vindo ao lounge!`);
}

// Preenche o painel do lounge: vencedor, placar final e contagem.
function updateLoungePanel(board, winner, countdown) {
  const w = document.getElementById("loungeWinner");
  if (w) w.textContent = winner ? `🏆 Vencedor da partida: ${winner}!` : "Fim de jogo!";
  const b = document.getElementById("loungeBoard");
  if (b) {
    let html = `<table><tr><th>#</th><th>Coelho</th><th>Pontos</th><th>Média</th><th>Cenouras</th><th>Total 🥕</th></tr>`;
    for (const row of board || []) {
      const medal = row.posicao === 1 ? "👑 " : "";
      html += `<tr class="${row.posicao === 1 ? "leader" : ""}"><td>${row.posicao}º</td><td>${medal}${row.nickname}</td><td>${row.pontos}</td><td>${row.media}</td><td>${row.cenouras}</td><td>${row.totalCarrots || 0}</td></tr>`;
    }
    html += `</table>`;
    // Meu total vitalício (v12) no lounge — mesmo que eu não esteja no placar.
    html += `<p>🥕 Seu total de cenouras coletadas: <b>${Game.myTotalCarrots || 0}</b></p>`;
    b.innerHTML = html;
  }
  updateLoungeCountdown(countdown);
  updateReadyButton();
}

// RANKING GERAL (v12): mostra a lista dos 10 que mais coletaram
// cenouras na vida, com a minha posição marcada. O painel fica por cima
// do jogo e fecha com o botão "Fechar".
function showRanking(list) {
  const panel = document.getElementById("rankingPanel");
  const body = document.getElementById("rankingBody");
  if (!panel || !body) return;
  let html = `<table><tr><th>#</th><th>Coelho</th><th>Total de cenouras 🥕</th></tr>`;
  if (!list.length) html += `<tr><td colspan="3">Ninguém coletou cenoura ainda — seja o primeiro!</td></tr>`;
  for (let i = 0; i < list.length; i++) {
    const row = list[i];
    const mine = row.nickname === Game.myNick ? " class=\"leader\"" : "";
    const medal = i === 0 ? "👑 " : i === 1 ? "🥈 " : i === 2 ? "🥉 " : "";
    html += `<tr${mine}><td>${i + 1}º</td><td>${medal}${row.nickname}${mine ? " (você)" : ""}</td><td>${row.totalCarrots}</td></tr>`;
  }
  html += `</table><p>🥕 Seu total: <b>${Game.myTotalCarrots || 0}</b> cenouras coletadas.</p>`;
  body.innerHTML = html;
  panel.style.display = "block";
}

function requestRanking() {
  if (typeof TocaSocket !== "undefined") TocaSocket.send({ type: "ranking" });
}

function updateLoungeCountdown(seconds) {
  const el = document.getElementById("loungeCountdown");
  if (el && seconds !== undefined && seconds !== null) {
    el.textContent = `Próxima partida em ${seconds}s — ou quando todos clicarem em "Pronto!".`;
  }
}

function updateReadyButton() {
  const btn = document.getElementById("btnReady");
  if (!btn) return;
  btn.textContent = Game.readyMe ? "✅ Pronto! (clique para cancelar)" : "✅ Pronto!";
  btn.classList.toggle("ready", Game.readyMe);
}

function loadMap(map) {
  if (Game.mapGroup) Game.scene.remove(Game.mapGroup);
  Game.mapGroup = buildMapGroup(map);
  Game.scene.add(Game.mapGroup);
  // o céu de fundo e a luz seguem o mapa (antes ficava o céu do mapa 1)
  Game.scene.background = new THREE.Color(map.skyColor);
  applyMapLighting(map);
  Game.wallMeshes = Game.mapGroup.userData.wallMeshes || [];
  Game.lavaMeshes = Game.mapGroup.userData.lavaMeshes || [];
  Game.cloudMeshes = Game.mapGroup.userData.clouds || [];
  Game.occluders = Game.mapGroup.userData.occluders || [];
  for (const c of Game.carrots.values()) Game.scene.remove(c.mesh);
  Game.carrots.clear();
  for (const o of Game.shamanObjects.values()) Game.scene.remove(o.mesh);
  Game.shamanObjects.clear();
}

// ---------- música de fundo (v6) ----------
function startMusic() {
  if (Game.musicFailed) return;
  if (Game.music) {
    if (!Game.musicMuted) Game.music.play().catch(() => { Game.musicFailed = true; });
    return;
  }
  try {
    const audio = new Audio(MUSIC_URL);
    audio.loop = true;
    audio.volume = 0.4; // baixo/médio, sem estourar
    audio.preload = "auto";
    // Se o endereço não carregar (sem internet lá fora), o jogo segue
    // normal e sem erro — só fica sem música.
    audio.addEventListener("error", () => { Game.musicFailed = true; });
    Game.music = audio;
    if (!Game.musicMuted) audio.play().catch(() => { Game.musicFailed = true; });
  } catch (e) {
    Game.musicFailed = true;
  }
  updateMusicButton();
}

function toggleMusic() {
  Game.musicMuted = !Game.musicMuted;
  try { localStorage.setItem("toca-do-coelho-music", Game.musicMuted ? "off" : "on"); } catch (e) { /* sem localStorage */ }
  if (Game.music && !Game.musicFailed) {
    if (Game.musicMuted) Game.music.pause();
    else Game.music.play().catch(() => { Game.musicFailed = true; });
  }
  updateMusicButton();
}

function updateMusicButton() {
  const b = document.getElementById("btnMusic");
  if (!b) return;
  b.textContent = Game.musicMuted ? "🔇" : "🔊";
  b.title = Game.musicMuted ? "Ligar a música" : "Desligar a música";
}
if (typeof document !== "undefined") {
  const btnMusic = document.getElementById("btnMusic");
  if (btnMusic) btnMusic.onclick = toggleMusic;
  updateMusicButton();
}

// Luz do sol e luz ambiente de cada mapa (cor/intensidade vêm de
// server/maps.js — o Mar de Lava é quente e alaranjado).
function applyMapLighting(map) {
  if (!Game.sunLight || !Game.ambientLight) return;
  const sun = map.sun || { color: "#ffffff", intensity: 1.1 };
  const amb = map.ambient || { color: "#ffffff", intensity: 0.5 };
  Game.sunLight.color.set(sun.color);
  Game.sunLight.intensity = sun.intensity;
  Game.ambientLight.color.set(amb.color);
  Game.ambientLight.intensity = amb.intensity;
}

function syncCarrots(carrots) {
  const seen = new Set();
  for (const c of carrots) {
    if (Game.takenCarrots.has(c.id)) {
      // Eu já peguei esta neste mapa: ela some SÓ para mim — os outros
      // ainda veem e podem pegar a mesma (coleta por jogador).
      const taken = Game.carrots.get(c.id);
      if (taken) { Game.scene.remove(taken.mesh); Game.carrots.delete(c.id); }
      continue;
    }
    seen.add(c.id);
    const existing = Game.carrots.get(c.id);
    if (c.taken) {
      if (existing) { Game.scene.remove(existing.mesh); Game.carrots.delete(c.id); }
      continue;
    }
    if (existing) {
      existing.mesh.position.set(c.x, c.y, c.z);
      existing.data = c;
    } else {
      // A dourada (v11) tem malha própria: dourada, brilhando, com anel.
      const mesh = c.golden ? buildGoldenCarrotMesh() : buildCarrotMesh();
      mesh.position.set(c.x, c.y, c.z);
      Game.scene.add(mesh);
      Game.carrots.set(c.id, { mesh, data: c });
    }
  }
  for (const [id, c] of Game.carrots) {
    if (!seen.has(id)) { Game.scene.remove(c.mesh); Game.carrots.delete(id); }
  }
}

function syncObjects(objects) {
  const seen = new Set();
  for (const o of objects) {
    seen.add(o.id);
    const existing = Game.shamanObjects.get(o.id);
    if (!existing) {
      const mesh = buildShamanObjectMesh(o);
      Game.scene.add(mesh);
      // (v17, tábua com física): a tábua sem prego CAI e gira (simulada
      // quadro a quadro, ver plankSimState) e a de prego amarelo BALANÇA
      // em volta do prego — a malha é atualizada no loop (ver animate),
      // não aqui. O estado da simulação fica guardado na entrada.
      Game.shamanObjects.set(o.id, { mesh, data: o, sim: plankSimState(o, Date.now()) });
    } else if (existing.data.bottom !== o.bottom || existing.data.top !== o.top || nailKey(existing.data.nail) !== nailKey(o.nail) || existing.data.restBottom !== o.restBottom || existing.data.placedAt !== o.placedAt) {
      if (o.item === "balao" || o.ridesBalloon) {
        // Balão subindo / tábua no balão (v10): a posição é atualizada
        // quadro a quadro no loop (ver animate) — só guarda o dado novo,
        // sem redesenhar a malha (senão ela tremia 1x por segundo, a cada
        // atualização do servidor).
        existing.data = o;
      } else if ((o.item === "tabua" || o.item === "tabua-fina") && !o.nail) {
        // Tábua sem prego que mudou de lugar (v17): a queda recomeçou
        // (o apoio de baixo sumiu) — só guarda o dado novo e reinicia a
        // simulação da queda (a malha é atualizada no loop).
        existing.data = o;
        existing.sim = plankSimState(o, Date.now());
      } else {
        // A peça DESCEU (a peça de baixo expirou e o apoio sumiu): redesenha
        // no lugar novo, em vez de deixar a malha antiga flutuando no ar.
        Game.scene.remove(existing.mesh);
        const mesh = buildShamanObjectMesh(o);
        Game.scene.add(mesh);
        Game.shamanObjects.set(o.id, { mesh, data: o, sim: plankSimState(o, Date.now()) });
      }
    }
  }
  for (const [id, o] of Game.shamanObjects) {
    if (!seen.has(id)) { Game.scene.remove(o.mesh); Game.shamanObjects.delete(id); }
  }
}

// Chave do prego para comparar (v17): o servidor manda um objeto novo
// a cada sincronização — comparar por referência redesenharia a tábua a
// cada segundo. Compara o conteúdo (cor + posição).
function nailKey(n) {
  if (!n) return "";
  return (n.color || "") + ":" + (n.dx || 0) + ":" + (n.dz || 0);
}

// Descritor do balanço da tábua de prego amarelo (v17): o ponto do prego
// no mundo, a direção da tábua, o topo no prego, a amplitude e a
// velocidade — o mesmo que o platformTopAt usa (ver shared/physics.js).
// A amplitude vem da folga abaixo do prego até o apoio (sem folga, quase
// não balança — gangorra no chão; com folga, balança até 0,6 rad). É
// determinístico do estado do jogo: todo mundo vê o mesmo balanço.
function swingDesc(o) {
  const P = window.TOCA_PHYSICS;
  const d = o.data;
  if (!d.nail || d.nail.color !== "yellow" || d.ridesBalloon) return null;
  const isThin = d.item === "tabua-fina";
  const len = isThin ? 4.5 : 3;
  const h = isThin ? 0.15 : 0.2;
  const a = d.angle || 0;
  const c = Math.cos(a), s = Math.sin(a);
  // o prego, em coordenadas do mundo: o centro da tábua + o deslocamento
  // local (dx, dz) girado pelo ângulo da tábua (mesma conta do
  // pushOutOfBox em shared/physics.js).
  const pivotX = d.x + (d.nail.dx || 0) * c + (d.nail.dz || 0) * s;
  const pivotZ = d.z - (d.nail.dx || 0) * s + (d.nail.dz || 0) * c;
  // a ponta mais longe do prego (o raio do balanço)
  const radius = Math.max(Math.abs(len / 2 - (d.nail.dx || 0)), Math.abs(-len / 2 - (d.nail.dx || 0)));
  // a folga abaixo do prego: a altura do prego (bottom + h/2) menos o
  // apoio embaixo dele (sem contar a própria tábua).
  const support = supportBelowPoint(pivotX, pivotZ, d.id, Date.now());
  const clearance = (d.bottom || 0) + h / 2 - support;
  return {
    pivotX, pivotZ, axisX: c, axisZ: -s,
    top0: (d.bottom || 0) + h,
    h, amp: P.plankSwingAmp(clearance, radius), rate: P.PLANK_SWING_RATE,
    placedAt: d.placedAt || Date.now(),
  };
}

// O apoio embaixo do ponto (x, z) (v17): o topo mais alto entre as
// plataformas do mapa e as peças do xamã — sem contar a peça exceptId
// (a própria tábua que está balançando). A tábua caindo não conta (está
// se mexendo). Usado para a amplitude do balanço do prego amarelo.
function supportBelowPoint(x, z, exceptId, nowMs) {
  const P = window.TOCA_PHYSICS;
  let best = 0;
  for (const p of Game.map.platforms || []) {
    if (Math.abs(x - p.x) <= p.w / 2 + 0.2 && Math.abs(z - p.z) <= p.d / 2 + 0.2) {
      if (p.top > best) best = p.top;
    }
  }
  for (const o of Game.shamanObjects.values()) {
    if (o.data.id === exceptId) continue;
    let top = o.data.top;
    if (o.data.item === "balao") top = P.balloonTopAt(o.data.placedAt || nowMs, nowMs);
    else if (o.sim && o.sim.kind === "fall") continue; // caindo: não é apoio
    else if (o.sim && o.sim.kind === "swing") top = (o.data.bottom || 0) + (o.data.item === "tabua-fina" ? 0.15 : 0.2);
    else if (o.data.ridesBalloon) {
      const bal = Game.shamanObjects.get(o.data.ridesBalloon);
      if (bal) top = P.balloonTopAt(bal.data.placedAt || nowMs, nowMs) + (o.data.item === "tabua-fina" ? 0.15 : 0.2);
    }
    const size = o.data.item === "tabua" ? { w: 3, d: 0.8 } : o.data.item === "tabua-fina" ? { w: 4.5, d: 0.5 } : o.data.item === "caixa" ? { w: 1, d: 1 } : o.data.item === "balao" ? { w: 0.9, d: 0.9 } : { w: 1.2, d: 1.2 };
    if (P.pointInBox(x, z, { x: o.data.x, z: o.data.z, w: size.w, d: size.d, angle: o.data.angle || 0 })) {
      if (top > best) best = top;
    }
  }
  return best;
}

// Estado da simulação da tábua (v17): para a tábua sem prego, o ponto de
// onde ela cai (bottom) e o ângulo de giro; para a de prego amarelo, o
// ângulo do balanço (calculado no loop). A tábua de prego vermelho e as
// outras peças não se mexem (sim null).
function plankSimState(o, nowMs) {
  if (o.item !== "tabua" && o.item !== "tabua-fina") return null;
  if (o.nail && o.nail.color === "yellow") return { kind: "swing" };
  if (o.nail) return null;
  return { kind: "fall", bottom: o.bottom || 0, restBottom: o.restBottom !== undefined ? o.restBottom : 0, angle: o.angle || 0, placedAt: o.placedAt || nowMs };
}

// Coisas SÓLIDAS para a colisão lateral (v6): plataformas do mapa, peças
// do xamã e trampolim. O balão flutua e não bloqueia o lado.
// (v17) A tábua sem prego CAINDO e a de prego amarelo BALANÇANDO usam a
// posição do MOMENTO (a simulação, ver plankSimState) — não o topo
// guardado. A tábua caindo ainda não pousou: o vão dela é o vão da
// posição atual da queda (bottom da queda + altura). A tábua amarela
// balança em volta do prego: o vão dela é o vão do retângulo girado
// (aproximado pelo vão da tábua na posição do prego + a altura do balanço).
function solidBoxes() {
  const list = [];
  for (const p of Game.map.platforms || []) {
    list.push({ x: p.x, z: p.z, w: p.w, d: p.d, bottom: 0, top: p.top });
  }
  const P = window.TOCA_PHYSICS;
  for (const o of Game.shamanObjects.values()) {
    // Tábua no balão (v10): o vão sólido sobe com o balão — usa o topo
    // atual (quadro a quadro), não o topo guardado (que o servidor só
    // atualiza 1x por segundo).
    let bottom = o.data.bottom || 0, top = o.data.top;
    if (o.data.ridesBalloon) {
      const bal = Game.shamanObjects.get(o.data.ridesBalloon);
      if (bal) {
        bottom = P.balloonTopAt(bal.data.placedAt || Date.now(), Date.now()) + Math.sin(Date.now() / 500) * 0.2;
        top = bottom + (o.data.item === "tabua-fina" ? 0.15 : 0.2);
      }
    } else if ((o.data.item === "tabua" || o.data.item === "tabua-fina") && o.sim) {
      // (v17) Tábua caindo ou balançando: o vão é o da simulação agora.
      const now = Date.now();
      if (o.sim.kind === "fall") {
        bottom = P.plankFallY(o.sim.bottom, o.sim.restBottom, (now - o.sim.placedAt) / 1000);
        top = bottom + (o.data.item === "tabua-fina" ? 0.15 : 0.2);
      } else if (o.sim.kind === "swing") {
        const h = o.data.item === "tabua-fina" ? 0.15 : 0.2;
        const sw = swingDesc(o);
        // o balanço abaixa as pontas da tábua: o vão é o do ponto do prego
        // (a tábua gira em volta dele) — o fundo é o ponto mais baixo da
        // ponta, o topo é o topo do prego + a altura da tábua.
        const halfLen = (o.data.item === "tabua-fina" ? 4.5 : 3) / 2;
        const theta = sw ? P.plankSwingAngle(Math.max(0, (now - (sw.placedAt || now)) / 1000), sw.amp, sw.rate) : 0;
        bottom = (o.data.bottom || 0) - Math.abs(Math.sin(theta)) * halfLen;
        top = (o.data.bottom || 0) + h;
      }
    }
    if (o.data.item === "tabua") list.push({ x: o.data.x, z: o.data.z, w: 3, d: 0.8, bottom, top, angle: o.data.angle || 0 });
    else if (o.data.item === "tabua-fina") list.push({ x: o.data.x, z: o.data.z, w: 4.5, d: 0.5, bottom, top, angle: o.data.angle || 0 });
    else if (o.data.item === "caixa") list.push({ x: o.data.x, z: o.data.z, w: 1, d: 1, bottom, top });
    // Trampolim (v7): empilha como as outras — o vão sólido é o da altura
    // onde ele foi colocado (bottom/top do servidor), não o do chão.
    else if (o.data.item === "trampolim") list.push({ x: o.data.x, z: o.data.z, w: 1.2, d: 1.2, bottom, top });
  }
  return list;
}

function allPlatforms() {
  const list = (Game.map.platforms || []).map((p) => ({ x: p.x, z: p.z, w: p.w, d: p.d, top: p.top }));
  const P = window.TOCA_PHYSICS;
  for (const o of Game.shamanObjects.values()) {
    // (v17) A mola NÃO é plataforma: o coelho não pousa nela — ao
    // encostar, ela LANÇA (ver o teste da mola). Se ela entrasse aqui,
    // o coelho pousava em cima dela e nunca voava.
    if (o.data.item === "mola") continue;
    // Balão SOBE (v10): o topo é calculado da idade dele (placedAt), mais
    // o balanço de sempre (±0,2). Tábua no balão (ridesBalloon) sobe junto
    // com ele — o topo dela é o topo do balão agora (também com balanço).
    let top = o.data.top;
    if (o.data.item === "balao") {
      top = P.balloonTopAt(o.data.placedAt || Date.now(), Date.now()) + Math.sin(Date.now() / 500) * 0.2;
    } else if (o.data.ridesBalloon) {
      const bal = Game.shamanObjects.get(o.data.ridesBalloon);
      // O topo da tábua é o topo do balão agora + a altura da tábua.
      const h = o.data.item === "tabua-fina" ? 0.15 : 0.2;
      if (bal) top = P.balloonTopAt(bal.data.placedAt || Date.now(), Date.now()) + Math.sin(Date.now() / 500) * 0.2 + h;
    } else if ((o.data.item === "tabua" || o.data.item === "tabua-fina") && o.sim) {
      // (v17) Tábua caindo ou balançando: o topo é o da simulação agora.
      // Caindo: o topo da queda agora (não dá para pousar numa tábua que
      // ainda está caindo — ela está se mexendo; quando pousar, o topo é
      // o descanso + altura). Balançando: o topo DEPENDE de onde o coelho
      // está na tábua (o landingTop calcula por ponto, ver platformTopAt)
      // — aqui vai o topo do ponto do prego (o mais alto).
      const now = Date.now();
      if (o.sim.kind === "fall") {
        top = P.plankFallY(o.sim.bottom, o.sim.restBottom, (now - o.sim.placedAt) / 1000) + (o.data.item === "tabua-fina" ? 0.15 : 0.2);
      } else if (o.sim.kind === "swing") {
        top = (o.data.bottom || 0) + (o.data.item === "tabua-fina" ? 0.15 : 0.2);
      }
    }
    const size = o.data.item === "tabua" ? { w: 3, d: 0.8 } : o.data.item === "tabua-fina" ? { w: 4.5, d: 0.5 } : o.data.item === "caixa" ? { w: 1, d: 1 } : o.data.item === "balao" ? { w: 0.9, d: 0.9 } : { w: 1.2, d: 1.2 };
    // (v17) O landingTop calcula o topo por ponto para a tábua (ver
    // platformTopAt): a entrada precisa de bottom, nail, restBottom e
    // placedAt — e do swing (prego amarelo) para o balanço.
    const entry = { x: o.data.x, z: o.data.z, w: size.w, d: size.d, top, kind: o.data.item, angle: o.data.angle || 0, id: o.data.id, bottom: o.data.bottom || 0, nail: o.data.nail || null, restBottom: o.data.restBottom !== undefined ? o.data.restBottom : 0, placedAt: o.data.placedAt || 0 };
    if (o.sim && o.sim.kind === "swing") entry.swing = swingDesc(o);
    list.push(entry);
  }
  return list;
}

// Apoio embaixo do ponto (x, z) no cliente (para o fantasma da tábua):
// o topo mais alto entre as plataformas do mapa e as peças do xamã.
// (v15: tábua girada conta com o retângulo girado dela.)
function supportTopAtClient(x, z) {
  let best = 0;
  const P = window.TOCA_PHYSICS;
  for (const p of allPlatforms()) {
    if (P.pointInBox(x, z, p)) {
      if (p.top > best) best = p.top;
    }
  }
  return best;
}

// Direção do movimento agora: WASD/setas no computador ou JOYSTICK no
// celular (v17 — o D-pad de 4 direções saiu: o joystick deixa andar em
// QUALQUER direção, inclusive na diagonal). Devolve {x, z} normalizada
// + a força (1 no teclado; no joystick, o quanto o botão está puxado),
// ou null se o coelho está parado. O joystick manda quando está ativo
// (segurando o botão); senão, valem as teclas.
function moveInput() {
  let dx = 0, dz = 0;
  if (Game.keys["w"] || Game.keys["arrowup"]) dz -= 1;
  if (Game.keys["s"] || Game.keys["arrowdown"]) dz += 1;
  if (Game.keys["a"] || Game.keys["arrowleft"]) dx -= 1;
  if (Game.keys["d"] || Game.keys["arrowright"]) dx += 1;
  if (Game.stick && Game.stick.active) {
    const s = window.TOCA_PHYSICS
      ? window.TOCA_PHYSICS.stickDirection(Game.stick.x, Game.stick.z)
      : null;
    if (s) return { x: s.x, z: s.z, mag: s.mag };
    if (Game.stick.active) return null; // joystick segurado na zona morta: parado
  }
  const len = Math.hypot(dx, dz);
  if (len === 0) return null;
  return { x: dx / len, z: dz / len, mag: 1 };
}

function moveInputDir() {
  const input = moveInput();
  if (!input) return null;
  return { x: input.x, z: input.z };
}

// PULAR (v9): ANDANDO, o coelho salta PARA FRENTE, na direção em que está
// indo — um arco, como um coelho de verdade (o impulso fica guardado em
// hopX/hopZ e o loop usa ele enquanto o coelho estiver no ar). PARADO, o
// pulo é o de sempre: reto para cima, no lugar. Com asas, ESPAÇO voa —
// não pula (o voo é tratado no loop). A ESCALADA de parede (v15) não é
// mais aqui: o pulo de parede de apertar várias vezes (v9) não funcionou
// para a dona — agora é SEGURAR o PULAR colado na parede, no loop
// (ver animate): enquanto segurar, o coelho sobe sem parar.
// (v17, balão com cordinha): pendurado na cordinha, o PULAR SOLTA o
// coelho (ele cai de onde está, com um pulinho). Perto da cordinha de um
// balão (embaixo da cesta), o PULAR PRENDE o coelho nela — ele voa junto
// com o balão subindo. Quem já está perto do topo do balão pula normal e
// pousa EM CIMA dele, viajando com ele também.
function doJump() {
  // Soltar da cordinha: pendurado, o PULAR solta (com um pulinho).
  if (Game.balloonRide && Game.balloonRide.mode === "hang") {
    Game.balloonRide = null;
    Game.pos.vy = 4;
    Game.pos.grounded = false;
    if (typeof TocaSounds !== "undefined") TocaSounds.playJump();
    return;
  }
  if (hasWings()) return;
  // Em cima do balão, o PULAR pula DE VERDADE (sai voando da cesta): a
  // carona acaba antes do pulo, senão o balão segurava o coelho no alto.
  if (Game.balloonRide && Game.balloonRide.mode === "top") {
    detachBalloonRide();
  }
  // Prender na cordinha: embaixo da cesta de um balão, o PULAR prende.
  const bal = nearestBalloonForHang();
  if (bal) {
    Game.balloonRide = { mode: "hang", id: bal.id };
    Game.pos.vy = 0;
    Game.pos.hopActive = false;
    toast("🎈 Você se prendeu na cordinha do balão! Aperte PULAR para soltar.");
    return;
  }
  const dir = moveInputDir();
  if (!Game.pos.grounded) return;
  if (dir) {
    Game.pos.hopX = dir.x; Game.pos.hopZ = dir.z;
    Game.pos.hopSpeed = HOP_SPEED; Game.pos.hopActive = true;
  } else {
    Game.pos.hopActive = false;
  }
  Game.pos.vy = JUMP_V;
  Game.pos.grounded = false;
  if (typeof TocaSounds !== "undefined") TocaSounds.playJump(); // som de pulo (v11)
}

// O balão cuja cordinha o coelho pode pegar agora (v17): o mais perto
// que esteja embaixo da cesta dele — ou null quando nenhum serve.
function nearestBalloonForHang() {
  const P = window.TOCA_PHYSICS;
  if (!P) return null;
  const now = Date.now();
  let best = null, bestD = Infinity;
  for (const o of Game.shamanObjects.values()) {
    if (o.data.item !== "balao") continue;
    const top = P.balloonTopAt(o.data.placedAt || now, now) + Math.sin(now / 500) * 0.2;
    if (!P.nearBalloonString(Game.pos.x, Game.pos.z, Game.pos.y, o.data, top)) continue;
    const d = Math.hypot(Game.pos.x - o.data.x, Game.pos.z - o.data.z);
    if (d < bestD) { bestD = d; best = { id: o.data.id, top }; }
  }
  return best;
}

// Solta da carona no balão (o coelho cai de onde está).
function detachBalloonRide() {
  Game.balloonRide = null;
}

function bindKeys() {
  // Som de clique (v11): qualquer botão clicado faz um "blip" — vale
  // para o menu do xamã, a loja, o lounge e a tela inicial. O clique no
  // canvas (colocar item do xamã) não é botão e não faz som.
  // Fase de CAPTURA (true): o som toca ANTES do botão agir — senão o
  // botão de mudo desligaria o som antes do "blip" e o clique nele
  // ficaria mudo.
  document.addEventListener("click", (e) => {
    if (e.target && e.target.closest && e.target.closest("button") && typeof TocaSounds !== "undefined") TocaSounds.playClick();
  }, true);
  document.addEventListener("keydown", (e) => {
    // Digitando no chat ou no telão: as teclas são texto, não comando do
    // jogo (sem isso, escrever "w" no chat andava o coelho e ESPAÇO pulava).
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    const k = e.key.toLowerCase();
    Game.keys[k] = true;
    if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
    if (k === " " && Game.joined && !Game.keys._spaceHeld) {
      Game.keys._spaceHeld = true;
      doJump(); // pulo (sem asas) — com asas, segurar ESPAÇO voa (tratado no loop)
    }
    // Girar a tábua fantasma (v15): R gira 15° para um lado, Q para o
    // outro — segurar gira sem parar (o teclado repete). Só vale com o
    // fantasma na tela (xamã com tábua escolhida e mirando).
    if ((k === "r" || k === "q") && Game.ghost) {
      rotateGhost(k === "r" ? GHOST_ROTATE_STEP : -GHOST_ROTATE_STEP);
    }
    // Tipo de prego (v17): N troca vermelho → amarelo → sem prego →
    // vermelho... Só vale com tábua escolhida (o prego é da tábua).
    if (k === "n" && Game.isShaman && isPlankItem(Game.selectedShamanItem)) {
      cycleNailMode();
    }
    // Altura do fantasma (v17): a rodinha do mouse levanta/abaixa o
    // fantasma (ver o listener de "wheel" no canvas) — não é tecla.
    if (Game.isShaman) {
      const items = window.TOCA_ITEMS ? window.TOCA_ITEMS.SHAMAN_ITEMS : [];
      const it = items.find((i) => i.key === k);
      if (it) selectShamanItem(it.id);
    }
  });
  document.addEventListener("keyup", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    const k = e.key.toLowerCase();
    Game.keys[k] = false;
    if (k === " ") Game.keys._spaceHeld = false;
  });
  const canvas = document.getElementById("game");
  // Altura do fantasma (v17): a rodinha do mouse levanta/abaixa o
  // fantasma 0,5 m de cada vez (tábua ou mola no ar). Só vale com o
  // fantasma na tela (xamã com tábua/mola escolhida e mirando).
  canvas.addEventListener("wheel", (e) => {
    if (!Game.ghost) return;
    e.preventDefault();
    changeGhostLift(e.deltaY < 0 ? 0.5 : -0.5);
  }, { passive: false });
  // Xamã (v10): tábua fantasma — o fantasma segue o mouse; soltar o
  // botão confirma (a tábua fica da cor, com o prego). Item que não é
  // tábua continua colocando no clique de sempre.
  canvas.addEventListener("mousemove", (e) => {
    // Segurar para remover (v16): arrastar para longe cancela o segurar.
    if (Game.removeHold && Math.hypot(e.clientX - Game.removeHold.startX, e.clientY - Game.removeHold.startY) > REMOVE_MOVE_PX) cancelRemoveHold();
    if (Game.isShaman && Game.joined && isGhostItem(Game.selectedShamanItem)) {
      const p = groundPoint(e.clientX, e.clientY);
      if (p) showGhost(p.x, p.z);
    } else {
      hideGhost();
    }
  });
  canvas.addEventListener("mousedown", (e) => {
    if (Game.isShaman && Game.joined) {
      // Segurar para remover (v16): o mouse desceu sobre um item — pode
      // ser um segurar (remove) ou um clique rápido (coloca, como sempre).
      const hit = objectAt(e.clientX, e.clientY);
      if (hit) startRemoveHold(hit, e.clientX, e.clientY);
      if (isGhostItem(Game.selectedShamanItem)) {
        const p = groundPoint(e.clientX, e.clientY);
        if (p) showGhost(p.x, p.z);
      }
    }
  });
  canvas.addEventListener("mouseup", (e) => {
    // Segurar para remover (v16): se o segurar removeu o item, este
    // mouseup não coloca nada — senão nascia um item em cima do que
    // acabou de sair. Cancela o segurar antes de tudo, para nenhum
    // temporizador ficar correndo depois que o mouse já soltou.
    const fired = Game.removeHold && Game.removeHold.fired;
    cancelRemoveHold();
    if (fired) return;
    if (!Game.isShaman || !Game.joined || !Game.selectedShamanItem) return;
    if (isGhostItem(Game.selectedShamanItem)) {
      const p = groundPoint(e.clientX, e.clientY);
      if (p) showGhost(p.x, p.z);
      confirmGhost();
    } else {
      placeShamanAt(e.clientX, e.clientY);
    }
  });
  // Toque no chão também coloca o item do xamã (celular/tablet). Com a
  // tábua: o dedo mostra o fantasma, arrastar move ele, soltar confirma.
  canvas.addEventListener("touchstart", (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    if (Game.isShaman && Game.joined) {
      const hit = objectAt(t.clientX, t.clientY);
      if (hit) {
        // Segurar para remover (v16): o toque começou sobre um item —
        // espera para ver se é um toque rápido (coloca, como sempre) ou
        // um segurar (remove). Não coloca na hora, senão o item novo
        // nascia junto com o que vai sair; o colocar fica para o
        // touchend (só quando não for um segurar).
        startRemoveHold(hit, t.clientX, t.clientY);
        if (isGhostItem(Game.selectedShamanItem)) {
          const p = groundPoint(t.clientX, t.clientY);
          if (p) showGhost(p.x, p.z);
        }
        return;
      }
    }
    if (Game.isShaman && Game.joined && isGhostItem(Game.selectedShamanItem)) {
      const p = groundPoint(t.clientX, t.clientY);
      if (p) showGhost(p.x, p.z);
    } else {
      placeShamanAt(t.clientX, t.clientY);
    }
  }, { passive: false });
  canvas.addEventListener("touchmove", (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    // Segurar para remover (v16): arrastar para longe cancela o segurar.
    if (Game.removeHold && Math.hypot(t.clientX - Game.removeHold.startX, t.clientY - Game.removeHold.startY) > REMOVE_MOVE_PX) cancelRemoveHold();
    if (Game.ghost) {
      const p = groundPoint(t.clientX, t.clientY);
      if (p) showGhost(p.x, p.z);
    }
  }, { passive: false });
  canvas.addEventListener("touchend", (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    const hadHold = !!Game.removeHold;
    const fired = Game.removeHold && Game.removeHold.fired;
    cancelRemoveHold();
    if (fired) return; // removeu segurando: não coloca nada
    if (hadHold && t && Game.isShaman && Game.joined && Game.selectedShamanItem && !isGhostItem(Game.selectedShamanItem)) {
      // Toque rápido sobre um item (v16): o colocar ficou esperando o
      // segurar — coloca agora, no ponto onde o dedo soltou.
      placeShamanAt(t.clientX, t.clientY);
      return;
    }
    if (Game.ghost) confirmGhost();
  }, { passive: false });
}

// O aparelho tem tela de toque? (celular/tablet)
function isTouchDevice() {
  return ("ontouchstart" in window) || navigator.maxTouchPoints > 0;
}

// Controles de toque: JOYSTICK na tela para andar (v17 — o D-pad de 4
// direções saiu: o joystick deixa andar em qualquer direção, inclusive
// na diagonal, arrastando o dedo) e PULAR para pular (ou voar com asas,
// enquanto segurado). Dá para andar com um dedo e pular com o outro ao
// mesmo tempo: o joystick e o PULAR são toques separados.
function bindTouch() {
  const joy = document.getElementById("joystick");
  const knob = document.getElementById("stickKnob");
  const JOY_RADIUS = 32; // quanto o botão anda dentro da base (px)
  // Eventos de ponteiro (pointer events): valem para o dedo E para o
  // mouse — um só caminho para os dois. O ponteiro fica "preso" no
  // joystick (setPointerCapture) para o arrasto não escapar se o dedo
  // sair da base.
  let joyPointer = null;
  function joyCenter() {
    const r = joy.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function joyMove(clientX, clientY) {
    const c = joyCenter();
    let dx = clientX - c.x, dy = clientY - c.y;
    const len = Math.hypot(dx, dy);
    const max = JOY_RADIUS;
    if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    // Para cima na tela = andar para frente (z negativo, igual à tecla W).
    Game.stick.x = dx / max;
    Game.stick.z = dy / max;
    Game.stick.active = true;
  }
  function joyEnd() {
    joyPointer = null;
    knob.style.transform = "translate(0px, 0px)";
    Game.stick.x = 0; Game.stick.z = 0; Game.stick.active = false;
  }
  if (joy) {
    joy.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      joyPointer = e.pointerId;
      try { joy.setPointerCapture(e.pointerId); } catch { /* sem captura */ }
      joyMove(e.clientX, e.clientY);
    });
    joy.addEventListener("pointermove", (e) => {
      if (e.pointerId !== joyPointer) return;
      e.preventDefault();
      joyMove(e.clientX, e.clientY);
    });
    joy.addEventListener("pointerup", (e) => { if (e.pointerId === joyPointer) { e.preventDefault(); joyEnd(); } });
    joy.addEventListener("pointercancel", (e) => { if (e.pointerId === joyPointer) joyEnd(); });
  }
  const jump = document.getElementById("touchJump");
  const jumpOn = (e) => {
    e.preventDefault();
    Game.keys[" "] = true;
    doJump();
    jump.classList.add("active");
  };
  const jumpOff = (e) => {
    e.preventDefault();
    Game.keys[" "] = false;
    Game.keys._spaceHeld = false;
    jump.classList.remove("active");
  };
  jump.addEventListener("touchstart", jumpOn, { passive: false });
  jump.addEventListener("touchend", jumpOff, { passive: false });
  jump.addEventListener("touchcancel", jumpOff, { passive: false });
  // Girar a tábua fantasma (v15, celular): o botão ↻ só aparece com o
  // fantasma na tela (ver updateRotateButton) — cada toque gira 15°.
  const rotate = document.getElementById("touchRotate");
  if (rotate) {
    const rotateOn = (e) => {
      e.preventDefault();
      rotateGhost(GHOST_ROTATE_STEP);
      rotate.classList.add("active");
      setTimeout(() => rotate.classList.remove("active"), 150);
    };
    rotate.addEventListener("touchstart", rotateOn, { passive: false });
    rotate.addEventListener("click", (e) => { e.preventDefault(); });
  }
  // Altura do fantasma (v17, celular): os botões ▲▼ só aparecem com o
  // fantasma na tela (ver updateLiftButtons) — cada toque levanta/abaixa
  // a tábua ou a mola 0,5 m.
  const liftUp = document.getElementById("touchLiftUp");
  if (liftUp) {
    const upOn = (e) => {
      e.preventDefault();
      changeGhostLift(0.5);
      liftUp.classList.add("active");
      setTimeout(() => liftUp.classList.remove("active"), 150);
    };
    liftUp.addEventListener("touchstart", upOn, { passive: false });
    liftUp.addEventListener("click", (e) => { e.preventDefault(); });
  }
  const liftDown = document.getElementById("touchLiftDown");
  if (liftDown) {
    const downOn = (e) => {
      e.preventDefault();
      changeGhostLift(-0.5);
      liftDown.classList.add("active");
      setTimeout(() => liftDown.classList.remove("active"), 150);
    };
    liftDown.addEventListener("touchstart", downOn, { passive: false });
    liftDown.addEventListener("click", (e) => { e.preventDefault(); });
  }
}

function hasWings() {
  return Game.myAppearance && Game.myAppearance.wings && Game.myAppearance.wings !== "nenhuma";
}

function isPlankItem(id) {
  return id === "tabua" || id === "tabua-fina";
}

// Item que usa o fantasma (v10/v17): tábua (normal ou fina) e mola — o
// xamã mira com o fantasma e confirma ao soltar o mouse/dedo.
function isGhostItem(id) {
  return isPlankItem(id) || id === "mola";
}

// Ponto do chão (y=0) sob o mouse/dedo, ou null se o raio não cruzar o plano.
function groundPoint(clientX, clientY) {
  const rect = Game.renderer.domElement.getBoundingClientRect();
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
  const ray = new THREE.Raycaster();
  ray.setFromCamera({ x: nx, y: ny }, Game.camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const point = new THREE.Vector3();
  ray.ray.intersectPlane(plane, point);
  return point ? { x: Math.round(point.x * 10) / 10, z: Math.round(point.z * 10) / 10 } : null;
}

// Tábua/mola fantasma (v10/v17): quando o xamã escolhe uma tábua ou a
// mola, ela aparece TRANSPARENTE no lugar onde ele está mirando e vai
// testando onde colocar (o fantasma acompanha o mouse/dedo sem colocar
// de verdade). Ao confirmar (soltar o mouse/dedo), fica DA COR (sólida,
// de verdade) — e o prego vai no meio dela, ou na junta se estiver
// encostada em outra tábua (o servidor decide o prego).
// (v15, girar): o xamã gira o fantasma 360° antes de confirmar — tecla
// R (ou Q, para o outro lado) no computador, botão ↻ no celular. O
// fantasma gira junto com a SOMBRA dele no chão (ver world.js), para
// mirar a tábua girada. O ângulo vai junto no "place" e a tábua fica
// girada de verdade no jogo (sólida e andável, girada).
// (v17, altura no ar): a rodinha do mouse (ou ▲▼ no celular) levanta o
// fantasma até 6 m acima do apoio — a tábua solta no ar CAI (sem prego),
// balança (prego amarelo) ou fica fixa (prego vermelho); a mola fica
// parada no ar na altura escolhida. A sombra fica onde a peça vai POUSAR.
// (v17, prego): o pontinho do prego aparece no fantasma na cor do tipo
// — vermelho fixa, amarelo balança; sem prego, não há pontinho (a tábua
// vai cair). A tecla N (ou o botão 🔴/🟡 no menu) troca o tipo.
function showGhost(x, z) {
  if (!Game.isShaman || !Game.joined) { hideGhost(); return; }
  const item = Game.selectedShamanItem;
  if (!item || (item !== "tabua" && item !== "tabua-fina" && item !== "mola")) { hideGhost(); return; }
  const P = window.TOCA_PHYSICS;
  const isSpring = item === "mola";
  const support = supportTopAtClient(x, z);
  // altura do fantasma: o apoio + o lift (0–6 m). A mola usa o clamp da
  // física (0–6 m absolutos); a tábua, apoio + lift (o servidor prende
  // em apoio + 6 m).
  const lift = Game.ghostLift || 0;
  const y = isSpring ? P.clampSpringY(support + lift) : support + lift;
  // o fantasma é recriado quando muda o item, a altura ou o tipo de prego
  // (o pontinho do prego muda de cor; a guia e a sombra mudam de altura).
  const nailKey2 = isPlankItem(item) ? Game.nailMode : "";
  const key = item + "|" + Math.round(y * 10) / 10 + "|" + nailKey2;
  if (!Game.ghost || Game.ghost.key !== key) {
    if (Game.ghost) Game.scene.remove(Game.ghost.mesh);
    const angle = Game.ghost ? Game.ghost.angle : 0;
    const nail = isSpring ? null : ghostNailFor(item, x, z, angle);
    const mesh = isSpring
      ? buildGhostSpringMesh(y)
      : buildGhostPlankMesh(item, { nailMode: Game.nailMode, nailDx: nail.dx, nailDz: nail.dz, lift });
    Game.ghost = { item, key, x, z, angle, mesh };
    Game.scene.add(mesh);
  }
  Game.ghost.x = x; Game.ghost.z = z;
  Game.ghost.mesh.position.set(x, y, z);
  Game.ghost.mesh.rotation.y = Game.ghost.angle;
  updateRotateButton();
  updateLiftButtons();
}

function hideGhost() {
  if (!Game.ghost) return;
  Game.scene.remove(Game.ghost.mesh);
  Game.ghost = null;
  updateRotateButton();
  updateLiftButtons();
}

// O prego do fantasma (v17): o mesmo cálculo do servidor (nailFor, ver
// server/shaman.js) — no meio da tábua, ou na junta quando encosta
// noutra tábua. Devolve {dx, dz} em coordenadas locais da tábua nova.
// É só a prévia: o prego de verdade é o servidor que decide.
function ghostNailFor(item, x, z, angle) {
  const P = window.TOCA_PHYSICS;
  const dim = item === "tabua-fina" ? { w: 4.5, d: 0.5 } : { w: 3, d: 0.8 };
  for (const o of Game.shamanObjects.values()) {
    if (!isPlankItem(o.data.item)) continue;
    const od = o.data.item === "tabua-fina" ? { w: 4.5, d: 0.5 } : { w: 3, d: 0.8 };
    if (!P.rotatedRectsOverlap(
      { x, z, w: dim.w, d: dim.d, angle: angle || 0 },
      { x: o.data.x, z: o.data.z, w: od.w, d: od.d, angle: o.data.angle || 0 }, 0.15)) continue;
    const j = P.closestPointOnCenterline(x, z, angle || 0, dim.w, o.data.x, o.data.z);
    const local = P.toLocalFrame(j.x - x, j.z - z, 0, 0, angle || 0);
    return { dx: local.x, dz: local.z };
  }
  return { dx: 0, dz: 0 };
}

// Altura do fantasma (v17): levanta/abaixa o fantasma 0,5 m de cada vez
// (0–6 m acima do apoio). No computador é a rodinha do mouse; no celular
// são os botões ▲▼ que aparecem com o fantasma (ver updateLiftButtons).
function changeGhostLift(delta) {
  if (!Game.ghost) return;
  Game.ghostLift = Math.max(0, Math.min(6, (Game.ghostLift || 0) + delta));
  showGhost(Game.ghost.x, Game.ghost.z);
}

// Botões ▲▼ do celular (v17): só aparecem com o fantasma na tela (tábua
// ou mola) — cada toque levanta/abaixa 0,5 m.
function updateLiftButtons() {
  const up = document.getElementById("touchLiftUp");
  const down = document.getElementById("touchLiftDown");
  const show = !!Game.ghost;
  if (up) up.style.display = show ? "block" : "none";
  if (down) down.style.display = show ? "block" : "none";
}

// Troca o tipo de prego da tábua (v17): vermelho (fixa) → amarelo
// (balança) → sem prego (cai) → vermelho... A tecla N no computador ou
// o botão 🔴/🟡 no menu do xamã. O fantasma mostra o pontinho na cor.
function cycleNailMode() {
  const order = ["red", "yellow", "none"];
  const i = order.indexOf(Game.nailMode);
  Game.nailMode = order[(i + 1) % order.length];
  updateShamanMenu();
  if (Game.ghost) showGhost(Game.ghost.x, Game.ghost.z);
  const label = Game.nailMode === "red" ? "🔴 Prego vermelho (fixa a tábua)" : Game.nailMode === "yellow" ? "🟡 Prego amarelo (balança)" : "⬜ Sem prego (a tábua cai)";
  toast(label);
}

// Gira o fantasma (v15): soma o passo ao ângulo (0..2π) e gira a malha
// — o fantasma e a sombra dele giram juntos.
function rotateGhost(delta) {
  if (!Game.ghost) return;
  Game.ghost.angle = (Game.ghost.angle + delta) % (2 * Math.PI);
  if (Game.ghost.angle < 0) Game.ghost.angle += 2 * Math.PI;
  Game.ghost.mesh.rotation.y = Game.ghost.angle;
}

// Botão ↻ do celular (v15): só aparece com o fantasma na tela.
function updateRotateButton() {
  const btn = document.getElementById("touchRotate");
  if (btn) btn.style.display = Game.ghost && isPlankItem(Game.ghost.item) ? "block" : "none";
}

function confirmGhost() {
  if (!Game.ghost) return;
  const item = Game.ghost.item;
  const msg = { type: "place", item, x: Game.ghost.x, z: Game.ghost.z, angle: Game.ghost.angle || 0 };
  // (v17) A altura do fantasma vai junto: a tábua (apoio + lift) e a mola
  // (altura absoluta). O tipo de prego também vai (tábua).
  if (isPlankItem(item)) {
    msg.y = Game.ghost.mesh.position.y;
    msg.nailMode = Game.nailMode;
  } else if (item === "mola") {
    msg.y = Game.ghost.mesh.position.y;
  }
  TocaSocket.send(msg);
  Game.ghostLift = 0; // a altura no ar zera para a próxima colocação
  hideGhost();
}

// Xamã coloca o item no ponto do chão tocado/clicado. Sem nada marcado
// (v9: tocar de novo no item desmarca tudo), o toque no chão não coloca
// item nenhum — o xamã só anda e olha o mapa. Tábua (normal ou fina) e
// MOLA usam o fantasma (v10/v17) e não entram aqui — confirmar é no
// mouseup/touchend.
function placeShamanAt(clientX, clientY) {
  if (!Game.isShaman || !Game.joined || !Game.selectedShamanItem) return;
  if (isPlankItem(Game.selectedShamanItem) || Game.selectedShamanItem === "mola") return;
  const p = groundPoint(clientX, clientY);
  if (p) {
    TocaSocket.send({ type: "place", item: Game.selectedShamanItem, x: p.x, z: p.z });
  }
}

// Segurar para remover (v16): o xamã tira um item já colocado SEGURANDO
// sobre ele (~0,8 s, mouse ou dedo). Um toque rápido continua colocando
// como sempre — só o segurar remove. Enquanto segura, o item fica
// transparente (o aviso de que vai sair); soltou antes, volta ao normal
// e nada acontece. Só o xamã remove, e só os itens dele (só ele coloca
// item no mapa). Arrastar o dedo/mouse para longe cancela o segurar.
const REMOVE_HOLD_MS = 800;
const REMOVE_HINT_MS = 300;
const REMOVE_MOVE_PX = 40;

// A peça do xamã sob o mouse/dedo, ou null — raio contra as malhas das
// peças (o fantasma não entra: não está em Game.shamanObjects).
function objectAt(clientX, clientY) {
  if (!Game.renderer || !Game.camera) return null;
  const rect = Game.renderer.domElement.getBoundingClientRect();
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
  const ray = new THREE.Raycaster();
  ray.setFromCamera({ x: nx, y: ny }, Game.camera);
  const meshes = [...Game.shamanObjects.values()].map((o) => o.mesh);
  if (!meshes.length) return null;
  const hits = ray.intersectObjects(meshes, true);
  if (!hits.length) return null;
  let node = hits[0].object;
  while (node) {
    for (const [id, entry] of Game.shamanObjects) {
      if (entry.mesh === node) return { id, data: entry.data, mesh: entry.mesh };
    }
    node = node.parent;
  }
  return null;
}

// O aviso do segurar: o item fica transparente enquanto o xamã segura
// (depois de 0,3 s); soltar antes volta ao normal.
function setRemoveHighlight(entry, on) {
  if (!entry || !entry.mesh) return;
  entry.mesh.traverse((m) => {
    if (!m.material) return;
    if (on) {
      if (m.userData._removeOrigOpacity === undefined) {
        m.userData._removeOrigOpacity = m.material.opacity;
        m.userData._removeOrigTransparent = m.material.transparent;
      }
      m.material.transparent = true;
      m.material.opacity = 0.45;
    } else if (m.userData._removeOrigOpacity !== undefined) {
      m.material.opacity = m.userData._removeOrigOpacity;
      m.material.transparent = m.userData._removeOrigTransparent;
      delete m.userData._removeOrigOpacity;
      delete m.userData._removeOrigTransparent;
    }
  });
}

function startRemoveHold(hit, clientX, clientY) {
  cancelRemoveHold();
  const hold = { id: hit.id, startX: clientX, startY: clientY, fired: false, hintTimer: null, fireTimer: null };
  hold.hintTimer = setTimeout(() => {
    const entry = Game.shamanObjects.get(hold.id);
    if (entry && Game.removeHold === hold) setRemoveHighlight(entry, true);
  }, REMOVE_HINT_MS);
  hold.fireTimer = setTimeout(() => {
    if (Game.removeHold !== hold) return;
    hold.fired = true;
    const entry = Game.shamanObjects.get(hold.id);
    if (entry) setRemoveHighlight(entry, false);
    TocaSocket.send({ type: "removeObject", id: hold.id });
    toast("Item removido.");
  }, REMOVE_HOLD_MS);
  Game.removeHold = hold;
}

function cancelRemoveHold() {
  const hold = Game.removeHold;
  Game.removeHold = null;
  if (!hold) return;
  clearTimeout(hold.hintTimer);
  clearTimeout(hold.fireTimer);
  if (!hold.fired) {
    const entry = Game.shamanObjects.get(hold.id);
    if (entry) setRemoveHighlight(entry, false);
  }
}

function animate() {
  requestAnimationFrame(animate);
  const rawDt = Game.clock.getDelta(); // tempo real desde o quadro anterior
  const dt = Math.min(rawDt, 0.05); // o jogo nunca avança mais que 0,05 s por quadro
  const P = window.TOCA_PHYSICS;
  const map = Game.map;

  // direção (WASD / setas no computador, joystick no celular — v17):
  // o joystick manda a direção E a força (pouco puxado = devagar).
  const input = moveInput();
  let dx = input ? input.x * input.mag : 0;
  let dz = input ? input.z * input.mag : 0;
  const len = Math.hypot(dx, dz);

  const prevX = Game.pos.x, prevZ = Game.pos.z;
  // velocidade lateral (v9): no ar, depois de um pulo ANDANDO, o coelho
  // segue o impulso para frente do salto — e o jogador só corrige um
  // pouco a direção no ar (AIR_STEER). Voando com asas, caindo sem ter
  // pulado, ou no chão, o movimento é o de sempre: andar com as
  // teclas/D-pad na velocidade normal.
  const flyingNow = hasWings() && Game.keys[" "];
  const hopping = Game.pos.hopActive && (Game.pos.vy > 0 || !Game.pos.grounded);
  let vx, vz;
  if (flyingNow || !hopping) { vx = dx * SPEED; vz = dz * SPEED; }
  else { vx = Game.pos.hopX * Game.pos.hopSpeed + dx * AIR_STEER; vz = Game.pos.hopZ * Game.pos.hopSpeed + dz * AIR_STEER; }
  // Gelo (v11): no gelo o coelho DESLIZA — a velocidade não some quando
  // solta a tecla, ela vai diminuindo devagar (atrito baixo). E para
  // andar, ele acelera aos poucos (não sai correndo na hora). No chão
  // normal, a velocidade é a do input (como sempre). Fora do gelo (ou no
  // ar/voando), o deslize fica sincronizado com a velocidade — para
  // quando o coelho pousar no gelo ele continuar deslizando com o impulso
  // que tinha (ex.: do pulo).
  if (map.slippery && Game.pos.grounded && !flyingNow && !hopping) {
    const hasInput = dx !== 0 || dz !== 0;
    // andando: acelera até a velocidade normal (~0,5 s); parado: o
    // deslize some devagar (leva ~2 s para parar de vez).
    const rate = hasInput ? 5 : 0.9;
    const k = Math.min(1, rate * dt);
    Game.pos.svx += (vx - Game.pos.svx) * k;
    Game.pos.svz += (vz - Game.pos.svz) * k;
    vx = Game.pos.svx; vz = Game.pos.svz;
  } else {
    Game.pos.svx = vx; Game.pos.svz = vz;
  }
  let nx = Game.pos.x + vx * dt;
  let nz = Game.pos.z + vz * dt;
  nx = Math.max(-9.5, Math.min(9.5, nx));
  nz = Math.max(-9.5, Math.min(9.5, nz));
  // paredes bloqueiam (labirinto e borda da arena) — em qualquer altura:
  // nem andando, nem pulando, nem voando, nem em cima de caixa empilhada
  // se passa por dentro de parede (ver shared/physics.js hitsWall).
  // (v9, escalada — CORRIGIDO) o "colado na parede" é o passo TENTADO,
  // medido ANTES de revertê-lo: a 1ª checagem já volta nx/nz para a
  // posição atual, então a 2ª checagem testava a posição atual — que nunca
  // está dentro da parede — e o bloqueio nunca era marcado. Sem isso o
  // pulo de parede nunca disparava no navegador (só o pulo normal de
  // 1,26 m, mesmo apertando para a parede sem parar).
  const stepHitWall = P.stepHitsWall(map, Game.pos.x, Game.pos.z, nx, nz, 0.35);
  if (P.hitsWall(map, nx, Game.pos.z, 0.35)) nx = Game.pos.x;
  if (P.hitsWall(map, nx, nz, 0.35)) nz = Game.pos.z;
  const fixed = P.resolveCircleObstacles(map, nx, nz, 0.35);
  nx = fixed.x; nz = fixed.z;
  // A empurrada da pedra roda depois da checagem de parede e pode jogar
  // o coelho para DENTRO de uma parede ou para fora da arena: a pedra
  // perto da cerca (mapa 1) empurrava o coelho para o outro lado da
  // cerca. Por isso a borda e as paredes são checadas DE NOVO depois da
  // empurrada — o coelho nunca termina o passo dentro de parede.
  // (v15, escalada: se ESTA checagem bloqueou o passo, o coelho está
  // colado na parede — é o que permite a escalada segurando o PULAR.
  // Só a parede conta aqui: caixa/tábua/plataforma bloqueiam no
  // solidBlocked abaixo e NÃO deixam o coelho escalar.)
  nx = Math.max(-9.5, Math.min(9.5, nx));
  nz = Math.max(-9.5, Math.min(9.5, nz));
  let wallBlocked = stepHitWall;
  if (P.hitsWall(map, nx, Game.pos.z, 0.35)) { nx = Game.pos.x; wallBlocked = true; }
  if (P.hitsWall(map, nx, nz, 0.35)) { nz = Game.pos.z; wallBlocked = true; }
  // coisas sólidas não se atravessam (v6): caixa, tábua, plataforma do
  // mapa e trampolim bloqueiam o lado — o coelho não é fantasma. Ele só
  // passa por cima quando os pés já estão acima do topo (pulou para subir).
  const solids = solidBoxes();
  // No ar (pulando ou caindo) o coelho NÃO desliza pela lateral da peça:
  // se ele escorregasse para o lado enquanto sobe, passaria reto pela
  // beirada da caixa/tábua/pedra antes de conseguir pousar em cima dela.
  // Por isso, no ar o movimento lateral é cancelado por inteiro quando
  // bate numa coisa sólida — ele sobe reto ao lado da peça e depois anda
  // por cima dela. No chão o deslize continua (andar na diagonal
  // contornando a peça), como nas paredes do labirinto.
  const airborne = Game.pos.vy > 0 || !Game.pos.grounded;
  if (airborne) {
    if (P.solidBlocked(solids, Game.pos.x, Game.pos.z, nx, nz, 0.35, Game.pos.y, RABBIT_HEIGHT)) { nx = Game.pos.x; nz = Game.pos.z; }
  } else {
    if (P.solidBlocked(solids, Game.pos.x, Game.pos.z, nx, Game.pos.z, 0.35, Game.pos.y, RABBIT_HEIGHT)) nx = Game.pos.x;
    if (P.solidBlocked(solids, Game.pos.x, Game.pos.z, nx, nz, 0.35, Game.pos.y, RABBIT_HEIGHT)) nz = Game.pos.z;
  }
  // No gelo (v11), bater na parede (ou numa peça sólida) para o deslize
  // naquela direção — senão o coelho ficava empurrando a parede para
  // sempre, sem o deslize acabar. (No chão normal o deslize já é zero.)
  if (map.slippery) {
    if (nx === Game.pos.x) Game.pos.svx = 0;
    if (nz === Game.pos.z) Game.pos.svz = 0;
  }
  Game.pos.x = nx; Game.pos.z = nz;

  // Tábua caindo empurra o coelho (v17): a tábua sem prego que está
  // caindo e bate no coelho empurra ele para fora do retângulo dela — sem
  // atravessar. A saída é a que não cai numa parede nem fora da arena;
  // se nenhuma servir, o coelho sobe para cima da tábua (não é esmagado
  // para fora do mapa).
  for (const o of Game.shamanObjects.values()) {
    if (!o.sim || o.sim.kind !== "fall") continue;
    const ageP = Math.max(0, (Date.now() - o.sim.placedAt) / 1000);
    const tLandP = P.plankFallTime(o.sim.bottom, o.sim.restBottom);
    if (ageP >= tLandP) continue; // já pousou: não empurra
    const yP = P.plankFallY(o.sim.bottom, o.sim.restBottom, ageP);
    const angP = P.plankFallAngle(o.sim.angle, ageP, tLandP);
    // o coelho está no vão vertical da tábua?
    if (Game.pos.y > yP + 0.2 || Game.pos.y + RABBIT_HEIGHT < yP) continue;
    const dimsP = o.data.item === "tabua-fina" ? { w: 4.5, d: 0.5 } : { w: 3, d: 0.8 };
    const exits = P.pushOutOfBox(Game.pos.x, Game.pos.z, 0.35, { x: o.data.x, z: o.data.z, w: dimsP.w, d: dimsP.d, angle: angP });
    if (!exits.length) continue;
    let chosen = null;
    for (const e of exits) {
      const cx = Math.max(-9.5, Math.min(9.5, e.x));
      const cz = Math.max(-9.5, Math.min(9.5, e.z));
      if (!P.hitsWall(map, cx, cz, 0.35)) { chosen = { x: cx, z: cz }; break; }
    }
    if (chosen) {
      Game.pos.x = chosen.x; Game.pos.z = chosen.z;
    } else {
      Game.pos.y = yP + 0.2;
      Game.pos.vy = 0;
    }
  }

  // vertical: asas voam, escalada sobe segurando o PULAR, senão gravidade + pulo
  const platforms = allPlatforms();
  const prevY = Game.pos.y;
  // Escalada (v15): SEGURAR o PULAR colado na parede sobe sem parar, até
  // o teto de 2,5 m — lá em cima ele fica pendurado enquanto segurar.
  // Soltou o botão, cai de volta. Não precisa apertar direção nenhuma:
  // basta estar colado na parede (o passo bloqueado ou a sonda) e segurar
  // o PULAR. No gelo (map.slippery) a parede escorrega e NÃO escala.
  // A escalada NÃO corta um pulo que acabou de começar: enquanto o
  // coelho ainda está subindo rápido do pulo (vy acima da velocidade da
  // escalada), o pulo manda — a escalada só assume quando a subida do
  // pulo já esfriou (vy <= 2,2) ou o coelho está caindo/parado. Sem
  // isso, um toque rápido no PULAR colado na parede virava um pulinho
  // de 0,17 m em vez do pulo normal de 1,26 m (a escalada sobrescrevia
  // a velocidade do pulo no quadro seguinte ao pulo).
  // Grudar na parede (v16): ao andar até a cerca, o coelho para onde o
  // último passo deixou ele — até 0,25 m da face (passo de andar: SPEED
  // 5 x dt 0,05) — e a sonda "colado" só enxerga até 0,2 m. Parado a
  // 0,204 m, por exemplo, segurar o PULAR sem direção nunca engatava a
  // escalada: só saía o pulo normal de 1,26 m e caía — "não vai até em
  // cima, trava". Perto da parede (até 0,5 m), com o PULAR segurado e a
  // subida do pulo já fria, o coelho gruda na face e escala. Um toque
  // rápido não gruda (o botão já soltou quando a subida esfria) — o pulo
  // normal continua igual. No gelo não gruda.
  // Impulso da mola (v17): nos 0,9 s depois do lançamento, o coelho não
  // pode cortar o voo pulando, escalando ou voando com asas — senão
  // perdia a altura. Asas, escalada e balão esperam o impulso acabar.
  const springBoosting = Game.springBoost && Date.now() - Game.springBoost.at < P.SPRING_BOOST_MS;
  let climbSnap = null;
  if (Game.keys[" "] && !Game.pos.grounded && Game.pos.vy <= P.WALL_CLIMB_SPEED &&
      Game.pos.y < P.WALL_CLIMB_MAX_Y && !map.slippery) {
    climbSnap = P.snapToWall(map, Game.pos.x, Game.pos.z, 0.35, 0.5);
  }
  const climbing = !springBoosting && Game.pos.vy <= P.WALL_CLIMB_SPEED && P.canClimb(Game.keys[" "], Game.pos.grounded, Game.pos.y, map.slippery,
    wallBlocked || P.touchingWall(map, Game.pos.x, Game.pos.z, 0.35) || !!climbSnap);
  if (hasWings() && Game.keys[" "] && !springBoosting) {
    // Voar: segure ESPAÇO para subir (até 2,5 de altura). Se já estiver
    // acima disso (ex.: no platô do mapa 3), o voo só segura a altura.
    // Voando, o impulso do pulo acaba: o voo é que manda no coelho.
    if (Game.pos.y < WINGS_MAX_Y) {
      Game.pos.y = Math.min(Game.pos.y + 3.5 * dt, WINGS_MAX_Y);
    }
    Game.pos.vy = 0;
    Game.flying = true;
    Game.pos.grounded = false;
    Game.pos.hopActive = false;
  } else if (climbing) {
    Game.flying = false;
    // Grudou na parede (v16): cola o coelho na face antes de subir — só
    // se o lugar grudado não for dentro de uma peça sólida ao lado.
    if (climbSnap && !P.hitsSolidBox(solids, climbSnap.x, climbSnap.z, 0.35, Game.pos.y, RABBIT_HEIGHT)) {
      Game.pos.x = climbSnap.x; Game.pos.z = climbSnap.z;
    }
    const newY = Math.min(Game.pos.y + P.WALL_CLIMB_SPEED * dt, P.WALL_CLIMB_MAX_Y);
    // Não subir para dentro de uma coisa sólida ao lado da parede
    // (tábua/caixa colocada ali pelo xamã): fica parado na altura.
    if (!P.hitsSolidBox(solids, Game.pos.x, Game.pos.z, 0.35, newY, RABBIT_HEIGHT)) {
      Game.pos.y = newY;
    }
    // No teto fica pendurado (vy 0) enquanto segurar; soltou, cai.
    Game.pos.vy = Game.pos.y >= P.WALL_CLIMB_MAX_Y - 0.001 ? 0 : P.WALL_CLIMB_SPEED;
    Game.pos.grounded = false;
    Game.pos.hopActive = false;
  } else if (Game.balloonRide && !springBoosting) {
    Game.flying = false;
    // Voando no balão (v17): o coelho viaja com o balão subindo.
    // Pendurado na cordinha: os pés seguem o topo do balão - 2,3 m.
    // Em cima do balão: os pés seguem o topo (a cesta). O balão sumiu
    // (o xamã tirou), o coelho andou para fora dele ou o mapa trocou:
    // a carona acaba e o coelho cai (a gravidade volta no próximo quadro).
    const bal = Game.shamanObjects.get(Game.balloonRide.id);
    const bnow = Date.now();
    const top = bal ? P.balloonTopAt(bal.data.placedAt || bnow, bnow) + Math.sin(bnow / 500) * 0.2 : null;
    if (bal && top !== null) {
      if (Game.balloonRide.mode === "hang") {
        const d = Math.hypot(Game.pos.x - bal.data.x, Game.pos.z - bal.data.z);
        if (d > 1.3) {
          detachBalloonRide(); // andou para longe: soltou da cordinha
        } else {
          // Os pés seguem o topo do balão - 2,3 m — mas nunca abaixo do
          // chão: o balão recém-colocado está em 2,2 m, então nos
          // primeiros instantes o coelho segura a cordinha com os pés
          // no chão e só depois levanta voo com ele.
          Game.pos.y = Math.max(0, P.balloonHangY(top));
          Game.pos.vy = 0;
          Game.pos.grounded = false;
          Game.pos.hopActive = false;
        }
      } else if (P.onBalloonTop(Game.pos.x, Game.pos.z, bal.data)) {
        Game.pos.y = top;
        Game.pos.vy = 0;
        Game.pos.grounded = true;
        Game.pos.hopActive = false;
      } else {
        detachBalloonRide(); // andou para fora da cesta: cai
      }
    } else {
      detachBalloonRide(); // o balão sumiu: a carona acaba
    }
  } else {
    Game.flying = false;
    Game.pos.vy -= map.gravity * dt;
    Game.pos.y += Game.pos.vy * dt;
    const top = P.landingTop(platforms, Game.pos.x, Game.pos.z, prevY, Game.pos.y);
    if (top !== null) {
      const kind = platforms.find((p) => p.top === top && P.pointInBox(Game.pos.x, Game.pos.z, p));
      Game.pos.y = top;
      if (kind && kind.kind === "balao") {
        // Pousou EM CIMA do balão (v17): viaja com ele subindo. Só
        // avisa quando a carona começa (senão o aviso repetia a cada
        // quadro, porque o pouso é conferido quadro a quadro).
        if (!Game.balloonRide || Game.balloonRide.id !== kind.id || Game.balloonRide.mode !== "top") {
          Game.balloonRide = { mode: "top", id: kind.id };
          toast("🎈 Você está voando no balão!");
        }
      }
      if (kind && kind.kind === "trampolim") {
        // Trampolim: o impulso é para cima (vy 11) e o coelho continua
        // indo para frente, mas mais devagar — o resto virou altura.
        Game.pos.vy = 11;
        Game.pos.grounded = false;
        if (Game.pos.hopActive) Game.pos.hopSpeed = TRAMPOLINE_HOP_SPEED;
      } else {
        // Pousou: o salto acabou (o próximo pulo decide de novo se vai
        // para frente ou para cima).
        Game.pos.vy = 0;
        Game.pos.grounded = true;
        Game.pos.hopActive = false;
      }
    } else if (Game.pos.y <= 0) {
      Game.pos.y = 0; Game.pos.vy = 0; Game.pos.grounded = true;
      Game.pos.hopActive = false;
    } else {
      Game.pos.grounded = false;
    }
  }

  // Mola (v17): encostou na mola, voa bem alto! O lançamento é para cima
  // (vy 16,5 — ~6,2 m de altura, bem mais alto que o trampolim, que dá
  // 2,75 m) e o coelho cai de volta normalmente. Não atravessa parede nem
  // teto: o lançamento para no teto da arena (6 m — ver
  // springLaunchVelocity). Depois de lançar, a mesma mola só lança de
  // novo 2,5 s depois (senão o coelho quicava sem parar em cima dela).
  // O impulso dura 0,9 s (ver springBoosting acima): nesse tempo o coelho
  // não pode cortar o voo pulando, escalando ou voando com asas.
  // (v17) E a mola NÃO relança o mesmo coelho enquanto ele ainda está no
  // ar do lançamento dela: o voo (subir e cair de volta até a mola) dura
  // ~1,3 s de jogo — numa máquina lenta, isso passa de 2,5 s de relógio
  // e o cooldown expirava no meio do voo, relançando sem parar (o coelho
  // nunca pousava). Só relança depois que ele pousar (grounded).
  if (Game.pos.grounded) Game.springLaunchedFrom = null;
  const springNow = Date.now();
  if (!Game.springBoost || springNow - Game.springBoost.at >= P.SPRING_BOOST_MS) {
    for (const o of Game.shamanObjects.values()) {
      if (o.data.item !== "mola") continue;
      if (Game.springLaunchedFrom === o.data.id && !Game.pos.grounded) continue;
      const last = Game.springLastById[o.data.id];
      if (last && springNow - last < P.SPRING_COOLDOWN_MS) continue;
      if (P.springTouch(Game.pos.x, Game.pos.z, Game.pos.y, o.data, 0.35, RABBIT_HEIGHT)) {
        Game.pos.vy = P.springLaunchVelocityFrom(Game.pos.y);
        Game.pos.grounded = false;
        Game.pos.hopActive = false;
        Game.springBoost = { at: springNow };
        Game.springLastById[o.data.id] = springNow;
        Game.springLaunchedFrom = o.data.id;
        detachBalloonRide(); // a mola tira o coelho do balão
        if (typeof TocaSounds !== "undefined") TocaSounds.playSpring();
        toast("🌀 A mola te lançou bem alto!");
        break;
      }
    }
  }

  // lava queima / espinho espeta / buraco derruba — a mesma punição:
  // perde a cenoura e volta ao início (o servidor só recebe "burned").
  const now = Date.now();
  if (now - Game.lastBurn > 1500) {
    // abovePlatform, não standingOn: quem pula da pedra (ou cai de volta
    // nela) está acima do topo e não pode queimar — ver shared/physics.js.
    // E quem está SUBINDO (vy > 0) também não queima: o 1º quadro do pulo
    // só levanta os pés até ~0,35, ainda abaixo da altura da lava (0,5) —
    // sem isso, pular da margem para a pedra queimava no meio do pulo,
    // antes mesmo de chegar na pedra (achado no teste de navegador da v6).
    // Quem cai na lava (vy <= 0) continua queimando, como sempre.
    const overSolid = P.abovePlatform(platforms, Game.pos.x, Game.pos.z, Game.pos.y);
    const inLava = P.inLava(map, Game.pos.x, Game.pos.z, Game.pos.y);
    const inThorns = P.inThorns(map, Game.pos.x, Game.pos.z, Game.pos.y);
    if (((inLava || inThorns) && !overSolid && Game.pos.vy <= 0) || Game.pos.y < -1) {
      Game.lastBurn = now;
      dropCarriedCarrot();
      Game.hasCarrot = false;
      detachBalloonRide(); // queimou: solta do balão e volta ao início
      Game.pos.x = map.spawn.x; Game.pos.z = map.spawn.z; Game.pos.y = 0; Game.pos.vy = 0; Game.pos.hopActive = false;
      Game.pos.svx = 0; Game.pos.svz = 0; // volta ao início parado (sem deslize)
      Game.pos.svx = 0; Game.pos.svz = 0; // volta ao início parado (sem deslize)
      const hazard = inThorns && !inLava ? "espinho" : "lava";
      TocaSocket.send({ type: "burned", hazard });
      toast(hazard === "espinho"
        ? "Você se espetou nos espinhos! Voltou ao início sem a cenoura."
        : "Você se queimou! Voltou ao início sem a cenoura.");
    }
  }

  // pegar cenoura (coleta POR JOGADOR: cada um pega a sua; a cenoura é
  // fixa e não some para os outros — só para quem já pegou. Dá para pegar
  // várias no mesmo mapa, uma de cada vez, antes de ir para a toca).
  for (const [id, c] of Game.carrots) {
    const d = P.dist3(Game.pos.x, Game.pos.y + 0.3, Game.pos.z, c.data.x, c.data.y, c.data.z);
    if (d < 0.8) {
      TocaSocket.send({ type: "pickup", carrotId: id, x: Game.pos.x, y: Game.pos.y, z: Game.pos.z });
      Game.takenCarrots.add(id);
      Game.pickedThisMap += 1;
      Game.hasCarrot = true;
      // Som (v11): a dourada tem som especial e aviso — vale 3 pontos!
      if (typeof TocaSounds !== "undefined") {
        if (c.data.golden) { TocaSounds.playGolden(); toast("🌟 Cenoura DOURADA! +3 pontos!"); }
        else TocaSounds.playCarrot();
      }
      attachCarriedCarrot(c.mesh);
      Game.carrots.delete(id);
      break;
    }
  }

  // entrar na toca com pelo menos 1 cenoura pega neste mapa (as cenouras
  // vêm antes da toca) — uma só vez por mapa.
  if (Game.pickedThisMap >= 1 && !Game.enteredHole) {
    const hole = map.hole;
    const d = P.dist3(Game.pos.x, Game.pos.y, Game.pos.z, hole.x, hole.y, hole.z);
    if (d < 0.9) {
      TocaSocket.send({ type: "hole", x: Game.pos.x, y: Game.pos.y, z: Game.pos.z });
      Game.enteredHole = true;
      Game.hasCarrot = false;
      dropCarriedCarrot();
      if (typeof TocaSounds !== "undefined") TocaSounds.playHole(); // som de entrar na toca (v11)
    }
  }

  // virar o coelho para onde anda + balanço das asas
  // (dançando, ele gira sozinho — não vira para onde anda)
  if (len > 0 && !emoteActive(Game.myEmote)) {
    Game.myRabbit.rotation.y = Math.atan2(dx, dz);
  }
  if (Game.myAnimated && Game.myAnimated.wings) {
    const flap = Math.sin(Date.now() / 90) * 0.4;
    Game.myAnimated.wings.left.rotation.z = -0.35 - flap;
    Game.myAnimated.wings.right.rotation.z = 0.35 + flap;
  }
  // emotes (v7): dança e canto animam o meu coelho e os dos outros
  applyEmoteVisual(Game.myRabbit, Game.myEmote);
  for (const r of Game.remotes.values()) applyEmoteVisual(r.group, r.emote);
  // no ar, depois de um pulo andando, o coelho inclina o corpo para
  // frente no salto (v9) — deitado no arco do pulo, como um coelho de
  // verdade. No pulo parado (para cima) ele não inclina: sobe retinho.
  // A ordem YXZ do grupo (v9, player.js) faz o rotation.x ser a
  // inclinação para frente depois do rumo (rotation.y), em qualquer
  // direção; o applyEmoteVisual já zerou a inclinação quando não há
  // emote, então a inclinação é refeita a cada quadro no ar.
  // (Não usar rotateX aqui: com a ordem XYZ ele corrompia a orientação
  // nos rumos leste/oeste e o coelho ficava deitado de lado.)
  if (Game.pos.hopActive && !Game.pos.grounded && !emoteActive(Game.myEmote)) {
    Game.myRabbit.rotation.x = 0.15;
  }
  Game.myRabbit.position.set(Game.pos.x, Game.pos.y, Game.pos.z);

  // balão subindo (v10) e tábua no balão: a malha acompanha o topo atual,
  // quadro a quadro (o servidor só manda o topo novo 1x por segundo).
  // O grupo do balão fica em y=0 e a cesta está em 2,2 dentro dele: subir
  // o grupo em (topo - 2,2) levanta a cesta para o topo atual. A tábua
  // no balão fica com o grupo no topo do balão.
  for (const o of Game.shamanObjects.values()) {
    if (o.data.item === "balao") {
      const top = P.balloonTopAt(o.data.placedAt || now, now) + Math.sin(now / 500) * 0.2;
      o.mesh.position.y = top - 2.2;
    } else if (o.data.ridesBalloon) {
      const bal = Game.shamanObjects.get(o.data.ridesBalloon);
      if (bal) {
        const top = P.balloonTopAt(bal.data.placedAt || now, now) + Math.sin(now / 500) * 0.2;
        o.mesh.position.y = top;
      }
    } else if (o.sim && o.sim.kind === "fall") {
      // Tábua caindo (v17): a malha desce e gira (rodopia) junto com a
      // queda — o ângulo para no ângulo em que pousou.
      const age = Math.max(0, (now - o.sim.placedAt) / 1000);
      const tLand = P.plankFallTime(o.sim.bottom, o.sim.restBottom);
      o.mesh.position.y = P.plankFallY(o.sim.bottom, o.sim.restBottom, age);
      o.mesh.rotation.y = P.plankFallAngle(o.sim.angle, age, tLand);
    } else if (o.sim && o.sim.kind === "swing") {
      // Tábua de prego amarelo (v17): o pivô gira em volta do prego.
      const sw = swingDesc(o);
      if (sw && o.mesh.userData.pivot) {
        o.mesh.userData.pivot.rotation.z = P.plankSwingAngle(Math.max(0, (now - (sw.placedAt || now)) / 1000), sw.amp, sw.rate);
      }
    }
  }

  // balanço das cenouras no chão — e a DOURADA (v11) pulsa e brilha
  // (o anel de luz gira e cresce/encolhe, para ninguém confundir).
  for (const c of Game.carrots.values()) {
    c.mesh.rotation.y += dt * 1.5;
    if (c.data.golden && c.mesh.userData.glow) {
      const pulse = 0.7 + Math.sin(Date.now() / 200) * 0.3;
      c.mesh.userData.glow.material.opacity = pulse;
      const s = 1 + Math.sin(Date.now() / 200) * 0.15;
      c.mesh.userData.glow.scale.set(s, s, 1);
    }
  }

  // lava pulsando (brilho sobe e desce) e nuvens passeando
  const pulse = 0.55 + Math.sin(Date.now() / 300) * 0.25;
  for (const m of Game.lavaMeshes) m.material.emissiveIntensity = pulse;
  for (const cl of Game.cloudMeshes) {
    cl.position.x = cl.userData.baseX + Math.sin(Date.now() / 4000 + cl.userData.phase) * 1.2;
  }

  // a câmera segue o coelho e nada pode escondê-lo atrás de parede
  updateCamera(dt);
  updateOccluders();
  // emoticons e notinhas flutuando em cima das cabeças (v7)
  updateFloaters();

  // envia posição (10x por segundo)
  if (now - Game.lastMoveSent > 100) {
    Game.lastMoveSent = now;
    TocaSocket.send({ type: "move", x: Game.pos.x, y: Game.pos.y, z: Game.pos.z, hasCarrot: Game.hasCarrot });
  }

  Game.renderer.render(Game.scene, Game.camera);
}

function attachCarriedCarrot(mesh) {
  dropCarriedCarrot();
  Game.carriedCarrot = mesh;
  mesh.position.set(0, 0.35, -0.55);
  mesh.rotation.set(0, 0, 0);
  Game.myRabbit.add(mesh);
}

function dropCarriedCarrot() {
  if (Game.carriedCarrot) {
    Game.myRabbit.remove(Game.carriedCarrot);
    Game.carriedCarrot = null;
  }
}

// ---------- mensagens do servidor ----------
function handleServerMessage(data) {
  // Chegam antes de entrar no jogo: o servidor avisa se o cadastro
  // existe e responde ao criar conta / entrar.
  if (data.type === "hello") {
    if (typeof window.onServerHello === "function") window.onServerHello(data);
    return;
  }
  if (data.type === "registerResult" || data.type === "loginResult") {
    if (typeof window.onAuthResult === "function") window.onAuthResult(data);
    return;
  }
  if (data.type === "joined") {
    Game.myNick = data.nickname;
    Game.totalMaps = data.totalMaps || 4;
    Game.isShaman = data.shaman === data.nickname;
    // Total vitalício (v12): vem do banco (conta) ou 0 (convidado, só a sessão).
    if (data.totalCarrots !== undefined && data.totalCarrots !== null) Game.myTotalCarrots = data.totalCarrots;
    // Quem entrou com conta: aparência, itens e cenouras vêm do banco.
    if (data.appearance) window._myAppearance = data.appearance;
    if (data.owned && typeof window.syncShopSave === "function") window.syncShopSave(data.owned, data.appearance);
    Game.myAppearance = window._myAppearance || {};
    // Entrei no meio do lounge: vou direto para a salinha, não para o mapa.
    if (data.phase === "lounge" && data.lounge) {
      Game.phase = "lounge";
      enterLounge({ map: data.map, winner: data.lounge.winner, scoreboard: data.lounge.scoreboard, countdown: data.lounge.countdown, screenVideoId: data.lounge.screenVideoId, screenBy: data.lounge.screenBy });
      if (data.myCarrots !== undefined && data.myCarrots !== null) updateMyScore(null, data.myCarrots);
      toast("Você entrou no lounge! A próxima partida começa já já.");
      return;
    }
    enterGame(data.map, Game.myAppearance);
    syncCarrots(data.carrots || []);
    updateHud({ mapIndex: data.mapIndex, timeLeft: data.timeLeft || 120 });
    if (data.myCarrots !== undefined && data.myCarrots !== null) updateMyScore(null, data.myCarrots);
    toast(data.shaman === data.nickname ? "Você é o XAMÃ deste mapa! Ajude os outros coelhos." : data.shaman ? `Xamã deste mapa: ${data.shaman}` : "Você é o primeiro coelho! O jogo começa já já.");
    return;
  }
  if (data.type === "ranking") {
    // RANKING GERAL (v12): os 10 que mais coletaram cenouras na vida.
    // Fica ANTES do "só depois de entrar": o ranking também abre na
    // tela inicial (antes de entrar no jogo) e no lounge.
    showRanking(data.ranking || []);
    return;
  }
  // Saí do lounge (v17): o servidor me tirou da sala — volta para a
  // tela inicial (recarrega a página, como entrar de novo).
  if (data.type === "left") {
    location.reload();
    return;
  }
  // ---------- recuperação de senha (v13, sem e-mail) ----------
  // Resposta do "Esqueci a senha": mostra na tela inicial.
  if (data.type === "recoverResult") {
    const msg = document.getElementById("recMsg");
    if (msg) msg.textContent = data.reason || "";
    return;
  }
  // Configurou a recuperação (conta antiga): mostra o código novo para
  // anotar e marca que a conta agora tem recuperação.
  if (data.type === "setupRecoveryResult") {
    const msg = document.getElementById("setupMsg");
    if (msg) msg.textContent = data.reason || "";
    if (data.ok && data.recoveryCode) {
      window._needsRecoverySetup = false;
      document.getElementById("accountSetup").style.display = "none";
      document.getElementById("accountHasRecovery").style.display = "block";
      document.getElementById("myCodeValue").textContent = data.recoveryCode;
      document.getElementById("myCodeText").style.display = "block";
      document.getElementById("btnCopyMyCode").style.display = "";
    }
    return;
  }
  // "Meu código de recuperação": código NOVO (o antigo parou de valer).
  if (data.type === "newRecoveryCodeResult") {
    const msg = document.getElementById("myCodeMsg");
    if (msg) msg.textContent = data.reason || "";
    if (data.ok && data.recoveryCode) {
      document.getElementById("myCodeValue").textContent = data.recoveryCode;
      document.getElementById("myCodeText").style.display = "block";
      document.getElementById("btnCopyMyCode").style.display = "";
    }
    return;
  }
  // ---------- amigos (v14) ----------
  // Lista de amigos (com online/offline) + pedidos recebidos. Fica ANTES
  // do "só depois de entrar": os amigos também abrem na tela inicial.
  if (data.type === "friendsList") {
    if (typeof window.renderFriendsList === "function") window.renderFriendsList(data);
    return;
  }
  // Pedido de amizade chegou em tempo real.
  if (data.type === "friendRequest") {
    toast(`👥 ${data.from} quer ser seu amigo! Veja em Amigos (👥).`);
    if (typeof window.refreshFriends === "function") window.refreshFriends();
    return;
  }
  // Pedido aceito: o outro virou seu amigo.
  if (data.type === "friendAccepted") {
    toast(`👥 ${data.by} aceitou seu pedido! Vocês agora são amigos!`);
    if (typeof window.refreshFriends === "function") window.refreshFriends();
    return;
  }
  // Convite para jogar chegou em tempo real.
  if (data.type === "friendInvite") {
    if (typeof window.showInvite === "function") window.showInvite(data.from);
    return;
  }
  // Resposta de um convite que EU mandei e foi aceito.
  if (data.type === "friendInviteAccepted") {
    toast(`🎮 ${data.by} aceitou! Vocês já estão na mesma sala — bom jogo!`);
    return;
  }
  // Amigo entrou/saiu (🟢/⚫ em tempo real).
  if (data.type === "friendOnline" || data.type === "friendOffline") {
    if (typeof window.refreshFriends === "function") window.refreshFriends();
    return;
  }
  // Resultados (pedido, aceitar, remover, convidar): avisam na tela.
  if (data.type === "friendAddResult") {
    const el = document.getElementById("friendAddMsg");
    if (el) el.textContent = data.reason || "";
    if (data.ok && typeof window.refreshFriends === "function") window.refreshFriends();
    return;
  }
  if (data.type === "friendAcceptResult" || data.type === "friendRemoveResult") {
    toast(data.reason || "");
    if (typeof window.refreshFriends === "function") window.refreshFriends();
    return;
  }
  if (data.type === "friendInviteResult") {
    toast(data.reason || "");
    return;
  }
  if (!Game.joined) return;

  if (data.type === "mapStart") {
    Game.phase = "playing";
    cancelRemoveHold(); // o mapa trocou: nenhum segurar fica pendurado
    Game.map = data.map;
    Game.isShaman = data.shaman === Game.myNick;
    rebuildMyRabbit();
    loadMap(data.map);
    syncCarrots(data.carrots || []);
    Game.pos = { x: data.map.spawn.x, y: 0, z: data.map.spawn.z, vy: 0, grounded: true, hopActive: false, hopX: 0, hopZ: 1, hopSpeed: 0, svx: 0, svz: 0 };
    Game.camTarget = { x: Game.pos.x, y: 0, z: Game.pos.z };
    Game.hasCarrot = false;
    Game.takenCarrots = new Set(); // novo mapa: as cenouras voltam para todo mundo
    Game.pickedThisMap = 0;
    Game.enteredHole = false;
    detachBalloonRide(); // mapa novo: nenhuma carona continua
    dropCarriedCarrot();
    // A partida (re)começou: o lounge e o telão somem, o chat esvazia.
    document.getElementById("lounge").style.display = "none";
    hideScreen();
    Game.readyMe = false;
    updateReadyButton();
    updateHud({ mapIndex: data.mapIndex, timeLeft: data.timeLeft });
    showBanner(`Mapa ${data.mapIndex + 1}: ${data.map.name} — ${data.map.tip}`);
    toast(data.shaman === Game.myNick ? "Você é o XAMÃ! Use as teclas 1-5 e clique no chão." : `Xamã: ${data.shaman}`);
    updateShamanMenu();
    return;
  }
  if (data.type === "lounge") {
    enterLounge(data);
    return;
  }
  if (data.type === "objects") {
    // Lista nova de objetos (v16: depois de remover um item, o servidor
    // manda a lista — o desenho some na hora, sem esperar o "state").
    syncObjects(data.objects || []);
    return;
  }
  if (data.type === "state") {
    Game.phase = data.phase || Game.phase;
    syncCarrots(data.carrots || []);
    syncObjects(data.objects || []);
    if (data.phase === "lounge") {
      // No lounge, o HUD mostra a contagem até a próxima partida.
      updateHud({ lounge: true, loungeTimeLeft: data.loungeTimeLeft });
      updateLoungeCountdown(data.loungeTimeLeft);
      Game.readyList = data.ready || [];
    } else {
      updateHud({ mapIndex: data.mapIndex, timeLeft: data.timeLeft, finishCountdown: data.finishCountdown });
    }
    // jogadores remotos
    const seen = new Set();
    for (const p of data.players) {
      if (p.nickname === Game.myNick) {
        if (p.isShaman !== Game.isShaman) { Game.isShaman = p.isShaman; rebuildMyRabbit(); updateShamanMenu(); }
        if (p.score !== undefined) updateMyScore(p.score, p.carrots);
        continue;
      }
      seen.add(p.nickname);
      let r = Game.remotes.get(p.nickname);
      if (!r) {
        const built = buildRabbit(p.appearance || {}, p.isShaman);
        // emote: {kind, until} — dança/canto/emoticon dele (v7)
        r = { group: built.group, animated: built.animated, x: p.x, y: p.y, z: p.z, emote: null, isShaman: p.isShaman };
        Game.scene.add(built.group);
        Game.remotes.set(p.nickname, r);
      } else if (r.isShaman !== p.isShaman) {
        // O xamã mudou (virou xamã ou deixou de ser — no lounge, ninguém
        // é xamã): o coelho do outro jogador precisa trocar o visual,
        // senão o chapéu do xamã ficava para sempre, mesmo sem ele ser
        // mais o xamã. Igual ao rebuildMyRabbit do coelho local.
        const old = r.group;
        const built = buildRabbit(p.appearance || {}, p.isShaman);
        built.group.position.copy(old.position);
        built.group.rotation.y = old.rotation.y;
        Game.scene.remove(old);
        if (r.carrotMesh) built.group.add(r.carrotMesh); // a cenourinha das costas vai junto
        r.group = built.group;
        r.animated = built.animated;
        r.isShaman = p.isShaman;
        Game.scene.add(built.group);
      }
      r.tx = p.x; r.ty = p.y; r.tz = p.z;
      r.group.position.x += (r.tx - r.group.position.x) * 0.3;
      r.group.position.y += (r.ty - r.group.position.y) * 0.3;
      r.group.position.z += (r.tz - r.group.position.z) * 0.3;
      if (p.hasCarrot && !r.carrotMesh) {
        r.carrotMesh = buildCarrotMesh();
        r.carrotMesh.position.set(0, 0.35, -0.55);
        r.group.add(r.carrotMesh);
      } else if (!p.hasCarrot && r.carrotMesh) {
        r.group.remove(r.carrotMesh);
        r.carrotMesh = null;
      }
    }
    for (const [nick, r] of Game.remotes) {
      if (!seen.has(nick)) { Game.scene.remove(r.group); Game.remotes.delete(nick); }
    }
    return;
  }
  if (data.type === "carrotTaken") {
    // A dourada (v11) vale 3 pontos — o aviso diz +3, não +1.
    if (data.by === Game.myNick) {
      toast(data.golden ? `🌟 Cenoura DOURADA! +3 pontos (total: ${data.score})` : `Cenoura! +1 ponto (total: ${data.score})`);
      // Total vitalício (v12): +1 por cenoura pegada (a dourada conta 1).
      Game.myTotalCarrots = (Game.myTotalCarrots || 0) + 1;
      if (typeof window.refreshShopTotal === "function") window.refreshShopTotal();
    }
    return;
  }
  if (data.type === "holeEntry") {
    toast(data.bonus ? `${data.nickname} entrou na toca em ${data.position}º lugar! +${data.bonus} de bônus!` : `${data.nickname} entrou na toca em ${data.position}º lugar!`);
    return;
  }
  if (data.type === "holeOpened") {
    showBanner(data.message);
    return;
  }
  if (data.type === "mapEnd") {
    showScoreboard(`Fim do mapa — ${data.winner ? `vencedor: ${data.winner}` : "ninguém pontuou"}`, data.scoreboard, `Próximo xamã: ${data.nextShaman}`);
    return;
  }
  if (data.type === "gameEnd") {
    // Fim de jogo: o lounge chega logo depois com o vencedor e o placar
    // final — aqui só avisa. (O botão "Jogar de novo" saiu na v7: no
    // lounge, todo mundo clica em "Pronto!" para a próxima partida.)
    toast(`Fim de jogo! Campeão: ${data.winner || "—"}`);
    if (typeof TocaSounds !== "undefined") TocaSounds.playVictory(); // fanfarra da vitória (v11)
    return;
  }
  // ---------- lounge (v7): chat, telão, emotes, pronto ----------
  if (data.type === "chat") {
    addChatMessage(data.nickname, data.text);
    return;
  }
  if (data.type === "chatResult") {
    if (!data.ok) toast(data.reason || "Não consegui mandar a mensagem.");
    return;
  }
  if (data.type === "screen") {
    if (data.videoId) setScreen(data.videoId, data.by);
    else hideScreen();
    return;
  }
  if (data.type === "screenResult") {
    const el = document.getElementById("screenMsg");
    if (el) el.textContent = data.ok ? "" : (data.reason || "Não consegui tocar esse link.");
    if (!data.ok) toast(data.reason || "Não consegui tocar esse link.");
    return;
  }
  if (data.type === "emote") {
    applyEmote(data.nickname, data.kind, data.emoji);
    return;
  }
  if (data.type === "readyUpdate") {
    Game.readyList = data.ready || [];
    updateReadyButton();
    return;
  }
  if (data.type === "buyResult" || data.type === "equipResult") {
    toast(data.reason);
    if (data.appearance) { Game.myAppearance = data.appearance; rebuildMyRabbit(); }
    if (data.carrots !== undefined) updateMyScore(null, data.carrots);
    // Sincroniza a compra com o save do navegador (localStorage): sem
    // isso a loja continuava mostrando o item como não comprado e a
    // compra sumia ao recarregar a página.
    if (data.ok && data.owned && typeof window.syncShopSave === "function") {
      window.syncShopSave(data.owned, data.appearance);
    }
    // Comprou/vestiu: a prova acaba e a prévia mostra o item de verdade.
    if (data.ok && typeof window.clearShopTry === "function") window.clearShopTry();
    refreshShop();
    return;
  }
  if (data.type === "roomFull") {
    toast(data.message);
    return;
  }
  if (data.type === "respawned") {
    toast(data.message);
    return;
  }
  if (data.type === "shamanChanged") {
    Game.isShaman = data.shaman === Game.myNick;
    rebuildMyRabbit();
    updateShamanMenu();
    toast(`Novo xamã: ${data.shaman}`);
    return;
  }
}

function rebuildMyRabbit() {
  if (!Game.myRabbit) return;
  Game.scene.remove(Game.myRabbit);
  const built = buildRabbit(Game.myAppearance || {}, Game.isShaman);
  Game.myRabbit = built.group;
  Game.myAnimated = built.animated;
  Game.myRabbit.position.set(Game.pos.x, Game.pos.y, Game.pos.z);
  Game.scene.add(Game.myRabbit);
  if (Game.hasCarrot && Game.carriedCarrot) {
    Game.myRabbit.add(Game.carriedCarrot);
  }
}

// ---------- HUD ----------
function updateHud(info) {
  if (info.lounge) {
    document.getElementById("hudMap").textContent = `🛋️ Lounge`;
    if (info.loungeTimeLeft !== undefined && info.loungeTimeLeft !== null) {
      document.getElementById("hudTime").textContent = `Próxima partida em ${info.loungeTimeLeft}s`;
    }
    return;
  }
  if (info.mapIndex !== undefined && Game.map) {
    document.getElementById("hudMap").textContent = `Mapa ${info.mapIndex + 1}/${Game.totalMaps || 4}: ${Game.map.name}`;
  }
  if (info.timeLeft !== undefined) {
    const t = info.finishCountdown !== null && info.finishCountdown !== undefined ? `Fim em ${info.finishCountdown}s` : `${info.timeLeft}s`;
    document.getElementById("hudTime").textContent = t;
  }
}

function updateMyScore(score, carrots) {
  if (score !== null && score !== undefined) document.getElementById("hudPoints").textContent = `${score} pts`;
  if (carrots !== null && carrots !== undefined) document.getElementById("hudCarrots").textContent = `${carrots} cenouras`;
}

let toastTimer = null;
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = "none"; }, 4000);
}

function showBanner(msg) {
  const el = document.getElementById("banner");
  el.textContent = msg;
  el.style.display = "block";
  setTimeout(() => { el.style.display = "none"; }, 6000);
}

function showScoreboard(title, board, footer) {
  const el = document.getElementById("scoreboard");
  let html = `<h3>${title}</h3><table><tr><th>#</th><th>Coelho</th><th>Pontos</th><th>Média</th><th>Chegadas</th><th>Cenouras</th></tr>`;
  for (const row of board) {
    const medal = row.posicao === 1 ? "👑 " : "";
    const chegada = row.chegadas.length ? row.chegadas.map((c) => c + "º").join(", ") : "—";
    html += `<tr class="${row.posicao === 1 ? "leader" : ""}"><td>${row.posicao}º</td><td>${medal}${row.nickname}${row.xama ? " (xamã)" : ""}</td><td>${row.pontos}</td><td>${row.media}</td><td>${chegada}</td><td>${row.cenouras}</td></tr>`;
  }
  html += `</table><p>${footer}</p>`;
  el.innerHTML = html;
  el.style.display = "block";
  setTimeout(() => { el.style.display = "none"; }, 9000);
}

// Escolher o item do xamã (v9): tocar de novo no item já marcado
// DESMARCA — dá para deixar todas as opções desmarcadas, e com nada
// marcado o toque/clique no chão não coloca item nenhum. Vale para o
// clique no botão, para as teclas 1–4 e para o toque no celular.
function selectShamanItem(id) {
  Game.selectedShamanItem = Game.selectedShamanItem === id ? null : id;
  Game.ghostLift = 0; // trocou de item (ou desmarcou): a altura no ar zera
  hideGhost(); // trocou de item (ou desmarcou): o fantasma some
  updateShamanMenu();
}

// Menu do xamã: painel pequeno no CANTO superior direito (nunca no meio
// da tela), recolhível num botão. Abre sozinho uma vez quando a pessoa
// vira xamã; some enquanto a loja está aberta (as duas ficam à direita).
function updateShamanMenu() {
  const menu = document.getElementById("shamanMenu");
  if (!Game.isShaman || !Game.joined || Game.shopOpen) {
    menu.style.display = "none";
    Game._wasShaman = Game.isShaman;
    return;
  }
  // virou xamã agora: abre o menu uma vez para a pessoa ver as funções
  if (Game.isShaman && !Game._wasShaman) Game.shamanMenuOpen = true;
  Game._wasShaman = Game.isShaman;
  menu.style.display = "block";
  const items = window.TOCA_ITEMS ? window.TOCA_ITEMS.SHAMAN_ITEMS : [];
  let html = `<div class="shamanHead"><span>🧙 Você é o XAMÃ!</span><button id="shamanToggle">${Game.shamanMenuOpen ? "▾ Recolher" : "▸ Abrir"}</button></div>`;
  if (Game.shamanMenuOpen) {
    // (v17) O tipo de prego da tábua: vermelho fixa, amarelo balança,
    // sem prego cai. O botão mostra o tipo atual (tecla N troca também).
    const nailLabel = Game.nailMode === "red" ? "🔴 Prego: vermelho (fixa)" : Game.nailMode === "yellow" ? "🟡 Prego: amarelo (balança)" : "⬜ Prego: nenhum (cai)";
    const nailBtn = isPlankItem(Game.selectedShamanItem)
      ? `<button id="nailModeBtn">${nailLabel}</button>`
      : "";
    html += `<div class="shamanBody">` + items.map((it) =>
      `<button data-item="${it.id}" class="${Game.selectedShamanItem === it.id ? "sel" : ""}">[${it.key}] ${it.name}</button>`
    ).join(" ") + nailBtn + `<p class="shamanHint">Clique no chão para colocar o item e ajudar os coelhos a chegarem às cenouras e à toca! Toque no item de novo para desmarcar — sem nada marcado, o toque no chão não coloca nada. Tábua: o fantasma transparente segue o mouse/dedo, com a sombra dele no chão — <b>R</b> gira a tábua (Q gira para o outro lado; no celular, o botão ↻) — solte para confirmar (o prego vai no meio, ou na junta com outra tábua). <b>Prego:</b> 🔴 vermelho fixa a tábua no lugar, 🟡 amarelo prende num ponto só e ela balança (ponte que balança, gangorra), sem prego ela CAI com a gravidade e gira — troque com a tecla <b>N</b> ou no botão do prego. <b>Altura no ar:</b> a rodinha do mouse (ou ▲▼ no celular) levanta a tábua e a mola até 6 m acima do apoio. <b>Mola:</b> fica no ar na altura escolhida — quem encostar nela voa bem alto!</p></div>`;
  }
  menu.innerHTML = html;
  document.getElementById("shamanToggle").onclick = () => {
    Game.shamanMenuOpen = !Game.shamanMenuOpen;
    updateShamanMenu();
  };
  menu.querySelectorAll("button[data-item]").forEach((b) => {
    b.onclick = () => selectShamanItem(b.dataset.item);
  });
  const nailBtn = document.getElementById("nailModeBtn");
  if (nailBtn) nailBtn.onclick = () => cycleNailMode();
}

// ---------- emotes, chat e telão (v7) ----------
// Um emote ainda está ativo? Dança, canto e emoticon duram 4 s.
function emoteActive(emote) {
  return !!emote && Date.now() < emote.until;
}

// Aplica a animação do emote no coelho (dança/canto). Quando o emote
// acaba, volta a escala e a inclinação ao normal — sem isso o coelho
// ficava torto ou maior para sempre.
function applyEmoteVisual(group, emote) {
  if (!group) return;
  const base = group.userData.baseScale || 1;
  if (!emoteActive(emote)) {
    group.scale.setScalar(base);
    group.rotation.x = 0;
    return;
  }
  const now = Date.now();
  if (emote.kind === "dance") {
    group.rotation.y += 0.28; // gira sem parar enquanto dança
    group.scale.setScalar(base * (1 + 0.08 * Math.sin(now / 120))); // pulinho
  } else if (emote.kind === "sing") {
    group.rotation.x = Math.sin(now / 200) * 0.12; // balança cantando
    group.scale.setScalar(base * 1.03);
  }
}

// Barra de emotes (v17): quando abre, ela desce para o rodapé e os
// controles de toque somem — antes ela ficava no meio da tela e cobria
// o painel do lounge e o menu do xamã na parte de baixo do celular.
// Escolheu um emote: manda e a barra fecha sozinha (e os controles
// voltam). Ver o CSS: body.emotes-open esconde o #touchControls.
function toggleEmoteBar(open) {
  const bar = document.getElementById("emoteBar");
  if (!bar) return;
  const show = open === undefined ? bar.style.display === "none" : open;
  bar.style.display = show ? "flex" : "none";
  document.body.classList.toggle("emotes-open", show);
}

// Mandar um emote (vale no lounge E no jogo — todo mundo vê).
function sendEmote(kind, emoji) {
  if (!Game.joined) return;
  TocaSocket.send({ type: "emote", kind, emoji: emoji || null });
}

// Chegou um emote de alguém (ou meu, de volta do servidor): marca 4 s
// de animação e, se for emoticon ou canto, pendura o símbolo em cima da
// cabeça do coelho (todo mundo vê, inclusive o outro jogador).
function applyEmote(nickname, kind, emoji) {
  const until = Date.now() + 4000;
  if (nickname === Game.myNick) {
    Game.myEmote = { kind, until };
  } else {
    const r = Game.remotes.get(nickname);
    if (r) r.emote = { kind, until };
  }
  if (kind === "emoji" && emoji) addFloater(nickname, emoji, until);
  if (kind === "sing") addFloater(nickname, "♪", until);
}

// Emoticon/notinha flutuando em cima da cabeça (div na tela, seguida
// pela posição 3D do coelho a cada quadro — ver updateFloaters).
function addFloater(nickname, text, until) {
  const layer = document.getElementById("floaters");
  if (!layer) return;
  const el = document.createElement("div");
  el.className = "floater";
  el.textContent = text;
  layer.appendChild(el);
  Game.floaters.push({ nick: nickname, el, until });
}

// A cada quadro: posiciona os emoticons em cima das cabeças e tira os
// que já acabaram (4 s). Se o coelho saiu da tela, o emoticon some junto.
function updateFloaters() {
  if (!Game.floaters.length || !Game.camera) return;
  const now = Date.now();
  const v = new THREE.Vector3();
  for (const f of [...Game.floaters]) {
    if (now > f.until) {
      f.el.remove();
      Game.floaters.splice(Game.floaters.indexOf(f), 1);
      continue;
    }
    const grp = f.nick === Game.myNick ? Game.myRabbit : (Game.remotes.get(f.nick) || {}).group;
    if (!grp) { f.el.style.display = "none"; continue; }
    v.set(grp.position.x, grp.position.y + 1.9, grp.position.z).project(Game.camera);
    if (v.z > 1) { f.el.style.display = "none"; continue; }
    f.el.style.display = "block";
    f.el.style.left = ((v.x * 0.5 + 0.5) * window.innerWidth) + "px";
    f.el.style.top = ((-v.y * 0.5 + 0.5) * window.innerHeight) + "px";
  }
}

// ---------- chat do lounge (v7) ----------
// O texto entra com textContent (nunca innerHTML): ninguém injeta
// código no chat dos outros. No máximo 50 mensagens na tela.
function addChatMessage(nickname, text) {
  const log = document.getElementById("chatLog");
  if (!log) return;
  const div = document.createElement("div");
  div.className = "chatMsg";
  const who = document.createElement("b");
  who.textContent = nickname + ": ";
  const msg = document.createElement("span");
  msg.textContent = text;
  div.appendChild(who);
  div.appendChild(msg);
  log.appendChild(div);
  while (log.children.length > 50) log.removeChild(log.firstChild);
  log.scrollTop = log.scrollHeight;
}

function sendChat() {
  const input = document.getElementById("chatInput");
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  TocaSocket.send({ type: "chat", text });
  input.value = "";
}

// ---------- telão do lounge (v7) ----------
// O vídeo do YouTube aparece num iframe (o telão da tela). O endereço
// vem do servidor, que já validou o link — o cliente só mostra.
// Se o navegador bloquear o play automático, o próprio player do
// YouTube mostra o botão de play no vídeo (ver a dica embaixo do telão).
function setScreen(videoId, by) {
  Game.screenVideoId = videoId;
  Game.telaoHidden = false;
  const frame = document.getElementById("telaoFrame");
  const telao = document.getElementById("telao");
  const title = document.getElementById("telaoTitle");
  if (!frame || !telao) return;
  frame.src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`;
  if (title) title.textContent = by ? `📺 Telão — pedido por ${by}` : "📺 Telão";
  telao.style.display = "block";
  const msg = document.getElementById("screenMsg");
  if (msg) msg.textContent = "";
}

// Para o telão para todo mundo (o servidor avisa os outros).
function stopScreen() {
  TocaSocket.send({ type: "screenStop" });
}

// Esconde o telão (o vídeo para de tocar para mim, mas continua para os
// outros — o telão volta sozinho quando alguém colocar outro vídeo).
function hideScreen() {
  const telao = document.getElementById("telao");
  const frame = document.getElementById("telaoFrame");
  if (telao) telao.style.display = "none";
  if (frame) frame.src = "";
  Game.screenVideoId = null;
  Game.telaoHidden = true;
}

// Liga os botões do lounge (chat, telão, pronto, emotes). Os elementos
// existem no HTML antes dos scripts — igual ao botão da música.
if (typeof document !== "undefined") {
  const btnChat = document.getElementById("btnChatSend");
  if (btnChat) btnChat.onclick = sendChat;
  const chatInput = document.getElementById("chatInput");
  if (chatInput) chatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); sendChat(); }
    e.stopPropagation(); // a tecla não chega ao jogo (não anda o coelho)
  });
  const btnScreen = document.getElementById("btnScreenPlay");
  if (btnScreen) btnScreen.onclick = () => {
    const input = document.getElementById("screenInput");
    if (!input) return;
    const url = input.value.trim();
    if (!url) {
      const msg = document.getElementById("screenMsg");
      if (msg) msg.textContent = "Cole um link do YouTube primeiro.";
      return;
    }
    TocaSocket.send({ type: "screen", url });
    input.value = "";
  };
  const btnScreenStop = document.getElementById("btnScreenStop");
  if (btnScreenStop) btnScreenStop.onclick = stopScreen;
  const btnCloseTelao = document.getElementById("btnCloseTelao");
  if (btnCloseTelao) btnCloseTelao.onclick = hideScreen;
  const btnReady = document.getElementById("btnReady");
  if (btnReady) btnReady.onclick = () => {
    Game.readyMe = !Game.readyMe;
    updateReadyButton();
    TocaSocket.send({ type: "ready" });
  };
  const btnEmotes = document.getElementById("btnEmotes");
  if (btnEmotes) btnEmotes.onclick = () => toggleEmoteBar();
  document.querySelectorAll("#emoteBar [data-emote]").forEach((b) => {
    // Escolheu o emote: manda e a barra fecha sozinha (v17).
    b.onclick = () => { sendEmote(b.dataset.emote, b.dataset.emoji || null); toggleEmoteBar(false); };
  });
  // Sair do lounge (v17): volta para a tela inicial (o servidor tira
  // o jogador da sala e os outros continuam normalmente).
  const btnLeaveLounge = document.getElementById("btnLeaveLounge");
  if (btnLeaveLounge) btnLeaveLounge.onclick = () => {
    if (typeof TocaSocket !== "undefined") TocaSocket.send({ type: "leave" });
  };
}
