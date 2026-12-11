// Toca do Coelho — jogo no navegador (Three.js).
// Câmera e fundo FIXOS (não rolam): só os coelhos se movem.
// Controles: WASD/setas = andar, ESPAÇO = pular (ou VOAR, com asas: segure
// ESPAÇO para subir). Xamã: teclas 1-4 escolhem o item, clique no chão coloca.

const Game = {
  scene: null, camera: null, renderer: null,
  map: null, mapGroup: null,
  myNick: null, myRabbit: null, myAnimated: null,
  pos: { x: 0, y: 0, z: 8, vy: 0, grounded: true },
  keys: {},
  hasCarrot: false, // visual: mostra a cenoura nas costas do coelho
  takenCarrots: new Set(), // cenouras que EU já peguei neste mapa (coleta por jogador)
  pickedThisMap: 0, // quantas cenouras eu peguei neste mapa
  enteredHole: false, // já entrei na toca neste mapa (conta uma só vez)
  carriedCarrot: null,
  carrots: new Map(), // id -> {mesh, data}
  remotes: new Map(), // nickname -> {group, animated, x, y, z, tx, ty, tz}
  shamanObjects: new Map(), // id -> {mesh, data}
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
};

// A escolha de som guardada no navegador (ligado é o padrão).
try { Game.musicMuted = localStorage.getItem("toca-do-coelho-music") === "off"; } catch (e) { /* sem localStorage */ }

const SPEED = 5;
const JUMP_V = 8;
const WINGS_MAX_Y = 2.5;
// Altura do corpo do coelho para a colisão lateral (orelhas não contam):
// se o vão da coisa sólida bate nesse corpo, o coelho não passa.
const RABBIT_HEIGHT = 0.9;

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
function updateCamDistance() {
  const aspect = window.innerWidth / window.innerHeight;
  Game.camDistFactor = aspect >= 1 ? 1 : 1 + (1 - aspect) * 1.15;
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
  Game.previewMode = false;
  initThree();
  Game.map = map;
  Game.scene.background = new THREE.Color(map.skyColor);
  loadMap(map);
  const built = buildRabbit(appearance, Game.isShaman);
  Game.myRabbit = built.group;
  Game.myAnimated = built.animated;
  Game.pos = { x: map.spawn.x, y: 0, z: map.spawn.z, vy: 0, grounded: true };
  Game.myRabbit.position.set(Game.pos.x, 0, Game.pos.z);
  // a câmera começa já no coelho (não atravessa o mapa no 1º quadro)
  Game.camTarget = { x: Game.pos.x, y: 0, z: Game.pos.z };
  Game.scene.add(Game.myRabbit);
  Game.joined = true;
  startMusic(); // a música só começa depois de entrar no jogo (o navegador só deixa tocar som depois de um toque)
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
      const mesh = buildCarrotMesh();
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
      Game.shamanObjects.set(o.id, { mesh, data: o });
    } else if (existing.data.bottom !== o.bottom || existing.data.top !== o.top) {
      // A peça DESCEU (a peça de baixo expirou e o apoio sumiu): redesenha
      // no lugar novo, em vez de deixar a malha antiga flutuando no ar.
      Game.scene.remove(existing.mesh);
      const mesh = buildShamanObjectMesh(o);
      Game.scene.add(mesh);
      Game.shamanObjects.set(o.id, { mesh, data: o });
    }
  }
  for (const [id, o] of Game.shamanObjects) {
    if (!seen.has(id)) { Game.scene.remove(o.mesh); Game.shamanObjects.delete(id); }
  }
}

// Coisas SÓLIDAS para a colisão lateral (v6): plataformas do mapa, peças
// do xamã e trampolim. O balão flutua e não bloqueia o lado.
function solidBoxes() {
  const list = [];
  for (const p of Game.map.platforms || []) {
    list.push({ x: p.x, z: p.z, w: p.w, d: p.d, bottom: 0, top: p.top });
  }
  for (const o of Game.shamanObjects.values()) {
    if (o.data.item === "tabua") list.push({ x: o.data.x, z: o.data.z, w: 3, d: 0.8, bottom: o.data.bottom || 0, top: o.data.top });
    else if (o.data.item === "caixa") list.push({ x: o.data.x, z: o.data.z, w: 1, d: 1, bottom: o.data.bottom || 0, top: o.data.top });
    else if (o.data.item === "trampolim") list.push({ x: o.data.x, z: o.data.z, w: 1.2, d: 1.2, bottom: 0, top: 0.3 });
  }
  return list;
}

function allPlatforms() {
  const list = (Game.map.platforms || []).map((p) => ({ x: p.x, z: p.z, w: p.w, d: p.d, top: p.top }));
  for (const o of Game.shamanObjects.values()) {
    const top = o.data.item === "balao" ? 2.2 + Math.sin(Date.now() / 500) * 0.2 : o.data.top;
    const size = o.data.item === "tabua" ? { w: 3, d: 0.8 } : o.data.item === "caixa" ? { w: 1, d: 1 } : o.data.item === "balao" ? { w: 0.9, d: 0.9 } : { w: 1.2, d: 1.2 };
    list.push({ x: o.data.x, z: o.data.z, w: size.w, d: size.d, top, kind: o.data.item });
  }
  return list;
}

function bindKeys() {
  document.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    Game.keys[k] = true;
    if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
    if (k === " " && Game.joined && !Game.keys._spaceHeld) {
      Game.keys._spaceHeld = true;
      // pulo (sem asas) — com asas, segurar ESPAÇO voa (tratado no loop)
      if (!hasWings() && Game.pos.grounded) {
        Game.pos.vy = JUMP_V;
        Game.pos.grounded = false;
      }
    }
    if (Game.isShaman && ["1", "2", "3", "4"].includes(k)) {
      const items = ["tabua", "caixa", "balao", "trampolim"];
      Game.selectedShamanItem = items[Number(k) - 1];
      updateShamanMenu();
    }
  });
  document.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    Game.keys[k] = false;
    if (k === " ") Game.keys._spaceHeld = false;
  });
  document.getElementById("game").addEventListener("click", onCanvasClick);
  // Toque no chão também coloca o item do xamã (celular/tablet).
  document.getElementById("game").addEventListener("touchstart", (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    placeShamanAt(t.clientX, t.clientY);
  }, { passive: false });
}

// O aparelho tem tela de toque? (celular/tablet)
function isTouchDevice() {
  return ("ontouchstart" in window) || navigator.maxTouchPoints > 0;
}

// Controles de toque: setas na tela andam, PULAR pula (ou voa com asas,
// enquanto segurado). Segurar o botão é igual a segurar a tecla: dá para
// andar e pular ao mesmo tempo com dois dedos.
function bindTouch() {
  document.querySelectorAll("#touchControls [data-key]").forEach((btn) => {
    const k = btn.dataset.key;
    const on = (e) => { e.preventDefault(); Game.keys[k] = true; btn.classList.add("active"); };
    const off = (e) => { e.preventDefault(); Game.keys[k] = false; btn.classList.remove("active"); };
    btn.addEventListener("touchstart", on, { passive: false });
    btn.addEventListener("touchend", off, { passive: false });
    btn.addEventListener("touchcancel", off, { passive: false });
  });
  const jump = document.getElementById("touchJump");
  const jumpOn = (e) => {
    e.preventDefault();
    Game.keys[" "] = true;
    if (!hasWings() && Game.pos.grounded) {
      Game.pos.vy = JUMP_V;
      Game.pos.grounded = false;
    }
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
}

function hasWings() {
  return Game.myAppearance && Game.myAppearance.wings && Game.myAppearance.wings !== "nenhuma";
}

function onCanvasClick(e) {
  placeShamanAt(e.clientX, e.clientY);
}

// Xamã coloca o item no ponto do chão tocado/clicado.
function placeShamanAt(clientX, clientY) {
  if (!Game.isShaman || !Game.joined) return;
  const rect = Game.renderer.domElement.getBoundingClientRect();
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
  const ray = new THREE.Raycaster();
  ray.setFromCamera({ x: nx, y: ny }, Game.camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const point = new THREE.Vector3();
  ray.ray.intersectPlane(plane, point);
  if (point) {
    TocaSocket.send({ type: "place", item: Game.selectedShamanItem, x: Math.round(point.x * 10) / 10, z: Math.round(point.z * 10) / 10 });
  }
}

function animate() {
  if (!Game.joined) return;
  requestAnimationFrame(animate);
  const dt = Math.min(Game.clock.getDelta(), 0.05);
  const P = window.TOCA_PHYSICS;
  const map = Game.map;

  // direção (WASD / setas)
  let dx = 0, dz = 0;
  if (Game.keys["w"] || Game.keys["arrowup"]) dz -= 1;
  if (Game.keys["s"] || Game.keys["arrowdown"]) dz += 1;
  if (Game.keys["a"] || Game.keys["arrowleft"]) dx -= 1;
  if (Game.keys["d"] || Game.keys["arrowright"]) dx += 1;
  const len = Math.hypot(dx, dz);
  if (len > 0) { dx /= len; dz /= len; }

  const prevX = Game.pos.x, prevZ = Game.pos.z;
  let nx = Game.pos.x + dx * SPEED * dt;
  let nz = Game.pos.z + dz * SPEED * dt;
  nx = Math.max(-9.5, Math.min(9.5, nx));
  nz = Math.max(-9.5, Math.min(9.5, nz));
  // paredes bloqueiam (labirinto e borda da arena) — em qualquer altura:
  // nem andando, nem pulando, nem voando, nem em cima de caixa empilhada
  // se passa por dentro de parede (ver shared/physics.js hitsWall).
  if (P.hitsWall(map, nx, Game.pos.z, 0.35)) nx = Game.pos.x;
  if (P.hitsWall(map, nx, nz, 0.35)) nz = Game.pos.z;
  const fixed = P.resolveCircleObstacles(map, nx, nz, 0.35);
  nx = fixed.x; nz = fixed.z;
  // A empurrada da pedra roda depois da checagem de parede e pode jogar
  // o coelho para DENTRO de uma parede ou para fora da arena: a pedra
  // perto da cerca (mapa 1) empurrava o coelho para o outro lado da
  // cerca. Por isso a borda e as paredes são checadas DE NOVO depois da
  // empurrada — o coelho nunca termina o passo dentro de parede.
  nx = Math.max(-9.5, Math.min(9.5, nx));
  nz = Math.max(-9.5, Math.min(9.5, nz));
  if (P.hitsWall(map, nx, Game.pos.z, 0.35)) nx = Game.pos.x;
  if (P.hitsWall(map, nx, nz, 0.35)) nz = Game.pos.z;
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
  Game.pos.x = nx; Game.pos.z = nz;

  // vertical: asas voam, senão gravidade + pulo
  const platforms = allPlatforms();
  const prevY = Game.pos.y;
  if (hasWings() && Game.keys[" "]) {
    // Voar: segure ESPAÇO para subir (até 2,5 de altura). Se já estiver
    // acima disso (ex.: no platô do mapa 3), o voo só segura a altura.
    if (Game.pos.y < WINGS_MAX_Y) {
      Game.pos.y = Math.min(Game.pos.y + 3.5 * dt, WINGS_MAX_Y);
    }
    Game.pos.vy = 0;
    Game.flying = true;
    Game.pos.grounded = false;
  } else {
    Game.flying = false;
    Game.pos.vy -= map.gravity * dt;
    Game.pos.y += Game.pos.vy * dt;
    const top = P.landingTop(platforms, Game.pos.x, Game.pos.z, prevY, Game.pos.y);
    if (top !== null) {
      const kind = platforms.find((p) => p.top === top && P.pointInCenteredRect(Game.pos.x, Game.pos.z, p.x, p.z, p.w, p.d));
      Game.pos.y = top;
      Game.pos.vy = kind && kind.kind === "trampolim" ? 11 : 0;
      Game.pos.grounded = !(kind && kind.kind === "trampolim");
    } else if (Game.pos.y <= 0) {
      Game.pos.y = 0; Game.pos.vy = 0; Game.pos.grounded = true;
    } else {
      Game.pos.grounded = false;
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
      Game.pos.x = map.spawn.x; Game.pos.z = map.spawn.z; Game.pos.y = 0; Game.pos.vy = 0;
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
    }
  }

  // virar o coelho para onde anda + balanço das asas
  if (len > 0) {
    Game.myRabbit.rotation.y = Math.atan2(dx, dz);
  }
  if (Game.myAnimated && Game.myAnimated.wings) {
    const flap = Math.sin(Date.now() / 90) * 0.4;
    Game.myAnimated.wings.left.rotation.z = -0.35 - flap;
    Game.myAnimated.wings.right.rotation.z = 0.35 + flap;
  }
  Game.myRabbit.position.set(Game.pos.x, Game.pos.y, Game.pos.z);

  // balanço das cenouras no chão
  for (const c of Game.carrots.values()) {
    c.mesh.rotation.y += dt * 1.5;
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
    Game.isShaman = data.shaman === data.nickname;
    // Quem entrou com conta: aparência, itens e cenouras vêm do banco.
    if (data.appearance) window._myAppearance = data.appearance;
    if (data.owned && typeof window.syncShopSave === "function") window.syncShopSave(data.owned, data.appearance);
    Game.myAppearance = window._myAppearance || {};
    enterGame(data.map, Game.myAppearance);
    syncCarrots(data.carrots || []);
    updateHud({ mapIndex: data.mapIndex, timeLeft: 60 });
    if (data.myCarrots !== undefined && data.myCarrots !== null) updateMyScore(null, data.myCarrots);
    toast(data.shaman === data.nickname ? "Você é o XAMÃ deste mapa! Ajude os outros coelhos." : data.shaman ? `Xamã deste mapa: ${data.shaman}` : "Você é o primeiro coelho! O jogo começa já já.");
    return;
  }
  if (!Game.joined) return;

  if (data.type === "mapStart") {
    Game.map = data.map;
    Game.isShaman = data.shaman === Game.myNick;
    rebuildMyRabbit();
    loadMap(data.map);
    syncCarrots(data.carrots || []);
    Game.pos = { x: data.map.spawn.x, y: 0, z: data.map.spawn.z, vy: 0, grounded: true };
    Game.camTarget = { x: Game.pos.x, y: 0, z: Game.pos.z };
    Game.hasCarrot = false;
    Game.takenCarrots = new Set(); // novo mapa: as cenouras voltam para todo mundo
    Game.pickedThisMap = 0;
    Game.enteredHole = false;
    dropCarriedCarrot();
    updateHud({ mapIndex: data.mapIndex, timeLeft: data.timeLeft });
    showBanner(`Mapa ${data.mapIndex + 1}: ${data.map.name} — ${data.map.tip}`);
    toast(data.shaman === Game.myNick ? "Você é o XAMÃ! Use as teclas 1-4 e clique no chão." : `Xamã: ${data.shaman}`);
    updateShamanMenu();
    return;
  }
  if (data.type === "state") {
    syncCarrots(data.carrots || []);
    syncObjects(data.objects || []);
    updateHud({ mapIndex: data.mapIndex, timeLeft: data.timeLeft, finishCountdown: data.finishCountdown });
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
        r = { group: built.group, animated: built.animated, x: p.x, y: p.y, z: p.z };
        Game.scene.add(built.group);
        Game.remotes.set(p.nickname, r);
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
    if (data.by === Game.myNick) toast(`Cenoura! +1 ponto (total: ${data.score})`);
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
    showScoreboard(`Fim de jogo! Campeão: ${data.winner}`, data.scoreboard, "Clique em Jogar de novo para recomeçar.");
    document.getElementById("btnRestart").style.display = "inline-block";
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
  if (info.mapIndex !== undefined && Game.map) {
    document.getElementById("hudMap").textContent = `Mapa ${info.mapIndex + 1}/4: ${Game.map.name}`;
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
    html += `<div class="shamanBody">` + items.map((it) =>
      `<button data-item="${it.id}" class="${Game.selectedShamanItem === it.id ? "sel" : ""}">[${it.key}] ${it.name}</button>`
    ).join(" ") + `<p class="shamanHint">Clique no chão para colocar o item e ajudar os coelhos a chegarem às cenouras e à toca!</p></div>`;
  }
  menu.innerHTML = html;
  document.getElementById("shamanToggle").onclick = () => {
    Game.shamanMenuOpen = !Game.shamanMenuOpen;
    updateShamanMenu();
  };
  menu.querySelectorAll("button[data-item]").forEach((b) => {
    b.onclick = () => { Game.selectedShamanItem = b.dataset.item; updateShamanMenu(); };
  });
}
