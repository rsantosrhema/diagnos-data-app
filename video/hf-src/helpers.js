// Gestos de movimento compartilhados (tokens do SPEC.md). Tudo é função do tempo da timeline.
window.HFX = {
  // título pousando por palavra: blur 6→0 e opacidade, 0,13 s, 0,067 s entre palavras, sem deslocar
  blurIn(tl, root, t, { stagger = 0.067, dur = 0.13 } = {}) {
    const ws = root.querySelectorAll(".w");
    tl.set(root, { autoAlpha: 1 }, t);
    tl.fromTo(ws, { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: dur, stagger, ease: "power2.out" }, t);
  },
  // por palavra, do cinza claro à tinta, 0,08 s entre palavras, sem mudar posição
  inkIn(tl, root, t, { stagger = 0.08 } = {}) {
    const ws = root.querySelectorAll(".w");
    tl.set(root, { autoAlpha: 1 }, t);
    tl.fromTo(ws, { color: "#DCD5E6" }, { color: (i, el) => el.dataset.ink || "#3B1F6B", duration: 0.18, stagger, ease: "power1.out" }, t);
  },
  // cada palavra entra no instante em que é falada (lista de [elemento, tempo local])
  wordsAt(tl, pairs, { dur = 0.22, y = 34, blur = 10, scale = 0.86 } = {}) {
    pairs.forEach(([el, t]) => {
      tl.fromTo(el, { autoAlpha: 0, y, scale, filter: `blur(${blur}px)` }, { autoAlpha: 1, y: 0, scale: 1, filter: "blur(0px)", duration: dur, ease: "expo.out" }, Math.max(0, t));
    });
  },
  lineIn(tl, el, t) {
    tl.fromTo(el, { autoAlpha: 0, filter: "blur(8px)" }, { autoAlpha: 1, filter: "blur(0px)", duration: 0.16, ease: "power2.out" }, t);
  },
  cutIn(tl, el, t) { tl.set(el, { autoAlpha: 1 }, t); },
  cutOut(tl, el, t) { tl.set(el, { autoAlpha: 0 }, t); },
  blurOut(tl, el, t, dur = 0.18) {
    tl.to(el, { autoAlpha: 0, filter: "blur(8px)", duration: dur, ease: "power3.in" }, t);
  },
  count(tl, el, t, to, dur, fmt) {
    const o = { v: 0 };
    tl.fromTo(o, { v: 0 }, { v: to, duration: dur, ease: "expo.out", onUpdate: () => (el.textContent = fmt(o.v)) }, t);
    tl.set(el, { textContent: fmt(0) }, 0);
  },
  brl: (v) => "R$ " + v.toFixed(1).replace(".", ",") + " mi",
  // Pontos compartilhados entre as cenas e a camada do mascote (mesma geometria nos dois lados), no espaço de desenho.
  pts(D) {
    const b = D.fmt.band, v = D.variant === "vertical";
    const cx = (b.left + b.right) / 2, bh = b.bottom - b.top, bw = b.right - b.left;
    const st = D.fmt.stage;
    // gráfico do conflito (cf-chart): palco inteiro, de band.top+120 até band.bottom; eixo de 96 px à esquerda
    const chart = { left: st.left, w: st.w, top: b.top + 120, bottom: b.bottom };
    chart.h = chart.bottom - chart.top;
    const plot = chart.w - 96;
    const bars = { w: plot * 0.36, cLeft: 96 + plot * 0.08, fLeft: 96 + plot * 0.54 };
    const barF = { cx: chart.left + bars.fLeft + bars.w / 2 };
    const barC = { cx: chart.left + bars.cLeft + bars.w / 2 };
    const tvW = bw * 0.56;
    return {
      v, cx, bh, bw, W: D.fmt.W, H: D.fmt.H,
      ia: { x: cx, y: b.top + bh * (v ? 0.64 : 0.68) },        // a palavra "IA" do gancho
      chart, bars, barF, barC,
      chartY: (val) => chart.bottom - (val / 4.7) * (chart.h - 40),
      learnBot: { x: b.right - bw * 0.27, y: b.bottom - (v ? 290 : 250) }, // o mascote na carteira
      tv: { x: b.left + 10, y: st.top - (v ? 30 : 40), w: tvW, h: tvW * 0.64 },
      fasterBot: { x: st.cx, y: st.top + 85 },                 // a IA que cospe gráficos
      roof: { x: st.cx, y: (v ? 620 : 430) + 150 },            // centro do telhado (mascote vira telhado)
      trustMid: v ? 940 : 760,
      logo: { y: D.fmt.H * (v ? 0.44 : 0.42) },
      // CTA: botão gigante final (desenho); a assinatura expande a partir dele
      ctaBtn: { x: cx, y: v ? 930 : 720, w: v ? 780 : 740, h: v ? 156 : 140 },                // lockup do Diagnos (marca + nome), em px de TELA
    };
  },
  // ── Câmera global ──────────────────────────────────────────────────────────────────────────────
  // tela = T + desenho·s. Base: o ponto C do desenho vai para C' da tela com escala s0. Um zoom z em torno do foco F
  // (desenho) mantém F onde a base o põe e amplia ao redor dele; T é limitado para o fundo sempre cobrir o quadro.
  camState(D, f, z = 1) {
    const { s0, cy, cpy } = D.fmt.cam, W = D.fmt.W, H = D.fmt.H;
    const s = s0 * z, mx = W / 2 + (f.x - W / 2) * s0, my = cpy + (f.y - cy) * s0;
    const x = Math.min(0, Math.max(W - W * s, mx - f.x * s)), y = Math.min(0, Math.max(H - H * s, my - f.y * s));
    return { x, y, scale: s };
  },
  // ponto do desenho → tela, na câmera base (sem zoom)
  camMap(D, p) { const c = HFX.camState(D, { x: D.fmt.W / 2, y: D.fmt.cam.cy }, 1); return { x: c.x + p.x * c.scale, y: c.y + p.y * c.scale, s: c.scale }; },
  // movimentos de câmera do vídeo (tempo absoluto). Usados igualmente por todas as cenas sob a câmera e pelo mascote.
  camKeys(D) {
    if (D._camKeys) return D._camKeys;
    const P = HFX.pts(D), S = D.scenes, w = (l, t, n) => D.w(l, t, n);
    const c = { x: D.fmt.W / 2, y: D.fmt.cam.cy };
    const chartMid = (x) => ({ x, y: (P.chart.top + P.chart.bottom) / 2 });
    const tCover = w("learn1", "Ninguém") - 0.02;
    const K = [
      { t: 0, z: 1, f: c, dur: 0 },
      { t: w("hook1", "IA…") + 0.05, z: 1.05, f: P.ia, dur: 0.35, ease: "power3.out" },          // punch-in: o mascote nasce
      { t: w("hook2", "mas") - 0.15, z: 1, f: c, dur: 0.55, ease: "power2.inOut" },
      { t: w("hook2", "certo.") - 0.3, z: 1.05, f: { x: c.x, y: P.ia.y - 280 }, dur: 0.3, ease: "power3.in" },
      { t: S.conflict.start, z: 1, f: c, dur: 0.4, ease: "power2.out" },
      { t: w("conflict1", "comercial"), z: 1.05, f: chartMid(P.barC.cx), dur: 2.6, ease: "sine.inOut" },   // empurrão lento
      { t: w("conflict2", "financeiro"), z: 1.05, f: chartMid(P.barF.cx), dur: 0.9, ease: "power2.inOut" }, // pan
      { t: w("conflict3", "Qual") - 0.6, z: 1, f: c, dur: 0.5, ease: "power2.inOut" },                        // afasta
      { t: tCover, z: 1, f: c, dur: 0, ease: "none" },
            { t: w("learn2", "aprender.") - 0.1, z: 1.12, f: { x: (P.tv.x + P.tv.w / 2 + P.learnBot.x) / 2, y: (P.tv.y + P.tv.h / 2 + P.learnBot.y) / 2 }, dur: 0.45, ease: "power3.out" }, // TV + mascote no quadro (close leve: a TV não corta)          // close fofo
      { t: S.faster.start, z: 1, f: c, dur: 0.3, ease: "power3.out" },
      { t: w("faster2", "Erra"), z: 1.03, f: P.fasterBot, dur: 0.14, ease: "power3.out" },
      { t: w("faster2", "Erra") + 0.5, z: 1, f: c, dur: 0.4, ease: "power2.inOut" },
      { t: w("faster3", "confiança.") - 0.15, z: 1.4, f: { x: c.x, y: P.fasterBot.y + 60 }, dur: 0.4, ease: "power3.out" },     // close nos óculos
      { t: S.maturity.start + 0.42, z: 1.3, f: P.roof, dur: 0.5, ease: "power2.inOut" },
      { t: w("maturity2", "maturidade") - 0.75, z: 1, f: c, dur: 0.6, ease: "power2.inOut" },              // abre antes do título entrar (ele não sai do quadro)
      { t: S.trust.start + 0.5, z: 1, f: c, dur: 0, ease: "none" },
      { t: w("trust2", "confiar") - 0.1, z: 1, f: { x: c.x, y: P.trustMid }, dur: 0.6, ease: "power2.inOut" },
      { t: S.cta.start, z: 1, f: c, dur: 0, ease: "none" },
      // CTA: o prédio se monta com a câmera aproximando devagar; volta à base antes do botão (a assinatura parte dele)
      { t: w("cta1", "descubra"), z: 1.02, f: { x: c.x, y: D.fmt.band.bottom - 400 }, dur: 1.4, ease: "sine.inOut" },
      { t: w("cta2", "Faça") - 0.35, z: 1, f: c, dur: 0.35, ease: "power3.out" },
    ];
    D._camKeys = K;
    return K;
  },
  // aplica a câmera a `el` numa timeline local cuja origem é `t0` (s, absoluto), no intervalo [from, to)
  camApply(tl, el, D, t0, from, to) {
    const K = HFX.camKeys(D);
    let init = K[0];
    K.forEach((k) => { if (k.t + (k.dur || 0) <= from) init = k; });
    gsap.set(el, { transformOrigin: "0 0", ...HFX.camState(D, init.f, init.z) });
    tl.set(el, HFX.camState(D, init.f, init.z), 0);
    K.forEach((k) => {
      const end = k.t + (k.dur || 0);
      if (end <= from || k.t >= to) return;
      const start = Math.max(k.t, from);
      const dur = Math.max(1 / 60, end - start);
      if (!k.dur) tl.set(el, HFX.camState(D, k.f, k.z), start - t0);
      else tl.to(el, { ...HFX.camState(D, k.f, k.z), duration: dur, ease: k.ease || "power2.inOut" }, start - t0);
    });
  },
  // atalho para as cenas: câmera no wrapper .cam durante a vida da cena
  sceneCam(tl, D, id, sel = ".cam") {
    const sc = D.scenes[id];
    const el = document.querySelector(`[data-composition-id="${id}"] ${sel}`) || document.querySelector(sel);
    HFX.camApply(tl, el, D, sc.start, sc.start, sc.start + sc.duration);
  },
};
