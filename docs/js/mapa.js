// mapa.js — mapas da campanha com tokens: a aba Mapa do mestre e o mapa que os jogadores veem na mesa online.
// O material da campanha guarda grade, tokens, névoa, paredes, luzes, desenhos e áreas; as imagens ficam à parte (armazenamento.js). Medidas do mapa em pixels da imagem.
// As contas estão em cenario.js e o mapa na tela em mapa-palco.js; aqui ficam os painéis, as ferramentas e quem pode o quê.
import { avisar, esc, escolherArquivo, inteiro, numero, reduzirImagem, uid } from './util.js?v=0.84.1';
import { CONDICOES } from './catalogo.js?v=0.84.1';
import { abrirModal, fecharModal } from './rolagem.js?v=0.84.1';
import { guardarImagens, lerImagem, limparImagens, novaImagemId } from './armazenamento.js?v=0.84.1';
import { AMBIENTES, FORMAS, LIMITES, LUZES, areaVista, atingidos, cenaRecebida, custo, desenhoRecebido, escalarCena, escreverCasas, explorar, imagensDoMapa, lerCasas, luzDoToken, moldeRecebido, naNevoa, pontoVisto, recortarCena, repintar, tamanhoEmCasas, temParedeEntre, tokenVisto, verCena } from './cenario.js?v=0.84.1';
import { F, criarPalco, encaixar, lugarLivre, metros, nomeTipo } from './mapa-palco.js?v=0.84.1';
import { TAMANHOS_TOKEN, corDoJogador, enviarAcaoMapa, enviarFoto, enviarMovimento, gradeRecebida, imagemDeMapa, imagemValida, ligarMapaNaMesa, mandarMapasAntes, mandarSinal, mesa, mostrarAosJogadores, publicarMapa, transmitirToken } from './mesa.js?v=0.84.1';

const txt = (v, m) => (typeof v === 'string' ? v : '').slice(0, m), lista = v => (Array.isArray(v) ? v : []);
const LIMITE_MAPAS = 40, LIMITE_TOKENS = 100, LADO = 2400;
const CASAS = { Grande: 2, Enorme: 3, Colossal: 6 }; // Tabela 7.1 do livro: 3 m, 4,5 m e 9 m de lado; os menores ocupam 1,5 m

const miniatura = v => { const f = imagemValida(v); return f.length <= 60_000 ? f : ''; };
const PCS = ['jogador', 'agente'];

// ---------- o que entra no material da campanha (chamado por normalizarMestre) ----------
export function normalizarMapa(m) {
  const larg = inteiro(m?.larg, 1, 20000, 1000), alt = inteiro(m?.alt, 1, 20000, 1000);
  return { ...cenaRecebida(m), id: txt(m?.id, 60) || uid(), nome: txt(m?.nome, 80).trim() || 'Mapa', img: txt(m?.img, 80), larg, alt, grade: gradeRecebida(m?.grade),
    tokens: lista(m?.tokens).slice(0, LIMITE_TOKENS).map(t => ({ id: txt(t?.id, 60) || uid(), nome: txt(t?.nome, 80) || '?', tipo: ['jogador', 'agente', 'ameaca', 'npc'].includes(t?.tipo) ? t.tipo : 'livre', ref: txt(t?.ref, 80), part: txt(t?.part, 60),
      x: numero(t?.x, 0, larg, larg / 2), y: numero(t?.y, 0, alt, alt / 2), tam: TAMANHOS_TOKEN.includes(t?.tam) ? t.tam : 1, oculto: t?.oculto === true, ...luzDoToken(t), foto: miniatura(t?.foto),
      ...(t?.andou ? { andou: { p: txt(t.andou.p, 60), r: inteiro(t.andou.r, 0, 9999, 0), m: numero(t.andou.m, 0, 9999) } } : {}) })) }; // andou: quem, em que rodada, quantos metros
}
export function camposDoMapa(m) {
  const mapas = lista(m.mapas).slice(0, LIMITE_MAPAS).map(normalizarMapa), tem = id => (mapas.some(x => x.id === id) ? id : '');
  return { mapas, mapa: tem(m.mapa) || mapas[0]?.id || '', mapaMostrado: tem(m.mapaMostrado) }; // mapa: o que o mestre está usando; mapaMostrado: o que os jogadores veem
}

// ---------- contas (testáveis sem tela) ----------
// Liga cada token a quem está no combate: jogador e agente pela ficha; ameaças iguais, na ordem em que entraram
export function ligarTokens(tokens, participantes, fichaDoPeer = x => x) {
  const livres = new Set(participantes.map(p => p.uid));
  for (const t of tokens) if (t.part && !livres.delete(t.part)) t.part = '';
  for (const t of tokens) {
    if (t.part || !t.ref) continue;
    const p = participantes.find(p => livres.has(p.uid) && p.tipo === t.tipo && (p.tipo === 'jogador' ? fichaDoPeer(p.ref) : p.ref) === t.ref);
    if (p) { t.part = p.uid; livres.delete(p.uid); }
  }
}
// ---------- fotos dos tokens: miniatura quadrada de 128 px ----------
const minis = new Map(); // foto original → { chave, dados, pronta }
let aoTerFoto = () => {};
function mini(src) {
  if (!src) return null; let m = minis.get(src); if (m) return m;
  minis.set(src, m = { chave: `f${minis.size + 1}`, dados: /^https:/.test(src) ? src : '' }); if (m.dados) return m;
  m.pronta = new Promise(ok => {
    const img = new Image(); img.onerror = () => ok(''); img.onload = () => {
      const c = document.createElement('canvas'), l = Math.min(img.width, img.height); c.width = c.height = 128;
      c.getContext('2d').drawImage(img, (img.width - l) / 2, (img.height - l) / 4, l, l, 0, 0, 128, 128); m.dados = c.toDataURL('image/jpeg', 0.8); ok(m.dados); aoTerFoto();
    }; img.src = src;
  });
  return m;
}
let fotoMandada = null;
// Jogador: a foto da ficha vai uma vez por conexão, e de novo quando muda (machucado, morrendo…)
export async function mandarFoto(src, denovo) {
  if (!denovo && src === fotoMandada) return; fotoMandada = src; const m = mini(src), dados = m ? m.dados || await m.pronta : '';
  if (fotoMandada === src) enviarFoto(dados);
}

// ---------- o mestre ----------
let dep = null, ctx = null, selecionado = '', solta = '', cheia = false; // dep: { pegar, gravar, gravarLogo, vivo, ficha, linha, fichaDe, npcPorId } · solta: imagem solta escolhida
const antes = new Set(), partidas = new Map(); // imagens liberadas antes da hora · token que um jogador está arrastando → de onde saiu
const M = () => dep.pegar(), aberto = () => M().mapas.find(m => m.id === M().mapa), mostrado = () => M().mapas.find(m => m.id === M().mapaMostrado), naMesa = m => M().mapaMostrado === m.id;
const fichas = () => ctx?.fichas() || [], online = id => Object.entries(mesa.jogadores).filter(([, j]) => j.id === id).sort(([, a], [, b]) => b.online - a.online)[0];
const COR_MESTRE = '#e0b04a', sigilo = m => m.visao.ligada || m.nevoa.ligada; // com sigilo, o caminho do token não vai para a mesa: só onde ele parou
export function ligarMapas(d) {
  dep = d;
  ligarMapaNaMesa({ para: mapaPara, imagem: async img => (antes.has(img) || imagensDoMapa(paraTodos(mostrado())).includes(img) ? lerImagem(img).catch(() => '') : ''), doJogador: moverDoJogador, acao: acaoDoJogador, doMestre: t => palcos.jogador?.mover(t.id, t.x, t.y),
    sinal: s => { if (mesa.papel === 'jogador') palcos.jogador?.sinal(s); else if (palcos.mestre?.el.isConnected && palcos.mestre.mapa() === M().mapaMostrado) palcos.mestre.sinal(s); } });
  aoTerFoto = () => { publicarMapa(); if (palcos.mestre?.el.isConnected) desenharMestre(); };
  setTimeout(() => { if (M().campanha) limparImagens().catch(() => {}); }, 5000);
}
const paraTodos = m => (m ? { ...m, soltas: m.soltas.filter(s => !s.oculto) } : null);
const metrosDe = v => (typeof v === 'number' ? v : Number((/\d+(?:[.,]\d+)?/.exec(v || '') || ['0'])[0].replace(',', '.')));
// Quanto já andou na vez dele. Quem ainda não jogou nesta rodada mostra o da rodada passada.
function naVez(t) { const c = M().combate, i = c.ativo && t.part ? c.participantes.findIndex(p => p.uid === t.part) : -1; if (i < 0) return null; const r = i <= c.vez ? c.rodada : c.rodada - 1; return { r, m: t.andou?.p === t.part && t.andou.r === r ? t.andou.m : 0 }; }
// O token com os dados vivos: nome e foto da ficha, de quem é a vez, vida, condições e quem caiu
function vivos(m) {
  const c = M().combate, vez = c.ativo ? c.participantes[c.vez]?.uid : null; ligarTokens(m.tokens, c.participantes, p => mesa.jogadores[p]?.id);
  return m.tokens.map(t => {
    const p = t.part ? c.participantes.find(x => x.uid === t.part) : null, j = t.tipo === 'jogador' ? online(t.ref)?.[1] || M().jogadores.find(x => x.id === t.ref) : null, pc = PCS.includes(t.tipo);
    const v = j || dep.vivo(p || { uid: '', nome: t.nome, tipo: t.tipo === 'livre' ? 'ameaca' : t.tipo, ref: t.ref, pv: 1, pvMax: 1, condicoes: [], proprias: [] }, fichas());
    return { ...t, nome: pc ? v.nome || t.nome : t.nome, foto: mini(t.tipo === 'jogador' ? j?.foto : t.tipo === 'livre' ? t.foto : v.imagem), vez: !!t.part && t.part === vez, caido: v.pv <= 0, andou: naVez(t)?.m ?? null, desl: metrosDe(v.desl ?? dep.fichaDe(t.ref)?.desl),
      vida: (pc || p) && v.pvMax > 0 ? numero(v.pv / v.pvMax, 0, 1) : null, conds: [...(v.condicoes || []), ...(v.proprias || []).map(x => x.nome)], fora: t.tipo === 'jogador' && mesa.papel === 'mestre' && !j?.online };
  });
}
// O que um jogador recebe: sem o nome do mapa, sem o que está escondido, na névoa ou fora da visão dele, e sem dizer de que ficha é cada um
function mapaPara(idFicha) {
  const m = mostrado(); if (!m) return null; const on = m.visao.ligada, ver = M().exibir, base = vivos(m).filter(t => !t.oculto), eMeu = t => !!idFicha && t.tipo === 'jogador' && t.ref === idFicha, pc = t => PCS.includes(t.tipo);
  const olhos = base.some(eMeu) ? base.filter(eMeu) : base.filter(pc), cena = on && verCena(m, olhos, base), claro = base.filter(t => pc(t) || !naNevoa(m, t)), vistos = claro.filter(t => !on || olhos.includes(t) || tokenVisto(m, cena, t)), fotos = {}; // sem token no mapa, enxerga o que o grupo enxerga
  for (const t of vistos) if (t.foto?.dados) fotos[t.foto.chave] = t.foto.dados;
  const dele = ({ dono, ...x }) => ({ ...x, ...(idFicha && dono === idFicha ? { meu: true } : {}) });
  return { fotos, mapa: { id: m.id, img: m.img, larg: m.larg, alt: m.alt, grade: m.grade, fundo: m.fundo, dificil: m.dificil, nevoa: { ligada: m.nevoa.ligada, casas: m.nevoa.ligada ? m.nevoa.casas : '' }, visao: m.visao, escuros: m.escuros, desenhos: m.desenhos.map(dele), moldes: m.moldes.filter(z => z.dono || areaVista(m, cena, z)).map(dele).map(z => (z.dono || pontoVisto(m, cena, z.a) ? z : { ...z, nome: '' })), // a área do mestre só chega se der para ver um pedaço, e o nome, se der para ver a origem
   
    paredes: m.paredes.flatMap(({ id, a, b, t, aberta, secreta }) => (t === 'porta' && !(secreta && !aberta) ? [{ id, a, b, t, aberta }] : on ? [{ id, a, b, t: 'parede' }] : [])), // porta secreta fechada chega como parede
    luzes: on ? [...m.luzes, ...claro.filter(t => t.luz && !vistos.includes(t)).map((t, i) => ({ id: `l${i}`, x: t.x, y: t.y, tipo: t.luz, dir: t.dir }))] : [],
    soltas: paraTodos(m).soltas.map(s => ({ ...s, nome: '' })),
    tokens: vistos.map(t => ({ id: t.id, nome: t.nome, tipo: t.tipo, x: t.x, y: t.y, tam: t.tam, foto: t.foto?.dados ? t.foto.chave : '', vez: t.vez, caido: t.caido, ...(t.luz ? { luz: t.luz, dir: t.dir } : {}), ...(pc(t) ? { noturna: t.noturna, andou: t.andou, desl: t.desl } : {}),
      ...(pc(t) ? ver.grupo || eMeu(t) : ver.vida) ? { vida: t.vida, conds: t.conds } : {}, ...(eMeu(t) ? { meu: true } : {}) })) } };
}
function posicionar(m, t, x, y, fim) { [t.x, t.y] = fim ? encaixar(m, t.tam, x, y) : [numero(x, 0, m.larg, t.x), numero(y, 0, m.alt, t.y)]; }
const passar = (m, t, menos) => { if (naMesa(m) && !t.oculto && !(sigilo(m) && !PCS.includes(t.tipo))) transmitirToken(t, menos); };
// ---------- desfazer: o que o mestre mudou no mapa aberto, desde que o abriu. O que os jogadores fazem não entra. ----------
let hist = { m: null, agora: '', pilha: [] }; const copia = m => JSON.stringify(m, (k, v) => (k === 'part' ? undefined : v)); // part (quem é no combate) se refaz sozinho
function anotar(m, desfaz = true) {
  if (!m || m !== aberto()) return; const s = copia(m); if (hist.m !== m) hist = { m, agora: s, pilha: [] }; else if (s !== hist.agora) { if (desfaz) hist.pilha = [...hist.pilha, [hist.agora, s]].slice(-30); hist.agora = s; }
  const b = document.querySelector('[data-acao="mp-desfazer"]'); if (b) b.disabled = !hist.pilha.length;
}
const gravar = m => { anotar(m); dep.gravar(); };
function desfazer() { // só volta o que aquela ação mudou: um token que um jogador andou depois fica onde está
  const m = aberto(), p = m && hist.m === m && hist.pilha.pop(); if (!p) return; const [era, ficou] = p.map(s => JSON.parse(s)), igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const k of Object.keys({ ...era, ...ficou })) {
    if (igual(era[k], ficou[k])) continue; if (!(era[k]?.[0] || ficou[k]?.[0])?.id) { m[k] = era[k]; continue; }
    const mudou = id => !igual(era[k].find(x => x.id === id), ficou[k].find(x => x.id === id)), agora = new Map(m[k].map(x => [x.id, x])); m[k] = m[k].filter(x => !mudou(x.id));
    era[k].forEach((x, i) => { if (mudou(x.id)) m[k].splice(i, 0, k === 'tokens' ? { ...x, part: agora.get(x.id)?.part || '' } : x); });
  }
  pintado = null; hist.agora = copia(m); mexeu(m); ctx.render();
}
// Mudou a grade: a névoa e o terreno pintados ficam no lugar. Parte sempre de como estavam antes, porque digitar "24" passa por "2".
let pintado = null;
function mudarGrade(m, muda) {
  if (pintado?.m !== m || pintado.dif !== m.dificil || pintado.nev !== m.nevoa.casas) pintado = { m, grade: { ...m.grade }, dificil: m.dificil, nevoa: m.nevoa.casas };
  muda(m.grade); m.dificil = pintado.dif = repintar(m, pintado.grade, pintado.dificil); m.nevoa.casas = pintado.nev = repintar(m, pintado.grade, pintado.nevoa);
}
const encaixarTodos = m => { if (m.grade.encaixar) for (const t of m.tokens) posicionar(m, t, t.x, t.y, true); };
// Mudou algo no mapa: guarda, manda para a mesa e redesenha. explora: alguém andou ou uma porta abriu, e a névoa pode sumir.
function mexeu(m, { explora = false, logo = false } = {}) {
  if (explora) explorar(m, m.tokens.filter(t => PCS.includes(t.tipo) && !t.oculto)); anotar(m, !logo); if (logo) dep.gravarLogo(); else dep.gravar(); if (naMesa(m)) publicarMapa(); if (palcos.mestre?.el.isConnected) desenharMestre();
}
function chegar(m, t, x, y, de, logo) {
  posicionar(m, t, x, y, true); const dx = t.x - de[0], dy = t.y - de[1], a = (dx || dy) && naVez(t); if ((dx || dy) && LUZES[t.luz]?.cone) t.dir = Math.round(Math.atan2(dy, dx) * 180 / Math.PI);
  if (a) { t.andou = { p: t.part, r: a.r, m: a.m + custo(m, t.tam, de, [t.x, t.y]).metros }; const v = vivos(m).find(x => x.id === t.id); if (v.desl && t.andou.m > v.desl) avisar(`${v.nome} andou ${metros(t.andou.m)} nesta vez. O deslocamento é ${metros(v.desl)}.`, true); }
  if ((dx || dy) && (t.part || PCS.includes(t.tipo)) && temParedeEntre(m, de, [t.x, t.y])) avisar(`O caminho reto de ${t.nome} passa por uma parede ou porta fechada.`);
  passar(m, t); mexeu(m, { explora: PCS.includes(t.tipo), logo });
}
// Um jogador arrastou: só vale para o próprio token, à mostra, no mapa que está à mostra
function moverDoJogador(idFicha, { id, x, y, fim }, conexao) {
  const m = mostrado(), t = m?.tokens.find(t => t.id === id); if (!t || !idFicha || t.oculto || t.tipo !== 'jogador' || t.ref !== idFicha || !Number.isFinite(x) || !Number.isFinite(y)) return;
  if (!fim) { if (sigilo(m)) return; if (!partidas.has(id)) partidas.set(id, [t.x, t.y]); posicionar(m, t, x, y); passar(m, t, conexao); if (palcos.mestre?.mapa() === m.id) palcos.mestre.mover(t.id, t.x, t.y); return; }
  const de = partidas.get(id) || [t.x, t.y]; partidas.delete(id); chegar(m, t, x, y, de, true);
}
const cheioDeDesenho = (m, d) => m.desenhos.length >= LIMITES.desenhos || m.desenhos.reduce((n, x) => n + x.p.length, d.p.length) > LIMITES.pontos;
// O que um jogador pede no mapa: abrir porta, desenhar, marcar área, entrar com o agente e a luz que ele leva. avisa: responde só para ele.
function acaoDoJogador(quem, a, avisa) {
  const m = mostrado(); if (!m || !quem) return; const nome = online(quem)?.[1].nome || 'Jogador', dele = x => x.dono === quem, t = m.tokens.find(t => t.tipo === 'jogador' && t.ref === quem);
  if (a.acao === 'porta') {
    const w = m.paredes.find(w => w.id === a.id && w.t === 'porta'); if (!w || w.secreta && !w.aberta) return; if (w.trancada && !w.aberta) { avisa('A porta está trancada.'); return avisar(`${nome} tentou abrir uma porta trancada.`); }
    w.aberta = !w.aberta; return mexeu(m, { explora: true, logo: true });
  }
  if (a.acao === 'desenho') { const d = desenhoRecebido(a.d); if (!d) return; if (m.desenhos.filter(dele).length >= 150 || cheioDeDesenho(m, d)) return avisa('Há desenhos demais no mapa. Apague alguns.'); m.desenhos.push({ id: uid(), dono: quem, cor: d.cor, esp: d.esp, p: d.p }); }
  else if (a.acao === 'apagar-desenho') m.desenhos = m.desenhos.filter(x => !(dele(x) && (a.id === 'todos' || x.id === a.id)));
  else if (a.acao === 'area') { const z = moldeRecebido(a.z); if (!z) return; if (m.moldes.filter(dele).length >= 10 || m.moldes.length >= LIMITES.moldes) return avisa('Há áreas demais no mapa. Apague alguma.'); delete z.meu; m.moldes.push({ ...z, id: uid(), dono: quem }); }
  else if (a.acao === 'apagar-area') m.moldes = m.moldes.filter(x => !(dele(x) && (a.id === 'todas' || x.id === a.id)));
  else if (a.acao === 'token') { if (!t || t.oculto) return; Object.assign(t, luzDoToken({ ...t, ...a })); return mexeu(m, { explora: true, logo: true }); }
  else if (a.acao === 'entrar') { if (t) return avisa('O seu agente já está neste mapa.'); if (!porToken(m, 'jogador', quem, m.inicio || [m.larg / 2, m.alt / 2])) return avisa('Não há lugar para mais tokens neste mapa.'); avisar(`${nome} entrou no mapa.`); return mexeu(m, { explora: true, logo: true }); }
  else return; mexeu(m, { logo: true });
}

// ---------- ferramentas ----------
const FERRAMENTAS = {
  mover: ['Mover', 'V', '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>', 'Arraste um token, ou o fundo para mover o mapa. A roda ou dois dedos aproximam. Clique numa porta para abrir ou fechar.'],
  regua: ['Régua', 'R', '<path d="M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2"/>', 'Arraste para medir. Diagonal e terreno difícil já entram na conta de andar.'],
  laser: ['Ponteiro', 'L', '<circle cx="17" cy="7" r="3.2"/><path d="M3 21c3-1 5-3 7-6s4-5 5.5-6.2"/>', 'Segure e mexa: todos veem a bolinha com o rastro.'],
  ping: ['Chamar', 'P', '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/>', 'Clique para mostrar um ponto a todos. Também dá com Shift e clique, ou segurando o dedo.'],
  desenho: ['Desenhar', 'D', '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>', 'Risque em cima do mapa. Todos veem.'],
  area: ['Área', 'M', '<path d="M3 12L20 4v16z"/><circle cx="3" cy="12" r="1.6"/>', 'Clique na origem e arraste para onde a área aponta. Os atingidos ficam com um anel vermelho. Com a visão ligada, paredes protegem quem está atrás.'],
  nevoa: ['Névoa', 'N', '<path d="M4 9h11a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M5 17h7"/>', 'Pinte o que os jogadores já descobriram. O monstro que está na névoa não chega ao navegador deles.'],
  paredes: ['Paredes e luz', 'W', '<path d="M3 5h18v14H3zM3 12h18M9 5v7M15 12v7"/>', ''],
  terreno: ['Terreno difícil', 'T', '<path d="M3 3h18v18H3zM3 13L13 3M3 21L21 3M11 21l10-10"/>', 'Pinte os quadrados em que andar custa o dobro. Pinte de novo para apagar.'],
  inicio: ['Início', 'I', '<path d="M6 21V3M6 4h11l-3 4 3 4H6z"/>', 'Clique onde os agentes entram neste mapa.'],
  quadrado: ['Medir a grade', 'G', '<path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18"/>', 'A imagem já tem quadrados? Arraste em cima de um deles, de canto a canto: a grade se ajusta sozinha.'],
};
const DELES = ['mover', 'regua', 'laser', 'ping', 'desenho', 'area'], daMesa = papel => (papel === 'mestre' ? Object.keys(FERRAMENTAS) : mesa.fichaId ? DELES : ['mover', 'regua']);
const MODOS = { parede: ['Parede', 'Clique ponto a ponto. Dois cliques ou Esc terminam.'], curva: ['Parede à mão livre', 'Arraste para riscar uma parede torta, como a de uma caverna.'], porta: ['Porta', 'Arraste de um lado ao outro do vão.'], trancada: ['Porta trancada', 'Arraste para criar, ou clique numa porta que já existe. Só você destranca.'], secreta: ['Porta secreta', 'Para os jogadores é parede, até você abrir.'], luz: ['Luz', 'Clique para pôr. Arraste para apontar a lanterna.'], escuro: ['Escuridão ou fumaça', 'Clique no centro. Ninguém enxerga dentro.'], apagar: ['Apagar', 'Clique na parede, na luz ou na escuridão que quer tirar.'] };
const opc = (l, v) => Object.entries(l).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join(''), nomes = (l, i) => Object.fromEntries(Object.entries(l).map(([k, x]) => [k, i == null ? x.nome : x[i]]));
const lista_ = (k, nome, l) => { const [a, b] = k.split('.'); return `<label class="campo"><span>${nome}</span><select data-mf="${k}">${opc(l, F[a][b])}</select></label>`; }, conta_ = (k, nome, extra) => { const [a, b] = k.split('.'); return `<label class="campo curto"><span>${nome}</span><input type="number" data-mf="${k}" id="mf-${a}-${b}" value="${F[a][b]}" ${extra}></label>`; };
const marca_ = (k, nome, ligado, attr = 'mf') => `<label class="check"><input type="checkbox" data-${attr}="${k}" ${ligado ? 'checked' : ''}><span>${nome}</span></label>`, botao_ = (q, nome, classe = '') => `<button class="btn pequeno${classe}" data-acao="mp-ferramenta" data-q="${q}">${nome}</button>`;
function barraFerramentas(papel) {
  return `<div class="mapa-ferramentas" role="toolbar" aria-label="Ferramentas do mapa">${daMesa(papel).map(k => { const [n, tecla, svg] = FERRAMENTAS[k]; return `<button class="btn pequeno${F.f === k ? ' ativo' : ''}" data-acao="mp-ferr" data-f="${k}" aria-pressed="${F.f === k}" title="${n} (tecla ${tecla})"><svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg>${n}</button>`; }).join('')}</div>`;
}
function opcoesFerramenta(papel, m) {
  const f = F.f, mestre = papel === 'mestre', campos = [], meus = l => l.some(x => (mestre ? !x.dono : x.meu)); let dica = FERRAMENTAS[f][3];
  if (f === 'mover' && mestre) dica += ' Dois cliques trancam ou destrancam.'; if (f === 'regua' && mestre) campos.push(marca_('regua.mostrar', 'Os jogadores veem a minha régua', F.regua.mostrar));
  if (f === 'desenho') { campos.push(lista_('desenho.modo', 'Usar', { lapis: 'Lápis', borracha: 'Borracha' }), lista_('desenho.esp', 'Traço', { fina: 'Fino', media: 'Médio', grossa: 'Grosso' }), `<label class="campo curto"><span>Cor</span><input type="color" data-mf="desenho.cor" value="${F.desenho.cor || corDaqui(papel)}"></label>`); if (meus(m.desenhos)) campos.push(botao_('desfazer', 'Desfazer'), botao_('meus-desenhos', 'Apagar os meus')); if (mestre && m.desenhos.length) campos.push(botao_('desenhos', 'Apagar todos', ' perigo')); }
  if (f === 'area') { campos.push(lista_('area.forma', 'Forma', nomes(FORMAS)), conta_('area.metros', FORMAS[F.area.forma].medida + ' (m)', 'min="1.5" max="300" step="1.5"')); if (F.area.forma === 'linha') campos.push(conta_('area.larg', 'Largura (m)', 'min="1.5" max="30" step="1.5"')); campos.push(`<label class="campo"><span>Nome (opcional)</span><input data-mf="area.nome" id="mf-area-nome" maxlength="60" value="${esc(F.area.nome)}"></label>`); if (meus(m.moldes)) campos.push(botao_('ultima-area', 'Apagar a última'), botao_('minhas-areas', 'Apagar as minhas')); if (mestre && m.moldes.length) campos.push(botao_('areas', 'Apagar todas', ' perigo')); }
  if (f === 'nevoa') { if (!m.nevoa.ligada) campos.push(botao_('ligar-nevoa', 'Ligar a névoa neste mapa', ' sangue')); else campos.push(lista_('nevoa.acao', 'Fazer', { revelar: 'Revelar', esconder: 'Esconder' }), lista_('nevoa.forma', 'Pincel', { redondo: 'Redondo', quadrado: 'Quadrado', retangulo: 'Retângulo' })); if (m.nevoa.ligada && F.nevoa.forma !== 'retangulo') campos.push(conta_('nevoa.raio', 'Tamanho [ ]', 'min="0" max="15"')); if (m.nevoa.ligada) campos.push(botao_('cobrir', 'Cobrir tudo'), botao_('descobrir', 'Revelar tudo'), botao_('desligar-nevoa', 'Desligar a névoa')); }
  if (f === 'paredes') { const k = F.parede.modo; dica = MODOS[k][1] + (m.visao.ligada ? '' : ' As paredes só valem para os jogadores com a visão ligada.'); if (!m.visao.ligada) campos.push(botao_('ligar-visao', 'Ligar a visão neste mapa', ' sangue')); campos.push(lista_('parede.modo', 'Pôr', nomes(MODOS, 0))); if (k === 'luz') campos.push(lista_('parede.luz', 'Tipo de luz', nomes(LUZES))); if (k === 'escuro') campos.push(conta_('parede.raio', 'Raio (m)', 'min="1.5" max="90" step="1.5"')); if (['parede', 'curva', 'porta', 'trancada', 'secreta'].includes(k)) campos.push(marca_('parede.grade', 'Encaixar nos cantos da grade <small>(Ctrl inverte)</small>', F.parede.grade)); if (m.paredes.length + m.luzes.length + m.escuros.length) campos.push(botao_('paredes', 'Apagar tudo', ' perigo')); }
  if (f === 'terreno' && m.dificil) campos.push(botao_('terreno', 'Apagar tudo', ' perigo')); if (f === 'inicio' && m.inicio) campos.push(botao_('inicio', 'Tirar a bandeira'));
  const areas = mestre && f === 'area' && m.moldes.length ? `<ul class="mapa-areas">${m.moldes.map(z => { const l = atingidos(m, z, vivos(m)), fora = l.filter(t => !t.part && t.tipo !== 'livre'); return `<li><span><b>${esc(z.nome || FORMAS[z.forma].nome)}</b> <small>${metros(z.metros)}${z.dono ? ` · de ${esc(online(z.dono)?.[1].nome || 'um jogador')}` : ''} · ${l.length ? l.map(t => esc(t.nome)).join(', ') : 'ninguém'}</small></span>${l.some(t => t.part) ? `<button class="btn pequeno" data-acao="m-area" data-uids="${esc(l.map(t => t.part).filter(Boolean).join(','))}" data-fora="${esc(fora.map(t => t.nome).join(', '))}">Atingidos ▸</button>` : ''}<button class="icone-btn" data-acao="mp-ferramenta" data-q="area" data-id="${esc(z.id)}" aria-label="Apagar esta área">✕</button></li>`; }).join('')}</ul>` : '';
  return `<div class="mapa-opcoes"><p class="apagado">${dica}</p>${campos.length ? `<div class="linha">${campos.join('')}</div>` : ''}${areas}</div>`;
}
const corDaqui = papel => (papel === 'mestre' ? COR_MESTRE : corDoJogador(mesa.fichaId));
// Os botões das opções. O que é do jogador vai como pedido ao mestre.
function usarFerramenta(q, id) {
  if (document.querySelector('.mapa-jogador')) {
    const ult = l => l.findLast(x => x.meu)?.id; if (q === 'desfazer') enviarAcaoMapa({ acao: 'apagar-desenho', id: ult(mesa.mapa.desenhos) }); else if (q === 'meus-desenhos') enviarAcaoMapa({ acao: 'apagar-desenho', id: 'todos' }); else if (q === 'ultima-area') enviarAcaoMapa({ acao: 'apagar-area', id: ult(mesa.mapa.moldes) }); else if (q === 'minhas-areas') enviarAcaoMapa({ acao: 'apagar-area', id: 'todas' }); return;
  }
  const m = aberto(); if (!m) return; const semUltimo = l => { const u = l.findLast(x => !x.dono); return l.filter(x => x !== u); }, certo = t => confirm(t);
  if (q === 'desfazer') m.desenhos = semUltimo(m.desenhos); else if (q === 'meus-desenhos') m.desenhos = m.desenhos.filter(x => x.dono); else if (q === 'desenhos') { if (!certo('Apagar os desenhos de todos neste mapa?')) return; m.desenhos = []; }
  else if (q === 'ultima-area') m.moldes = semUltimo(m.moldes); else if (q === 'minhas-areas') m.moldes = m.moldes.filter(x => x.dono); else if (q === 'areas') m.moldes = []; else if (q === 'area') m.moldes = m.moldes.filter(x => x.id !== id);
  else if (q === 'ligar-nevoa' || q === 'desligar-nevoa') m.nevoa.ligada = q === 'ligar-nevoa'; else if (q === 'cobrir') m.nevoa.casas = ''; else if (q === 'descobrir') { const [c, l] = tamanhoEmCasas(m), s = new Set(); for (let i = 0; i <= c; i++) for (let j = 0; j <= l; j++) s.add(j * 1000 + i); m.nevoa.casas = escreverCasas(s); }
  else if (q === 'ligar-visao') m.visao.ligada = true; else if (q === 'paredes') { if (!certo('Apagar todas as paredes, portas, luzes e escuridões deste mapa?')) return; m.paredes = []; m.luzes = []; m.escuros = []; } else if (q === 'terreno') { if (!certo('Apagar todo o terreno difícil deste mapa?')) return; m.dificil = ''; } else if (q === 'inicio') m.inicio = null;
  mexeu(m, { explora: ['ligar-nevoa', 'ligar-visao'].includes(q) }); ctx.render();
}
// Tira do mapa o token ou a imagem solta que está escolhida
function tirar(m) {
  const k = solta ? 'soltas' : 'tokens', x = m.tokens.concat(m.soltas).find(x => x.id === (solta || selecionado)); if (!x || !confirm(`Tirar "${x.nome}" do mapa?`)) return false;
  m[k] = m[k].filter(y => y !== x); solta = selecionado = ''; return true;
}
function trocarFerramenta(f) { F.f = f; ctx.render(); }
// Atalhos do teclado. Devolve true se usou a tecla.
export function teclaMapa(ev) {
  const papel = palcos.jogador?.el.isConnected ? 'jogador' : palcos.mestre?.el.isConnected ? 'mestre' : '', p = palcos[papel], k = ev.key; if (p && papel === 'mestre' && (ev.ctrlKey || ev.metaKey) && !ev.shiftKey && k.toLowerCase() === 'z' && !ev.target.closest?.('input, select, textarea, [contenteditable]')) { desfazer(); return true; }
  if (!p || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.closest?.('input, select, textarea, [contenteditable]')) return false;
  if (k === 'Escape') { if (p.parar()) return true; if (F.f !== 'mover') { trocarFerramenta('mover'); return true; } if (cheia && papel === 'mestre') { cheia = false; ctx.render(); return true; } return false; }
  const f = daMesa(papel).find(x => FERRAMENTAS[x][1] === k.toUpperCase()); if (f) { trocarFerramenta(f); return true; } if (k.toUpperCase() === 'F') { p.tudo(); return true; }
  if ((k === '[' || k === ']') && F.f === 'nevoa') { F.nevoa.raio = numero(F.nevoa.raio + (k === ']' ? 1 : -1), 0, 15); ctx.render(); return true; }
  if (k === 'Delete' && papel === 'mestre' && (solta || selecionado)) { const m = aberto(); if (!tirar(m)) return true; mexeu(m); ctx.render(); return true; }
  return false;
}

export function abaMapa() {
  const m = aberto(); if (!m) return `<section class="painel"><h2 class="faixa sangue">Mapa</h2><p>Envie a imagem de um mapa, ponha os tokens e arraste. Ele começa só para você: um botão mostra ou esconde para os jogadores da mesa online.</p><button class="btn sangue" data-acao="mp-novo">+ Novo mapa</button><p class="apagado" style="margin-top:10px">PNG, JPG ou WEBP. Imagens grandes são reduzidas para ${LADO} pixels de lado.</p></section>`;
  if (!m.tokens.some(t => t.id === F.verComo)) F.verComo = ''; const im = m.soltas.find(s => s.id === solta);
  const v = mostrado()?.id === m.id, outro = !v && mostrado(), tk = vivos(m), sel = tk.find(t => t.id === selecionado), g = m.grade, marca = t => `${t.vez ? '▶ ' : ''}${t.caido ? '✕ ' : ''}${t.oculto ? '◌ ' : ''}`;
  const n = (k, nome, valor, extra) => `<label class="campo"><span>${nome}</span><input type="number" data-mp="${k}" id="mp-${k}" value="${valor}" ${extra}></label>`, check = (k, nome) => `<label class="check"><input type="checkbox" data-mp="${k}" ${g[k] ? 'checked' : ''}><span>${nome}</span></label>`;
  return `<div class="mapa-tela${cheia ? ' cheia' : ''}"><section class="painel">
    <div class="linha mapa-barra"><select data-mp="mapa" aria-label="Mapa em uso">${M().mapas.map(x => `<option value="${esc(x.id)}" ${x === m ? 'selected' : ''}>${esc(x.nome)}${x.id === M().mapaMostrado ? ' (à mostra)' : ''}</option>`).join('')}</select><button class="btn pequeno" data-acao="mp-novo">+ Novo mapa</button><button class="btn pequeno" data-acao="mp-editar">Editar</button>
      <button class="btn pequeno${v ? '' : ' sangue'}" data-acao="mp-mostrar">${v ? 'Esconder dos jogadores' : '👁 Mostrar aos jogadores'}</button>${v ? '' : '<button class="btn pequeno" data-acao="mp-levar" title="Mostra este mapa e traz os agentes para o ponto de início">Levar os jogadores para cá</button>'}</div>
    <p class="mapa-estado" role="status">${v ? `<b class="online-sim">● Os jogadores veem este mapa</b>${mesa.papel === 'mestre' ? '' : ' quando a mesa online estiver aberta'}.` : outro ? `Só você vê este mapa. Os jogadores estão vendo <b>${esc(outro.nome)}</b>.` : 'Só você vê este mapa.'}${F.verComo ? ` <b>Vendo como ${esc(tk.find(t => t.id === F.verComo)?.nome)}.</b> <button class="btn pequeno" data-acao="mp-como" data-id="">Voltar a ver tudo</button>` : ''}</p>
    <div class="linha mapa-barra"><button class="btn pequeno sangue" data-acao="mp-por">+ Tokens</button><button class="btn pequeno" data-acao="mp-solta" data-c="fundo">+ Parte do mapa</button><button class="btn pequeno" data-acao="mp-solta" data-c="objeto">+ Imagem solta</button><button class="btn pequeno${cheia ? ' ativo' : ''}" data-acao="mp-cheia" aria-pressed="${cheia}">⛶ Tela cheia</button><button class="btn pequeno" data-acao="mp-desfazer" title="Desfaz a última mudança sua neste mapa (Ctrl+Z)" ${hist.m === m && hist.pilha.length ? '' : 'disabled'}>↶ Desfazer</button></div>
    ${barraFerramentas('mestre')}${opcoesFerramenta('mestre', m)}
    <div class="mapa-vaga" data-mapa="mestre" style="aspect-ratio:${m.larg}/${m.alt}"></div>
    <details data-guardar-aberto="mapa-grade"><summary>Grade de 1,5 m</summary><div class="linha">${check('ligada', 'Mostrar a grade')}${check('encaixar', 'Encaixar os tokens nos quadrados')}</div>
      <div class="grade c3">${n('casas', 'Quadrados na largura', Math.round(m.larg / g.tam * 100) / 100, 'min="1" max="400" step="any"')}${n('dx', 'Começa a (% de quadrado)', Math.round(g.dx / g.tam * 100), 'min="0" max="99"')}${n('dy', 'Desce (% de quadrado)', Math.round(g.dy / g.tam * 100), 'min="0" max="99"')}</div>
      <div class="grade c3">${n('casasAlt', 'Quadrados na altura', Math.round(m.alt / g.tam * 100) / 100, 'disabled')}<label class="campo"><span>Cor da grade</span><input type="color" data-mp="cor" value="${g.cor || '#ffffff'}"></label><label class="campo"><span>Força da grade</span><input type="range" data-mp="forca" min="10" max="100" value="${Math.round(g.forca * 100)}" ${g.cor ? '' : 'disabled'}></label></div>${g.cor ? '<button class="btn pequeno" data-acao="mp-grade-padrao">Voltar à grade padrão</button>' : ''}</details>
    <details data-guardar-aberto="mapa-visao"><summary>O que os jogadores enxergam</summary>
      <div class="linha">${marca_('nevoa.ligada', '<b>Névoa</b> <small>O mapa começa coberto e você revela.</small>', m.nevoa.ligada, 'mp')}${marca_('nevoa.auto', 'Some por onde os agentes passam', m.nevoa.auto, 'mp')}${m.visao.ligada ? '' : `<label class="campo curto"><span>Até quantos metros</span><input type="number" data-mp="nevoa.raio" id="mp-nevoa-raio" min="1.5" max="90" step="1.5" value="${m.nevoa.raio}"></label>`}</div>
      <div class="linha">${marca_('visao.ligada', '<b>Visão e luz</b> <small>Cada um vê só o que o agente dele enxerga: paredes tapam e o escuro esconde.</small>', m.visao.ligada, 'mp')}<label class="campo"><span>O lugar está</span><select data-mp="visao.ambiente">${opc(AMBIENTES, m.visao.ambiente)}</select></label></div></details>
    <details data-guardar-aberto="mapa-antes"><summary>Deixar pronto na tela dos jogadores</summary><p class="apagado">Manda as imagens deste mapa antes da hora, sem mostrar nada: quando você mostrar, abre na hora.</p><button class="btn pequeno" data-acao="mp-antes" ${mesa.papel === 'mestre' ? '' : 'disabled'}>Mandar as imagens agora</button></details>
  </section>
  <div class="combate-lado" data-guardar-rolagem="mapa-lado"><section class="painel" id="mapa-ficha"><div class="titulo-secao"><h2 class="faixa">${im ? esc(im.nome) : sel ? esc(sel.nome) : 'Tokens'}</h2>${im || sel ? '<button class="icone-btn" data-acao="mp-escolher" data-id="" aria-label="Voltar à lista de tokens">✕</button>' : `<span class="contador">${tk.length}</span>`}</div>
    ${im ? painelSolta(im) : sel ? painelToken(sel) : tk.length ? `<p class="apagado">Clique num token para abrir a ficha.</p><div class="mapa-lista">${tk.map(t => `<button class="btn pequeno" data-acao="mp-escolher" data-id="${esc(t.id)}">${marca(t)}${esc(t.nome)} <small>${nomeTipo[t.tipo]}</small></button>`).join('')}</div><p class="apagado">▶ é a vez · ✕ caiu a 0 PV · ◌ escondido dos jogadores</p>` : '<p class="vazio">Nenhum token neste mapa. Use "+ Tokens".</p>'}${!im && !sel && m.soltas.length ? `<h3 class="titulo-vermelho">Imagens soltas</h3><div class="mapa-lista">${m.soltas.map(s => `<button class="btn pequeno" data-acao="mp-escolher-solta" data-id="${esc(s.id)}">${s.oculto ? '◌ ' : ''}${s.travado ? '🔒 ' : ''}${esc(s.nome)}</button>`).join('')}</div>` : ''}</section></div></div>`;
}
function painelToken(t) {
  const c = M().combate, i = t.part ? c.participantes.findIndex(p => p.uid === t.part) : -1, peer = t.tipo === 'jogador' ? online(t.ref)?.[0] || '' : t.ref;
  const vivo = t.tipo === 'livre' ? null : dep.vivo(i >= 0 ? c.participantes[i] : { uid: '', nome: t.nome, tipo: t.tipo, ref: peer, pv: 0, pvMax: 1, nota: '', condicoes: [], proprias: [] }, fichas());
  return `<div class="linha mapa-barra"><button class="btn pequeno${t.oculto ? ' sangue' : ''}" data-acao="mp-oculto">${t.oculto ? '👁 Revelar' : 'Esconder'}</button>${aberto().visao.ligada ? `<button class="btn pequeno${F.verComo === t.id ? ' ativo' : ''}" data-acao="mp-como" data-id="${F.verComo === t.id ? '' : esc(t.id)}">Ver como ${esc(t.nome)}</button>` : ''}${t.tipo === 'livre' ? `<button class="btn pequeno" data-acao="mp-foto">${t.foto ? 'Trocar a imagem' : 'Pôr uma imagem'}</button>` : ''}<button class="btn pequeno perigo" data-acao="mp-tirar">Tirar do mapa</button></div>
    ${t.andou ? `<p class="mapa-andou">Andou <b class="${t.desl && t.andou > t.desl ? 'passou' : ''}">${metros(t.andou)}</b>${t.desl ? ` de ${metros(t.desl)}` : ''} nesta vez. <button class="btn pequeno" data-acao="mp-zerar">Zerar</button></p>` : ''}
    <div class="grade c2">${['jogador', 'agente'].includes(t.tipo) ? '' : `<label class="campo"><span>Nome no mapa</span><input data-mp="nome" id="mp-nome" maxlength="80" value="${esc(t.nome)}"></label>`}<label class="campo"><span>Tamanho</span><select data-mp="tam">${TAMANHOS_TOKEN.map(n => `<option value="${n}" ${n === t.tam ? 'selected' : ''}>${n === 0.5 ? 'Meio quadrado' : `${n} × ${n}`}${{ 1: ' (Médio)', 2: ' (Grande)', 3: ' (Enorme)', 6: ' (Colossal)' }[n] || ''}</option>`).join('')}</select></label>
      <label class="campo"><span>Luz que leva</span><select data-mp="luz"><option value="">Nenhuma</option>${opc(nomes(LUZES), t.luz)}</select></label>${LUZES[t.luz]?.cone ? `<label class="campo"><span>Aponta para (graus)</span><input type="number" data-mp="dir" id="mp-dir" min="-360" max="360" step="15" value="${t.dir}"></label>` : ''}</div>${marca_('noturna', 'Enxerga no escuro', t.noturna, 'mp')}
    ${i >= 0 ? `<div class="iniciativa">${dep.linha(vivo, i, t.vez, true)}</div>` : ''}${vivo ? dep.ficha(vivo, i >= 0 ? i : 99, fichas()) : ''}`;
}
const painelSolta = s => { const b = (q, n, c = '') => `<button class="btn pequeno${c}" data-acao="mp-imagem-solta" data-q="${q}">${n}</button>`; return `<p class="apagado">Arraste para mover e puxe o canto para mudar o tamanho.</p><div class="linha mapa-barra">${b('girar', '⟳ Girar')}${b('encaixar', 'Encaixar na grade')}${b('frente', 'Para a frente')}${b('travado', s.travado ? '🔓 Destravar' : '🔒 Travar')}${b('oculto', s.oculto ? '👁 Revelar' : 'Esconder', s.oculto ? ' sangue' : '')}${b('camada', s.camada === 'fundo' ? 'Pôr por cima da grade' : 'Pôr como chão')}${b('mostrar', 'Mostrar a todos')}${b('tirar', 'Tirar do mapa', ' perigo')}</div>
  <label class="campo"><span>Nome (só você vê)</span><input data-mp="nomeSolta" id="mp-nome-solta" maxlength="60" value="${esc(s.nome)}"></label>`; };
// Quem pode virar token: um clique põe. Quem já está no mapa aparece com ✓ (ameaça e NPC podem entrar mais de uma vez).
let escondidos = true;
function opcoesToken(m) {
  const c = M().combate; vivos(m); const no = f => m.tokens.filter(f).length, naBatalha = c.participantes.filter(p => !no(t => t.part === p.uid) && (p.tipo !== 'jogador' || mesa.jogadores[p.ref]?.id));
  const jogs = [...Object.values(mesa.jogadores), ...M().jogadores].filter((j, i, l) => j.id && l.findIndex(x => x.id === j.id) === i), b = (k, id, nome, sub, n, unico) => `<button class="cartao" data-acao="mp-token" data-k="${k}" data-id="${esc(id)}" ${n && unico ? 'disabled' : ''}><b>${n ? `✓${unico || n < 2 ? '' : n} ` : '+ '}${esc(nome)}</b><small>${esc(sub)}</small></button>`;
  const grupo = (nome, l) => (l.length ? `<h3 class="titulo-vermelho">${nome}</h3><div class="cartoes">${l.join('')}</div>` : '');
  return `<label class="check"><input type="checkbox" data-mp="escondidos" ${escondidos ? 'checked' : ''}><span><b>Ameaças e NPCs entram escondidos</b> <small>Só você vê, até clicar em Revelar.</small></span></label>
    ${naBatalha.length ? `<h3 class="titulo-vermelho">No combate${c.encontro ? `: ${esc(c.encontro.nome)}` : ''}</h3><button class="btn sangue" data-acao="mp-token" data-k="combate">+ Pôr todos (${naBatalha.length})</button><div class="cartoes" style="margin-top:8px">${naBatalha.map(p => b('part', p.uid, p.nome, nomeTipo[p.tipo], 0)).join('')}</div>` : ''}
    ${grupo('Jogadores da campanha', jogs.map(j => b('jogador', j.id, j.nome, j.online ? 'online' : 'jogador', no(t => t.tipo === 'jogador' && t.ref === j.id), true)))}
    ${grupo('Agentes deste navegador', fichas().map(f => b('agente', f.id, f.nome || 'Agente', 'agente', no(t => t.tipo === 'agente' && t.ref === f.id), true)))}
    ${grupo('Ameaças', M().ameacas.map(a => b('ameaca', a.id, a.nome, a.tamanho, no(t => t.tipo === 'ameaca' && t.ref === a.id))))}
    ${grupo('NPCs', M().npcs.map(n => b('npc', n.id, n.nome, n.ocupacao || 'NPC', no(t => t.tipo === 'npc' && t.ref === n.id))))}
    <h3 class="titulo-vermelho">Marcador solto</h3><div class="linha"><input id="mp-solto" maxlength="80" placeholder="Porta trancada, carro, baú…" aria-label="Nome do marcador" style="flex:1"><button class="btn" data-acao="mp-token" data-k="livre">Pôr</button></div>`;
}
function porToken(m, k, id, perto = palcos.mestre?.centro() || [m.larg / 2, m.alt / 2]) {
  const de = (tipo, ref, nome, tamanho, part = '', sentidos = tipo === 'ameaca' ? dep.fichaDe(ref)?.sentidos : '') => {
    if (m.tokens.length >= LIMITE_TOKENS) return false; const tam = CASAS[tamanho] || 1, [x, y] = lugarLivre(m, tam, perto);
    m.tokens.push({ id: uid(), nome: nome.slice(0, 80), tipo, ref, part, x, y, tam, oculto: ['ameaca', 'npc'].includes(tipo) && escondidos, luz: '', dir: 0, noturna: /no escuro|às cegas/i.test(sentidos), foto: '' }); return true;
  };
  const doCombate = p => de(p.tipo, p.tipo === 'jogador' ? mesa.jogadores[p.ref]?.id || '' : p.ref, p.nome, dep.fichaDe(p.ref)?.tamanho, p.uid), vezes = (ref, nome) => { const n = m.tokens.filter(t => t.ref === ref).length; return nome + (n ? ` ${n + 1}` : ''); };
  if (k === 'combate') return M().combate.participantes.filter(p => !m.tokens.some(t => t.part === p.uid) && (p.tipo !== 'jogador' || mesa.jogadores[p.ref]?.id)).every(doCombate);
  if (k === 'part') { const p = M().combate.participantes.find(x => x.uid === id); return !!p && doCombate(p); }
  if (k === 'livre') return de('livre', '', id, '');
  const o = k === 'jogador' ? [...Object.values(mesa.jogadores), ...M().jogadores].find(j => j.id === id) : k === 'agente' ? fichas().find(f => f.id === id) : k === 'ameaca' ? dep.fichaDe(id) : dep.npcPorId(id);
  return !!o && de(k, id, ['ameaca', 'npc'].includes(k) ? vezes(id, o.nome) : o.nome || 'Agente', o.tamanho || o.ficha?.tamanho);
}
// "Mostrar a todos" vai pela mesma via das ameaças, que aceita imagens menores
const caber = async dados => { if (imagemValida(dados)) return dados; const i = new Image(); i.src = dados; await i.decode(); const k = Math.min(1, 1000 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k; const g = c.getContext('2d'); g.fillStyle = '#0a0709'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.75); };
const medidas = dados => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.onerror = () => erro(new Error('Não consegui abrir a imagem.')); i.src = dados; });
let nova = null; // imagem escolhida na janela: { dados, larg, alt }
const camposVazio = m => `<div class="grade c3"><label class="campo"><span>Quadrados na largura</span><input type="number" id="mp-m-col" min="4" max="150" value="${m ? Math.round(m.larg / m.grade.tam) : 24}"></label><label class="campo"><span>Quadrados na altura</span><input type="number" id="mp-m-lin" min="4" max="150" value="${m ? Math.round(m.alt / m.grade.tam) : 16}"></label><label class="campo"><span>Cor do chão</span><input type="color" id="mp-m-fundo" value="${m?.fundo || '#2b2521'}"></label></div>`;
const janelaMapa = m => { nova = null; abrirModal(m ? 'Editar mapa' : 'Novo mapa', `<label class="campo"><span>Nome (só você vê)</span><input id="mp-m-nome" maxlength="80" value="${esc(m?.nome || '')}" autofocus></label><button class="btn" data-acao="mp-imagem">${m ? 'Trocar a imagem' : 'Escolher a imagem'}</button><div id="mp-m-previa"></div>${m ? (m.img ? '<p class="apagado">Ao trocar a imagem, tudo fica no mesmo lugar proporcional.</p>' : camposVazio(m)) : `<p class="apagado">PNG, JPG ou WEBP. Fica guardada só neste navegador, à parte das fichas.</p><label class="check"><input type="checkbox" id="mp-m-vazio"><span><b>Sem imagem, só a grade</b> <small>Para montar na hora, com desenho e imagens soltas.</small></span></label>${camposVazio()}`}`,
  `${m ? '<button class="btn perigo" data-acao="mp-apagar">Apagar mapa</button>' : ''}<button class="btn fantasma" data-acao="fechar-modal">Cancelar</button><button class="btn sangue" data-acao="mp-salvar" data-id="${esc(m?.id || '')}">Salvar</button>`); };

export function acoesMapa(c, atualizar) {
  ctx = c; const att = () => { anotar(aberto()); atualizar(); }; const doSel = fn => () => { const m = aberto(), t = m?.tokens.find(x => x.id === selecionado); if (t) { fn(m, t); att(); } };
  return {
    'mp-novo': () => { if (M().mapas.length >= LIMITE_MAPAS) return ctx.avisar(`São até ${LIMITE_MAPAS} mapas por campanha.`, true); janelaMapa(null); },
    'mp-editar': () => { if (aberto()) janelaMapa(aberto()); },
    'mp-imagem': async () => {
      const arq = await escolherArquivo('image/png,image/jpeg,image/webp'); if (!arq) return;
      try { const dados = await reduzirImagem(arq, LADO, 0.82), [larg, alt] = await medidas(dados); if (!imagemDeMapa(dados)) throw new Error('Imagem grande demais.'); nova = { dados, larg, alt }; } catch (e) { return ctx.avisar(e.message, true); }
      const c = document.getElementById('mp-m-previa'), n = document.getElementById('mp-m-nome'); if (c) c.innerHTML = `<img class="campanha-capa" src="${nova.dados}" alt="Imagem escolhida" style="margin-top:10px">`; if (n && !n.value) n.value = arq.name.replace(/\.\w+$/, '').slice(0, 80);
    },
    'mp-salvar': async el => {
      const m = M().mapas.find(x => x.id === el.dataset.id), nome = document.getElementById('mp-m-nome')?.value.trim() || 'Mapa', n = nova, campanha = M().campanha, val = id => document.getElementById(id), vazio = !n && (m ? !m.img : val('mp-m-vazio')?.checked), tam = m?.grade.tam || 100, lado = (i, padrao, tem) => (tem && i.value === i.defaultValue ? tem : Math.min(20000, inteiro(i.value, 4, 150, padrao) * tam)), so = vazio && { larg: lado(val('mp-m-col'), 24, m?.larg), alt: lado(val('mp-m-lin'), 16, m?.alt), fundo: val('mp-m-fundo').value }; if (!m && !n && !vazio) return ctx.avisar('Escolha a imagem do mapa.', true);
      let img = m?.img; if (n) { img = novaImagemId(); try { await guardarImagens({ [img]: n.dados }); } catch (e) { console.warn(e); return ctx.avisar('Não consegui guardar a imagem neste navegador. Confira o espaço livre do aparelho.', true); } }
      if (M().campanha !== campanha) return fecharModal(); // trocou de campanha enquanto gravava
      const alvo = m && M().mapas.find(x => x.id === m.id);
      if (!alvo) { const novo = normalizarMapa(vazio ? { nome, ...so, grade: { tam: 100 } } : { nome, img, larg: n.larg, alt: n.alt, grade: { tam: n.larg / 24 } }); M().mapas.push(novo); M().mapa = novo.id; }
      else {
        alvo.nome = nome; const velha = { ...alvo.grade }, refazer = (kx, ky) => { alvo.dificil = repintar(alvo, velha, alvo.dificil, kx, ky); alvo.nevoa.casas = repintar(alvo, velha, alvo.nevoa.casas, kx, ky); pintado = null; };
        if (so) { const mudou = so.larg !== alvo.larg || so.alt !== alvo.alt; Object.assign(alvo, so); if (mudou) { refazer(); for (const t of alvo.tokens) posicionar(alvo, t, t.x, t.y); encaixarTodos(alvo); const saiu = recortarCena(alvo); if (saiu) avisar(`${saiu === 1 ? 'Saiu 1 item que ficou' : `Saíram ${saiu} itens que ficaram`} fora do mapa. Dá para desfazer.`); } } if (n) { const kx = n.larg / alvo.larg, ky = n.alt / alvo.alt, g = alvo.grade; for (const t of alvo.tokens) { t.x *= kx; t.y *= ky; } escalarCena(alvo, kx, ky); g.tam *= kx; g.dx *= kx; g.dy *= kx; Object.assign(alvo, { img, larg: n.larg, alt: n.alt }); refazer(kx, ky); } }
      selecionado = ''; fecharModal(); att();
    },
    'mp-apagar': () => { const m = aberto(), d = M(); if (!m || !confirm(`Apagar o mapa "${m.nome}" e os tokens dele? Não dá para desfazer.`)) return; d.mapas = d.mapas.filter(x => x !== m); d.mapa = d.mapas[0]?.id || ''; if (d.mapaMostrado === m.id) d.mapaMostrado = ''; selecionado = ''; fecharModal(); att(); },
    'mp-mostrar': () => { const m = aberto(), d = M(); if (!m) return; d.mapaMostrado = d.mapaMostrado === m.id ? '' : m.id; att(); },
    'mp-levar': () => {
      const m = aberto(), d = M(), velho = mostrado(), perto = m?.inicio || [m?.larg / 2, m?.alt / 2]; if (!m) return; const ja = (tipo, ref) => m.tokens.some(t => t.tipo === tipo && t.ref === ref);
      for (const t of velho && velho !== m ? velho.tokens.filter(t => PCS.includes(t.tipo)) : []) { if (!ja(t.tipo, t.ref)) { if (m.tokens.length >= LIMITE_TOKENS) break; [t.x, t.y] = lugarLivre(m, t.tam, perto); m.tokens.push(t); } velho.tokens = velho.tokens.filter(x => x !== t); }
      for (const j of Object.values(mesa.jogadores)) if (j.online && j.id && !ja('jogador', j.id)) porToken(m, 'jogador', j.id, perto);
      d.mapaMostrado = m.id; explorar(m, m.tokens.filter(t => PCS.includes(t.tipo) && !t.oculto)); att();
    },
    'mp-antes': () => { const l = imagensDoMapa(aberto()); l.forEach(i => antes.add(i)); const n = mandarMapasAntes(l); ctx.avisar(n ? `Mandando para ${n} ${n === 1 ? 'pessoa' : 'pessoas'}. O mapa continua escondido.` : 'Ninguém está na mesa agora.', !n); },
    'mp-ferr': el => { if (Object.hasOwn(FERRAMENTAS, el.dataset.f)) trocarFerramenta(el.dataset.f); },
    'mp-ferramenta': el => usarFerramenta(el.dataset.q, el.dataset.id),
    'mp-cheia': () => { cheia = !cheia; ctx.render(); },
    'mp-como': el => { F.verComo = el.dataset.id; ctx.render(); },
    'mp-grade-padrao': () => { const m = aberto(); if (m) { m.grade.cor = ''; att(); } },
    'mp-entrar': () => enviarAcaoMapa({ acao: 'entrar' }),
    'mp-solta': async el => {
      const m = aberto(), c = el.dataset.c, arq = m && await escolherArquivo('image/png,image/jpeg,image/webp'); if (!arq) return; if (m.soltas.length >= LIMITES.soltas) return ctx.avisar(`São até ${LIMITES.soltas} imagens soltas por mapa.`, true); const img = novaImagemId(); let l, a;
      try { const dados = await reduzirImagem(arq, c === 'fundo' ? 1800 : 900, 0.85, 'image/webp'); [l, a] = await medidas(dados); if (!imagemDeMapa(dados)) throw new Error('Imagem grande demais.'); await guardarImagens({ [img]: dados }); } catch (e) { return ctx.avisar(e.message, true); }
      const vivo = M().mapas.find(x => x.id === m.id); if (!vivo) return; const [x, y] = palcos.mestre?.centro() || [m.larg / 2, m.alt / 2], s = { id: uid(), nome: arq.name.replace(/\.\w+$/, '').slice(0, 60) || 'Imagem', img, x, y, larg: c === 'fundo' ? Math.min(l, m.larg) : m.grade.tam * 2, prop: a / l, rot: 0, camada: c === 'fundo' ? 'fundo' : 'objeto', oculto: false, travado: false };
      vivo.soltas.push(s); solta = s.id; selecionado = ''; F.f = 'mover'; att();
    },
    'mp-escolher-solta': el => { solta = el.dataset.id; selecionado = ''; ctx.render(); },
    'mp-imagem-solta': async el => {
      const m = aberto(), s = m?.soltas.find(x => x.id === solta), q = el.dataset.q; if (!s) return;
      if (q === 'mostrar') { const dados = await lerImagem(s.img).catch(() => ''), n = dados ? mostrarAosJogadores({ nome: s.nome, descricao: '', imagem: await caber(dados) }) : 0; return ctx.avisar(n ? `"${s.nome}" apareceu na tela de ${n} ${n === 1 ? 'pessoa' : 'pessoas'}.` : 'Ninguém está na mesa agora.', !n); }
      if (q === 'girar') s.rot = (s.rot + 90) % 360; else if (q === 'travado' || q === 'oculto') s[q] = !s[q]; else if (q === 'camada') s.camada = s.camada === 'fundo' ? 'objeto' : 'fundo'; else if (q === 'tirar') { if (!tirar(m)) return; } else if (q === 'frente') m.soltas = [...m.soltas.filter(x => x !== s), s];
      else if (q === 'encaixar') { const g = m.grade, deitada = s.rot % 180; s.larg = deitada ? Math.max(1, Math.round(s.larg * s.prop / g.tam)) * g.tam / s.prop : Math.max(1, Math.round(s.larg / g.tam)) * g.tam; const w = deitada ? s.larg * s.prop : s.larg, h = deitada ? s.larg : s.larg * s.prop, e = (v, t, d) => Math.round((v - t / 2 - d) / g.tam) * g.tam + d + t / 2; s.x = e(s.x, w, g.dx % g.tam); s.y = e(s.y, h, g.dy % g.tam); }
      att();
    },
    'mp-foto': async () => { const arq = await escolherArquivo('image/png,image/jpeg,image/webp'), m = aberto(), t = m?.tokens.find(x => x.id === selecionado); if (!arq || !t) return; try { const f = mini(await reduzirImagem(arq, 400)); t.foto = f.dados || await f.pronta; } catch (e) { return ctx.avisar(e.message, true); } att(); },
    'mp-zerar': doSel((m, t) => { delete t.andou; }),
    'mp-por': () => { const m = aberto(); if (m) abrirModal('Pôr tokens no mapa', `<div id="mp-opcoes">${opcoesToken(m)}</div>`, '<button class="btn sangue" data-acao="fechar-modal">Pronto</button>', true); },
    'mp-token': el => {
      const m = aberto(), i = document.getElementById('mp-solto'), nome = i?.value.trim(); if (!m) return; if (el.dataset.k === 'livre' && !nome) return ctx.avisar('Dê um nome ao marcador.', true);
      if (!porToken(m, el.dataset.k, el.dataset.k === 'livre' ? nome : el.dataset.id)) ctx.avisar(`São até ${LIMITE_TOKENS} tokens por mapa.`, true);
      att(); const c = document.getElementById('mp-opcoes'); if (c) c.innerHTML = opcoesToken(m); // a janela fica aberta para pôr mais
    },
    'mp-escolher': el => { solta = ''; selecionado = el.dataset.id; ctx.render(); },
    'mp-oculto': doSel((m, t) => { t.oculto = !t.oculto; }),
    'mp-tirar': () => { const m = aberto(); if (m && tirar(m)) att(); },
    'mp-desfazer': desfazer,
  };
}
const LIMITE_CAMPO = { 'area.metros': [1.5, 300], 'area.larg': [1.5, 30], 'nevoa.raio': [0, 15], 'parede.raio': [1.5, 90] };
export function campoMapa(el, final) {
  if (el.dataset.mf) { // opções da ferramenta: só deste navegador
    const [a, c] = el.dataset.mf.split('.'), lim = LIMITE_CAMPO[el.dataset.mf], n = Number(el.value); if (lim && (el.value === '' || !Number.isFinite(n))) return 'leve'; F[a][c] = lim ? numero(a === 'nevoa' ? Math.round(n) : n, ...lim) : el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.mf === 'area.forma') F.area.metros = FORMAS[el.value].metros; if (el.dataset.mf === 'parede.modo') palcos.mestre?.parar(); return final && el.matches('select, [type="checkbox"]') ? 'cheio' : 'leve';
  }
  if (el.dataset.mj) { if (!final) return 'leve'; const t = mesa.mapa?.tokens.find(t => t.meu); if (t) enviarAcaoMapa({ acao: 'token', luz: t.luz, dir: t.dir, noturna: t.noturna, [el.dataset.mj]: el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value }); return 'leve'; } // o jogador muda a luz do próprio token
  const k = el.dataset.mp, m = aberto(), g = m?.grade; if (!k) return false;
  if (k === 'escondidos') { escondidos = el.checked; return 'leve'; } if (!m) return 'leve';
  if (k === 'mapa') { if (!final) return 'leve'; M().mapa = el.value; selecionado = solta = ''; dep.gravar(); return 'cheio'; }
  const t = m.tokens.find(x => x.id === selecionado);
  if (k === 'nomeSolta') { const s = m.soltas.find(x => x.id === solta); if (s) s.nome = txt(el.value, 60).trim() || 'Imagem'; if (final) gravar(m); return 'leve'; }
  if (['luz', 'dir', 'noturna'].includes(k)) { if (!final || !t) return 'leve'; Object.assign(t, luzDoToken({ ...t, [k]: el.type === 'checkbox' ? el.checked : k === 'dir' ? Number(el.value) : el.value })); mexeu(m, { explora: PCS.includes(t.tipo) }); return 'cheio'; }
  if (k.includes('.')) { const [a, c] = k.split('.'), n = Number(el.value); if (!final || c === 'raio' && !(n > 0)) return 'leve'; m[a][c] = el.type === 'checkbox' ? el.checked : c === 'raio' ? numero(n, 1.5, 90) : el.value; mexeu(m, { explora: true }); return 'cheio'; }
  if (k === 'cor' || k === 'forca') { if (k === 'cor') g.cor = el.value; else g.forca = numero(Number(el.value) / 100, 0.1, 1); desenharMestre(); if (final) gravar(m); return k === 'cor' ? 'cheio' : 'leve'; }
  if (k === 'nome') { if (t) t.nome = txt(el.value, 80).trim() || '?'; desenharMestre(); if (final) gravar(m); return 'leve'; }
  if (k === 'tam') { if (!final || !t) return 'leve'; t.tam = Number(el.value); posicionar(m, t, t.x, t.y, true); mexeu(m); return 'cheio'; }
  if (k === 'ligada' || k === 'encaixar') g[k] = el.checked;
  else { const v = Number(el.value); if (el.value === '' || !Number.isFinite(v)) return 'leve'; mudarGrade(m, () => { if (k === 'casas') { const px = g.dx / g.tam, py = g.dy / g.tam; g.tam = m.larg / numero(v, 1, 400); g.dx = px * g.tam; g.dy = py * g.tam; } else g[k] = numero(v, 0, 99) / 100 * g.tam; }); }
  if (final) encaixarTodos(m); desenharMestre(); if (final) gravar(m); return 'leve'; // a grade muda na hora, sem redesenhar a página
}

// ---------- o jogador ----------
export const botaoMapa = () => (mesa.mapa ? '<button class="btn" data-acao="mesa-mapa">🗺 Mapa</button>' : '');
export function painelMapa() {
  const m = mesa.mapa, eu = m.tokens.find(t => t.meu), vez = m.tokens.find(t => t.vez); if (!daMesa('jogador').includes(F.f)) F.f = 'mover';
  return `<aside class="mapa-jogador" aria-label="Mapa da mesa"><div class="titulo-secao"><h3>Mapa${vez ? ` <small>${vez.meu ? 'É a sua vez' : `Vez de ${esc(vez.nome)}`}</small>` : ''}</h3><div class="linha">${mesa.fichaId && !eu ? '<button class="btn pequeno sangue" data-acao="mp-entrar">Pôr o meu agente no mapa</button>' : ''}<button class="btn pequeno" data-acao="mesa-mapa">✕ Fechar</button></div></div>
  ${barraFerramentas('jogador')}${opcoesFerramenta('jogador', m)}
  ${eu && m.visao.ligada ? `<div class="linha mapa-eu"><label class="campo"><span>Luz do meu agente</span><select data-mj="luz"><option value="">Nenhuma</option>${opc(nomes(LUZES), eu.luz)}</select></label>${LUZES[eu.luz]?.cone ? `<label class="campo curto"><span>Aponta (graus)</span><input type="number" data-mj="dir" id="mj-dir" min="-360" max="360" step="15" value="${eu.dir}"></label>` : ''}${marca_('noturna', 'Enxergo no escuro', eu.noturna, 'mj')}</div>` : ''}
  <div class="mapa-vaga" data-mapa="jogador"></div></aside>`;
}

// ---------- o mapa na tela ----------
const palcos = {}, imagens = new Map(); // id da imagem → dados (as últimas); '' = não está neste navegador
function imagemDoMestre(id) {
  if (imagens.has(id)) return imagens.get(id); if (imagens.size > LIMITES.soltas + 2) imagens.delete(imagens.keys().next().value);
  imagens.set(id, null); lerImagem(id).catch(() => '').then(v => { imagens.set(id, imagemDeMapa(v)); desenharMestre(); }); return null;
}
const comSinais = l => (l || []).map(c => { const x = CONDICOES.find(k => k.id === c); return x ? [SINAIS[c] || '•', x.nome] : ['✦', c]; });
const SINAIS = { abalado: '😟', agarrado: '✊', alquebrado: '💔', apavorado: '😱', asfixiado: '💨', atordoado: '💫', caido: '⬇', cego: '🙈', confuso: '❓', debilitado: '🥀', doente: '🤒', desprevenido: '😮', 'em-chamas': '🔥', enjoado: '🤢', enlouquecendo: '🌀', enredado: '🕸', envenenado: '🧪', esmorecido: '😞', exausto: '🥵', fascinado: '✨', fatigado: '😓', fraco: '📉', frustrado: '😤', imovel: '⛓', inconsciente: '💤', indefeso: '🏳', lento: '🐌', machucado: '🩹', morrendo: '💀', ofuscado: '😵', paralisado: '🧊', pasmo: '😶', perturbado: '🧠', petrificado: '🗿', sangrando: '🩸', surdo: '🔇', surpreendido: '❗', vulneravel: '🎯' };
function desenharMestre() {
  const m = aberto(), url = m && (m.img ? imagemDoMestre(m.img) : ''); if (!m || !palcos.mestre) return; if (hist.m !== m) anotar(m);
  palcos.mestre.desenhar({ ...m, tokens: vivos(m).map(t => ({ ...t, foto: t.foto?.dados || '', conds: comSinais(t.conds), marcado: t.id === selecionado })), soltas: m.soltas.map(s => ({ ...s, url: imagemDoMestre(s.img), marcado: s.id === solta })), url, falta: url === '' ? 'A imagem deste mapa não está neste navegador. Use Editar para pôr de novo.' : 'Abrindo o mapa…' });
}
const desenhar = {
  mestre: desenharMestre,
  jogador: () => { const m = mesa.mapa; if (m) palcos.jogador.desenhar({ ...m, tokens: m.tokens.map(t => ({ ...t, foto: mesa.mapaFotos[t.foto] || '', conds: comSinais(t.conds) })), soltas: m.soltas.map(s => ({ ...s, url: mesa.mapaImgs[s.img] })), url: mesa.mapaImgs[m.img], falta: 'Recebendo o mapa…' }); },
};
// Ação do mestre no mapa aberto
const no = fn => (...a) => { const m = aberto(); if (m) return fn(m, ...a); }, token = fn => no((m, id, ...a) => { const t = m.tokens.find(x => x.id === id); if (t) fn(m, t, ...a); });
const cheio = (m, k) => m[k].length >= LIMITES[k] && (avisar(`Este mapa já tem ${LIMITES[k]} ${{ paredes: 'paredes', luzes: 'luzes', escuros: 'escuridões', moldes: 'áreas' }[k]}. Apague alguma.`, true), true);
const papeis = {
  mestre: {
    pode: () => true, cor: () => COR_MESTRE, dizer: t => avisar(t, true),
    mover: token((m, t, x, y) => { posicionar(m, t, x, y); passar(m, t); }),
    soltar: token((m, t, x, y, de) => chegar(m, t, x, y, de)),
    voltar: token((m, t, x, y) => { t.x = x; t.y = y; passar(m, t); }),
    clicar: id => { selecionado = id; solta = ''; ctx.render(); if (innerWidth <= 1180 && !cheia) document.getElementById('mapa-ficha')?.scrollIntoView({ block: 'nearest' }); },
    fundo: () => { if (selecionado || solta) { selecionado = solta = ''; ctx.render(); } }, // clicar no vazio solta a escolha: um Delete depois não apaga nada
    clicarSolta: id => { solta = id; selecionado = ''; ctx.render(); },
    solta: no((m, id, muda, fim) => { const s = m.soltas.find(x => x.id === id); if (!s) return; Object.assign(s, muda); if (fim) mexeu(m); }),
    sinal: no((m, k, p, q) => { if (naMesa(m) && (k !== 'regua' || F.regua.mostrar || !p)) mandarSinal({ k, p, q }); }),
    desenho: no((m, d) => { const x = desenhoRecebido(d); if (!x) return; if (cheioDeDesenho(m, x)) return avisar('Há desenhos demais neste mapa. Apague alguns.', true); m.desenhos.push(x); mexeu(m); if (m.desenhos.filter(x => !x.dono).length === 1) ctx.render(); }), // o primeiro traço traz os botões de apagar
    apagarDesenho: no((m, id) => { m.desenhos = m.desenhos.filter(x => x.id !== id); mexeu(m); }),
    area: no((m, z) => { const x = moldeRecebido(z); if (!x || cheio(m, 'moldes')) return; m.moldes.push(x); mexeu(m); ctx.render(); }),
    porta: no((m, id, q) => {
      const w = m.paredes.find(x => x.id === id); if (!w) return;
      if (q === 'abrir') { if (w.trancada && !w.aberta) return avisar('Porta trancada. Dois cliques destrancam.'); w.aberta = !w.aberta; } else if (q === 'secreta') w.secreta = !w.secreta; else { w.trancada = !w.trancada; if (w.trancada) w.aberta = false; avisar(w.trancada ? 'Porta trancada.' : 'Porta destrancada.'); }
      mexeu(m, { explora: true });
    }),
    parede: no((m, pts, o) => { if (cheio(m, 'paredes')) return; const g = pts.length > 2 ? { g: uid() } : {}, l = pts.slice(1).map((b, i) => ({ id: uid(), a: pts[i], b, ...o, ...g })), primeira = !m.paredes.length; m.paredes.push(...l.slice(0, LIMITES.paredes - m.paredes.length)); mexeu(m); if (primeira) ctx.render(); }),
    luz: no((m, p, mirar, parcial) => { if (!mirar) { if (cheio(m, 'luzes')) return; m.luzes.push({ id: uid(), x: p[0], y: p[1], tipo: F.parede.luz, dir: 0 }); return mexeu(m, { explora: true }); } const l = m.luzes.at(-1); if (!l) return; l.dir = Math.round(Math.atan2(p[1] - l.y, p[0] - l.x) * 180 / Math.PI); if (parcial) desenharMestre(); else mexeu(m, { explora: true }); }),
    escuro: no((m, p) => { if (cheio(m, 'escuros')) return; m.escuros.push({ id: uid(), x: p[0], y: p[1], r: F.parede.raio }); mexeu(m); }),
    apagar: no((m, k, id) => { const x = m[k].find(y => y.id === id); m[k] = m[k].filter(y => y !== x && !(x?.g && y.g === x.g)); mexeu(m, { explora: true }); }),
    inicio: no((m, p) => { m.inicio = p; mexeu(m); ctx.render(); }),
    medirGrade: no((m, tam, dx, dy) => { mudarGrade(m, g => Object.assign(g, { tam, dx, dy })); encaixarTodos(m); F.f = 'mover'; mexeu(m); ctx.render(); avisar('Grade ajustada. Se faltar um tico, acerte em "Grade de 1,5 m".'); }),
    pintarNevoa: no((m, ks, revela) => { if (!m.nevoa.ligada) return; const s = new Set(lerCasas(m.nevoa.casas)); for (const k of ks) if (revela) s.add(k); else s.delete(k); m.nevoa.casas = escreverCasas(s); desenharMestre(); }),
    pintarTerreno: no((m, k, por) => { const s = new Set(lerCasas(m.dificil)); if (por) s.add(k); else s.delete(k); m.dificil = escreverCasas(s); desenharMestre(); }),
    fimPintar: no(m => { if (F.f === 'nevoa' && !m.nevoa.ligada) return avisar('Ligue a névoa neste mapa primeiro.', true); mexeu(m); }),
  },
  jogador: {
    pode: t => t.meu, cor: () => corDaqui('jogador'), dizer: t => avisar(t, true),
    mover: (id, x, y) => { if (!sigilo(mesa.mapa)) enviarMovimento({ id, x, y }); },
    soltar: (id, x, y) => { const m = mesa.mapa, t = m?.tokens.find(x => x.id === id); if (!t) return; posicionar(m, t, x, y, true); enviarMovimento({ id, x: t.x, y: t.y, fim: true }); desenhar.jogador(); },
    voltar: (id, x, y) => enviarMovimento({ id, x, y, fim: true }),
    clicar: () => {}, sinal: (k, p, q) => { if (mesa.fichaId) mandarSinal({ k, p, q }); },
    desenho: d => enviarAcaoMapa({ acao: 'desenho', d }), apagarDesenho: id => enviarAcaoMapa({ acao: 'apagar-desenho', id }), area: z => enviarAcaoMapa({ acao: 'area', z }), porta: id => enviarAcaoMapa({ acao: 'porta', id }),
  },
};
// Chamado depois de cada redesenho da página: põe o mapa de volta no lugar dele
export function montarMapas() {
  for (const v of document.querySelectorAll('.mapa-vaga')) { const k = v.dataset.mapa; palcos[k] ||= criarPalco(k, papeis[k]); v.append(palcos[k].el); desenhar[k](); }
  for (const b of document.querySelectorAll('.mapa-ferramentas .ativo')) { const f = b.parentNode; f.scrollLeft = b.offsetLeft - f.offsetLeft - (f.clientWidth - b.offsetWidth) / 2; } // no celular a fileira rola: a escolhida fica à vista
}
