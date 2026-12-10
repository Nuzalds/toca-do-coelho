// Toca do Coelho — monta o mapa 3D a partir dos dados reais de server/maps.js.
// O chão tem textura desenhada por tema (grama, rocha, lua, labirinto), com
// cerca, flores, árvores e nuvens — para o mapa ser fácil de entender.
// A toca é uma entrada EM PÉ (monte de terra + porta em arco), virada para
// onde os coelhos nascem. A câmera do jogo SEGUE o coelho (ver game.js).

function hexColor(c) {
  return new THREE.Color(c);
}

// Gerador de números aleatórios com semente: o mapa fica igual sempre.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- textura do chão (canvas 512x512 = mundo 19x19) ----------
function groundTexture(map) {
  const S = 512, U = S / 19; // pixels por unidade
  const cv = document.createElement("canvas");
  cv.width = S; cv.height = S;
  const ctx = cv.getContext("2d");
  const px = (x) => (x + 9.5) * U;
  const pz = (z) => (z + 9.5) * U;
  const rnd = mulberry32(map.id * 7919 + 13);

  ctx.fillStyle = map.floorColor;
  ctx.fillRect(0, 0, S, S);

  // manchas de cor (grama, terra, rocha) — o chão deixa de ser um plano liso
  for (let i = 0; i < 900; i++) {
    const light = rnd() > 0.5;
    ctx.fillStyle = light ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.07)";
    ctx.beginPath();
    ctx.arc(rnd() * S, rnd() * S, 1 + rnd() * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (map.id === 1) {
    // Mar de Lava: rachaduras escuras e cinzas
    ctx.strokeStyle = "rgba(20,10,5,0.55)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      let x = rnd() * S, y = rnd() * S;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) { x += (rnd() - 0.5) * 60; y += (rnd() - 0.5) * 60; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = "rgba(120,120,120,0.16)";
      ctx.beginPath(); ctx.ellipse(rnd() * S, rnd() * S, 20 + rnd() * 30, 12 + rnd() * 20, rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
  } else if (map.id === 2) {
    // Ilhas no Céu: flores e folhinhas no gramado
    const colors = ["#ff8fa3", "#ffd23e", "#ffffff", "#b388ff"];
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath(); ctx.arc(rnd() * S, rnd() * S, 2.5 + rnd() * 2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (map.id === 3) {
    // Lua Leve: crateras cinzentas
    for (let i = 0; i < 11; i++) {
      const x = rnd() * S, y = rnd() * S, r = 8 + rnd() * 18;
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
    }
  } else if (map.id === 5) {
    // Labirinto Verde: faixas de grama cortada
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
      ctx.fillRect(i * (S / 10), 0, S / 10, S);
    }
  }

  // Caminho de terra do nascimento até as cenouras e a toca (só onde o
  // caminho não cruza lava nem buraco — para não enganar ninguém).
  if (map.id !== 5) {
    const clear = (x1, z1, x2, z2) => {
      for (let d = 0; d <= 1.001; d += 0.05) {
        const x = x1 + (x2 - x1) * d, z = z1 + (z2 - z1) * d;
        for (const lv of map.lava || []) {
          if (x >= lv.x - 0.4 && x <= lv.x + lv.w + 0.4 && z >= lv.z - 0.4 && z <= lv.z + lv.d + 0.4) return false;
        }
        for (const p of map.pits || []) {
          if (x >= p.x - 0.4 && x <= p.x + p.w + 0.4 && z >= p.z - 0.4 && z <= p.z + p.d + 0.4) return false;
        }
      }
      return true;
    };
    ctx.strokeStyle = "rgba(139,90,43,0.5)";
    ctx.lineWidth = 24;
    ctx.lineCap = "round";
    const pts = [{ x: map.spawn.x, z: map.spawn.z }, ...map.carrots.map((c) => ({ x: c.x, z: c.z })), { x: map.hole.x, z: map.hole.z }];
    for (let i = 0; i < pts.length - 1; i++) {
      if (!clear(pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z)) continue;
      ctx.beginPath();
      ctx.moveTo(px(pts[i].x), pz(pts[i].z));
      ctx.lineTo(px(pts[i + 1].x), pz(pts[i + 1].z));
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// Textura de cerca-viva (paredes do labirinto).
function hedgeTexture() {
  const S = 128;
  const cv = document.createElement("canvas");
  cv.width = S; cv.height = S;
  const ctx = cv.getContext("2d");
  const rnd = mulberry32(4242);
  ctx.fillStyle = "#1b5e20";
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.12)";
    ctx.beginPath(); ctx.arc(rnd() * S, rnd() * S, 1 + rnd() * 3, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// O ponto (x,z) está livre para decoração? (longe de nascimento, toca,
// cenouras, plataformas, paredes, lava, buracos e obstáculos)
function isFreeSpot(map, x, z, m) {
  const dSpawn = Math.hypot(x - map.spawn.x, z - map.spawn.z);
  if (dSpawn < 1.6) return false;
  const dHole = Math.hypot(x - map.hole.x, z - map.hole.z);
  if (dHole < 1.8) return false;
  for (const c of map.carrots) if (Math.hypot(x - c.x, z - c.z) < 1.3) return false;
  for (const lv of map.lava || []) {
    if (x >= lv.x - m && x <= lv.x + lv.w + m && z >= lv.z - m && z <= lv.z + lv.d + m) return false;
  }
  for (const p of map.pits || []) {
    if (x >= p.x - m && x <= p.x + p.w + m && z >= p.z - m && z <= p.z + p.d + m) return false;
  }
  for (const w of map.walls || []) {
    if (x >= w.x - m && x <= w.x + w.w + m && z >= w.z - m && z <= w.z + w.d + m) return false;
  }
  for (const pl of map.platforms || []) {
    if (Math.abs(x - pl.x) < pl.w / 2 + m && Math.abs(z - pl.z) < pl.d / 2 + m) return false;
  }
  for (const ob of map.obstacles || []) {
    if (Math.hypot(x - ob.x, z - ob.z) < ob.r + m) return false;
  }
  return true;
}

function buildMapGroup(map) {
  const g = new THREE.Group();
  g.userData.wallMeshes = [];
  g.userData.lavaMeshes = [];
  g.userData.clouds = [];
  g.userData.occluders = [];
  const rnd = mulberry32(map.id * 7919 + 13);

  // chão com textura do tema
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(19, 19),
    new THREE.MeshStandardMaterial({ map: groundTexture(map) })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  g.add(floor);

  // cerca de madeira ao redor do mapa (só visual: o coelho já não sai de ±9.5)
  const wood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x6b4423 });
  for (let i = 0; i <= 10; i++) {
    const t = -9.7 + i * 1.94;
    for (const [x, z] of [[t, -9.7], [t, 9.7], [-9.7, t], [9.7, t]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.7, 0.18), woodDark);
      post.position.set(x, 0.35, z);
      g.add(post);
    }
  }
  for (const y of [0.3, 0.58]) {
    for (const [w, d, x, z] of [[19.6, 0.1, 0, -9.7], [19.6, 0.1, 0, 9.7], [0.1, 19.6, -9.7, 0], [0.1, 19.6, 9.7, 0]]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), wood);
      rail.position.set(x, y, z);
      g.add(rail);
    }
  }

  // lava (plano laranja, um pouco acima do chão) — pisca no loop do jogo
  for (const lv of map.lava || []) {
    const lava = new THREE.Mesh(
      new THREE.PlaneGeometry(lv.w, lv.d),
      new THREE.MeshStandardMaterial({ color: 0xff4500, emissive: 0xcc2200, emissiveIntensity: 0.7 })
    );
    lava.rotation.x = -Math.PI / 2;
    lava.position.set(lv.x + lv.w / 2, 0.02, lv.z + lv.d / 2);
    lava.userData.isLava = true;
    g.add(lava);
    g.userData.lavaMeshes.push(lava);
    // pedras escuras boiando na lava (só visual)
    for (let i = 0; i < 3; i++) {
      const chunk = new THREE.Mesh(
        new THREE.SphereGeometry(0.3 + rnd() * 0.25, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x2b1a12 })
      );
      chunk.scale.y = 0.4;
      chunk.position.set(lv.x + 2 + rnd() * (lv.w - 4), 0.05, lv.z + 0.7 + rnd() * (lv.d - 1.4));
      g.add(chunk);
    }
  }

  // buracos (plano escuro, um pouco abaixo do chão; no céu, azul de céu)
  for (const p of map.pits || []) {
    const pit = new THREE.Mesh(
      new THREE.PlaneGeometry(p.w, p.d),
      new THREE.MeshBasicMaterial({ color: map.id === 2 ? 0xaee3ff : 0x050505 })
    );
    pit.rotation.x = -Math.PI / 2;
    pit.position.set(p.x + p.w / 2, 0.01, p.z + p.d / 2);
    g.add(pit);
  }

  // plataformas (caixas sólidas) — cor do tema: ilha de grama, rocha, lua, morro
  const topGrass = new THREE.MeshStandardMaterial({ color: 0x7fb069 });
  const dirt = new THREE.MeshStandardMaterial({ color: 0x8b5a2b });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a6a58 });
  const moonMat = new THREE.MeshStandardMaterial({ color: 0x8a8f98 });
  const hillTop = new THREE.MeshStandardMaterial({ color: 0x6a994e });
  function platformMats() {
    if (map.id === 2) return [dirt, dirt, topGrass, dirt, dirt, dirt];
    if (map.id === 3) return moonMat;
    if (map.id === 4) return [dirt, dirt, hillTop, dirt, dirt, dirt];
    if (map.id === 1) return rockMat;
    return new THREE.MeshStandardMaterial({ color: 0xb08954 });
  }
  const platMats = platformMats();
  for (const pl of map.platforms || []) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(pl.w, pl.top, pl.d), platMats);
    box.position.set(pl.x, pl.top / 2, pl.z);
    box.material = Array.isArray(platMats)
      ? platMats.map((m) => { const c = m.clone(); c.transparent = true; return c; })
      : (() => { const c = platMats.clone(); c.transparent = true; return c; })();
    g.add(box);
    g.userData.occluders.push(box);
    // borda da plataforma
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(pl.w + 0.06, 0.08, pl.d + 0.06),
      new THREE.MeshStandardMaterial({ color: 0x6b4423 })
    );
    edge.position.set(pl.x, pl.top - 0.04, pl.z);
    g.add(edge);
  }

  // paredes do labirinto (cerca-viva)
  const hedgeTex = hedgeTexture();
  for (const w of map.walls || []) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: hedgeTex, transparent: true });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w.w, 2, w.d), mat);
    wall.position.set(w.x + w.w / 2, 1, w.z + w.d / 2);
    g.add(wall);
    g.userData.wallMeshes.push(wall);
    g.userData.occluders.push(wall);
    // topo mais claro da cerca-viva
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(w.w + 0.08, 0.14, w.d + 0.08),
      new THREE.MeshStandardMaterial({ color: 0x2d6a4f })
    );
    trim.position.set(w.x + w.w / 2, 2.02, w.z + w.d / 2);
    g.add(trim);
  }

  // obstáculos (pedras e crateras)
  for (const ob of map.obstacles || []) {
    if (ob.kind === "cratera") {
      const crater = new THREE.Mesh(
        new THREE.CylinderGeometry(ob.r, ob.r, 0.15, 20),
        new THREE.MeshStandardMaterial({ color: 0x6c757d })
      );
      crater.position.set(ob.x, 0.07, ob.z);
      g.add(crater);
    } else {
      const rock = new THREE.Mesh(
        new THREE.SphereGeometry(ob.r, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x8d99ae })
      );
      rock.scale.y = 0.7;
      rock.position.set(ob.x, 0.3, ob.z);
      g.add(rock);
    }
  }

  // ---------- decoração do tema (só visual, nunca bloqueia) ----------
  const tuftMat = new THREE.MeshStandardMaterial({ color: 0x4c9a2a });
  const tuftMat2 = new THREE.MeshStandardMaterial({ color: 0x6a994e });
  function grassTuft(x, z) {
    const tuft = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 6), i % 2 ? tuftMat : tuftMat2);
      blade.position.set((rnd() - 0.5) * 0.16, 0.14, (rnd() - 0.5) * 0.16);
      blade.rotation.z = (rnd() - 0.5) * 0.5;
      tuft.add(blade);
    }
    tuft.position.set(x, 0, z);
    return tuft;
  }
  function flower(x, z, color) {
    const f = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 6), tuftMat2);
    stem.position.y = 0.11;
    f.add(stem);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshStandardMaterial({ color }));
    head.position.y = 0.24;
    f.add(head);
    f.position.set(x, 0, z);
    return f;
  }
  function tree(x, z) {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0x6b4423 }));
    trunk.position.y = 0.45;
    t.add(trunk);
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.1, 10), new THREE.MeshStandardMaterial({ color: 0x2d6a4f }));
    c1.position.y = 1.3;
    t.add(c1);
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.85, 10), new THREE.MeshStandardMaterial({ color: 0x40916c }));
    c2.position.y = 1.95;
    t.add(c2);
    t.position.set(x, 0, z);
    return t;
  }
  function freeSpotNearEdge() {
    for (let i = 0; i < 60; i++) {
      const x = (rnd() * 2 - 1) * 9, z = (rnd() * 2 - 1) * 9;
      if ((Math.abs(x) < 6 && Math.abs(z) < 6)) continue;
      if (isFreeSpot(map, x, z, 0.6)) return { x, z };
    }
    return null;
  }
  function scatter(count, make) {
    let placed = 0, tries = 0;
    while (placed < count && tries < count * 20) {
      tries++;
      const x = (rnd() * 2 - 1) * 8.8, z = (rnd() * 2 - 1) * 8.8;
      if (!isFreeSpot(map, x, z, 0.5)) continue;
      g.add(make(x, z));
      placed++;
    }
  }
  // tufos de grama em todos os mapas
  scatter(34, grassTuft);
  if (map.id === 2) {
    // Ilhas no Céu: flores + nuvens flutuando ao redor
    const flowerColors = [0xff8fa3, 0xffd23e, 0xffffff, 0xb388ff];
    scatter(22, (x, z) => flower(x, z, flowerColors[Math.floor(rnd() * flowerColors.length)]));
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    for (let i = 0; i < 5; i++) {
      const cloud = new THREE.Group();
      const n = 3 + Math.floor(rnd() * 2);
      for (let j = 0; j < n; j++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.6 + rnd() * 0.5, 10, 8), cloudMat);
        puff.position.set(j * 0.9 - n * 0.45, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.6);
        puff.scale.y = 0.6;
        cloud.add(puff);
      }
      const side = i % 2 ? 1 : -1;
      const baseX = side * (10.5 + rnd() * 3);
      const baseZ = -12 + rnd() * 22;
      cloud.position.set(baseX, 4.5 + rnd() * 2, baseZ);
      cloud.userData.baseX = baseX;
      cloud.userData.phase = rnd() * Math.PI * 2;
      g.add(cloud);
      g.userData.clouds.push(cloud);
    }
  } else if (map.id === 3) {
    // Lua Leve: pedras lunares claras e crateras a mais
    scatter(8, (x, z) => {
      const rock = new THREE.Mesh(new THREE.SphereGeometry(0.3 + rnd() * 0.3, 10, 8), new THREE.MeshStandardMaterial({ color: 0xb8bec8 }));
      rock.scale.y = 0.6;
      rock.position.set(x, 0.12, z);
      return rock;
    });
    scatter(6, (x, z) => {
      const crater = new THREE.Mesh(new THREE.CylinderGeometry(0.5 + rnd() * 0.4, 0.5 + rnd() * 0.4, 0.06, 16), new THREE.MeshStandardMaterial({ color: 0x6c757d }));
      crater.position.set(x, 0.03, z);
      return crater;
    });
  } else if (map.id === 4) {
    // Toca no Alto: árvores nos cantos + flores
    for (let i = 0; i < 3; i++) {
      const spot = freeSpotNearEdge();
      if (spot) g.add(tree(spot.x, spot.z));
    }
    const flowerColors = [0xff8fa3, 0xffd23e, 0xffffff];
    scatter(20, (x, z) => flower(x, z, flowerColors[Math.floor(rnd() * flowerColors.length)]));
  } else if (map.id === 5) {
    // Labirinto Verde: arbustos redondos nos cantos
    scatter(10, (x, z) => {
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.45 + rnd() * 0.2, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1b5e20 }));
      bush.scale.y = 0.8;
      bush.position.set(x, 0.3, z);
      return bush;
    });
  } else if (map.id === 1) {
    // Mar de Lava: pedras escuras nas bordas
    scatter(8, (x, z) => {
      const rock = new THREE.Mesh(new THREE.SphereGeometry(0.35 + rnd() * 0.3, 10, 8), new THREE.MeshStandardMaterial({ color: 0x4a3b32 }));
      rock.scale.y = 0.6;
      rock.position.set(x, 0.12, z);
      return rock;
    });
  }

  // ---------- toca EM PÉ: monte de terra + porta em arco ----------
  const hole = map.hole;
  const burrow = new THREE.Group();
  const moundMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, transparent: true });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 14), moundMat);
  mound.scale.set(1.35, 0.8, 1.15);
  mound.position.y = 0.28;
  burrow.add(mound);
  g.userData.occluders.push(mound);
  // grama no topo do monte
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 6), tuftMat);
    blade.position.set((rnd() - 0.5) * 0.9, 1.05, -0.3 + (rnd() - 0.5) * 0.4);
    blade.rotation.z = (rnd() - 0.5) * 0.4;
    burrow.add(blade);
  }
  // porta escura em arco, virada para o nascimento (na frente do monte,
  // que tem até 1,21 de profundidade — a porta fica em z 1,22 para aparecer)
  const door = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 24),
    new THREE.MeshStandardMaterial({ color: 0x1a0f08 })
  );
  door.position.set(0, 0.62, 1.22);
  burrow.add(door);
  // arco de madeira ao redor da porta
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.09, 10, 20, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x6b4423 })
  );
  arch.position.set(0, 0.62, 1.24);
  burrow.add(arch);
  // postes e viga da porta
  const postMat = new THREE.MeshStandardMaterial({ color: 0x6b4423 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.16), postMat);
    post.position.set(side * 0.72, 0.62, 1.22);
    burrow.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.16, 0.16), postMat);
  beam.position.set(0, 1.3, 1.22);
  burrow.add(beam);
  // cenourinha de placa no topo do monte (é aqui que se entra!)
  const sign = buildCarrotMesh();
  sign.scale.set(1.5, 1.5, 1.5);
  sign.position.set(0, 1.25, 0.1);
  sign.rotation.z = 0.3;
  burrow.add(sign);
  // anel no chão marcando a entrada (maior que o monte, para aparecer)
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.45, 0.07, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0x6b4423 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.06, 0);
  burrow.add(ring);
  burrow.position.set(hole.x, hole.y, hole.z);
  // a porta fica virada para onde os coelhos nascem
  burrow.rotation.y = Math.atan2(map.spawn.x - hole.x, map.spawn.z - hole.z);
  g.add(burrow);

  return g;
}

// Cenoura 3D: cone laranja (ponta para baixo) + folhas verdes.
function buildCarrotMesh() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.42, 12),
    new THREE.MeshStandardMaterial({ color: 0xff7b00 })
  );
  body.rotation.x = Math.PI; // ponta para baixo
  body.position.y = 0.14;
  group.add(body);
  for (let i = -1; i <= 1; i++) {
    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.28, 6),
      new THREE.MeshStandardMaterial({ color: 0x2d9d5f })
    );
    leaf.position.set(i * 0.07, 0.48, 0);
    leaf.rotation.z = -i * 0.4;
    group.add(leaf);
  }
  return group;
}

// Objeto do xamã (tábua, caixa, balão, trampolim).
function buildShamanObjectMesh(obj) {
  const group = new THREE.Group();
  if (obj.item === "tabua") {
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(3, 0.2, 0.8),
      new THREE.MeshStandardMaterial({ color: 0xd9a05b })
    );
    plank.position.y = 0.1;
    group.add(plank);
  } else if (obj.item === "caixa") {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0xc68a4b })
    );
    box.position.y = 0.5;
    group.add(box);
  } else if (obj.item === "balao") {
    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xff5d8f })
    );
    balloon.scale.set(1, 1.2, 1);
    balloon.position.y = 2.6;
    group.add(balloon);
    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.25, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x8b5a2b })
    );
    basket.position.y = 2.2;
    group.add(basket);
  } else if (obj.item === "trampolim") {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.25, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x3a86ff })
    );
    base.position.y = 0.12;
    group.add(base);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: 0xffd23e })
    );
    pad.position.y = 0.3;
    group.add(pad);
  }
  group.position.set(obj.x, 0, obj.z);
  return group;
}
