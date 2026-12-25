// ficha-trilha.js — a janela "Painel da trilha", de todas as classes: reservas, escolhas, preparos e botões de cada habilidade. As contas estão em trilhas.js e regras.js.
import { CIRCULOS, CLASSES, GRAUS, ITENS_CATALOGO, MODIFICACAO, NEX, PERICIAS, PODER, PODERES, RITUAIS, TRILHA, TRILHAS, USAVEIS } from './catalogo.js?v=0.84.1';
import { nomeMaldicao } from './amaldicoados.js?v=0.84.1';
import { recuperar, sofrerDano } from './combate.js?v=0.84.1';
import { ELEM, botaoUsar, HABILIDADES_MANUAIS, gastar, janelaEscolha, textoCompleto } from './ficha-base.js?v=0.84.1';
import { MALDICOES_ACESSORIO, campoMod, ehAcessorio, itemEspecial, novoDoCatalogo, numerosAlvo, opcoesMod } from './ficha-inventario.js?v=0.84.1';
import { escolhaDoPoder } from './ficha-poderes.js?v=0.84.1';
import { adicionarRitualCatalogo } from './ficha-rituais.js?v=0.84.1';
import { classeDaFicha } from './natureza.js?v=0.84.1';
import { cumpreRequisito, derivar, ehSobrevivente, normalizar, quantidadeMaldicoes, temTrilha, trilhasEmprestadas } from './regras.js?v=0.84.1';
import { abrirModal, fecharModal, rolarDanoUI, rolarSolto } from './rolagem.js?v=0.84.1';
import { EXPLOSIVOS, GASTOS, dobrarDados, normalizarPainel, novaMissao, presenteDaObsessao } from './trilhas.js?v=0.84.1';
import { esc, inteiro, uid } from './util.js?v=0.84.1';

const PERFORMATICO = ['performatico', 'performatico-especialista', 'performatico-ocultista'];
// Quantas habilidades de uma trilha a ficha tem (própria ou emprestada)
const quantas = (f, id) => [2, 8, 13, 20].filter(n => (id === 'performatico' ? PERFORMATICO : [id]).some(t => temTrilha(f, t, n))).length;
const contexto = f => { const d = derivar(f); return { f, d, k: d.pd ? 'PD' : 'PE', san: d.pd ? 'PD' : 'SAN', at: d.atributosEfetivos, e: f.painel || normalizarPainel(), n: id => quantas(f, id) }; };
const gastosDe = (nome, c) => { const g = GASTOS[nome]; return (typeof g === 'function' ? g(c) : g) || []; };
export const multFrase = (d, mult) => (d.atributosEfetivos.pre > mult ? d.atributosEfetivos.pre : mult + 1);
export const temFrase = f => quantas(f, 'performatico') >= 2;

const botao = (acao, texto, extra = '', trava = false, classe = 'btn pequeno') => `<button class="${classe}" data-acao="${acao}" ${extra} ${trava ? 'disabled' : ''}>${texto}</button>`;
const linha = (nome, texto, lado) => `<div class="def-linha"><span>${nome ? `<b>${esc(nome)}</b>` : ''}<small class="apagado">${esc(texto)}</small></span><span class="linha">${lado}</span></div>`;
const custo = (n, k) => `<span class="etiqueta">${n} ${k}</span>`;
const maisMenos = (acao, nome, n, max) => `<span class="linha" style="flex-wrap:nowrap">${botao(acao, '−', `data-n="-1" aria-label="${nome}: tirar 1"`, n <= 0)}${botao(acao, '+', `data-n="1" aria-label="${nome}: somar 1"`, n >= max)}</span>`;
const ligado = (f, id) => f.efeitos.some(e => e.uid === id);
const alternar = (c, id, trava) => botao('trilha-ligar', ligado(c.f, id) ? 'Desligar' : 'Ligar', `data-id="${id}" aria-pressed="${ligado(c.f, id)}"`, trava && !ligado(c.f, id), `btn pequeno${ligado(c.f, id) ? ' sangue' : ''}`);
const selosDe = f => f.itens.filter(i => i.seloMeu).reduce((s, i) => s + i.qtd, 0);
const explosivosDe = f => f.itens.filter(i => i.autoral === 1).reduce((s, i) => s + i.qtd, 0);
const limiteSelos = c => Math.max(1, c.at.pre) * (c.f.poderes.some(p => p.id === 'criar-selo') ? 2 : 1);
const dtExplosivo = (c, nome) => { const atr = EXPLOSIVOS[nome]?.[1]; if (atr === '') return 0; const poder = c.f.poderes.some(p => p.id === 'perito-em-explosivos'); return 10 + c.d.limitePE + c.at[atr || 'agi'] + (c.n('granadeiro') >= 2 ? c.at.int * (poder ? 2 : 1) : 0); };
const nomeDaMaldicao = id => MODIFICACAO[id]?.nome || nomeMaldicao(id);
const semInterludio = f => f.interludio.acoes.length >= 2;

// Efeitos que o jogador liga e desliga
const EFEITOS = {
  'trilha-alvo': c => ({ nome: `Estudar Fraquezas${c.e.alvo ? `: ${c.e.alvo}` : ''}`, ef: { todasPericias: c.e.pistas }, nota: 'só contra o ser estudado' }),
  'trilha-presa': c => ({ nome: `Presa${c.e.presa ? `: ${c.e.presa}` : ''}`, ef: { dadosTodas: 1, margemTodas: 1, multTodas: 1, rd: 5 }, nota: 'só contra seres do tipo escolhido' }),
};

// O que aparece dentro de cada habilidade, além do texto e dos botões de gasto
const PAINEL = {
  'Poder Não Desejado': c => { const max = c.d.pontosPossessao, tem = Math.max(0, max - c.e.ppGastos), turno = c.e.ppTurno === c.f.numTurno ? c.e.ppNoTurno : 0;
    return linha(`Pontos de possessão: ${tem} de ${max}`, `Neste turno: ${turno} de ${Math.max(0, c.at.pre)} (o limite é a sua Presença).${turno > c.at.pre ? ' Passou do limite.' : ''} Dormir devolve ${c.n('possuido') >= 2 ? 2 : 1}.`, maisMenos('trilha-pp', 'Pontos de possessão', tem, max))
      + linha('Gastar 1 ponto', 'Escolha o que recuperar.', botao('trilha-pp-usar', '+10 PV', 'data-rec="pv"', !tem, 'btn pequeno usar') + botao('trilha-pp-usar', `+2 ${c.k}`, 'data-rec="pe"', !tem, 'btn pequeno usar')); },
  'Ele Me Ensina': c => { const t = TRILHA[c.f.escolhas.eleMeEnsina], usouTranscender = c.f.poderes.some(p => p.id === 'transcender' && p.via === 'trilha');
    return linha(t ? `Você recebeu ${t.habilidades[0].nome}` : usouTranscender ? 'Você escolheu transcender' : 'Escolha pendente', t ? `Primeiro poder da trilha ${t.nome}.` : usouTranscender ? 'Para trocar, remova esse Transcender na aba Habilidades.' : 'Transcender, ou o primeiro poder de outra trilha de ocultista.', botao('trilha-ensina', t ? 'Trocar' : 'Escolher', '', usouTranscender)); },
  'Tornamo-nos Um': c => { const el = c.d.afinidade, usos = c.f.usosCena['trilha-saber'] || 0;
    const p = { sangue: ['Presente da Obsessão', 'Recupera 50 PV. Até o seu próximo turno, o bônus de treinamento vira +35 nas perícias de Força e Vigor e em Intimidação, e −10 nas outras de Presença.'], morte: ['Presente do Tempo', 'Um turno a mais, na última contagem de iniciativa da rodada.'], energia: ['Presente do Espaço', 'Teletransporte para um ponto em alcance médio.'],
      conhecimento: ['Presente do Saber', `Um poder qualquer até o fim da cena. Depois, Vontade DT ${20 + 5 * c.e.saber}: se falhar, perde ${c.e.saber + 1}d6 de ${c.san}.`] }[el];
    return p ? linha(p[0], p[1], custo(6 + c.d.custoCondicao, c.k) + botao('trilha-presente', el === 'conhecimento' && usos ? 'Usado na cena' : 'Usar', `data-el="${el}"`, el === 'conhecimento' && usos, 'btn pequeno usar')) : '<p class="aviso-regra">Desenvolva a afinidade com um elemento para receber o presente dele.</p>'; },
  'Ensaio': c => linha(`Ensaiar combate: +${c.n('performatico')} na margem de ameaça`, 'Uma ação de interlúdio. Vale em todos os seus ataques até o próximo interlúdio.', ligado(c.f, 'trilha-ensaio') ? '<span class="etiqueta">Valendo</span>' : botao('trilha-ensaiar', 'Ensaiar', '', semInterludio(c.f), 'btn pequeno usar')),
  'Mosh Pit': c => { const n = c.f.efeitos.find(e => e.uid === 'trilha-mosh')?.ef.moshPit || 0;
    return linha(`Cercando o alvo: ${n ? `${n} (+${n}d6 no dano)` : 'desligado'}`, 'Conte você e cada aliado que está flanqueando ou ao lado do alvo, até 5. Precisa estar flanqueando.', maisMenos('trilha-mosh', 'Quem cerca o alvo', n, 5)); },
  'Ritmo Contagiante': c => { const e = c.f.efeitos.find(x => x.uid === 'trilha-ritmo');
    return linha(e ? `Defesa +${e.ef.defesa} nesta cena` : 'Começo do combate: +5 na Defesa', 'Você e os aliados em alcance médio. Cada crítico seu aumenta em +1.', e ? botao('trilha-ritmo', 'Fiz um crítico (+1)', '', false, 'btn pequeno usar') : botao('trilha-ritmo', 'Começar', '', false, 'btn pequeno usar')); },
  'Estudar Fraquezas': c => linha(c.e.alvo ? `Alvo: ${c.e.alvo} · ${c.e.pistas} pista(s)` : 'Nenhum ser estudado', 'Uma ação de interlúdio e uma pista ligada ao ser. Cada pista dá uma informação e +1 nos testes contra ele até o fim da missão.', botao('trilha-alvo', c.e.alvo ? 'Trocar o alvo' : 'Escolher o alvo') + botao('trilha-estudar', 'Estudar uma pista', '', !c.e.alvo || semInterludio(c.f), 'btn pequeno usar'))
    + (c.e.pistas ? linha('Lutando contra ele agora', `+${c.e.pistas} nos testes de perícia. Desligue quando o teste não for contra ele.`, alternar(c, 'trilha-alvo')) : ''),
  'Estudar a Presa': c => linha(c.e.presa ? `Presa: ${c.e.presa}` : 'Nenhum tipo de ser escolhido', 'Só um tipo por vez, de criatura paranormal ou cultista que você estudou.', botao('trilha-presa-tipo', c.e.presa ? 'Trocar' : 'Escolher'))
    + (c.e.presa ? linha('Lutando contra a presa agora', '+1d20 nos testes, +1 na margem de ameaça, +1 no multiplicador de crítico e RD 5.', alternar(c, 'trilha-presa')) : ''),
  'Multifacetado': c => { const agora = trilhasEmprestadas(c.f).filter(x => x.de === 'Multifacetado');
    return linha(agora.length ? `Agora: ${agora.map(x => TRILHA[x.id].nome).join(', ')}` : 'Assumir outra trilha', `Uma vez por cena. Os 5 pontos só voltam no fim da missão${c.e.sanPresa ? ` (presos agora: ${c.e.sanPresa})` : ''}.${c.e.usadas.length ? ` Já usadas nesta missão: ${c.e.usadas.map(id => TRILHA[id].nome).join(', ')}.` : ''}`, custo(5, c.san) + botao('multifacetado', 'Escolher', '', agora.length || c.f.usosCena['trilha-multifacetado'], 'btn pequeno usar')); },
  'Compreensão de Maldições': c => linha('Estudar um item amaldiçoado', `Uma ação de interlúdio e Ocultismo DT 10 + 5 por categoria. Você aprende o ritual do item, ou passa a maldição para outro item ou para uma tatuagem. O item é consumido.`, custo(3 + c.d.custoCondicao, c.k) + botao('trilha-compreender', 'Escolher o item', '', semInterludio(c.f), 'btn pequeno usar')),
  'Reproduzir Maldição': c => linha(`Maldições memorizadas: ${c.e.memorizadas.length}`, c.e.memorizadas.map(nomeDaMaldicao).join(', ') || 'Nenhuma ainda. Precisa ser uma maldição com que você já lidou.', custo(3 + c.d.custoCondicao, c.k) + botao('trilha-memorizar', 'Memorizar', '', semInterludio(c.f)))
    + (c.e.memorizadas.length ? linha('Aplicar em um item', `Ocultismo DT 10 + 5 por categoria. Vale até o fim da missão.${c.n('maledictologo') >= 4 ? ' Maldição Suprema: o item conta 3 categorias a menos.' : ''}`, custo(3 + c.d.custoCondicao, c.k) + botao('trilha-aplicar', 'Escolher', '', semInterludio(c.f), 'btn pequeno usar')) : '')
    + (c.e.emprestadas.length ? `<p class="apagado">Valendo até o fim da missão: ${c.e.emprestadas.map(x => esc(nomeDaMaldicao(x.mod))).join(', ')}.</p>` : ''),
  'Meus Bebês': c => { const n = c.n('granadeiro'), tem = explosivosDe(c.f), dobro = n >= 4;
    return linha(`Explosivos autorais: ${tem}`, `Você começa a missão com ${n}. Eles não contam no limite de itens.`, botao('trilha-explosivo-novo', 'Adicionar', 'data-autoral="1"'))
      + c.f.itens.filter(i => i.autoral && i.qtd > 0).map(i => { const x = EXPLOSIVOS[i.nome], dt = dtExplosivo(c, i.nome), dano = x?.[0].map(y => (dobro ? dobrarDados(y) : y)).join(' + ');
        return linha(`${i.nome}${i.qtd > 1 ? ` ×${i.qtd}` : ''}${i.autoral === 2 ? ' (apressado)' : ''}`, [dano && `${dano} de dano${dobro ? ' (dobrado)' : ''}`, dt && `DT ${dt}`, n >= 2 && 'área +6 m', i.autoral === 2 && '25% de chance de explodir na mão'].filter(Boolean).join(' · '),
          botao('trilha-explosivo-usar', 'Usar', `data-uid="${esc(i.uid)}" aria-label="Usar ${esc(i.nome)}"`, false, 'btn pequeno usar') + (dobro ? botao('trilha-explosivo-usar', `Como movimento (${4 + c.d.custoCondicao} ${c.k})`, `data-uid="${esc(i.uid)}" data-mov="1"`) : '')); }).join(''); },
  'Fogo Amigo': c => { const x = c.f.poderes.some(p => p.id === 'perito-em-explosivos') ? 2 : 1; return `<p class="apagado">Já nas contas acima: +${c.at.int * x} na DT dos seus explosivos. Você pode tirar ${c.at.int * x} alvo(s) da explosão.</p>`; },
  'O Calor do Momento': c => linha('Fabricar às pressas', 'Ação completa. Ao usar, de 1 a 25 no d100 ele explode na sua mão.', custo(4 + c.d.custoCondicao, c.k) + botao('trilha-explosivo-novo', 'Fabricar', 'data-autoral="2"', false, 'btn pequeno usar')),
  'Método Intuitivo': c => { const tem = selosDe(c.f), max = limiteSelos(c), porAcao = 1 + c.n('criptologista');
    return linha(`Selos criados: ${tem} de ${max}`, `Uma ação de interlúdio rende ${porAcao} selos, e cada um custa os ${c.k} do ritual.${c.e.selosLivres ? ` Ainda dá para fazer ${c.e.selosLivres} nesta ação.` : ''}`, botao('trilha-selo', 'Fazer selo', '', tem >= max || (!c.e.selosLivres && semInterludio(c.f)) || !c.f.rituais.length, 'btn pequeno usar'))
      + c.f.itens.map((i, k) => (i.seloMeu && i.qtd > 0 ? linha(`Selo: ${i.nota}${i.qtd > 1 ? ` ×${i.qtd}` : ''}`, i.nome, botao('usar-selo', 'Usar', `data-i="${k}" aria-label="Usar o selo de ${esc(i.nota)}"`, false, 'btn pequeno usar')) : '')).join(''); },
  'Palavras-chave': c => linha('Depois de passar no teste para acalmar', `Cada ponto gasto devolve 1 de Sanidade à pessoa, até o seu limite (${c.d.limiteAcao}).`, botao('trilha-palavras', 'Em um aliado', '', false, 'btn pequeno usar') + botao('trilha-palavras', 'Em mim', 'data-eu="1"')),
  'Reprogramação Mental': c => linha('Reprogramar uma pessoa voluntária', 'Uma ação de interlúdio sua e uma dela. Na ficha dela: Notas › Interlúdio › Receber de um aliado.', custo(5 + c.d.custoCondicao, c.k) + botao('trilha-reprogramar', 'Usar', '', semInterludio(c.f), 'btn pequeno usar')),
  'Gladiador Paranormal': () => linha('Acertei um ataque corpo a corpo', '+2 temporários, até o seu limite por cena.', botao('gladiador', 'Receber', '', false, 'btn pequeno usar')),
};

const poderDeGasto = (c, nome) => gastosDe(nome, c).map((g, i) => {
  const usos = c.f.usosCena[`trilha-${nome}-${i}`.slice(0, 60)] || 0, gasto = (g.custo || 0) + (g.sobe || 0) * usos, noTurno = g.rodada && c.f.gastosPE.some(x => x.nome === (g.nome || nome).slice(0, 60) && x.turno === c.f.numTurno && x.cena === c.f.numCena);
  const usado = (g.cena && usos) || (g.missao && c.e.daMissao.includes(nome)), extra = `data-nome="${esc(nome)}" data-i="${i}"`;
  return linha(g.nome || '', `${g.texto}${g.dt ? ` DT ${10 + c.d.limitePE + c.at[g.dt]}.` : ''}${noTurno ? ' Já usado neste turno.' : ''}`, `${gasto ? custo(`${gasto + c.d.custoCondicao}${g.quantos ? ' cada' : ''}`, c.k) : ''}${g.cura
    ? botao('trilha-gastar', 'Em mim', extra + ' data-eu="1"', false, 'btn pequeno usar') + botao('trilha-gastar', 'Em um aliado', extra)
    : botao('trilha-gastar', usado ? 'Usado' : 'Usar', `${extra} aria-label="Usar: ${esc(g.nome || nome)}"`, usado, 'btn pequeno usar')}`);
}).join('');

function resumo(c) {
  const { f, d, e } = c, partes = [], explosivos = explosivosDe(f), selos = selosDe(f);
  if (d.pontosPossessao) partes.push(`${Math.max(0, d.pontosPossessao - e.ppGastos)} de ${d.pontosPossessao} pontos de possessão`);
  if (e.alvo && c.n('cacador')) partes.push(`alvo: ${e.alvo} (+${e.pistas})`);
  if (e.presa && c.n('cacador')) partes.push(`presa: ${e.presa}`);
  if (e.sanPresa) partes.push(`${e.sanPresa} de ${d.pd ? 'determinação' : 'Sanidade'} só volta no fim da missão`);
  if (e.emprestadas.length) partes.push(`${e.emprestadas.length} maldição(ões) até o fim da missão`);
  if (explosivos) partes.push(`${explosivos} explosivo(s) autoral(is)`);
  if (selos) partes.push(`${selos} selo(s) seus`);
  return partes.join(' · ');
}
const temJanela = (f, d) => !!d.trilha && !d.monstro || trilhasEmprestadas(f).length > 0;
export const botaoTrilha = (f, d) => { if (!temJanela(f, d)) return ''; const r = resumo(contexto(f)); return `<div class="linha" style="margin:4px 0 12px"><button class="btn sangue" data-acao="trilha-janela">Painel da trilha</button>${r ? ` <span class="etiqueta">${esc(r)}</span>` : ''}</div>`; };
export const linhaTrilha = (f, d) => { const r = temJanela(f, d) && resumo(contexto(f)); return r ? `<div class="status-item positivo"><div><b>Trilha${d.trilha ? ` · ${esc(d.trilha.nome)}` : ''}</b><small>${esc(r)}</small></div><button class="btn pequeno" data-acao="trilha-janela">Painel</button></div>` : ''; };

function janela(f) {
  const c = contexto(f), { d } = c;
  const etiqueta = h => `<span class="etiqueta">${ehSobrevivente(f) ? `Estágio ${h.nivel}` : `NEX ${NEX[h.nivel - 1]}%`}</span>`;
  const bloco = (h, meta, tem) => { const nome = h.nome, livro = textoCompleto('habilidades', nome), corpo = tem ? `${PAINEL[nome]?.(c) || ''}${poderDeGasto(c, nome)}` : '', usar = tem && !PAINEL[nome] && !HABILIDADES_MANUAIS.has(nome) && (!gastosDe(nome, c).length || USAVEIS[nome]?.ef) ? botaoUsar(nome, d) : '';
    return `<div class="hab${tem ? '' : ' trancada'}"><span class="meta">${meta}${usar}</span><b>${esc(nome)}</b>${corpo || livro ? '' : `<p>${esc(h.resumo)}</p>`}${corpo ? corpo + (livro ? `<details class="texto-livro-box"><summary>Texto completo do livro</summary><div class="texto-completo">${esc(livro)}</div></details>` : '') : livro ? `<div class="texto-completo">${esc(livro)}</div>` : ''}</div>`; };
  const grupo = (titulo, blocos) => (blocos.length ? `<h3 class="titulo-vermelho">${esc(titulo)}</h3><div class="lista-hab">${blocos.join('')}</div>` : '');
  const daMissao = f.painel && (['cacador', 'agente-secreto', 'maledictologo', 'possuido', 'negociador'].some(id => c.n(id)) || c.e.sanPresa || c.e.emprestadas.length);
  abrirModal(d.trilha ? `Painel · ${d.trilha.nome}` : 'Painel da trilha', `<div class="trilha-janela">
    ${d.trilha && !d.monstro ? `<div class="lista-hab">${d.trilhaHabs.map(h => bloco(h, etiqueta(h), h.liberada)).join('')}</div>` : ''}
    ${trilhasEmprestadas(f).map(e => grupo(`${e.de}: ${TRILHA[e.id].nome}`, TRILHA[e.id].habilidades.filter(h => (e.so ? h.nivel === e.ate : h.nivel <= e.ate)).map(h => bloco(h, `<span class="etiqueta">${esc(e.de)}</span>`, true)))).join('')}
    ${grupo(`Classe: ${classeDaFicha(f).nome}`, d.habilidades.map(h => bloco(h, h.nome === 'Ataque Especial' ? '<span class="etiqueta">Aparece ao tocar em Atacar</span>' : /^(Perito|Eclético|Engenhosidade)$/.test(h.nome) ? '<span class="etiqueta">Aparece ao tocar na perícia</span>' : '', true)))}</div>`,
    `${daMissao ? '<button class="btn" data-acao="trilha-missao">Nova missão</button><span class="espaco"></span>' : ''}<button class="btn sangue" data-acao="fechar-modal">Pronto</button>`, true);
}

export function acoesTrilha(ctx, h) {
  const { f, quem, testar } = h;
  const gravar = ficha => { Object.assign(ficha, normalizar(ficha)); ctx.salvarFicha(ficha); ctx.render(); };
  const aberta = () => document.querySelector('.trilha-janela')?.closest('.modal');
  // Muda o painel, guarda e redesenha a janela no mesmo lugar
  const mudar = fn => { const ficha = f(), topo = aberta()?.scrollTop; fn(ficha.painel ||= normalizarPainel(), ficha); gravar(ficha); janela(ficha); if (topo) aberta().scrollTop = topo; };
  const c = () => contexto(f());
  const pagar = (ficha, n, nome) => { const d = derivar(ficha), k = d.pd ? 'PD' : 'PE'; if (!n || gastar(ficha, d, n + d.custoCondicao, d.limiteAcao, n, [[nome, n]])) return true; ctx.avisar(`${k} insuficiente (precisa de ${n + d.custoCondicao}).`, true); return false; };
  const interludio = (ficha, id) => { if (semInterludio(ficha)) { ctx.avisar('Sem ações de interlúdio. Toque em Novo interlúdio, na aba Notas.', true); return false; } ficha.interludio.acoes.push(id); return true; };
  const perderSan = async (titulo, formula) => { const n = await rolarSolto(titulo, formula, quem(), { contra: true }), ficha = f(); sofrerDano(ficha, derivar(ficha), n, { tipo: 'mental' }); return n; };
  const ocultismo = async (titulo, dt) => { const ficha = f(), P = derivar(ficha).PER.ocultismo; fecharModal(); return (await testar({ titulo: `${titulo} · DT ${dt}`, quem: quem(), pericia: 'ocultismo', dados: P.dados, bonus: P.bonus }, P.atrUsado, ficha, dt)).total >= dt; };
  const porEfeito = (ficha, id, ef) => { ficha.efeitos = ficha.efeitos.filter(e => e.uid !== id); if (ef) ficha.efeitos.push({ uid: id, dura: 'cena', nota: '', ...ef }); };
  const perguntar = (texto, max, padrao = '1') => { const n = prompt(texto, padrao); return n == null ? 0 : inteiro(n, 0, max, 0); };
  const alvos = ficha => [...ficha.armas.map((alvo, i) => ({ tipo: 'arma', i, alvo })), ...ficha.protecoes.map((alvo, i) => ({ tipo: 'protecao', i, alvo })), ...ficha.itens.map((alvo, i) => ({ tipo: 'item', i, alvo })).filter(x => ehAcessorio(x.alvo))];
  const cabe = (ficha, x, id) => !(x.alvo[campoMod(x.tipo, 'amaldicoar')] || []).includes(id) && opcoesMod(ficha, x.tipo, x.alvo, 'amaldicoar').some(o => o.id === id);
  const por = (x, id, el = '') => { if (x.tipo === 'item') { (x.alvo.maldicoes ||= []).push(id); (x.alvo.elementosMaldicoes ||= []).push(el); } else x.alvo.mods.push(id); };
  const ganharPoder = (id, ate) => escolhaDoPoder(ctx, f(), PODER[id], escolha => mudar((e, ficha) => { ficha.poderes.push({ uid: uid(), id, escolha: escolha || '', via: 'temporario', ate }); }));
  const opcoesPoder = (ficha, d, serve) => PODERES.filter(p => !['transcender', 'treinamento-em-pericia', 'especialista-diletante', 'flashback'].includes(p.id) && serve(p) && (p.fonte !== 'SaH' || ficha.modo === 'sah') && (p.repete || !ficha.poderes.some(x => x.id === p.id)) && cumpreRequisito(ficha, d, p.req)).map(p => ({ valor: `poder:${p.id}`, nome: p.nome, desc: p.resumo, req: p.req, reqOk: true }));
  const opcoesTrilha = (ficha, niveis, classes = ['combatente', 'especialista', 'ocultista']) => TRILHAS.filter(t => classes.includes(t.classe) && t.id !== ficha.trilha && !t.id.startsWith('monstruoso') && (t.fonte !== 'SaH' || ficha.modo === 'sah')).flatMap(t => t.habilidades.filter(x => niveis.includes(x.nivel)).map(x => ({ valor: `trilha:${t.id}:${x.nivel}`, nome: `${x.nome} (trilha ${t.nome})`, desc: x.resumo })));
  const emprestar = (ficha, id, ate, mais) => ficha.efeitos.push({ uid: uid(), ef: {}, nota: TRILHA[id].habilidades.filter(x => (mais.so ? x.nivel === ate : x.nivel <= ate)).map(x => x.nome).join(', '), trilha: id, ate, ...mais });
  // Poder ou habilidade que veio de "Presente do Saber" ou de "Reprogramação Mental"
  const receber = (valor, nome, dura) => { const [tipo, id, nivel] = valor.split(':'); if (tipo === 'poder') return ganharPoder(id, dura); mudar((e, ficha) => emprestar(ficha, id, Number(nivel), { nome: `${nome}: ${TRILHA[id].nome}`, dura, so: true })); };

  return {
    'trilha-janela': () => janela(f()),
    'trilha-missao': () => { if (!confirm('Começar uma nova missão? Volta a Sanidade presa e saem o alvo estudado e as maldições reproduzidas. A presa e as maldições memorizadas ficam.')) return;
      mudar((e, ficha) => novaMissao(ficha)); ctx.avisar('Nova missão: usos e reservas da trilha recomeçaram.'); },
    'trilha-ligar': el => mudar((e, ficha) => { const id = el.dataset.id; if (Object.hasOwn(EFEITOS, id)) porEfeito(ficha, id, ligado(ficha, id) ? null : EFEITOS[id](contexto(ficha))); }),
    'trilha-gastar': async el => {
      const ficha = f(), x = contexto(ficha), nome = el.dataset.nome, i = Number(el.dataset.i), g = Object.hasOwn(GASTOS, nome) && gastosDe(nome, x)[i]; if (!g) return;
      const chave = `trilha-${nome}-${i}`.slice(0, 60), usos = ficha.usosCena[chave] || 0; if ((g.cena && usos) || (g.missao && x.e.daMissao.includes(nome))) return;
      const qtd = g.quantos || g.peTemp ? perguntar(g.quantos || g.peTemp, Math.max(1, g.max(x))) : 1; if (!qtd) return;
      const dano = g.metade ? perguntar('Quanto dano você vai sofrer, já sem a sua RD?', 9999, '') : 0; if (g.metade && !dano) return;
      const total = g.custo * (g.quantos ? qtd : 1) + (g.sobe || 0) * usos; if (!pagar(ficha, total, g.nome || nome)) return;
      if (g.cena || g.sobe) ficha.usosCena[chave] = usos + 1;
      if (g.missao) (ficha.painel ||= normalizarPainel()).daMissao.push(nome);
      const msgs = [total ? `−${total + x.d.custoCondicao} ${x.k}` : ''], d = derivar(ficha);
      if (dano) msgs.push(`você sofreu ${sofrerDano(ficha, d, dano, { metade: 1 }).total} de dano`);
      if (g.peTemp) { ficha.recursos.peTemp += qtd; msgs.push(`+${qtd} ${x.k} temporários`); }
      if (g.pv1) { ficha.recursos.pv = 1; ficha.condicoes = ficha.condicoes.filter(y => !['morrendo', 'inconsciente'].includes(y)); msgs.push('você fica com 1 PV'); }
      if (g.san1) { sofrerDano(ficha, d, 10, { ignorarTemp: true }); ficha.recursos[d.pd ? 'pd' : 'san'] = Math.max(1, d.atual[d.pd ? 'pd' : 'san']); ficha.condicoes = ficha.condicoes.filter(y => y !== 'enlouquecendo'); msgs.push(`−10 PV, ${x.san} em 1`); }
      if (g.ef) ficha.efeitos = ficha.efeitos.filter(y => y.nome !== nome);
      if (g.ef) porEfeito(ficha, chave, { nome, dura: g.dura, ef: g.ef });
      if ((g.cura || g.resgate) && !el.dataset.eu && x.n('medico') >= 3) { porEfeito(ficha, 'trilha-resgate', { nome: 'Resgate', dura: 'rodada', ef: { defesa: 5 }, nota: 'o aliado também recebe' }); msgs.push('Resgate: +5 na Defesa para você e o aliado'); }
      ctx.salvarFicha(ficha);
      if (g.formula) { const n = await rolarSolto(g.nome || nome, g.formula, quem()); if (g.cura && el.dataset.eu) { const dono = f(); recuperar(dono, derivar(dono), 'pv', n); msgs.push(`+${n} PV`); } else msgs.push(g.cura ? `o aliado recupera ${n} PV` : `deu ${n}`); }
      mudar(() => {}); ctx.avisar(`${g.nome || nome}: ${msgs.filter(Boolean).join(' · ') || 'usado'}.`);
    },
    // Possuído
    'trilha-pp': el => mudar(e => { e.ppGastos = inteiro(e.ppGastos - Number(el.dataset.n), 0, c().d.pontosPossessao, 0); }),
    'trilha-pp-usar': el => { const x = c(); if (x.d.pontosPossessao <= x.e.ppGastos) return; const pv = el.dataset.rec === 'pv';
      mudar((e, ficha) => { e.ppNoTurno = (e.ppTurno === ficha.numTurno ? e.ppNoTurno : 0) + 1; e.ppTurno = ficha.numTurno; e.ppGastos++; const d = derivar(ficha); recuperar(ficha, d, pv ? 'pv' : d.pd ? 'pd' : 'pe', pv ? 10 : 2); });
      ctx.avisar(`−1 ponto de possessão: ${pv ? '+10 PV' : `+2 ${x.k}`}.`); },
    'trilha-ensina': () => janelaEscolha({ titulo: 'Ele Me Ensina', intro: 'Escolha entre transcender ou receber o primeiro poder de outra trilha de ocultista.', ordenar: false,
      opcoes: [{ valor: '', nome: 'Transcender', desc: 'Um Transcender que não ocupa vaga de poder. Escolha-o na aba Habilidades, em Poderes.' }, ...opcoesTrilha(f(), [2], ['ocultista'])],
      aoEscolher: v => mudar((e, ficha) => { ficha.escolhas.eleMeEnsina = v.split(':')[1] || ''; }) }),
    'trilha-presente': async el => {
      const el2 = el.dataset.el, ficha = f(), x = contexto(ficha); if (x.d.afinidade !== el2 || (el2 === 'conhecimento' && ficha.usosCena['trilha-saber'])) return;
      const usar = nome => pagar(ficha, 6, nome);
      if (el2 === 'sangue') { if (!usar('Presente da Obsessão')) return; mudar((e, dono) => { recuperar(dono, derivar(dono), 'pv', 50); porEfeito(dono, 'trilha-obsessao', { nome: 'Presente da Obsessão', dura: 'rodada', ef: { pericia: presenteDaObsessao(x.d.pericias.map(p => ({ ...p, atr: PERICIAS.find(y => y.id === p.id).atr })), GRAUS) } }); }); return ctx.avisar('Presente da Obsessão: +50 PV e perícias alteradas até o seu próximo turno.'); }
      if (el2 !== 'conhecimento') { const nome = el2 === 'morte' ? 'Presente do Tempo' : 'Presente do Espaço'; if (usar(nome)) { mudar(() => {}); ctx.avisar(`${nome}: ${el2 === 'morte' ? 'um turno a mais no fim da rodada' : 'teletransporte em alcance médio'}.`); } return; }
      janelaEscolha({ titulo: 'Presente do Saber', intro: 'Escolha um poder de que você cumpra os pré-requisitos. Ele fica até o fim da cena.', opcoes: [...opcoesPoder(ficha, x.d, () => true), ...opcoesTrilha(ficha, [2, 8, 13])],
        aoEscolher: async v => { const dono = f(); if (!pagar(dono, 6, 'Presente do Saber')) return;
          const usos = (dono.painel ||= normalizarPainel()).saber + 1; dono.painel.saber = usos; dono.usosCena['trilha-saber'] = 1; ctx.salvarFicha(dono); fecharModal();
          const dt = 15 + 5 * usos, V = derivar(dono).PER.vontade, r = await testar({ titulo: `Presente do Saber · Vontade DT ${dt}`, quem: quem(), pericia: 'vontade', dados: V.dados, bonus: V.bonus }, V.atrUsado, dono, dt);
          if (r.total < dt) { const n = await perderSan('Presente do Saber: perda', `${usos}d6`); ctx.avisar(`Não resistiu: −${n} ${x.san}.`, true); }
          fecharModal(); receber(v, 'Presente do Saber', 'cena'); } });
    },
    // Performático
    'trilha-ensaiar': () => { const n = c().n('performatico'), ficha = f(); if (!n || !interludio(ficha, 'ensaiar')) return; mudar((e, dono) => porEfeito(dono, 'trilha-ensaio', { nome: 'Ensaio', dura: 'interludio', ef: { margemTodas: n } })); ctx.avisar(`Ensaio: +${n} na margem de ameaça até o próximo interlúdio.`); },
    'trilha-mosh': el => mudar((e, ficha) => { const n = inteiro((ficha.efeitos.find(x => x.uid === 'trilha-mosh')?.ef.moshPit || 0) + Number(el.dataset.n), 0, 5, 0); porEfeito(ficha, 'trilha-mosh', n ? { nome: 'Mosh Pit', ef: { moshPit: n }, nota: 'só contra o alvo cercado' } : null); }),
    'trilha-ritmo': () => mudar((e, ficha) => porEfeito(ficha, 'trilha-ritmo', { nome: 'Ritmo Contagiante', ef: { defesa: (ficha.efeitos.find(x => x.uid === 'trilha-ritmo')?.ef.defesa || 4) + 1 }, nota: 'os aliados em alcance médio também recebem' })),
    // Caçador
    'trilha-alvo': () => { const nome = prompt('Qual ser você vai estudar?', c().e.alvo); if (nome == null) return; mudar((e, ficha) => { if (nome.trim() !== e.alvo) { e.pistas = 0; porEfeito(ficha, 'trilha-alvo', null); } e.alvo = nome.trim().slice(0, 80); }); },
    'trilha-estudar': () => { const ficha = f(); if (!c().e.alvo || !interludio(ficha, 'estudar')) return; mudar((e, dono) => { e.pistas = Math.min(20, e.pistas + 1); if (ligado(dono, 'trilha-alvo')) porEfeito(dono, 'trilha-alvo', EFEITOS['trilha-alvo'](contexto(dono))); }); ctx.avisar('Pista estudada: peça ao mestre uma informação sobre o ser.'); },
    'trilha-presa-tipo': () => { const nome = prompt('Qual tipo de ser é a sua presa? (ex.: Zumbi de Sangue, cultistas de Morte)', c().e.presa); if (nome == null) return; mudar((e, ficha) => { e.presa = nome.trim().slice(0, 80); porEfeito(ficha, 'trilha-presa', null); }); },
    // Agente Secreto (NEX 99%): 5 de Sanidade para ganhar as habilidades até NEX 65% de outra trilha, pela cena
    'multifacetado': () => {
      const ficha = f(), x = contexto(ficha); if (ficha.usosCena['trilha-multifacetado']) return ctx.avisar('Multifacetado só pode ser usado uma vez por cena.', true);
      janelaEscolha({ titulo: `Multifacetado (5 de ${x.d.pd ? 'determinação' : 'Sanidade'})`, intro: 'Você ganha as habilidades até NEX 65% de uma trilha de combatente ou especialista, até o fim da cena. Não dá para repetir a trilha na mesma missão.',
        opcoes: TRILHAS.filter(t => ['combatente', 'especialista'].includes(t.classe) && t.id !== ficha.trilha && (t.fonte !== 'SaH' || ficha.modo === 'sah')).map(t => ({ valor: t.id, nome: `${t.nome} (${CLASSES[t.classe].nome})`, desc: t.habilidades.filter(y => y.nivel <= 13).map(y => y.nome).join(' · '), desabilitado: x.e.usadas.includes(t.id), obs: x.e.usadas.includes(t.id) ? 'Já usada nesta missão' : '' })),
        aoEscolher: id => { mudar((e, dono) => { const d = derivar(dono), r = d.pd ? 'pd' : 'san'; dono.recursos[r] = Math.max(0, d.atual[r] - 5); e.sanPresa += 5; e.usadas.push(id); dono.usosCena['trilha-multifacetado'] = 1; emprestar(dono, id, 13, { nome: `Multifacetado: ${TRILHA[id].nome}`, dura: 'cena' }); }); ctx.avisar(`Multifacetado: ${TRILHA[id].nome} até o fim da cena (−5 ${x.san}).`); } });
    },
    // Maledictólogo
    'trilha-memorizar': () => { const ja = c().e.memorizadas; janelaEscolha({ titulo: 'Memorizar maldição', intro: 'Só uma maldição com que você já tenha lidado: estudou, usou ou foi alvo dela. Custa uma ação de interlúdio.',
      opcoes: [...Object.values(MODIFICACAO).filter(m => m.maldicao).map(m => ({ valor: m.id, nome: m.nome, desc: m.resumo, classe: ELEM[m.maldicao] ? `el-${m.maldicao}` : '' })), ...MALDICOES_ACESSORIO.map(n => ({ valor: n, nome: `${nomeMaldicao(n)} (acessório)`, desc: '' }))].filter(o => !ja.includes(o.valor)),
      aoEscolher: id => { const ficha = f(); if (semInterludio(ficha) || !pagar(ficha, 3, 'Memorizar maldição') || !interludio(ficha, 'maldicao')) return; mudar(e => { e.memorizadas.push(id); }); ctx.avisar(`Maldição memorizada: ${nomeDaMaldicao(id)}.`); } }); },
    'trilha-aplicar': () => janelaEscolha({ titulo: 'Qual maldição aplicar?', opcoes: c().e.memorizadas.map(id => ({ valor: id, nome: nomeDaMaldicao(id), desc: MODIFICACAO[id]?.resumo || '' })), aoEscolher: id => {
      const ficha = f(), x = contexto(ficha), menos = x.n('maledictologo') >= 4 ? 3 : 0, lista = alvos(ficha).filter(a => cabe(ficha, a, id)).map(a => { const atual = numerosAlvo(x.d, a.tipo, a.alvo).cat, bruta = a.alvo.categoria + (a.alvo.mods?.length || 0) + (a.alvo.modsProprias?.length || 0) + (a.alvo.maldicoes?.length || 0) + Number(quantidadeMaldicoes(a.alvo) > 0); return { ...a, cat: Math.max(0, atual - menos), depois: Math.max(0, Math.max(atual, bruta) - menos) + (quantidadeMaldicoes(a.alvo) ? 1 : 2) }; });
      if (!lista.length) return ctx.avisar('Nenhum item seu pode receber esta maldição.', true);
      janelaEscolha({ titulo: `${nomeDaMaldicao(id)}: em qual item?`, opcoes: lista.map((a, k) => ({ valor: String(k), nome: a.alvo.nome, desc: a.depois > 4 ? 'Passaria da categoria IV.' : `Ocultismo DT ${10 + 5 * a.cat}`, desabilitado: a.depois > 4 })), aoEscolher: async k => {
        const a = lista[Number(k)], dono = f(); if (semInterludio(dono) || !pagar(dono, 3, 'Reproduzir Maldição') || !interludio(dono, 'maldicao')) return; ctx.salvarFicha(dono);
        const passou = await ocultismo('Reproduzir Maldição', 10 + 5 * a.cat), n = await perderSan('Reproduzir Maldição: perda', passou ? '1d8+1' : '2d8+2');
        mudar((e, y) => { const alvo = passou && alvos(y).find(z => z.alvo.uid === a.alvo.uid); if (alvo) { por(alvo, id); e.emprestadas.push({ uid: alvo.alvo.uid, mod: id }); } });
        ctx.avisar(passou ? `${a.alvo.nome} recebeu ${nomeDaMaldicao(id)} até o fim da missão (−${n} ${x.san}).` : `Falhou: −${n} ${x.san}.`, !passou); } }); } }),
    'trilha-compreender': () => {
      const ficha = f(), x = contexto(ficha), selo = it => it.nome.startsWith('Selo Paranormal') && it.ritualSelo;
      const lista = [...ficha.armas.map((alvo, i) => ({ tipo: 'arma', i, alvo })), ...ficha.protecoes.map((alvo, i) => ({ tipo: 'protecao', i, alvo })), ...ficha.itens.map((alvo, i) => ({ tipo: 'item', i, alvo }))].filter(a => !a.alvo.tatuagem && !a.alvo.automatica && !x.e.falhos.includes(a.alvo.uid) && (a.tipo !== 'item' || a.alvo.qtd > 0) && (quantidadeMaldicoes(a.alvo) || (a.tipo === 'item' && itemEspecial(a.alvo)))).map(a => ({ ...a, dt: 10 + 5 * numerosAlvo(x.d, a.tipo, a.alvo).cat }));
      if (!lista.length) return ctx.avisar('Nenhum item amaldiçoado que você ainda possa estudar.', true);
      janelaEscolha({ titulo: 'Compreensão de Maldições', intro: 'Se passar, o item é consumido.', opcoes: lista.map((a, k) => ({ valor: String(k), nome: a.alvo.nome, desc: `Ocultismo DT ${a.dt}${a.tipo === 'item' && selo(a.alvo) ? ` · ensina ${a.alvo.nota}` : ''}` })), aoEscolher: async k => {
        const a = lista[Number(k)], dono = f(); if (semInterludio(dono) || !pagar(dono, 3, 'Compreensão de Maldições') || !interludio(dono, 'maldicao')) return; ctx.salvarFicha(dono);
        const passou = await ocultismo('Compreensão de Maldições', a.dt), n = await perderSan('Compreensão de Maldições: perda', passou ? '1d4+1' : '2d4+2'), campo = { arma: 'armas', protecao: 'protecoes', item: 'itens' }[a.tipo];
        const consumir = y => { const it = y[campo].find(z => z.uid === a.alvo.uid); if (it?.qtd > 1) it.qtd--; else y[campo] = y[campo].filter(z => z !== it); };
        if (!passou) { mudar(e => { e.falhos.push(a.alvo.uid); }); return ctx.avisar(`Falhou: −${n} ${x.san}. Não dá para tentar de novo com este item.`, true); }
        const ritual = a.tipo === 'item' && selo(a.alvo) && RITUAIS.find(r => r.id === a.alvo.ritualSelo);
        if (ritual) { mudar((e, y) => { if (adicionarRitualCatalogo(y, ritual)) e.rituais.push(ritual.id); consumir(y); }); return ctx.avisar(`Você aprendeu ${ritual.nome}. Ele não conta no limite de rituais (−${n} ${x.san}).`); }
        const ids = a.tipo === 'item' ? a.alvo.maldicoes || [] : a.alvo.mods.filter(m => MODIFICACAO[m]?.maldicao), els = a.alvo.elementosMaldicoes || [];
        const destinos = ids.length ? alvos(f()).filter(y => y.alvo.uid !== a.alvo.uid && y.tipo === a.tipo && ids.every(id => cabe(f(), y, id)) && numerosAlvo(derivar(f()), y.tipo, y.alvo).cat + ids.length + Number(!quantidadeMaldicoes(y.alvo)) <= 4) : [];
        janelaEscolha({ titulo: 'Para onde vai a maldição?', intro: `Você passou (−${n} ${x.san}). O item original é consumido.`, ordenar: false, opcoes: [...destinos.map((y, j) => ({ valor: String(j), nome: y.alvo.nome, desc: 'Passa a ter a maldição.' })), { valor: 'eu', nome: 'Tatuagem no meu corpo', desc: 'Você usa a maldição como se estivesse com o item. Só uma tatuagem por pessoa.', desabilitado: f().itens.some(i => i.tatuagem) }, { valor: 'aliado', nome: 'Tatuagem em um aliado adjacente', desc: 'Anote na ficha dele.' }],
          aoEscolher: v => { mudar((e, y) => {
            if (v === 'eu') y.itens.push(a.tipo === 'item' && itemEspecial(a.alvo) ? { ...a.alvo, uid: uid(), espacos: 0, qtd: 1, mods: [], ativo: true, tatuagem: true } : { uid: uid(), nome: 'Tatuagem de maldição', categoria: 0, espacos: 0, qtd: 1, mods: [], ativo: true, tatuagem: true, maldicoes: a.tipo === 'item' ? ids : [], elementosMaldicoes: els, nota: `${a.alvo.nome}: ${ids.map(nomeDaMaldicao).join(', ')}`.slice(0, 200) });
            else if (v !== 'aliado') { const alvo = alvos(y).find(z => z.alvo.uid === destinos[Number(v)].alvo.uid); ids.forEach((id, j) => por(alvo, id, els[j])); }
            consumir(y); }); ctx.avisar('Maldição transferida. O item original foi consumido.'); } });
      } });
    },
    // Granadeiro Blaster
    'trilha-explosivo-novo': el => { const autoral = el.dataset.autoral === '2' ? 2 : 1;
      janelaEscolha({ titulo: autoral === 2 ? 'Fabricar às pressas' : 'Explosivo autoral', intro: 'Qual explosivo você fabricou?', opcoes: ITENS_CATALOGO.map((i, k) => [i, k]).filter(([i]) => Object.hasOwn(EXPLOSIVOS, i.nome) || (/^Explosivos/.test(i.grupo || '') || /^Granada/.test(i.nome))).map(([i, k]) => ({ valor: String(k), nome: i.nome, desc: i.resumo || EXPLOSIVOS[i.nome]?.[0].join(' + ') || '' })),
        aoEscolher: v => { const ficha = f(), it = ITENS_CATALOGO[Number(v)]; if (ficha.itens.length >= 120) return ctx.avisar('O inventário está cheio.', true); if (autoral === 2 && !pagar(ficha, 4, 'O Calor do Momento')) return;
          mudar((e, dono) => { const igual = dono.itens.find(i => i.nome === it.nome && i.autoral === autoral && !i.mods.length); if (igual) igual.qtd++; else dono.itens.push({ ...novoDoCatalogo(it), autoral, nota: autoral === 2 ? 'Autoral, feito às pressas' : 'Explosivo autoral' }); }); ctx.avisar(`${it.nome} no inventário.`); } }); },
    'trilha-explosivo-usar': async el => {
      const ficha = f(), x = contexto(ficha), it = ficha.itens.find(i => i.uid === el.dataset.uid && i.autoral); if (!it?.qtd) return;
      if (el.dataset.mov && !pagar(ficha, 4, 'Memória Muscular')) return;
      const nome = it.nome, dt = dtExplosivo(x, nome), dobro = x.n('granadeiro') >= 4, apressado = it.autoral === 2; it.qtd--; if (!it.qtd) ficha.itens = ficha.itens.filter(i => i !== it);
      gravar(ficha); fecharModal();
      const risco = apressado ? await rolarSolto(`${nome}: explode na mão?`, '1d100', quem(), { contra: true }) : 100;
      if (risco <= 25) ctx.avisar(`Deu ${risco}: explodiu na sua mão! Você sofre o efeito.`, true);
      for (const y of EXPLOSIVOS[nome]?.[0] || []) await rolarDanoUI({ titulo: `${nome}${risco <= 25 ? ' (na mão)' : ''}${dt ? ` · resistência DT ${dt}` : ''}`, quem: quem(), formula: dobro ? dobrarDados(y) : y });
      if (!EXPLOSIVOS[nome]) ctx.avisar(`${nome} usado${dt ? `: resistência DT ${dt}` : ''}.`);
    },
    // Criptologista
    'trilha-selo': () => { const x = c(), ficha = f(); if (selosDe(ficha) >= limiteSelos(x)) return;
      janelaEscolha({ titulo: 'Fazer selo', intro: 'Escolha um ritual que você conhece.', opcoes: x.d.rituais.filter(r => RITUAIS.some(y => y.id === r.idCatalogo)).map(r => ({ valor: r.idCatalogo, nome: r.nome, desc: `${r.circulo}º círculo · custa ${CIRCULOS[r.circulo - 1].custo} ${x.k}` })), aoEscolher: id => {
        const dono = f(), r = RITUAIS.find(y => y.id === id), e = dono.painel ||= normalizarPainel(); if (!e.selosLivres && semInterludio(dono)) return ctx.avisar('Sem ações de interlúdio.', true);
        if (!pagar(dono, CIRCULOS[r.circulo - 1].custo, `Selo de ${r.nome}`)) return;
        if (!e.selosLivres) { interludio(dono, 'selos'); e.selosLivres = 1 + x.n('criptologista'); }
        mudar((p, y) => { p.selosLivres--; const igual = y.itens.find(i => i.seloMeu && i.ritualSelo === id); if (igual) igual.qtd++; else y.itens.push({ uid: uid(), nome: `Selo Paranormal (${r.circulo}º círculo)`, categoria: r.circulo, espacos: 1, qtd: 1, mods: [], ritualSelo: id, seloMeu: true, nota: r.nome }); }); ctx.avisar(`Selo de ${r.nome} pronto.`); } }); },
    // Parapsicólogo
    'trilha-palavras': el => { const x = c(), ficha = f(), n = perguntar(`Quantos ${x.k} gastar? (até ${x.d.limiteAcao})`, x.d.limiteAcao); if (!n || !pagar(ficha, n, 'Palavras-chave')) return; mudar((e, dono) => { if (el.dataset.eu) { const d = derivar(dono); recuperar(dono, d, d.pd ? 'pd' : 'san', n); } }); ctx.avisar(`Palavras-chave: ${el.dataset.eu ? 'você' : 'a pessoa'} recupera ${n} de ${x.d.pd ? 'determinação' : 'Sanidade'}.`); },
    'trilha-reprogramar': () => { const ficha = f(); if (semInterludio(ficha) || !pagar(ficha, 5, 'Reprogramação Mental') || !interludio(ficha, 'reprogramar')) return; mudar(() => {}); ctx.avisar('Feito. Na ficha da pessoa: Notas › Interlúdio › Receber de um aliado.'); },
    // Incursor
    'trilha-prioritario': () => { const x = c(); janelaEscolha({ titulo: 'Alvo Prioritário', intro: 'O mestre informa o VD. Vale até o inimigo cair ou você escolher outro.', ordenar: false, opcoes: [{ valor: 'forte', nome: 'VD 201 ou mais', desc: '+5 na margem de ameaça contra ele.' }, { valor: 'fraco', nome: 'VD 200 ou menos', desc: 'Qualquer dano que você causar leva os PV dele a 0.' }],
      aoEscolher: v => { const ficha = f(); if (!pagar(ficha, 5, 'Alvo Prioritário')) return; porEfeito(ficha, 'trilha-prioritario', { nome: 'Alvo Prioritário', ef: v === 'forte' ? { margemTodas: 5 } : {}, nota: v === 'forte' ? 'só contra o alvo escolhido' : 'qualquer dano seu leva os PV do alvo a 0' }); gravar(ficha); fecharModal(); ctx.avisar(`Alvo Prioritário marcado (−${5 + x.d.custoCondicao} ${x.k}).`); } }); },
    // Técnico (Improvisar, Preparado para Tudo) e Muambeiro (Achado Conveniente)
    'trilha-item': el => {
      const nome = el.dataset.nome, regra = { Improvisar: [i => 2 + 2 * i.categoria, i => !/amaldiço/i.test(i.grupo || ''), true, 'Ação completa. O equipamento fica inútil no fim da cena.'], 'Preparado para Tudo': [i => 3 * i.categoria, () => true, false, 'Ação de movimento. Vale para qualquer item, menos armas. Proteções: adicione pelo Inventário.'], 'Achado Conveniente': [() => 5, i => i.categoria <= 3 && !/paranorm|amaldiço/i.test(i.grupo || ''), true, 'Ação completa. Item de até categoria III, com justificativa aprovada pelo mestre. Deixa de funcionar no fim da cena.'] }[nome]; if (!regra) return;
      const [preco, serve, some, intro] = regra, x = c(), tem = x.d.atual[x.d.pd ? 'pd' : 'pe'] + x.f.recursos.peTemp;
      janelaEscolha({ titulo: nome, intro, opcoes: ITENS_CATALOGO.map((i, k) => [i, k]).filter(([i]) => i.categoria != null && !String(i.fonte || '').startsWith('AS') && serve(i)).map(([i, k]) => ({ valor: String(k), nome: i.nome, desc: `Categoria ${['0', 'I', 'II', 'III', 'IV'][i.categoria]} · ${preco(i) ? `${preco(i) + x.d.custoCondicao} ${x.k}` : 'sem custo'}`, obs: i.resumo || '', desabilitado: preco(i) && preco(i) + x.d.custoCondicao > tem })),
        aoEscolher: v => { const ficha = f(), it = ITENS_CATALOGO[Number(v)]; if (ficha.itens.length >= 120) return ctx.avisar('O inventário está cheio.', true); if (!pagar(ficha, preco(it), nome)) return; ficha.itens.push({ ...novoDoCatalogo(it), expiraCena: some, nota: nome }); gravar(ficha); fecharModal(); ctx.avisar(`${it.nome} no inventário${some ? ' até o fim da cena' : ''}.`); } });
    },
    // Na ficha de quem recebe o benefício da trilha de outra pessoa
    'trilha-receber': () => { const ficha = f(), d = derivar(ficha);
      janelaEscolha({ titulo: 'Receber de um aliado', intro: 'Benefícios da trilha de outro agente que entram nesta ficha.', ordenar: false, opcoes: [
        ...(ficha.modo === 'sah' ? [{ valor: 'reprogramar', nome: 'Reprogramação Mental', desc: 'De um Parapsicólogo: um poder até o próximo interlúdio. Gasta uma ação de interlúdio sua.', desabilitado: semInterludio(ficha) }] : []),
        ...[1, 2, 3, 4].map(n => ({ valor: `ensaio:${n}`, nome: `Ensaio: +${n} na margem`, desc: `De um Performático com NEX ${[10, 40, 65, 99][n - 1]}%, até o próximo interlúdio. Gasta uma ação de interlúdio sua.`, desabilitado: semInterludio(ficha) })),
        { valor: 'ritmo', nome: 'Ritmo Contagiante', desc: 'De um Performático: +5 na Defesa nesta cena.' }, { valor: 'discurso', nome: 'Discurso Motivador', desc: 'De um Negociador: +1d20 em testes de perícia nesta cena.' }, { valor: 'resgate', nome: 'Resgate', desc: 'De um Médico de Campo: +5 na Defesa até o seu próximo turno.' }],
      aoEscolher: v => { const dono = f(), [tipo, n] = v.split(':'), pronto = msg => { gravar(dono); fecharModal(); ctx.avisar(msg); };
        if (tipo === 'ritmo') { porEfeito(dono, 'trilha-ritmo', { nome: 'Ritmo Contagiante', ef: { defesa: 5 } }); return pronto('+5 na Defesa até o fim da cena.'); }
        if (tipo === 'discurso') { porEfeito(dono, 'trilha-discurso', { nome: 'Discurso Motivador', ef: { dadosTodas: 1 } }); return pronto('+1d20 em testes de perícia até o fim da cena.'); }
        if (tipo === 'resgate') { porEfeito(dono, 'trilha-resgate', { nome: 'Resgate', dura: 'rodada', ef: { defesa: 5 } }); return pronto('+5 na Defesa até o seu próximo turno.'); }
        if (tipo === 'ensaio') { if (!interludio(dono, 'ensaiar')) return; porEfeito(dono, 'trilha-ensaio', { nome: 'Ensaio', dura: 'interludio', ef: { margemTodas: Number(n) } }); return pronto(`+${n} na margem de ameaça até o próximo interlúdio.`); }
        janelaEscolha({ titulo: 'Reprogramação Mental', intro: 'Escolha um poder geral, um poder da sua classe ou o primeiro poder de uma trilha que não é a sua.', opcoes: [...opcoesPoder(dono, d, p => [dono.classe, 'geral', 'todas'].includes(p.classe)), ...opcoesTrilha(dono, [2])],
          aoEscolher: y => { const alvo = f(); if (!interludio(alvo, 'reprogramar')) return; ctx.salvarFicha(alvo); receber(y, 'Reprogramação Mental', 'interludio'); } }); } }); },
  };
}
