// qr.js — desenha um QR code (modelo 2, correção L, a que mais cabe) sem depender de site nenhum.
// Segue a norma ISO/IEC 18004. Partes: { digitos: '123' } usa o modo numérico (cabe mais) e { texto: 'abc' } o de bytes.
const CORRECAO = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]; // bytes de correção por bloco, versões 1–40
const BLOCOS = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
export const VERSAO_MAXIMA = 30; // acima disso os quadradinhos ficam pequenos demais para a câmera

const alinhamentos = v => { if (v === 1) return []; const n = Math.floor(v / 7) + 2, passo = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2, l = [6]; for (let p = v * 4 + 10; l.length < n; p -= passo) l.splice(1, 0, p); return l; };
const bytesTotais = v => { let r = (16 * v + 128) * v + 64; if (v > 1) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v > 6) r -= 36; } return r >> 3; };
const bytesDeDados = v => bytesTotais(v) - CORRECAO[v - 1] * BLOCOS[v - 1];

// Reed-Solomon no corpo GF(256), polinômio 0x11D
const vezes = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
function divisor(grau) { const r = Array(grau).fill(0); r[grau - 1] = 1; let raiz = 1; for (let i = 0; i < grau; i++) { for (let j = 0; j < grau; j++) { r[j] = vezes(r[j], raiz); if (j + 1 < grau) r[j] ^= r[j + 1]; } raiz = vezes(raiz, 2); } return r; }
function resto(dados, div) { const r = div.map(() => 0); for (const b of dados) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= vezes(c, f); }); } return r; }

function escreverBits(partes, v) {
  const bits = [], por = (n, t) => { for (let i = t - 1; i >= 0; i--) bits.push((n >>> i) & 1); }, faixa = v < 10 ? 0 : v < 27 ? 1 : 2;
  for (const p of partes) {
    if (p.digitos != null) { por(1, 4); por(p.digitos.length, [10, 12, 14][faixa]); for (let i = 0; i < p.digitos.length; i += 3) { const s = p.digitos.slice(i, i + 3); por(Number(s), s.length * 3 + 1); } }
    else { const b = new TextEncoder().encode(p.texto); por(4, 4); por(b.length, faixa ? 16 : 8); for (const x of b) por(x, 8); }
  }
  return bits;
}
function comCorrecao(dados, v) {
  const n = BLOCOS[v - 1], ec = CORRECAO[v - 1], total = bytesTotais(v), curtos = n - (total % n), tam = Math.floor(total / n), div = divisor(ec), blocos = [];
  for (let i = 0, k = 0; i < n; i++) { const d = dados.slice(k, k + tam - ec + (i < curtos ? 0 : 1)); k += d.length; const c = resto(d, div); if (i < curtos) d.push(null); blocos.push([...d, ...c]); }
  return blocos[0].flatMap((_, i) => blocos.map(b => b[i])).filter(x => x !== null);
}
const MASCARAS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];

function desenhar(bytes, v, mascara) {
  const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(false)), fixo = Array.from({ length: n }, () => Array(n).fill(false));
  const por = (x, y, preto) => { if (x < 0 || y < 0 || x >= n || y >= n) return; m[y][x] = !!preto; fixo[y][x] = true; };
  for (let i = 0; i < n; i++) { por(6, i, i % 2 === 0); por(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); por(cx + x, cy + y, d !== 2 && d !== 4); }
  const al = alinhamentos(v), u = al.length - 1;
  al.forEach((cx, i) => al.forEach((cy, j) => { if ((!i && !j) || (!i && j === u) || (i === u && !j)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) por(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
  // formato: correção L (01) e a máscara
  let r = 8 | mascara; const base = r; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  const f = ((base << 10) | r) ^ 0x5412, bit = i => (f >>> i) & 1;
  for (let i = 0; i <= 5; i++) por(8, i, bit(i));
  por(8, 7, bit(6)); por(8, 8, bit(7)); por(7, 8, bit(8));
  for (let i = 9; i < 15; i++) por(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) por(n - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) por(8, n - 15 + i, bit(i));
  por(8, n - 8, true);
  if (v >= 7) { let q = v; for (let i = 0; i < 12; i++) q = (q << 1) ^ ((q >>> 11) * 0x1f25); const b = (v << 12) | q; for (let i = 0; i < 18; i++) { const c = (b >>> i) & 1, x = n - 11 + (i % 3), y = Math.floor(i / 3); por(x, y, c); por(y, x, c); } }
  // dados em zigue-zague, de baixo para cima
  let k = 0;
  for (let dir = n - 1; dir >= 1; dir -= 2) { if (dir === 6) dir = 5; for (let t = 0; t < n; t++) for (let j = 0; j < 2; j++) { const x = dir - j, y = ((dir + 1) & 2) === 0 ? n - 1 - t : t; if (fixo[y][x]) continue; const b = k < bytes.length * 8 ? (bytes[k >> 3] >>> (7 - (k & 7))) & 1 : 0; k++; m[y][x] = !!b !== (MASCARAS[mascara](x, y) === 0); } }
  return m;
}
// Quanto menor, mais fácil de ler: sequências longas, blocos 2×2, falsos cantos e desequilíbrio entre preto e branco
function nota(m) {
  const n = m.length; let p = 0, pretos = 0;
  for (const linhas of [m, m[0].map((_, x) => m.map(l => l[x]))]) for (const l of linhas) {
    const s = l.map(c => (c ? '1' : '0')).join('');
    for (const [g] of s.matchAll(/0{5,}|1{5,}/g)) p += g.length - 2;
    p += 40 * ([...s.matchAll(/(?=00001011101)/g)].length + [...s.matchAll(/(?=10111010000)/g)].length);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (m[y][x]) pretos++; if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3; }
  return p + 10 * Math.max(0, Math.ceil(Math.abs(pretos * 20 - n * n * 10) / (n * n)) - 1);
}

// Devolve a grade (linhas de true = preto), ou null se não couber
export function gerarQR(partes, maxima = VERSAO_MAXIMA) {
  for (let v = 1; v <= maxima; v++) {
    const bits = escreverBits(partes, v), cabe = bytesDeDados(v) * 8; if (bits.length > cabe) continue;
    for (let i = 0; i < 4 && bits.length < cabe; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const dados = []; for (let i = 0; i < bits.length; i += 8) dados.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let e = 0xec; dados.length < cabe / 8; e ^= 0xec ^ 0x11) dados.push(e);
    const bytes = comCorrecao(dados, v);
    return MASCARAS.map((_, i) => desenhar(bytes, v, i)).map(m => [nota(m), m]).sort((a, b) => a[0] - b[0])[0][1];
  }
  return null;
}
export function svgQR(grade, rotulo) {
  const n = grade.length + 8, d = grade.flatMap((l, y) => l.map((c, x) => (c ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" role="img" aria-label="${rotulo}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${d}"/></svg>`;
}
