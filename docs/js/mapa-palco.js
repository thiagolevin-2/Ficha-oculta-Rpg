// mapa-palco.js — o mapa na tela: imagem, tokens, desenho por cima (névoa, visão, paredes, áreas, sinais) e os gestos de cada ferramenta.
// O palco é um elemento só, que sobrevive ao redesenho da página: não pisca nem larga o token no meio do arraste.
// De baixo para cima: chão (imagem, imagens soltas, grade) · tinta 1 (terreno, desenhos, névoa) · tokens · tinta 2 (visão, áreas, paredes, sinais) · o token de quem olha.
import { numero } from './util.js?v=0.84.1';
import { FORMAS, LUZES, MEIO_CONE, atingidos, cantoDe, casaEm, casasVistas, chave, comoVe, custo, dentroDoMapa, distanciaAoSegmento, escreverCasas, faixas, geometria, lerCasas, pontoVisto, temParedeEntre, tokenVisto, verCena } from './cenario.js?v=0.84.1';

// A ferramenta em uso e as opções dela. Vale só para este navegador.
export const F = {
  f: 'mover', regua: { mostrar: true }, desenho: { modo: 'lapis', esp: 'media', cor: '' }, area: { forma: 'esfera', metros: 6, larg: 1.5, nome: '' },
  nevoa: { acao: 'revelar', forma: 'redondo', raio: 2 }, parede: { modo: 'parede', grade: false, luz: 'lanterna', raio: 6 }, verComo: '',
};
export const nomeTipo = { jogador: 'jogador', agente: 'agente', ameaca: 'ameaça', npc: 'NPC', livre: 'marcador' };
const ESPESSURA = { fina: 0.05, media: 0.1, grossa: 0.2 }, dist = ([a, b], [c, d]) => Math.hypot(a - c, b - d);

// ---------- contas ----------
// Encaixa o centro do token na grade: tamanho par fica no encontro das linhas, ímpar no meio do quadrado
export function encaixar({ larg, alt, grade: g }, tam, x, y) {
  const eixo = (v, desvio, max) => { const meio = Math.round(tam) % 2 && tam >= 1 ? g.tam / 2 : tam < 1 ? g.tam / 4 : 0, passo = tam < 1 ? g.tam / 2 : g.tam, r = Math.round((v - desvio - meio) / passo) * passo + desvio + meio; return numero(r < 0 ? r + passo : r > max ? r - passo : r, 0, max); };
  return g.encaixar ? [eixo(x, g.dx % g.tam, larg), eixo(y, g.dy % g.tam, alt)] : [numero(x, 0, larg), numero(y, 0, alt)];
}
// Primeiro lugar livre perto do ponto, em voltas cada vez maiores, sem passar para o outro lado de uma parede
export function lugarLivre(mapa, tam, [x, y]) {
  const g = mapa.grade.tam, bate = (a, b) => mapa.tokens.some(t => Math.abs(t.x - a) < (t.tam + tam) / 2 * g - 1 && Math.abs(t.y - b) < (t.tam + tam) / 2 * g - 1);
  for (let r = 0; r < 15; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = x + i * g, b = y + j * g; if (a < 0 || b < 0 || a > mapa.larg || b > mapa.alt) continue;
    const p = encaixar(mapa, tam, a, b); if (!bate(...p) && !(r && temParedeEntre(mapa, [x, y], p))) return p;
  }
  return encaixar(mapa, tam, x, y);
}
export const metros = n => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' m';
export function textoMedida(m, a, b, tam = 1) { const c = custo(m, tam, a, b), reta = Math.round(dist(a, b) / m.grade.tam * 15) / 10; return `Reta ${metros(reta)} · Andando ${metros(c.metros)} (${c.casas} ${c.casas === 1 ? 'quadrado' : 'quadrados'}${c.dificil ? ', com terreno difícil' : ''})`; }
// Um traço à mão vira menos pontos: tira os que ficaram perto demais
const afinar = (pts, passo) => { const r = [pts[0]], fim = pts.at(-1); for (const p of pts.slice(1, -1)) if (dist(p, r.at(-1)) >= passo) r.push(p); if (pts.length > 1) { if (r.length > 1 && dist(fim, r.at(-1)) < passo / 3) r[r.length - 1] = fim; else r.push(fim); } return r; };

// op: o que este papel pode fazer (mapa.js) · papel: 'mestre' | 'jogador'
export function criarPalco(papel, op) {
  const ehMestre = papel === 'mestre', el = document.createElement('div'); Object.assign(el, { className: 'mapa-palco', tabIndex: 0 }); el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Mapa. Setas movem, + e − aproximam, 0 mostra tudo.');
  el.innerHTML = `<div class="mapa-mundo"><img class="mapa-img" alt="" draggable="false"><div class="mapa-soltas"></div><div class="mapa-grade"></div><div class="mapa-soltas"></div></div><canvas class="mapa-tinta"></canvas><div class="mapa-mundo mapa-tokens"></div><canvas class="mapa-tinta"></canvas><div class="mapa-mundo mapa-tokens"></div><output class="mapa-medida" hidden></output><p class="mapa-falta" hidden></p>
    <div class="mapa-zoom"><button type="button" data-z="1.3" aria-label="Aproximar">+</button><button type="button" data-z="0.77" aria-label="Afastar">−</button><button type="button" data-z="0" aria-label="Mostrar o mapa todo">⤢</button></div>`;
  const q = s => el.querySelector(s), mundos = [...el.querySelectorAll('.mapa-mundo')], img = q('.mapa-img'), grade = q('.mapa-grade'), [fundo, objetos] = el.querySelectorAll('.mapa-soltas'), camadas = el.querySelectorAll('.mapa-tokens'), telas = [...el.querySelectorAll('canvas')], medida = q('.mapa-medida'), falta = q('.mapa-falta');
  const vistas = new Map(), dedos = new Map(), botoes = new Map(), fotos = new Map(); let d = null, v = null, g = null; // d: o que está desenhado · v: { x, y, z } da vista · g: gesto em andamento
  let cursor = null, corrente = null, linha = null, segura = 0; // corrente: de onde sai a próxima parede · linha: a régua na tela
  const achar = id => d.tokens.find(t => t.id === id), tamanho = n => n / v.z; // tamanho: pixels da tela em medida do mapa
  const aplicar = () => { const W = el.clientWidth, H = el.clientHeight, w = d.larg * v.z, h = d.alt * v.z; v.x = numero(v.x, W / 2 - w, W / 2); v.y = numero(v.y, H / 2 - h, H / 2); for (const m of mundos) m.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`; el.style.setProperty('--z', v.z); sujar(); };
  const tudo = () => { const W = el.clientWidth, H = el.clientHeight; if (!d || !W || !H) return; const z = Math.min(W / d.larg, H / d.alt); v = { z, x: (W - d.larg * z) / 2, y: (H - d.alt * z) / 2 }; vistas.set(d.id, v); aplicar(); };
  // Ao abrir no celular, o mapa todo deixaria o quadrado menor que o dedo: começa mais perto, no próprio token
  const comecar = () => { tudo(); if (!v || ehMestre || !matchMedia('(pointer: coarse)').matches || v.z * d.grade.tam >= 30) return; const t = d.tokens.find(t => t.meu); if (t) irPara(t.x, t.y, 36 / d.grade.tam); };
  const irPara = (x, y, z = v.z) => { v.z = z; v.x = el.clientWidth / 2 - x * z; v.y = el.clientHeight / 2 - y * z; aplicar(); };
  const zoom = (k, [px, py] = [el.clientWidth / 2, el.clientHeight / 2]) => { if (!v) return; const z = numero(v.z * k, 0.03, 8), r = z / v.z; v.x = px - (px - v.x) * r; v.y = py - (py - v.y) * r; v.z = z; aplicar(); };
  const onde = ev => { const r = el.getBoundingClientRect(); return [ev.clientX - r.left - el.clientLeft, ev.clientY - r.top - el.clientTop]; }, noMundo = ([x, y]) => [(x - v.x) / v.z, (y - v.y) / v.z];
  const riscar = (a, b, t) => { // t: o token que está andando, para contar o terreno e o que já andou na vez
    linha = a ? [a, b] : null; medida.hidden = !a; sujar(); if (!a) return; const c = t && t.andou != null && t.desl ? t.andou + custo(d, t.tam, a, b).metros : null;
    medida.textContent = textoMedida(d, a, b, t?.tam) + (c == null ? '' : ` · na vez: ${metros(c)} de ${metros(t.desl)}`); medida.classList.toggle('passou', c > (t?.desl || Infinity));
  };

  // ---------- visão: o que a pessoa (ou o "Ver como" do mestre) enxerga agora ----------
  let visao = null, velha = true, visto = '', vistoDe = '';
  function olhar() {
    velha = false; const parado = t => (g?.tipo === 'token' && g.id === t.id ? { ...t, x: g.de[0], y: g.de[1] } : t), tokens = d.tokens.map(parado); // arrastar não espia: a visão só muda ao soltar
    const meus = tokens.filter(t => t.meu), olhos = ehMestre ? tokens.filter(t => t.id === F.verComo) : meus.length ? meus : tokens.filter(t => ['jogador', 'agente'].includes(t.tipo));
    visao = d.visao.ligada && (!ehMestre || olhos.length) ? verCena(d, olhos, tokens.filter(t => !t.oculto)) : null;
    for (const t of d.tokens) botoes.get(t.id)?.classList.toggle('nao-visto', ehMestre && !!visao && t.id !== F.verComo && !tokenVisto(d, visao, t));
    if (ehMestre || !visao) return; const k = 'fichaoculta-visto-' + d.id; // o que o jogador já viu fica escuro, sem os tokens
    if (vistoDe !== k) { vistoDe = k; try { visto = sessionStorage.getItem(k) || ''; } catch { visto = ''; } }
    const s = new Set(lerCasas(visto)), antes = s.size; for (const c of casasVistas(d, visao)) s.add(c); if (s.size !== antes) { visto = escreverCasas(s); try { sessionStorage.setItem(k, visto); } catch {} }
  }

  // ---------- desenho ----------
  let marcado = 0, nevoaAntes = null, sumindo = null; const pings = [], rastros = new Map(), reguas = new Map(), sumiu = [];
  const sujar = () => { if (!marcado) marcado = requestAnimationFrame(pintar); };
  const letra = getComputedStyle(document.documentElement).getPropertyValue('--fonte-texto') || 'sans-serif';
  function placa(c, texto, x, y, corTexto = '#f4ecdc') { const t = tamanho(12); c.font = `700 ${t}px ${letra}`; const w = c.measureText(texto).width + t; c.fillStyle = '#0b0707e6'; c.fillRect(x - w / 2, y, w, t * 1.6); c.fillStyle = corTexto; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(texto, x, y + t * 0.85); }
  const caminho = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; }, roda = (x, y, r) => { const p = new Path2D(); p.arc(x, y, Math.max(0, r), 0, Math.PI * 2); return p; };
  const risco = (c, pts, cor, larg, traco) => { c.strokeStyle = cor; c.lineWidth = larg; c.lineCap = c.lineJoin = 'round'; c.setLineDash(traco ? traco.map(tamanho) : []); c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (pts.length === 1) c.lineTo(pts[0][0] + 0.01, pts[0][1]); c.stroke(); c.setLineDash([]); };
  const pares = p => { const r = []; for (let i = 0; i < p.length; i += 2) r.push([p[i], p[i + 1]]); return r; };
  const quadrados = (texto, p = new Path2D()) => { const t = d.grade.tam; for (const [l, a, b] of faixas(texto)) { const [x, y] = cantoDe(d, a, l); p.rect(x, y, (b - a + 1) * t, t); } return p; };
  function chao(c, agora) {
    const t = d.grade.tam;
    if (d.dificil) { c.save(); c.clip(quadrados(d.dificil)); c.fillStyle = '#d68c3a2e'; c.fillRect(-t, -t, d.larg + 2 * t, d.alt + 2 * t); c.beginPath(); for (let k = -d.alt; k < d.larg; k += t / 4) { c.moveTo(k, d.alt); c.lineTo(k + d.alt, 0); } c.strokeStyle = '#e8a046b0'; c.lineWidth = Math.max(tamanho(1.2), t * 0.03); c.stroke(); c.restore(); }
    for (const x of d.desenhos) if (!sumiu.includes(x.id)) risco(c, pares(x.p), x.cor, x.esp); if (g?.tipo === 'desenho') risco(c, g.pts, g.cor, g.esp);
    for (const z of d.moldes) if (naSombra(z)) molde(c, z, false, 'forma');
    const n = d.nevoa; if (!n.ligada) { nevoaAntes = null; return; }
    if (nevoaAntes && nevoaAntes.id === d.id && nevoaAntes.casas !== n.casas) { const era = lerCasas(nevoaAntes.casas), novas = [...lerCasas(n.casas)].filter(k => !era.has(k)); sumindo = novas.length && novas.length < 8000 ? { t0: agora, p: quadrados(escreverCasas(novas)) } : null; } // a névoa some aos poucos
    nevoaAntes = { id: d.id, casas: n.casas }; const p = quadrados(n.casas); p.rect(-t, -t, d.larg + 2 * t, d.alt + 2 * t); c.fillStyle = ehMestre ? '#0a0709a6' : '#0a0709'; c.fill(p, 'evenodd');
    if (sumindo) { const f = 1 - (agora - sumindo.t0) / 700; if (f <= 0) sumindo = null; else { c.globalAlpha = f * (ehMestre ? 0.65 : 1); c.fillStyle = '#0a0709'; c.fill(sumindo.p); c.globalAlpha = 1; } }
  }
  // Tudo preto, e depois um furo para cada coisa que se vê: o que já foi visto, a penumbra e o que está claro
  function mascara(c, mundo) {
    const W = telas[1].width, H = telas[1].height, furo = (recortes, escuro) => { c.save(); for (const r of recortes) c.clip(r); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); if (escuro) { c.fillStyle = `rgba(0,0,0,${escuro})`; c.fillRect(0, 0, W, H); } c.restore(); };
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); mundo(c); if (visto && !ehMestre) furo([quadrados(visto)], 0.72);
    const linhaDeVisao = new Path2D(); for (const o of visao.olhos) linhaDeVisao.addPath(caminho(o.poli)); if (visao.ambiente === 'dia') return furo([linhaDeVisao], 0);
    if (visao.ambiente === 'penumbra') furo([linhaDeVisao], 0.42); else for (const o of visao.olhos) if (o.noturna) furo([caminho(o.poli)], 0.3);
    const area = (l, r) => { if (l.cone == null) return roda(l.x, l.y, r); const p = new Path2D(); p.moveTo(l.x, l.y); p.arc(l.x, l.y, r, l.cone - MEIO_CONE, l.cone + MEIO_CONE); p.closePath(); return p; };
    for (const l of visao.luzes) if (l.R > l.r) furo([linhaDeVisao, caminho(l.poli), area(l, l.R)], 0.38); for (const l of visao.luzes) furo([linhaDeVisao, caminho(l.poli), area(l, l.r)], 0);
  }
  function parede(c, w) {
    if (w.t !== 'porta') { if (ehMestre) risco(c, [w.a, w.b], '#e8a046', tamanho(4)); return; }
    const cor = w.aberta ? '#7fd08a' : w.secreta ? '#c09bff' : w.trancada && ehMestre ? '#ff6b60' : '#d79a4a', m = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]; risco(c, [w.a, w.b], cor, tamanho(w.aberta ? 3 : 6), w.aberta && [8, 6]);
    c.fillStyle = '#0b0707'; c.fill(roda(...m, tamanho(10))); c.strokeStyle = cor; c.lineWidth = tamanho(2); c.stroke(roda(...m, tamanho(10))); c.fillStyle = '#f4ecdc'; c.font = `700 ${tamanho(12)}px ${letra}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(w.secreta && !w.aberta ? '?' : w.trancada && !w.aberta && ehMestre ? '✕' : w.aberta ? '◫' : '▮', ...m);
  }
  const naSombra = z => !ehMestre && !z.meu && (visao || d.nevoa.ligada); // a área que não é minha fica embaixo do escuro e da névoa
  function molde(c, z, previa, parte) { // parte: 'forma' ou 'marcas'; sem ela, tudo
    const f = geometria(d, z), p = f.circulo ? roda(...f.circulo) : caminho(f.pontos), alvo = atingidos(d, z, d.tokens.filter(t => !botoes.get(t.id)?.classList.contains('nao-visto'))), topo = f.circulo ? f.circulo[1] - f.circulo[2] : Math.min(...f.pontos.map(x => x[1]));
    if (parte !== 'marcas') { c.globalAlpha = previa ? 0.3 : 0.22; c.fillStyle = z.cor; c.fill(p); c.globalAlpha = 1; c.strokeStyle = z.cor; c.lineWidth = tamanho(2.5); if (previa) c.setLineDash([8, 5].map(tamanho)); c.stroke(p); c.setLineDash([]); c.fillStyle = z.cor; c.fill(roda(...z.a, tamanho(4))); } if (parte === 'forma') return;
    c.strokeStyle = '#ff4d57'; c.lineWidth = tamanho(3); for (const t of alvo) c.stroke(roda(t.x, t.y, t.tam * d.grade.tam / 2)); if (parte && !pontoVisto(d, visao, z.a)) return;
    placa(c, `${z.nome ? z.nome + ' · ' : ''}${FORMAS[z.forma].nome.split(' ')[0]} ${metros(z.metros)} · ${alvo.length} ${alvo.length === 1 ? 'atingido' : 'atingidos'}`, f.circulo ? f.circulo[0] : z.a[0], topo - tamanho(24), '#ffd9d4');
  }
  function bandeira(c, [x, y], previa) { const h = d.grade.tam * 0.55; c.globalAlpha = previa ? 0.5 : 1; c.strokeStyle = '#f4ecdc'; c.lineWidth = Math.max(tamanho(2), h * 0.07); c.beginPath(); c.moveTo(x - h * 0.2, y + h * 0.5); c.lineTo(x - h * 0.2, y - h * 0.5); c.stroke(); c.fillStyle = '#e0b04a'; c.fill(caminho([[x - h * 0.2, y - h * 0.5], [x + h * 0.45, y - h * 0.28], [x - h * 0.2, y - h * 0.06]])); placa(c, 'Início', x, y + h * 0.55); c.globalAlpha = 1; }
  function previas(c) { // o que a ferramenta do mestre vai fazer
    const f = F.f, t = d.grade.tam, m = cursor, o = F.parede;
    if (g?.tipo === 'quadrado' && g.b) { c.strokeStyle = '#ffd166'; c.lineWidth = tamanho(2); c.strokeRect(Math.min(g.a[0], g.b[0]), Math.min(g.a[1], g.b[1]), Math.abs(g.b[0] - g.a[0]), Math.abs(g.b[1] - g.a[1])); }
    if (g?.tipo === 'retangulo') { const [c0, l0, c1, l1] = g.casas, [x, y] = cantoDe(d, c0, l0); c.fillStyle = '#ffffff30'; c.fillRect(x, y, (c1 - c0 + 1) * t, (l1 - l0 + 1) * t); c.strokeStyle = '#ffd166'; c.lineWidth = tamanho(2); c.strokeRect(x, y, (c1 - c0 + 1) * t, (l1 - l0 + 1) * t); }
    if (!m) return; c.strokeStyle = '#ffd166'; c.lineWidth = tamanho(2);
    if (f === 'nevoa' && F.nevoa.forma !== 'retangulo') { const [x, y] = cantoDe(d, ...casaEm(d, m)), r = (F.nevoa.raio + 0.5) * t; c.setLineDash([6, 5].map(tamanho)); if (F.nevoa.forma === 'redondo') c.stroke(roda(x + t / 2, y + t / 2, r)); else c.strokeRect(x + t / 2 - r, y + t / 2 - r, 2 * r, 2 * r); c.setLineDash([]); }
    if (f === 'inicio' && !g) bandeira(c, encaixar(d, 1, ...m), true);
    if (f !== 'paredes') return;
    if (o.modo === 'escuro') { c.setLineDash([6, 5].map(tamanho)); c.stroke(roda(...m, o.raio / 1.5 * t)); c.setLineDash([]); } else if (o.modo === 'luz') c.stroke(roda(...m, tamanho(7)));
    else if (o.modo === 'apagar') { const x = aoApagar(m); if (x?.parede) for (const w of d.paredes) if (w === x.parede || w.g && w.g === x.parede.g) risco(c, [w.a, w.b], '#ff4d57', tamanho(9)); if (x && !x.parede) { c.strokeStyle = '#ff4d57'; c.lineWidth = tamanho(4); c.stroke(roda(...x.p, x.r)); } }
    else { const p = pontoParede(m); c.fillStyle = '#ffd166'; c.fill(roda(...p, tamanho(4))); const de = o.modo === 'parede' ? corrente : g?.tipo === 'porta' ? g.a : null; if (de) risco(c, [de, p], '#ffd166', tamanho(3), [8, 6]); if (g?.tipo === 'curva') risco(c, g.pts, '#ffd166', tamanho(3)); }
  }
  function pintar(agora) {
    marcado = 0; if (!d || !v || !el.isConnected) return; if (velha) olhar(); const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(el.clientWidth * dpr), H = Math.round(el.clientHeight * dpr), e = v.z * dpr, mundo = c => c.setTransform(e, 0, 0, e, v.x * dpr, v.y * dpr);
    const [a, c] = telas.map(t => { if (t.width !== W || t.height !== H) { t.width = W; t.height = H; } const x = t.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); mundo(x); return x; });
    chao(a, agora); if (visao) mascara(c, mundo);
    for (const x of d.escuros) { const p = roda(x.x, x.y, x.r / 1.5 * d.grade.tam); c.fillStyle = ehMestre ? '#1c062c99' : '#000'; c.fill(p); if (ehMestre) { c.strokeStyle = '#c09bff'; c.lineWidth = tamanho(2); c.stroke(p); placa(c, 'Escuridão', x.x, x.y - tamanho(9), '#e2d2ff'); } }
    const mostraParedes = ehMestre && (F.f === 'paredes' || !F.verComo); if (mostraParedes) for (const l of d.luzes) { c.strokeStyle = '#ffd67880'; c.lineWidth = tamanho(1.5); c.stroke(roda(l.x, l.y, LUZES[l.tipo].plena / 1.5 * d.grade.tam)); c.fillStyle = '#ffd678'; c.fill(roda(l.x, l.y, tamanho(7))); if (LUZES[l.tipo].cone) { const r = l.dir * Math.PI / 180; risco(c, [[l.x, l.y], [l.x + Math.cos(r) * tamanho(26), l.y + Math.sin(r) * tamanho(26)]], '#ffd678', tamanho(4)); } }
    for (const w of d.paredes) if (w.t === 'porta' ? ehMestre || !visao || portaVista(w) : mostraParedes) parede(c, w);
    for (const z of d.moldes) if (!sumiu.includes(z.id)) molde(c, z, false, naSombra(z) && 'marcas'); if (g?.tipo === 'area') molde(c, areaDo(g), true);
    if (ehMestre) { if (d.inicio && g?.tipo !== 'inicio') bandeira(c, d.inicio); if (g?.tipo === 'inicio') bandeira(c, encaixar(d, 1, ...cursor)); previas(c); }
    const regua = (x, y, cor, nome) => { risco(c, [x, y], '#000c', tamanho(7)); risco(c, [x, y], cor, tamanho(3.5)); if (nome) placa(c, `${nome}: ${metros(custo(d, 1, x, y).metros)}`, y[0], y[1] + tamanho(12), cor); };
    for (const r of reguas.values()) regua(r.p, r.q, r.cor, r.nome); if (linha) regua(...linha, '#ffd166');
    let anima = !!sumindo;
    for (const [k, r] of rastros) { r.pts = r.pts.filter(p => agora - p[2] < 700); if (!r.pts.length) { if (!r.solto && agora - r.ult < 4000) anima = true; else rastros.delete(k); continue; } anima = true; for (let i = 1; i < r.pts.length; i++) { const f = 1 - (agora - r.pts[i][2]) / 700; c.globalAlpha = Math.max(0, f); risco(c, [r.pts[i - 1], r.pts[i]], r.cor, tamanho(2 + 8 * f)); } c.globalAlpha = 1; const u = r.pts.at(-1); if (!r.solto) { c.fillStyle = r.cor; c.fill(roda(u[0], u[1], tamanho(7))); c.strokeStyle = '#fff'; c.lineWidth = tamanho(2); c.stroke(roda(u[0], u[1], tamanho(7))); if (r.nome) placa(c, r.nome, u[0], u[1] + tamanho(12), r.cor); } }
    for (let i = pings.length - 1; i >= 0; i--) { const p = pings[i], f = (agora - p.t0) / 1800; if (f >= 1) { pings.splice(i, 1); continue; } anima = true; for (const atraso of [0, 0.25]) { const k = (f - atraso) / (1 - atraso); if (k > 0) { c.globalAlpha = 1 - k; c.strokeStyle = p.cor; c.lineWidth = tamanho(4); c.stroke(roda(...p.p, tamanho(8 + k * 46))); } } c.globalAlpha = 1; c.fillStyle = p.cor; c.fill(roda(...p.p, tamanho(5))); if (p.nome) placa(c, p.nome, p.p[0], p.p[1] + tamanho(12), p.cor); }
    if (anima) sujar();
  }

  // ---------- onde o clique caiu ----------
  const portaVista = w => { const [x, y] = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]; return visao.olhos.some(o => { const D = dist([o.x, o.y], [x, y]), k = Math.max(0, 1 - d.grade.tam * 0.05 / D), p = [o.x + (x - o.x) * k, o.y + (y - o.y) * k]; return !temParedeEntre(d, [o.x, o.y], p) && (D < d.grade.tam * 1.6 || comoVe(visao, ...p)); }) || lerCasas(visto).has(chave(...casaEm(d, [x, y]))); };
  const portaEm = m => d.paredes.find(w => w.t === 'porta' && (dist(m, [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]) <= tamanho(18) || distanciaAoSegmento(m, w.a, w.b) <= tamanho(7)) && (ehMestre || !visao || portaVista(w)));
  const aoApagar = m => {
    const l = d.luzes.find(x => dist([x.x, x.y], m) <= tamanho(16)); if (l) return { tipo: 'luzes', id: l.id, p: [l.x, l.y], r: tamanho(14) };
    const w = d.paredes.map(w => [distanciaAoSegmento(m, w.a, w.b), w]).filter(x => x[0] <= tamanho(12)).sort((a, b) => a[0] - b[0])[0]; if (w) return { tipo: 'paredes', id: w[1].id, parede: w[1] };
    const e = d.escuros.findLast(x => dist([x.x, x.y], m) <= x.r / 1.5 * d.grade.tam); return e && { tipo: 'escuros', id: e.id, p: [e.x, e.y], r: e.r / 1.5 * d.grade.tam };
  };
  let ctrl = false; // Ctrl inverte o "encaixar nos cantos da grade"
  function pontoParede(m) { // perto da ponta de outra parede, gruda nela: não sobra fresta
    let perto = null, menor = tamanho(10); for (const w of d.paredes) for (const p of [w.a, w.b]) if (dist(p, m) <= menor) { menor = dist(p, m); perto = p; } if (perto) return [...perto]; if (F.parede.grade === ctrl) return m;
    const t = d.grade.tam, ox = d.grade.dx % t, oy = d.grade.dy % t; return [Math.round((m[0] - ox) / t) * t + ox, Math.round((m[1] - oy) / t) * t + oy];
  }
  const traco = m => d.desenhos.findLast(x => (ehMestre || x.meu) && !sumiu.includes(x.id) && pares(x.p).some((p, i, l) => distanciaAoSegmento(m, p, l[i + 1] || p) <= tamanho(9) + x.esp / 2));
  const areaDo = g => ({ ...F.area, id: '', cor: op.cor(), a: g.a, b: g.b, de: g.token?.id || '', extra: g.token ? g.token.tam * d.grade.tam / 2 : 0 });
  const pincel = m => { const [c, l] = casaEm(d, m), r = F.nevoa.raio, s = []; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if ((F.nevoa.forma !== 'redondo' || i * i + j * j <= (r + 0.5) ** 2) && dentroDoMapa(d, c + i, l + j)) s.push(chave(c + i, l + j)); return s; };

  // ---------- tokens e imagens soltas ----------
  const por = t => { const b = botoes.get(t.id); if (b) { b.style.left = t.x + 'px'; b.style.top = t.y + 'px'; } };
  function desenharToken(t) {
    let b = botoes.get(t.id); if (!b) { b = document.createElement('button'); b.type = 'button'; b.dataset.id = t.id; b.innerHTML = '<span class="tk-cara"></span><span class="tk-vida" hidden><i></i></span><span class="tk-conds"></span><span class="tk-nome"></span>'; botoes.set(t.id, b); }
    const casa = camadas[t.meu || ehMestre && t.id === F.verComo ? 1 : 0]; if (b.parentNode !== casa) casa.append(b);
    const [cara, vida, conds, nome] = b.children, foto = t.foto || t.nome; if (cara.chave !== foto) { cara.chave = foto; if (t.foto) { const i = new Image(); i.alt = ''; i.draggable = false; i.src = t.foto; cara.replaceChildren(i); } else cara.textContent = [...t.nome.trim()][0]?.toUpperCase() || '?'; }
    if (nome.textContent !== t.nome) nome.textContent = t.nome; const passos = t.andou ? t.desl ? `${metros(t.andou).slice(0, -2)}/${metros(t.desl)}` : metros(t.andou) : ''; if (passos) { const s = document.createElement('small'); s.textContent = ` ${passos}`; if (t.desl && t.andou > t.desl) s.className = 'passou'; nome.append(s); }
    vida.hidden = t.vida == null; if (t.vida != null) { vida.firstChild.style.width = `${t.vida * 100}%`; vida.dataset.nivel = t.vida > 0.5 ? 'bem' : t.vida > 0.25 ? 'mal' : 'pessimo'; }
    const cs = t.conds || [], sinais = cs.slice(0, 5).map(c => c[0]).join('|') + cs.length; if (conds.chave !== sinais) { conds.chave = sinais; conds.replaceChildren(...cs.slice(0, 5).map(([sinal, n]) => Object.assign(document.createElement('i'), { textContent: sinal, title: n }))); }
    b.className = `mapa-token tk-${t.tipo}${t.vez ? ' vez' : ''}${t.caido ? ' caido' : ''}${t.oculto ? ' escondido' : ''}${t.fora ? ' fora' : ''}${t.marcado ? ' marcado' : ''}${op.pode(t) ? ' move' : ''}${t.meu ? ' meu' : ''}`; b.style.setProperty('--lado', t.tam * d.grade.tam + 'px'); por(t);
    b.setAttribute('aria-label', [t.nome, nomeTipo[t.tipo], `coluna ${Math.floor((t.x - d.grade.dx) / d.grade.tam) + 1}, linha ${Math.floor((t.y - d.grade.dy) / d.grade.tam) + 1}`, t.vez && 'é a vez', t.caido && 'caído', ...cs.map(c => c[1]), t.fora && 'fora da mesa', t.oculto && 'escondido dos jogadores'].filter(Boolean).join(', '));
  }
  const porSolta = s => { const b = fotos.get(s.id); if (b) Object.assign(b.style, { left: s.x + 'px', top: s.y + 'px', width: s.larg + 'px', height: s.larg * s.prop + 'px', transform: `translate(-50%,-50%) rotate(${s.rot}deg)` }); };
  function desenharSoltas() {
    const ficam = new Set(d.soltas.map(s => s.id)); for (const [id, b] of fotos) if (!ficam.has(id)) { b.remove(); fotos.delete(id); }
    for (const s of d.soltas) {
      let b = fotos.get(s.id); if (!b) { b = document.createElement('div'); b.dataset.id = s.id; b.innerHTML = '<img alt="" draggable="false"><i class="mapa-alca"></i>'; fotos.set(s.id, b); }
      b.className = `mapa-solta${s.oculto ? ' escondido' : ''}${s.marcado ? ' marcado' : ''}${s.travado ? ' travado' : ''}`; const i = b.firstChild; if (s.url && i.src !== s.url) i.src = s.url; i.hidden = !s.url; i.alt = s.nome; (s.camada === 'fundo' ? fundo : objetos).append(b); porSolta(s);
    }
  }

  // ---------- gestos ----------
  const largar = () => { // desiste do gesto: o token volta para onde estava
    clearTimeout(segura); if (g?.tipo === 'token') { const t = achar(g.id); el.classList.remove('arrastando'); if (t && g.andou) { [t.x, t.y] = g.de; por(t); op.voltar(g.id, ...g.de); } } else if (['pincel', 'terreno'].includes(g?.tipo)) op.fimPintar(); else if (g?.tipo === 'laser') sinal('laser', null); else if (g?.tipo === 'regua') sinal('regua', null); else if (['solta', 'alca'].includes(g?.tipo)) op.solta(g.id, {}, true);
    g = null; velha = true; riscar();
  };
  const sinal = (k, p, r) => { if (k === 'ping' || k === 'laser') api.sinal({ id: 'eu', k, p, cor: op.cor() }); op.sinal(k, p, r); };
  // Cada ferramenta diz que gesto começa; undefined = arrastar o mapa
  const comecos = {
    regua: m => ({ tipo: 'regua', de: encaixar(d, 1, ...m) }),
    ping: m => { sinal('ping', m); return null; },
    laser: m => { sinal('laser', m); return { tipo: 'laser' }; },
    desenho: m => { if (F.desenho.modo === 'borracha') return { tipo: 'borracha', m }; return { tipo: 'desenho', pts: [m], cor: F.desenho.cor || op.cor(), esp: ESPESSURA[F.desenho.esp] * d.grade.tam }; },
    area: (m, t) => { if (F.area.forma === 'emanacao') return t ? { tipo: 'area', token: t, a: [t.x, t.y], b: m } : (op.dizer('A emanação sai de alguém: comece em cima de um token.'), null); const h = d.grade.tam / 2, ox = d.grade.dx % h, oy = d.grade.dy % h; return { tipo: 'area', a: [Math.round((m[0] - ox) / h) * h + ox, Math.round((m[1] - oy) / h) * h + oy], b: m }; },
    nevoa: m => { if (F.nevoa.forma === 'retangulo') { const c = casaEm(d, m); return { tipo: 'retangulo', a: c, casas: [...c, ...c] }; } op.pintarNevoa(pincel(m), F.nevoa.acao === 'revelar'); return { tipo: 'pincel', ult: casaEm(d, m).join() }; },
    terreno: m => { const c = casaEm(d, m); if (!dentroDoMapa(d, ...c)) return null; const por = !lerCasas(d.dificil).has(chave(...c)); op.pintarTerreno(chave(...c), por); return { tipo: 'terreno', por, ult: c.join() }; }, // o primeiro quadrado decide: pinta ou apaga
    inicio: () => ({ tipo: 'inicio' }), quadrado: m => ({ tipo: 'quadrado', a: m, b: null }),
    paredes: m => {
      const k = F.parede.modo, p = pontoParede(m), porta = ['trancada', 'secreta'].includes(k) && portaEm(m); if (porta) { op.porta(porta.id, k); return null; }
      if (k === 'parede') { if (corrente && dist(corrente, p) > tamanho(3)) op.parede([corrente, p], { t: 'parede' }); corrente = p; sujar(); return null; }
      if (k === 'curva') return { tipo: 'curva', pts: [p] }; if (k === 'luz') { op.luz(m); return { tipo: 'luz', a: m }; } if (k === 'escuro') { op.escuro(m); return null; }
      if (k === 'apagar') { const x = aoApagar(m); if (x) op.apagar(x.tipo, x.id); return null; } return { tipo: 'porta', a: p, k };
    },
  };
  el.addEventListener('contextmenu', ev => ev.preventDefault());
  el.addEventListener('pointerdown', ev => {
    if (!v || ev.target.closest('.mapa-zoom')) return; const p = onde(ev); dedos.set(ev.pointerId, p); ctrl = ev.ctrlKey || ev.metaKey; try { el.setPointerCapture(ev.pointerId); } catch {}
    if (dedos.size > 1) { largar(); const [a, b] = [...dedos.values()]; g = { tipo: 'pinca', dist: dist(a, b) || 1, meio: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return; }
    const m = cursor = noMundo(p), alvo = ev.target.closest('.mapa-token'), id = alvo?.dataset.id, t = id && achar(id), solta = ehMestre && ev.target.closest('.mapa-solta'); riscar(); const mover = { tipo: 'mapa', p, de: [v.x, v.y] };
    if (ev.button) { if (corrente) { corrente = null; sujar(); } g = mover; return; } if (ev.shiftKey && !alvo) return sinal('ping', m);
    if (F.f !== 'mover') { g = comecos[F.f](m, t || null); if (g) g.p = p; if (g?.tipo === 'borracha') borracha(m); sujar(); return; }
    if (t && op.pode(t)) g = { tipo: 'token', id, p, de: [t.x, t.y], pega: [t.x - m[0], t.y - m[1]], ult: 0 };
    else if (solta && !t) { const s = d.soltas.find(x => x.id === solta.dataset.id); g = s.travado ? { ...mover, solta: s.id } : { tipo: ev.target.closest('.mapa-alca') ? 'alca' : 'solta', id: s.id, p, pega: [s.x - m[0], s.y - m[1]] }; }
    else if (ehMestre && !t && d.inicio && dist(d.inicio, m) < d.grade.tam / 2 && !portaEm(m)) g = { tipo: 'inicio', p };
    else g = { ...mover, id, porta: !t && portaEm(m)?.id };
    if (ev.pointerType === 'touch' && g.tipo === 'mapa') segura = setTimeout(() => { if (g?.tipo === 'mapa' && !g.andou) { g = null; sinal('ping', m); } }, 550); // segurar o dedo parado mostra um ponto a todos
  });
  const borracha = m => { const x = traco(m); if (x) { sumiu.push(x.id); op.apagarDesenho(x.id); } };
  const fim = ev => {
    if (!dedos.delete(ev.pointerId)) return; clearTimeout(segura); const era = g; if (era?.tipo === 'pinca' || !era) { g = null; return; } if (ev.type === 'pointercancel') return largar(); const m = cursor; g = null; el.classList.remove('arrastando'); velha = true; sujar();
    if (era.tipo === 'regua') return sinal('regua', null); riscar();
    if (era.tipo === 'token') { if (era.andou) op.soltar(era.id, ...era.pos, era.de); else op.clicar(era.id); }
    else if (era.tipo === 'mapa' && !era.andou && ev.button === 0) { if (era.porta) op.porta(era.porta, 'abrir'); else if (era.id) op.clicar(era.id); else if (era.solta) op.clicarSolta(era.solta); else op.fundo?.(); }
    else if (era.tipo === 'solta' || era.tipo === 'alca') { if (era.andou) op.solta(era.id, {}, true); else op.clicarSolta(era.id); }
    else if (era.tipo === 'laser') sinal('laser', null); else if (era.tipo === 'desenho') op.desenho({ cor: era.cor, esp: era.esp, p: afinar(era.pts, tamanho(3)).flat() });
    else if (era.tipo === 'area') { if (!era.andou) era.b = [era.a[0] + 1, era.a[1]]; op.area(areaDo(era)); } else if (era.tipo === 'pincel' || era.tipo === 'terreno') op.fimPintar();
    else if (era.tipo === 'retangulo') { const [c0, l0, c1, l1] = era.casas, s = []; for (let c = c0; c <= c1; c++) for (let l = l0; l <= l1; l++) if (dentroDoMapa(d, c, l)) s.push(chave(c, l)); op.pintarNevoa(s, F.nevoa.acao === 'revelar'); op.fimPintar(); }
    else if (era.tipo === 'inicio') { if (F.f === 'inicio' || era.andou) op.inicio(encaixar(d, 1, ...m)); } else if (era.tipo === 'luz') { if (era.andou) op.luz(m, true); }
    else if (era.tipo === 'porta') { const b = pontoParede(m); if (dist(era.a, b) > tamanho(4)) op.parede([era.a, b], { t: 'porta', aberta: false, trancada: era.k === 'trancada', secreta: era.k === 'secreta' }); }
    else if (era.tipo === 'curva') { const pts = afinar([...era.pts, pontoParede(m)], Math.max(tamanho(6), d.grade.tam * 0.2)); if (pts.length > 1) op.parede(pts, { t: 'parede' }); }
    else if (era.tipo === 'quadrado' && era.b) { const t = (Math.abs(era.b[0] - era.a[0]) + Math.abs(era.b[1] - era.a[1])) / 2; if (t >= 6) op.medirGrade(t, Math.min(era.a[0], era.b[0]) % t, Math.min(era.a[1], era.b[1]) % t); }
  };
  el.addEventListener('pointermove', ev => { if (!v || dedos.size) return; cursor = noMundo(onde(ev)); ctrl = ev.ctrlKey || ev.metaKey; if (ehMestre && ['nevoa', 'paredes', 'inicio'].includes(F.f)) sujar(); });
  el.addEventListener('pointerleave', () => { if (!dedos.size) { cursor = null; sujar(); } });
  addEventListener('pointermove', ev => {
    if (!dedos.has(ev.pointerId) || !v) return; if (ev.pointerType === 'mouse' && !ev.buttons) return fim(ev); // soltou fora da janela
    const p = onde(ev), antes = dedos.get(ev.pointerId); dedos.set(ev.pointerId, p); if (!g) return;
    if (g.tipo === 'pinca') { const [a, b] = [...dedos.values()], n = dist(a, b) || 1, meio = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; v.x += meio[0] - g.meio[0]; v.y += meio[1] - g.meio[1]; zoom(n / g.dist, meio); g.dist = n; g.meio = meio; return; }
    const m = cursor = noMundo(p); if (!g.andou && dist(p, g.p) < 5) return; g.andou = true; clearTimeout(segura); const pausa = ms => ev.timeStamp - (g.envio || 0) > ms && (g.envio = ev.timeStamp);
    if (g.tipo === 'mapa') { v.x += p[0] - antes[0]; v.y += p[1] - antes[1]; return aplicar(); } sujar();
    if (g.tipo === 'token') { const t = achar(g.id); if (!t) return; el.classList.add('arrastando'); g.pos = [numero(m[0] + g.pega[0], 0, d.larg), numero(m[1] + g.pega[1], 0, d.alt)]; [t.x, t.y] = g.pos; por(t); riscar(g.de, encaixar(d, t.tam, ...g.pos), t); if (pausa(60)) op.mover(g.id, ...g.pos); }
    else if (g.tipo === 'regua') { const b = encaixar(d, 1, ...m); riscar(g.de, b); if (pausa(60)) op.sinal('regua', g.de, b); } else if (g.tipo === 'laser') { sinalLocal(m); if (pausa(40)) op.sinal('laser', m); }
    else if (g.tipo === 'desenho' || g.tipo === 'curva') { if (dist(m, g.pts.at(-1)) >= tamanho(3) && g.pts.length < 1900) g.pts.push(m); } else if (g.tipo === 'borracha') borracha(m); else if (g.tipo === 'area' || g.tipo === 'quadrado') g.b = m; else if (g.tipo === 'luz') op.luz(m, true, true);
    else if (g.tipo === 'pincel') { const c = casaEm(d, m).join(); if (c !== g.ult) { g.ult = c; op.pintarNevoa(pincel(m), F.nevoa.acao === 'revelar'); } } else if (g.tipo === 'terreno') { const c = casaEm(d, m); if (c.join() !== g.ult && dentroDoMapa(d, ...c)) { g.ult = c.join(); op.pintarTerreno(chave(...c), g.por); } }
    else if (g.tipo === 'retangulo') { const [c, l] = casaEm(d, m); g.casas = [Math.min(c, g.a[0]), Math.min(l, g.a[1]), Math.max(c, g.a[0]), Math.max(l, g.a[1])]; }
    else if (g.tipo === 'solta' || g.tipo === 'alca') { const s = d.soltas.find(x => x.id === g.id); if (!s) return; if (g.tipo === 'solta') Object.assign(s, { x: m[0] + g.pega[0], y: m[1] + g.pega[1] }); else { const a = -s.rot * Math.PI / 180, x = m[0] - s.x, y = m[1] - s.y; s.larg = Math.max(tamanho(16), 2 * Math.max(x * Math.cos(a) - y * Math.sin(a), (x * Math.sin(a) + y * Math.cos(a)) / s.prop)); } porSolta(s); op.solta(s.id, { x: s.x, y: s.y, larg: s.larg }); }
  });
  const sinalLocal = m => api.sinal({ id: 'eu', k: 'laser', p: m, cor: op.cor() });
  addEventListener('pointerup', fim); addEventListener('pointercancel', fim);
  el.addEventListener('dblclick', ev => { if (corrente) { corrente = null; sujar(); return; } if (!ehMestre || F.f !== 'mover' || ev.target.closest('.mapa-token, .mapa-zoom')) return; const w = portaEm(noMundo(onde(ev))); if (w) op.porta(w.id, 'trancada'); }); // os dois cliques abrem e fecham: a porta volta como estava, e tranca
  el.addEventListener('wheel', ev => { ev.preventDefault(); zoom(Math.exp(-numero(ev.deltaY * (ev.deltaMode ? 30 : 1), -300, 300) * (ev.ctrlKey ? 0.01 : 0.0015)), onde(ev)); }, { passive: false });
  el.addEventListener('click', ev => { const z = ev.target.closest('[data-z]'), b = ev.target.closest('.mapa-token'); if (z) { if (Number(z.dataset.z)) zoom(Number(z.dataset.z)); else tudo(); } else if (b && !ev.detail) op.clicar(b.dataset.id); }); // detail 0: Enter ou espaço
  el.addEventListener('keydown', ev => {
    const seta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key], t = achar(ev.target.dataset?.id); if (!v || ev.ctrlKey || ev.metaKey) return;
    if (seta && t && op.pode(t)) op.soltar(t.id, t.x + seta[0] * d.grade.tam, t.y + seta[1] * d.grade.tam, [t.x, t.y]); else if (seta) { v.x -= seta[0] * 60; v.y -= seta[1] * 60; aplicar(); }
    else if (['+', '='].includes(ev.key)) zoom(1.3); else if (ev.key === '-') zoom(0.77); else if (ev.key === '0') tudo(); else return; ev.preventDefault();
  });
  let larg = 0, altura = 0; new ResizeObserver(() => { if (!el.clientWidth || el.clientWidth === larg && el.clientHeight === altura) return; const mudou = el.clientWidth !== larg || Math.abs(el.clientHeight - altura) > 120; larg = el.clientWidth; altura = el.clientHeight; if (d && mudou) comecar(); else if (d) aplicar(); }).observe(el);

  const api = {
    el, mapa: () => d?.id, tudo, irPara: (x, y) => v && irPara(x, y), centro: () => (v ? noMundo([el.clientWidth / 2, el.clientHeight / 2]) : null),
    parar: () => { if (!corrente && !g) return false; corrente = null; if (g) largar(); sujar(); return true; }, // Esc
    mover(id, x, y) { const t = d && achar(id); if (t && g?.id !== id) { t.x = x; t.y = y; por(t); velha = true; sujar(); } },
    // Ping, ponteiro e régua: os daqui e os que chegam da mesa. p nulo = parou.
    sinal({ id, k, p, q: r, cor, nome }) {
      const agora = performance.now(); if (k === 'ping' && p) { pings.push({ p, cor, nome, t0: agora }); if (pings.length > 20) pings.shift(); }
      else if (k === 'regua') { if (p && r) reguas.set(id, { p, q: r, cor, nome }); else reguas.delete(id); } else if (k === 'laser') { const x = rastros.get(id) || rastros.set(id, { pts: [] }).get(id); Object.assign(x, { cor, nome, solto: !p, ult: agora }); if (p) x.pts.push([...p, agora]); }
      sujar();
    },
    desenhar(novo) {
      const outro = d?.id !== novo.id || d.larg !== novo.larg || d.alt !== novo.alt; if (d?.id === novo.id && outro) vistas.delete(d.id); // imagem nova: mostra tudo de novo
      const ferramenta = el.dataset.f !== F.f; if (outro || ferramenta) { g = null; corrente = null; clearTimeout(segura); if (outro) { reguas.clear(); rastros.clear(); sumindo = null; nevoaAntes = null; } linha = null; medida.hidden = true; } d = novo; el.dataset.f = F.f; velha = true; sumiu.length = 0;
      for (const m of mundos) { m.style.width = d.larg + 'px'; m.style.height = d.alt + 'px'; } mundos[0].style.background = d.img ? '' : d.fundo;
      if (d.url && img.src !== d.url) img.src = d.url; img.hidden = !d.url; falta.hidden = !!d.url || !d.img; falta.textContent = d.falta;
      grade.hidden = !d.grade.ligada; grade.classList.toggle('lisa', !!d.grade.cor); grade.style.setProperty('--gc', d.grade.cor || ''); grade.style.opacity = d.grade.cor ? d.grade.forca : ''; grade.style.backgroundSize = `${d.grade.tam}px ${d.grade.tam}px`; grade.style.backgroundPosition = `${d.grade.dx}px ${d.grade.dy}px`;
      if (g?.tipo === 'token') { const t = achar(g.id); if (!t) { g = null; linha = null; medida.hidden = true; } else if (g.andou) [t.x, t.y] = g.pos; } // o que chegou da mesa não puxa o token da mão
      const ficam = new Set(d.tokens.map(t => t.id)); for (const [id, b] of botoes) if (!ficam.has(id)) { b.remove(); botoes.delete(id); }
      desenharSoltas(); d.tokens.forEach(desenharToken); if (outro) v = vistas.get(d.id) || null; if (v) aplicar(); else comecar();
    },
  };
  return api;
}
