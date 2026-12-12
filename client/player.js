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

  // óculos (v8): vestem SOBRE os olhos — a cor dos olhos continua a mesma.
  const glasses = appearance.glasses || "nenhum";
  if (glasses !== "nenhum") {
    const eyeY = headY + 0.04, eyeZ = headZ + 0.225;
    const frameColor = glasses === "coracao" ? "#d6336c" : "#222222";
    for (const side of [-1, 1]) {
      if (glasses === "coracao") {
        // lente em forma de coração: duas bolinhas + pontinha para baixo
        const heart = new THREE.Group();
        const lobeGeo = new THREE.SphereGeometry(0.035, 10, 10);
        const l1 = new THREE.Mesh(lobeGeo, mat("#ff5d8f"));
        l1.position.set(-0.028, 0.02, 0);
        const l2 = new THREE.Mesh(lobeGeo, mat("#ff5d8f"));
        l2.position.set(0.028, 0.02, 0);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.07, 4), mat("#ff5d8f"));
        tip.position.set(0, -0.03, 0);
        tip.rotation.x = Math.PI; // ponta para baixo
        tip.rotation.y = Math.PI / 4;
        heart.add(l1); heart.add(l2); heart.add(tip);
        heart.position.set(side * 0.09, eyeY, eyeZ);
        group.add(heart);
      } else {
        // armação redonda em volta de cada olho
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.011, 8, 20), mat(frameColor));
        ring.position.set(side * 0.09, eyeY, eyeZ);
        group.add(ring);
        if (glasses === "sol") {
          // lente escura (óculos de sol)
          const lens = new THREE.Mesh(new THREE.CircleGeometry(0.058, 20), new THREE.MeshStandardMaterial({ color: 0x111111, transparent: true, opacity: 0.9 }));
          lens.position.set(side * 0.09, eyeY, eyeZ - 0.004);
          group.add(lens);
        }
      }
      // haste até a orelha
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.012), mat(frameColor));
      temple.position.set(side * 0.19, eyeY + 0.01, headZ + 0.12);
      temple.rotation.y = -side * 0.5;
      group.add(temple);
    }
    // ponte entre as duas lentes
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.014), mat(frameColor));
    bridge.position.set(0, eyeY + 0.015, eyeZ);
    group.add(bridge);
  }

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
  } else if (hat === "laco-rosa" || hat === "laco-azul" || hat === "laco-vermelho") {
    // lacinho no topo da cabeça, ao lado da orelha esquerda
    const bowColor = hat === "laco-rosa" ? "#ff5d8f" : hat === "laco-azul" ? "#3a86ff" : "#d62828";
    const bow = new THREE.Group();
    const loopGeo = new THREE.SphereGeometry(0.07, 12, 12);
    const loopL = new THREE.Mesh(loopGeo, mat(bowColor));
    loopL.scale.set(1, 0.75, 0.45);
    loopL.position.set(-0.07, 0, 0);
    loopL.rotation.z = 0.5;
    const loopR = new THREE.Mesh(loopGeo, mat(bowColor));
    loopR.scale.set(1, 0.75, 0.45);
    loopR.position.set(0.07, 0, 0);
    loopR.rotation.z = -0.5;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), mat(bowColor));
    bow.add(loopL); bow.add(loopR); bow.add(knot);
    bow.position.set(-0.13, headY + 0.26, headZ);
    bow.rotation.x = -0.2;
    group.add(bow);
  } else if (hat === "aureola") {
    // auréola de anjo: anel dourado brilhante flutuando sobre a cabeça,
    // acima das orelhas, sem tapar o rosto
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.02, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xffd23e, emissive: 0xffb703, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.3 })
    );
    halo.rotation.x = Math.PI / 2; // deitado, como um anel flutuando
    halo.position.set(0, headY + 0.66, headZ);
    group.add(halo);
  }

  // roupinha (v8: desenhos mais caprichados — cada roupa tem detalhe
  // próprio. As roupas têm escala z 1,15 para ficarem por cima do corpo:
  // o corpo tem a frente em z ≈ 0,40 e as roupas antigas (raio 0,34)
  // ficavam escondidas dentro dele — por isso quase não apareciam.)
  const clothes = appearance.clothes || "nenhuma";
  if (clothes === "camiseta") {
    const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.26, 16), mat("#3a86ff"));
    shirt.scale.set(1, 1, 1.15);
    shirt.position.set(0, bodyY, 0);
    group.add(shirt);
    // listra branca no peito + bolsinho
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.355, 0.355, 0.06, 16), mat("#ffffff"));
    stripe.scale.set(1, 1, 1.18);
    stripe.position.set(0, bodyY + 0.05, 0);
    group.add(stripe);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.02), mat("#ffffff"));
    pocket.position.set(-0.12, bodyY + 0.06, 0.42);
    group.add(pocket);
  } else if (clothes === "vestido") {
    // Vestido de Festa: saia rodada, cintura dourada e lacinho no peito
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.52, 16), mat("#ff8fa3"));
    skirt.position.set(0, bodyY - 0.1, 0);
    group.add(skirt);
    const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.22, 16), mat("#ff5d8f"));
    bodice.scale.set(1, 1, 1.15);
    bodice.position.set(0, bodyY + 0.14, 0);
    group.add(bodice);
    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 16), mat("#ffd23e", { metalness: 0.5, roughness: 0.4 }));
    waist.scale.set(1, 1, 1.18);
    waist.position.set(0, bodyY + 0.03, 0);
    group.add(waist);
    const bow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), mat("#ff5d8f"));
    bow.scale.set(1.6, 0.8, 0.6);
    bow.position.set(0, bodyY + 0.16, 0.38);
    group.add(bow);
  } else if (clothes === "casaco") {
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.32, 16), mat("#2d9d5f"));
    coat.scale.set(1, 1, 1.15);
    coat.position.set(0, bodyY, 0);
    group.add(coat);
    // gola creme + 3 botões na frente
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.08, 16), mat("#fff3d6"));
    collar.scale.set(1, 1, 1.15);
    collar.position.set(0, bodyY + 0.16, 0);
    group.add(collar);
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), mat("#5b3a1e"));
      btn.position.set(0, bodyY + 0.08 - i * 0.09, 0.43);
      group.add(btn);
    }
  } else if (clothes === "super") {
    const suit = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.26, 16), mat("#3a86ff"));
    suit.scale.set(1, 1, 1.15);
    suit.position.set(0, bodyY, 0);
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), mat("#d62828", { side: THREE.DoubleSide }));
    cape.position.set(0, bodyY + 0.13, -0.42);
    cape.rotation.x = 0.25;
    group.add(suit); group.add(cape);
    // emblema dourado no peito
    const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), new THREE.MeshStandardMaterial({ color: 0xffd23e, metalness: 0.6, roughness: 0.3 }));
    emblem.position.set(0, bodyY + 0.06, 0.42);
    group.add(emblem);
  } else if (clothes === "pijama") {
    // Pijama Azul: macio, com estrelinhas brancas e golinha
    const pj = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.28, 16), mat("#7ec8e3"));
    pj.scale.set(1, 1, 1.15);
    pj.position.set(0, bodyY, 0);
    group.add(pj);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.06, 16), mat("#ffffff"));
    collar.scale.set(1, 1, 1.15);
    collar.position.set(0, bodyY + 0.15, 0);
    group.add(collar);
    for (const [sx, sy] of [[-0.12, 0.08], [0.12, 0.02], [0, -0.06]]) {
      const star = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), mat("#ffffff"));
      star.position.set(sx, bodyY + sy, 0.42);
      group.add(star);
    }
  } else if (clothes === "abelha") {
    // Fantasia de Abelha: amarelo com 2 listras pretas + anteninhas
    const bee = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.28, 16), mat("#ffd23e"));
    bee.scale.set(1, 1, 1.15);
    bee.position.set(0, bodyY, 0);
    group.add(bee);
    for (const sy of [0.06, -0.06]) {
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.355, 0.355, 0.05, 16), mat("#222222"));
      stripe.scale.set(1, 1, 1.18);
      stripe.position.set(0, bodyY + sy, 0);
      group.add(stripe);
    }
    for (const side of [-1, 1]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), mat("#222222"));
      ant.position.set(side * 0.08, headY + 0.32, headZ);
      ant.rotation.z = -side * 0.3;
      group.add(ant);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), mat("#ffd23e"));
      tip.position.set(side * 0.105, headY + 0.39, headZ);
      group.add(tip);
    }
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

  // ordem YXZ (yaw, pitch, roll): o rumo fica no rotation.y e a
  // inclinação para frente no rotation.x, sem travar nos rumos
  // leste/oeste. Com a ordem XYZ, o rotateX do pulo (v9) corrompia a
  // orientação e o coelho ficava deitado de lado depois do salto.
  group.rotation.order = 'YXZ';

  return { group, animated };
}
