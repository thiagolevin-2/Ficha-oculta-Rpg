// compartilhar.js — a ficha inteira dentro de um link (#/ver/…), só para leitura, e o QR code dela.
// O que vem depois do # não é enviado a servidor nenhum: quem tem o link tem a ficha.
import { normalizar } from './regras.js?v=0.63';
import { esc, uid } from './util.js?v=0.63';
import { abrirModal, fecharModal } from './rolagem.js?v=0.63';
import { gerarQR, svgQR } from './qr.js?v=0.63';

export const LIMITE_LINK = 12000; // acima disso, aplicativos de mensagem começam a cortar o link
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
let atual = null; // { ficha, link, partes }
const pronto = 'CompressionStream' in globalThis;
async function preencher() {
  const caixa = document.getElementById('compartilhar'); if (!caixa || !atual) return;
  const meu = atual, bytes = await compactar(meu.ficha, document.getElementById('comp-textos')?.checked !== false);
  if (atual !== meu || !document.contains(caixa)) return;
  const link = linkDe(bytes), cabe = link.length <= LIMITE_LINK; Object.assign(meu, { link, partes: partesDoQR(bytes) });
  caixa.innerHTML = cabe ? `<label class="campo"><span>Link da ficha</span><input id="comp-link" readonly value="${esc(link)}"></label>
      <div class="linha"><button class="btn sangue" data-acao="comp-copiar">Copiar link</button>${navigator.share ? '<button class="btn" data-acao="comp-enviar">Enviar…</button>' : ''}<button class="btn" data-acao="comp-qr">QR code</button></div>
      ${link.length > 2000 ? `<p class="apagado">O link tem ${link.length.toLocaleString('pt-BR')} letras. O Discord aceita 2.000 por mensagem: lá, mande o arquivo.</p>` : ''}<div id="comp-qr"></div>`
    : '<p class="aviso-ocr">Esta ficha é grande demais para um link: ele chegaria cortado. Mande o arquivo, que leva tudo, até as imagens. Quem recebe usa Importar, na tela Agentes.</p>';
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
    'comp-copiar': async () => {
      try { await navigator.clipboard.writeText(atual.link); ctx.avisar('Link copiado.'); }
      catch { const i = document.getElementById('comp-link'); i?.focus(); i?.select(); ctx.avisar('Não consegui copiar sozinho. O link está selecionado: copie você.', true); }
    },
    'comp-enviar': async () => { try { await navigator.share({ title: atual.ficha.nome || 'Agente', url: atual.link }); } catch (e) { if (e.name !== 'AbortError') ctx.avisar('Não consegui abrir o envio. Use Copiar link.', true); } },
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
