// Toca do Coelho — monta o coelho 3D a partir da aparência escolhida.
// Corpo, orelhas compridas, rabinho; chapéu, roupinha e asas aparecem no jogo.
// O xamã ganha uma faixa dourada com pena para todo mundo reconhecer.

function furColorHex(furId) {
  const found = (window.TOCA_ITEMS ? window.TOCA_ITEMS.FUR_COLORS : []).find((c) => c.id === furId);
  return found ? found.color : "#f5f0e6";
}

function eyeColorHex(eyeId) {
  const found = (window.TOCA_ITEMS ? window.TOCA_ITEMS.EYE_COLORS : []).find((c) => c.id === eyeId);
  return found ? found.color : "#5b3a1e";
}

function mat(color, opts) {
  return new THREE.MeshStandardMaterial(Object.assign({ color }, opts || {}));
}

function buildRabbit(appearance, isShaman) {
  const fur = furColorHex(appearance.fur || "branco");
  const eyes = eyeColorHex(appearance.eyes || "castanho");
  const group = new THREE.Group();
  const animated = { wings: null };
  // O xamã fica EM PÉ (corpo ereto, cabeça mais alta), é MAIOR (1,35x) e
  // usa chapéu de mago + cajado — todo mundo reconhece na hora.
  const UP = !!isShaman;
  const bodyY = UP ? 0.5 : 0.32;
  const bodyScale = UP ? [1, 1.15, 1.05] : [1, 0.9, 1.25];
  const headY = UP ? 0.98 : 0.62;
  const headZ = UP ? 0.12 : 0.3;
  const dy = UP ? 0.36 : 0; // cabelo/chapéu/roupa sobem junto com a cabeça
  const dz = UP ? -0.18 : 0;

  // corpo
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), mat(fur));
  body.scale.set(bodyScale[0], bodyScale[1], bodyScale[2]);
  body.position.y = bodyY;
  group.add(body);

  // cabeça
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), mat(fur));
  head.position.set(0, headY, headZ);
  group.add(head);

  // orelhas
  const earShape = appearance.ears || "compridas";
  const earGeo = new THREE.SphereGeometry(0.09, 12, 12);
  function makeEar(side) {
    const ear = new THREE.Group();
    const outer = new THREE.Mesh(earGeo, mat(fur));
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), mat("#ffb6c1"));
    inner.scale.set(1, 2.2, 0.5);
    inner.position.z = 0.03;
    ear.add(outer);
    ear.add(inner);
    if (earShape === "compridas") {
      outer.scale.set(1, 3.2, 0.6);
      ear.position.set(side * 0.12, 0.92, 0.28);
      ear.rotation.z = -side * 0.12;
    } else if (earShape === "caidas") {
      outer.scale.set(1, 2.6, 0.6);
      ear.position.set(side * 0.2, 0.82, 0.28);
      ear.rotation.z = -side * 1.1;
    } else if (earShape === "curtinhas") {
      outer.scale.set(1, 1.4, 0.6);
      ear.position.set(side * 0.11, 0.82, 0.28);
    } else { // dobrada: uma orelha dobrada
      outer.scale.set(1, 3.2, 0.6);
      ear.position.set(side * 0.12, 0.92, 0.28);
      ear.rotation.z = -side * (side < 0 ? 1.6 : 0.12);
    }
    // xamã em pé: orelhas sobem junto com a cabeça e ficam retinhas
    ear.position.y += dy;
    ear.position.z += dz;
    if (UP) ear.rotation.z = -side * 0.08;
    return ear;
  }
  group.add(makeEar(-1));
  group.add(makeEar(1));

  // rabinho
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), mat("#ffffff"));
  tail.position.set(0, 0.35, -0.4);
  group.add(tail);

  // olhos
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), mat(eyes));
    eye.position.set(side * 0.09, headY + 0.04, headZ + 0.2);
    group.add(eye);
  }
  // nariz
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), mat("#ff8fa3"));
  nose.position.set(0, headY - 0.04, headZ + 0.23);
  group.add(nose);

  // cabelo
  const hairColor = "#5b3a1e";
  const hair = appearance.hair || "nenhum";
  if (hair === "topete") {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 10), mat(hairColor));
    tuft.position.set(0, headY + 0.28, headZ);
    group.add(tuft);
  } else if (hair === "franja") {
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.12), mat(hairColor));
    fringe.position.set(0, headY + 0.16, headZ + 0.14);
    group.add(fringe);
  } else if (hair === "moicano") {
    const mohawk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.32), mat("#d62828"));
    mohawk.position.set(0, headY + 0.28, headZ);
    group.add(mohawk);
  } else if (hair === "comprido") {
    const long = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.08), mat(hairColor));
    long.position.set(0, headY - 0.07, headZ - 0.2);
    group.add(long);
  } else if (hair === "trancinhas") {
    for (const side of [-1, 1]) {
      const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), mat(hairColor));
      braid.position.set(side * 0.26, headY - 0.07, headZ);
      group.add(braid);
    }
  }

  // chapéu (o xamã usa o chapéu de mago dele, não o da loja)
  const hat = UP ? "nenhum" : (appearance.hat || "nenhum");
  if (hat === "festa") {
    const party = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 12), mat("#ff5d8f"));
    party.position.set(0, 1.0, 0.28);
    group.add(party);
  } else if (hat === "palha") {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 16), mat("#e9c46a"));
    brim.position.set(0, 0.86, 0.28);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat("#e9c46a"));
    dome.position.set(0, 0.86, 0.28);
    group.add(brim); group.add(dome);
  } else if (hat === "bone") {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat("#d62828"));
    cap.position.set(0, 0.82, 0.28);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.14), mat("#d62828"));
    brim.position.set(0, 0.84, 0.48);
    group.add(cap); group.add(brim);
  } else if (hat === "cartola") {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.28, 14), mat("#222222"));
    top.position.set(0, 0.98, 0.28);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 16), mat("#222222"));
    brim.position.set(0, 0.85, 0.28);
    group.add(top); group.add(brim);
  } else if (hat === "coroa") {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.12, 12), mat("#ffd23e", { metalness: 0.6, roughness: 0.3 }));
    crown.position.set(0, 0.9, 0.28);
    group.add(crown);
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 6), mat("#ffd23e", { metalness: 0.6, roughness: 0.3 }));
      const a = (i / 4) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.14, 1.0, 0.28 + Math.sin(a) * 0.14);
      group.add(spike);
    }
  }

  // roupinha
  const clothes = appearance.clothes || "nenhuma";
  if (clothes === "camiseta") {
    const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.26, 16), mat("#3a86ff"));
    shirt.position.set(0, bodyY, 0);
    group.add(shirt);
  } else if (clothes === "vestido") {
    const dress = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.5, 16), mat("#ff8fa3"));
    dress.position.set(0, bodyY - 0.1, 0);
    group.add(dress);
  } else if (clothes === "casaco") {
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.32, 16), mat("#2d9d5f"));
    coat.position.set(0, bodyY, 0);
    group.add(coat);
  } else if (clothes === "super") {
    const suit = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.26, 16), mat("#3a86ff"));
    suit.position.set(0, bodyY, 0);
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), mat("#d62828", { side: THREE.DoubleSide }));
    cape.position.set(0, bodyY + 0.13, -0.36);
    cape.rotation.x = 0.25;
    group.add(suit); group.add(cape);
  }

  // asas (voam de verdade: segure ESPAÇO para subir)
  const wings = appearance.wings || "nenhuma";
  if (wings !== "nenhuma") {
    const wingL = new THREE.Group();
    const wingR = new THREE.Group();
    const wingMat = wings === "borboleta" ? mat("#ff9f1c") : mat("#ffffff");
    for (const [g, side] of [[wingL, -1], [wingR, 1]]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.24), wingMat);
      panel.position.x = side * 0.24;
      g.add(panel);
      if (wings === "borboleta") {
        const spot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mat("#7b2fbe"));
        spot.position.set(side * 0.3, 0.03, 0);
        g.add(spot);
      }
      g.position.set(0, bodyY + 0.23, -0.18);
      g.rotation.z = side * 0.35;
      group.add(g);
    }
    animated.wings = { left: wingL, right: wingR };
  }

  // xamã: EM PÉ, MAIOR, de chapéu de mago roxo e com cajado — todo mundo
  // vê quem é o xamã de longe. (O chapéu da loja não aparece no xamã.)
  if (isShaman) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 8, 20), mat("#ffd23e", { metalness: 0.6, roughness: 0.3 }));
    band.position.set(0, headY + 0.18, headZ);
    band.rotation.x = Math.PI / 2 - 0.35;
    group.add(band);
    const feather = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 8), mat("#7b2fbe"));
    feather.position.set(0.1, headY + 0.43, headZ);
    feather.rotation.z = -0.3;
    group.add(feather);
    // chapéu de mago roxo, alto e pontudo, com faixa dourada
    const wizardBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.04, 18), mat("#7b2fbe"));
    wizardBrim.position.set(0, headY + 0.16, headZ);
    group.add(wizardBrim);
    const wizardHat = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 14), mat("#7b2fbe"));
    wizardHat.position.set(0, headY + 0.46, headZ);
    wizardHat.rotation.z = 0.12;
    group.add(wizardHat);
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.08, 14), mat("#ffd23e", { metalness: 0.6, roughness: 0.3 }));
    hatBand.position.set(0, headY + 0.2, headZ);
    group.add(hatBand);
    // patinha segurando o cajado
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), mat(fur));
    paw.position.set(0.38, bodyY + 0.1, 0.18);
    group.add(paw);
    // cajado com bola dourada brilhante na ponta
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 8), mat("#6b4423"));
    staff.position.set(0.42, 0.7, 0.1);
    group.add(staff);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xffd23e, emissive: 0xffaa00, emissiveIntensity: 0.9 })
    );
    orb.position.set(0.42, 1.4, 0.1);
    group.add(orb);
    // anel dourado no chão em volta do xamã
    const ring = new THREE.Mesh(
      new THREE.CircleGeometry(0.8, 28),
      new THREE.MeshStandardMaterial({ color: 0xffd23e, transparent: true, opacity: 0.7 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    group.add(ring);
    // o xamã é MAIOR que os outros coelhos
    group.scale.setScalar(1.35);
  }

  // o coelho projeta sombra no chão (menos o anel do xamã, que é
  // transparente e ficaria uma mancha redonda no chão)
  group.traverse((o) => {
    if (o.isMesh && !(o.material && o.material.transparent)) o.castShadow = true;
  });

  // escala base (1, ou 1,35 no xamã): a dança e o canto pulsam em volta
  // dela sem deixar o coelho maior ou menor para sempre (v7, emotes).
  group.userData.baseScale = isShaman ? 1.35 : 1;

  return { group, animated };
}
