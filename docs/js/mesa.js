// mesa.js — mesa online com PeerJS. O mestre é o centro: ele abre a mesa, recebe um código (OCULTA-7K3Q)
// e os jogadores se conectam ao navegador dele com esse código. O servidor público do PeerJS só apresenta os
// navegadores; depois disso os dados vão direto entre eles.
//
// Mensagens (campo t):
//   jogador → mestre:  ficha {resumo} · rolagem {item} · homebrew {homebrew} (o mestre decide se entra no livro dele)
//   mestre → jogador:  boasvindas {iniciativa, feed, mostrados} · iniciativa {iniciativa} · rolagem {item} · cmd {acao, valor, tipo, condicao}
//                      mostrar {item: nome, descricao, imagem, homebrew (se o mestre marcar)} (o botão "Mostrar aos jogadores": sem números da ficha)
//                      livro {homebrews} (o Livro de homebrews, só se o mestre compartilhar)
//                      grupo {grupo: resumo dos outros agentes, só se o mestre ligar}
//                      na iniciativa, a linha de quem recebe leva voce: true (aviso de "Sua vez")
//   mapa:              mapa {mapa | null: sem o nome do mapa e sem os tokens escondidos} · mapa-fotos {fotos} · mapa-img {img, dados} · mapa-mover {id, x, y}
//                      mapa-partes {id, partes: só o que mudou no mapa} · mapa-antes {imgs: imagens para já deixar prontas} · mapa-aviso {texto}
//                      jogador → mestre: foto {imagem: miniatura para o token} · quero-mapa {img} · mapa-mover {id, x, y, fim} (só o próprio token)
//                      mapa-acao {acao: porta | desenho | apagar-desenho | area | apagar-area | entrar | token} (o mestre confere cada uma)
//                      dos dois lados: mapa-sinal {k: ping | laser | regua, p, q} (o mestre repassa com o nome e a cor de quem mandou)
//   fim                mestre → jogador: o mestre tirou o jogador da mesa
//   comandos (cmd):    dano (tipo 'pv' | 'mental') · cura (recurso 'pv' | 'pe' | 'san' | 'pd') · condicoes {lista} · recursos {recursos}
//                      propria {homebrew, tirar} (condição de homebrew) · item {lista, item | homebrew, qtd} (entrega no inventário)

import { normalizarHomebrew } from './homebrew.js?v=0.84.2';
import { avisar, inteiro, numero, uid } from './util.js?v=0.84.2';
import { cenaRecebida, imagensDoMapa, luzDoToken } from './cenario.js?v=0.84.2';

const PEERJS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIXO = 'fichaoculta-mesa-';
const CHAVE_MESTRE = 'fichaoculta-mesa-mestre';   // código da mesa do mestre (o link continua valendo ao recarregar)
const CHAVE_JOGADOR = 'fichaoculta-mesa-jogador'; // { codigo, fichaId } para voltar sozinho à mesa

export const mesa = {
  papel: null,          // 'mestre' | 'jogador' | null
  codigo: '', status: 'desligada', erro: '',
  fichaId: '',          // jogador: ficha usada na mesa
  jogadores: {},        // mestre: peerId → resumo da ficha + online
  feed: [],             // rolagens da mesa (mais nova primeiro)
  iniciativa: null,     // { rodada, ativo, vez, ordem: [{ nome, tipo }] }
  escondido: false,     // mestre: rolar escondido (fora do feed dos jogadores)
  exibir: { vida: false, grupo: false }, // mestre: o que os jogadores veem além dos nomes
  grupo: [],            // jogador: resumo dos outros agentes, se o mestre liberar
  mostrados: [],        // o que o mestre mostrou aos jogadores (mais novo primeiro)
  livro: [],            // jogador: os homebrews que o mestre compartilhou
  mapa: null,           // jogador: o mapa que o mestre mostrou
  mapaFotos: {},        // jogador: fotos dos tokens
  mapaImgs: {},         // jogador: imagens de mapa já recebidas
  bloqueados: {},       // mestre: quem foi tirado da mesa (id da ficha → nome), até ela fechar
  recebidos: [],        // mestre: homebrews enviados pelos jogadores, à espera da decisão { id, quem, homebrew }
};
// O mapa da campanha aberta (mapa.js): o que cada jogador pode ver, a imagem e quem mexeu
let mapas = { para: () => null, imagem: async () => '', doJogador: () => {}, acao: () => {}, sinal: () => {}, doMestre: () => {} }, cru = null; // cru: o mapa como chegou, para juntar as partes
export const ligarMapaNaMesa = m => { mapas = m; };
const mandado = new WeakMap(); // conexão → { partes do último mapa, tokens que ela vê, fotos e imagens que já foram }
let peer = null, conn = null, tentativa = null;
const conns = new Map();
let aoMudar = () => {}, aoComando = () => {}, aoMostrar = () => {}, aoReceber = () => {};
let aoSerSuaVez = () => {}, aoVoltar = () => {};
// O código fixo é da campanha aberta. A mesa também conta a ela quem entrou e o que rolou.
let campanha = { codigo: () => '', guardar: () => {}, ficha: () => {}, rolagem: () => {} }, presa = 0;
export const ligarMesaACampanha = c => { campanha = c; };
export const quandoSuaVez = fn => { aoSerSuaVez = fn; };
export const quandoJogadorVoltar = fn => { aoVoltar = fn; };
export const ehSuaVez = (i = mesa.iniciativa) => !!(mesa.papel === 'jogador' && i?.ativo && i.ordem[i.vez]?.voce);
export const quandoReceberHomebrew = fn => { aoReceber = fn; };
export const quandoMostrar = fn => { aoMostrar = fn; };
export const quandoMesaMudar = fn => { aoMudar = fn; };
export const quandoComando = fn => { aoComando = fn; };
const mudou = () => { try { aoMudar(); } catch (e) { console.error(e); } };
const CHAVE_RECEBIDOS = 'fichaoculta-recebidos';   // homebrews dos jogadores à espera: continuam ao recarregar
const ler = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const gravar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };

// ---------- ajudantes puros (testáveis sem rede) ----------
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem 0/O, 1/I/L
// Imagem aceita (retrato do NPC/ameaça): data URL de imagem comum ou endereço https, com tamanho limitado
export function imagemValida(v) {
  if (typeof v !== 'string' || !v) return '';
  if (v.length <= 700000 && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)) return v;
  if (v.length <= 600 && /^https:\/\/[^\s"'<>()]+$/.test(v)) return v;
  return '';
}
export function itemMostrado(x) {
  const t = (v, m) => (typeof v === 'string' ? v : '').slice(0, m);
  return { nome: t(x?.nome, 80) || '?', descricao: t(x?.descricao, 3000), imagem: imagemValida(x?.imagem), quando: Number(x?.quando) || Date.now(), ...(x?.homebrew && typeof x.homebrew === 'object' ? { homebrew: normalizarHomebrew(x.homebrew) } : {}) };
}
// Tudo que chega de outro navegador passa por aqui: só os campos conhecidos, número como número e texto com tamanho limitado
const texto = (v, m) => (typeof v === 'string' ? v : '').slice(0, m);
const recurso = v => (v == null ? null : inteiro(v, -9999, 99999, 0));
// condições de homebrew da ficha: só o nome e de qual homebrew do livro vieram
const comProprias = l => { const x = (Array.isArray(l) ? l : []).filter(m => typeof m?.nome === 'string' && m.nome).slice(0, 40).map(m => ({ hb: texto(m.hb, 60), nome: texto(m.nome, 80) })); return x.length ? { proprias: x } : {}; };
export function resumoRecebido(r) {
  return {
    id: texto(r?.id, 60), nome: texto(r?.nome, 80) || 'Agente', classe: texto(r?.classe, 20), nex: inteiro(r?.nex, 0, 99, 0),
    pv: inteiro(r?.pv, -9999, 99999, 0), pvMax: inteiro(r?.pvMax, 0, 99999, 0), pvTemp: inteiro(r?.pvTemp, 0, 99999, 0),
    pd: recurso(r?.pd), pdMax: recurso(r?.pdMax), pe: recurso(r?.pe), peMax: recurso(r?.peMax), san: recurso(r?.san), sanMax: recurso(r?.sanMax),
    acesso: ['consulta', 'editar'].includes(r?.acesso) ? r.acesso : '', defesa: inteiro(r?.defesa, -99, 999, 0),
    condicoes: (Array.isArray(r?.condicoes) ? r.condicoes : []).filter(c => typeof c === 'string').slice(0, 40).map(c => c.slice(0, 30)),
    ...comProprias(r?.proprias), ...(r?.desl == null ? {} : { desl: numero(r.desl, 0, 999) }),
  };
}
export function rolagemRecebida(x) {
  return { quem: texto(x?.quem, 80), titulo: texto(x?.titulo, 160) || 'Rolagem', total: typeof x?.total === 'number' ? x.total : texto(x?.total, 40) || null,
    critico: !!x?.critico, texto: texto(x?.texto, 400), quando: Number(x?.quando) || Date.now() };
}
export function iniciativaRecebida(i) {
  if (!i || typeof i !== 'object') return null;
  return { rodada: inteiro(i.rodada, 0, 9999, 1), ativo: !!i.ativo, vez: inteiro(i.vez, 0, 999, 0), encontro: texto(i.encontro, 100),
    ordem: (Array.isArray(i.ordem) ? i.ordem : []).slice(0, 100).map(p => ({ nome: texto(p?.nome, 80) || '?', tipo: texto(p?.tipo, 12), ...(p?.pvMax == null ? {} : { pv: recurso(p.pv), pvMax: recurso(p.pvMax) }), ...(p?.voce === true ? { voce: true } : {}) })) };
}
// ---------- mapa ----------
export const TAMANHOS_TOKEN = [0.5, 1, 2, 3, 4, 6];
export const imagemDeMapa = v => (typeof v === 'string' && v.length <= 8_000_000 && /^data:image\/(png|jpeg|webp);base64,/.test(v) && !/[^A-Za-z0-9+/=]/.test(v.slice(v.indexOf(',') + 1)) ? v : '');
export const gradeRecebida = g => ({ ligada: g?.ligada !== false, encaixar: g?.encaixar !== false, tam: numero(g?.tam, 4, 5000, 100), dx: numero(g?.dx, 0, 5000, 0), dy: numero(g?.dy, 0, 5000, 0), cor: /^#[0-9a-f]{6}$/i.test(g?.cor) ? g.cor : '', forca: numero(g?.forca, 0.1, 1, 0.5) });
export function mapaRecebido(m) {
  if (!m || typeof m !== 'object') return null; const larg = inteiro(m.larg, 1, 20000, 1000), alt = inteiro(m.alt, 1, 20000, 1000);
  return { ...cenaRecebida(m), id: texto(m.id, 60), img: texto(m.img, 80), larg, alt, grade: gradeRecebida(m.grade),
    tokens: (Array.isArray(m.tokens) ? m.tokens : []).slice(0, 100).map(t => ({ id: texto(t?.id, 60), nome: texto(t?.nome, 80) || '?', tipo: texto(t?.tipo, 12), x: numero(t?.x, 0, larg), y: numero(t?.y, 0, alt), tam: TAMANHOS_TOKEN.includes(t?.tam) ? t.tam : 1, foto: texto(t?.foto, 12), vez: t?.vez === true, caido: t?.caido === true, meu: t?.meu === true, ...luzDoToken(t),
      vida: typeof t?.vida === 'number' ? numero(t.vida, 0, 1) : null, conds: (Array.isArray(t?.conds) ? t.conds : []).slice(0, 12).map(c => texto(c, 80)), andou: typeof t?.andou === 'number' ? numero(t.andou, 0, 9999) : null, desl: numero(t?.desl, 0, 999) })) };
}
const ponto = p => (Array.isArray(p) && p.length === 2 && p.every(n => Number.isFinite(n) && Math.abs(n) < 1e5) ? p : null);
const sinalRecebido = m => (['ping', 'laser', 'regua'].includes(m?.k) ? { k: m.k, p: ponto(m.p), q: ponto(m.q) } : null);
const CORES = ['#5fb0e8', '#7fd08a', '#f08ad0', '#ff9f5a', '#b09cff', '#5fe0d0', '#f2e36b', '#ff8a80'];
export const corDoJogador = id => CORES[[...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % CORES.length]; // a mesma nos dois lados, sem precisar combinar
export function gerarCodigo(rand = Math.random) {
  let s = ''; for (let i = 0; i < 4; i++) s += LETRAS[Math.floor(rand() * LETRAS.length)];
  return 'OCULTA-' + s;
}
export function normalizarCodigo(c) {
  const x = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^OCULTA/, '');
  return x.length === 4 && [...x].every(ch => LETRAS.includes(ch)) ? 'OCULTA-' + x : '';
}
export const idDoPeer = codigo => PREFIXO + codigo.toLowerCase();
export const linkConvite = (codigo, base = location.href) => `${base.split('#')[0]}#/mesa/${codigo}`;
export const acessoDoMestre = (ficha, codigo) => ficha?.permissoesMesa?.[normalizarCodigo(codigo)] === 'editar' ? 'editar' : 'consulta';
// O que o mestre vê da ficha de um jogador
export function resumoFicha(f, d) {
  return {
    id: f.id, nome: f.nome || 'Agente', classe: f.classe, nex: d.nexAtual ?? f.nex,
    pv: d.atual.pv, pvMax: d.pv, pvTemp: f.recursos?.pvTemp || 0,
    pd: d.pd ? d.atual.pd : null, pdMax: d.pd ? d.pdMax : null,
    pe: d.pd ? null : d.atual.pe, peMax: d.pd ? null : d.pe,
    san: d.pd ? null : d.atual.san, sanMax: d.pd ? null : d.san,
    acesso: acessoDoMestre(f, mesa.codigo), defesa: d.defesa, desl: d.desl, condicoes: [...(f.condicoes || [])], ...comProprias((f.marcadores || []).filter(m => m.homebrew)),
  };
}
// Rolagem no formato do feed (sem nada da ficha além do resultado)
export function itemDoFeed(item, quem = '') {
  const txt = item.valores ? `${item.valores.join(' · ')}${item.bonus ? ` ${item.bonus > 0 ? '+' : ''}${item.bonus}` : ''}` : item.formula || '', fisico = (item.fisico ? ' · dado físico' : '') + (item.rerrolado ? ' · rolou de novo' : '');
  return { quem: item.quem || quem, titulo: item.titulo || 'Rolagem', total: item.total, critico: !!item.critico, texto: txt + fisico, quando: Date.now() };
}
// Ordem de iniciativa pública: nomes e de quem é a vez. Os PV das ameaças só vão se o mestre ligar.
// para: o jogador que vai receber. A linha dele leva voce: true, para o aviso de "Sua vez".
export function iniciativaPublica(combate, vida = mesa.exibir.vida, para = '') {
  if (!combate) return null;
  return { rodada: combate.rodada, ativo: !!combate.ativo, vez: combate.vez, encontro: combate.encontro?.nome || '', ordem: combate.participantes.map(p => ({ nome: p.nome, tipo: p.tipo, ...(vida && ['ameaca', 'npc'].includes(p.tipo) ? { pv: Math.max(0, p.pv), pvMax: p.pvMax } : {}), ...(para && p.tipo === 'jogador' && p.ref === para ? { voce: true } : {}) })) };
}
// O que um jogador vê dos outros: só recursos e condições (nem Defesa, nem id da ficha)
export const resumoDoGrupo = j => { const { nome, classe, nex, pv, pvMax, pd, pdMax, pe, peMax, san, sanMax, condicoes, proprias } = j; return { nome, classe, nex, pv, pvMax, pd, pdMax, pe, peMax, san, sanMax, condicoes, ...(proprias ? { proprias } : {}) }; };
export const grupoPara = peerId => mesa.exibir.grupo ? Object.entries(mesa.jogadores).filter(([id, j]) => id !== peerId && j.online).map(([, j]) => resumoDoGrupo(j)) : [];
const enviarGrupo = () => { for (const [id, c] of conns) enviar(c, { t: 'grupo', grupo: grupoPara(id) }); };
export function exibirAosJogadores({ vida, grupo }) {
  const mudouGrupo = grupo !== mesa.exibir.grupo;
  mesa.exibir = { vida, grupo };
  if (mudouGrupo) enviarGrupo();
}
// O livro que os jogadores veem ([] = não compartilhado). Imagens ficam de fora se o pacote passar de 6 MB.
let livroAberto = [], livroEscrito = '[]';
export function publicarLivro(l) {
  let t = JSON.stringify(l); if (t.length > 6_000_000) { l = l.map(h => ({ ...h, imagem: '' })); t = JSON.stringify(l); }
  if (t === livroEscrito) return; livroEscrito = t; livroAberto = l;
  if (mesa.papel === 'mestre') paraTodos({ t: 'livro', homebrews: l });
}
const noFeed = item => { mesa.feed = [item, ...mesa.feed].slice(0, 60); };

// Homebrews enviados: guardados até o mestre decidir. Acima de 1 milhão de letras, as imagens e depois os mais antigos não são guardados.
export function guardarRecebidos(l) {
  mesa.recebidos = l; let g = l;
  if (JSON.stringify(g).length > 1_000_000) g = g.map(r => ({ ...r, homebrew: { ...r.homebrew, imagem: '' } }));
  while (g.length && JSON.stringify(g).length > 1_000_000) g = g.slice(0, -1);
  gravar(CHAVE_RECEBIDOS, g.length ? g : null);
}
export function lerRecebidos() {
  const l = ler(CHAVE_RECEBIDOS);
  mesa.recebidos = (Array.isArray(l) ? l : []).filter(r => r?.homebrew).slice(0, 50).map(r => ({ id: texto(r.id, 60) || uid(), quem: texto(r.quem, 80) || 'Jogador', homebrew: { ...normalizarHomebrew(r.homebrew), secreto: false } }));
}
// Uma mesa por navegador: outra aba não reabre a mesma mesa (o código mudaria) nem conecta a mesma ficha duas vezes
let soltarMesa = null;
const reservar = nome => !navigator.locks || !AbortSignal.timeout ? Promise.resolve(true) : new Promise(ok => {
  navigator.locks.request('fichaoculta-' + nome, { signal: AbortSignal.timeout(1500) }, () => { ok(true); return new Promise(solta => { soltarMesa = solta; }); }).catch(() => ok(false));
});

// ---------- PeerJS ----------
function carregarPeer() {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  return new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = PEERJS; s.async = true;
    s.onload = () => (globalThis.Peer ? ok(globalThis.Peer) : erro(new Error('PeerJS não carregou.')));
    s.onerror = () => erro(new Error('Não consegui carregar o PeerJS. Confira a internet.'));
    document.head.appendChild(s);
  });
}
function falhar(msg) { mesa.status = 'erro'; mesa.erro = msg; mudou(); }
function enviar(c, msg) { try { if (c?.open) c.send(msg); } catch (e) { console.warn(e); } }
function paraTodos(msg, menos) { for (const c of conns.values()) if (c !== menos) enviar(c, msg); }
const enviado = c => { let m = mandado.get(c); if (!m) mandado.set(c, m = { partes: null, vistos: new Set(), fotos: new Set(), imgs: new Set() }); return m; };
// Manda o mapa a cada jogador, só quando o que ele vê mudou. Cada foto e cada imagem vai uma vez por conexão.
export function publicarMapa() {
  if (mesa.papel === 'mestre') for (const [id, c] of conns) {
    const r = mapas.para(mesa.jogadores[id]?.id || ''), m = enviado(c), fotos = Object.entries(r?.fotos || {}).filter(([k]) => !m.fotos.has(k)), mapa = r?.mapa || null, partes = mapa && Object.fromEntries(Object.entries(mapa).map(([k, v]) => [k, JSON.stringify(v)]));
    if (fotos.length) { enviar(c, { t: 'mapa-fotos', fotos: Object.fromEntries(fotos) }); for (const [k] of fotos) m.fotos.add(k); }
    if (!partes || !m.partes || partes.id !== m.partes.id) { if (partes || m.partes) enviar(c, { t: 'mapa', mapa }); }
    else { const muda = Object.keys(partes).filter(k => partes[k] !== m.partes[k]); if (muda.length) enviar(c, { t: 'mapa-partes', id: mapa.id, partes: Object.fromEntries(muda.map(k => [k, mapa[k]])) }); } // paredes e desenhos não vão de novo a cada passo
    m.partes = partes; m.vistos = new Set(mapa?.tokens.map(t => t.id));
  }
}
export const transmitirToken = (t, menos) => { if (mesa.papel === 'mestre') for (const c of conns.values()) if (c !== menos && enviado(c).vistos.has(t.id)) enviar(c, { t: 'mapa-mover', id: t.id, x: t.x, y: t.y }); };
export function mandarSinal(s) { if (mesa.papel === 'jogador') enviar(conn, { t: 'mapa-sinal', ...s }); else if (mesa.papel === 'mestre') paraTodos({ t: 'mapa-sinal', ...s, id: 'mestre', nome: 'Mestre', cor: '#e0b04a' }); }
export const enviarAcaoMapa = a => enviar(conn, { t: 'mapa-acao', ...a });
export function mandarMapasAntes(imgs) { if (mesa.papel === 'mestre') paraTodos({ t: 'mapa-antes', imgs }); return [...conns.values()].filter(c => c.open).length; }
export const assistindo = () => [...conns].filter(([id, c]) => c.open && !mesa.jogadores[id]).length;
export function tirarDaMesa(peerId) { const c = conns.get(peerId), j = mesa.jogadores[peerId]; if (!j) return; if (j.id) mesa.bloqueados[j.id] = j.nome; delete mesa.jogadores[peerId]; expulsar(c); mudou(); }
const expulsar = c => { enviar(c, { t: 'fim' }); setTimeout(() => { try { c?.close(); } catch {} }, 400); };

// ---------- ponte (servidor TURN do mestre) ----------
// Quando a internet de alguém bloqueia a conexão direta, um servidor TURN repassa os dados. Basta um dos dois lados ter. Fica só neste navegador.
const CHAVE_PONTE = 'fichaoculta-mesa-ponte';
export const lerPonte = () => { const p = ler(CHAVE_PONTE), urls = (Array.isArray(p?.urls) ? p.urls : []).filter(u => /^turns?:\S{3,200}$/i.test(u)).slice(0, 6); return urls.length ? { urls, username: texto(p.username, 300), credential: texto(p.credential, 300) } : null; };
export const guardarPonte = p => gravar(CHAVE_PONTE, p);
const opcoesPeer = () => { const p = lerPonte(); return p ? [{ config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, p] } }] : []; };
export async function testarPonte(p) { // pede ao servidor um caminho de repasse: se vier, funciona
  let pc; try { pc = new window.RTCPeerConnection({ iceServers: [p], iceTransportPolicy: 'relay' }); } catch { return false; }
  return new Promise(ok => { const fim = r => { try { pc.close(); } catch {} ok(r); }; setTimeout(() => fim(false), 9000); pc.onicecandidate = e => { if (/ relay /.test(e.candidate?.candidate || '')) fim(true); }; pc.createDataChannel('t'); pc.createOffer().then(o => pc.setLocalDescription(o)).catch(() => fim(false)); });
}

// ---------- Mestre ----------
export async function abrirMesa({ novoCodigo = false, quieto = false } = {}) {
  clearTimeout(tentativa); if (!quieto) presa = 0;
  let Peer; try { Peer = await carregarPeer(); } catch (e) { return falhar(e.message); }
  sairDaMesa({ manterCodigo: true });
  if (!await reservar('mestre')) { if (!quieto) avisar('A mesa já está aberta em outra aba deste navegador.', true); return; }
  mesa.papel = 'mestre'; mesa.status = 'abrindo'; mesa.erro = '';
  mesa.codigo = (!novoCodigo && (campanha.codigo() || normalizarCodigo(ler(CHAVE_MESTRE)))) || gerarCodigo();
  gravar(CHAVE_MESTRE, mesa.codigo); campanha.guardar(mesa.codigo); mudou();
  peer = new Peer(idDoPeer(mesa.codigo), ...opcoesPeer());
  peer.on('open', () => { presa = 0; mesa.status = 'aberta'; mesa.erro = ''; mudou(); });
  peer.on('error', e => {
    if (e.type === 'unavailable-id') { // o link é fixo: ao recarregar, o servidor pode levar uns segundos para soltar o código
      if (++presa <= 5) { falhar('O link desta campanha ainda está ocupado. Tentando de novo…'); tentativa = setTimeout(() => mesa.papel === 'mestre' && abrirMesa({ quieto: true }), 3000); return; }
      sairDaMesa({ manterCodigo: true }); return falhar('O link desta campanha está em uso, talvez em outro aparelho. Feche a mesa lá e tente de novo, ou crie um link novo.');
    }
    if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') return falhar('Sem conexão com o servidor do PeerJS. Tentando de novo…'), setTimeout(() => mesa.papel === 'mestre' && abrirMesa(), 5000);
    console.warn('PeerJS', e);
  });
  peer.on('disconnected', () => { if (mesa.papel === 'mestre' && peer && !peer.destroyed) peer.reconnect(); });
  peer.on('connection', c => {
    c.on('open', () => { conns.set(c.peer, c); enviar(c, { t: 'boasvindas', codigo: mesa.codigo, iniciativa: iniciativaPublica(combateAgora, undefined, c.peer), feed: mesa.feed.slice(0, 30), mostrados: mesa.mostrados.slice(0, 3) }); if (livroAberto.length) enviar(c, { t: 'livro', homebrews: livroAberto }); if (mesa.exibir.grupo) enviarGrupo(); mudou(); });
    c.on('data', m => receberDoJogador(c, m));
    c.on('close', () => { conns.delete(c.peer); if (mesa.jogadores[c.peer]) mesa.jogadores[c.peer].online = false; juntarVoltas(); if (mesa.exibir.grupo) enviarGrupo(); mudou(); });
  });
}
function juntarVoltas() {
  for (const [velho, j] of Object.entries(mesa.jogadores)) {
    const novo = !j.online && j.id && Object.keys(mesa.jogadores).find(k => k !== velho && mesa.jogadores[k].online && mesa.jogadores[k].id === j.id);
    if (novo) { delete mesa.jogadores[velho]; try { aoVoltar(velho, novo); } catch (e) { console.error(e); } }
  }
}
export function receberDoJogador(c, m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'mapa-mover') return mapas.doJogador(mesa.jogadores[c.peer]?.id, { id: texto(m.id, 60), x: Number(m.x), y: Number(m.y), fim: m.fim === true }, c); // sem redesenhar a tela
  if (m.t === 'mapa-sinal') { const s = sinalRecebido(m), j = mesa.jogadores[c.peer], e = enviado(c); if (!s || !j || !e.partes) return; const x = { ...s, id: e.quem ||= uid(), nome: j.nome, cor: corDoJogador(j.id) }; for (const o of conns.values()) if (o !== c) enviar(o, { t: 'mapa-sinal', ...x }); return mapas.sinal(x); }
  if (m.t === 'mapa-acao') return mapas.acao(mesa.jogadores[c.peer]?.id, m, aviso => enviar(c, { t: 'mapa-aviso', texto: aviso }));
  if (m.t === 'quero-mapa') { const e = enviado(c), img = texto(m.img, 80); if (!img || e.imgs.has(img)) return; e.imgs.add(img); mapas.imagem(img).then(dados => (dados ? enviar(c, { t: 'mapa-img', img, dados }) : e.imgs.delete(img))); return; }
  if (m.t === 'foto') { const j = mesa.jogadores[c.peer], f = imagemValida(m.imagem); if (!j) return; j.foto = f.length <= 60_000 ? f : ''; publicarMapa(); }
  if (m.t === 'ficha' && m.resumo) { const j = resumoRecebido(m.resumo); if (Object.hasOwn(mesa.bloqueados, j.id)) return expulsar(c); mesa.jogadores[c.peer] = { ...j, peer: c.peer, online: true, foto: mesa.jogadores[c.peer]?.foto || '' }; campanha.ficha(j); juntarVoltas(); publicarMapa(); if (mesa.exibir.grupo) enviarGrupo(); }
  else if (m.t === 'rolagem' && m.item) { const item = { ...rolagemRecebida(m.item), quando: Date.now() }; campanha.rolagem(item); noFeed(item); paraTodos({ t: 'rolagem', item }); }
  else if (m.t === 'homebrew' && m.homebrew && typeof m.homebrew === 'object') {
    const r = { id: uid(), quem: mesa.jogadores[c.peer]?.nome || 'Jogador', homebrew: { ...normalizarHomebrew(m.homebrew), secreto: false } };
    // o mesmo homebrew reenviado troca o anterior; no máximo 50 à espera
    guardarRecebidos([r, ...mesa.recebidos.filter(x => x.quem !== r.quem || x.homebrew.nome !== r.homebrew.nome)].slice(0, 50)); try { aoReceber(r); } catch (e) { console.error(e); }
  }
  mudou();
}
let combateAgora = null;
export function publicarIniciativa(combate) {
  combateAgora = combate; mesa.iniciativa = iniciativaPublica(combate);
  if (mesa.papel === 'mestre') for (const [id, c] of conns) enviar(c, { t: 'iniciativa', iniciativa: iniciativaPublica(combate, undefined, id) });
}
// O mestre mostra um NPC/ameaça: só nome, imagem e descrição. Devolve quantos jogadores receberam.
export function mostrarAosJogadores(x) {
  if (mesa.papel !== 'mestre') return 0;
  const item = itemMostrado({ ...x, quando: Date.now() });
  mesa.mostrados = [item, ...mesa.mostrados].slice(0, 8);
  paraTodos({ t: 'mostrar', item }); mudou();
  return [...conns.values()].filter(c => c.open).length;
}
// O mestre aplica dano, cura ou condição na ficha de um jogador conectado
export function comandoParaJogador(peerId, cmd) {
  const c = conns.get(peerId);
  const jogador = mesa.jogadores[peerId];
  if (!c?.open || !jogador?.online || jogador.acesso === 'consulta') return false;
  enviar(c, { ...cmd, t: 'cmd', fichaId: jogador.id }); return true;
}

// ---------- Jogador ----------
// Sem ficha (fichaId vazio), a pessoa só assiste: vê o mapa, a iniciativa e o feed, e não mexe em nada
export async function entrarMesa(codigo, fichaId, { quieto = false } = {}) {
  const cod = normalizarCodigo(codigo);
  if (!cod) return falhar('Código inválido. Use o formato OCULTA-XXXX.');
  let Peer; try { Peer = await carregarPeer(); } catch (e) { return falhar(e.message); }
  sairDaMesa();
  if (!await reservar(`jogador-${fichaId || uid()}`)) { if (!quieto) avisar('Este agente já está na mesa em outra aba deste navegador.', true); return; }
  Object.assign(mesa, { papel: 'jogador', codigo: cod, fichaId, status: 'conectando', erro: '', feed: [], iniciativa: null, grupo: [], mostrados: [], livro: [] });
  gravar(CHAVE_JOGADOR, { codigo: cod, fichaId, assistir: !fichaId }); mudou();
  peer = new Peer(...opcoesPeer());
  const conectar = () => {
    if (mesa.papel !== 'jogador' || !peer || peer.destroyed) return;
    clearTimeout(tentativa);
    const atual = peer.connect(idDoPeer(cod), { reliable: true, metadata: { fichaId } });
    conn = atual;
    setTimeout(() => { if (conn !== atual || atual.open || mesa.papel !== 'jogador' || mesa.status === 'esperando o mestre') return; mesa.erro = 'A internet está bloqueando a conexão direta com o mestre. Tente outra rede (o 4G, por exemplo), ou peça a ele para ligar a ponte em Mesa online. Tentando de novo…'; mudou(); conectar(); }, 20000);
    atual.on('open', () => { if (conn !== atual) return; mesa.status = 'conectada'; mesa.erro = ''; mudou(); pedirFicha(); });
    atual.on('data', msg => { if (conn === atual) receberDoMestre(msg); });
    atual.on('close', () => { if (conn !== atual || mesa.papel !== 'jogador') return; mesa.status = 'reconectando'; mudou(); tentativa = setTimeout(conectar, 3000); });
  };
  peer.on('open', conectar);
  peer.on('error', e => {
    if (e.type === 'peer-unavailable') { mesa.status = 'esperando o mestre'; mudou(); tentativa = setTimeout(conectar, 4000); return; }
    if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') { falhar('Sem conexão com o servidor do PeerJS. Tentando de novo…'); tentativa = setTimeout(() => mesa.papel === 'jogador' && entrarMesa(cod, fichaId), 5000); return; }
    console.warn('PeerJS', e);
  });
  peer.on('disconnected', () => { if (mesa.papel === 'jogador' && peer && !peer.destroyed) peer.reconnect(); });
}
let pedirFicha = () => {};
export const quandoPedirFicha = fn => { pedirFicha = fn; }; // o app manda o resumo da ficha ao conectar
export function receberDoMestre(m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'mapa-sinal') { const s = sinalRecebido(m); if (s) mapas.sinal({ ...s, id: texto(m.id, 60), nome: texto(m.nome, 80), cor: /^#[0-9a-f]{6}$/i.test(m.cor) ? m.cor : '#e0b04a' }); return; }
  if (m.t === 'mapa-aviso') return avisar(texto(m.texto, 200), true);
  if (m.t === 'fim') { sairDaMesa(); return avisar('O mestre tirou você da mesa.', true); }
  if (m.t === 'mapa-mover') { const t = mesa.mapa?.tokens.find(x => x.id === m.id); if (t) { t.x = numero(m.x, 0, mesa.mapa.larg, t.x); t.y = numero(m.y, 0, mesa.mapa.alt, t.y); mapas.doMestre(t); } return; } // sem redesenhar a tela
  const antes = ehSuaVez() ? mesa.iniciativa.rodada : null, tinha = !!mesa.mapa;
  if (m.t === 'boasvindas') { mesa.mapa = null; mesa.mapaFotos = {}; mesa.iniciativa = iniciativaRecebida(m.iniciativa); mesa.feed = (Array.isArray(m.feed) ? m.feed : []).slice(0, 60).map(rolagemRecebida); mesa.mostrados = (Array.isArray(m.mostrados) ? m.mostrados : []).slice(0, 8).map(itemMostrado); }
  else if (m.t === 'mostrar' && m.item) { const item = itemMostrado(m.item); mesa.mostrados = [item, ...mesa.mostrados].slice(0, 8); try { aoMostrar(item); } catch (e) { console.error(e); } }
  else if (m.t === 'livro') mesa.livro = (Array.isArray(m.homebrews) ? m.homebrews : []).slice(0, 500).map(normalizarHomebrew);
  else if (m.t === 'grupo') mesa.grupo = (Array.isArray(m.grupo) ? m.grupo : []).slice(0, 30).map(x => resumoDoGrupo(resumoRecebido(x)));
  else if (m.t === 'iniciativa') mesa.iniciativa = iniciativaRecebida(m.iniciativa);
  else if (m.t === 'rolagem' && m.item) noFeed(rolagemRecebida(m.item));
  else if (m.t === 'mapa') {
    cru = m.mapa; mesa.mapa = mapaRecebido(cru); pedirImagens(imagensDoMapa(mesa.mapa));
    if (tinha !== !!mesa.mapa) avisar(mesa.mapa ? 'O mestre mostrou o mapa. Toque em 🗺 Mapa para abrir.' : 'O mestre guardou o mapa.');
  }
  else if (m.t === 'mapa-partes') { if (!mesa.mapa || m.id !== mesa.mapa.id || !m.partes || typeof m.partes !== 'object') return; cru = { ...cru, ...m.partes, id: cru.id }; mesa.mapa = mapaRecebido(cru); pedirImagens(imagensDoMapa(mesa.mapa)); }
  else if (m.t === 'mapa-antes') return pedirImagens((Array.isArray(m.imgs) ? m.imgs : []).slice(0, 40).map(i => texto(i, 80)));
  else if (m.t === 'mapa-fotos') { for (const [k, v] of Object.entries(m.fotos && typeof m.fotos === 'object' ? m.fotos : {}).slice(0, 200)) mesa.mapaFotos[k.slice(0, 12)] = imagemValida(v); }
  else if (m.t === 'mapa-img') { const dados = imagemDeMapa(m.dados); if (dados) { const uso = new Set(imagensDoMapa(mesa.mapa)), l = Object.entries(mesa.mapaImgs); mesa.mapaImgs = Object.fromEntries([...l.filter(([k], i) => uso.has(k) || i >= l.length - 40), [texto(m.img, 80), dados]]); } }
  else if (m.t === 'cmd') { try { aoComando(m); } catch (e) { console.error(e); } }
  if (ehSuaVez() && antes !== mesa.iniciativa.rodada) { try { aoSerSuaVez(); } catch (e) { console.error(e); } }
  mudou();
}
const pedirImagens = ids => { for (const img of new Set(ids)) if (img && !mesa.mapaImgs[img]) enviar(conn, { t: 'quero-mapa', img }); };
export function enviarHomebrew(homebrew) { if (mesa.papel !== 'jogador' || mesa.status !== 'conectada') return false; enviar(conn, { t: 'homebrew', homebrew }); return true; }
export const enviarMovimento = m => enviar(conn, { t: 'mapa-mover', ...m });
export const enviarFoto = imagem => { if (mesa.papel === 'jogador') enviar(conn, { t: 'foto', imagem }); };
export function enviarFicha(resumo) { if (mesa.papel === 'jogador') enviar(conn, { t: 'ficha', resumo }); }
// Uma rolagem feita neste navegador entra no feed da mesa (a do mestre só se não estiver escondida)
export function rolagemNaMesa(item) {
  if (!mesa.papel || !['aberta', 'conectada'].includes(mesa.status)) return;
  const f = itemDoFeed(item);
  if (mesa.papel === 'jogador') enviar(conn, { t: 'rolagem', item: f });
  else { const x = { ...f, quem: f.quem || 'Mestre', escondida: mesa.escondido || !!item.escondida }; noFeed(x); if (!x.escondida) paraTodos({ t: 'rolagem', item: x }); mudou(); }
}

// ---------- sair / voltar ----------
export function sairDaMesa({ manterCodigo = false } = {}) {
  clearTimeout(tentativa);
  for (const c of conns.values()) { try { c.close(); } catch {} }
  conns.clear();
  const conexao = conn;
  conn = null;
  try { conexao?.close(); } catch {}
  try { peer?.destroy(); } catch {}
  peer = null; conn = null;
  soltarMesa?.(); soltarMesa = null;
  const eraJogador = mesa.papel === 'jogador';
  Object.assign(mesa, { papel: null, status: 'desligada', erro: '', jogadores: {}, feed: [], iniciativa: null, grupo: [], mostrados: [], livro: [], mapa: null, mapaFotos: {}, mapaImgs: {}, bloqueados: {} });
  if (!manterCodigo) { mesa.codigo = ''; if (eraJogador) gravar(CHAVE_JOGADOR, null); }
  mudou();
}
export function fecharMesa() { sairDaMesa(); gravar(CHAVE_MESTRE, null); }
// Ao recarregar a página, o jogador volta sozinho para a mesa em que estava
export function voltarSeEstavaNaMesa() {
  const j = ler(CHAVE_JOGADOR);
  if (j?.codigo && (j.fichaId || j.assistir)) entrarMesa(j.codigo, j.fichaId, { quieto: true });
}
export const codigoGuardadoDoMestre = () => normalizarCodigo(ler(CHAVE_MESTRE));
