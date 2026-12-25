import { registrarMaldições } from './amaldicoados.js?v=0.84.1';
import { CONDICOES, LIVROS_DIGITALIZADOS, NOME_DO_SITE, MODOS, CLASSES, ORIGEM } from './catalogo.js?v=0.84.1';
import { aplicarContaminacao } from './contaminacao.js?v=0.84.1';
import { uid, ELEMENTOS_VISUAIS, aplicarElemento, aplicarAnimacoes, sistemaReduzMovimento, $, esc, avisar, htmlMantendoFoco, definir, inteiro, numero, baixarArquivo, escolherArquivo, imagemOpcional, sigilo, abertos, lerTextos } from './util.js?v=0.84.1';
import { htmlEstiloDados, mudarEstiloDados, aplicarCorResultado } from './dados3d.js?v=0.84.1';
import { marcarZerados, normalizar, derivar, fotoDoEstado, opcoesRerrolar, somarPartes } from './regras.js?v=0.84.1';
import { gastar } from './ficha-base.js?v=0.84.1';
import { carregarFichas, fichasDeFora, salvarFichas, lerLixeira, salvarLixeira, LIMITE_FICHAS, carregarElemento, salvarElemento, carregarAnimacoes, salvarAnimacoes } from './armazenamento.js?v=0.84.1';
import { telaCriador, novoRascunho, acoesCriador, campoCriador, problemasDoPasso } from './criador.js?v=0.84.1';
import { quadroNovidades } from './novidades.js?v=0.84.1';
import { telaFicha, telaLeitura, acoesFicha, checksFicha, carregarTextos, filtrarRitualDesconhecido } from './fichaUI.js?v=0.84.1';
import { janelaMassivo } from './ficha-agente.js?v=0.84.1';
import { blocoAcerto, cobrarAcerto } from './ficha-combate.js?v=0.84.1';
import { telaMestre, acoesMestre, campoMestre, htmlFeed, sincronizarMestre } from './mestre.js?v=0.84.1';
import { botaoMapa, mandarFoto, montarMapas, painelMapa, teclaMapa } from './mapa.js?v=0.84.1';
import { abrirArquivoCampanha } from './campanha.js?v=0.84.1';
import { acoesBackup, avisoBackup, painelBackup } from './backup.js?v=0.84.1';
import { mesa, ehSuaVez, quandoSuaVez, quandoMesaMudar, quandoMostrar, quandoReceberHomebrew, quandoComando, quandoPedirFicha, enviarFicha, resumoFicha, acessoDoMestre, rolagemNaMesa, entrarMesa, sairDaMesa, voltarSeEstavaNaMesa, normalizarCodigo, abrirMesa, codigoGuardadoDoMestre, lerRecebidos, lerPonte, guardarPonte, testarPonte } from './mesa.js?v=0.84.1';
import { receberItem } from './entrega.js?v=0.84.1';
import { abrirLink, acoesCompartilhar, checksCompartilhar } from './compartilhar.js?v=0.84.1';
import { acoesApp, avisoVersao, ligarApp, painelApp } from './instalar.js?v=0.84.1';
import { abrirPacote, condicaoPropria, escolherDoLivro, normalizarHomebrew, telaLivro, TIPO_PACOTE } from './homebrew.js?v=0.84.1';
import { abrirCopiaHomebrews, TIPO_COPIA_HB } from './cris-homebrew.js?v=0.84.1';
import { classeDaFicha } from './natureza.js?v=0.84.1';
import { campoMecanica } from './ficha-mecanica.js?v=0.84.1';
import { acoesCris, abrirCopia, TIPO_COPIA } from './cris.js?v=0.84.1';
import { sofrerDano, recuperar, adicionarCondicao, lembreteSustentados } from './combate.js?v=0.84.1';
import { definirRaizModal, definirAcerto, definirRerrolar, rerrolarUltimo, abrirModal, fecharModal, tabNaJanela, htmlHistorico, ouvintesRolagem, quandoMudar, limparHistorico, proxima, ultimaRolagem, resolverEfeitoRitual, rolarDanoUI, animacoesLigadas, ligarAnimacoes, danoMedioLigado, ligarDanoMedio, presencialLigado, htmlPresencial, checksPresencial } from './rolagem.js?v=0.84.1';
// app.js — o "maestro": estado, rotas (#/…), desenhar a tela e distribuir os cliques.
// Ciclo (igual ao Arcana): estado → render() → clique em [data-acao] → muda o estado → salva → render().

export const VERSAO = '0.84.1';
const estado = {
  fichas: carregarFichas(),
  rota: { tela: 'inicio' },
  ui: { aba: 'agente', ritFiltro: { busca: '', elemento: '', circulo: '' } },
  criador: null,
  historicoAberto: false,
  elemento: carregarElemento(),
  animacoes: carregarAnimacoes(), // 'sistema' ou 'sempre'
};
const app = $('#app');
const raizContaminacao = $('#contaminacao-raiz');
let SUPLEMENTOS = null;
let SAH_REF = null;
let biblioteca = null; // todos os livros digitalizados, num arquivo só
let livroDigital = null;
let paginaDigital = 1;
let buscaLivroDigital = '';
async function abrirLivroDigital(id, pagina=1) {
  if (!LIVROS_DIGITALIZADOS.some(v=>v.id===id)) return;
  try {
    if (!biblioteca) {
      const resp = await fetch('dados/biblioteca.json?v=0.84.1', {cache:'no-cache'});
      if (!resp.ok) throw new Error('Não foi possível carregar esta transcrição.');
      biblioteca = await resp.json();
    }
    livroDigital = biblioteca[id]; paginaDigital = Math.min(Math.max(1, Number(pagina)||1),livroDigital.paginas.length); buscaLivroDigital = '';
    render();
    if (location.hash.startsWith(`#/acervo/${id}/`)) {
      requestAnimationFrame(() => document.getElementById('leitor-privado')?.scrollIntoView({block:'start'}));
    }
  } catch (e) { avisar('Falha ao abrir livro digitalizado: '+e.message,true); }
}

async function carregarAcervo() { const t = await lerTextos(); SUPLEMENTOS = t.suplementos || null; SAH_REF = t.sahPaginas || null; }
definirRaizModal($('#modal-raiz'));
// Afortunado e parecidos: valem para as rolagens da ficha aberta
const fichaDaRolagem = item => { const f = estado.rota?.tela === 'ficha' && ctx.fichaAtual(); return f && (item.quem || 'Agente') === (f.nome || 'Agente') ? f : null; };
definirAcerto(item => { const f = fichaDaRolagem(item); return f ? blocoAcerto(f, derivar(f), item.critico && item.mult) : ''; });
definirRerrolar(item => {
  const f = fichaDaRolagem(item); if (!f) return null;
  const d = derivar(f), k = d.pd ? 'pd' : 'pe';
  return { opcoes: opcoesRerrolar(f, d, item), tem: d.atual[k] + f.recursos.peTemp, k: k.toUpperCase(), pagar: o => {
    if (!gastar(f, d, o.custo, undefined, undefined, o.nome)) { avisar(`${k.toUpperCase()} insuficiente.`, true); return false; }
    const i = o.uso?.item && f.itens.find(x => x.uid === o.uso.item); if (i) i.usosDia = Math.min(99, i.usosDia + 1);
    if (o.uso?.cena) f.usosCena[o.uso.cena] = 1;
    if (o.custo || o.uso) { ctx.salvarFicha(f); render(); }
    return true;
  } };
});
aplicarElemento(estado.elemento);
aplicarAnimacoes(estado.animacoes);

// Traz o que outra aba gravou. O objeto de cada ficha continua o mesmo (janelas e rolagens em andamento apontam para ele);
// a ficha "menos" está sendo salva por esta aba agora, então vale a daqui.
function sincronizarFichas(menos) {
  const lidas = fichasDeFora(); if (!lidas) return false;
  const aqui = new Map(estado.fichas.map(f => [f.id, f]));
  estado.fichas = lidas.map(nova => {
    const f = aqui.get(nova.id); if (!f) return nova; if (f.id === menos) return f;
    for (const k of Object.keys(f)) delete f[k];
    return Object.assign(f, nova);
  });
  return true;
}
function mandarResumo(entrou = false) { const f = estado.fichas.find(x => x.id === mesa.fichaId); if (mesa.papel !== 'jogador' || !f) return; let d; try { d = derivar(f); } catch (e) { return console.warn(e); } enviarFicha(resumoFicha(f, d)); mandarFoto(fotoDoEstado(f, d), entrou); }
const massivosVistos = new Map();
const ctx = {
  estado, avisar,
  render: () => render(),
  fichas: () => estado.fichas,
  fichaAtual: () => estado.fichas.find(f => f.id === estado.rota.id),
  salvarFicha(f) {
    sincronizarFichas(f.id);
    f.atualizadoEm = new Date().toISOString();
    const i = estado.fichas.findIndex(x => x.id === f.id);
    if (i < 0) { avisar('Este agente foi apagado em outra aba. Ele está na lixeira, na tela Agentes.', true); return false; }
    estado.fichas[i] = f; marcarZerados(f);
    const salvou = salvarFichas(estado.fichas), { massivo } = f.recursos;
    if (massivo && massivosVistos.get(f.id) !== massivo) setTimeout(() => { if (!$('#modal-raiz').firstChild && f.recursos.massivo) janelaMassivo(f); }, 0); // com outra janela aberta, fica o botão no Status operacional
    massivosVistos.set(f.id, massivo);
    if (!salvou) avisar('Não consegui salvar: o armazenamento do navegador está cheio. Faça um backup na tela Agentes, esvazie a lixeira e remova retratos grandes.', true);
    if (mesa.papel === 'jogador' && f.id === mesa.fichaId) {
      const codigo = mesa.codigo;
      setTimeout(() => {
        if (mesa.papel !== 'jogador' || mesa.codigo !== codigo || mesa.fichaId !== f.id) return;
        mandarResumo();
      }, 0);
    }
    return salvou;
  },
  // Só ficam se couberem: devolve false, avisa e não muda nada quando o navegador não consegue guardar
  adicionarFichas(lista) {
    sincronizarFichas();
    const antes = estado.fichas;
    if (antes.length + lista.length > LIMITE_FICHAS) { avisar(`Este navegador guarda até ${LIMITE_FICHAS} agentes. Apague alguns antes.`, true); return false; }
    for (const f of lista) if (antes.some(x => x.id === f.id)) f.id = uid();
    estado.fichas = [...lista, ...antes];
    if (salvarFichas(estado.fichas)) return true;
    estado.fichas = antes; avisar('Não coube: o armazenamento do navegador está cheio. Nada foi adicionado. Faça um backup na tela Agentes, esvazie a lixeira ou apague fichas antigas e tente de novo.', true); return false;
  },
  adicionarFicha: f => ctx.adicionarFichas([f]),
  apagarFicha(id) {
    sincronizarFichas();
    const antes = estado.fichas, ficha = antes.find(f => f.id === id); if (!ficha) return true;
    estado.fichas = antes.filter(f => f !== ficha); salvarFichas(estado.fichas); // libera o espaço antes de pôr na lixeira
    if (salvarLixeira([{ ficha, em: Date.now() }, ...lerLixeira()]) || confirm('Este agente não coube na lixeira: o armazenamento está cheio. Apagar de vez, sem volta?')) return true;
    estado.fichas = antes; salvarFichas(antes); return false;
  },
};

// ---------- Rotas ----------
function lerRota() {
  const h = location.hash.replace(/^#\/?/, '');
  const [tela, id, pagina] = h.split('/');
  if (tela === 'acervo' && LIVROS_DIGITALIZADOS.some(livro => livro.id === id)) return {tela:'acervo', livro:id, pagina:Math.max(1,Number(pagina)||1)};
  if (tela === 'ver') return { tela: 'ver', dados: id || '' };
  if (tela === 'agente' && id) return { tela: 'ficha', id };
  if (tela === 'mesa') return { tela: 'mesa', codigo: normalizarCodigo(decodeURIComponent(id || '')) };
  if (tela === 'mestre' && id === 'campanhas') return { tela, sub: id };
  if (['agentes', 'novo', 'mestre', 'homebrews', 'sobre', 'acervo'].includes(tela)) return { tela };
  return { tela: 'inicio' };
}
// Ficha recebida por link: fica só na memória até a pessoa guardar
async function abrirVista() {
  const { tela, dados } = estado.rota; if (tela !== 'ver') { estado.vista = null; return; }
  const v = estado.vista = {}; estado.ui.aba = 'agente';
  try { v.ficha = await abrirLink(dados); }
  catch { v.erro = 'DecompressionStream' in window ? 'Não consegui abrir esta ficha. O link chegou cortado ou incompleto: peça de novo, ou peça o arquivo.' : 'Este navegador é antigo e não abre fichas por link. Atualize o navegador, ou peça o arquivo.'; }
  if (estado.vista === v) render();
}
addEventListener('hashchange', () => {
  const antes = estado.rota;
  estado.rota = lerRota();
  if (estado.rota.tela === 'novo' && !estado.criador) estado.criador = novoRascunho();
  if (estado.rota.tela === 'ficha' && antes.id !== estado.rota.id) estado.ui.aba = 'agente';
  fecharModal();
  if(estado.rota.tela==='acervo' && estado.rota.livro) {
    abrirLivroDigital(estado.rota.livro, estado.rota.pagina);
  }
  abrirVista(); render(); scrollTo(0, 0);
});

// ---------- Telas ----------
function icone(nome) {
  const paths = {inicio:'M3 10 12 3l9 7v10h-6v-6H9v6H3Z', agentes:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20 8v6 M17 11h6', mestre:'M12 3 3 7v6c0 5 9 9 9 9s9-4 9-9V7Z M8 12l3 3 5-6', homebrews:'M12 6C10 4 7 3 3 3v15c4 0 7 1 9 3 2-2 5-3 9-3V3c-4 0-7 1-9 3Z M12 6v15', acervo:'M4 3h7v18H4Z M14 4l5-1 4 17-5 1Z M4 7h7 M4 17h7', sobre:'M12 8h.01 M12 11v6 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0', tema:'M12 3a9 9 0 1 0 9 9c-5 2-11-4-9-9Z'};
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[nome] || paths.inicio}"/></svg>`;
}
const escolhaElemento = () => `<label class="escolha-elemento"><span>ELEMENTO DA INTERFACE</span><select data-elemento-visual aria-label="Elemento da interface">${ELEMENTOS_VISUAIS.map(e => `<option value="${e.id}" ${estado.elemento === e.id ? 'selected' : ''}>${e.nome}</option>`).join('')}</select><small>ESTILO VISUAL · SEM ALTERAR REGRAS</small></label>`;
const menuEscondido = () => document.documentElement.dataset.menu === 'escondido';
function topo() {
  const r = estado.rota.tela, acaoMenu = menuEscondido() ? 'Mostrar o menu' : 'Esconder o menu';
  const link = (href, nome, id, ativo, num) => `<a href="${href}" ${ativo ? 'aria-current="page"' : ''}>${icone(id)}<span>${nome}</span><small>${num}</small></a>`;
  return `<a class="pular-conteudo" href="#conteudo" onclick="event.preventDefault();document.getElementById('conteudo').focus()">Pular para o conteúdo</a>
  <button class="alca-menu" id="alca-menu" data-acao="menu-lateral" aria-expanded="${!menuEscondido()}" aria-controls="menu-lateral" aria-label="${acaoMenu}" title="${acaoMenu}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${menuEscondido() ? 'm9 5 7 7-7 7' : 'm15 5-7 7 7 7'}"/></svg></button>
  <header class="topo" id="menu-lateral"><a class="marca" href="#/"><img src="assets/icone-192.png" alt=""><span>Ficha <b>Oculta</b><small>ORDEM PARANORMAL · RPG</small></span></a>
  <div class="nav-legenda">CENTRAL DE INVESTIGAÇÃO</div>
  <nav aria-label="Navegação principal">${link('#/', 'Início', 'inicio', r === 'inicio','00')}${link('#/agentes', 'Agentes', 'agentes', ['agentes', 'ficha', 'novo', 'ver'].includes(r),'01')}${link('#/mestre', 'Mestre', 'mestre', r === 'mestre','02')}${link('#/homebrews', 'Livro<i> de homebrews</i>', 'homebrews', r === 'homebrews','03')}${link('#/acervo', 'Suplementos', 'acervo', r === 'acervo','04')}${link('#/sobre', 'Sobre', 'sobre', r === 'sobre','05')}</nav>
  <div class="nav-base"><div class="nav-sigilo" aria-hidden="true"></div><p>O paranormal não vem<br>para a nossa realidade<br><em>por vontade própria.</em></p>${escolhaElemento()}${botaoAnimacoes()}<span class="nav-local">● ARQUIVO LOCAL · v${VERSAO}</span></div></header>`;
}
function inicio() {
  return `<div class="pagina pagina-inicio"><section class="hero-arquivo" aria-labelledby="hero-titulo">
    <div class="hero-texto"><div class="sobretitulo"><span class="ponto-sinal"></span> SISTEMA DE REGISTRO PARANORMAL</div>
    <h1 id="hero-titulo">Toda investigação<br>deixa <em>marcas.</em></h1>
    <p>Algumas ficam nos arquivos.<br>Outras ficam em você.</p><p class="hero-descricao">Crie seu agente, reúna o que sabe e prepare sua próxima sessão de Ordem Paranormal RPG.</p>
    <div class="hero-acoes"><a class="btn sangue" href="#/novo" data-acao="novo-agente">+ Criar meu agente <span aria-hidden="true">↗</span></a><a class="btn" href="#/agentes">Abrir meus arquivos</a></div>
    <div class="hero-nota"><span>SEM CONTA</span><i></i><span>SALVO NO NAVEGADOR</span><i></i><span>FEITO POR FÃS</span></div></div>
    <div class="hero-arte" aria-hidden="true"><div class="orbita-ritual"></div><div class="membrana"></div><div class="olho-vazio"><i></i></div>
    <div class="documento-hero"><div class="doc-linha"><span>DIVISÃO DE INVESTIGAÇÃO</span><b>OP / 001</b></div><div class="doc-corpo"><img src="assets/icone-512.png" alt=""><div><span>REGISTRO DE AGENTE</span><strong>IDENTIDADE<br>CONFIDENCIAL</strong></div></div><div class="doc-campos"><span>NOME / <b>████████████</b></span><span>STATUS / <b>EM INVESTIGAÇÃO</b></span><span>EXPOSIÇÃO / <b>DESCONHECIDA</b></span></div><div class="doc-base"><span class="selo">ACESSO RESTRITO</span><span class="codigo-barras"></span></div></div><span class="arte-legenda">FIG. 01 — A MEMBRANA É MAIS FINA AQUI.</span></div>
    </section>
    <div class="separador-arquivo"><span>ESCOLHA SEU PRÓXIMO PASSO</span><span>ÍNDICE DE ARQUIVOS / 01—04</span></div>
    <div class="portas"><a class="porta" href="#/agentes"><div class="porta-topo">${icone('agentes')}<span class="num">01 / AGENTES</span><span class="seta">↗</span></div><h2>Área do Jogador</h2><p>Seu agente, suas escolhas e as marcas de cada missão. Atributos, perícias, poderes, rituais e inventário.</p><span class="porta-rodape">ABRIR DOSSIÊS <b>→</b></span></a>
    <a class="porta" href="#/mestre"><div class="porta-topo">${icone('mestre')}<span class="num">02 / OPERAÇÕES</span><span class="seta">↗</span></div><h2>Área do Mestre</h2><p>Prepare as ameaças. Organize o combate, acompanhe a iniciativa e guarde suas anotações.</p><span class="porta-rodape">ASSUMIR A OPERAÇÃO <b>→</b></span></a>
    <a class="porta" href="#/homebrews"><div class="porta-topo">${icone('homebrews')}<span class="num">03 / CRIAÇÕES</span><span class="seta">↗</span></div><h2>Livro de homebrews</h2><p>Classes, poderes, rituais, itens e regras que a sua mesa inventou, prontos para jogadores e mestre usarem.</p><span class="porta-rodape">ABRIR O LIVRO <b>→</b></span></a>
    <a class="porta" href="#/acervo"><div class="porta-topo">${icone('acervo')}<span class="num">04 / CONHECIMENTO</span><span class="seta">↗</span></div><h2>Acervo de suplementos</h2><p>Consulte as transcrições, referências e materiais dos seus livros em um só arquivo.</p><span class="porta-rodape">CONSULTAR O ACERVO <b>→</b></span></a></div>
    ${quadroNovidades()}
    <section class="faixa-operacao"><div><span class="sobretitulo">DOIS CAMINHOS. O MESMO MEDO.</span><h2>Como você vai enfrentar o horror?</h2><p>Regras Padrão e Sobrevivendo ao Horror disponíveis na criação do agente.</p></div><a class="btn" href="#/novo" data-acao="novo-agente">Escolher minhas regras →</a></section>
    <div class="nota-tabuleiro"><span>NO AR</span><b>Mapa e mesa online</b><p>Tokens, névoa, visão e luz ao vivo, na Área do Mestre.</p></div></div>`;
}
function barraContexto() {
  const r = estado.rota.tela;
  const nomes = {inicio:'Visão geral',agentes:'Dossiês de agentes',novo:'Recrutamento',ficha:'Arquivo de agente',ver:'Ficha recebida',mestre:'Controle de operações',homebrews:'Livro de homebrews',acervo:'Acervo de suplementos',sobre:'Sobre o projeto'};
  return `<div class="barra-contexto"><span>ARQUIVO OCULTO <b>/</b> ${nomes[r] || 'Visão geral'}</span><span class="contexto-status"><i></i>${ELEMENTOS_VISUAIS.find(e => e.id === estado.elemento).nome.toUpperCase()} · MEMBRANA INSTÁVEL</span></div>`;
}
// ---------- Mesa online: entrar com o código, painel do jogador ----------
function telaEntrarMesa(codigo) {
  const fs = estado.fichas;
  return `<div class="pagina"><section class="painel"><h1 class="faixa sangue">Entrar na mesa</h1>
    ${codigo ? `<div class="codigo-mesa"><span>Código</span><b>${esc(codigo)}</b></div>` : `<p class="aviso-ocr">Código inválido. Peça ao mestre o código no formato OCULTA-XXXX.</p>`}
    ${mesa.erro ? `<p class="aviso-ocr">${esc(mesa.erro)}</p>` : ''}
    ${codigo ? (fs.length ? `<p>Escolha a ficha que vai usar na mesa. O mestre verá PV, ${'PE/PD'}, Sanidade, Defesa, condições e a foto dela, do agente. Você pode liberar edição de recursos e condições no painel Mesa.</p>
      <div class="cartoes">${fs.map(f => semDerrubar(f, d => `<button class="cartao" data-acao="mesa-entrar" data-id="${esc(f.id)}" data-codigo="${esc(codigo)}"><b>${esc(f.nome || 'Sem nome')}</b><small>${esc(CLASSES[f.classe]?.nome || '')} · NEX ${d.nexAtual ?? f.nex}% · PV ${d.atual.pv}/${d.pv}</small></button>`)).join('')}</div>`
      : '<p class="vazio">Você ainda não tem fichas neste navegador. Crie uma em Agentes e volte por este link.</p><a class="btn sangue" href="#/novo" data-acao="novo-agente">+ Novo agente</a>') : ''}
    ${codigo ? `<div class="linha" style="margin-top:16px"><button class="btn fantasma" data-acao="mesa-assistir" data-codigo="${esc(codigo)}">👁 Só assistir</button><button class="btn fantasma" data-acao="mesa-ponte">Não conecta?</button></div><p class="apagado">Assistindo, você vê o mapa, a iniciativa e o feed, sem ficha e sem mexer em nada.</p>` : ''}
  </section></div>`;
}
function painelMesa() {
  if (!mesa.papel || !estado.mesaAberta) return '';
  const ini = mesa.iniciativa;
  const status = { aberta: '● mesa aberta', conectada: '● conectado', conectando: 'conectando…', reconectando: 'reconectando…', 'esperando o mestre': 'esperando o mestre abrir a mesa…', abrindo: 'abrindo…', erro: 'erro' }[mesa.status] || mesa.status;
  const ficha = mesa.papel === 'jogador' ? estado.fichas.find(f => f.id === mesa.fichaId) : null;
  return `<aside class="painel-mesa" aria-label="Mesa online"><div class="titulo-secao"><h3 style="margin:0">Mesa ${esc(mesa.codigo)}</h3><button class="icone-btn" data-acao="mesa-painel" aria-label="Fechar">✕</button></div>
    <p class="apagado" style="font-size:.85rem;margin:2px 0 8px">${esc(status)}${ficha ? ` · jogando com <b>${esc(ficha.nome || 'Agente')}</b>` : mesa.papel === 'mestre' ? ' · você é o mestre' : ' · só assistindo'}</p>
    ${mesa.erro ? `<p class="aviso-ocr">${esc(mesa.erro)}</p>` : ''}
    ${ficha ? `<label class="campo" style="margin-bottom:8px"><span>Acesso do mestre nesta mesa</span><select data-mesa-permissao aria-label="Acesso do mestre nesta mesa">
      <option value="consulta" ${acessoDoMestre(ficha, mesa.codigo) === 'consulta' ? 'selected' : ''}>Consultar resumo e rolagens</option>
      <option value="editar" ${acessoDoMestre(ficha, mesa.codigo) === 'editar' ? 'selected' : ''}>Editar recursos e condições, e receber itens</option>
    </select></label>` : ''}
    <h4 class="titulo-vermelho" style="margin:6px 0 2px">${ini?.encontro ? `⚔ ${esc(ini.encontro)} · ` : ''}Iniciativa${ini ? ` · rodada ${esc(ini.rodada)}` : ''}</h4>
    ${ini?.ordem?.length ? `<ol class="ini-mesa">${ini.ordem.map((p, i) => `<li class="${ini.ativo && i === ini.vez ? 'vez' : ''}">${esc(p.nome)}${p.tipo === 'ameaca' ? ' <small class="apagado">ameaça</small>' : ''}${p.pvMax != null ? ` <small class="ini-vida">PV ${esc(p.pv)}/${esc(p.pvMax)}</small>` : ''}</li>`).join('')}</ol>` : '<p class="apagado">Sem combate agora.</p>'}
    ${mesa.papel === 'jogador' && mesa.grupo.length ? `<h4 class="titulo-vermelho" style="margin:6px 0 2px">Grupo</h4><ul class="ini-mesa grupo-mesa">${mesa.grupo.map(g => `<li><b>${esc(g.nome)}</b> <small>PV ${esc(g.pv)}/${esc(g.pvMax)} · ${g.pd != null ? `PD ${esc(g.pd)}/${esc(g.pdMax)}` : `PE ${esc(g.pe)}/${esc(g.peMax)} · SAN ${esc(g.san)}/${esc(g.sanMax)}`}</small>${g.condicoes.length || g.proprias ? `<br><small class="apagado">${[...g.condicoes.map(id => CONDICOES.find(c => c.id === id)?.nome || id), ...(g.proprias || []).map(m => m.nome)].map(esc).join(' · ')}</small>` : ''}</li>`).join('')}</ul>` : ''}
    ${mesa.mostrados?.length ? `<h4 class="titulo-vermelho" style="margin:6px 0 2px">O mestre mostrou</h4>${mesa.mostrados.map((x, i) => i === 0
      ? `<div class="mostrado">${x.imagem ? `<img src="${esc(x.imagem)}" alt="${esc(x.nome)}">` : ''}<b>${esc(x.nome)}</b>${x.descricao ? `<p>${esc(x.descricao)}</p>` : ''}${x.homebrew && mesa.papel === 'jogador' ? `<button class="btn pequeno" data-acao="hb-do-mestre" data-i="${i}">Pôr no meu livro</button>` : ''}</div>`
      : `<details class="mostrado-antigo"><summary>${esc(x.nome)}</summary>${x.imagem ? `<img src="${esc(x.imagem)}" alt="${esc(x.nome)}">` : ''}${x.descricao ? `<p>${esc(x.descricao)}</p>` : ''}${x.homebrew && mesa.papel === 'jogador' ? `<button class="btn pequeno" data-acao="hb-do-mestre" data-i="${i}">Pôr no meu livro</button>` : ''}</details>`).join('')}` : ''}
    <h4 class="titulo-vermelho" style="margin:6px 0 2px">Feed da mesa</h4>${htmlFeed(mesa.feed, { mestre: mesa.papel === 'mestre' })}
    <div class="linha fim" style="margin-top:8px">${mesa.papel === 'jogador' ? '<button class="btn pequeno perigo" data-acao="mesa-sair">Sair da mesa</button>' : '<a class="btn pequeno" href="#/mestre">Abrir a Área do Mestre</a>'}</div></aside>`;
}
// "Sua vez": fica na tela, mesmo com o painel da mesa fechado, até a pessoa fechar ou a vez passar
let vezNaTela = false;
function avisoSuaVez() {
  if (!vezNaTela || !ehSuaVez()) return '';
  const f = estado.fichas.find(x => x.id === mesa.fichaId); if (!f) return '';
  let falta = ''; try { falta = lembreteSustentados(f, derivar(f)); } catch (e) { console.warn(e); } // a ficha com problema não derruba a página
  const naFicha = estado.rota?.tela === 'ficha' && estado.rota.id === f.id;
  return `<aside class="sua-vez" aria-label="Sua vez"><div><b>Sua vez, ${esc(f.nome || 'Agente')}!</b> <small>rodada ${esc(mesa.iniciativa.rodada)}</small>${f.sustentados.length ? `<small>Sustentando: ${f.sustentados.map(r => esc(r.nome)).join(', ')}.${falta ? ' Pague ou pare na ficha.' : ''}</small>` : ''}</div>
    ${naFicha ? '<button class="btn pequeno sangue" data-acao="vez-comecar">Começar o turno</button>' : `<a class="btn pequeno sangue" href="#/agente/${esc(f.id)}">Abrir a ficha</a>`}<button class="icone-btn" data-acao="vez-fechar" aria-label="Fechar o aviso">✕</button></aside>`;
}
// Comandos que o mestre manda para a ficha deste jogador
function aplicarComandoDoMestre(cmd) {
  const f = estado.fichas.find(x => x.id === mesa.fichaId);
  if (mesa.papel !== 'jogador' || mesa.status !== 'conectada' || !f || (cmd.fichaId && cmd.fichaId !== f.id) || acessoDoMestre(f, mesa.codigo) !== 'editar') return;
  const d = derivar(f), v = inteiro(cmd.valor, 0, 99999, 0);
  let msg = '';
  if (cmd.acao === 'dano' && v) { const r = sofrerDano(f, d, v, { tipo: cmd.tipo === 'mental' ? 'mental' : 'pv', rd: cmd.tipo === 'mental' ? d.rdMental : d.rd }); msg = `${r?.total ?? v} de dano${cmd.tipo === 'mental' ? ' mental' : ''}`; }
  else if (cmd.acao === 'cura' && v) { recuperar(f, d, ['pv', 'pe', 'san', 'pd'].includes(cmd.recurso) ? cmd.recurso : 'pv', v); msg = `+${v} ${String(cmd.recurso || 'pv').toUpperCase()}`; }
  else if (cmd.acao === 'recursos' && cmd.recursos && typeof cmd.recursos === 'object') {
    const campos = d.pd ? ['pv', 'pd'] : ['pv', 'pe', 'san'];
    const alterados = campos.filter(k => Number.isInteger(cmd.recursos[k]));
    if (!alterados.length) return;
    for (const k of alterados) f.recursos[k] = inteiro(cmd.recursos[k], 0, 9999, d.atual[k]);
    msg = alterados.map(k => `${k.toUpperCase()} = ${f.recursos[k]}`).join(' · ');
  }
  else if (cmd.acao === 'condicoes' && Array.isArray(cmd.lista)) { f.condicoes = []; for (const c of cmd.lista.slice(0, 40)) if (typeof c === 'string') adicionarCondicao(f, c); msg = cmd.lista.length ? 'condições atualizadas' : 'condições removidas'; }
  else if (cmd.acao === 'propria' && cmd.homebrew && typeof cmd.homebrew === 'object') {
    const h = normalizarHomebrew(cmd.homebrew); if (h.tipo !== 'Condição' || !h.dados) return;
    const erro = condicaoPropria(f, h, cmd.tirar !== true); if (erro) return avisar(erro, true);
    msg = cmd.tirar === true ? `${h.nome} removida` : h.nome;
  }
  else if (cmd.acao === 'item') {
    const r = receberItem(f, cmd); if (!r) return; if (r.erro) return avisar(`O mestre tentou entregar um item, mas ${r.erro}`, true);
    ctx.salvarFicha(f); render(); return avisar(`O mestre entregou: ${r.nome}. Está no Inventário.`);
  }
  else return;
  ctx.salvarFicha(normalizar(f)); Object.assign(f, normalizar(f)); render();
  avisar(`O mestre aplicou: ${msg}.`);
}

// Ficha que as contas não conseguem abrir: avisa, guarda uma cópia e deixa as outras funcionando
function comProblema(f, e) {
  console.warn(e);
  return `<div class="ficha-cartao" role="alert"><span class="mini">!</span><span><b>${esc(f.nome || 'Sem nome')}</b><br><small>Esta ficha tem um problema e não abriu. Nada foi perdido: baixe uma cópia antes de mexer.</small><br>
    <span class="linha" style="margin-top:8px"><button class="btn pequeno sangue" data-acao="exportar-ficha" data-id="${esc(f.id)}">Baixar cópia</button><button class="btn pequeno perigo" data-acao="apagar-ficha" data-id="${esc(f.id)}">Mandar para a lixeira</button></span></span></div>`;
}
const semDerrubar = (f, desenhar) => { try { return desenhar(derivar(f)); } catch (e) { return comProblema(f, e); } };
function listaAgentes() {
  const fs = estado.fichas;
  return `<div class="pagina"><section class="painel entrar-mesa"><div class="linha"><b>Mesa online</b><input id="mesa-codigo" placeholder="Código do mestre (OCULTA-XXXX)" aria-label="Código da mesa" style="max-width:260px"><button class="btn pequeno sangue" data-acao="mesa-ir">Entrar na mesa</button>${mesa.papel === 'jogador' ? `<span class="etiqueta">na mesa ${esc(mesa.codigo)}</span>` : ''}</div></section>
  ${avisoBackup(fs)}<div class="titulo-secao"><h1 class="faixa">Agentes</h1>
    <div class="linha"><a class="btn sangue" href="#/novo" data-acao="novo-agente">+ Novo agente</a><button class="btn" data-acao="importar">Importar</button><button class="btn" data-acao="cris-abrir">Importar do C.R.I.S.</button>${fs.length ? '<button class="btn fantasma" data-acao="exportar-todos">Exportar todos</button>' : ''}</div></div>
    ${fs.length ? `<div class="lista-fichas">${fs.map(f => semDerrubar(f, d => {
      const foto = fotoDoEstado(f, d);
      return `<a class="ficha-cartao" href="#/agente/${esc(f.id)}"><span class="mini" style="${foto ? `background-image:url(${esc(foto)})` : ''}">${foto ? '' : esc((f.nome || '?')[0].toUpperCase())}</span>
        <span><b>${esc(f.nome || 'Sem nome')}</b><br><small>${esc(classeDaFicha(f).nome)} · ${esc(ORIGEM[f.origem]?.nome || f.origemPropria?.nome || '—')}</small><br>
        <small class="dossie-txt">${esc(d.textoNivel)} · PV ${d.atual.pv}/${d.pv}${d.pd ? ` · PD ${d.atual.pd}/${d.pdMax}` : ` · PE ${d.atual.pe}/${d.pe} · SAN ${d.atual.san}/${d.san}`}</small><br>
        <span class="etiqueta ${f.modo === 'sah' ? 'sah' : 'lr'}" style="margin-top:4px">${esc(MODOS[f.modo].nome)}</span>
        ${d.pendencias.length ? `<span class="pend-mini"><b>A fazer:</b> ${d.pendencias.map(p => esc(p.texto)).join(' · ')}</span>` : '<span class="pend-mini ok">Ficha em dia.</span>'}</span></a>`;
    })).join('')}</div>` : `<div class="vazio"><p>Nenhum agente ainda. O Outro Lado está esperando.</p><a class="btn sangue" href="#/novo" data-acao="novo-agente">Criar o primeiro agente</a></div>`}
    ${painelBackup()}${painelApp()}</div>`;
}

function acervo() {
  const volumes = SUPLEMENTOS?.volumes || [];
  const pg = livroDigital?.paginas?.find(p=>p.pagina===paginaDigital);
  const consulta = buscaLivroDigital.trim().toLocaleLowerCase('pt-BR');
  const resultados = consulta && livroDigital ? livroDigital.paginas.filter(p=>p.texto.toLocaleLowerCase('pt-BR').includes(consulta)).slice(0,45) : [];
  return `<div class="pagina acervo-pagina"><div class="titulo-secao"><h1 class="faixa">Acervo de suplementos</h1><span class="etiqueta">Textos dos PDFs enviados</span></div>
    <section class="painel"><p>Consulta de regras, poderes, rituais, trilhas, origens e itens adicionais dos <i>Arquivos Secretos</i>. Conteúdo extraído dos materiais enviados para uso pessoal; as imagens e tabelas devem ser conferidas no livro original. Estas regras não são ativadas automaticamente nas fichas.</p>
      <p class="apagado">O <i>Sobrevivendo ao Horror</i> está na Biblioteca com o texto do PDF v1.3, página por página. Tabelas e fichas com muitas colunas podem sair em outra ordem: na dúvida, confira no livro.</p>
      <label class="campo"><span>Buscar nos suplementos</span><input type="search" data-acervo-busca placeholder="Nome de poder, ritual, trilha, regra ou item..." autocomplete="off"></label>
    </section>

    <section class="painel biblioteca-livros" id="biblioteca-digital">
      <h2 class="faixa">Biblioteca digitalizada</h2>
      <p>Os textos abaixo foram fornecidos em TXT e Word pelo usuário, incluindo Sobrevivendo ao Horror. A leitura conserva as transcrições por página e não transforma automaticamente menções em descrições de habilidades. Conteúdo destinado a uso pessoal — não publique em GitHub Pages público sem autorização.</p>
      <div class="livros-lista">${LIVROS_DIGITALIZADOS.map(v=>`<button class="btn pequeno" data-acao="abrir-livro-digital" data-livro="${v.id}" aria-pressed="${livroDigital?.id===v.id}">${esc(v.titulo)} · ${v.paginas} páginas</button>`).join('')}</div>
      ${livroDigital ? `<div class="livro-leitor" id="leitor-privado"><h3 class="titulo-vermelho">${esc(livroDigital.titulo)}</h3>
        <div class="linha livro-acoes">
          <button class="btn pequeno" data-acao="pagina-livro" data-pagina="${Math.max(1,paginaDigital-1)}" ${paginaDigital<=1?'disabled':''}>Anterior</button>
          <span class="etiqueta">Página ${paginaDigital} / ${livroDigital.paginas.length}</span>
          <button class="btn pequeno" data-acao="pagina-livro" data-pagina="${Math.min(livroDigital.paginas.length,paginaDigital+1)}" ${paginaDigital>=livroDigital.paginas.length?'disabled':''}>Próxima</button>
          <label class="campo pagina-escolher"><span>Ir à página</span><input type="number" id="biblioteca-ir-pagina" min="1" max="${livroDigital.paginas.length}" value="${paginaDigital}"></label>
          <button class="btn pequeno" data-acao="ir-pagina-livro">Abrir</button>
        </div>
        <div class="linha livro-acoes"><label class="campo" style="flex:1"><span>Buscar neste volume</span><input id="biblioteca-buscar" type="search" value="${esc(buscaLivroDigital)}" placeholder="Palavra ou nome de poder"></label><button class="btn pequeno" data-acao="buscar-livro-digital">Buscar</button></div>
        ${consulta ? `<div class="livro-resultados"><small>${resultados.length} resultado(s) listado(s), até 45 páginas</small><div class="linha">${resultados.map(p=>`<button class="btn pequeno fantasma" data-acao="pagina-livro" data-pagina="${p.pagina}">Página ${p.pagina}</button>`).join('')}</div></div>`:''}
        <div class="livro-pagina-digital"><strong>Página ${paginaDigital} · transcrição enviada</strong><pre>${esc(pg?.texto||'Página não localizada')}</pre></div>
      </div>` : ''}
    </section>
    ${!volumes.length ? '<p class="painel">Carregando os textos...</p>' : volumes.map(vol=>`<section class="painel acervo-volume" data-acervo-volume><h2 class="faixa">${esc(vol.titulo)}</h2><p class="apagado">${esc(vol.id)} · ${vol.secoes.reduce((n,sec)=>n+sec.paginas.length,0)} páginas selecionadas</p>${vol.secoes.map(sec=>`<div class="acervo-secao"><h3 class="titulo-vermelho">${esc(sec.titulo)}</h3>${sec.paginas.map(p=>`<details class="acervo-pagina-fonte" data-acervo-pagina><summary>Página ${p.pagina} · ver transcrição</summary><div class="acervo-conteudo">${esc(p.texto)}</div></details>`).join('')}</div>`).join('')}</section>`).join('')}
    <section class="painel referencias-sah">
      <h2 class="faixa">Sobrevivendo ao Horror — referências</h2>
      <p>Consulta por <strong>página do PDF</strong> (não pela numeração impressa). Abra o livro na Biblioteca acima e vá até a página indicada.</p>
      ${SAH_REF ? `
        <details open><summary>${Object.keys(SAH_REF.rituais).length} rituais · ver página</summary>
          <div class="refs-sah-grid">${Object.entries(SAH_REF.rituais).map(([nome,info])=>`<div class="ref-sah"><strong>${esc(nome)}</strong><small>${esc(info.documento)} · PDF páginas ${info.pdf_paginas.join(', ')}</small></div>`).join('')}</div>
        </details>
        <details><summary>${Object.keys(SAH_REF.habilidades).length} poderes e habilidades · ver página</summary>
          <p class="apagado">Página em que a descrição começa.</p>
          <div class="refs-sah-grid">${Object.entries(SAH_REF.habilidades).map(([nome,info])=>`<div class="ref-sah"><strong>${esc(nome)}</strong><small>PDF páginas ${info.pdf_paginas.join(', ')}</small></div>`).join('')}</div>
        </details>
      ` : '<p class="apagado">Índice de referências não carregado.</p>'}
    </section>
    <p class="apagado">É necessário ter direito de redistribuição antes de publicar o texto integral dos suplementos em uma página pública.</p>
  </div>`;
}
function sobre() {
  return `<div class="pagina"><section class="painel"><h1 class="faixa">Sobre</h1>
    <p><b>${NOME_DO_SITE}</b> v${VERSAO} é uma ferramenta de fãs para jogar <i>Ordem Paranormal RPG</i>. Não é um produto oficial.</p>
    <p>Projeto pessoal de <b>Thiago Silva</b>, feito para uso próprio e para aprender programação.</p>
    <p>As descrições de rituais e habilidades localizadas nos arquivos enviados foram transcritas para consulta pessoal. Os itens não localizados estão indicados como pendentes. Verifique o livro oficial para confirmar diagramação, tabelas e regras adicionais. A publicação pública de textos integrais pode exigir autorização dos titulares.</p>
    <div class="so-celular aparencia">${escolhaElemento()}${botaoAnimacoes()}</div>
    <h3 class="titulo-vermelho">Imagens</h3><p>Você pode colocar imagens suas na pasta <span class="dossie-txt">assets/imagens/</span> do site (veja o LEIA-ME de lá): <span class="dossie-txt">capa.jpg</span>, <span class="dossie-txt">classe-combatente.jpg</span>, <span class="dossie-txt">origem-academico.jpg</span> etc. Se o arquivo existir, ele aparece; se não, o espaço some.</p>
    <h3 class="titulo-vermelho">Dados 3D</h3><label class="check"><input type="checkbox" data-acao-check="animacoes" ${animacoesLigadas() ? 'checked' : ''}> <span>Mostrar a animação dos dados 3D</span></label>${htmlEstiloDados()}
    <h3 class="titulo-vermelho">Dano médio</h3><label class="check"><input type="checkbox" data-acao-check="dano-medio" ${danoMedioLigado() ? 'checked' : ''}> <span>Usar o dano médio em vez de rolar (dano, cura e efeitos). Os testes de d20 continuam rolando.</span></label>
    <h3 class="titulo-vermelho">Elementos</h3><p>${[['sangue', '#c8141f', 'Sangue'], ['morte', '#8d8d8d', 'Morte'], ['conhecimento', '#d9a521', 'Conhecimento'], ['energia', '#a64dff', 'Energia'], ['medo', '#f2efe8', 'Medo']].map(([id, cor, n]) => `<span class="etiqueta" style="border-color:${cor}">${sigilo(id, cor)} ${n}</span>`).join(' ')}</p>
    <p class="apagado" style="font-size:.88rem">Os sigilos, o círculo ritual e as pinceladas deste site são desenhos originais, não os símbolos oficiais.</p></section>${painelApp()}</div>`;
}
// Na ficha estes botões ficam dentro da barra fixa (telaFicha); nas outras telas, soltos no canto
function botoesBandeja(naFicha) {
  return `<div class="bandeja">${mesa.papel ? `<button class="btn${mesa.status === 'aberta' || mesa.status === 'conectada' ? ' mesa-on' : ''}" data-acao="mesa-painel" aria-expanded="${!!estado.mesaAberta}">🌐 Mesa</button>` : naFicha ? '<button class="btn" data-acao="mesa-online-ficha">🌐 Entrar online</button>' : ''}${botaoMapa()}${naFicha ? '<button class="btn" data-acao="janela-macros">⚡ Macros</button>' : ''}<button class="btn${presencialLigado() ? ' mesa-on' : ''}" data-acao="historico" aria-expanded="${estado.historicoAberto}" ${presencialLigado() ? 'title="Mesa presencial ligada"' : ''}>🎲 Rolagens</button></div>`;
}
function bandeja() {
  const naFicha = estado.rota?.tela === 'ficha' && ctx.fichaAtual();
  return `${avisoSuaVez() || avisoVersao()}${estado.mapaAberto && mesa.mapa ? painelMapa() : ''}${painelMesa()}${naFicha ? '' : botoesBandeja(false)}
  ${estado.historicoAberto ? `<aside class="historico" aria-label="Histórico de rolagens"><div class="titulo-secao"><h3 style="margin:0">Próxima rolagem</h3><button class="icone-btn" data-acao="historico" aria-label="Fechar">✕</button></div>
    <div class="grade c3" style="grid-template-columns:repeat(3,1fr);gap:6px"><label class="campo"><span>d20 a mais ±</span><input type="number" id="prox-dados" data-prox="dados" value="${proxima.dados}" min="-5" max="5"></label><label class="campo"><span>Bônus</span><input type="number" id="prox-bonus" data-prox="bonus" value="${proxima.bonus}"></label><label class="campo"><span>DT</span><input type="number" id="prox-dt" data-prox="dt" value="${esc(proxima.dt)}" placeholder="—"></label></div>
    <p class="apagado" style="font-size:.8rem;margin:4px 0 8px">Dados e bônus valem só para a próxima rolagem (ex.: Ataque Especial +5, ajuda de aliado +1d20). A DT fica até você apagar.</p>
    ${htmlPresencial(naFicha)}
    <div class="titulo-secao" style="margin-top:14px"><h3 style="margin:0">Histórico</h3><button class="btn pequeno fantasma" data-acao="limpar-historico">Limpar</button></div>${htmlHistorico()}</aside>` : ''}`;
}

function render() {
  const r = estado.rota, noMapa = document.activeElement?.closest('.mapa-palco') && document.activeElement;
  let corpo;
  if (r.tela === 'agentes') corpo = listaAgentes();
  else if (r.tela === 'novo') corpo = telaCriador(estado.criador || (estado.criador = novoRascunho()));
  else if (r.tela === 'ficha') { const f = ctx.fichaAtual(); try { corpo = f && telaFicha(f, estado.ui, botoesBandeja(true)); } catch (e) { corpo = `<div class="pagina">${comProblema(f, e)}<p><a href="#/agentes">Voltar para Agentes</a></p></div>`; } corpo ||= `<div class="pagina"><p class="vazio">Agente não encontrado neste navegador. <a href="#/agentes">Voltar</a></p></div>`; }
  else if (r.tela === 'ver') { const v = estado.vista || {}; corpo = v.ficha ? telaLeitura(v.ficha, estado.ui) : `<div class="pagina"><p class="vazio" role="status">${esc(v.erro || 'Abrindo a ficha…')} ${v.erro ? '<a href="#/agentes">Ir para Agentes</a>' : ''}</p></div>`; }
  else if (r.tela === 'mestre') corpo = telaMestre(estado.fichas, avisoBackup(estado.fichas), r.sub);
  else if (r.tela === 'homebrews') corpo = telaLivro();
  else if (r.tela === 'mesa') corpo = telaEntrarMesa(r.codigo);
  else if (r.tela === 'acervo') corpo = acervo();
  else if (r.tela === 'sobre') corpo = sobre();
  else corpo = inicio();
  const fichaVisual = r.tela === 'ficha' ? ctx.fichaAtual() : r.tela === 'ver' ? estado.vista?.ficha : null;
  htmlMantendoFoco(app, `${topo()}<div class="area-trabalho">${barraContexto()}<main id="conteudo" tabindex="-1">${corpo}</main><footer class="rodape">${NOME_DO_SITE} v${VERSAO} · projeto pessoal de Thiago Silva · ferramenta de fãs para Ordem Paranormal RPG · salvo só neste navegador</footer>${bandeja()}</div>`);
  montarMapas(); noMapa?.focus({ preventScroll: true });
  aplicarContaminacao(fichaVisual, estado.elemento, raizContaminacao);
}
quandoMudar(() => { if (estado.historicoAberto) render(); });

// ---------- Ações gerais ----------
// Botão do menu: animações automáticas (seguem o "reduzir movimento" do sistema) ou sempre ligadas
function botaoAnimacoes() {
  const dadosLigados = animacoesLigadas();
  const sempre = estado.animacoes === 'sempre' && dadosLigados;
  const parado = estado.animacoes !== 'sempre' && sistemaReduzMovimento();
  const texto = sempre ? '✦ Animações: ligadas' : !dadosLigados ? '◌ Ativar animações' : '✦ Animações: automáticas';
  const titulo = sempre ? 'Interface e dados 3D ligados. Clique para seguir a preferência de movimento do sistema.'
    : `${parado ? 'O sistema está reduzindo o movimento. ' : ''}Clique para ativar as animações da interface e os dados 3D.`;
  return `<button class="btn pequeno botao-animacoes${sempre ? ' ligado' : ''}" data-acao="alternar-animacoes" aria-pressed="${sempre}" title="${titulo}">${texto}</button>`;
}
const ponteNaTela = () => { const v = id => document.getElementById(id).value.trim(), urls = v('ponte-urls').split(/\s+/).filter(Boolean); if (!urls.length || !urls.every(u => /^turns?:\S{3,200}$/i.test(u))) { avisar('O endereço começa com turn: ou turns:.', true); return null; } return { urls: urls.slice(0, 6), username: v('ponte-usuario'), credential: v('ponte-senha') }; };
const acoes = {
  'vez-fechar': () => { vezNaTela = false; render(); },
  'vez-comecar': () => { vezNaTela = false; acoes['novo-turno'](); },
  'mesa-mapa': () => { estado.mapaAberto = !estado.mapaAberto; if (estado.mapaAberto) estado.mesaAberta = false; render(); },
  'mesa-painel': () => { estado.mesaAberta = !estado.mesaAberta; render(); },
  // Na ficha: entra na mesa do mestre com esta ficha, só digitando o código
  'mesa-online-ficha': () => { const f = ctx.fichaAtual(); if (!f) return;
    abrirModal('Entrar na mesa online', `<p style="margin-top:0">Peça ao mestre o código da mesa. Você entra com a ficha <b>${esc(f.nome || 'Agente')}</b>: o mestre vê PV, ${'PE/PD'}, Sanidade, Defesa, condições e a foto, e as suas rolagens vão para o feed da mesa. No mapa, a mesa toda vê o seu token com a foto.</p>
      <label class="campo"><span>Código da mesa</span><input id="mesa-codigo-ficha" placeholder="OCULTA-XXXX" autofocus autocomplete="off"></label>`,
      `<button class="btn fantasma" data-acao="fechar-modal">Cancelar</button><button class="btn sangue" data-acao="mesa-online-ficha-ok" data-id="${esc(f.id)}">🌐 Entrar</button>`); },
  'mesa-online-ficha-ok': async el => { const c = normalizarCodigo(document.getElementById('mesa-codigo-ficha')?.value); if (!c) return avisar('Código inválido. Use o formato OCULTA-XXXX.', true);
    fecharModal(); await entrarMesa(c, el.dataset.id); estado.mesaAberta = true; render(); },
  'mesa-ir': () => { const c = normalizarCodigo(document.getElementById('mesa-codigo')?.value); if (!c) return avisar('Código inválido. Use o formato OCULTA-XXXX.', true); location.hash = `#/mesa/${c}`; },
  'mesa-entrar': async el => { await entrarMesa(el.dataset.codigo, el.dataset.id); estado.mesaAberta = true; location.hash = `#/agente/${el.dataset.id}`; },
  'mesa-assistir': async el => { await entrarMesa(el.dataset.codigo, ''); estado.mesaAberta = true; location.hash = '#/'; },
  // Servidor TURN: repassa os dados quando a internet de alguém não deixa conectar direto
  'mesa-ponte': () => { const p = lerPonte();
    abrirModal('Ponte de conexão', `<p style="margin-top:0">A mesa liga os navegadores direto uns nos outros. Algumas redes, como a de empresas e a de certos celulares, bloqueiam isso. Primeiro tente outra rede. Se não resolver, uma <b>ponte</b> (servidor TURN) repassa os dados: serviços como Metered ou Cloudflare dão uma conta com endereço, usuário e senha.</p>
      <p>Basta um dos dois lados ter: se o mestre preencher, vale para todos os jogadores dele.</p>
      <label class="campo"><span>Endereço (um por linha)</span><textarea id="ponte-urls" rows="2" placeholder="turn:exemplo.com:443?transport=tcp">${esc(p?.urls.join('\n') || '')}</textarea></label>
      <div class="grade c2"><label class="campo"><span>Usuário</span><input id="ponte-usuario" autocomplete="off" value="${esc(p?.username || '')}"></label><label class="campo"><span>Senha</span><input type="password" id="ponte-senha" autocomplete="off" value="${esc(p?.credential || '')}"></label></div>
      <p class="apagado">Fica só neste navegador e não vai no backup. Vale a partir da próxima vez que a mesa abrir ou que você entrar.</p><p id="ponte-estado" role="status"></p>`,
      `${p ? '<button class="btn perigo" data-acao="ponte-tirar">Tirar a ponte</button>' : ''}<button class="btn fantasma" data-acao="ponte-testar">Testar</button><button class="btn sangue" data-acao="ponte-salvar">Salvar</button>`); },
  'ponte-testar': async () => { const p = ponteNaTela(), t = document.getElementById('ponte-estado'); if (!p) return; t.textContent = 'Testando…'; t.textContent = await testarPonte(p) ? '✓ A ponte respondeu.' : '✕ A ponte não respondeu. Confira o endereço, o usuário e a senha.'; },
  'ponte-salvar': () => { const p = ponteNaTela(); if (!p) return; guardarPonte(p); fecharModal(); avisar('Ponte salva.'); },
  'ponte-tirar': () => { guardarPonte(null); fecharModal(); avisar('Ponte removida.'); },
  'mesa-sair': () => { if (!confirm('Sair da mesa online?')) return; sairDaMesa(); estado.mesaAberta = false; render(); },
  'mostrar': el => { const k = el.dataset.k; if (!abertos.delete(k)) abertos.add(k); render(); },
  'menu-lateral': () => {
    const esconder = !menuEscondido(); if (esconder) document.documentElement.dataset.menu = 'escondido'; else delete document.documentElement.dataset.menu;
    try { localStorage.setItem('fichaoculta-menu', esconder ? 'escondido' : ''); } catch {}
    render(); window.dispatchEvent(new Event('resize')); // a contaminação mede a área de novo
  },
  'alternar-animacoes': () => {
    estado.animacoes = estado.animacoes === 'sempre' && animacoesLigadas() ? 'sistema' : 'sempre';
    salvarAnimacoes(estado.animacoes);
    aplicarAnimacoes(estado.animacoes);
    ligarAnimacoes(estado.animacoes === 'sempre' ? true : null);
    render();
    avisar(estado.animacoes === 'sempre' ? 'Animações sempre ligadas.' : sistemaReduzMovimento() ? 'Animações seguindo o sistema: ele pede menos movimento, então ficam paradas.' : 'Animações seguindo o sistema.');
  },
  ...acoesBackup(ctx), ...acoesCriador(ctx), ...acoesFicha(ctx), ...acoesMestre(ctx), ...acoesCris(ctx), ...acoesCompartilhar(ctx), ...acoesApp,
  'fechar-modal': () => fecharModal(),
  'fechar-modal-fundo': (el, ev) => { if (ev.target === el) fecharModal(); },
  'novo-agente': (el, ev) => { ev.preventDefault(); estado.criador = novoRascunho(); if (location.hash === '#/novo') render(); else location.hash = '#/novo'; },
  'abrir-livro-digital': el => abrirLivroDigital(el.dataset.livro),
  'pagina-livro': el => { paginaDigital = Number(el.dataset.pagina)||1; render(); document.getElementById('leitor-privado')?.scrollIntoView({block:'start'}); },
  'ir-pagina-livro': () => { const n=Number(document.getElementById('biblioteca-ir-pagina')?.value); if(!livroDigital || !Number.isInteger(n) || n<1 || n>livroDigital.paginas.length) return; paginaDigital=n;render();document.getElementById('leitor-privado')?.scrollIntoView({block:'start'}); },
  'buscar-livro-digital': () => { buscaLivroDigital=document.getElementById('biblioteca-buscar')?.value||''; render(); document.getElementById('leitor-privado')?.scrollIntoView({block:'start'}); },
  'historico': () => { estado.historicoAberto = !estado.historicoAberto; render(); },
  'limpar-historico': () => limparHistorico(),
  'resolver-efeito-ritual': el => resolverEfeitoRitual(el.dataset.token),
  'rerrolar-ultimo': () => rerrolarUltimo(),
  'rolar-dano-ultimo': el => { const u = ultimaRolagem(); if (!u) return; const mais = cobrarAcerto(ctx, undefined, el.dataset.crit === '1' && u.mult); if (!mais) return; fecharModal(); rolarDanoUI({ titulo: u.tituloDano || u.titulo.replace(/^Ataque/, 'Dano'), quem: u.quem, formula: somarPartes(u.formulaDano, mais.partes), partes: u.partesDano && [...u.partesDano, ...mais.partes], nota: mais.nota, gruposCritico: u.gruposCritico, multiplicador: el.dataset.crit === '1' ? mais.mult || u.mult : 1, adicional: el.dataset.crit === '1' ? (u.criticoExtra || '') : '', rotulo: u.rotuloDano || '', arma: u.tipo === 'ataque' }); },
  'importar': async () => {
    const arq = await escolherArquivo('.json,application/json'); if (!arq) return;
    if (arq.size > 300_000_000) return avisar('Arquivo grande demais.', true);
    try {
      const j = JSON.parse(await arq.text());
      if (ctx.abrirBackup(j)) return;
      if (j.tipo === TIPO_COPIA) return abrirCopia(j);
      if (j.tipo === TIPO_PACOTE) return abrirPacote(j);
      if (abrirArquivoCampanha(j)) return;
      if (j.tipo === TIPO_COPIA_HB) return abrirCopiaHomebrews(j);
      const lista = j.tipo === 'fichaoculta-fichas' ? j.fichas : j.tipo === 'fichaoculta-ficha' ? [j.ficha] : Array.isArray(j) ? j : [j.ficha || j];
      if (!ctx.adicionarFichas(lista.map(normalizar))) return;
      render(); avisar(`${lista.length} agente(s) importado(s).`);
    } catch { avisar('Não consegui ler esse arquivo. Ele precisa ser uma ficha exportada por este site.', true); }
  },
  'exportar-todos': () => baixarArquivo(`agentes-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ tipo: 'fichaoculta-fichas', versao: 1, fichas: estado.fichas }, null, 2)),
};
const checks = { ...checksFicha(ctx), ...checksCompartilhar, ...checksPresencial(() => render()), 'dano-medio': el => { ligarDanoMedio(el.checked); render(); avisar(el.checked ? 'Dano médio ligado: dano e cura usam a média.' : 'Dano médio desligado: os dados voltam a ser rolados.'); }, 'animacoes': el => { ligarAnimacoes(el.checked); render(); avisar(el.checked ? 'Animação ligada.' : 'Animação desligada.'); } };

document.addEventListener('click', ev => {
  const alvo = ev.target.closest('[data-acao]');
  if (!alvo || alvo.disabled) return;
  const fn = acoes[alvo.dataset.acao];
  if (!fn) return;
  if (alvo.tagName === 'BUTTON') ev.preventDefault();
  try { fn(alvo, ev); } catch (e) { console.error(e); avisar('Algo deu errado: ' + e.message, true); }
});

// Campos: digitar salva sem redesenhar (o teclado não fecha); mudar número/seleção redesenha.
function aoEditar(ev, final) {
  const el = ev.target;
  if ('elementoVisual' in el.dataset) {
    if (final && ELEMENTOS_VISUAIS.some(e => e.id === el.value)) {
      estado.elemento = el.value; salvarElemento(el.value); aplicarElemento(el.value); render();
    }
    return;
  }
  if (el.dataset.estiloDados) { if (final) { mudarEstiloDados(el.dataset.estiloDados, el.value); render(); } return; }
  if (el.dataset.acaoCheck) { if (final) checks[el.dataset.acaoCheck]?.(el, ev); return; }
  if (el.dataset.limiteItem != null) { // limites de itens por categoria (editados à mão)
    if (!final) return; const f = ctx.fichaAtual(); if (!f) return; const d = derivar(f);
    const lim = [...(f.limitesItens || d.patente.itens)]; lim[Number(el.dataset.limiteItem)] = inteiro(el.value, 0, 20, 0);
    f.limitesItens = lim; ctx.salvarFicha(normalizar(f)); Object.assign(f, normalizar(f)); render(); return;
  }
  if (el.dataset.prox) { proxima[el.dataset.prox] = el.dataset.prox === 'dt' ? el.value : inteiro(el.value, -50, 50, 0); return; }
  if (el.dataset.ritFiltro) { estado.ui.ritFiltro[el.dataset.ritFiltro] = el.value; if (final || el.type === 'search') render(); return; }
  if ('mesaPermissao' in el.dataset) {
    if (!final || mesa.papel !== 'jogador' || !['consulta', 'editar'].includes(el.value)) return;
    const ficha = estado.fichas.find(f => f.id === mesa.fichaId);
    if (!ficha) return;
    ficha.permissoesMesa ||= {};
    ficha.permissoesMesa[mesa.codigo] = el.value;
    ctx.salvarFicha(normalizar(ficha));
    render();
    return;
  }
  if (el.dataset.filtroDesconhecido) { filtrarRitualDesconhecido(); return; }
  if (el.dataset.filtroItens) {
    const valor = campo => document.querySelector(`.modal [data-filtro-itens="${campo}"]`)?.value || '';
    const busca = valor('busca').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const fonte = valor('fonte'), grupo = valor('grupo');
    let encontrados = 0;
    document.querySelectorAll('.modal [data-fonte][data-grupo][data-busca]').forEach(cartao => {
      cartao.hidden = (fonte && cartao.dataset.fonte !== fonte) || (grupo && cartao.dataset.grupo !== grupo) || !cartao.dataset.busca.includes(busca);
      if (!cartao.hidden) encontrados++;
    });
    document.getElementById('catalogo-itens-vazio').hidden = encontrados > 0;
    return;
  }
  if ('filtroModal' in el.dataset) { const q = el.value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); document.querySelectorAll('.modal [data-busca]').forEach(b => { b.hidden = q && !b.dataset.busca.includes(q); }); return; }
  if (campoMecanica(el, final)) return;
  const m = campoMestre(el, ctx, final);
  if (m) { if (final && m === 'cheio') render(); return; }
  const c = campoCriador(ctx, el, final);
  if (c) {
    if (c === 'cheio' && (final || el.type === 'search')) render();
    else { // digitação: só atualiza o botão Avançar e a dica, sem redesenhar
      const prob = problemasDoPasso(estado.criador); const bt = document.querySelector('[data-acao="cri-avancar"]');
      if (bt) bt.disabled = prob.length > 0;
      const dica = document.querySelector('.pagina .linha.fim [role="status"]'); if (dica) dica.textContent = prob[0] || '';
    }
    return;
  }
  if (!el.dataset.campo) return;
  const f = ctx.fichaAtual(); if (!f) return;
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.tagName === 'SELECT' && v.startsWith('hb:')) { if (final) { escolherDoLivro(f, v.slice(3)); render(); } return; } // trilha e origem do livro
  const tipo = el.dataset.tipo;
  if (tipo === 'int') v = inteiro(v, -9999, 99999, 0);
  if (tipo === 'num') v = numero(v, 0, 999, 0);
  if (tipo === 'bool') v = !!el.checked;
  if (tipo === 'recurso') { v = el.value === '' ? null : inteiro(v, 0, 9999, 0); if (!final) return; }
  if ((tipo === 'int' || tipo === 'num') && !final && el.tagName === 'INPUT') return; // número: só ao terminar
  if (final && /^(itens\.\d+\.(ativo|qtd)|protecoes\.\d+\.vestida)$/.test(el.dataset.campo)) registrarMaldições(f);
  definir(f, el.dataset.campo, v);
  if (final && /^(itens\.\d+\.ativo|protecoes\.\d+\.vestida)$/.test(el.dataset.campo) && v) registrarMaldições(f);
  const precisa = final || el.tagName === 'SELECT' || tipo === 'bool';
  if (precisa) { const n = normalizar(f); Object.assign(f, n); }
  ctx.salvarFicha(f);
  if (precisa && (el.tagName === 'SELECT' || tipo || el.type === 'checkbox' || el.dataset.campo === 'idade')) render();
}
document.addEventListener('input', ev => { if(ev.target.matches('[data-acervo-busca]')){
  const q=ev.target.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  document.querySelectorAll('[data-acervo-pagina]').forEach(el=>{const txt=el.textContent.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');el.hidden=!!q&&!txt.includes(q)});
  document.querySelectorAll('[data-acervo-volume]').forEach(el=>{el.hidden=!!q && !el.querySelector('[data-acervo-pagina]:not([hidden])')}); return;
 } aoEditar(ev, false); });
document.addEventListener('change', ev => aoEditar(ev, true));
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && $('#modal-raiz').firstChild) fecharModal(); else if (!$('#modal-raiz').firstChild && teclaMapa(ev)) ev.preventDefault(); else if (ev.key === 'Escape' && estado.mapaAberto) acoes['mesa-mapa'](); else if (ev.key === 'Tab') tabNaJanela(ev); });

// ---------- Outras abas deste navegador ----------
function sincronizar() {
  const fichas = sincronizarFichas(), mestre = sincronizarMestre(); // as duas sempre
  if (fichas) mandarResumo();
  if (fichas || mestre) render();
}
addEventListener('storage', ev => {
  if (ev.key === 'fichaoculta-recebidos') { lerRecebidos(); render(); }
  else if (['fichaoculta-lixeira', 'fichaoculta-campanhas'].includes(ev.key)) render();
  else if (['fichaoculta-fichas', 'fichaoculta-mestre'].includes(ev.key)) sincronizar();
});
// O celular congela a aba escondida e ela perde os avisos acima: confere ao voltar
document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });

// ---------- Início ----------
aplicarCorResultado();
estado.rota = lerRota();
if (estado.rota.tela === 'novo') estado.criador = novoRascunho();
if (estado.rota.tela === 'acervo' && estado.rota.livro) abrirLivroDigital(estado.rota.livro, estado.rota.pagina);
// ---------- Mesa online ----------
ouvintesRolagem.push(rolagemNaMesa);
quandoMesaMudar(() => render());
quandoPedirFicha(() => mandarResumo(true));
quandoComando(aplicarComandoDoMestre);
quandoSuaVez(() => { vezNaTela = true; try { navigator.vibrate?.(250); } catch {} avisar('Sua vez no combate!'); });
quandoReceberHomebrew(r => avisar(`${r.quem} enviou um homebrew: ${r.homebrew.nome}. Está no Livro de homebrews.`));
quandoMostrar(item => { estado.mesaAberta = true; render(); avisar(`O mestre mostrou: ${item.nome}`); });
lerRecebidos();
abrirVista();
ligarApp(() => render());
voltarSeEstavaNaMesa();                        // jogador que recarregou volta para a mesa
if (codigoGuardadoDoMestre()) abrirMesa({ quieto: true }); // mestre que recarregou reabre a mesa com o mesmo código
render();
Promise.all([carregarTextos(), carregarAcervo()]).then(render);
try { navigator.storage?.persist?.(); } catch {}
