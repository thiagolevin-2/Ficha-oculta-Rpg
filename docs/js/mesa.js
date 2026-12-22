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
//   comandos (cmd):    dano (tipo 'pv' | 'mental') · cura (recurso 'pv' | 'pe' | 'san' | 'pd') · condicoes {lista} · recursos {recursos}
//                      propria {homebrew, tirar} (condição de homebrew) · item {lista, item | homebrew, qtd} (entrega no inventário)

import { normalizarHomebrew } from './homebrew.js?v=0.65';
import { avisar, inteiro, uid } from './util.js?v=0.65';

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
  recebidos: [],        // mestre: homebrews enviados pelos jogadores, à espera da decisão { id, quem, homebrew }
};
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
    ...comProprias(r?.proprias),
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
    acesso: acessoDoMestre(f, mesa.codigo), defesa: d.defesa, condicoes: [...(f.condicoes || [])], ...comProprias((f.marcadores || []).filter(m => m.homebrew)),
  };
}
// Rolagem no formato do feed (sem nada da ficha além do resultado)
export function itemDoFeed(item, quem = '') {
  const txt = item.valores ? `${item.valores.join(' · ')}${item.bonus ? ` ${item.bonus > 0 ? '+' : ''}${item.bonus}` : ''}` : item.formula || '';
  return { quem: item.quem || quem, titulo: item.titulo || 'Rolagem', total: item.total, critico: !!item.critico, texto: txt, quando: Date.now() };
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
function paraTodos(msg) { for (const c of conns.values()) enviar(c, msg); }

// ---------- Mestre ----------
export async function abrirMesa({ novoCodigo = false, quieto = false } = {}) {
  clearTimeout(tentativa); if (!quieto) presa = 0;
  let Peer; try { Peer = await carregarPeer(); } catch (e) { return falhar(e.message); }
  sairDaMesa({ manterCodigo: true });
  if (!await reservar('mestre')) { if (!quieto) avisar('A mesa já está aberta em outra aba deste navegador.', true); return; }
  mesa.papel = 'mestre'; mesa.status = 'abrindo'; mesa.erro = '';
  mesa.codigo = (!novoCodigo && (campanha.codigo() || normalizarCodigo(ler(CHAVE_MESTRE)))) || gerarCodigo();
  gravar(CHAVE_MESTRE, mesa.codigo); campanha.guardar(mesa.codigo); mudou();
  peer = new Peer(idDoPeer(mesa.codigo));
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
  if (m.t === 'ficha' && m.resumo) { const j = resumoRecebido(m.resumo); mesa.jogadores[c.peer] = { ...j, peer: c.peer, online: true }; campanha.ficha(j); juntarVoltas(); if (mesa.exibir.grupo) enviarGrupo(); }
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
export async function entrarMesa(codigo, fichaId, { quieto = false } = {}) {
  const cod = normalizarCodigo(codigo);
  if (!cod) return falhar('Código inválido. Use o formato OCULTA-XXXX.');
  let Peer; try { Peer = await carregarPeer(); } catch (e) { return falhar(e.message); }
  sairDaMesa();
  if (!await reservar(`jogador-${fichaId}`)) { if (!quieto) avisar('Este agente já está na mesa em outra aba deste navegador.', true); return; }
  Object.assign(mesa, { papel: 'jogador', codigo: cod, fichaId, status: 'conectando', erro: '', feed: [], iniciativa: null, grupo: [], mostrados: [], livro: [] });
  gravar(CHAVE_JOGADOR, { codigo: cod, fichaId }); mudou();
  peer = new Peer();
  const conectar = () => {
    if (mesa.papel !== 'jogador' || !peer || peer.destroyed) return;
    clearTimeout(tentativa);
    const atual = peer.connect(idDoPeer(cod), { reliable: true, metadata: { fichaId } });
    conn = atual;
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
  const antes = ehSuaVez() ? mesa.iniciativa.rodada : null;
  if (m.t === 'boasvindas') { mesa.iniciativa = iniciativaRecebida(m.iniciativa); mesa.feed = (Array.isArray(m.feed) ? m.feed : []).slice(0, 60).map(rolagemRecebida); mesa.mostrados = (Array.isArray(m.mostrados) ? m.mostrados : []).slice(0, 8).map(itemMostrado); }
  else if (m.t === 'mostrar' && m.item) { const item = itemMostrado(m.item); mesa.mostrados = [item, ...mesa.mostrados].slice(0, 8); try { aoMostrar(item); } catch (e) { console.error(e); } }
  else if (m.t === 'livro') mesa.livro = (Array.isArray(m.homebrews) ? m.homebrews : []).slice(0, 500).map(normalizarHomebrew);
  else if (m.t === 'grupo') mesa.grupo = (Array.isArray(m.grupo) ? m.grupo : []).slice(0, 30).map(x => resumoDoGrupo(resumoRecebido(x)));
  else if (m.t === 'iniciativa') mesa.iniciativa = iniciativaRecebida(m.iniciativa);
  else if (m.t === 'rolagem' && m.item) noFeed(rolagemRecebida(m.item));
  else if (m.t === 'cmd') { try { aoComando(m); } catch (e) { console.error(e); } }
  if (ehSuaVez() && antes !== mesa.iniciativa.rodada) { try { aoSerSuaVez(); } catch (e) { console.error(e); } }
  mudou();
}
export function enviarHomebrew(homebrew) { if (mesa.papel !== 'jogador' || mesa.status !== 'conectada') return false; enviar(conn, { t: 'homebrew', homebrew }); return true; }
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
  Object.assign(mesa, { papel: null, status: 'desligada', erro: '', jogadores: {}, feed: [], iniciativa: null, grupo: [], mostrados: [], livro: [] });
  if (!manterCodigo) { mesa.codigo = ''; if (eraJogador) gravar(CHAVE_JOGADOR, null); }
  mudou();
}
export function fecharMesa() { sairDaMesa(); gravar(CHAVE_MESTRE, null); }
// Ao recarregar a página, o jogador volta sozinho para a mesa em que estava
export function voltarSeEstavaNaMesa() {
  const j = ler(CHAVE_JOGADOR);
  if (j?.codigo && j?.fichaId) entrarMesa(j.codigo, j.fichaId, { quieto: true });
}
export const codigoGuardadoDoMestre = () => normalizarCodigo(ler(CHAVE_MESTRE));
