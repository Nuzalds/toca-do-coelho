// Toca do Coelho — monta o mapa 3D a partir dos dados reais de server/maps.js.
// O fundo é FIXO (a câmera não rola); só os coelhos se movem.

function hexColor(c) {
  return new THREE.Color(c);
}

function buildMapGroup(map) {
  const g = new THREE.Group();
  const floorMat = new THREE.MeshStandardMaterial({ color: hexColor(map.floorColor) });

  // chão (19 x 19, centrado na origem)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(19, 19), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  g.add(floor);

  // lava (plano laranja, um pouco acima do chão)
  for (const lv of map.lava || []) {
    const lava = new THREE.Mesh(
      new THREE.PlaneGeometry(lv.w, lv.d),
      new THREE.MeshStandardMaterial({ color: 0xff4500, emissive: 0xcc2200, emissiveIntensity: 0.7 })
    );
    lava.rotation.x = -Math.PI / 2;
    lava.position.set(lv.x + lv.w / 2, 0.02, lv.z + lv.d / 2);
    lava.userData.isLava = true;
    g.add(lava);
  }

  // buracos (plano preto, um pouco abaixo do chão)
  for (const p of map.pits || []) {
    const pit = new THREE.Mesh(
      new THREE.PlaneGeometry(p.w, p.d),
      new THREE.MeshBasicMaterial({ color: 0x050505 })
    );
    pit.rotation.x = -Math.PI / 2;
    pit.position.set(p.x + p.w / 2, 0.01, p.z + p.d / 2);
    g.add(pit);
  }

  // plataformas (caixas sólidas)
  for (const pl of map.platforms || []) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(pl.w, pl.top, pl.d),
      new THREE.MeshStandardMaterial({ color: 0xb08954 })
    );
    box.position.set(pl.x, pl.top / 2, pl.z);
    g.add(box);
    // borda da plataforma
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(pl.w + 0.06, 0.08, pl.d + 0.06),
      new THREE.MeshStandardMaterial({ color: 0x6b4423 })
    );
    edge.position.set(pl.x, pl.top - 0.04, pl.z);
    g.add(edge);
  }

  // paredes do labirinto
  for (const w of map.walls || []) {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(w.w, 2, w.d),
      new THREE.MeshStandardMaterial({ color: 0x1b5e20 })
    );
    wall.position.set(w.x + w.w / 2, 1, w.z + w.d / 2);
    g.add(wall);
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

  // toca: cilindro escuro + aro
  const hole = map.hole;
  const holeMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.7, 0.3, 24),
    new THREE.MeshStandardMaterial({ color: 0x120a05 })
  );
  holeMesh.position.set(hole.x, hole.y + 0.05, hole.z);
  g.add(holeMesh);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.7, 0.12, 10, 24),
    new THREE.MeshStandardMaterial({ color: 0x8b5a2b })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.set(hole.x, hole.y + 0.16, hole.z);
  g.add(rim);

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
