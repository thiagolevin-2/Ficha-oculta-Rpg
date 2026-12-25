// compartilhar.js — a ficha inteira dentro de um link (#/ver/…), só para leitura, e o QR code dela.
// O que vem depois do # não é enviado a servidor nenhum: quem tem o link tem a ficha.
// Exceção: o link curto. Só quando a pessoa clica em Copiar ou Enviar, o link completo (a ficha) vai para o is.gd.
import { normalizar } from './regras.js?v=0.84.2';
import { esc, uid } from './util.js?v=0.84.2';
import { abrirModal, fecharModal } from './rolagem.js?v=0.84.2';

// ═══════════ qr ═══════════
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

// ═══════════ compartilhar ═══════════
export const LIMITE_LINK = 12000; // acima disso, aplicativos de mensagem começam a cortar o link
const LIMITE_CURTO = 4900; // o is.gd recusa endereços com mais de 5.000 letras
const LIMITE_ABERTA = 3_000_000; // ficha descompactada: barra link malicioso que "incha" ao abrir
const LISTAS = ['rituais', 'armas', 'protecoes', 'itens', 'poderes', 'macros'];
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- Montar ----------
// Fora do link: imagens (peso), mesas em que entrou, registro de gastos e, se a pessoa quiser, os textos pessoais
export const TEXTOS_PESSOAIS = ['notas', 'historia', 'jogador'];
export function fichaParaLink(ficha, comTextos = true) {
  const f = JSON.parse(JSON.stringify(ficha, (k, v) => (typeof v === 'string' && v.startsWith('data:image/') ? '' : v)));
  Object.assign(f, { permissoesMesa: {}, gastosPE: [] }); if (!comTextos) for (const k of TEXTOS_PESSOAIS) f[k] = '';
  return normalizar(f);
}
// Só o que é diferente de uma ficha em branco: quem abre completa o resto ao normalizar
export function enxugar(f) {
  const vazia = normalizar({ modo: f.modo, classe: f.classe }), p = {};
  for (const k in f) if (['modo', 'classe'].includes(k) || !igual(f[k], vazia[k])) p[k] = f[k];
  for (const l of LISTAS) if (p[l]) p[l] = p[l].map(x => {
    const minimo = { uid: x.uid, nome: x.nome, ...(x.id ? { id: x.id } : {}), ...(x.proprio ? { proprio: true } : {}) }, base = normalizar({ modo: f.modo, classe: f.classe, [l]: [minimo] })[l][0];
    return base ? Object.fromEntries(Object.entries(x).filter(([k, v]) => k in minimo || !igual(v, base[k]))) : x;
  });
  return igual(normalizar(p), f) ? p : f;
}
// Cada peça da ficha tem um código de 36 letras: no link vira um número, e quem abre ganha códigos novos.
// O "hb" fica: é ele que liga ao Livro de homebrews de quem já tem o mesmo homebrew.
function encurtar(texto) { const vistos = new Map(); return texto.replaceAll('\x7f', '').replace(/"hb":"[^"]*"|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, c => { if (c[0] === '"') return c; if (!vistos.has(c)) vistos.set(c, vistos.size.toString(36)); return `\x7f${vistos.get(c)}\x7f`; }); }
function alongar(texto) { const novos = new Map(); return texto.replace(/\x7f(\w+)\x7f/g, (_, n) => { if (!novos.has(n)) novos.set(n, uid()); return novos.get(n); }); } // eslint-disable-line no-control-regex

async function passar(bytes, fluxo, limite = Infinity) {
  const leitor = new Blob([bytes]).stream().pipeThrough(fluxo).getReader(), partes = []; let total = 0;
  for (;;) { const { done, value } = await leitor.read(); if (done) break; total += value.length; if (total > limite) { leitor.cancel().catch(() => {}); throw new Error('grande'); } partes.push(value); }
  return new Uint8Array(await new Blob(partes).arrayBuffer());
}
export async function compactar(ficha, comTextos) { const f = enxugar(fichaParaLink(ficha, comTextos)); delete f.id; delete f.criadoEm; return passar(new TextEncoder().encode(encurtar(JSON.stringify(f))), new CompressionStream('deflate-raw')); }

// No link, letras (base64url). No QR, só algarismos: ocupam bem menos espaço no desenho. 7 bytes = 17 algarismos.
const emLetras = b => btoa(Array.from(b, x => String.fromCharCode(x)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const DIGITOS = [0, 3, 5, 8, 10, 13, 15, 17];
const emAlgarismos = b => { let s = ''; for (let i = 0; i < b.length; i += 7) { const p = b.subarray(i, i + 7); s += p.reduce((n, x) => n * 256n + BigInt(x), 0n).toString().padStart(DIGITOS[p.length], '0'); } return s; };
const deLetras = s => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
function deAlgarismos(s) {
  const b = [];
  for (let i = 0; i < s.length; i += 17) { const p = s.slice(i, i + 17), n = DIGITOS.indexOf(p.length); if (n < 1) throw new Error('cortado'); let v = BigInt(p); const l = []; for (let k = 0; k < n; k++) { l.unshift(Number(v & 255n)); v >>= 8n; } if (v) throw new Error('estragado'); b.push(...l); }
  return Uint8Array.from(b);
}
const endereco = () => location.href.split(/[?#]/)[0].replace(/index\.html$/, '');
export const linkDe = bytes => `${endereco()}#/ver/z${emLetras(bytes)}`;
export const partesDoQR = bytes => [{ texto: `${endereco()}#/ver/n` }, { digitos: emAlgarismos(bytes) }];

// Link completo → "https://is.gd/xxxxxx". Dá erro se o encurtador estiver fora do ar, demorar ou recusar.
export async function encurtarLink(link) {
  const r = await fetch(`https://is.gd/create.php?format=json&url=${encodeURIComponent(link)}`, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6000) });
  const { shorturl } = await r.json(); if (!/^https:\/\/is\.gd\/\w+$/.test(shorturl || '')) throw new Error('encurtador');
  return shorturl;
}

// ---------- Abrir ----------
// Devolve a ficha já conferida (normalizar limpa tudo, como num arquivo importado) ou dá erro
export async function abrirLink(dados) {
  const s = String(dados || '').trim(), bytes = /^z[\w-]+$/.test(s) ? deLetras(s.slice(1)) : /^n\d+$/.test(s) ? deAlgarismos(s.slice(1)) : null;
  if (!bytes) throw new Error('formato');
  const j = JSON.parse(alongar(new TextDecoder().decode(await passar(bytes, new DecompressionStream('deflate-raw'), LIMITE_ABERTA))));
  if (!j || typeof j !== 'object' || Array.isArray(j) || !j.classe) throw new Error('formato');
  delete j.id; delete j.permissoesMesa;
  return normalizar(j);
}

// ---------- Janela ----------
let atual = null; // { ficha, link, partes, curto }  curto: promessa do link curto, criada no primeiro clique
const pronto = 'CompressionStream' in globalThis;
async function preencher() {
  const caixa = document.getElementById('compartilhar'); if (!caixa || !atual) return;
  const meu = atual, bytes = await compactar(meu.ficha, document.getElementById('comp-textos')?.checked !== false);
  if (atual !== meu || !document.contains(caixa)) return;
  const link = linkDe(bytes), cabe = link.length <= LIMITE_LINK; Object.assign(meu, { link, partes: partesDoQR(bytes), curto: null });
  const curto = link.length <= LIMITE_CURTO;
  caixa.innerHTML = cabe ? `<div class="linha" style="flex-wrap:wrap;margin:10px 0">${botoes(!curto)}${curto ? '<button class="btn fantasma" data-acao="comp-copiar" data-completo="1">Copiar link completo</button>' : ''}<button class="btn" data-acao="comp-qr">QR code</button></div>
      <p class="apagado">${curto ? 'O link curto é feito pelo is.gd, um site gratuito: a ficha passa por ele, e quem tiver o link consegue abri-la. O link completo não passa por ninguém.' : 'Esta ficha é grande demais para o link curto. O completo funciona igual.'}</p><div id="comp-saida" aria-live="polite"></div><div id="comp-qr"></div>`
    : '<p class="aviso-ocr">Esta ficha é grande demais para um link: ele chegaria cortado. Mande o arquivo, que leva tudo, até as imagens. Quem recebe usa Importar, na tela Agentes.</p>';
}
const botoes = completo => { const c = completo ? ' data-completo="1"' : '', n = completo ? ' completo' : ''; return `<button class="btn sangue" data-acao="comp-copiar"${c}>Copiar link${n}</button>${navigator.share ? `<button class="btn" data-acao="comp-enviar"${c}>Enviar${n}…</button>` : ''}`; };
function mostrarLink(link) {
  const s = document.getElementById('comp-saida'); if (!s) return;
  s.innerHTML = `<label class="campo"><span>${link === atual.link ? 'Link completo' : 'Link curto'}</span><input id="comp-link" readonly value="${esc(link)}"></label>
    ${link.length > 2000 ? `<p class="apagado">O link tem ${link.length.toLocaleString('pt-BR')} letras. O Discord aceita 2.000 por mensagem: lá, mande o arquivo.</p>` : ''}`;
}
// Promessa do link pedido. Se o curto falhar, explica e oferece o completo; o próximo clique tenta o curto de novo.
function linkPedido(el) {
  const meu = atual; if (el.dataset.completo) return Promise.resolve(meu.link);
  return meu.curto ||= encurtarLink(meu.link).catch(e => {
    const s = document.getElementById('comp-saida'); meu.curto = null;
    if (atual === meu && s) s.innerHTML = `<p class="aviso-ocr">Não consegui fazer o link curto: o is.gd não respondeu ou recusou. O link completo funciona sem ele.</p><div class="linha" style="flex-wrap:wrap;margin:10px 0">${botoes(true)}</div>`;
    throw e;
  });
}
// A cópia começa dentro do clique e espera o link: o Safari recusa copiar depois
async function copiar(promessa) {
  if (globalThis.ClipboardItem && navigator.clipboard?.write) await navigator.clipboard.write([new globalThis.ClipboardItem({ 'text/plain': promessa.then(l => new Blob([l], { type: 'text/plain' })) })]);
  else await navigator.clipboard.writeText(await promessa);
}
export const checksCompartilhar = { 'comp-textos': () => preencher() };
export function acoesCompartilhar(ctx) {
  return {
    'compartilhar': () => {
      const f = ctx.fichaAtual(); if (!f) return; atual = { ficha: f };
      abrirModal('Compartilhar ficha', `<p style="margin-top:0">Quem abrir o link vê a ficha de <b>${esc(f.nome || 'Agente')}</b> como ela está agora, só para leitura, e pode guardar uma cópia. As imagens não vão, e o que você mudar depois não aparece para quem já recebeu.</p>
        ${pronto ? `<label class="check"><input type="checkbox" id="comp-textos" data-acao-check="comp-textos" checked> <span>Levar também anotações, história e nome do jogador</span></label><div id="compartilhar"><p class="apagado">Montando o link…</p></div>`
          : '<p class="aviso-ocr">Este navegador é antigo e não consegue montar o link. Mande o arquivo.</p>'}`,
      '<button class="btn fantasma" data-acao="fechar-modal">Fechar</button><button class="btn" data-acao="exportar-ficha">Baixar arquivo</button>');
      if (pronto) return preencher();
    },
    'comp-copiar': async el => {
      const promessa = linkPedido(el); let copiou = true, link;
      try { await copiar(promessa); } catch { copiou = false; }
      try { link = await promessa; } catch { return; } // linkPedido já explicou
      mostrarLink(link); if (copiou) return ctx.avisar(link === atual.link ? 'Link completo copiado.' : 'Link curto copiado.');
      const i = document.getElementById('comp-link'); i?.focus(); i?.select(); ctx.avisar('Não consegui copiar sozinho. O link está selecionado: copie você.', true);
    },
    'comp-enviar': async el => {
      let link; try { link = await linkPedido(el); } catch { return; }
      try { await navigator.share({ title: atual.ficha.nome || 'Agente', url: link }); } catch (e) { if (e.name !== 'AbortError') { mostrarLink(link); ctx.avisar('Não consegui abrir o envio. Copie o link.', true); } }
    },
    'comp-qr': () => {
      const caixa = document.getElementById('comp-qr'), grade = gerarQR(atual.partes); if (!caixa) return;
      caixa.innerHTML = grade ? `${svgQR(grade, 'QR code com o link da ficha')}<p class="apagado">Aponte a câmera do outro aparelho. Se ela não ler, aumente o brilho da tela ou chegue mais perto.</p>`
        : '<p class="aviso-ocr">Esta ficha não cabe num QR code. Desmarque as anotações acima, ou use o link.</p>';
      (caixa.querySelector('.qr') || caixa).scrollIntoView({ block: 'center' });
    },
    'ver-adicionar': () => {
      const v = ctx.estado.vista; if (!v?.ficha) return;
      const nova = normalizar({ ...JSON.parse(JSON.stringify(v.ficha)), id: uid() });
      if (!ctx.adicionarFicha(nova)) return;
      fecharModal(); ctx.avisar(`${nova.nome || 'Agente'} foi para os seus agentes.`); location.hash = `#/agente/${nova.id}`;
    },
  };
}
