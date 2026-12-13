// Toca do Coelho — efeitos sonoros sintetizados (v11, WebAudio).
// Sem baixar arquivo nenhum, sem música de ninguém: cada som é uma
// sequência de notas (frequência, duração, quando começa), tocada com
// oscilador. O AudioContext só é criado/usado depois da primeira
// interação da jogadora (regra de autoplay do navegador: sem gesto, não
// toca nada). Todos os sons obedecem ao botão de mudo (Game.musicMuted)
// — se o som estiver desligado, nada toca. Cada som tocado é registrado
// em window.__tocaSoundsLog (para os testes conferirem que o som certo
// disparou no momento certo — o navegador de teste não tem áudio, então
// o log é a prova, não o ouvido).
(function (root) {
  // Notas de cada som: f = frequência (Hz), t = quando começa (s),
  // d = duração (s). Onda senoidal (suave, sem estridência).
  const TOCA_SOUNDS = {
    // pulo: assobio rápido subindo (300 → 600 Hz)
    jump: [
      { f: 300, t: 0, d: 0.08 },
      { f: 600, t: 0.07, d: 0.08 },
    ],
    // cenoura: "plim" brilhante (880 → 1320 Hz)
    carrot: [
      { f: 880, t: 0, d: 0.1 },
      { f: 1320, t: 0.09, d: 0.12 },
    ],
    // dourada: arpejo especial subindo (4 notas, mais longo e festivo)
    golden: [
      { f: 660, t: 0, d: 0.1 },
      { f: 880, t: 0.09, d: 0.1 },
      { f: 1100, t: 0.18, d: 0.1 },
      { f: 1320, t: 0.27, d: 0.18 },
    ],
    // toca: sino quentinho (3 notas)
    hole: [
      { f: 523, t: 0, d: 0.12 },
      { f: 659, t: 0.1, d: 0.12 },
      { f: 784, t: 0.2, d: 0.2 },
    ],
    // vitória: fanfarra (4 notas, a última mais longa)
    victory: [
      { f: 523, t: 0, d: 0.15 },
      { f: 659, t: 0.14, d: 0.15 },
      { f: 784, t: 0.28, d: 0.15 },
      { f: 1047, t: 0.42, d: 0.3 },
    ],
    // clique de botão: "blip" curtinho
    click: [
      { f: 1200, t: 0, d: 0.05 },
    ],
    // mola (v17): "boing!" subindo rápido (150 → 900 Hz)
    spring: [
      { f: 150, t: 0, d: 0.1 },
      { f: 450, t: 0.08, d: 0.1 },
      { f: 900, t: 0.16, d: 0.15 },
    ],
  };

  // As notas de um som (cópia, para os testes conferirem sem tocar).
  function notesFor(name) {
    const seq = TOCA_SOUNDS[name];
    return seq ? seq.map((n) => ({ f: n.f, t: n.t, d: n.d })) : null;
  }

  function isMuted() {
    try {
      return !!(typeof Game !== "undefined" && Game.musicMuted);
    } catch (e) {
      return false;
    }
  }

  let audioCtx = null;
  function ensureAudio() {
    if (audioCtx) {
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      return audioCtx;
    }
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  // Destrava o áudio (chamar no primeiro gesto da jogadora — entrar no
  // jogo, clicar num botão — para o navegador liberar o som).
  function unlock() {
    ensureAudio();
  }

  // Toca um som pelo nome. Devolve false se estiver mudo ou se o som não
  // existir; true se registrou (e agendou) o som. O registro no log
  // acontece mesmo sem áudio (navegador de teste) — é a prova do teste.
  function playSound(name) {
    if (isMuted()) return false;
    const notes = notesFor(name);
    if (!notes) return false;
    try {
      if (typeof root !== "undefined" && root.document) {
        root.__tocaSoundsLog = root.__tocaSoundsLog || [];
        root.__tocaSoundsLog.push({ name, at: Date.now() });
      }
    } catch (e) { /* sem window (node): só o log não existe */ }
    const ctx = ensureAudio();
    if (!ctx) return true; // sem áudio, mas registrado
    for (const n of notes) {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = n.f;
        const start = ctx.currentTime + n.t;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.22, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, start + n.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + n.d + 0.05);
      } catch (e) { /* uma nota falhou: as outras continuam */ }
    }
    return true;
  }

  const TocaSounds = {
    TOCA_SOUNDS,
    notesFor,
    isMuted,
    unlock,
    playSound,
    playJump: () => playSound("jump"),
    playCarrot: () => playSound("carrot"),
    playGolden: () => playSound("golden"),
    playHole: () => playSound("hole"),
    playVictory: () => playSound("victory"),
    playClick: () => playSound("click"),
    playSpring: () => playSound("spring"),
  };

  if (typeof module !== "undefined" && module.exports) module.exports = TocaSounds;
  root.TocaSounds = TocaSounds;
})(typeof window !== "undefined" ? window : globalThis);
