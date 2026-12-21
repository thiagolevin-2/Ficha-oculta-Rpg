// Infecção nova: cada elemento tem um comportamento próprio. Só visual: atrás dos painéis, na borda deles e dentro das caixas,
// entre o fundo e o conteúdo. Dentro, uma máscara apaga o desenho em volta de cada texto, campo e botão.
export function criarInfeccao(fundo, frente, { paineis, fixos, caixas, parado }) {
  const cf = fundo.getContext('2d'), ce = frente.getContext('2d'), TAU = Math.PI * 2;
  let L = 0, A = 0, x0 = 0, el = 'sangue', alvo = 0, n = 0, surto = 0, cena = null, P = [], t = 0, ultimo = 0, redesenhar = true;
  let leve = 0, atraso = 0; // 0 = completo, 1 e 2 = aparelho que não acompanha
  const ESCALA = [1.5, 1, .7], PAUSA = [30, 40, 62];
  const olhar = { x: -1, y: -1, quando: -9 };
  const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), suave = v => { v = lim(v); return v * v * (3 - 2 * v); };
  const sorteio = s => () => { s = (s + 0x6D2B79F5) | 0; let r = Math.imul(s ^ s >>> 15, 1 | s); r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r; return ((r ^ r >>> 14) >>> 0) / 4294967296; };
  const acaso = Math.random, entre = (a, b, r = acaso) => a + (b - a) * r();
  const onda = (x, s) => (Math.sin(x * .031 + s) + Math.sin(x * .073 + s * 2.3) + Math.sin(x * .017 - s * 1.7)) / 6 + .5; // 0 a 1
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const mancha = (cor, borda = 0) => { const c = tela(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, borda, 64, 64, 64); r.addColorStop(0, cor); r.addColorStop(1, cor.slice(0, 7) + '00'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return c; };
  const luz = (g, spr, x, y, w, h, a) => { g.globalAlpha = a; g.drawImage(spr, x - w / 2, y - h / 2, w, h); g.globalAlpha = 1; };
  // ponto do contorno do painel a uma distância s do canto
  const contorno = (p, s, fora = 0) => {
    const per = 2 * (p.w + p.h); s = ((s % per) + per) % per;
    if (s < p.w) return [p.x + s, p.y - fora, 0]; s -= p.w;
    if (s < p.h) return [p.x + p.w + fora, p.y + s, TAU / 4]; s -= p.h;
    if (s < p.w) return [p.x + p.w - s, p.y + p.h + fora, TAU / 2]; s -= p.w;
    return [p.x - fora, p.y + p.h - s, -TAU / 4];
  };
  const visivel = p => p.y < A + 20 && p.y + p.h > -20;

  const guardada = desenhar => { let c = null, marca = ''; return (g, w, h) => { const e = Math.min(1.25, ESCALA[leve]), m = `${w}x${h}|${Math.round(n * 60)}|${e}`; if (m !== marca) { marca = m; const W = Math.ceil(w * e), H = Math.ceil(h * e); if (!c || c.width !== W || c.height !== H) c = tela(W, H); const k = c.getContext('2d'); k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, W, H); k.setTransform(e, 0, 0, e, 0, 0); desenhar(k); } g.drawImage(c, 0, 0, w, h); }; };

  const CENAS = {
    // ---------------- SANGUE: um corpo vivo. Veias crescem das bordas, batem como coração, pingam e enchem o chão ----------------
    sangue() {
      const veias = [], gotas = [], ondas = [], brilho = mancha('#c4123cff'), r = sorteio(11);
      const galho = (veias, x, y, ang, larg, d, passos, inicio) => {
        const curva = entre(-.05, .05, r);
        for (let i = 0; i < passos; i++) {
          ang += curva + entre(-.24, .24, r); const nx = x + Math.cos(ang) * 11, ny = y + Math.sin(ang) * 11; d += 11;
          veias.push({ x, y, nx, ny, larg: larg * (1 - i / passos * .8), d, nasce: inicio + d / 620 }); x = nx; y = ny;
          if (r() < .13 && larg > 1.1) galho(veias, x, y, ang + (r() < .5 ? -1 : 1) * entre(.5, 1.1, r), larg * .62, d, Math.round(passos * .62), inicio);
        }
      };
      const raizes = Math.round(lim(L / 90, 7, 18));
      for (let i = 0; i < raizes; i++) {
        const lado = i % 4, f = entre(.04, .96, r), cy = f * A, cx = f * L;
        const [x, y, a] = lado === 0 ? [-6, cy, 0] : lado === 1 ? [L + 6, cy, Math.PI] : lado === 2 ? [cx, -6, TAU / 4] : [cx, A + 6, -TAU / 4];
        galho(veias, x, y, a + entre(-.5, .5, r), entre(3.2, 5.6, r), 0, 34, (i / raizes) * .5);
      }
      const bate = f => { f = ((f % 1) + 1) % 1; return Math.exp(-((f - .1) ** 2) / .0022) + .62 * Math.exp(-((f - .27) ** 2) / .003); };
      let fase = 0, nivel = 0;
      const veia = (g, v, w, cor) => { g.strokeStyle = cor; g.lineWidth = w; g.beginPath(); g.moveTo(v.x, v.y); g.lineTo(v.nx, v.ny); g.stroke(); };
      const grossura = v => v.larg * (.55 + n * .9) * lim((n * 1.12 - v.nasce) * 9);
      const paradas = guardada(g => { g.lineCap = 'round'; for (const [cor, mais] of [['#4d0318', 3.5], ['#b31236', 0]]) for (const v of veias) { const w = grossura(v); if (w > 0) veia(g, v, w + mais, cor); } });
      const quadro = dt => {
        fase += dt * (.62 + n * .45 + surto * .9);
        const pulso = bate(fase);
        luz(cf, brilho, 0, A * .3, L * .9, A * 1.1, n * (.42 + .16 * pulso)); luz(cf, brilho, L, A * .8, L * .9, A * 1.1, n * (.42 + .16 * pulso));
        paradas(cf, L, A); cf.lineCap = 'round';
        for (const v of veias) { const b = bate(fase - v.d / 900); if (b < .2) continue; const w = grossura(v); if (w <= 0) continue; cf.globalAlpha = lim(b); veia(cf, v, w * (1 + .45 * b), '#c91a41'); veia(cf, v, w * .36, '#ff7a86'); }
        cf.globalAlpha = 1;
        // poça no chão
        nivel += ((n > .15 ? 6 + (n ** 1.7) * Math.min(130, A * .16) : 0) - nivel) * .05;
        const topo = x => { let y = A - nivel + Math.sin(x * .012 + t * .9) * 3 * n + Math.sin(x * .031 - t * 1.3) * 2 * n; for (const o of ondas) { const d = Math.abs(x - o.x) - o.r; y -= Math.exp(-(d * d) / 260) * o.f; } return y; };
        for (const o of ondas) { o.r += dt * 130; o.f *= .955; } while (ondas.length && ondas[0].f < .2) ondas.shift();
        if (nivel > 1) {
          const g = cf.createLinearGradient(0, A - nivel - 8, 0, A); g.addColorStop(0, '#a30f30'); g.addColorStop(.25, '#6d0a22'); g.addColorStop(1, '#33040f');
          cf.beginPath(); cf.moveTo(0, A); for (let x = 0; x <= L + 8; x += 8) cf.lineTo(x, topo(x)); cf.lineTo(L, A); cf.fillStyle = g; cf.fill();
          cf.beginPath(); for (let x = 0; x <= L + 8; x += 8) cf.lineTo(x, topo(x)); cf.strokeStyle = '#ff7b8a99'; cf.lineWidth = 1.5; cf.stroke();
        }
        // gotas que caem da borda de baixo dos painéis
        const vis = P.filter(visivel);
        if (vis.length && acaso() < dt * n * (5 + surto * 12)) { const p = vis[acaso() * vis.length | 0]; gotas.push({ x: p.x + entre(12, p.w - 12), y: p.y + p.h - 1, v: 0, r: 0, fim: entre(2.4, 5) }); }
        for (const g of gotas) {
          if (g.r < g.fim) g.r += dt * 3; else { g.v += dt * 620; g.y += g.v * dt; }
          const cauda = Math.min(16, g.v * .05); cf.fillStyle = '#c3173b'; cf.beginPath(); cf.moveTo(g.x, g.y - g.r - cauda); cf.quadraticCurveTo(g.x + g.r * 1.5, g.y + g.r * .5, g.x, g.y + g.r * 1.3); cf.quadraticCurveTo(g.x - g.r * 1.5, g.y + g.r * .5, g.x, g.y - g.r - cauda); cf.fill();
          if (g.v && g.y > A - nivel) { ondas.push({ x: g.x, r: 0, f: g.r * 1.7 }); g.fora = true; }
        }
        for (let i = gotas.length - 1; i >= 0; i--) if (gotas[i].fora || gotas[i].y > A + 20) gotas.splice(i, 1);
        // sangue vazando por cima da borda dos painéis
        for (const p of vis) {
          ce.beginPath(); ce.moveTo(p.x + 5, p.y - 1);
          for (let x = 0; x <= p.w - 10; x += 4) { const o = onda(x * 2.1, p.s), esc = Math.max(0, o - .5) * 2, vai = .7 + .3 * Math.sin(t * .5 + x * .05 + p.s); ce.lineTo(p.x + 5 + x, p.y + lim(n * 3.2 * o + n * 13 * esc * vai + pulso * n, 0, 13)); }
          ce.lineTo(p.x + p.w - 5, p.y - 1); ce.closePath(); const g = ce.createLinearGradient(0, p.y, 0, p.y + 13); g.addColorStop(0, '#8f0d2b'); g.addColorStop(1, '#d92549'); ce.fillStyle = g; ce.fill();
        }
      };
      // dentro da caixa: veias sob a pele e fios que escorrem do topo
      quadro.caixa = (g, q) => {
        const e = q.est; if (!e.v) { e.v = []; e.f = []; const r = sorteio(q.w * 7 + q.h | 0), m = Math.round(lim((q.w + q.h) / 85, 5, 30));
          for (let i = 0; i < m; i++) { const k = r() * 2 * (q.w + q.h), [x, y, a] = contorno({ x: 0, y: 0, w: q.w, h: q.h }, k); galho(e.v, x, y, a + TAU / 4 + entre(-.7, .7, r), entre(2.4, 4.4, r), 0, 26, i / m * .6); }
          for (let i = 0; i < q.w / 60; i++) e.f.push({ x: entre(10, q.w - 10, r), c: entre(.25, 1, r), l: entre(1.6, 3.4, r), s: r() * 9, nasce: .2 + r() * .7 }); }
        g.lineCap = 'round'; const pulso = bate(fase), larg = v => v.larg * (.5 + n * .8) * lim((n * 1.12 - v.nasce) * 9);
        e.fixo ||= guardada(k => { k.lineCap = 'round'; for (const v of e.v) { const w = larg(v); if (w > 0) veia(k, v, w, '#87122d'); } }); e.fixo(g, q.w, q.h);
        for (const v of e.v) { if (Math.max(v.y, v.ny) < q.y0 || Math.min(v.y, v.ny) > q.y1) continue; const b = bate(fase - v.d / 700); if (b < .2) continue; const w = larg(v); if (w <= 0) continue; g.globalAlpha = lim(b) * .8; veia(g, v, w * .6, '#ff5f78'); }
        for (const f of e.f) { const v = suave((n - f.nasce) * 3); if (!v) continue; const fim = Math.min(q.h * .9, 360) * f.c * v * (.86 + .14 * Math.sin(t * .3 + f.s)), w = f.l * (1 + pulso * .15); g.globalAlpha = .9; g.strokeStyle = g.fillStyle = '#b3163a'; g.lineWidth = w; g.beginPath(); g.moveTo(f.x, 0); for (let y = 8; y < fim; y += 8) g.lineTo(f.x + Math.sin(y * .03 + f.s) * 2.5, y); g.stroke(); g.beginPath(); g.ellipse(f.x + Math.sin(fim * .03 + f.s) * 2.5, fim, w * 1.1, w * 1.7, 0, 0, TAU); g.fill(); }
        g.globalAlpha = 1;
      };
      return quadro;
    },
    // ---------------- MORTE: lodo negro que sobe, espirais que se enrolam e um tempo que trava e volta ----------------
    morte() {
      const nevoa = mancha('#a9a6bfff'), r = sorteio(23), cinzas = Array.from({ length: 170 }, () => ({ x: r() * L, y: r() * A, v: entre(12, 42, r), z: entre(.7, 2.3, r), s: r() * 9 }));
      const espirais = Array.from({ length: 15 }, (_, i) => { const lado = i % 4, f = entre(.05, .95, r), R = entre(38, 105, r); // o talo nasce na borda e a ponta se enrola perto dela
        return { lado, R, x: lado === 0 ? R * .75 : lado === 1 ? L - R * .75 : f * L, y: lado < 2 ? f * A : lado === 2 ? R * .7 : A - R * .9, gira: r() < .5 ? 1 : -1, nasce: i / 17, s: r() * 9 }; });
      const moldes = new Map();
      const espiral = (g, x, y, R, voltas, giro, rot, w, abre) => {
        if (abre < 1) return enrolar(g, x, y, R, voltas, giro, rot, w, abre);
        R = Math.round(R); w = Math.round(w * 2) / 2; const k = [R, voltas, giro, w].join(), lado = R * 2 + w * 2 + 8; let c = moldes.get(k);
        if (!c) { if (moldes.size > 90) moldes.clear(); c = tela(lado * 1.5, lado * 1.5); const q = c.getContext('2d'); q.scale(1.5, 1.5); enrolar(q, lado / 2, lado / 2, R, voltas, giro, 0, w, 1); moldes.set(k, c); }
        g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(c, -lado / 2, -lado / 2, lado, lado); g.restore(); const a = voltas * TAU * giro + rot; return [x + Math.cos(a) * R, y + Math.sin(a) * R];
      };
      const enrolar = (g, x, y, R, voltas, giro, rot, w, abre) => {
        const pts = []; for (let i = 0; i <= 70 * voltas; i++) { const a = i / 70 * TAU, f = i / (70 * voltas); if (f > 1 - abre * .98 || abre >= 1) pts.push([x + Math.cos(a * giro + rot) * R * f ** 1.35, y + Math.sin(a * giro + rot) * R * f ** 1.35, f]); }
        for (const [cor, mais] of [['#c9c4de', 2.2], ['#08080a', 0]]) { g.strokeStyle = cor; g.lineCap = 'round'; for (let i = 1; i < pts.length; i++) { g.lineWidth = w * (.18 + pts[i][2] * .82) + mais; g.beginPath(); g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.lineTo(pts[i][0], pts[i][1]); g.stroke(); } }
        return pts.at(-1);
      };
      let tau = 0, ciclo = 0;
      const quadro = dt => {
        // o relógio da cena: anda, trava, volta um pouco
        ciclo = (ciclo + dt) % 11; const passo = surto > .25 ? -3.4 : ciclo < 7 ? 1 : ciclo < 7.9 ? .02 : ciclo < 10 ? -1.9 : .02; tau += dt * passo;
        luz(cf, nevoa, L * .02, A * .25, L * .9, A * 1.2, n * .5); luz(cf, nevoa, L, A * .75, L * .9, A * 1.2, n * .55); luz(cf, nevoa, L * .5, 0, L, A * .5, n * .3);
        for (const c of cinzas.slice(0, 20 + n * 150)) {
          c.y += c.v * dt * passo; c.x += Math.sin(tau * .8 + c.s) * dt * 9; if (c.y > A + 4) c.y = -4; if (c.y < -4) c.y = A + 4;
          cf.globalAlpha = lim(n * 1.4) * .75; cf.fillStyle = '#e6e3f0'; cf.fillRect(c.x, c.y, c.z, c.z * (passo < 0 ? 4 : 1)); // voltando no tempo, a cinza risca
        }
        cf.globalAlpha = 1;
        for (const e of espirais) {
          const v = lim((n * 1.1 - e.nasce) * 3.2); if (!v) continue;
          const w = 5 + n * 8, rot = e.s + tau * .16 * e.gira, fim = espiral(cf, e.x, e.y, e.R * (.5 + n * .6), 2.6, e.gira, rot, w, v);
          if (fim) { const bx = e.lado === 0 ? -12 : e.lado === 1 ? L + 12 : e.x + e.R * .5, by = e.lado === 2 ? -12 : e.lado === 3 ? A + 12 : e.y + e.R * .8;
            for (const [cor, m] of [['#c9c4de', 2.2], ['#08080a', .4]]) { cf.strokeStyle = cor; cf.lineWidth = w + m; cf.beginPath(); cf.moveTo(fim[0], fim[1]); cf.quadraticCurveTo((fim[0] + bx) / 2, by, bx, by); cf.stroke(); } }
        }
        // lodo: sobe do chão e desce do teto, com pontas grossas
        for (const teto of [0, 1]) {
          const alt = x => { const o = onda(x * .8, teto * 5 + tau * .05); return n * (10 + (teto ? 60 : 130) * o * o) * (1 + .06 * Math.sin(tau + x * .02)); };
          cf.beginPath(); cf.moveTo(0, teto ? -4 : A + 4); for (let x = 0; x <= L + 10; x += 10) cf.lineTo(x, teto ? alt(x) - 6 : A - alt(x)); cf.lineTo(L + 4, teto ? -4 : A + 4); cf.closePath();
          cf.fillStyle = '#08080a'; cf.fill(); cf.strokeStyle = '#c9c4de88'; cf.lineWidth = 1.4; cf.stroke();
        }
        // apodrecimento: as bordas dos painéis escurecem e os cantos se enrolam
        for (const p of P.filter(visivel)) {
          const per = 2 * (p.w + p.h), ate = per * n;
          ce.fillStyle = '#060607'; ce.beginPath(); for (let s = 0; s < ate; s += 3) { const [x, y] = contorno(p, s + p.s * 90); if (y < -10 || y > A + 10) continue; const o = onda(s, p.s + tau * .04), raio = n * (2.2 + 6 * o * o); ce.moveTo(x + raio, y); ce.arc(x, y, raio, 0, TAU); } ce.fill();
          if (n > .3) for (const [cx, cy, g] of [[p.x, p.y, 1], [p.x + p.w, p.y + p.h, -1]]) espiral(ce, cx, cy, 7 + n * 8, 1.8, g, p.s + tau * .3 * g, 2.6, lim((n - .3) * 3));
        }
      };
      // dentro da caixa: podridão entra pelas bordas e espirais se enrolam onde não há texto
      quadro.caixa = (g, q) => {
        const e = q.est; if (!e.e) { const r = sorteio(q.w * 3 + q.h | 0); e.e = []; for (let i = 0; i < lim(q.w * q.h / 26000, 3, 22); i++) { const R = entre(18, 62, r), l = q.livre(R, r, 30, e.e); if (l) e.e.push({ ...l, gira: r() < .5 ? 1 : -1, s: r() * 9 }); } }
        const cx = { x: 0, y: 0, w: q.w, h: q.h }, per = 2 * (q.w + q.h); g.fillStyle = '#050506';
        for (const [alcance, a] of [[38, .3], [24, .45], [12, .8]]) { g.globalAlpha = a; g.beginPath(); for (let s = 0; s < per; s += 9) { const [x, y] = contorno(cx, s); if (y < q.y0 - 40 || y > q.y1 + 40) continue; const o = onda(s * .9, q.s + tau * .03), R = n * alcance * (.35 + o * 1.1); g.moveTo(x + R, y); g.arc(x, y, R, 0, TAU); } g.fill(); }
        g.globalAlpha = 1;
        e.e.forEach((k, i) => { const v = lim((n * 1.15 - .12 - i / e.e.length * .8) * 3); if (!v || k.y + k.R < q.y0 || k.y - k.R > q.y1) return;
          const fim = espiral(g, k.x, k.y, k.R * (.6 + n * .35), 2.2, k.gira, k.s + tau * .2 * k.gira, 2.5 + n * 4, v); if (!fim) return;
          const bx = k.x < q.w / 2 ? -6 : q.w + 6; if (Math.abs(bx - k.x) < 190) for (const [cor, m] of [['#c9c4de', 2], ['#08080a', .4]]) { g.strokeStyle = cor; g.lineWidth = 2.5 + n * 4 + m; g.beginPath(); g.moveTo(fim[0], fim[1]); g.quadraticCurveTo((fim[0] + bx) / 2, k.y + k.R, bx, k.y + k.R * .6); g.stroke(); } });
      };
      return quadro;
    },
    // ---------------- CONHECIMENTO: a página está sendo escrita. Alfabeto próprio, linhas, círculos e contorno dos painéis ----------------
    conhecimento() {
      const ouro = mancha('#d79b25ff'), r = sorteio(37), T = 14, folha = tela(T * 2 * 36, T * 2), gf = folha.getContext('2d');
      gf.strokeStyle = '#ffe08a'; gf.fillStyle = '#ffe08a'; gf.lineWidth = 2; gf.lineCap = 'round';
      for (let i = 0; i < 36; i++) { // sinais inventados: traços, arcos e pontos numa grade 3 x 4
        const q = () => [i * T * 2 + 7 + (r() * 3 | 0) * 7, 4 + (r() * 4 | 0) * 6.6]; gf.beginPath();
        gf.moveTo(...q()); for (let k = 0; k < 2 + r() * 2; k++) r() < .3 ? gf.quadraticCurveTo(...q(), ...q()) : gf.lineTo(...q());
        gf.stroke(); if (r() < .5) { const [a, b] = q(); gf.beginPath(); gf.arc(a, b, 2, 0, TAU); gf.fill(); }
      }
      const sinal = (g, k, x, y, tam, a, ang = 0) => { if (a <= .01) return; g.globalAlpha = lim(a); if (ang) { g.save(); g.translate(x, y); g.rotate(ang); g.drawImage(folha, k * T * 2, 0, T * 2, T * 2, -tam / 2, -tam / 2, tam, tam); g.restore(); } else g.drawImage(folha, k * T * 2, 0, T * 2, T * 2, x - tam / 2, y - tam / 2, tam, tam); };
      const linhas = Array.from({ length: Math.ceil(A / 21) }, (_, i) => ({ y: 12 + i * 21, nasce: r() * .85, s: r() * 40 | 0, vel: entre(16, 34, r), at: r() * 80 }));
      const circ = [[0, .24, .17], [1, .62, .2], [.8, .02, .13], [.16, 1, .16], [.55, 0, .1], [1, .1, .1], [.5, 1, .14]].map(([x, y, R], i) => ({ x: x * L, y: y * A, R: lim(R * Math.max(L, A), 70, 250), nasce: i / 9, pontas: [7, 5, 9, 6, 8, 5, 7][i], s: r() * 6, g: i % 2 ? -1 : 1 }));
      let velhas = null, hora = -1;
      const quadro = passo => {
        luz(cf, ouro, L, A * .5, L * .8, A, n * .4); luz(cf, ouro, 0, A * .4, L * .8, A, n * .34);
        const col = Math.ceil(L / 13), bri = 1 + surto;
        const vez = Math.floor(t * 4), marca = vez + '|' + leve; if (!velhas || velhas.width !== L || velhas.height !== A) { velhas = tela(L, A); hora = -1; }
        const refaz = marca !== hora, gv = velhas.getContext('2d'); if (refaz) { hora = marca; gv.clearRect(0, 0, L, A); }
        for (const l of linhas) {
          const v = lim((n * 1.05 - l.nasce) * 5); if (!v) continue; l.pos = (l.pos ?? l.at * l.vel) + l.vel * passo * (1 + surto * 3); const pos = l.pos % (col * 1.9); // a pena anda, escreve e recomeça por cima
          if (refaz) for (let c = 0; c < col; c++) if ((c * 5 + l.s) % 9) sinal(gv, (c * 7 + l.s + (pos >= c ? 11 : 0)) % 36, 7 + c * 13, l.y, 12, v * .34 * bri);
          for (let c = Math.max(0, Math.floor(pos) - 18); c <= Math.min(col - 1, pos); c++) if ((c * 5 + l.s) % 9) sinal(cf, (c * 7 + l.s + 11) % 36, 7 + c * 13, l.y, 12, v * Math.exp(-(pos - c) * .12));
          if (pos < col) luz(cf, ouro, 7 + pos * 13, l.y, 22, 22, v * .9);
        }
        gv.globalAlpha = 1; cf.globalAlpha = 1; cf.drawImage(velhas, 0, 0);
        cf.globalAlpha = 1; cf.lineCap = 'round';
        const vivos = circ.filter(c => n > c.nasce);
        for (const c of vivos) {
          const p = lim((n - c.nasce) * 2.6), gira = c.s + t * .07 * c.g, arco = (R, w, a = 1) => { cf.lineWidth = w; cf.globalAlpha = a; cf.beginPath(); cf.arc(c.x, c.y, R, gira, gira + TAU * p); cf.stroke(); cf.lineWidth = w * 4; cf.globalAlpha = a * .16; cf.stroke(); };
          cf.strokeStyle = '#ffd766'; arco(c.R, 2.4); arco(c.R * .8, 1.4, .9); arco(c.R * .34, 1.8);
          const salto = Math.floor(c.pontas / 2), pt = k => [c.x + Math.cos(-gira * 1.6 + k / c.pontas * TAU) * c.R * .78, c.y + Math.sin(-gira * 1.6 + k / c.pontas * TAU) * c.R * .78];
          cf.lineWidth = 1.5; cf.globalAlpha = .95; cf.beginPath(); for (let k = 0; k < c.pontas * p; k++) { const f = lim(c.pontas * p - k), [ax, ay] = pt(k * salto), [bx, by] = pt((k + 1) * salto); cf.moveTo(ax, ay); cf.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f); } cf.stroke();
          const q = Math.floor(c.R * TAU * .9 / 17); for (let k = 0; k < q * p; k++) { const a = gira * 1.3 + k / q * TAU; sinal(cf, (k * 5) % 36, c.x + Math.cos(a) * c.R * .9, c.y + Math.sin(a) * c.R * .9, 14, .95, a + TAU / 4); }
        }
        // os círculos conversam entre si
        cf.strokeStyle = '#ffd766'; cf.lineWidth = 1; for (let i = 1; i < vivos.length; i++) { const a = vivos[i - 1], b = vivos[i], f = (t * .16 + i * .3) % 1; cf.globalAlpha = .4; cf.setLineDash([2, 7]); cf.beginPath(); cf.moveTo(a.x, a.y); cf.lineTo(b.x, b.y); cf.stroke(); cf.setLineDash([]); luz(cf, ouro, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, 26, 26, 1); }
        cf.globalAlpha = 1;
        // uma inscrição contorna cada painel
        for (const p of P.filter(visivel)) {
          const per = 2 * (p.w + p.h), q = Math.floor(per / 13), ate = q * suave(n * 1.05), luzEm = (t * 26 + p.s * 50) % q;
          for (let k = 0; k < ate; k++) { const [x, y, a] = contorno(p, k * 13, -1); if (y < -8 || y > A + 8) continue; const d = (luzEm - k + q) % q; sinal(ce, (k * 11 + p.i * 7) % 36, x, y, 11, .5 + Math.exp(-d * .09) * .5 + (ate - k < 3 ? .5 : 0), a); }
          ce.globalAlpha = 1;
        }
      };
      // dentro da caixa: alguém anota nos espaços vazios e desenha círculos onde cabem
      quadro.caixa = (g, q) => {
        const e = q.est; if (!e.l) { const r = sorteio(q.w + q.h * 5 | 0); e.l = Array.from({ length: Math.ceil(q.h / 20) }, () => ({ nasce: r() * .8, s: r() * 36 | 0, at: r() * 90, vel: entre(14, 30, r) })); e.c = [];
          for (let i = 0; i < lim(q.w * q.h / 90000, 1, 7); i++) for (const R of [84, 62, 44, 30]) { const l = q.livre(R, r, 40, e.c); if (l) { e.c.push({ ...l, pontas: 5 + (r() * 5 | 0), s: r() * 6, g: r() < .5 ? 1 : -1 }); break; } } }
        const col = Math.ceil(q.w / 13);
        e.l.forEach((l, i) => { const y = 12 + i * 20, v = lim((n * 1.05 - .08 - l.nasce) * 5); if (!v || y < q.y0 - 10 || y > q.y1 + 10) return; const pos = ((t + l.at) * l.vel) % (col * 2);
          for (let c = 0; c < col; c++) { if (!((c * 5 + l.s) % 7) || e.c.some(k => Math.hypot(k.x - 7 - c * 13, k.y - y) < k.R)) continue; const d = pos - c; sinal(g, (c * 7 + l.s + (d >= 0 ? 11 : 0)) % 36, 7 + c * 13, y, 12, v * (.3 + (d >= 0 ? Math.exp(-d * .12) * .7 : 0))); } });
        g.lineCap = 'round'; e.c.forEach((c, i) => { const p = lim((n - .1 - i * .11) * 2.4); if (!p || c.y + c.R < q.y0 || c.y - c.R > q.y1) return; const gira = c.s + t * .1 * c.g; g.strokeStyle = '#e9bd4e'; g.globalAlpha = .85;
          for (const [R, w] of [[.94, 1.8], [.72, 1], [.3, 1.3]]) { g.lineWidth = w; g.beginPath(); g.arc(c.x, c.y, c.R * R, gira, gira + TAU * p); g.stroke(); }
          const salto = Math.floor(c.pontas / 2), pt = k => [c.x + Math.cos(k / c.pontas * TAU - gira) * c.R * .7, c.y + Math.sin(k / c.pontas * TAU - gira) * c.R * .7]; g.lineWidth = 1.1; g.beginPath(); for (let k = 0; k < c.pontas * p; k++) { g.moveTo(...pt(k * salto)); g.lineTo(...pt((k + 1) * salto)); } g.stroke();
          const m = Math.floor(c.R * TAU * .83 / 14); for (let k = 0; k < m * p; k++) { const a = gira * 1.3 + k / m * TAU; sinal(g, (k * 5) % 36, c.x + Math.cos(a) * c.R * .83, c.y + Math.sin(a) * c.R * .83, 11, .9, a + TAU / 4); } });
        g.globalAlpha = 1;
      };
      return quadro;
    },
    // ---------------- ENERGIA: curto-circuito. Raios sorteados na hora, corrente correndo nas bordas e falha na imagem ----------------
    energia() {
      const roxo = mancha('#6a2cf0ff'), rosa = mancha('#d02fd0ff'), ciano = mancha('#7ff4ffff'), raios = [], faiscas = [], CORES = ['#c07bff', '#8df3ff', '#ff6fe0'];
      const quebra = (ax, ay, bx, by, des) => { let pts = [[ax, ay], [bx, by]]; while (des > 3) { const nv = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [px, py] = pts[i - 1], [qx, qy] = pts[i]; nv.push([(px + qx) / 2 + entre(-des, des), (py + qy) / 2 + entre(-des, des)], pts[i]); } pts = nv; des *= .52; } return pts; };
      const risca = (g, pts, cor, w, a) => { g.lineJoin = 'round'; for (const [c, l, o] of [[cor, w * 5, .2], [cor, w * 2.2, .65], ['#ffffff', w * .8, 1]]) { g.strokeStyle = c; g.lineWidth = l; g.globalAlpha = a * o; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } g.globalAlpha = 1; };
      const borda = () => { const k = acaso() * 4 | 0; return k === 0 ? [0, acaso() * A] : k === 1 ? [L, acaso() * A] : k === 2 ? [acaso() * L, 0] : [acaso() * L, A]; };
      const canto = () => { const v = P.filter(visivel); if (!v.length) return borda(); const p = v[acaso() * v.length | 0]; return contorno(p, acaso() * 2 * (p.w + p.h), 3); };
      let falha = 0, cortes = [], tensao = 0, batida = -1, fixos9 = [];
      const quadro = dt => {
        tensao += dt; const k = .5 + .5 * Math.sin(tensao * 1.7);
        luz(cf, roxo, 0, A * .35, L, A * 1.1, n * .55); luz(cf, rosa, L, A * .8, L * .9, A, n * (.3 + .12 * k)); luz(cf, ciano, L * .72, 0, L * .7, A * .5, n * (.16 + .1 * (1 - k)));
        // corrente fixa: poucos fios sempre tremendo entre pontos que mudam devagar
        const fios = Math.round(1 + n * 6), nova = Math.floor(tensao * 9) !== batida; batida = Math.floor(tensao * 9); if (nova) fixos9 = [];
        for (let i = 0; i < fios; i++) { const a = i * 2.4 + Math.floor(tensao / (2.1 + i * .3)) * 1.9, ax = i % 2 ? L : 0; risca(cf, fixos9[i] ||= quebra(ax, (Math.sin(a) * .5 + .5) * A, L - ax, (Math.cos(a * 1.7) * .5 + .5) * A, 42 + n * 50), CORES[i % 2], .8 + n * .9, .3 + n * .5); }
        // descargas: da borda da tela até um painel
        if (raios.length < 9 && acaso() < dt * (n * 2.6 + surto * 14)) { const [ax, ay] = acaso() < .5 ? borda() : canto(), [bx, by] = canto(); raios.push({ ax, ay, bx, by, vida: entre(.16, .42), id: 0, cor: CORES[acaso() * 3 | 0] }); }
        for (const x of raios) { x.id += dt; const a = 1 - x.id / x.vida, d = Math.hypot(x.bx - x.ax, x.by - x.ay) * .16; if (nova || !x.pts) { x.pts = quebra(x.ax, x.ay, x.bx, x.by, d); x.ramos = [0, 1].map(() => { const [px, py] = x.pts[acaso() * x.pts.length | 0]; return quebra(px, py, px + entre(-90, 90), py + entre(-90, 90), 20); }); } const pts = x.pts; risca(cf, pts, x.cor, 1.3 + n * 1.7, lim(a));
          for (const ramo of x.ramos) risca(cf, ramo, x.cor, .8, lim(a) * .8);
          luz(cf, ciano, x.bx, x.by, 90, 90, lim(a)); if (acaso() < .6) faiscas.push({ x: x.bx, y: x.by, vx: entre(-170, 170), vy: entre(-220, 60), v: entre(.3, .8) }); }
        for (let i = raios.length - 1; i >= 0; i--) if (raios[i].id >= raios[i].vida) raios.splice(i, 1);
        for (const f of faiscas) { f.v -= dt; f.vy += 520 * dt; f.x += f.vx * dt; f.y += f.vy * dt; cf.globalAlpha = lim(f.v * 2.5); cf.fillStyle = '#d6fbff'; cf.fillRect(f.x, f.y, 2.2, 2.2); } cf.globalAlpha = 1;
        for (let i = faiscas.length - 1; i >= 0; i--) if (faiscas[i].v <= 0) faiscas.splice(i, 1);
        // falha: fatias da imagem saem do lugar por um instante
        falha -= dt; if (falha < -entre(1.2, 5) / (.4 + n) && n > .35) { falha = .16; cortes = Array.from({ length: 2 + n * 5 | 0 }, () => [acaso() * A, entre(6, 46), entre(-46, 46)]); }
        if (falha > 0) { const e = fundo.width / L; for (const [y, h, dx] of cortes) if (y * e + h * e < fundo.height) { cf.drawImage(fundo, 0, y * e, fundo.width, h * e, dx, y, L, h); cf.fillStyle = dx > 0 ? '#8df3ff22' : '#ff6fe022'; cf.fillRect(0, y, L, h); } }
        // corrente correndo na borda dos painéis
        for (const p of P.filter(visivel)) { const per = 2 * (p.w + p.h), q = Math.ceil(n * 3 + surto * 2);
          for (let i = 0; i < q; i++) { const s = tensao * (260 + i * 90) * (i % 2 ? -1 : 1) + p.s * 200 + i * per / q, pts = []; for (let d = 0; d < 70 + n * 130; d += 8) { const [x, y] = contorno(p, s + d, 0); const z = k => (Math.sin(Math.floor((s + d) / 8) * 12.9 + batida * k) * 43758.5) % 1 * (2 + n * 3); pts.push([x + z(7.1), y + z(3.7)]); } risca(ce, pts, CORES[(i + p.i) % 3], .9 + n * .6, .5 + n * .5); } }
      };
      // dentro da caixa: rachaduras de luz ligam as bordas às caixinhas, e a corrente dá a volta nelas
      quadro.caixa = (g, q) => {
        const e = q.est, cx = { x: 0, y: 0, w: q.w, h: q.h }, alvos = q.caixas.length ? q.caixas : [cx], qt = Math.round(1 + n * lim(q.w * q.h / 60000, 2, 11)), hora = Math.floor(tensao * 9);
        e.a ||= []; for (let i = 0; i < qt; i++) { let a = e.a[i]; if (!a || tensao > a.fim) { const b = alvos[acaso() * alvos.length | 0]; a = e.a[i] = { fim: tensao + entre(.8, 2.6), ini: tensao, de: contorno(cx, acaso() * 2 * (q.w + q.h)), ate: contorno(b, acaso() * 2 * (b.w + b.h)), cor: CORES[acaso() * 3 | 0], h: -1 }; }
          if (a.h !== hora) { a.h = hora; const D = Math.hypot(a.ate[0] - a.de[0], a.ate[1] - a.de[1]); a.pts = quebra(a.de[0], a.de[1], a.ate[0], a.ate[1], Math.min(60, D * .15)); const [px, py] = a.pts[acaso() * a.pts.length | 0]; a.ramo = quebra(px, py, px + entre(-70, 70), py + entre(-70, 70), 16); }
          const o = lim((tensao - a.ini) * 6) * lim((a.fim - tensao) * 3) * (.35 + n * .5); if (o > 0) { risca(g, a.pts, a.cor, .8 + n * .7, o); risca(g, a.ramo, a.cor, .6, o * .8); } }
        q.caixas.forEach((b, k) => { const pts = []; for (let d = 0; d < 40 + n * 110; d += 8) { const [x, y] = contorno(b, tensao * 190 * (k % 2 ? 1 : -1) + k * 130 + d); pts.push([x + entre(-1, 1) * n * 2.4, y + entre(-1, 1) * n * 2.4]); } risca(g, pts, CORES[k % 3], .9, n); });
      };
      return quadro;
    },
    // ---------------- MEDO: névoa e olhos atrás dos painéis, que seguem o cursor e fecham todos juntos ----------------
    medo() {
      const nevoa = mancha('#cfe2efff'), vazio = mancha('#03060aff', 20), r = sorteio(53), nuvens = Array.from({ length: 13 }, () => ({ x: r(), y: r(), w: entre(.35, .8, r), v: entre(-.012, .012, r), s: r() * 9 }));
      let olhos = [], troca = 0, fechado = 0, mira = [L / 2, A / 2];
      const nascer = () => { olhos = Array.from({ length: 46 }, (_, i) => ({ q: acaso(), s: acaso(), w: entre(17, 34 + (i % 5 === 0 ? 46 : 0)), nasce: i / 48, pisca: entre(1, 8), f: 0, at: entre(0, .9), rot: entre(-.35, .35), tela: i % 3 === 0 })); troca = entre(11, 17); };
      nascer();
      const olho = (g, x, y, w, ab, rot, a, mira_ = mira) => { if (ab < .03) { ab = .03; }
        const h = w * .5 * ab, dx = mira_[0] - x, dy = mira_[1] - y, m = Math.hypot(dx, dy) || 1, ix = dx / m * w * .17, iy = dy / m * h * .3;
        g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = a; g.beginPath(); g.moveTo(-w / 2, 0); g.quadraticCurveTo(0, -h * 1.5, w / 2, 0); g.quadraticCurveTo(0, h * 1.25, -w / 2, 0); g.fillStyle = '#f4faff'; g.shadowColor = '#d9efff'; g.shadowBlur = leve ? 0 : 10; g.fill(); g.shadowBlur = 0; g.save(); g.clip();
        g.fillStyle = '#0a1118'; g.beginPath(); g.arc(ix, iy, w * .2, 0, TAU); g.fill(); g.strokeStyle = '#8fb3cc'; g.lineWidth = w * .03; g.beginPath(); g.arc(ix, iy, w * .135, 0, TAU); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ix - w * .06, iy - w * .07, w * .03, 0, TAU); g.fill(); g.restore();
        g.strokeStyle = '#05090d'; g.lineWidth = Math.max(1, w * .05); g.stroke(); g.restore(); g.globalAlpha = 1; };
      const quadro = dt => {
        const alvoM = t - olhar.quando < 6 ? [olhar.x, olhar.y] : [L * (.5 + .4 * Math.sin(t * .37)), A * (.5 + .4 * Math.sin(t * .53))]; mira = mira.map((v, i) => v + (alvoM[i] - v) * Math.min(1, dt * 5));
        for (const c of nuvens) { c.x += c.v * dt * (1 + n); if (c.x < -.3) c.x = 1.3; if (c.x > 1.3) c.x = -.3; luz(cf, nevoa, c.x * L, (c.y + .05 * Math.sin(t * .2 + c.s)) * A, c.w * L, c.w * A * .8, n * .3); }
        // vulto enorme por trás da página inteira
        const G = suave((n - .62) * 3); if (G) { const R = Math.min(L * .46, A * .62), cx = L / 2 + (mira[0] - L / 2) * .1, cy = A / 2 + (mira[1] - A / 2) * .1, ab = fechado > 0 ? .1 : 1; cf.save(); cf.translate(cx, cy); cf.scale(1, ab); cf.strokeStyle = '#eef7ff'; cf.globalAlpha = G * .5; cf.lineWidth = 1.5; cf.beginPath(); for (let i = 0; i < 120; i++) { const a = i / 120 * TAU, o = .9 + .1 * Math.sin(i * 7 + t); cf.moveTo(Math.cos(a) * R * .42, Math.sin(a) * R * .42); cf.lineTo(Math.cos(a) * R * o, Math.sin(a) * R * o); } cf.stroke(); cf.globalAlpha = G * .85; cf.lineWidth = 5; cf.beginPath(); cf.arc(0, 0, R, 0, TAU); cf.stroke(); cf.fillStyle = '#03060a'; cf.beginPath(); cf.arc(0, 0, R * .42, 0, TAU); cf.fill(); cf.restore(); cf.globalAlpha = 1; }
        // o escuro fecha pelas pontas
        for (const [x, y] of [[0, 0], [L, 0], [0, A], [L, A]]) luz(cf, vazio, x, y, L * .7 * n, A * .9 * n, .85 * n);
        troca -= dt; if (surto > .9) troca = Math.min(troca, 0); if (troca <= 0) { fechado = .9; nascer(); } fechado -= dt;
        const vis = P.filter(visivel);
        for (const o of olhos) { const v = lim((n * 1.05 - o.nasce) * 6); if (!v) continue;
          o.pisca -= dt; if (o.pisca < -.16) o.pisca = entre(2, 9);
          const quer = fechado > -o.at || o.pisca < 0 ? 0 : 1 + surto * .25; o.f += (quer - o.f) * Math.min(1, dt * (quer ? 7 : 22));
          let x, y; if (o.tela || !vis.length) { x = o.q < .5 ? 20 + o.q * 30 : L - 20 - (o.q - .5) * 30; y = o.s * A; } else { const p = vis[o.q * vis.length | 0]; [x, y] = contorno(p, o.s * 2 * (p.w + p.h), 5); }
          olho(cf, x, y, o.w * (.65 + n * .5), o.f, o.rot, v); }
        // a névoa passa por cima da borda dos painéis
        for (const p of vis) for (let i = 0; i < 3 + n * 9; i++) { const s = p.s * 300 + i * 197 + t * (9 + i % 4 * 5) * (i % 2 ? 1 : -1), [x, y, a] = contorno(p, s), deitado = Math.abs(Math.sin(a)) < .5; luz(ce, nevoa, x, y, deitado ? 190 : 26, deitado ? 26 : 190, n * .5); }
      };
      // dentro da caixa: a névoa entra e olhos abrem nos espaços vazios
      quadro.caixa = (g, q, dt) => {
        const e = q.est; if (!e.o || (fechado > .5 && e.troca !== olhos)) { e.troca = olhos; e.o = []; for (let i = 0; i < lim(q.w * q.h / 30000, 3, 22); i++) for (const R of [entre(22, 46), 19, 12]) { const l = q.livre(R, acaso, 14, e.o); if (l) { e.o.push({ ...l, rot: entre(-.3, .3), pisca: entre(1, 9), f: 0, at: entre(0, .9) }); break; } } }
        e.nv ||= Array.from({ length: 7 }, () => ({ x: acaso(), y: acaso(), s: acaso() * 9 }));
        for (const c of e.nv) luz(g, nevoa, (c.x + .12 * Math.sin(t * .13 + c.s)) * q.w, (c.y + .1 * Math.cos(t * .17 + c.s)) * q.h, q.w * .8, Math.min(q.h * .9, 420), n * .12);
        e.o.forEach((o, i) => { const v = lim((n * 1.1 - .1 - i / e.o.length * .85) * 5); if (!v) return; o.pisca -= dt; if (o.pisca < -.18) o.pisca = entre(2, 10); const quer = fechado > -o.at || o.pisca < 0 ? 0 : 1; o.f += (quer - o.f) * Math.min(1, dt * (quer ? 6 : 20)); if (o.y + o.R > q.y0 && o.y - o.R < q.y1) olho(g, o.x, o.y, o.R * 1.8, o.f, o.rot, v * .55, [mira[0] - q.x, mira[1] - q.y]); });
      };
      return quadro;
    },
  };

  // ---------------- caixas: uma tela por caixa, entre o fundo e o conteúdo ----------------
  const DENTRO = '.recurso, .chave, .def-cartao, .hab, .circulo-cartao', PROTEGE = 'input, select, textarea, button, img, .roda-atr';
  let mapa = new Map(), rodizio = 0;
  const chave = (e, i) => `${i}|${e.className}`; // a ficha é refeita a cada clique: a caixa é reconhecida pela posição e pela classe
  function lerCaixa(e, r, id) {
    let q = mapa.get(id); if (!q) { const cv = document.createElement('canvas'); cv.className = 'infeccao-dentro'; cv.setAttribute('aria-hidden', 'true'); q = { cv, g: cv.getContext('2d'), s: acaso() * 9, est: {}, lido: -9, marca: '' }; mapa.set(id, q); }
    if (q.cv.parentNode !== e) e.append(q.cv);
    q.x = r.left - x0; q.y = r.top; q.y0 = -r.top - 30; q.y1 = A - r.top + 30;
    if (q.de === e && t - q.lido < 1.2) return q; q.de = e; q.lido = t + acaso() * .4;
    // onde estão os textos e controles: relido de tempos em tempos, porque a ficha muda
    const w = e.clientWidth, h = e.clientHeight, ox = r.left + e.clientLeft, oy = r.top + e.clientTop, loc = b => ({ x: b.left - ox, y: b.top - oy, w: b.width, h: b.height }), txt = [];
    const it = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), faixa = document.createRange(); for (let k; (k = it.nextNode());) if (k.data.trim() && !k.parentElement.closest('details:not([open]) > :not(summary)')) { faixa.selectNodeContents(k); for (const b of faixa.getClientRects()) if (b.width > 1) txt.push(loc(b)); }
    for (const c of e.querySelectorAll(PROTEGE)) { const b = c.getBoundingClientRect(); if (b.width) txt.push(loc(b)); }
    const marca = w + 'x' + h + txt.map(b => `${b.x | 0},${b.y | 0},${b.w | 0}`).join(';'); if (marca === q.marca) return q; q.marca = marca;
    const mudou = q.w !== w || q.h !== h; if (mudou || q.leve !== leve) { q.leve = leve; const k = Math.min(1.25, ESCALA[leve], devicePixelRatio || 1, Math.sqrt(1.7e6 / (w * h))); q.w = w; q.h = h; q.k = k; q.cv.width = w * k; q.cv.height = h * k; }
    q.txt = txt; q.caixas = [...e.querySelectorAll(DENTRO)].map(c => loc(c.getBoundingClientRect())); if (mudou) q.est = {}; // só o texto mudou: o desenho continua e a máscara é refeita
    // máscara com borda macia: o desenho some atrás do texto
    const m = q.masc = tela(Math.ceil(w / 2), Math.ceil(h / 2)), gm = m.getContext('2d'); gm.scale(.5, .5); gm.shadowColor = '#000'; gm.shadowBlur = 13; gm.fillStyle = '#000'; for (const b of txt) gm.fillRect(b.x - 6, b.y - 3, b.w + 12, b.h + 6);
    q.livre = (R, rnd, vezes = 30, outros = []) => { for (let i = 0; i < vezes; i++) { const x = R + rnd() * (w - 2 * R), y = R + rnd() * (h - 2 * R); if (w > 2 * R && h > 2 * R && txt.every(b => { const dx = Math.max(b.x - x, 0, x - b.x - b.w), dy = Math.max(b.y - y, 0, y - b.y - b.h); return dx * dx + dy * dy > (R + 5) ** 2; }) && outros.every(o => Math.hypot(o.x - x, o.y - y) > o.R + R + 4)) return { x, y, R }; } return null; };
    return q;
  }
  function pintarCaixas(dt) {
    const vis = caixas().map((e, i) => [e, e.getBoundingClientRect(), chave(e, i)]).filter(([, r]) => r.width > 60 && r.bottom > 0 && r.top < A); if (!vis.length) return;
    // shortcut: duas caixas por quadro, em rodízio (uma no modo leve); aumentar se os aparelhos derem conta
    const vez = dt ? Math.min(leve ? 1 : 2, vis.length) : vis.length;
    for (let i = 0; i < vez; i++) { const [e, r, id] = vis[(rodizio + i) % vis.length], q = lerCaixa(e, r, id), g = q.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, q.cv.width, q.cv.height); if (n <= .02) continue;
      g.setTransform(q.k, 0, 0, q.k, 0, 0); cena.caixa(g, q, dt * vis.length / vez); g.globalAlpha = .94; g.globalCompositeOperation = 'destination-out'; g.drawImage(q.masc, 0, 0, q.w, q.h); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    rodizio = (rodizio + vez) % vis.length;
  }

  function medir() {
    const q = fundo.parentElement.getBoundingClientRect(), e = Math.min(ESCALA[leve], devicePixelRatio || 1); L = Math.max(1, Math.round(q.width)); A = Math.max(1, Math.round(q.height)); x0 = q.left;
    for (const c of [fundo, frente]) { c.width = L * e; c.height = A * e; c.getContext('2d').setTransform(e, 0, 0, e, 0, 0); }
    cena = CENAS[el](); for (const q of mapa.values()) q.cv.remove(); mapa = new Map(); redesenhar = true;
  }
  function quadro(dt) {
    t += dt; n += (alvo - n) * Math.min(1, dt * 1.6); if (Math.abs(alvo - n) < .002) n = alvo; surto = Math.max(0, surto - dt * .8);
    P = paineis().map((e, i) => { const r = e.getBoundingClientRect(); return { i, s: i * 1.7 + 1, x: r.left - x0, y: r.top, w: r.width, h: r.height }; }).filter(p => p.w > 40 && p.h > 20);
    cf.clearRect(0, 0, L, A); ce.clearRect(0, 0, L, A);
    if (n > .02) cena(dt);
    pintarCaixas(dt);
    for (const e of fixos()) { const r = e.getBoundingClientRect(); ce.clearRect(r.left - x0, r.top, r.width, r.height); } // nunca por cima da barra de vitais
  }
  const adiantar = s => { for (let i = 0; i < s * 20; i++) quadro(.05); };
  // Parado (sistema pede menos movimento): a infecção aparece pronta e só é refeita quando algo muda na tela
  function laco(agora) {
    requestAnimationFrame(laco);
    if (document.hidden || (!alvo && n <= .02 && !redesenhar)) { ultimo = agora; return; }
    if (parado()) { if (redesenhar) { redesenhar = false; if (n !== alvo) { n = alvo; surto = 0; adiantar(2); } quadro(0); } ultimo = agora; return; }
    const passou = agora - ultimo; if (passou < PAUSA[leve]) return; ultimo = agora; redesenhar = false; quadro(Math.min(.05, passou / 1000));
    // aparelho não acompanha: mais da metade dos quadros de um trecho atrasou bastante, baixa a qualidade
    if (passou < 500) atraso = Math.max(0, atraso + (passou > PAUSA[leve] + 32 ? 1 : -1)); if (atraso > 40 && leve < 2) { leve++; atraso = 0; medir(); }
  }
  addEventListener('resize', medir); addEventListener('scroll', () => { redesenhar = true; }, { passive: true }); addEventListener('pointermove', e => Object.assign(olhar, { x: e.clientX - x0, y: e.clientY, quando: t }), { passive: true });
  medir(); requestAnimationFrame(laco);
  return {
    definir(elemento, nex) { const novo = nex < 10 ? 0 : lim(nex / 99); if (elemento !== el) { el = elemento; n = 0; medir(); } if (novo > alvo + .04 && alvo) surto = 1; if (novo !== alvo) redesenhar = true; alvo = novo; if (!alvo) n = 0; },
    // chamado depois que a tela é redesenhada: devolve cada desenho à sua caixa na hora, sem piscar
    encaixar() { redesenhar = true; const usadas = new Set(); caixas().forEach((e, i) => { const id = chave(e, i), q = mapa.get(id); usadas.add(id); if (q && alvo) e.append(q.cv); }); for (const id of mapa.keys()) if (!usadas.has(id)) mapa.delete(id); },
    adiantar,
  };
}
