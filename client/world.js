// Toca do Coelho — monta o mapa 3D a partir dos dados reais de server/maps.js.
// O chão tem textura desenhada por tema (grama, rocha, labirinto), com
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

// ---------- texturas desenhadas em canvas (baratas, sem pesar no celular) ----------
const TEX_CACHE = {};
function canvasTexture(size, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function woodTexture() {
  if (TEX_CACHE.wood) return TEX_CACHE.wood;
  TEX_CACHE.wood = canvasTexture(128, (ctx, s) => {
    ctx.fillStyle = "#b07d3f"; ctx.fillRect(0, 0, s, s);
    for (let p = 0; p < 4; p++) {
      const y = p * 32;
      ctx.fillStyle = p % 2 ? "#a06f33" : "#bb8748";
      ctx.fillRect(0, y, s, 30);
      ctx.fillStyle = "rgba(90,55,20,0.55)";
      ctx.fillRect(0, y + 30, s, 2);
      ctx.strokeStyle = "rgba(90,55,20,0.35)"; ctx.lineWidth = 1;
      for (let g = 0; g < 5; g++) {
        ctx.beginPath();
        const gy = y + 6 + g * 5;
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(40, gy + 3, 90, gy - 3, s, gy + 2);
        ctx.stroke();
      }
    }
  });
  return TEX_CACHE.wood;
}
function stoneTexture() {
  if (TEX_CACHE.stone) return TEX_CACHE.stone;
  TEX_CACHE.stone = canvasTexture(128, (ctx, s) => {
    ctx.fillStyle = "#8d8d8d"; ctx.fillRect(0, 0, s, s);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) {
      const g = 110 + Math.floor(rnd() * 70);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.beginPath();
      ctx.arc(rnd() * s, rnd() * s, 2 + rnd() * 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(60,60,60,0.5)"; ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      let x = rnd() * s, y = rnd() * s;
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.5) * 40; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  });
  return TEX_CACHE.stone;
}
function dirtTexture() {
  if (TEX_CACHE.dirt) return TEX_CACHE.dirt;
  TEX_CACHE.dirt = canvasTexture(128, (ctx, s) => {
    ctx.fillStyle = "#7a5230"; ctx.fillRect(0, 0, s, s);
    let seed = 13;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 320; i++) {
      const g = Math.floor(rnd() * 60);
      ctx.fillStyle = `rgb(${122 + g},${82 + Math.floor(g * 0.6)},${48 + Math.floor(g * 0.4)})`;
      ctx.beginPath();
      ctx.arc(rnd() * s, rnd() * s, 1 + rnd() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  return TEX_CACHE.dirt;
}

// Buraco: preto no meio que some nas bordas, como um buraco de verdade
// no chão (em vez de um retângulo preto chapado). A borda transparente
// deixa ver a terra por baixo.
function pitTexture() {
  if (TEX_CACHE.pit) return TEX_CACHE.pit;
  TEX_CACHE.pit = canvasTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.05, s / 2, s / 2, s * 0.5);
    g.addColorStop(0, "rgba(0,0,0,0.98)");
    g.addColorStop(0.55, "rgba(5,5,12,0.95)");
    g.addColorStop(0.85, "rgba(10,10,20,0.45)");
    g.addColorStop(1, "rgba(10,10,20,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  });
  return TEX_CACHE.pit;
}

// Fundo ilustrado fixo por mapa (céu, montanhas, nuvens): um plano grande
// atrás da área de jogo. Ele NÃO se move — só os coelhos se movem.
function buildBackdrop(map) {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 512;
  const ctx = c.getContext("2d");
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = (top, bottom) => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512);
  };
  const cloud = (x, y, s) => {
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.38, 0, 0, Math.PI * 2);
    ctx.ellipse(x - s * 0.55, y + s * 0.08, s * 0.6, s * 0.28, 0, 0, Math.PI * 2);
    ctx.ellipse(x + s * 0.55, y + s * 0.08, s * 0.6, s * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const mountain = (x, baseY, w, h, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w, baseY); ctx.lineTo(x, baseY - h); ctx.lineTo(x + w, baseY);
    ctx.closePath(); ctx.fill();
  };
  const bird = (x, y, s) => {
    ctx.strokeStyle = "#333"; ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.7, x, y);
    ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.7, x + s, y);
    ctx.stroke();
  };
  const stars = (n) => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * 1024, y = rnd() * 330, r = rnd() < 0.12 ? 3.2 : 1.4;
      ctx.fillStyle = `rgba(255,255,255,${0.5 + rnd() * 0.5})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  };
  const pines = (y, color, n, hMin, hMax) => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * 1024, h = hMin + rnd() * (hMax - hMin), w = h * 0.28;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - w, y); ctx.lineTo(x, y - h); ctx.lineTo(x + w, y);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(x - w * 0.12, y, w * 0.24, h * 0.14);
    }
  };

  if (map.id === 1) {
    // Mar de Lava: céu alaranjado, sol, vulcões com lava
    sky("#ff7b2f", "#ffd9a0");
    const g = ctx.createRadialGradient(830, 90, 10, 830, 90, 150);
    g.addColorStop(0, "rgba(255,230,150,0.95)"); g.addColorStop(1, "rgba(255,230,150,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(830, 90, 44, 0, Math.PI * 2); ctx.fill();
    cloud(180, 110, 70); cloud(420, 70, 55); cloud(650, 150, 60);
    mountain(120, 512, 320, 300, "#5a2c1c");
    mountain(430, 512, 380, 380, "#3a1f16");
    mountain(760, 512, 340, 320, "#5a2c1c");
    mountain(990, 512, 280, 260, "#3a1f16");
    ctx.fillStyle = "#ff4500";
    for (const [x, w] of [[430, 26], [120, 20], [760, 22]]) {
      ctx.beginPath();
      ctx.moveTo(x - w / 2, 132); ctx.lineTo(x + w / 2, 132);
      ctx.lineTo(x + w * 0.4, 512); ctx.lineTo(x - w * 0.4, 512);
      ctx.closePath(); ctx.fill();
    }
    bird(300, 200, 12); bird(360, 230, 10); bird(560, 180, 11);
  } else if (map.id === 2) {
    // Ilhas no Céu: céu azul, nuvens, montanhas verdes, ilhas flutuantes
    sky("#5fb2f0", "#d6f0ff");
    ctx.fillStyle = "#fff8d6"; ctx.beginPath(); ctx.arc(140, 80, 40, 0, Math.PI * 2); ctx.fill();
    cloud(260, 130, 80); cloud(560, 90, 65); cloud(840, 160, 75); cloud(430, 210, 55);
    mountain(150, 512, 360, 220, "#8fbf7f");
    mountain(480, 512, 400, 280, "#6a994e");
    mountain(820, 512, 380, 240, "#8fbf7f");
    mountain(1020, 512, 260, 200, "#6a994e");
    for (const [x, y, w] of [[300, 260, 90], [720, 300, 110], [520, 340, 70]]) {
      ctx.fillStyle = "#6a994e";
      ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#7a5230";
      ctx.beginPath(); ctx.moveTo(x - w * 0.8, y + 4); ctx.lineTo(x + w * 0.8, y + 4);
      ctx.lineTo(x, y + w * 0.55); ctx.closePath(); ctx.fill();
    }
    bird(200, 180, 12); bird(640, 220, 11); bird(900, 260, 10);
  } else if (map.id === 3) {
    // Toca no Alto: penhasco, pinheiros e montanhas
    sky("#8ecae6", "#d6f0ff");
    ctx.fillStyle = "#fff8d6"; ctx.beginPath(); ctx.arc(880, 80, 42, 0, Math.PI * 2); ctx.fill();
    cloud(200, 100, 70); cloud(500, 70, 55);
    mountain(500, 512, 420, 220, "#7fb069");
    mountain(900, 512, 360, 190, "#8fbf7f");
    ctx.fillStyle = "#8b5a2b";
    ctx.beginPath();
    ctx.moveTo(0, 512); ctx.lineTo(0, 140); ctx.lineTo(120, 110);
    ctx.lineTo(220, 210); ctx.lineTo(180, 300); ctx.lineTo(260, 400); ctx.lineTo(200, 512);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#6b4423";
    ctx.beginPath();
    ctx.moveTo(0, 300); ctx.lineTo(90, 260); ctx.lineTo(150, 340); ctx.lineTo(60, 420); ctx.lineTo(0, 400);
    ctx.closePath(); ctx.fill();
    pines(512, "#1b4332", 30, 70, 150);
    bird(420, 180, 12); bird(480, 210, 10);
  } else if (map.id === 4) {
    // Labirinto Verde: floresta em camadas com raios de sol
    sky("#a8e0a0", "#e8f5d8");
    const g = ctx.createRadialGradient(512, 60, 20, 512, 60, 420);
    g.addColorStop(0, "rgba(255,250,200,0.55)"); g.addColorStop(1, "rgba(255,250,200,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = "#fff3b0"; ctx.beginPath(); ctx.arc(512, 60, 40, 0, Math.PI * 2); ctx.fill();
    cloud(180, 90, 60); cloud(820, 120, 65);
    mountain(300, 512, 380, 200, "#40916c");
    mountain(750, 512, 400, 230, "#2d6a4f");
    pines(512, "#2d6a4f", 34, 90, 190);
    pines(512, "#1b4332", 30, 60, 130);
    bird(350, 170, 11); bird(700, 200, 10);
  } else if (map.id === 5) {
    // Céu e Nuvens: céu salmão/pêssego, nuvens grandes, plataformas de
    // terra com grama, como na foto de referência (só o estilo).
    sky("#f4a988", "#ffd9c0");
    ctx.fillStyle = "#fff3d6"; ctx.beginPath(); ctx.arc(120, 90, 42, 0, Math.PI * 2); ctx.fill();
    cloud(200, 130, 95); cloud(480, 80, 80); cloud(760, 150, 90); cloud(920, 70, 70); cloud(340, 220, 65);
    // plataformas flutuantes ao longe (terra com grama)
    for (const [x, y, w] of [[180, 330, 110], [520, 280, 130], [850, 340, 100], [360, 400, 90], [680, 420, 110]]) {
      ctx.fillStyle = "#6a994e";
      ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#7a5230";
      ctx.beginPath(); ctx.moveTo(x - w * 0.8, y + 4); ctx.lineTo(x + w * 0.8, y + 4);
      ctx.lineTo(x, y + w * 0.5); ctx.closePath(); ctx.fill();
    }
    bird(300, 200, 12); bird(640, 180, 11); bird(880, 240, 10);
  } else if (map.id === 6) {
    // Noite e Lua: céu azul escuro, lua cheia grande, estrelas, nuvens,
    // tochas e plataformas flutuantes (só o estilo da foto de referência).
    sky("#0b1e3a", "#16294d");
    stars(120);
    // lua cheia grande, à esquerda
    const g = ctx.createRadialGradient(200, 140, 20, 200, 140, 140);
    g.addColorStop(0, "rgba(240,240,220,0.5)"); g.addColorStop(1, "rgba(240,240,220,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = "#f5f5dc"; ctx.beginPath(); ctx.arc(200, 140, 72, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(200,200,180,0.6)";
    ctx.beginPath(); ctx.arc(180, 120, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(220, 160, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(210, 105, 7, 0, Math.PI * 2); ctx.fill();
    cloud(420, 110, 70); cloud(700, 90, 80); cloud(880, 180, 65);
    // plataformas flutuantes ao longe (terra com grama, silhueta escura)
    for (const [x, y, w] of [[300, 330, 110], [620, 290, 120], [880, 350, 95], [450, 410, 90]]) {
      ctx.fillStyle = "#3a5a3a";
      ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#4a3220";
      ctx.beginPath(); ctx.moveTo(x - w * 0.8, y + 4); ctx.lineTo(x + w * 0.8, y + 4);
      ctx.lineTo(x, y + w * 0.5); ctx.closePath(); ctx.fill();
    }
    // morcegos no céu
    bird(500, 160, 10); bird(560, 200, 9); bird(760, 140, 11);
  } else if (map.id === 7) {
    // Lago Congelado: céu azul claro de inverno, sol branco, neve,
    // pinheiros com neve e montanhas geladas — tudo branquinho e azul.
    sky("#a8d0e8", "#e8f4fa");
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(150, 90, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath(); ctx.arc(150, 90, 60, 0, Math.PI * 2); ctx.fill();
    cloud(300, 120, 80); cloud(600, 80, 70); cloud(850, 140, 75); cloud(450, 200, 60);
    mountain(200, 512, 340, 200, "#cfe8f5");
    mountain(550, 512, 400, 260, "#a8d0e8");
    mountain(880, 512, 360, 220, "#cfe8f5");
    pines(512, "#2d6a4f", 24, 60, 120);
    // flocos de neve caindo
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (let i = 0; i < 60; i++) {
      ctx.beginPath(); ctx.arc(rnd() * 1024, rnd() * 512, 1.5 + rnd() * 2, 0, Math.PI * 2); ctx.fill();
    }
    bird(350, 180, 11); bird(700, 200, 10);
  } else if (map.id === 0) {
    // Lounge: parede quentinha de sala de estar, com um telão grande no
    // meio, luzinhas penduradas e quadros — um lugar de descanso.
    sky("#e76f51", "#f4a261");
    ctx.fillStyle = "#8b5a2b";
    ctx.fillRect(0, 380, 1024, 132); // rodapé de madeira
    // telão grande na parede
    ctx.fillStyle = "#2b2b2b";
    ctx.fillRect(312, 90, 400, 230);
    ctx.fillStyle = "#111";
    ctx.fillRect(326, 104, 372, 202);
    ctx.fillStyle = "#3a3a3a";
    ctx.font = "bold 44px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("📺  TELÃO", 512, 215);
    // luzinhas penduradas
    const lightColors = ["#ffd23e", "#ff8fa3", "#7fb069", "#8ecae6"];
    for (let i = 0; i < 16; i++) {
      const x = 40 + i * 62;
      const y = 60 + Math.sin(i * 0.9) * 18;
      ctx.strokeStyle = "#5b3a1e"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 31, 40); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = lightColors[i % lightColors.length];
      ctx.beginPath(); ctx.arc(x, y + 8, 9, 0, Math.PI * 2); ctx.fill();
    }
    // quadros na parede
    for (const [x, color] of [[120, "#2d9d5f"], [880, "#3a86ff"]]) {
      ctx.fillStyle = "#6b4423"; ctx.fillRect(x - 55, 140, 110, 90);
      ctx.fillStyle = color; ctx.fillRect(x - 47, 148, 94, 74);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 40px sans-serif";
      ctx.fillText("🐰", x, 205);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 30),
    new THREE.MeshBasicMaterial({ map: tex, fog: false })
  );
  mesh.position.set(0, 9, -26);
  return mesh;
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
  } else if (map.id === 4) {
    // Labirinto Verde: faixas de grama cortada
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
      ctx.fillRect(i * (S / 10), 0, S / 10, S);
    }
  }

  // Caminho de terra do nascimento até as cenouras e a toca (só onde o
  // caminho não cruza lava nem buraco — para não enganar ninguém).
  // No mapa de espinhos não há caminho de terra: o caminho são as ilhas.
  // No lounge também não há caminho: lá é descanso, não partida.
  if (map.id !== 4 && !map.thorns && map.id !== 0) {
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
  // mapa de espinhos: decoração só no nascimento (área segura)
  if (map.thorns) {
    const safe = (map.thorns.safe || []).some((s) => x >= s.x && x <= s.x + s.w && z >= s.z && z <= s.z + s.d);
    if (!safe) return false;
  }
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

  // fundo ilustrado fixo atrás da área de jogo (não se move)
  g.add(buildBackdrop(map));

  // chão com textura do tema
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(19, 19),
    new THREE.MeshStandardMaterial({ map: groundTexture(map) })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  g.add(floor);

  // cerca de madeira ao redor do mapa (só visual: o coelho já não sai de ±9.5)
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture() });
  const woodDark = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x8a6a42 });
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

  // espinhos (mapa 2): o chão inteiro é espinhoso, menos o nascimento e
  // menos onde há plataforma em cima. InstancedMesh: centenas de espinhos
  // num só desenho, sem pesar no celular. Pontudos e escuros, bem
  // diferentes da lava laranja.
  if (map.thorns) {
    const thornGeo = new THREE.ConeGeometry(0.17, 0.55, 6);
    const thornMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true });
    const trnd = mulberry32(map.id * 7919 + 777);
    const inSafe = (x, z) => (map.thorns.safe || []).some((s) =>
      x >= s.x - 0.15 && x <= s.x + s.w + 0.15 && z >= s.z - 0.15 && z <= s.z + s.d + 0.15);
    const underPlatform = (x, z) => (map.platforms || []).some((p) =>
      Math.abs(x - p.x) < p.w / 2 + 0.3 && Math.abs(z - p.z) < p.d / 2 + 0.3);
    const spots = [];
    for (let x = -9.3; x <= 9.3; x += 0.62) {
      for (let z = -9.3; z <= 9.3; z += 0.62) {
        if (inSafe(x, z) || underPlatform(x, z)) continue;
        spots.push([x + (trnd() - 0.5) * 0.25, z + (trnd() - 0.5) * 0.25]);
      }
    }
    const thorns = new THREE.InstancedMesh(thornGeo, thornMat, spots.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    const tones = [0x2e4a34, 0x24382a, 0x3a5a40, 0x1d2b22];
    spots.forEach(([x, z], i) => {
      e.set((trnd() - 0.5) * 0.35, trnd() * Math.PI, (trnd() - 0.5) * 0.35);
      q.setFromEuler(e);
      const s = 0.8 + trnd() * 0.5;
      sc.set(s, s * (0.9 + trnd() * 0.4), s);
      v.set(x, 0.27 * sc.y, z);
      m4.compose(v, q, sc);
      thorns.setMatrixAt(i, m4);
      thorns.setColorAt(i, col.setHex(tones[i % tones.length]));
    });
    thorns.instanceMatrix.needsUpdate = true;
    if (thorns.instanceColor) thorns.instanceColor.needsUpdate = true;
    thorns.receiveShadow = true;
    thorns.userData.isThorns = true;
    g.add(thorns);
    g.userData.thornMesh = thorns;
  }

  // buracos (plano escuro, um pouco abaixo do chão; no céu, azul de céu)
  for (const p of map.pits || []) {
    const pit = new THREE.Mesh(
      new THREE.PlaneGeometry(p.w, p.d),
      map.id === 2
        ? new THREE.MeshBasicMaterial({ color: 0xaee3ff })
        : new THREE.MeshBasicMaterial({ map: pitTexture(), transparent: true, depthWrite: false })
    );
    pit.rotation.x = -Math.PI / 2;
    pit.position.set(p.x + p.w / 2, 0.01, p.z + p.d / 2);
    g.add(pit);
  }

  // plataformas (caixas sólidas) — cor do tema: ilha de grama, rocha, morro
  const topGrass = new THREE.MeshStandardMaterial({ color: 0x7fb069 });
  const dirt = new THREE.MeshStandardMaterial({ map: dirtTexture() });
  const rockMat = new THREE.MeshStandardMaterial({ map: stoneTexture() });
  const hillTop = new THREE.MeshStandardMaterial({ color: 0x6a994e });
  const iceTop = new THREE.MeshStandardMaterial({ color: 0xd6eefc, roughness: 0.15, metalness: 0.1 });
  const iceSide = new THREE.MeshStandardMaterial({ color: 0x9fc8e8, roughness: 0.3 });
  function platformMats() {
    if (map.id === 2 || map.id === 5 || map.id === 6) return [dirt, dirt, topGrass, dirt, dirt, dirt];
    if (map.id === 3) return [dirt, dirt, hillTop, dirt, dirt, dirt];
    if (map.id === 1) return rockMat;
    if (map.id === 7) return [iceSide, iceSide, iceTop, iceSide, iceSide, iceSide];
    return new THREE.MeshStandardMaterial({ color: 0xb08954 });
  }
  const platMats = platformMats();
  for (const pl of map.platforms || []) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(pl.w, pl.top, pl.d), platMats);
    box.position.set(pl.x, pl.top / 2, pl.z);
    box.receiveShadow = true;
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

  // tochas (mapa 6, Noite e Lua): poste de madeira com chama acesa
  // (cone emissivo laranja) no topo da plataforma — luz de verdade no
  // mapa da noite.
  for (const t of map.torches || []) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 1.1, 8),
      new THREE.MeshStandardMaterial({ color: 0x6b4423 })
    );
    pole.position.set(t.x, t.y + 0.55, t.z);
    pole.castShadow = true;
    g.add(pole);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.55, 10),
      new THREE.MeshStandardMaterial({ color: 0xff8c1a, emissive: 0xff6d00, emissiveIntensity: 1.2 })
    );
    flame.position.set(t.x, t.y + 1.35, t.z);
    g.add(flame);
    const glow = new THREE.PointLight(0xff8c1a, 0.7, 5);
    glow.position.set(t.x, t.y + 1.4, t.z);
    g.add(glow);
  }

  // paredes do labirinto (cerca-viva, 2 de altura — o visual de sempre).
  // A borda da arena (cerca: true) não desenha cerca-viva: a cerca de
  // madeira ao redor do mapa já é o visual dela.
  const hedgeTex = hedgeTexture();
  for (const w of map.walls || []) {
    if (w.cerca) continue;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: hedgeTex, transparent: true });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w.w, 2, w.d), mat);
    wall.position.set(w.x + w.w / 2, 1, w.z + w.d / 2);
    wall.receiveShadow = true;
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
      crater.receiveShadow = true;
      g.add(crater);
    } else if (ob.kind === "sofa") {
      // sofá do lounge: base + encosto + braços (só contornar — o coelho
      // não atravessa, o obstáculo circular já bloqueia o caminho)
      const sofaMat = new THREE.MeshStandardMaterial({ color: 0xe63946 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 1.2), sofaMat);
      base.position.set(ob.x, 0.25, ob.z);
      base.castShadow = true; base.receiveShadow = true;
      g.add(base);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 0.3), new THREE.MeshStandardMaterial({ color: 0xd62828 }));
      back.position.set(ob.x, 0.75, ob.z - 0.55);
      back.castShadow = true;
      g.add(back);
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 1.2), sofaMat);
        arm.position.set(ob.x + side * 1.3, 0.7, ob.z);
        arm.castShadow = true;
        g.add(arm);
      }
      // almofadinhas coloridas
      for (let i = -1; i <= 1; i++) {
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.7), new THREE.MeshStandardMaterial({ color: [0xffd23e, 0x3a86ff, 0x2d9d5f][i + 1] }));
        cushion.position.set(ob.x + i * 0.75, 0.55, ob.z);
        g.add(cushion);
      }
    } else {
      // pedra com faces (dodecaedro) em vez de bola lisa
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(ob.r, 0),
        new THREE.MeshStandardMaterial({ color: 0x8d99ae, flatShading: true })
      );
      rock.scale.y = 0.7;
      rock.rotation.y = rnd() * Math.PI;
      rock.position.set(ob.x, 0.3, ob.z);
      rock.castShadow = true;
      rock.receiveShadow = true;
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
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 8), new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x9a7a52 }));
    trunk.position.y = 0.45;
    trunk.castShadow = true;
    t.add(trunk);
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.1, 10), new THREE.MeshStandardMaterial({ color: 0x2d6a4f }));
    c1.position.y = 1.3;
    c1.castShadow = true;
    t.add(c1);
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.85, 10), new THREE.MeshStandardMaterial({ color: 0x40916c }));
    c2.position.y = 1.95;
    c2.castShadow = true;
    t.add(c2);
    // frutinhas vermelhas na copa
    for (let i = 0; i < 4; i++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshStandardMaterial({ color: 0xe63946 }));
      const a = rnd() * Math.PI * 2;
      fruit.position.set(Math.cos(a) * 0.45, 1.1 + rnd() * 0.7, Math.sin(a) * 0.45);
      t.add(fruit);
    }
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
    // Toca no Alto: árvores nos cantos + flores
    for (let i = 0; i < 3; i++) {
      const spot = freeSpotNearEdge();
      if (spot) g.add(tree(spot.x, spot.z));
    }
    const flowerColors = [0xff8fa3, 0xffd23e, 0xffffff];
    scatter(20, (x, z) => flower(x, z, flowerColors[Math.floor(rnd() * flowerColors.length)]));
  } else if (map.id === 4) {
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

  // ---------- lounge (v7): telão na parede norte + tapete redondo ----------
  if (map.id === 0) {
    // tapete redondo no meio da sala (onde os coelhos se reúnem)
    const rug = new THREE.Mesh(
      new THREE.CircleGeometry(3, 32),
      new THREE.MeshStandardMaterial({ color: 0xe63946 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.02, 2);
    rug.receiveShadow = true;
    g.add(rug);
    const rugInner = new THREE.Mesh(
      new THREE.CircleGeometry(2, 32),
      new THREE.MeshStandardMaterial({ color: 0xffd23e })
    );
    rugInner.rotation.x = -Math.PI / 2;
    rugInner.position.set(0, 0.03, 2);
    g.add(rugInner);
    // telão grande na parede norte (8 x 4,5): tela escura + moldura de
    // madeira. O vídeo de verdade aparece no telão da tela (DOM) quando
    // alguém cola um link do YouTube; aqui fica a TV da sala.
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 5.1, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x6b4423 })
    );
    frame.position.set(0, 3, -9.5);
    g.add(frame);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 4.5),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x222222, emissiveIntensity: 0.4 })
    );
    screen.position.set(0, 3, -9.38);
    g.add(screen);
    const screenText = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 1),
      new THREE.MeshStandardMaterial({ color: 0xffd23e, emissive: 0xffd23e, emissiveIntensity: 0.5 })
    );
    screenText.position.set(0, 3, -9.36);
    g.add(screenText);
  }

  // ---------- toca EM PÉ: monte de terra + porta em arco ----------
  // No lounge não há toca: lá é descanso, não partida.
  if (map.id !== 0) {
  const hole = map.hole;
  const burrow = new THREE.Group();
  // Toca congelada (v11, mapa 7): o monte é de gelo/neve, não de terra.
  const moundMat = map.id === 7
    ? new THREE.MeshStandardMaterial({ color: 0xd6eefc, roughness: 0.15, metalness: 0.1, transparent: true })
    : new THREE.MeshStandardMaterial({ map: dirtTexture(), transparent: true });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 14), moundMat);
  mound.scale.set(1.35, 0.8, 1.15);
  mound.position.y = 0.28;
  mound.castShadow = true;
  mound.receiveShadow = true;
  burrow.add(mound);
  g.userData.occluders.push(mound);
  // grama no topo do monte (no gelo: floquinhos de neve no lugar)
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 6), map.id === 7 ? new THREE.MeshStandardMaterial({ color: 0xffffff }) : tuftMat);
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
  } // fim da toca (não há toca no lounge)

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
  body.castShadow = true;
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

// Cenoura DOURADA (v11): igual à normal, mas DOURADA e brilhando —
// ninguém confunde. Corpo dourado com brilho (emissivo), folhas
// douradas e um anel de luz (brilho) em volta, que pulsa no jogo.
function buildGoldenCarrotMesh() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.5, 12),
    new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xaa7700, emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.3 })
  );
  body.rotation.x = Math.PI; // ponta para baixo
  body.position.y = 0.16;
  body.castShadow = true;
  group.add(body);
  for (let i = -1; i <= 1; i++) {
    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.32, 6),
      new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xaa8800, emissiveIntensity: 0.4 })
    );
    leaf.position.set(i * 0.08, 0.55, 0);
    leaf.rotation.z = -i * 0.4;
    group.add(leaf);
  }
  // anel de brilho em volta (pulsante, ver o loop do jogo)
  const glow = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.03, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85 })
  );
  glow.rotation.x = Math.PI / 2;
  glow.position.y = 0.15;
  group.add(glow);
  group.userData.golden = true;
  group.userData.glow = glow;
  return group;
}

// Objeto do xamã (tábua, caixa, balão, trampolim, mola).
function buildShamanObjectMesh(obj) {
  const group = new THREE.Group();
  if (obj.item === "tabua" || obj.item === "tabua-fina") {
    // Tábua (v17): o grupo do PIVÔ fica no ponto do prego (dx, h/2, dz)
    // e a tábua é desenhada deslocada para o outro lado — assim o giro
    // do prego AMARELO é em volta do prego, não do meio da tábua (ponte
    // que balança, gangorra). Sem prego amarelo o pivô não gira (o
    // rotation.z fica em 0). O prego aparece na cor do tipo: vermelho
    // fixa, amarelo balança. Sem prego, não há pino nenhum (a tábua cai).
    const isThin = obj.item === "tabua-fina";
    const w = isThin ? 4.5 : 3, h = isThin ? 0.15 : 0.2, d = isThin ? 0.5 : 0.8;
    const ndx = obj.nail ? (obj.nail.dx || 0) : 0;
    const ndz = obj.nail ? (obj.nail.dz || 0) : 0;
    const pivot = new THREE.Group();
    pivot.position.set(ndx, h / 2, ndz);
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ map: woodTexture() })
    );
    plank.position.set(-ndx, 0, -ndz);
    plank.castShadow = true;
    plank.receiveShadow = true;
    pivot.add(plank);
    if (obj.nail) {
      const nailMat = new THREE.MeshStandardMaterial({
        color: obj.nail.color === "yellow" ? 0xffd23e : 0xe63946, metalness: 0.4, roughness: 0.4,
      });
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), nailMat);
      pin.position.set(0, 0.05, 0);
      pivot.add(pin);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), nailMat);
      head.position.set(0, 0.19, 0);
      pivot.add(head);
    }
    group.add(pivot);
    group.userData.pivot = pivot;
  } else if (obj.item === "caixa") {
    // a caixa pode estar empilhada: o grupo fica na altura do apoio
    // (obj.bottom) e a caixa (1,0 de altura) fica centrada em 0,5.
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ map: woodTexture() })
    );
    box.position.y = 0.5;
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);
  } else if (obj.item === "balao") {
    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xff5d8f })
    );
    balloon.scale.set(1, 1.2, 1);
    balloon.position.y = 2.6;
    balloon.castShadow = true;
    group.add(balloon);
    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.25, 0.9),
      new THREE.MeshStandardMaterial({ map: woodTexture() })
    );
    basket.position.y = 2.2;
    basket.castShadow = true;
    group.add(basket);
    // Cordinha (v17): pendurada embaixo da cesta (do fundo dela, 2,07,
    // até 0,72 — 1,35 m de corda), para o coelho se prender e voar junto
    // com o balão. A bolinha na ponta é a "alça" onde o coelho segura.
    const string = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.35, 6),
      new THREE.MeshStandardMaterial({ color: 0x5b3a1e })
    );
    string.position.y = 1.4;
    group.add(string);
    const grip = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xffd23e })
    );
    grip.position.y = 0.72;
    group.add(grip);
  } else if (obj.item === "trampolim") {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.25, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x3a86ff })
    );
    base.position.y = 0.12;
    base.castShadow = true;
    group.add(base);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: 0xffd23e })
    );
    pad.position.y = 0.3;
    group.add(pad);
  } else if (obj.item === "mola") {
    // Mola (v17): espiral vermelha bem visível, com base e topo
    // prateados. O grupo fica na altura escolhida (obj.bottom): a mola
    // tem 0,6 de altura. Não é sólida: só o encostar lança o coelho.
    const coilMat = new THREE.MeshStandardMaterial({ color: 0xe63946, metalness: 0.5, roughness: 0.4 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xc0c0c0, metalness: 0.7, roughness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.08, 16), steelMat);
    base.position.y = 0.04;
    base.castShadow = true;
    group.add(base);
    const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 16), steelMat);
    topDisc.position.y = 0.56;
    topDisc.castShadow = true;
    group.add(topDisc);
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 20), coilMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12 + i * 0.1;
      ring.castShadow = true;
      group.add(ring);
    }
    // "Alvo" invisível (v17): os anéis são finos e o clique do mouse
    // passava no meio deles sem acertar nada — sem isso, segurar ~0,8 s
    // para remover a mola não funcionava. Cilindro transparente (não
    // aparece, mas o raycast acerta) do tamanho da mola.
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.6, 12), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.position.y = 0.3;
    group.add(hit);
  }
  // o grupo fica na altura do apoio (obj.bottom): peça empilhada desenha
  // em cima da peça de baixo; no chão, bottom é 0 (como antes).
  // (v15, girar a tábua): o grupo gira com o ângulo que o xamã escolheu
  // — o prego (em coordenadas locais) gira junto com a tábua.
  group.rotation.y = obj.angle || 0;
  group.position.set(obj.x, obj.bottom || 0, obj.z);
  return group;
}

// Tábua fantasma (v10): a mesma tábua, TRANSPARENTE, para o xamã mirar
// onde vai colocar — não é sólida, não entra na colisão nem no servidor.
// (v15): o fantasma também tem SOMBRA — um plano escuro no chão, do
// tamanho da tábua, que gira junto com ela. É a sombra que a dona pediu
// para mirar: dá para ver onde a tábua vai cair antes de confirmar.
// opts (v17): nailMode ("red"/"yellow"/"none"), nailDx/nailDz (posição
// do prego, v10) e lift (altura no ar, 0 = no apoio) — com lift, a sombra
// fica ONDE A TÁBUA VAI POUSAR (no chão/apoio de baixo) e uma guia fina
// liga o fantasma à sombra.
function buildGhostPlankMesh(item, opts) {
  const group = new THREE.Group();
  const isThin = item === "tabua-fina";
  const w = isThin ? 4.5 : 3, h = isThin ? 0.15 : 0.2, d = isThin ? 0.5 : 0.8;
  const lift = opts && opts.lift ? opts.lift : 0;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffd23e, transparent: true, opacity: 0.45, depthWrite: false,
  });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  plank.position.y = h / 2;
  group.add(plank);
  // sombra do fantasma: plano escuro bem embaixo da tábua (na superfície
  // onde ela vai apoiar — o grupo fica na altura do apoio). Gira junto
  // com o fantasma, para mirar a tábua girada também. (v17) Com a tábua
  // no ar, a sombra desce até onde ela vai POUSAR.
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -lift + 0.01;
  shadow.userData.isGhostShadow = true;
  group.add(shadow);
  // guia (v17): linha fina do fantasma até o chão, para mirar a altura.
  if (lift > 0.01) {
    const guide = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, lift, 6),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })
    );
    guide.position.y = -lift / 2;
    group.add(guide);
  }
  // prego do fantasma (v17): pontinho na cor do tipo — vermelho fixa,
  // amarelo balança; sem prego, não há pontinho (a tábua vai cair).
  if (opts && (opts.nailMode === "red" || opts.nailMode === "yellow")) {
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 8),
      new THREE.MeshBasicMaterial({ color: opts.nailMode === "yellow" ? 0xffd23e : 0xe63946, transparent: true, opacity: 0.85, depthWrite: false })
    );
    dot.position.set(opts.nailDx || 0, h + 0.12, opts.nailDz || 0);
    group.add(dot);
  }
  return group;
}

// Mola fantasma (v17): a mesma mola, TRANSPARENTE, na altura escolhida,
// com guia até o chão e sombra embaixo (para mirar onde ela vai ficar).
function buildGhostSpringMesh(ghostY) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffd23e, transparent: true, opacity: 0.45, depthWrite: false });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.08, 16), mat);
  base.position.y = 0.04;
  group.add(base);
  const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 16), mat);
  topDisc.position.y = 0.56;
  group.add(topDisc);
  for (let i = 0; i < 5; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 20), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.12 + i * 0.1;
    group.add(ring);
  }
  const guide = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, ghostY, 6),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })
  );
  guide.position.y = -ghostY / 2;
  group.add(guide);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -ghostY + 0.01;
  shadow.userData.isGhostShadow = true;
  group.add(shadow);
  return group;
}
