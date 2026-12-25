// campanha.js — Minhas campanhas: cartões, trocar de campanha, jogadores, sessões, lixeira, exportar e importar.
// A campanha ABERTA é a própria Área do Mestre (mestre.campanha diz qual é). As fechadas ficam guardadas à parte.
// O Livro de homebrews é um só: não troca com a campanha.
import { esc, uid, avisar, baixarArquivo, escolherArquivo, reduzirImagem } from './util.js?v=0.84.1';
import { abrirModal, fecharModal } from './rolagem.js?v=0.84.1';
import { imagensDoMapa } from './cenario.js?v=0.84.1';
import { cartoesCru, lerCartoes, salvarCartoes, lerFechada, temFechada, trocarMestre, copiaDeAntes, lerCopiaDeAntes, apagarCopiaDeAntes, lerCopia, salvarCopia, lerImagens, guardarImagens, novaImagemId } from './armazenamento.js?v=0.84.1';
import { codigoGuardadoDoMestre, fecharMesa, imagemDeMapa, imagemValida, linkConvite, mesa, normalizarCodigo, resumoRecebido, rolagemRecebida } from './mesa.js?v=0.84.1';

const DIA = 86_400_000, LIMITE = 50, TIPO = 'fichaoculta-campanha';
const ROLAGENS_SESSAO = 150, SESSOES_COM_ROLAGENS = 20; // o navegador guarda cerca de 5 MB: sessão antiga fica com o resumo e os totais
const txt = (v, m) => (typeof v === 'string' ? v : '').slice(0, m), n0 = v => Math.max(0, Number(v) || 0), lista = v => (Array.isArray(v) ? v : []);
const data = ms => new Date(ms).toLocaleDateString('pt-BR'), hora = ms => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const duracao = ms => { const m = Math.max(0, Math.round(ms / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
const qtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// ---------- o que entra no material da campanha (chamado por normalizarMestre) ----------
export function normalizarSessao(s) {
  if (!s || typeof s !== 'object') return null;
  const rolagens = lista(s.rolagens).slice(0, ROLAGENS_SESSAO).map(x => ({ ...rolagemRecebida(x), ...(x?.escondida ? { escondida: true } : {}) }));
  return { id: txt(s.id, 60) || uid(), titulo: txt(s.titulo, 120), inicio: n0(s.inicio), fim: n0(s.fim), resumo: txt(s.resumo, 20000),
    jogadores: [...new Set(lista(s.jogadores).map(x => txt(x, 80)).filter(Boolean))].slice(0, 40), rolagens, total: Math.max(n0(s.total), rolagens.length), criticos: n0(s.criticos) };
}
export const camposDaCampanha = m => ({
  campanha: txt(m.campanha, 60),
  jogadores: lista(m.jogadores).filter(j => j && typeof j === 'object').slice(0, 40).map(j => ({ ...resumoRecebido(j), visto: n0(j.visto) })),
  sessao: normalizarSessao(m.sessao),
  sessoes: lista(m.sessoes).slice(0, 300).map(normalizarSessao).filter(Boolean).map((s, i) => (i < SESSOES_COM_ROLAGENS ? s : { ...s, rolagens: [] })),
});

// ---------- cartões ----------
const contar = m => ({ sessoes: lista(m?.sessoes).length, jogadores: lista(m?.jogadores).length, ameacas: lista(m?.ameacas).length, npcs: lista(m?.npcs).length, encontros: lista(m?.encontros).length, mapas: lista(m?.mapas).length, casos: lista(m?.casos).length });
const cartao = c => ({ id: txt(c?.id, 60) || uid(), nome: txt(c?.nome, 80).trim() || 'Campanha sem nome', sinopse: txt(c?.sinopse, 600), capa: imagemValida(c?.capa), codigo: normalizarCodigo(c?.codigo),
  criada: n0(c?.criada) || Date.now(), ultima: n0(c?.ultima), arquivada: c?.arquivada === true, apagada: n0(c?.apagada), conta: Object.fromEntries(Object.entries(contar()).map(([k]) => [k, n0(c?.conta?.[k])])) });
let lido = null, guardados = []; // a tela redesenha muito e a lista tem as capas: só relê quando o texto muda
const cartoes = () => { const t = cartoesCru(); if (t !== lido) { lido = t; guardados = lerCartoes().filter(c => typeof c?.id === 'string' && c.id).map(cartao); } return guardados; };

let dep = null; // { pegar, trocar, gravar, normalizar, emDia, htmlFeed, recursos } da Área do Mestre
const temMaterial = m => Object.values(contar(m)).some(Boolean) || !!(m.notas.length || m.homebrews.length || m.combate.participantes.length || m.dados.length);
// Garante o cartão da campanha aberta. Na primeira vez, o que já existia vira "Minha campanha", com uma cópia de segurança antes.
export function garantirCampanha() {
  const m = dep.pegar(), l = cartoes(); if (m.campanha && l.some(c => c.id === m.campanha && !c.apagada)) return;
  // um site antigo regrava sem dizer qual é a campanha: a aberta é a que não está guardada à parte
  const c = l.find(x => !x.apagada && !temFechada(x.id)) || cartao({ id: m.campanha, nome: 'Minha campanha', codigo: codigoGuardadoDoMestre() });
  if (!l.length && temMaterial(m) && !copiaDeAntes()) salvarCopia({ feito: 0, ...lerCopia(), lembrar: 1 }); // não coube: pede o backup em arquivo
  m.campanha = c.id; if (!l.some(x => x.id === c.id)) salvarCartoes([c, ...l]);
}
export function ligarCampanhas(d) {
  dep = d; const m = dep.pegar(), antes = m.campanha; if (cartoes().length || temMaterial(m)) garantirCampanha(); if (m.campanha !== antes) dep.gravar();
  const velhas = cartoes().filter(c => c.apagada && Date.now() - c.apagada > 30 * DIA); if (velhas.length) apagarDeVez(velhas.map(c => c.id));
  const copia = lerCopiaDeAntes(); if (copia && Date.now() - n0(copia.em) > 30 * DIA) apagarCopiaDeAntes();
}
const apagarDeVez = ids => trocarMestre({ cartoes: cartoes().filter(c => !ids.includes(c.id)), fechadas: Object.fromEntries(ids.map(id => [id, null])) });
export const campanhaAberta = () => cartoes().find(c => c.id === dep.pegar().campanha) || cartao({ id: dep.pegar().campanha, nome: 'Minha campanha' });
const mudarCartao = (id, novo) => salvarCartoes(cartoes().map(c => (c.id === id ? cartao({ ...c, ...novo }) : c)));
export const codigoDaCampanha = () => campanhaAberta().codigo;
export const guardarCodigo = codigo => { garantirCampanha(); if (codigo && codigo !== codigoDaCampanha()) mudarCartao(dep.pegar().campanha, { codigo }); };

// Fecha a campanha aberta e abre outra, numa gravação só: ou muda tudo, ou nada
function abrir(id, material, mexer = l => l) {
  if (!dep.emDia()) { avisar('Outra aba abriu outra campanha. Confira e tente de novo.', true); return false; }
  garantirCampanha(); const { homebrews, ...sai } = dep.pegar(), entra = dep.normalizar({ ...material, homebrews, campanha: id });
  const l = mexer(cartoes().map(c => (c.id === sai.campanha ? { ...c, conta: contar(sai) } : c)));
  if (!trocarMestre({ mestre: entra, cartoes: l, fechadas: { [sai.campanha]: sai, [id]: null } })) { avisar('Não coube neste navegador. Nada foi trocado. Faça um backup e apague o que não usa.', true); return false; }
  if (mesa.papel === 'mestre') fecharMesa();
  dep.trocar(entra); return true;
}
const podeFechar = () => { const s = dep.pegar().sessao, on = mesa.papel === 'mestre'; return !(s || on) || confirm(`${on ? 'A mesa online desta campanha vai ser fechada. ' : ''}${s ? 'A sessão em andamento fica parada até você voltar aqui e encerrar. ' : ''}Continuar?`); };

// ---------- jogadores e sessões (dados que chegam da mesa) ----------
export function jogadorNaCampanha(resumo) {
  const m = dep.pegar(), j = { ...resumo, visto: Date.now() }, mesmo = x => (j.id ? x.id === j.id : x.nome === j.nome);
  m.jogadores = [j, ...m.jogadores.filter(x => !mesmo(x))].slice(0, 40);
  if (m.sessao && !m.sessao.jogadores.includes(j.nome)) m.sessao.jogadores.push(j.nome);
}
export function rolagemNaSessao(item) {
  const s = dep.pegar().sessao; if (!s) return false;
  s.rolagens = [item, ...s.rolagens].slice(0, ROLAGENS_SESSAO); s.total++; if (item.critico) s.criticos++;
  return true;
}
export const botaoSessao = () => { const s = dep.pegar().sessao; return s ? `<button class="btn pequeno sangue" data-acao="cp-sessao-fim">■ Encerrar sessão <small>desde ${hora(s.inicio)}</small></button>` : '<button class="btn pequeno" data-acao="cp-sessao">▶ Começar sessão</button>'; };

// ---------- telas ----------
const capa = c => (c.capa ? `<img class="campanha-capa" src="${esc(c.capa)}" alt="">` : `<div class="campanha-capa sem-capa" aria-hidden="true">${esc([...c.nome][0].toUpperCase())}</div>`);
const resumoConta = k => [[k.sessoes, 'sessão', 'sessões'], [k.jogadores, 'jogador', 'jogadores'], [k.ameacas, 'ameaça', 'ameaças'], [k.npcs, 'NPC', 'NPCs'], [k.encontros, 'encontro', 'encontros'], [k.mapas, 'mapa', 'mapas'], [k.casos, 'caso', 'casos']].filter(([n]) => n).map(x => qtd(...x)).join(' · ') || 'Ainda vazia';
function cartaoCampanha(c) {
  const m = dep.pegar(), aberta = c.id === m.campanha, b = (acao, nome, classe = '') => `<button class="btn pequeno ${classe}" data-acao="${acao}" data-id="${esc(c.id)}">${nome}</button>`;
  return `<article class="painel campanha${aberta ? ' aberta' : ''}">${capa(c)}<div class="titulo-secao"><h2>${esc(c.nome)}</h2>${aberta ? '<span class="etiqueta">● aberta</span>' : ''}</div>
    ${c.sinopse ? `<p class="campanha-sinopse">${esc(c.sinopse)}</p>` : ''}<p class="apagado">${resumoConta(aberta ? contar(m) : c.conta)}<br>${c.ultima ? `Última sessão: ${data(c.ultima)}` : `Criada em ${data(c.criada)}`}</p>
    <div class="linha" style="flex-wrap:wrap">${aberta ? '<a class="btn pequeno sangue" href="#/mestre">Continuar</a>' : b('cp-abrir', 'Abrir', 'sangue')}${b('cp-editar', 'Editar')}${b('cp-duplicar', 'Duplicar')}${b('cp-exportar', 'Exportar')}${b('cp-arquivar', c.arquivada ? 'Desarquivar' : 'Arquivar')}${b('cp-apagar', 'Excluir', 'perigo')}</div></article>`;
}
export function telaCampanhas() {
  garantirCampanha(); const l = cartoes(), ativa = dep.pegar().campanha, vivas = l.filter(c => !c.apagada).sort((a, b) => (b.id === ativa) - (a.id === ativa) || Math.max(b.ultima, b.criada) - Math.max(a.ultima, a.criada));
  const arquivadas = vivas.filter(c => c.arquivada && c.id !== ativa), lixo = l.filter(c => c.apagada), antes = lerCopiaDeAntes(), dobra = (k, nome, corpo) => `<details class="painel" data-guardar-aberto="${k}" style="margin-top:14px"><summary>${nome}</summary>${corpo}</details>`;
  return `<div class="pagina pagina-campanhas"><div class="titulo-secao"><h1 class="faixa sangue">Minhas campanhas</h1><div class="linha"><button class="btn sangue" data-acao="cp-nova">+ Nova campanha</button><button class="btn" data-acao="cp-importar">Importar</button><a class="btn fantasma" href="#/mestre">Voltar</a></div></div>
    <p class="apagado">Cada campanha tem as próprias ameaças, NPCs, encontros, mapas, casos, notas, cenas, combate, jogadores e link. O Livro de homebrews é um só para todas. Tudo fica neste navegador: para levar a outro aparelho, exporte.</p>
    <div class="campanhas">${vivas.filter(c => !arquivadas.includes(c)).map(cartaoCampanha).join('')}</div>
    ${arquivadas.length ? dobra('cp-arquivadas', `Arquivadas (${arquivadas.length})`, `<div class="campanhas">${arquivadas.map(cartaoCampanha).join('')}</div>`) : ''}
    ${lixo.length ? dobra('cp-lixeira', `Lixeira (${lixo.length})`, `<p class="apagado">Cada campanha excluída fica aqui por 30 dias.</p>${lixo.map(c => `<div class="hab linha"><span style="flex:1"><b>${esc(c.nome)}</b> <small class="apagado">excluída em ${data(c.apagada)} · ${resumoConta(c.conta)}</small></span><button class="btn pequeno" data-acao="cp-restaurar" data-id="${esc(c.id)}">Restaurar</button><button class="btn pequeno perigo" data-acao="cp-de-vez" data-id="${esc(c.id)}">Apagar de vez</button></div>`).join('')}`) : ''}
    ${antes ? `<section class="painel" style="margin-top:14px"><p style="margin-top:0"><b>Cópia de antes das campanhas (${data(antes.em)}).</b> É a sua Área do Mestre como estava antes desta novidade. Some sozinha depois de 30 dias.</p><div class="linha"><button class="btn pequeno" data-acao="cp-antes">Baixar</button><button class="btn pequeno fantasma" data-acao="cp-antes-apagar">Apagar</button></div></section>` : ''}</div>`;
}
const cartaoSessao = s => `<article class="hab sessao"><div class="titulo-secao"><b>${esc(s.titulo || 'Sessão')}</b><span class="apagado">${data(s.inicio)} · ${duracao(s.fim - s.inicio)}</span></div>
  <p class="apagado">${s.jogadores.length ? `Jogaram: ${s.jogadores.map(esc).join(', ')}. ` : ''}${qtd(s.total, 'rolagem', 'rolagens')}${s.criticos ? `, ${qtd(s.criticos, 'crítico', 'críticos')}` : ''}.</p>
  ${s.resumo ? `<p class="sessao-resumo">${esc(s.resumo)}</p>` : ''}
  ${s.rolagens.length ? `<details data-guardar-aberto="sessao-${esc(s.id)}"><summary>Ver rolagens${s.total > s.rolagens.length ? ` (${s.rolagens.length} de ${s.total})` : ''}</summary>${dep.htmlFeed(s.rolagens)}</details>` : ''}
  <div class="linha fim"><button class="btn pequeno" data-acao="cp-sessao-editar" data-id="${esc(s.id)}">Editar resumo</button><button class="btn pequeno perigo" data-acao="cp-sessao-apagar" data-id="${esc(s.id)}">Apagar</button></div></article>`;
export function abaCampanha() {
  garantirCampanha(); const m = dep.pegar(), c = campanhaAberta(), on = new Set(Object.values(mesa.jogadores).filter(j => j.online).map(j => j.id || j.nome));
  return `<section class="painel campanha-topo">${capa(c)}<div><h2 class="faixa sangue">${esc(c.nome)}</h2>${c.sinopse ? `<p class="campanha-sinopse">${esc(c.sinopse)}</p>` : ''}
      <div class="linha" style="flex-wrap:wrap">${botaoSessao()}<button class="btn pequeno" data-acao="cp-editar" data-id="${esc(c.id)}">Editar</button><a class="btn pequeno" href="#/mestre/campanhas">Trocar de campanha</a></div>
      ${c.codigo ? `<label class="campo" style="margin-top:12px"><span>Link dos jogadores (é sempre o mesmo)</span><input readonly id="cp-link" value="${esc(linkConvite(c.codigo))}"></label><div class="linha"><button class="btn pequeno" data-acao="cp-link">Copiar link</button><small class="apagado">Funciona quando a mesa online está aberta.</small></div>` : '<p class="apagado">O link fixo dos jogadores aparece aqui depois que você abrir a mesa online uma vez.</p>'}</div></section>
  <section class="painel"><div class="titulo-secao"><h2 class="faixa">Jogadores</h2><span class="contador">${m.jogadores.length}</span></div>
    ${m.jogadores.length ? `<div class="grade c2">${m.jogadores.map(j => `<div class="hab jogador-mesa"><span class="meta">${on.has(j.id || j.nome) ? '<span class="online-sim">● online</span>' : `<span class="online-nao">visto em ${data(j.visto)}</span>`}</span>${dep.recursos(j)}<div class="linha fim"><button class="btn pequeno fantasma" data-acao="cp-jogador-tirar" data-id="${esc(j.id || j.nome)}">Tirar da lista</button></div></div>`).join('')}</div>` : '<p class="vazio">Quem entrar na mesa online desta campanha aparece aqui, com o último estado da ficha, mesmo depois de sair.</p>'}</section>
  <section class="painel"><div class="titulo-secao"><h2 class="faixa">Sessões</h2><span class="contador">${m.sessoes.length}</span></div>
    ${m.sessao ? `<p><b>Sessão em andamento</b> desde ${hora(m.sessao.inicio)} de ${data(m.sessao.inicio)}: ${qtd(m.sessao.total, 'rolagem', 'rolagens')}${m.sessao.jogadores.length ? `, com ${m.sessao.jogadores.map(esc).join(', ')}` : ''}.</p>` : ''}
    ${m.sessoes.length ? m.sessoes.map(cartaoSessao).join('') : m.sessao ? '' : '<p class="vazio">"Começar sessão" passa a guardar quem jogou e as rolagens. Ao encerrar, você escreve o resumo.</p>'}</section>`;
}

// ---------- janelas ----------
const val = id => document.getElementById(id)?.value || '', rodape = (acao, nome) => `<button class="btn fantasma" data-acao="fechar-modal">Cancelar</button><button class="btn sangue" data-acao="${acao}">${nome}</button>`;
let form = null; // { id, capa } da janela de criar e editar
const htmlCapa = () => `${form.capa ? `<img class="campanha-capa" src="${esc(form.capa)}" alt="Capa escolhida">` : ''}<div class="linha"><button class="btn pequeno" data-acao="cp-capa">${form.capa ? 'Trocar capa' : 'Escolher capa'}</button>${form.capa ? '<button class="btn pequeno fantasma" data-acao="cp-capa-tirar">Tirar capa</button>' : ''}</div>`;
function abrirForm(c) {
  form = { id: c?.id || '', capa: c?.capa || '' };
  abrirModal(c ? 'Editar campanha' : 'Nova campanha', `<label class="campo"><span>Nome</span><input id="cp-nome" maxlength="80" value="${esc(c?.nome || '')}" autofocus></label><label class="campo"><span>Sinopse</span><textarea id="cp-sinopse" maxlength="600" rows="4" placeholder="Do que trata, em poucas linhas">${esc(c?.sinopse || '')}</textarea></label><div id="cp-capa-form">${htmlCapa()}</div>
    ${c ? '' : '<p class="apagado">Ela começa vazia e abre em seguida. A campanha de agora fica guardada.</p>'}`, rodape('cp-salvar', c ? 'Salvar' : 'Criar e abrir'));
}
function abrirResumo(s, encerrar) {
  abrirModal(encerrar ? 'Encerrar sessão' : 'Editar sessão', `${encerrar ? `<p style="margin-top:0">${duracao(Date.now() - s.inicio)} de sessão, ${qtd(s.total, 'rolagem', 'rolagens')}${s.jogadores.length ? `, com ${s.jogadores.map(esc).join(', ')}` : ''}.</p>` : ''}<label class="campo"><span>Nome da sessão</span><input id="cp-s-titulo" maxlength="120" value="${esc(s.titulo || `Sessão ${dep.pegar().sessoes.length + 1}`)}"></label><label class="campo"><span>Resumo</span><textarea id="cp-s-resumo" rows="7" maxlength="20000" placeholder="O que aconteceu, o que ficou em aberto">${esc(s.resumo)}</textarea></label><input type="hidden" id="cp-s-id" value="${encerrar ? '' : esc(s.id)}">`,
    `${encerrar ? '<button class="btn perigo" data-acao="cp-sessao-descartar">Descartar</button>' : ''}${rodape('cp-sessao-salvar', encerrar ? 'Encerrar e guardar' : 'Salvar')}`);
}
let chegou = null; // campanha lida de um arquivo, esperando o "Importar"
// Aceita a campanha exportada e o "Backup do mestre" (que vira uma campanha nova). Devolve false se o arquivo for outra coisa.
export function abrirArquivoCampanha(j) {
  if (![TIPO, 'fichaoculta-mestre'].includes(j?.tipo) || !j.mestre || typeof j.mestre !== 'object') return false;
  const material = dep.normalizar(j.mestre), tem = new Set(dep.pegar().homebrews.map(h => h.id)), novos = material.homebrews.filter(h => !tem.has(h.id));
  chegou = { material, novos, imagens: j.imagens && typeof j.imagens === 'object' ? j.imagens : {}, cartao: cartao({ nome: 'Campanha importada', ...j.campanha, id: '', apagada: 0, arquivada: false }) };
  abrirModal('Importar campanha', `<p style="margin-top:0"><b>${esc(chegou.cartao.nome)}</b><br>${resumoConta(contar(material))}</p>${novos.length ? `<label class="check"><input type="checkbox" id="cp-hbs" checked><span>Trazer também ${qtd(novos.length, 'homebrew que não está', 'homebrews que não estão')} no seu livro</span></label>` : ''}<p class="apagado">Ela entra como uma campanha nova. Nada do que está aqui é trocado.</p>`, rodape('cp-importar-ok', 'Importar'));
  return true;
}
const materialDe = id => { if (id === dep.pegar().campanha) return dep.pegar(); const m = lerFechada(id); return m && dep.normalizar(m); };

export function acoesCampanha(ctx, att) {
  const achar = el => cartoes().find(c => c.id === el.dataset.id), sessao = id => dep.pegar().sessoes.find(s => s.id === id);
  const cabe = () => cartoes().length < LIMITE || (ctx.avisar(`São até ${LIMITE} campanhas, contando a lixeira.`, true), false);
  const irParaMestre = () => { if (location.hash === '#/mestre') ctx.render(); else location.hash = '#/mestre'; };
  const guardada = (ok, msg) => { ctx.render(); ctx.avisar(ok ? msg : 'Não coube neste navegador. Nada foi trocado.', !ok); return ok; };
  return {
    'cp-nova': () => { if (cabe()) abrirForm(null); },
    'cp-editar': el => { const c = achar(el); if (c) abrirForm(c); },
    'cp-capa': async () => {
      const arq = await escolherArquivo('image/*'), meu = form; if (!arq || !meu) return;
      try { meu.capa = await reduzirImagem(arq, 640, 0.8); } catch (e) { return ctx.avisar(e.message, true); }
      const caixa = document.getElementById('cp-capa-form'); if (form === meu && caixa) caixa.innerHTML = htmlCapa();
    },
    'cp-capa-tirar': () => { form.capa = ''; document.getElementById('cp-capa-form').innerHTML = htmlCapa(); },
    'cp-salvar': () => {
      const dados = { nome: val('cp-nome').trim(), sinopse: val('cp-sinopse').trim(), capa: form.capa }; if (!dados.nome) return ctx.avisar('Dê um nome à campanha.', true);
      if (form.id) { garantirCampanha(); if (guardada(mudarCartao(form.id, dados), 'Campanha salva.')) fecharModal(); return; }
      if (!podeFechar()) return; const c = cartao(dados);
      if (abrir(c.id, { aba: 'campanha' }, l => [...l, c])) { fecharModal(); irParaMestre(); ctx.avisar(`${c.nome} criada e aberta.`); }
    },
    'cp-abrir': el => {
      const c = achar(el), m = c && materialDe(c.id); if (!c || c.id === dep.pegar().campanha) return ctx.render();
      if (!m) return ctx.avisar('Não achei o material desta campanha neste navegador.', true);
      if (podeFechar() && abrir(c.id, m, l => l.map(x => (x.id === c.id ? { ...x, arquivada: false } : x)))) { irParaMestre(); ctx.avisar(`${c.nome} aberta.`); }
    },
    'cp-duplicar': el => {
      const c = achar(el), m = c && materialDe(c.id); if (!m || !cabe()) return; const novo = cartao({ ...c, id: '', nome: `${c.nome.slice(0, 72)} (cópia)`, codigo: '', criada: 0, ultima: 0, arquivada: false });
      const { homebrews: _, ...material } = { ...m, campanha: novo.id, jogadores: [], sessao: null, sessoes: [], combate: {} }; novo.conta = contar(material);
      guardada(trocarMestre({ cartoes: [...cartoes(), novo], fechadas: { [novo.id]: material } }), 'Cópia criada com o material, sem os jogadores e as sessões.');
    },
    'cp-arquivar': el => { const c = achar(el); if (!c) return; if (!c.arquivada && c.id === dep.pegar().campanha) return ctx.avisar('Abra outra campanha antes de arquivar esta.', true); guardada(mudarCartao(c.id, { arquivada: !c.arquivada }), c.arquivada ? 'Campanha de volta à lista.' : 'Campanha arquivada.'); },
    'cp-apagar': el => {
      const c = achar(el); if (!c || !confirm(`Excluir "${c.nome}"? Ela fica na lixeira por 30 dias.`)) return;
      const marcar = l => l.map(x => (x.id === c.id ? { ...x, apagada: Date.now(), arquivada: false } : x));
      if (c.id !== dep.pegar().campanha) return guardada(salvarCartoes(marcar(cartoes())), 'Campanha na lixeira.');
      if (!podeFechar()) return;
      const outra = cartoes().filter(x => !x.apagada && x.id !== c.id && temFechada(x.id)).sort((a, b) => a.arquivada - b.arquivada || b.ultima - a.ultima)[0], nova = outra || cartao({ nome: 'Nova campanha' });
      if (abrir(nova.id, outra ? lerFechada(outra.id) : {}, l => marcar(outra ? l.map(x => (x.id === outra.id ? { ...x, arquivada: false } : x)) : [...l, nova]))) { ctx.render(); ctx.avisar(`${c.nome} foi para a lixeira. Agora está aberta: ${nova.nome}.`); }
    },
    'cp-restaurar': el => { const c = achar(el); if (c) guardada(mudarCartao(c.id, { apagada: 0 }), `${c.nome} voltou para a lista.`); },
    'cp-de-vez': el => { const c = achar(el); if (c?.apagada && confirm(`Apagar "${c.nome}" de vez? Não dá para desfazer.`)) guardada(apagarDeVez([c.id]), 'Campanha apagada.'); },
    'cp-exportar': async el => {
      const c = achar(el), m = c && materialDe(c.id); if (!m) return; let imagens; try { imagens = await lerImagens(m.mapas.flatMap(imagensDoMapa)); } catch { imagens = {}; ctx.avisar('Não consegui ler as imagens dos mapas: o arquivo vai sem elas.', true); }
      baixarArquivo(`campanha-${c.nome.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'sem-nome'}.json`, JSON.stringify({ tipo: TIPO, versao: 1, em: Date.now(), campanha: { nome: c.nome, sinopse: c.sinopse, capa: c.capa, codigo: c.codigo, criada: c.criada, ultima: c.ultima }, mestre: { ...m, homebrews: dep.pegar().homebrews }, imagens }));
      ctx.avisar('Campanha salva na pasta de downloads, com o seu Livro de homebrews.');
    },
    'cp-importar': async () => {
      const arq = await escolherArquivo('.json,application/json'); if (!arq) return; let j = null;
      try { j = JSON.parse(await arq.text()); } catch {}
      if (!ctx.abrirBackup(j) && !abrirArquivoCampanha(j)) ctx.avisar('Esse arquivo não é uma campanha exportada.', true);
    },
    'cp-importar-ok': async () => {
      if (!chegou || !cabe()) return; const lote = chegou, imgs = {}; chegou = null; // um clique só: as imagens dos mapas entram antes, com id novo
      for (const x of lote.material.mapas.flatMap(m => [m, ...m.soltas])) { const v = Object.hasOwn(lote.imagens, x.img) && imagemDeMapa(lote.imagens[x.img]); if (v) { x.img = novaImagemId(); imgs[x.img] = v; } }
      try { if (Object.keys(imgs).length) await guardarImagens(imgs); } catch { fecharModal(); return ctx.avisar('Não coube neste navegador. Nada foi importado.', true); }
      if (!dep.emDia()) return ctx.render(); garantirCampanha(); const l = cartoes(), { novos, cartao: c } = lote, { homebrews: _, ...material } = lote.material, m = dep.pegar(), livro = document.getElementById('cp-hbs')?.checked ? [...m.homebrews, ...novos].slice(0, 500) : m.homebrews;
      if (l.some(x => x.codigo && x.codigo === c.codigo)) c.codigo = ''; // o link fixo continua com quem já o usa neste navegador
      c.conta = contar(material); const novo = { ...m, homebrews: livro };
      if (!trocarMestre({ mestre: novo, cartoes: [...l, c], fechadas: { [c.id]: { ...material, campanha: c.id } } })) return fecharModal(), ctx.avisar('Não coube neste navegador. Nada foi importado.', true);
      dep.trocar(novo); fecharModal(); if (location.hash === '#/mestre/campanhas') ctx.render(); else location.hash = '#/mestre/campanhas'; ctx.avisar(`${c.nome} importada. Clique em Abrir para usar.`);
    },
    'cp-antes': () => { const a = lerCopiaDeAntes(); if (a) baixarArquivo('mestre-antes-das-campanhas.json', JSON.stringify({ tipo: 'fichaoculta-mestre', versao: 1, mestre: a.mestre })); },
    'cp-antes-apagar': () => { if (confirm('Apagar a cópia de antes das campanhas?')) { apagarCopiaDeAntes(); ctx.render(); } },
    'cp-link': async () => { const i = document.getElementById('cp-link'); try { await navigator.clipboard.writeText(i.value); ctx.avisar('Link copiado.'); } catch { i.focus(); i.select(); ctx.avisar('Não consegui copiar sozinho. O link está selecionado: copie você.', true); } },
    'cp-jogador-tirar': el => { const m = dep.pegar(); m.jogadores = m.jogadores.filter(j => (j.id || j.nome) !== el.dataset.id); att(); },
    'cp-sessao': () => { const m = dep.pegar(); if (!m.sessao) m.sessao = normalizarSessao({ inicio: Date.now(), jogadores: Object.values(mesa.jogadores).filter(j => j.online).map(j => j.nome) }); if (att()) ctx.avisar('Sessão começou: as rolagens e quem joga ficam guardados.'); },
    'cp-sessao-fim': () => { const s = dep.pegar().sessao; if (s) abrirResumo(s, true); },
    'cp-sessao-descartar': () => { if (!confirm('Descartar esta sessão? As rolagens dela não ficam guardadas.')) return; dep.pegar().sessao = null; fecharModal(); att(); },
    'cp-sessao-editar': el => { const s = sessao(el.dataset.id); if (s) abrirResumo(s, false); },
    'cp-sessao-salvar': () => {
      const m = dep.pegar(), id = val('cp-s-id'), s = id ? sessao(id) : m.sessao; if (!s) return fecharModal();
      const antes = structuredClone([m.sessao, m.sessoes]); Object.assign(s, { titulo: val('cp-s-titulo').trim(), resumo: val('cp-s-resumo').trim() });
      if (!id) { s.fim = Date.now(); m.sessao = null; m.sessoes = [s, ...m.sessoes].slice(0, 300).map((x, i) => (i < SESSOES_COM_ROLAGENS ? x : { ...x, rolagens: [] })); }
      if (!att()) { [m.sessao, m.sessoes] = antes; return; } // não coube: a janela fica aberta com o texto
      if (!id) mudarCartao(m.campanha, { ultima: s.fim }); fecharModal(); ctx.render(); ctx.avisar(id ? 'Sessão salva.' : 'Sessão guardada no histórico.');
    },
    'cp-sessao-apagar': el => { const m = dep.pegar(), s = sessao(el.dataset.id); if (!s || !confirm(`Apagar "${s.titulo || 'Sessão'}" do histórico? Não dá para desfazer.`)) return; m.sessoes = m.sessoes.filter(x => x !== s); att(); },
  };
}
