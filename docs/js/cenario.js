// cenario.js — as contas do tabuleiro, sem tela: quadrados pintados, visão, luz, áreas de efeito e terreno difícil.
// Adaptado do tabuleiro do Arcana (visao.js e moldes.js) para as regras de Ordem Paranormal: 1 quadrado = 1,5 m, diagonal em dobro.
// Pontos são [x, y] em pixels da imagem do mapa. Também limpa o que vem do arquivo da campanha ou de outro navegador.
import { numero, uid } from './util.js?v=0.84.1';

const txt = (v, m) => (typeof v === 'string' ? v : '').slice(0, m), lista = (v, max) => (Array.isArray(v) ? v : []).slice(0, max), dec = n => Math.round(n * 10) / 10;
const cor = (v, padrao = '') => (/^#[0-9a-f]{6}$/i.test(v) ? v : padrao);

// Fontes de luz em metros: iluminado + penumbra. A lanterna é o cone de 9 m do livro; as esferas são as do ritual.
export const LUZES = {
  vela: { nome: 'Vela ou isqueiro', plena: 1.5, penumbra: 1.5 },
  lanterna: { nome: 'Lanterna (cone de 9 m)', plena: 9, penumbra: 0, cone: true },
  tocha: { nome: 'Lampião ou tocha', plena: 6, penumbra: 6 },
  esfera: { nome: 'Esfera de luz (ritual)', plena: 6, penumbra: 0 },
  fogueira: { nome: 'Fogueira', plena: 6, penumbra: 9 },
  poste: { nome: 'Luminária ou poste', plena: 9, penumbra: 9 },
};
export const AMBIENTES = { dia: 'Tudo iluminado', penumbra: 'Penumbra', escuro: 'Escuridão' };
export const FORMAS = { esfera: { nome: 'Esfera ou círculo', metros: 6, medida: 'Raio' }, cone: { nome: 'Cone', metros: 9, medida: 'Comprimento' }, linha: { nome: 'Linha', metros: 18, medida: 'Comprimento' }, cubo: { nome: 'Cubo', metros: 3, medida: 'Lado' }, emanacao: { nome: 'Emanação', metros: 9, medida: 'Raio' } };
export const LIMITES = { paredes: 1000, luzes: 100, escuros: 40, desenhos: 400, pontos: 24000, moldes: 60, soltas: 40 };

// ---------- quadrados pintados (névoa e terreno difícil) ----------
// No material da campanha viram um texto curto por linha: "3:1-8,12;4:2". Na conta, um Set de linha × 1000 + coluna.
export const chave = (c, l) => l * 1000 + c;
const origem = m => [m.grade.dx % m.grade.tam, m.grade.dy % m.grade.tam];
export const casaEm = (m, [x, y]) => { const [a, b] = origem(m), g = m.grade.tam; return [Math.floor((x - a) / g) + 1, Math.floor((y - b) / g) + 1]; }; // a coluna 0 é o pedaço antes do começo da grade
export const cantoDe = (m, c, l) => { const [a, b] = origem(m), g = m.grade.tam; return [a + (c - 1) * g, b + (l - 1) * g]; };
export const tamanhoEmCasas = m => { const [c, l] = casaEm(m, [m.larg - 0.01, m.alt - 0.01]); return [Math.min(999, c), Math.min(999, l)]; };
export const dentroDoMapa = (m, c, l) => { const [mc, ml] = tamanhoEmCasas(m); return c >= 0 && l >= 0 && c <= mc && l <= ml; };
export function faixas(texto) { // [linha, de, até]
  const r = []; for (const p of (texto || '').split(';')) { const [l, cs] = p.split(':'); if (cs) for (const f of cs.split(',')) { const [a, b = a] = f.split('-').map(Number); if (l < 1000 && a <= b && b < 1000) r.push([Number(l), a, b]); } }
  return r;
}
const lidas = new Map();
export function lerCasas(texto) { // não mexa no Set que volta: faça uma cópia
  let s = lidas.get(texto); if (s) return s; s = new Set(); for (const [l, a, b] of faixas(texto)) for (let c = a; c <= b; c++) s.add(chave(c, l));
  if (lidas.size > 11) lidas.clear(); lidas.set(texto, s); return s;
}
export function escreverCasas(set) {
  const linhas = new Map(); for (const k of [...set].sort((a, b) => a - b)) { const l = Math.floor(k / 1000), c = k % 1000, f = linhas.get(l) || linhas.set(l, []).get(l), u = f.at(-1); if (u && u[1] === c - 1) u[1] = c; else f.push([c, c]); }
  return [...linhas].map(([l, f]) => `${l}:${f.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(',')}`).join(';');
}
const casasRecebidas = v => (typeof v === 'string' && v.length <= 300_000 && /^[\d:,;-]*$/.test(v) ? v : '');
// Os quadrados que um token ocupa
export function casasDoToken(m, t) {
  const [a, b] = origem(m), g = m.grade.tam, n = Math.max(1, Math.round(t.tam)), c0 = Math.round((t.x - a) / g - n / 2) + 1, l0 = Math.round((t.y - b) / g - n / 2) + 1, r = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) r.push([c0 + i, l0 + j]); return r;
}
const centro = (m, [c, l]) => { const [x, y] = cantoDe(m, c, l), g = m.grade.tam / 2; return [x + g, y + g]; };

// ---------- andar ----------
// Metros para andar em linha reta: diagonal conta em dobro, e terreno difícil dobra o custo do quadrado
export function custo(m, tam, [x0, y0], [x1, y1]) {
  const dif = lerCasas(m.dificil), g = m.grade.tam, dx = Math.round((x1 - x0) / g), dy = Math.round((y1 - y0) / g), passos = Math.max(Math.abs(dx), Math.abs(dy)), de = casasDoToken(m, { x: x0, y: y0, tam }); let casas = 0, a = [0, 0], dificil = false;
  for (let k = 1; k <= passos; k++) {
    const b = [Math.round(dx * k / passos), Math.round(dy * k / passos)], ruim = dif.size > 0 && de.some(([c, l]) => dif.has(chave(c + b[0], l + b[1])));
    casas += (a[0] !== b[0] && a[1] !== b[1] ? 2 : 1) * (ruim ? 2 : 1); dificil ||= ruim; a = b;
  }
  return { casas, metros: casas * 1.5, dificil };
}

// ---------- paredes e visão ----------
const segmentos = m => (m.paredes || []).filter(w => w.t !== 'porta' || !w.aberta).map(w => [...w.a, ...w.b]);
const lado = (ax, ay, bx, by, x, y) => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
export const temParedeEntre = (m, [x, y], [a, b]) => segmentos(m).some(([ax, ay, bx, by]) => lado(ax, ay, bx, by, x, y) * lado(ax, ay, bx, by, a, b) < 0 && lado(x, y, a, b, ax, ay) * lado(x, y, a, b, bx, by) < 0);
export const distanciaAoSegmento = ([x, y], [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? numero(((x - ax) * dx + (y - ay) * dy) / l, 0, 1) : 0; return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
// O que se enxerga de um ponto: raios até cada ponta de parede; onde batem, formam o contorno
function poligono(ox, oy, R, segs) {
  const todos = [...segs.filter(([ax, ay, bx, by]) => Math.max(ax, bx) >= ox - R && Math.min(ax, bx) <= ox + R && Math.max(ay, by) >= oy - R && Math.min(ay, by) <= oy + R), [ox - R, oy - R, ox + R, oy - R], [ox + R, oy - R, ox + R, oy + R], [ox + R, oy + R, ox - R, oy + R], [ox - R, oy + R, ox - R, oy - R]];
  const angulos = new Set(); for (const [ax, ay, bx, by] of todos) for (const a of [Math.atan2(ay - oy, ax - ox), Math.atan2(by - oy, bx - ox)]) { angulos.add(a - 1e-4); angulos.add(a); angulos.add(a + 1e-4); }
  const r = [], S = Float64Array.from(todos.flatMap(([ax, ay, bx, by]) => [ax - ox, ay - oy, bx - ax, by - ay])); // números soltos: é a conta mais pesada do mapa
  for (const a of [...angulos].sort((x, y) => x - y)) {
    const dx = Math.cos(a), dy = Math.sin(a); let perto = Infinity;
    for (let i = 0; i < S.length; i += 4) { const sx = S[i + 2], sy = S[i + 3], den = dx * sy - dy * sx; if (den < 1e-12 && den > -1e-12) continue; const t = (S[i] * sy - S[i + 1] * sx) / den; if (t < 0 || t >= perto) continue; const u = (S[i] * dy - S[i + 1] * dx) / den; if (u >= -1e-9 && u <= 1 + 1e-9) perto = t; }
    if (perto === Infinity) continue; const p = [ox + dx * perto, oy + dy * perto], n = r.length, b = r[n - 1], c = r[n - 2];
    if (c && Math.abs((b[0] - c[0]) * (p[1] - c[1]) - (b[1] - c[1]) * (p[0] - c[0])) < 1e-3 * Math.hypot(p[0] - c[0], p[1] - c[1]) && (b[0] - c[0]) * (p[0] - b[0]) + (b[1] - c[1]) * (p[1] - b[1]) >= 0) r[n - 1] = p; else r.push(p); // na mesma reta, basta a última ponta
  }
  return r;
}
function dentroDo(poli, x, y) { let d = false; for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) { const a = poli[i], b = poli[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) d = !d; } return d; }
let selo = '', contornos = new Map(); // os contornos valem enquanto as paredes não mudam
const px = (m, metros) => metros / 1.5 * m.grade.tam;
// Junta quem olha, as luzes (fixas e as que os tokens levam) e a escuridão. quem: os tokens que enxergam.
export function verCena(m, quem, tokens = m.tokens, ambiente = m.visao.ambiente) {
  const segs = segmentos(m), s = JSON.stringify(segs); if (s !== selo || contornos.size > 300) { selo = s; contornos = new Map(); }
  const contorno = (x, y, R) => { const k = `${x},${y},${R}`; if (!contornos.has(k)) contornos.set(k, poligono(x, y, R, segs)); return contornos.get(k); }, tudo = Math.hypot(m.larg, m.alt);
  const luz = l => { const f = LUZES[l.luz || l.tipo], r = px(m, f.plena), R = r + px(m, f.penumbra); return { x: l.x, y: l.y, r, R, cone: f.cone ? (l.dir || 0) * Math.PI / 180 : null, poli: contorno(l.x, l.y, R) }; };
  return { ambiente, olhos: quem.map(t => ({ x: t.x, y: t.y, noturna: !!t.noturna, poli: contorno(t.x, t.y, tudo) })), luzes: ambiente === 'dia' ? [] : [...m.luzes, ...tokens.filter(t => t.luz)].map(luz), escuros: m.escuros.map(e => [e.x, e.y, px(m, e.r)]) };
}
export const MEIO_CONE = Math.atan(0.5); // o cone termina com a largura igual ao comprimento
const noCone = (l, x, y) => { if (l.cone == null) return true; const d = Math.abs(Math.atan2(y - l.y, x - l.x) - l.cone) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d) <= MEIO_CONE; };
export const noEscuro = (escuros, x, y) => escuros.some(([a, b, r]) => Math.hypot(x - a, y - b) <= r);
export function comoVe(v, x, y) { // 'claro' | 'penumbra' | 'noturna' | '' (não vê)
  const olhos = v.olhos.filter(o => dentroDo(o.poli, x, y)); if (!olhos.length || noEscuro(v.escuros, x, y)) return ''; if (v.ambiente === 'dia') return 'claro'; let r = v.ambiente === 'penumbra' ? 'penumbra' : olhos.some(o => o.noturna) ? 'noturna' : '';
  for (const l of v.luzes) { const d = Math.hypot(x - l.x, y - l.y); if (d <= l.R && noCone(l, x, y) && dentroDo(l.poli, x, y)) { if (d <= l.r) return 'claro'; r = 'penumbra'; } }
  return r;
}
export const tokenVisto = (m, v, t) => casasDoToken(m, t).some(c => comoVe(v, ...centro(m, c)));
// Os quadrados que se enxergam agora (névoa que some ao explorar e o que o jogador já viu)
export function casasVistas(m, v, alcance = Infinity) {
  const r = new Set(), [mc, ml] = tamanhoEmCasas(m), caixas = v.ambiente === 'escuro' && !v.olhos.some(o => o.noturna) ? v.luzes.map(l => [l.x - l.R, l.y - l.R, l.x + l.R, l.y + l.R]) : v.olhos.map(o => [o.x - alcance, o.y - alcance, o.x + alcance, o.y + alcance]);
  for (const [x0, y0, x1, y1] of caixas) {
    const [c0, l0] = casaEm(m, [Math.max(0, x0), Math.max(0, y0)]), [c1, l1] = casaEm(m, [Math.min(m.larg, x1), Math.min(m.alt, y1)]);
    for (let l = Math.max(0, l0); l <= Math.min(ml, l1); l++) for (let c = Math.max(0, c0); c <= Math.min(mc, c1); c++) { const k = chave(c, l); if (r.has(k)) continue; const [x, y] = centro(m, [c, l]); if (v.olhos.some(o => Math.hypot(x - o.x, y - o.y) <= alcance) && comoVe(v, x, y)) r.add(k); }
  }
  return r;
}
export const naNevoa = (m, t) => m.nevoa.ligada && !casasDoToken(m, t).some(([c, l]) => lerCasas(m.nevoa.casas).has(chave(c, l)));
// A névoa some onde os personagens enxergam. Sem a visão ligada, até o alcance escolhido. Devolve se mudou.
export function explorar(m, tokens) {
  if (!m.nevoa.ligada || !m.nevoa.auto) return false; const s = new Set(lerCasas(m.nevoa.casas)), antes = s.size, on = m.visao.ligada;
  for (const t of tokens) { for (const k of casasVistas(m, verCena(m, [t], tokens, on ? m.visao.ambiente : 'dia'), on ? Infinity : px(m, m.nevoa.raio))) s.add(k); for (const [c, l] of casasDoToken(m, t)) if (dentroDoMapa(m, c, l)) s.add(chave(c, l)); }
  if (s.size === antes) return false; m.nevoa.casas = escreverCasas(s); return true;
}

// ---------- áreas de efeito ----------
// a: origem · b: para onde aponta. O cone tem a largura igual à distância até a origem; o cubo sai de um dos lados.
export function geometria(m, z) {
  const L = px(m, z.metros), [ax, ay] = z.a, l = Math.hypot(z.b[0] - ax, z.b[1] - ay), d = l > 1e-6 ? [(z.b[0] - ax) / l, (z.b[1] - ay) / l] : [1, 0];
  if (z.forma === 'esfera' || z.forma === 'emanacao') return { circulo: [ax, ay, L + (z.forma === 'emanacao' ? z.extra || 0 : 0)] };
  if (z.forma === 'cubo') { const r = Math.abs(d[0]) >= Math.abs(d[1]) ? [Math.sign(d[0]) || 1, 0] : [0, Math.sign(d[1]) || 1], x = ax + r[0] * L / 2 - L / 2, y = ay + r[1] * L / 2 - L / 2; return { pontos: [[x, y], [x + L, y], [x + L, y + L], [x, y + L]] }; }
  const w0 = z.forma === 'cone' ? 0 : px(m, z.larg) / 2, w1 = z.forma === 'cone' ? L / 2 : w0, fx = ax + d[0] * L, fy = ay + d[1] * L;
  return { pontos: [[ax - d[1] * w0, ay + d[0] * w0], [fx - d[1] * w1, fy + d[0] * w1], [fx + d[1] * w1, fy - d[0] * w1], [ax + d[1] * w0, ay - d[0] * w0]] };
}
// Um token é atingido se o centro de algum quadrado dele está na área (com uma folga para a borda)
// Com a visão ligada, parede e porta fechada protegem: o livro pede linha de efeito desde a origem (p. 120)
const naForma = (g, f, x, y) => (g.circulo ? Math.hypot(x - g.circulo[0], y - g.circulo[1]) <= g.circulo[2] + f : dentroDo(g.pontos, x, y) || g.pontos.some((p, i) => distanciaAoSegmento([x, y], p, g.pontos[(i + 1) % g.pontos.length]) <= f));
export function atingidos(m, z, tokens) {
  const g = geometria(m, z), dentro = (x, y) => naForma(g, m.grade.tam * 0.02, x, y) && !(m.visao?.ligada && temParedeEntre(m, z.a, [x, y]));
  return tokens.filter(t => t.id !== z.de && (t.tam <= 1 ? dentro(t.x, t.y) : casasDoToken(m, t).some(c => dentro(...centro(m, c)))));
}
// O que um jogador vê, contando a névoa e a visão dele (cena nula = visão desligada)
export const pontoVisto = (m, cena, p) => (!m.nevoa.ligada || lerCasas(m.nevoa.casas).has(chave(...casaEm(m, p)))) && (!cena || !!comoVe(cena, ...p));
export function areaVista(m, cena, z) {
  if (!cena && !m.nevoa.ligada) return true; const g = geometria(m, z), passo = m.grade.tam / 2, xs = g.circulo ? [g.circulo[0] - g.circulo[2], g.circulo[0] + g.circulo[2]] : g.pontos.map(p => p[0]), ys = g.circulo ? [g.circulo[1] - g.circulo[2], g.circulo[1] + g.circulo[2]] : g.pontos.map(p => p[1]);
  for (let x = Math.max(0, Math.min(...xs)) + passo / 2; x < Math.min(m.larg, Math.max(...xs)); x += passo) for (let y = Math.max(0, Math.min(...ys)) + passo / 2; y < Math.min(m.alt, Math.max(...ys)); y += passo) if (naForma(g, 0, x, y) && pontoVisto(m, cena, [x, y]) && !(cena && temParedeEntre(m, z.a, [x, y]))) return true;
  return false;
}

// ---------- o que entra no material da campanha e o que chega da mesa ----------
const ponto = p => (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [dec(numero(p[0], -40000, 40000)), dec(numero(p[1], -40000, 40000))] : null), id = v => txt(v, 60) || uid(), dono = x => ({ dono: txt(x?.dono, 60), ...(x?.meu === true ? { meu: true } : {}) });
export function desenhoRecebido(d) { const p = lista(d?.p, 4000).filter(Number.isFinite).map(n => dec(numero(n, -40000, 40000))); return p.length < 2 || p.length % 2 ? null : { id: id(d.id), ...dono(d), cor: cor(d.cor, '#e0b04a'), esp: numero(d.esp, 0.5, 2000, 8), p }; }
export function moldeRecebido(z) {
  const a = ponto(z?.a), f = Object.hasOwn(FORMAS, z?.forma) && FORMAS[z.forma]; if (!a || !f) return null;
  return { id: id(z.id), ...dono(z), cor: cor(z.cor, '#e0b04a'), forma: z.forma, a, b: ponto(z.b) || a, metros: numero(z.metros, 1.5, 300, f.metros), larg: numero(z.larg, 1.5, 30, 1.5), nome: txt(z.nome, 60), de: txt(z.de, 60), extra: numero(z.extra, 0, 20000) };
}
export function cenaRecebida(m) {
  let sobra = LIMITES.pontos; const limpa = (v, max, f) => lista(v, max).map(f).filter(Boolean), luzOk = t => (Object.hasOwn(LUZES, t) ? t : 'tocha'), P = x => ponto([x?.x, x?.y]);
  return {
    fundo: cor(m?.fundo, '#2b2521'), dificil: casasRecebidas(m?.dificil), inicio: ponto(m?.inicio),
    nevoa: { ligada: m?.nevoa?.ligada === true, auto: m?.nevoa?.auto === true, raio: numero(m?.nevoa?.raio, 1.5, 90, 12), casas: casasRecebidas(m?.nevoa?.casas) },
    visao: { ligada: m?.visao?.ligada === true, ambiente: Object.hasOwn(AMBIENTES, m?.visao?.ambiente) ? m.visao.ambiente : 'escuro' },
    paredes: limpa(m?.paredes, LIMITES.paredes, w => { const a = ponto(w?.a), b = ponto(w?.b); return a && b && { id: id(w.id), a, b, ...(w.t === 'porta' ? { t: 'porta', aberta: w.aberta === true, trancada: w.trancada === true, secreta: w.secreta === true } : { t: 'parede', ...(w.g ? { g: txt(w.g, 60) } : {}) }) }; }),
    luzes: limpa(m?.luzes, LIMITES.luzes, l => { const p = P(l); return p && { id: id(l.id), x: p[0], y: p[1], tipo: luzOk(l.tipo), dir: numero(l.dir, -360, 360) }; }),
    escuros: limpa(m?.escuros, LIMITES.escuros, e => { const p = P(e); return p && { id: id(e.id), x: p[0], y: p[1], r: numero(e.r, 1.5, 90, 6) }; }),
    desenhos: limpa(m?.desenhos, LIMITES.desenhos, d => { const r = desenhoRecebido(d); return r && (sobra -= r.p.length) >= 0 ? r : null; }),
    moldes: limpa(m?.moldes, LIMITES.moldes, moldeRecebido),
    soltas: limpa(m?.soltas, LIMITES.soltas, s => { const p = P(s); return p && { id: id(s.id), nome: txt(s.nome, 60) || 'Imagem', img: txt(s.img, 80), x: p[0], y: p[1], larg: numero(s.larg, 4, 40000, 200), prop: numero(s.prop, 0.02, 50, 1), rot: [90, 180, 270].includes(s.rot) ? s.rot : 0, camada: s.camada === 'fundo' ? 'fundo' : 'objeto', oculto: s.oculto === true, travado: s.travado === true }; }),
  };
}
export const luzDoToken = t => ({ luz: Object.hasOwn(LUZES, t?.luz) ? t.luz : '', dir: numero(t?.dir, -360, 360), noturna: t?.noturna === true });
export const imagensDoMapa = m => [m?.img, ...lista(m?.soltas, 100).map(s => s?.img)].filter(v => typeof v === 'string' && v);
// A grade ou a imagem mudou: pinta de novo os quadrados que ficaram em cima do que já estava pintado. kx, ky: quanto a imagem cresceu
export function repintar(m, gradeVelha, texto, kx = 1, ky = 1) {
  if (!texto) return ''; const era = lerCasas(texto), velho = { grade: gradeVelha }, [mc, ml] = tamanhoEmCasas(m), s = new Set();
  for (let l = 0; l <= ml; l++) for (let c = 0; c <= mc; c++) { const [x, y] = centro(m, [c, l]), q = m.grade.tam / 4; if ([[-q, -q], [q, -q], [-q, q], [q, q]].filter(([i, j]) => era.has(chave(...casaEm(velho, [(x + i) / kx, (y + j) / ky])))).length > 1) s.add(chave(c, l)); } // metade do quadrado pintada já conta
  return escreverCasas(s);
}
// O mapa encolheu: corta as paredes na borda e tira o que ficou todo de fora. Devolve quantas coisas saíram.
export function recortarCena(m) {
  const conta = () => m.paredes.length + m.luzes.length + m.escuros.length + m.moldes.length + m.desenhos.length, antes = conta(), dentro = ([x, y]) => x >= 0 && y >= 0 && x <= m.larg && y <= m.alt;
  const cortar = (a, b) => { let t0 = 0, t1 = 1; for (const [de, anda, max] of [[a[0], b[0] - a[0], m.larg], [a[1], b[1] - a[1], m.alt]]) { if (!anda) { if (de < 0 || de > max) return null; continue; } const [p, q] = [-de / anda, (max - de) / anda].sort((x, y) => x - y); t0 = Math.max(t0, p); t1 = Math.min(t1, q); } return t0 < t1 ? [t0, t1].map(t => [dec(a[0] + (b[0] - a[0]) * t), dec(a[1] + (b[1] - a[1]) * t)]) : null; };
  m.paredes = m.paredes.flatMap(w => { const c = cortar(w.a, w.b); return c ? [{ ...w, a: c[0], b: c[1] }] : []; }); m.luzes = m.luzes.filter(l => dentro([l.x, l.y])); m.escuros = m.escuros.filter(e => dentro([e.x, e.y])); m.moldes = m.moldes.filter(z => dentro(z.a));
  m.desenhos = m.desenhos.filter(d => d.p.some((x, i) => i % 2 === 0 && dentro([x, d.p[i + 1]]))); for (const s of m.soltas) { s.x = numero(s.x, 0, m.larg); s.y = numero(s.y, 0, m.alt); } if (m.inicio && !dentro(m.inicio)) m.inicio = null;
  return antes - conta();
}
// Trocou a imagem do mapa por outra de tamanho diferente: tudo fica no mesmo lugar proporcional
export function escalarCena(m, kx, ky) {
  const e = p => { p[0] *= kx; p[1] *= ky; }; for (const o of [...m.luzes, ...m.escuros, ...m.soltas]) { o.x *= kx; o.y *= ky; } for (const w of m.paredes) { e(w.a); e(w.b); } for (const z of m.moldes) { e(z.a); e(z.b); z.extra *= kx; }
  for (const s of m.soltas) s.larg *= kx; for (const d of m.desenhos) { d.esp *= kx; d.p = d.p.map((n, i) => dec(n * (i % 2 ? ky : kx))); } if (m.inicio) e(m.inicio);
}
