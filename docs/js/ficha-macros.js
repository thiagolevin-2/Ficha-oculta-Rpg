// Abas MACROS e ROLAGENS: macros de ataque/teste/dano e a bandeja de dados.

import { ataqueFurtivo, comGastos, derivar, normalizar, novaFicha, opcoesGasto, periciaComAtributo, somarDados, somarGastos, somarPartes, LIMITE_DANOS_EXTRAS_MACRO } from './regras.js?v=0.85';
import { rolar, analisar, resultadoSeparado, textoDano as dano, textoTeste } from './combate.js?v=0.85';
import { ATRIBUTOS, CONDICOES, RITUAIS, RITUAIS_DE_ARMA, RITUAIS_EM_SI, PERICIAS, PERICIA, TIPOS_DANO, USAVEIS } from './catalogo.js?v=0.85';
import { fontes, temUso, textoMecanica } from './mecanica.js?v=0.85';
import { modsDe } from './modificacao.js?v=0.85';
import { esc, comSinal, inteiro, semAcento, sigilo, uid } from './util.js?v=0.85';
import { estado } from './ficha-base.js?v=0.85';
import { perguntarAcerto, rolarTesteUI, rolarDanoUI, textoOrigem, abrirModal, fecharModal, proxima } from './rolagem.js?v=0.85';
import { botaoPotente, contaDaArma, cobrarAcerto, linhasSeparadas, QUANDO_FURTIVO } from './ficha-combate.js?v=0.85';
import { habilidadesDaFicha, opcoesAtributos, usaveisDaFicha } from './ficha-agente.js?v=0.85';
import { ITENS_ABERTOS, NOME_EL_MALDICAO, opcoesMod } from './ficha-inventario.js?v=0.85';
import { NOME_FORMA, custoDaForma, faltasDaForma, formaLiberada, formaRitual, versoesDoRitual } from './ficha-rituais.js?v=0.85';
import { acoesFicha, mandarAoPapel } from './fichaUI.js?v=0.85';
import { htmlEstiloDados } from './dados3d.js?v=0.85';
import { BOTOES_JANELA, DURA, HABILIDADES_MANUAIS, comBonusRitual, consumirProximas, custoDivisao, descreverEf, divisoes, formulaDaForma, gastar, textoDivisao, textoGasto } from './ficha-base.js?v=0.85';

// Rolagens personalizadas: todos os dados (d2 = moeda, d100 = percentual), fórmulas livres, teste do Ordem e rolagens salvas na ficha.
export const DADOS_LIVRES = [[2, 'Moeda'], [4, 'd4'], [6, 'd6'], [8, 'd8'], [10, 'd10'], [12, 'd12'], [20, 'd20'], [100, 'd100']];
// ---------- Aba MACROS: sequências de rolagens com um clique ----------
export const TIPOS_PASSO = [['ataque', 'Ataque com arma'], ['acerto', 'Ataque personalizado'], ['pericia', 'Teste de perícia'], ['habilidade', 'Usar poder ou habilidade'], ['formula', 'Rolagem livre (fórmula)'], ['gasto', 'Gastar PE/PD']];
export const USOS_ARMA_MACRO = [['corpo', 'Corpo a corpo'], ['disparo', 'Disparo'], ['arremesso', 'Arremesso'], ['fogo', 'Armas de fogo']];
const ALCANCES = [['corpo', 'Corpo a corpo'], ['distancia', 'À distância'], ['fogo', 'À distância, arma de fogo']];
// Tipos de dano e elementos para o ataque personalizado da macro
export const TIPOS_DANO_MACRO = [['corte', 'Corte'], ['impacto', 'Impacto'], ['perfuracao', 'Perfuração'], ['balistico', 'Balístico'], ['fogo', 'Fogo'], ['frio', 'Frio'], ['eletricidade', 'Eletricidade'], ['quimico', 'Químico'], ['mental', 'Mental'],
  ['sangue', 'Sangue'], ['morte', 'Morte'], ['conhecimento', 'Conhecimento'], ['energia', 'Energia'], ['medo', 'Medo']];
export const nomeTipoDano = id => TIPOS_DANO_MACRO.find(([v]) => v === id)?.[1] || '';
const deLonge = p => ['distancia', 'fogo'].includes(p.alcanceAtaque);
export const periciaAtaqueLivre = p => Object.hasOwn(PERICIA, p.alvo) ? p.alvo : deLonge(p) ? 'pontaria' : 'luta';
export const tituloAtaqueLivre = p => deLonge(p) ? 'Ataque à distância' : 'Ataque corpo a corpo';
export const formulaAtaque = p => (p.tipo === 'ataque' ? p.danoArma : p.formula).trim();
export const novoPassoMacro = f => { const [a] = derivar(f).ataques; return a ? { tipo: 'ataque', alvo: a.uid } : { tipo: 'acerto', formula: '1d6', comFicha: true }; };
const ehAtaque = p => p.tipo === 'ataque' || p.tipo === 'acerto';
const semRepetir = (a = [], b = []) => [...a, ...b.filter(m => !a.some(x => x.hb === m.hb))];
const EM_BRANCO = novaFicha();

// Rituais que mudam o ataque enquanto duram, com os números de cada forma (LR p. 119–143; SaH p. 50). so: 'corpo' = só corpo a corpo
const RITUAIS_NO_ATAQUE = {
  'arma-atroz': RITUAIS_DE_ARMA['arma-atroz'],
  'odio-incontrolavel': { so: 'corpo', basica: { bonus: 2, dano: '2' }, discente: { bonus: 2, dano: '2', nota: 'ao agredir, um ataque corpo a corpo a mais contra o mesmo alvo' }, verdadeiro: { bonus: 5, dano: '5' } },
  'fortalecimento-sensorial': { pericias: ['luta', 'pontaria'], basica: { dados: 1, nota: 'também em Investigação e Percepção' }, discente: { dados: 1, nota: 'inimigos sofrem −1d20 em ataques contra você' }, verdadeiro: { dados: 1, nota: 'inimigos sofrem −1d20 em ataques contra você, +10 em Defesa e Reflexos, imune a surpreendido e desprevenido' } },
  'decadencia': { so: 'corpo', discente: { dano: '3d8+3', nota: 'o ataque faz parte da conjuração' } },
  'hemofagia': { so: 'corpo', discente: { dano: '6d6', nota: 'você recupera PV iguais à metade do dano total' } },
  'descarnar': { so: 'corpo', verdadeiro: { dano: '4d8', nota: 'o alvo fica com hemorragia' } },
  'forma-monstruosa': { so: 'corpo', basica: { bonus: 5, dano: '5' }, discente: { bonus: 5, dano: '5' }, verdadeiro: { bonus: 10, dano: '10' } },
  'martirio-de-sangue': { so: 'corpo', basica: { bonus: 10, dano: '10' }, discente: { bonus: 20, dano: '20' } },
};
const FORMAS = ['basica', 'discente', 'verdadeiro'], DADOS_AMALDICOAR = Object.fromEntries(FORMAS.map(x => [x, RITUAIS_DE_ARMA['amaldicoar-arma'][x].dados]));
// Situações do ataque (LR p. 76–91). falha: até quanto no 1d10 o golpe erra de qualquer jeito · so: 'corpo' ou 'longe'
const SITUACOES = [
  ['engajado', 'Alvo em corpo a corpo', 'Atirar em quem está lutando corpo a corpo. Mirar tira esta penalidade.', { dados: -1, so: 'longe' }],
  ['alem', 'Além do alcance', 'Até o dobro do alcance da arma.', { dados: -1, so: 'longe' }],
  ['arremessar', 'Arremessar arma sem alcance', 'Arma que não é de arremesso, em alcance curto.', { dados: -1, so: 'corpo' }],
  ['duas-armas', 'Combater com Duas Armas', 'Dois ataques na mesma ação: vale em todos até o seu próximo turno.', { dados: -1 }],
  ['tiro-cobertura', 'Sob Tiro de Cobertura', 'Você perdeu o teste contra quem atirou.', { bonus: -5 }],
  ['espirais', 'Espirais da Perdição', 'Ritual, forma básica.', { dados: -1 }], ['espirais-2', 'Espirais da Perdição, discente ou verdadeira', 'Ritual.', { dados: -2 }],
  ['cinzas', 'Dentro da Nuvem de Cinzas', 'Ritual, forma verdadeira.', { bonus: -2 }],
  ['camuflagem', 'Alvo com camuflagem leve', '20% de chance de falha: a macro rola 1d10, e de 1 a 2 erra.', { falha: 2 }], ['camuflagem-total', 'Alvo com camuflagem total, ou você cego', '50% de chance de falha: a macro rola 1d10, e de 1 a 5 erra.', { falha: 5 }],
  ['elevada', 'Em posição elevada', 'Bônus.', { dados: 1 }], ['flanco', 'Flanqueando o alvo', 'Bônus, com um aliado do lado oposto.', { dados: 1, so: 'corpo' }], ['invisivel', 'Você está invisível', 'Bônus. Não vale contra alvo cego.', { dados: 2 }],
];
const CONDICOES_DE_TESTE = ['abalado', 'apavorado', 'agarrado', 'caido', 'cego', 'debilitado', 'enredado', 'esmorecido', 'exausto', 'fatigado', 'fraco', 'frustrado', 'ofuscado'];
// Rituais de arma escolhidos no passo: valem no lugar do que a arma já tem (o mesmo ritual não se soma). Se for igual ao conjurado, fica o da arma
const doPasso = p => p.usos.map(u => u.id.split(':')).filter(([t, id, forma, el]) => t === 'rit' && FORMAS.includes(forma) && Object.hasOwn(RITUAIS_DE_ARMA, id) && (id !== 'amaldicoar-arma' || Object.hasOwn(NOME_EL_MALDICAO, el || ''))).map(([, id, forma, elemento = '']) => ({ id, forma, elemento, dados: (RITUAIS_DE_ARMA[id][forma].dados || '').replace(/^\d+/, n => Number(n) + Number(comEfeito(p))) }));
const EFEITO = 'rit-dado', comEfeito = p => p.usos.some(u => u.id === EFEITO); // efeito elemental no símbolo: +1 dado de dano (SaH p. 115)
const mesmoRitual = (a, b) => a.id === b.id && a.forma === b.forma && (a.id !== 'amaldicoar-arma' || a.elemento === b.elemento);
const comRituais = (a, p) => { const novos = doPasso(p).filter(r => [undefined, a.uso].includes(RITUAIS_DE_ARMA[r.id].so) && !(a.rituais || []).some(x => mesmoRitual(x, r) && (p.cobrarRitual || Number.parseInt(x.dados, 10) >= Number.parseInt(r.dados, 10) || !r.dados))); return novos.length ? { rituais: [...(a.rituais || []).filter(x => !novos.some(r => r.id === x.id)), ...novos] } : {}; };
const somaEmTexto = o => [o.dados && `${comSinal(o.dados)}d20`, o.bonus && `${comSinal(o.bonus)} no ataque`, o.margem && `+${o.margem} na margem de ameaça`, o.mult && `+${o.mult} no multiplicador de crítico`, o.dano && `+${o.dano} no dano`].filter(Boolean).join(', ');
// Rituais e penalidades que servem neste passo, no mesmo formato dos poderes. O custo só entra se o jogador mandar cobrar
function rituaisEPenalidades(f, d, p, a) {
  const longe = a && a.uso !== 'corpo', serve = so => !so || (so === 'longe') === longe, l = [];
  const ritual = (id, forma, el, mais) => {
    const jaVale = (p.tipo === 'ataque' && !!f.armas.find(x => x.uid === p.alvo)?.rituais?.some(x => mesmoRitual(x, { id, forma, elemento: el }))) || f.efeitos.some(e => e.uid === `rit:${id}`); // já conjurado: a ficha conta, a macro não soma de novo
    const cat = RITUAIS.find(r => r.id === id), r = d.rituais.find(x => x.idCatalogo === id && (!el || x.elemento === 'variavel' || (x.elementos?.length ? x.elementos : [x.elemento]).includes(el))), fo = forma !== 'basica' && cat[forma];
    const meu = r && (!fo || formaLiberada(faltasDaForma(fo, r, d))), preco = meu ? custoDaForma(r, fo ? fo.custo : 0, 0) : 0;
    l.push({ id: `rit:${id}:${forma}${el ? `:${el}` : ''}`, nome: cat.nome + (forma === 'basica' ? '' : ` ${forma === 'verdadeiro' ? 'verdadeira' : forma}`) + (el && id === 'amaldicoar-arma' ? ` de ${NOME_EL_MALDICAO[el]}` : ''), ritual: id, el: el || cat.elemento, quando: 'ritual', custo: p.cobrarRitual && !jaVale ? preco : 0, preco, meu, i: d.rituais.indexOf(r), ativo: jaVale, ...(jaVale || RITUAIS_DE_ARMA[id] ? { texto: mais.texto } : mais) }); // o de arma já entrou pela arma (comRituais)
  };
  if (a) {
    for (const el of Object.keys(NOME_EL_MALDICAO)) for (const forma of FORMAS) ritual('amaldicoar-arma', forma, el, { texto: `+${DADOS_AMALDICOAR[forma]} de dano de ${NOME_EL_MALDICAO[el]}` });
    if (d.complexa && doPasso(p).some(r => r.id === 'amaldicoar-arma')) l.push({ id: EFEITO, nome: 'Efeito elemental no símbolo', el: 'variavel', quando: 'ritual', custo: 0, soma: '+1d6', texto: '+1 dado de dano no Amaldiçoar Arma. Se você já conjurou com esse efeito, ele não soma de novo.' });
    for (const [id, r] of Object.entries(RITUAIS_NO_ATAQUE)) if (serve(r.so) && (!r.pericias || r.pericias.includes(a.pericia))) for (const forma of FORMAS) if (r[forma]) ritual(id, forma, '', { ...r[forma], texto: [somaEmTexto(r[forma]), r[forma].nota].filter(Boolean).join('. ') });
    for (const [id, nome, texto, { so, ...mais }] of SITUACOES) if (serve(so)) l.push({ id: `pen:${id}`, nome, quando: 'pen', custo: 0, texto: [somaEmTexto(mais), texto].filter(Boolean).join('. '), ...mais });
  }
  for (const c of CONDICOES) if (CONDICOES_DE_TESTE.includes(c.id)) l.push({ id: `cond:${c.id}`, nome: c.nome, quando: 'pen', custo: 0, texto: c.resumo, ativo: d.condicoesEfetivas.has(c.id) });
  return l;
}

// O ataque do passo, pela mesma conta da aba Combate: a arma da ficha (ou uma escrita à mão) com as modificações e maldições da macro.
// No que foi escrito à mão vale só o que está escrito, mais o que a macro soma. Com comFicha entram também os poderes passivos, os itens e os efeitos ligados.
export function ataqueDoPasso(f, p) {
  const comArma = p.tipo === 'ataque', uidArma = comArma ? p.alvo : 'macro', escrito = formulaAtaque(p), atributoDano = p.atributoDano || 'nenhum';
  const somar = a => ({ ...a, ...comRituais(a, p), mods: [...new Set([...a.mods || [], ...p.mods])], modsProprias: semRepetir(a.modsProprias, p.modsProprias) });
  const aMao = somar({ uid: uidArma, nome: comArma ? 'Dano base' : p.rotulo || tituloAtaqueLivre(p), prof: 'simples', uso: { distancia: 'disparo', fogo: 'fogo' }[p.alcanceAtaque] || 'corpo', categoria: 0, dano: escrito, margem: p.margem, mult: p.mult, alcance: '', tipo: '', espacos: 0, maos: 1, bonusAtaque: 0, bonusDano: 0, props: [], automatica: true, rituais: (comArma && f.armas.find(x => x.uid === uidArma)?.rituais) || [] }); // o ritual conjurado na arma vale também no dano escrito à mão
  const armas = comArma ? f.armas.map(a => (a.uid === uidArma ? { ...somar(a), ...(escrito && p.comFicha ? { dano: escrito } : {}) } : a)) : [...f.armas, aMao];
  const d = derivar({ ...f, armas }, { armaUid: uidArma, modoArma: p.modoArma, periciaAtaque: comArma ? p.pericia : periciaAtaqueLivre(p), atributoDano: comArma ? p.atributoDano : atributoDano }), a = d.ataques.find(x => x.uid === uidArma);
  const danoAMao = !p.comFicha && (!comArma || escrito), criticoAMao = comArma ? p.criticoProprio : !p.comFicha;
  if (a && !comArma && !escrito) Object.assign(a, { formula: '', partes: [], gruposCritico: 0, criticoExtra: '' }); // sem dano escrito, é só o teste
  if (!a || !(danoAMao || criticoAMao)) return { d, a };
  const so = derivar({ ...EM_BRANCO, atributos: d.atributosEfetivos, armas: [aMao], opcionais: f.opcionais, rituais: f.rituais, poderes: f.poderes.filter(x => ['ritual-potente', 'ritual-intenso'].includes(x.id)) }, { armaUid: uidArma, atributoDano }).ataques[0];
  if (danoAMao && escrito) Object.assign(a, { formula: so.formula, partes: so.partes, criticoExtra: '', gruposCritico: so.gruposCritico + Number(/d/i.test(escrito) && !/^\s*\d*d/i.test(escrito)) }); // "3+1d8": o dado que vem depois também dobra
  if (criticoAMao) Object.assign(a, { margem: so.margem, mult: so.mult });
  if (!comArma) {
    const per = d.PER[a.pericia];
    Object.assign(a, { dados: per.dados, bonus: per.bonus + so.bonus, partesAtaque: { dados: [[ATRIBUTOS.find(x => x.id === per.atrUsado).nome, per.valorAtr], ...(per.ajuste ? [['Condições e poderes', per.ajuste]] : [])], bonus: [...(per.bonus ? [[per.nome, per.bonus]] : []), ...so.partesAtaque.bonus] } });
  }
  return { d, a };
}

// Poderes e habilidades que a ficha pode usar antes de rolar. quando: 'antes' (o site liga o efeito) ou 'mesa' (o site só cobra os pontos)
const naJanela = n => BOTOES_JANELA[n] || n === 'Achado Conveniente' || USAVEIS[n].escolhePericia || /Rolar de novo/.test(USAVEIS[n].nota || '');
export function poderesDaFicha(f, d) {
  const usaveis = usaveisDaFicha(f, d), l = [];
  for (const [nome, resumo] of habilidadesDaFicha(f, d)) {
    const u = USAVEIS[nome], naMesa = HABILIDADES_MANUAIS.has(nome); if (!u || typeof u.custo !== 'number' || naJanela(nome) || !(naMesa || usaveis.includes(nome))) continue;
    const ef = u.dura !== 'instante' && (u.ef || u.arma) ? { ...u.ef, ...(u.arma ? { arma: true } : {}) } : null, liga = !naMesa && (ef || u.dura === 'cena' || u.ganhaPeTemp || u.rolarSorte);
    l.push({ id: `usar:${nome}`, nome, custo: u.custo, quando: liga ? 'antes' : 'mesa', ef, ativo: d.nomesAtivos.some(n => n === nome || n.startsWith(nome + ':')), texto: [ef && `${descreverEf(ef, f)}, ${DURA[u.dura]}`, u.nota, !ef && resumo].filter(Boolean).join('. ') });
  }
  for (const { lista, x, m } of fontes(f)) if (lista !== 'rituais' && temUso(m)) l.push({ id: `hb:${lista}:${x.uid}`, nome: x.nome, custo: m.custo.tipo === 'pe' ? m.custo.n : 0, quando: 'antes', ativo: m.ligado, texto: textoMecanica(m) });
  return l;
}

// A conta de um passo: o ataque ou teste com tudo o que a macro soma, quanto custa e o que já não está disponível
export function contaDoPasso(f, d, p, daFicha = poderesDaFicha(f, d)) {
  const quer = id => p.usos.some(u => u.id === id), ligar = daFicha.filter(o => o.ef && !o.ativo && quer(o.id));
  const fingir = p.usos.filter(u => u.id.startsWith('cond:')).map(u => u.id.slice(5)).filter(id => CONDICOES_DE_TESTE.includes(id) && !f.condicoes.includes(id)); // penalidade só desta conta: a ficha não ganha a condição
  const fx = ligar.length || fingir.length ? { ...f, condicoes: [...f.condicoes, ...fingir], efeitos: [...f.efeitos, ...ligar.map(o => ({ nome: o.nome, dura: 'cena', ef: o.ef }))] } : f; // os efeitos que ela vai ligar já contam
  const { d: dx, a: base } = ehAtaque(p) ? ataqueDoPasso(fx, p) : { d: fx === f ? d : derivar(fx) };
  const teste = base ? opcoesGasto(fx, dx, { tipo: 'ataque', i: dx.ataques.indexOf(base) }) : p.tipo === 'pericia' && dx.PER[p.alvo] ? opcoesGasto(fx, dx, { tipo: 'pericia', id: p.alvo }) : [];
  const ops = teste.map(o => ({ ...o, quando: 'teste', texto: o.maxPassos ? textoDivisao(o) : textoGasto(o) })), furtivo = base && ataqueFurtivo(fx, dx);
  if (furtivo) {
    const n = furtivo.dados * (quer('assassinar') && !furtivo.dobro ? 2 : 1);
    if (furtivo.dobro) ops.push({ id: 'assassinar', nome: 'Assassinar', custo: 0, quando: 'antes', ativo: true, texto: 'Já está ativo.' });
    ops.push({ id: 'furtivo', nome: 'Ataque Furtivo', custo: 1, dado: 'd6', soma: `+${n}d6`, quando: 'acerto', texto: `+${n}d6 no dano. ${QUANDO_FURTIVO}` });
    if (furtivo.d8) ops.push({ id: 'furtivo-d8', nome: 'Ataque Furtivo com Assassinato Furtivo', custo: 3, dado: 'd8', soma: `+${n}d8`, quando: 'acerto', texto: `+${n}d8 no dano: os dados furtivos trocam o d6 pelo d8.` });
  }
  if (modsDe(base || {}).some(m => m.id === 'mal-vibrante')) ops.push({ id: 'vibrante', nome: 'Ataque Extra (maldição Vibrante)', custo: habilidadesDaFicha(f, d).has('Ataque Extra') ? 1 : 2, quando: 'mesa', texto: 'Um ataque a mais na sua ação: some outro passo de ataque à macro.' });
  ops.push(...daFicha.filter(o => !ops.some(x => semAcento(x.nome).startsWith(semAcento(o.nome)))));
  if (base || p.tipo === 'pericia') ops.push(...rituaisEPenalidades(f, d, p, base));
  const escolhidos = p.tipo === 'habilidade' ? ops.filter(o => o.id === p.alvo) : p.usos.map(u => ops.find(o => o.id === u.id)).filter(Boolean);
  const ajuste = (p.ajusteDados || p.ajusteBonus) && { nome: 'Ajuste da macro', custo: 0, dados: p.ajusteDados, bonus: p.ajusteBonus };
  const g = somarGastos([...escolhidos.filter(o => ['teste', 'ritual', 'pen'].includes(o.quando)), ...(ajuste ? [ajuste] : [])], p.divisao), acerto = escolhidos.find(o => o.quando === 'acerto'), antes = escolhidos.filter(o => ['antes', 'mesa'].includes(o.quando));
  const per = p.tipo === 'pericia' ? periciaComAtributo(fx, dx, g.troca || p.alvo, g.atr) : null, preco = n => (n ? n + dx.custoCondicao : 0);
  return { d: dx, base, a: base && comGastos(base, g), per, g, ops, escolhidos, antes, acerto, fora: p.tipo === 'habilidade' ? [] : p.usos.filter(u => !ops.some(o => o.id === u.id)),
    custo: preco(g.custo) + antes.reduce((s, o) => s + (o.ativo ? 0 : preco(o.custo)), 0) + (p.tipo === 'gasto' ? p.valor : 0), custoAcerto: acerto ? preco(acerto.custo) : 0 };
}
const danoSeguro = (...x) => { try { return dano(...x); } catch { return 'fórmula inválida'; } };
const extrasDoTeste = g => g.extras.map(e => ` +${e}`).join('');
const testeDe = c => (c.a ? textoTeste(c.a.dados, c.a.bonus, c.a.extra) : textoTeste(somarDados(c.per.dados, c.g.dados), c.per.bonus + c.g.bonus, c.per.extra)) + extrasDoTeste(c.g);
const danoDe = (c, p) => [c.a.formula && danoSeguro(c.a.formula), ...p.danosExtras.filter(e => e.formula).map(e => danoSeguro(e.formula))].filter(Boolean).join(' + ');
const criticoDe = (c, p) => [c.a.formula && danoSeguro(c.a.formula, { multiplicador: c.a.gruposCritico ? c.a.mult : 1, gruposCritico: c.a.gruposCritico }, c.a.criticoExtra), ...p.danosExtras.filter(e => e.formula).map(e => danoSeguro(e.formula, e.multiplicaCritico ? { multiplicador: c.a.mult, multiplicarExpressao: true } : undefined))].filter(Boolean).join(' + ');
const modsDoPasso = p => modsDe({ mods: p.mods, modsProprias: p.modsProprias });
const nomeDoUso = (o, p) => (o.maxPassos ? somarGastos([o], p.divisao).nomes[0] : o.nome.replace(/ \(.*\)$/, '')) + (o.soma ? ` ${o.soma}` : '');
const textoCusto = (custo, acerto, k) => [custo ? `${custo} ${k}` : '', acerto ? `${custo ? `mais ${acerto}` : `${acerto} ${k}`} se acertar` : ''].filter(Boolean).join(', ');
export function textoPasso(c, p, k) {
  if (p.tipo === 'formula') return `Rolar ${p.formula || '(escreva a fórmula)'}${p.rotulo ? ` · ${p.rotulo}` : ''}`;
  if (p.tipo === 'gasto') return `Gastar ${p.valor} ${k}${p.rotulo ? ` · ${p.rotulo}` : ''}`;
  if (p.tipo === 'habilidade') return `Usar ${c.escolhidos[0]?.nome || '(escolha o poder)'}`;
  const nome = c.a ? c.a.nome : c.per ? `Teste de ${c.per.nome}` : p.tipo === 'ataque' ? 'Ataque com arma (escolha a arma)' : 'Teste de perícia (escolha a perícia)';
  if (!c.a && !c.per) return nome;
  return `${nome}: ${testeDe(c)}${c.a ? [danoDe(c, p) && `, dano ${danoDe(c, p)}`, `, crítico ${c.a.margem < 20 ? `${c.a.margem}+` : '20'} ×${c.a.mult}`].filter(Boolean).join('') : ''}${[...modsDoPasso(p).map(m => m.nome), ...c.escolhidos.map(o => nomeDoUso(o, p))].map((n, i) => (i ? ', ' : '. Com ') + n).join('')}`;
}
function contasDaMacro(f, d, m, daFicha) {
  const contas = m.passos.map(p => contaDoPasso(f, d, p, daFicha)), custo = (m.usaPd ? m.pd : 0) + contas.reduce((s, c) => s + c.custo, 0), acerto = contas.reduce((s, c) => s + c.custoAcerto, 0);
  return { contas, etiquetas: `${custo || acerto ? `<span class="etiqueta">${textoCusto(custo, acerto, d.pd ? 'PD' : 'PE')}</span>` : ''}${custo + acerto > d.limiteAcao ? `<span class="etiqueta alerta">acima do limite de ${d.limiteAcao} por turno</span>` : ''}` };
}
const resumoDaMacro = (m, contas, k) => m.passos.map((p, j) => `${m.passos.length > 1 ? `${j + 1}. ` : ''}${esc(textoPasso(contas[j], p, k))}`).join('<br>') || 'Sem passos ainda.';

// ---------- Janelas para somar modificações, maldições, poderes e habilidades a um passo ----------
const GRUPOS = { mod: ['Modificações', 'modificar'], mal: ['Maldições', 'amaldicoar'], poder: ['Poderes e habilidades'], rit: ['Rituais no ataque'], pen: ['Penalidades e situações'] }, EM_USOS = ['poder', 'rit', 'pen'];
const QUANDO = [['teste', 'Somam neste teste'], ['acerto', 'Se acertar', 'Os pontos só são cobrados se o ataque acertar.'], ['antes', 'O site liga antes de rolar', 'Se já estiver ativo, não cobra de novo.'], ['mesa', 'O site só cobra os pontos', 'O efeito você resolve na mesa.']];
const armaParaMod = (f, p) => (p.tipo === 'ataque' ? f.armas.find(a => a.uid === p.alvo) : { uso: { distancia: 'disparo', fogo: 'fogo' }[p.alcanceAtaque] || 'corpo' });
// O que a ficha somaria num ataque escrito à mão
function bonusDaFicha(f, p) {
  const conta = comFicha => { const { a } = ataqueDoPasso(f, { ...p, comFicha }); return [...a.partesAtaque.dados.slice(1).map(([n, v]) => `${n} ${comSinal(v)}d20`), ...a.partesAtaque.bonus.map(([n, v]) => `${n} ${comSinal(v)} no ataque`), ...a.partes.slice(Number(!!a.partes[0]?.daArma)).map(x => `${x.nome} ${/^[-+]/.test(x.f) ? x.f : `+${x.f}`} no dano`), a.margem < 20 && `margem ${a.margem}`].filter(Boolean); };
  const sem = conta(false); return conta(true).filter(x => !sem.includes(x)).join(', ');
}
// Abre a janela de conjurar e espera: true = funcionou, false = falhou, null = o jogador fechou a janela
async function conjurarNaMacro(ctx, o, arma) {
  estado.conjurou = null; acoesFicha(ctx).conjurar({ dataset: { i: o.i, arma, forma: o.id.split(':')[2] } });
  while (estado.conjurou === null && (estado.conjurando || document.querySelector('.modal'))) await new Promise(ok => setTimeout(ok, 100));
  return estado.conjurou;
}
export function janelaDoPasso(f, i, j, grupo) {
  const p = f.macros[i]?.passos[j]; if (!p || !GRUPOS[grupo] || (!EM_USOS.includes(grupo) && !armaParaMod(f, p))) return;
  const d = derivar(f), k = d.pd ? 'PD' : 'PE', c = contaDoPasso(f, d, p), [titulo, modo] = GRUPOS[grupo], arma = armaParaMod(f, p);
  const cartao = ({ id, nome, texto, el = '', tag = '', on, trava, jaVale }) => `<button class="cartao${el ? ` el-${el}` : ''}${trava ? ' cartao-travado' : ''}" ${el ? 'style="border-left:4px solid var(--el)"' : ''} aria-pressed="${!!on}" data-acao="macro-por" data-i="${i}" data-j="${j}" data-grupo="${grupo}" data-id="${esc(id)}" ${trava ? `aria-disabled="true" data-trava="${esc(`${nome}: ${trava.replace('✓ ', '')}. Conta sozinha, não precisa somar na macro.`)}"` : ''}>
    <span class="linha"><b>${esc(nome)}</b><span class="espaco"></span>${tag ? `<span class="etiqueta">${esc(tag)}</span>` : ''}<span class="etiqueta">${trava || (on ? '✓ na macro' : jaVale ? '✓ já conjurado' : '+ somar')}</span></span><small>${esc(texto)}</small></button>`;
  const secao = (nome, nota, cartoes, el = '') => (cartoes.length ? `<h3 class="titulo-vermelho${el ? ` el-${el}` : ''}">${el ? sigilo(el, 'var(--el)') : ''} ${nome}</h3>${nota ? `<p class="apagado">${nota}</p>` : ''}<div class="cartoes">${cartoes.join('')}</div>` : '');
  let corpo;
  if (grupo === 'poder') {
    const daFicha = (p.tipo === 'acerto' || (p.tipo === 'ataque' && formulaAtaque(p))) && c.base ? bonusDaFicha(f, p) : null;
    corpo = `${p.tipo === 'ataque' && daFicha == null ? '<p class="aviso-regra">Os poderes passivos, os itens e os efeitos ligados já entram sozinhos no ataque com arma. Aqui você soma o que escolhe usar.</p>' : ''}
      ${daFicha == null ? '' : secao('O que a ficha já dá', '', [cartao({ id: 'ficha', nome: 'Bônus da ficha', texto: `Poderes passivos, itens e efeitos ligados. ${daFicha ? `Agora: ${daFicha}.` : 'Agora não muda nada.'}`, on: p.comFicha })])}
      ${QUANDO.map(([q, nome, nota]) => secao(nome, nota, c.ops.filter(o => o.quando === q).map(o => cartao({ id: o.id, nome: o.nome, texto: o.texto, tag: o.maxPassos ? custoDivisao(o, k) : o.custo ? `${o.custo} ${k}` : 'sem custo', on: p.usos.some(u => u.id === o.id) })))).join('')}`;
  } else if (grupo === 'rit') {
    const ops = c.ops.filter(o => o.quando === 'ritual'), deCartao = o => cartao({ id: o.id, nome: o.nome, texto: o.texto, el: NOME_EL_MALDICAO[o.el] ? o.el : 'variavel', tag: o.id === EFEITO ? '1ª etapa do símbolo' : o.meu ? `${o.preco} ${k}` : 'de um aliado', on: p.usos.some(u => u.id === o.id), jaVale: o.ativo });
    const [arma6, outros] = [ops.filter(o => o.ritual === 'amaldicoar-arma' || o.id === EFEITO).sort((x, y) => Number(y.id === EFEITO) - Number(x.id === EFEITO)), ops.filter(o => o.ritual !== 'amaldicoar-arma' && o.id !== EFEITO)];
    corpo = `<label class="check hab"><input type="checkbox" data-acao-check="macro-cobrar" data-i="${i}" data-j="${j}" ${p.cobrarRitual ? 'checked' : ''}><span><b>Conjurar ao executar</b><br><small>Marcado, a macro abre a janela de conjurar ${p.tipo === 'ataque' ? 'Amaldiçoar Arma, Arma Atroz e ' : ''}Fortalecimento Sensorial, com Acelerar, efeito elemental e as outras opções, se o ritual ainda não estiver valendo. Dos outros rituais, só cobra os ${k}, toda vez. Desmarcado, o ritual já está ativo e entra sem custo.</small></span></label>
      ${secao('Amaldiçoar Arma', 'Um por arma: escolher outro troca o que estava.', arma6.map(deCartao))}${secao('Outros rituais', '', outros.map(deCartao))}`;
  } else if (grupo === 'pen') {
    const ops = c.ops.filter(o => o.quando === 'pen'), deCartao = o => cartao({ id: o.id, nome: o.nome, texto: o.texto, on: p.usos.some(u => u.id === o.id), trava: o.ativo && !p.usos.some(u => u.id === o.id) && '✓ já está na ficha' });
    corpo = secao('Situações do ataque', '', ops.filter(o => o.id.startsWith('pen:')).map(deCartao)) + secao('Condições', 'Entram só nesta conta: a sua ficha não ganha a condição. As que ela já tem contam sozinhas, e duas iguais não se somam.', ops.filter(o => o.id.startsWith('cond:')).map(deCartao));
  } else {
    const ops = opcoesMod(f, 'arma', { ...arma, modsProprias: semRepetir(arma.modsProprias, p.modsProprias) }, modo), tem = o => (o.propria ? (arma.modsProprias || []).some(m => m.hb === o.propria.hb) : (arma.mods || []).includes(o.id));
    const lista = l => l.map(o => cartao({ id: o.id, nome: o.nome, texto: o.resumo, el: grupo === 'mal' ? (NOME_EL_MALDICAO[o.el] ? o.el : 'variavel') : '', tag: o.propria ? 'Homebrew' : '', on: o.propria ? (p.modsProprias || []).some(m => m.hb === o.propria.hb) : p.mods.includes(o.id), trava: tem(o) && '✓ já está na arma' }));
    corpo = grupo === 'mod' ? `<div class="cartoes">${lista(ops).join('')}</div>` : Object.keys(NOME_EL_MALDICAO).map(el => secao(NOME_EL_MALDICAO[el], '', lista(ops.filter(o => o.el === el)), el)).join('');
  }
  abrirModal(`${titulo} · ${c.a?.nome || c.per?.nome || 'macro'}`, `<p class="apagado">${grupo === 'poder' ? `Toque no que esta macro usa. O custo é cobrado sozinho ao executar. Você tem <b>${d.atual[d.pd ? 'pd' : 'pe']} ${k}</b>.` : grupo === 'rit' ? 'Toque nos rituais que estão valendo neste ataque. Componentes e o teste de custo do paranormal continuam na aba Rituais.' : grupo === 'pen' ? 'Toque no que atrapalha ou ajuda este teste. Para outro valor, use “Outro ajuste no teste” no passo da macro.' : 'Toque para somar ou tirar. Vale só neste passo da macro: a arma da ficha, a categoria e os espaços não mudam.'}</p>${corpo.trim() || '<p class="vazio">Esta ficha ainda não tem poder ou habilidade para usar aqui.</p>'}`,
    '<button class="btn sangue" data-acao="fechar-modal">Pronto</button>', true);
}

export function abaMacros(f, d, noCombate = false) {
  const k = d.pd ? 'PD' : 'PE', daFicha = poderesDaFicha(f, d);
  const gruposArmas = USOS_ARMA_MACRO.map(([uso, nome]) => [nome, d.ataques.filter(a => a.uso === uso)]).filter(([, armas]) => armas.length);
  const opcoes = (l, atual) => l.map(([v, n]) => `<option value="${esc(v)}" ${atual === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const selTipoDano = (campo, atual, padrao) => `<label class="mini"><span>Tipo ou elemento</span><select data-campo="${campo}"><option value="">${padrao}</option>${opcoes(TIPOS_DANO_MACRO, atual)}</select></label>`;
  const editorPasso = (m, i, p, j, c) => {
    const base = `macros.${i}.passos.${j}`, comArma = p.tipo === 'ataque', arma = comArma ? c.a : null, guardada = armaParaMod(f, p), aberta = id => `data-item-uid="${id}-${esc(m.uid)}-${j}" ${ITENS_ABERTOS.has(`${id}-${m.uid}-${j}`) ? 'open' : ''}`;
    const selPericia = (campo, padrao) => `<label class="mini"><span>Perícia</span><select data-campo="${base}.${campo}"><option value="">${esc(padrao)}</option>${opcoes(PERICIAS.map(x => [x.id, x.nome]), p[campo])}</select></label>`;
    // o que a macro soma: cada escolha vira um botão que tira, e os botões + abrem as listas
    const somas = () => {
      const tirar = (grupo, id, nome, fora) => `<button aria-pressed="${!fora}" data-acao="macro-por" data-i="${i}" data-j="${j}" data-grupo="${grupo}" data-id="${esc(id)}" data-tirar="1" aria-label="Tirar ${esc(nome)}">${esc(nome)}${fora ? ' (não disponível agora)' : ''} ✕</button>`;
      const mais = (grupo, nome) => `<button class="btn pequeno" data-acao="macro-janela" data-i="${i}" data-j="${j}" data-grupo="${grupo}">+ ${nome}</button>`;
      const botoes = [...modsDoPasso(p).map((x, n) => tirar(x.maldicao ? 'mal' : 'mod', n < p.mods.length ? p.mods[n] : `hb:${p.modsProprias[n - p.mods.length].hb}`, x.nome)), ...(p.comFicha && (!comArma || formulaAtaque(p)) ? [tirar('poder', 'ficha', 'Bônus da ficha')] : []),
        ...c.escolhidos.map(o => tirar({ ritual: 'rit', pen: 'pen' }[o.quando] || 'poder', o.id, nomeDoUso(o, p))), ...c.fora.map(u => tirar('poder', u.id, u.nome || u.id, true))];
      const divide = c.escolhidos.find(o => o.maxPassos), jaTem = comArma && guardada ? modsDe(guardada).map(x => x.nome) : [];
      return `<div class="macro-somas">${jaTem.length ? `<small class="apagado">A arma já tem: ${esc(jaTem.join(', '))}.</small>` : ''}
        ${botoes.length ? `<div class="condicoes">${botoes.join('')}</div>` : ''}
        ${divide ? `<label class="mini"><span>${esc(divide.nome)}: quanto usar</span><select data-campo="${base}.divisao">${divisoes(divide, k, p.divisao)}</select></label>` : ''}
        <div class="linha">${ehAtaque(p) && guardada ? mais('mod', 'Modificação') + mais('mal', 'Maldição') : ''}${mais('poder', 'Poder ou habilidade')}${c.a ? mais('rit', 'Ritual') : ''}${mais('pen', 'Penalidade')}</div>
        <details class="texto-livro-box" ${aberta('outro')}><summary>Outro ajuste no teste${p.ajusteDados || p.ajusteBonus ? `: ${[p.ajusteDados && `${comSinal(p.ajusteDados)}d20`, p.ajusteBonus && comSinal(p.ajusteBonus)].filter(Boolean).join(', ')}` : ''}</summary><div class="macro-alvo">
          <label class="mini"><span>Dados (d20) a mais ou a menos</span><input type="number" min="-9" max="9" data-campo="${base}.ajusteDados" data-tipo="int" value="${p.ajusteDados}"></label><label class="mini"><span>Bônus ou penalidade no total</span><input type="number" min="-99" max="99" data-campo="${base}.ajusteBonus" data-tipo="int" value="${p.ajusteBonus}"></label></div></details></div>`;
    };
    const conta = () => {
      const linha = (nome, nota, valor) => `<div class="def-linha"><span>${nome}${nota ? `<small class="apagado">${esc(nota)}</small>` : ''}</span><b>${esc(valor)}</b></div>`, custo = textoCusto(c.custo, c.custoAcerto, k);
      return `<div class="macro-conta">${linha('Teste', c.a ? c.a.periciaNome : c.per.nome, testeDe(c))}${c.a && danoDe(c, p) ? linhasSeparadas(c.a).map(([n, v, nota]) => linha(esc(n), nota, v)).join('') + linha(linhasSeparadas(c.a).length ? 'Dano total' : 'Dano', '', danoDe(c, p)) + linha('Dano crítico', `${c.a.margem < 20 ? `${c.a.margem} ou mais` : '20'} no dado, ×${c.a.mult}`, criticoDe(c, p)) : ''}${custo ? linha('Custo', '', custo) : ''}
        ${c.a ? botaoPotente(f, c.d, c.a) + contaDaArma({ ...c.a, uid: `macro-${m.uid}-${j}` }) : ''}</div>`;
    };
    const editorAtaque = () => {
      const campoDano = comArma ? 'danoArma' : 'formula', campoTipo = comArma ? 'tipoDanoArma' : 'tipoDano';
      const dano = `<label class="mini"><span>Dano base</span><input data-campo="${base}.${campoDano}" list="macro-dados-dano" maxlength="40" value="${esc(p[campoDano])}" placeholder="${esc(arma ? `Da arma: ${ataqueDoPasso(f, { ...p, danoArma: '' }).a.formula}` : 'Ex.: 2d6+3')}"></label>
        <label class="mini"><span>Atributo somado ao dano</span><select data-campo="${base}.atributoDano"><option value="">${comArma ? 'Padrão da arma' : 'Nenhum (padrão)'}</option><option value="nenhum" ${p.atributoDano === 'nenhum' ? 'selected' : ''}>Nenhum</option>${opcoesAtributos(p.atributoDano)}</select></label>`;
      return `${comArma
        ? `<label class="mini"><span>Arma</span><select data-campo="${base}.alvo"><option value="">Escolha a arma</option>${gruposArmas.map(([grupo, armas]) => `<optgroup label="${grupo}">${opcoes(armas.map(a => [a.uid, a.nome]), p.alvo)}</optgroup>`).join('')}</select></label>`
        : `<label class="mini"><span>Alcance</span><select data-campo="${base}.alcanceAtaque">${opcoes(ALCANCES, p.alcanceAtaque)}</select></label>
           <label class="mini"><span>Nome do ataque (opcional)</span><input data-campo="${base}.rotulo" maxlength="40" value="${esc(p.rotulo)}" placeholder="Ex.: Tiro oculto"></label>${dano}`}
      ${arma?.opcoes.length > 1 ? `<label class="mini"><span>Jeito de atacar</span><select data-campo="${base}.modoArma"><option value="">O escolhido na arma</option>${opcoes(arma.opcoes.map(o => [o.valor, o.nome]), p.modoArma)}</select></label>` : ''}
      ${comArma && !d.ataques.length ? '<small class="apagado macro-dica">Adicione uma arma na aba Inventário para vinculá-la.</small>' : ''}
      ${c.a ? conta() + somas() : ''}
      <details class="texto-livro-box macro-dica" ${aberta('ajustes')}><summary>Ajustes do ataque: perícia, ${comArma ? 'dano base, ' : ''}crítico e dano extra</summary><div class="macro-alvo">
      ${comArma ? selPericia('pericia', arma ? `Da arma (${arma.periciaNome})` : 'Padrão da arma') + dano : selPericia('alvo', deLonge(p) ? 'Padrão (Pontaria)' : 'Padrão (Luta)')}
      ${selTipoDano(`${base}.${campoTipo}`, p[campoTipo], comArma ? 'Padrão da arma' : 'Sem tipo definido')}
      ${comArma ? `<label class="check macro-critico"><input type="checkbox" data-campo="${base}.criticoProprio" data-tipo="bool" ${p.criticoProprio ? 'checked' : ''}><span>Personalizar crítico</span></label>` : ''}
      ${!comArma || p.criticoProprio ? `<label class="mini"><span>Margem de crítico</span><input type="number" min="2" max="20" data-campo="${base}.margem" data-tipo="int" value="${p.margem}"></label>
        <label class="mini"><span>Multiplicador de crítico</span><input type="number" min="2" max="6" data-campo="${base}.mult" data-tipo="int" value="${p.mult}"></label>` : ''}
      <div class="macro-danos-extras">
        ${p.danosExtras.map((extra, n) => {
          const campo = `${base}.danosExtras.${n}`;
          return `<div class="macro-dano-extra">
            <label class="mini"><span>Dano extra ${n + 1}</span><input data-campo="${campo}.formula" list="macro-dados-dano" maxlength="40" value="${esc(extra.formula)}" placeholder="Ex.: 1d6 ou 3"></label>
            ${selTipoDano(`${campo}.tipo`, extra.tipo, 'Sem tipo definido')}
            <button class="icone-btn" data-acao="macro-dano-remover" data-i="${i}" data-j="${j}" data-n="${n}" aria-label="Remover dano extra ${n + 1}">✕</button>
            <label class="check macro-critico"><input type="checkbox" data-campo="${campo}.multiplicaCritico" data-tipo="bool" aria-label="Multiplicar dano extra ${n + 1} no crítico" ${extra.multiplicaCritico ? 'checked' : ''}><span>Multiplicar no crítico</span></label>
          </div>`;
        }).join('')}
        <button class="btn pequeno" data-acao="macro-dano-add" data-i="${i}" data-j="${j}" ${p.danosExtras.length >= LIMITE_DANOS_EXTRAS_MACRO ? 'disabled' : ''}>+ Dano extra</button>
      </div></div></details>`;
    };
    const editorHabilidade = () => {
      const o = c.escolhidos[0], grupo = q => { const l = daFicha.filter(x => x.quando === q); return l.length ? `<optgroup label="${QUANDO.find(([v]) => v === q)[1]}">${opcoes(l.map(x => [x.id, `${x.nome} (${x.custo ? `${x.custo} ${k}` : 'sem custo'})`]), p.alvo)}</optgroup>` : ''; };
      return `<label class="mini macro-dica"><span>Poder ou habilidade</span><select data-campo="${base}.alvo"><option value="">${daFicha.length ? 'Escolha' : 'Esta ficha ainda não tem poder para usar aqui'}</option>${grupo('antes')}${grupo('mesa')}</select></label>${o ? `<small class="apagado macro-dica">${esc(o.texto)}</small>` : ''}`;
    };
    const alvo = p.tipo === 'pericia' ? selPericia('alvo', 'Escolha a perícia') + (c.per ? conta() + somas() : '')
      : ehAtaque(p) ? editorAtaque()
        : p.tipo === 'habilidade' ? editorHabilidade()
          : p.tipo === 'gasto'
            ? `<label class="mini"><span>Quanto gastar (${k})</span><input type="number" min="0" max="99" data-campo="${base}.valor" data-tipo="int" value="${p.valor}"></label><label class="mini"><span>Com o quê (opcional)</span><input data-campo="${base}.rotulo" maxlength="40" value="${esc(p.rotulo)}" placeholder="Ex.: Ataque Extra"></label>`
            : `<input data-campo="${base}.formula" value="${esc(p.formula)}" placeholder="ex.: 2d6+3" aria-label="Fórmula"><input data-campo="${base}.rotulo" value="${esc(p.rotulo)}" placeholder="nome (opcional)" aria-label="Nome da rolagem">`;
    return `<div class="macro-passo"><span class="macro-num">${j + 1}</span><select data-campo="${base}.tipo" aria-label="Tipo do passo">${opcoes(TIPOS_PASSO, p.tipo)}</select>
      <button class="icone-btn" data-acao="macro-passo-remover" data-i="${i}" data-j="${j}" aria-label="Tirar o passo ${j + 1}">✕</button><div class="macro-alvo">${alvo}</div></div>`;
  };
  const cartao = (m, i) => { const { contas, etiquetas } = contasDaMacro(f, d, m, daFicha); return `<details class="ritual ritual-compacto macro-cartao" data-item-uid="${esc(m.uid)}" ${ITENS_ABERTOS.has(m.uid) ? 'open' : ''}>
    <summary><span class="cab"><b>${esc(m.nome)}</b>${etiquetas}</span>
      <small class="apagado">${resumoDaMacro(m, contas, k)}</small>
      <span class="linha" style="margin-top:6px"><button class="btn pequeno sangue" data-acao="macro-executar" data-i="${i}" ${m.passos.length ? '' : 'disabled'}>${noCombate && m.passos.some(ehAtaque) ? 'Rolar ataque' : '▶ Executar'}</button></span></summary>
    <div class="detalhes-rit">
      <div class="grade-mini"><label class="campo"><span>Nome</span><input data-campo="macros.${i}.nome" id="mac-n-${i}" value="${esc(m.nome)}"></label>
        <label class="campo"><span>Nota (aparece no resultado)</span><input data-campo="macros.${i}.nota" id="mac-o-${i}" value="${esc(m.nota)}" placeholder="ex.: só com a arma empunhada"></label></div>
      <div class="macro-passos">${m.passos.map((p, j) => editorPasso(m, i, p, j, contas[j])).join('')}</div>
      <div class="linha" style="margin-top:8px"><button class="btn pequeno" data-acao="macro-passo-add" data-i="${i}" ${m.passos.length >= 8 ? 'disabled' : ''}>+ Passo</button></div>
      <label class="check macro-gasto"><input type="checkbox" data-campo="macros.${i}.usaPd" data-tipo="bool" ${m.usaPd ? 'checked' : ''}><span><b>Gastar mais ${k} ao executar</b></span>
        <input type="number" min="0" max="99" data-campo="macros.${i}.pd" data-tipo="int" value="${m.pd}" aria-label="Quantos ${k} gastar" ${m.usaPd ? '' : 'disabled'}><small class="apagado">${k}. Os poderes escolhidos nos passos já são cobrados sozinhos.</small></label>
      <label class="check macro-gasto"><input type="checkbox" data-campo="macros.${i}.noCombate" data-tipo="bool" ${m.noCombate ? 'checked' : ''}><span>Mostrar em Combate</span></label>
      <div class="linha" style="margin-top:8px"><span class="espaco"></span><button class="btn pequeno perigo" data-acao="macro-remover" data-i="${i}">Remover macro</button></div>
    </div></details>`; };
  const cartoes = f.macros.map((m, i) => !noCombate || (m.noCombate) ? cartao(m, i) : '').join('');
  return `<section class="painel" ${noCombate ? 'style="margin-top:14px"' : ''}><div class="titulo-secao"><h2 class="faixa sangue">${noCombate ? 'Ataques personalizados' : 'Macros'}</h2><button class="btn pequeno sangue" data-acao="macro-nova" ${noCombate ? 'data-combate="1"' : ''}>${noCombate ? '+ Ataque personalizado' : '+ Nova macro'}</button></div>
    ${cartoes ? '<p class="apagado" style="font-size:.9rem">Uma macro faz a jogada inteira num toque. Abra o cartão para montar: em cada ataque você soma <b>modificações</b>, <b>maldições</b>, <b>poderes</b>, <b>rituais</b> e <b>penalidades</b>, e o site mostra a conta e cobra os pontos ao executar.</p>' : ''}
    <datalist id="macro-dados-dano">${[4, 6, 8, 10, 12, 20, 100].map(lados => `<option value="1d${lados}"></option>`).join('')}<option value="2d6"></option><option value="2d8"></option></datalist>
    ${cartoes ? `<div class="lista-macros">${cartoes}</div>` : `<p class="${noCombate ? 'apagado' : 'vazio'}">${noCombate ? 'Opcional: monte um ataque seu, que rola o teste e o dano (e gasta os pontos) num toque só.' : 'Nenhuma macro. Crie uma para rolar ataque e dano com um clique, já com modificações, maldições e poderes.'}</p>`}
  </section>`;
}
// Cola de dados: tudo que a ficha rola, para consultar na mesa ou imprimir
export function htmlCola(f, d) {
  const teste = (x, bonus) => `${x.qtd}d20${x.qtd > 1 ? `, o ${x.pior ? 'menor' : 'maior'}` : ''}${bonus ? ` ${comSinal(bonus)}` : ''}`;
  const tabela = (titulo, colunas, linhas) => (linhas.length ? `<h3 class="titulo-vermelho">${titulo}</h3><div class="tabela-rolagem"><table class="tabela"><thead><tr>${colunas.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr>${l.map((c, i) => `<td${i ? ' class="num"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '');
  const lista = (titulo, linhas) => `<h3 class="titulo-vermelho">${titulo}</h3><div class="cola-lista">${linhas.map(([n, v]) => `<div><span>${n}</span><b>${v}</b></div>`).join('')}</div>`;
  const rituais = d.rituais.flatMap(r => {
    const cat = RITUAIS.find(x => semAcento(x.nome) === semAcento(r.nome)) || {}, k = d.pd ? 'PD' : 'PE';
    // só as formas que o agente já pode conjurar, com os mesmos dados da janela de conjurar
    const formas = Object.entries(versoesDoRitual(r, cat, x => formulaDaForma(r, cat, x))).filter(([x]) => x === 'basica' || formaLiberada(faltasDaForma(formaRitual(r, cat, x), r, d))).flatMap(([x, l]) => l.map(([modo, v]) => {
      const y = v.formula ? comBonusRitual(v.formula, r, cat, x) : modo && !v.dano.length ? '' : formulaDaForma(r, cat, x);
      return y && `${NOME_FORMA[x]}${modo ? ` (${esc(modo)})` : ''}, ${r.custo + (formaRitual(r, cat, x)?.custo || 0)} ${k}: ${esc(dano(y))}`;
    })).filter(Boolean);
    return [[esc(r.nome), `${r.custo} ${k}`, r.dt, formas.join('<br>') || '—']];
  });
  return lista('Perícias', d.pericias.filter(p => !p.bloqueada).map(p => [esc(p.nome), p.id === 'reflexos' && d.reflexosFalha ? 'falha' : teste(p.dados, p.bonus)]))
    + lista('Atributos', ATRIBUTOS.map(a => [esc(a.nome), teste(d.dadosAtributo[a.id], 0)]))
    + tabela('Ataques', ['Arma', 'Teste', 'Crítico', 'Dano', 'Dano crítico'], d.ataques.map(a => [esc(a.nome), teste(a.dados, a.bonus), `${a.margem === 20 ? '20' : `${a.margem} a 20`}`, esc(dano(a.formula)), esc(dano(a.formula, { multiplicador: a.mult, gruposCritico: a.gruposCritico }, a.criticoExtra))]))
    + tabela('Rituais', ['Ritual', 'Custo', 'DT', 'Dados'], rituais)
    + tabela('Rolagens salvas', ['Nome', 'Dados'], f.rolagensSalvas.map(r => [esc(r.nome), esc(r.formula)]))
    + '<p class="apagado">Já conta equipamento, condições e efeitos ligados agora. Se algo mudar na ficha, abra de novo.</p>';
}
export function abaRolagens(f) {
  return `<div class="grade c2">
  <section class="painel"><div class="titulo-secao"><h2 class="faixa">Dados</h2><button class="btn pequeno" data-acao="cola-dados">📋 Cola de dados</button></div>
    <div class="grade c2">
      <label class="campo"><span>Quantidade</span><input type="number" id="rol-qtd" min="1" max="100" value="1"></label>
      <label class="campo"><span>Modificador (+/−)</span><input type="number" id="rol-mod" min="-999" max="999" value="0"></label>
    </div>
    <div class="cartoes" style="grid-template-columns:repeat(auto-fill,minmax(110px,1fr));margin-top:10px">
      ${DADOS_LIVRES.map(([l, n]) => `<button class="cartao" data-acao="rol-dado" data-lados="${l}"><b>${l === 2 ? 'd2' : n}</b><small>${l === 2 ? 'moeda: 1 cara, 2 coroa' : l === 100 ? 'percentual (1–100)' : `1 a ${l}`}</small></button>`).join('')}
    </div>
    <div class="linha" style="margin-top:10px;flex-wrap:wrap">
      <button class="btn" data-acao="rol-moeda">Cara ou coroa</button>
      ${DADOS_LIVRES.map(([l]) => `<button class="btn pequeno fantasma" data-acao="rol-somar" data-lados="${l}" title="Acrescentar à fórmula">+d${l}</button>`).join('')}
    </div>
    ${htmlEstiloDados()}
  </section>
  <section class="painel"><h2 class="faixa">Fórmula livre</h2>
    <label class="campo"><span>Fórmula (ex.: 2d6+1d4+3, 1d100, 3d2)</span><input id="rol-formula" maxlength="40" placeholder="2d6+3" autocomplete="off"></label>
    <div class="linha" style="margin-top:8px;flex-wrap:wrap"><button class="btn" data-acao="rol-formula">Rolar fórmula</button><button class="btn pequeno fantasma" data-acao="rol-limpar">Limpar</button></div>
    <h3 class="titulo-vermelho" style="margin-top:14px">Teste do Ordem (d20)</h3>
    <div class="grade c3">
      <label class="campo"><span>Dados (d20)</span><input type="number" id="rol-teste-qtd" min="0" max="10" value="1"></label>
      <label class="campo"><span>Bônus</span><input type="number" id="rol-teste-bonus" min="-99" max="99" value="0"></label>
      <label class="campo"><span>DT (opcional)</span><input type="number" id="rol-teste-dt" min="0" max="99" value=""></label>
    </div>
    <p class="apagado" style="font-size:.88rem">Fica com o melhor d20. Com 0 dados, rola 2 e fica com o pior.</p>
    <button class="btn" data-acao="rol-teste">Rolar teste</button>
  </section>
  </div>
  <section class="painel" style="margin-top:14px"><div class="titulo-secao"><h2 class="faixa">Rolagens salvas</h2></div>
    <div class="grade c3">
      <label class="campo"><span>Nome</span><input id="rol-salvar-nome" maxlength="60" placeholder="Ex.: Dano da faca + Sangue"></label>
      <label class="campo"><span>Fórmula</span><input id="rol-salvar-formula" maxlength="40" placeholder="1d4+2d10"></label>
      <div class="campo"><span>&nbsp;</span><button class="btn" data-acao="rol-salvar">Salvar rolagem</button></div>
    </div>
    ${f.rolagensSalvas.length ? `<div class="acoes-rapidas" style="margin-top:10px">${f.rolagensSalvas.map((r, i) => `<div class="acao-rapida"><b>${esc(r.nome)}</b><span class="linha"><button class="rolavel" data-acao="rol-salva" data-i="${i}"><span class="d">${esc(r.formula)}</span></button><button class="icone-btn" data-acao="rol-remover" data-i="${i}" aria-label="Remover ${esc(r.nome)}">✕</button></span></div>`).join('')}</div>` : '<p class="vazio" style="margin-top:8px">Nenhuma rolagem salva. Salve as que você usa sempre (dano de item, cura de ritual, tabela do mestre…).</p>'}
  </section>`;
}
// Ações (botões data-acao) da aba
export function acoesMacros(ctx, h) {
  const { f, salvar, quem, testar, ataqueValido, consumirDisparo, danoDaIdade, pagarGastos, cobrarCaos } = h;
  return {
    'cola-dados': () => abrirModal('Cola de dados', `<div class="cola-dados">${htmlCola(f(), derivar(f()))}</div>`, '<button class="btn" data-acao="cola-imprimir">Imprimir</button><button class="btn sangue" data-acao="fechar-modal">Fechar</button>', true),
    'cola-imprimir': () => { const papel = document.createElement('div'); papel.innerHTML = `<h1>${esc(quem())} · cola de dados</h1><div class="cola-dados">${htmlCola(f(), derivar(f()))}</div>`; mandarAoPapel(papel); },
        'rol-dado': async el => {
      const lados = Number(el.dataset.lados), qtd = inteiro(document.getElementById('rol-qtd')?.value, 1, 100, 1), mod = inteiro(document.getElementById('rol-mod')?.value, -999, 999, 0);
      const formula = `${qtd}d${lados}${mod ? (mod > 0 ? '+' : '') + mod : ''}`;
      const r = await rolarDanoUI({ titulo: lados === 2 ? `Moeda (${formula})` : `Rolagem ${formula}`, quem: quem(), formula, rotulo: lados === 2 ? 'MOEDA' : 'ROLAGEM', contra: lados === 2 });
      if (r && lados === 2 && qtd === 1 && !mod) ctx.avisar(r.total === 1 ? 'Deu 1: cara.' : 'Deu 2: coroa.');
    },
        'rol-moeda': async () => { const r = await rolarDanoUI({ titulo: 'Cara ou coroa', quem: quem(), formula: '1d2', rotulo: 'MOEDA', contra: true }); if (r) ctx.avisar(r.total === 1 ? 'Cara (1).' : 'Coroa (2).'); },
        'rol-somar': el => { const i = document.getElementById('rol-formula'); if (!i) return; const v = i.value.trim(); const m = v.match(new RegExp(`(^|\\+)(\\d*)d${el.dataset.lados}(?!\\d)`)); i.value = m ? v.replace(m[0], `${m[1]}${(Number(m[2]) || 1) + 1}d${el.dataset.lados}`) : (v ? v + '+' : '') + `1d${el.dataset.lados}`; i.focus(); },
        'rol-limpar': () => { const i = document.getElementById('rol-formula'); if (i) { i.value = ''; i.focus(); } },
        // Janela de macros (botão flutuante): executar de qualquer aba
    'janela-macros': () => {
      const ficha = f(); if (!ficha) return;
      const d = derivar(ficha), k = d.pd ? 'PD' : 'PE', macros = ficha.macros || [], daFicha = poderesDaFicha(ficha, d);
      abrirModal('Macros', `${macros.length ? `<div class="lista-hab">${macros.map((m, i) => { const { contas, etiquetas } = contasDaMacro(ficha, d, m, daFicha); return `<div class="hab macro-linha"><span class="meta">${etiquetas}<button class="btn pequeno sangue" data-acao="macro-executar" data-i="${i}" ${m.passos.length ? '' : 'disabled'}>▶ Executar</button></span>
          <b>${esc(m.nome)}</b><p class="apagado" style="font-size:.88rem">${resumoDaMacro(m, contas, k)}</p></div>`; }).join('')}</div>`
        : '<p class="vazio">Nenhuma macro ainda. Crie uma: ela faz várias rolagens seguidas com um clique.</p>'}`,
        '<button class="btn" data-acao="macros-editar">Criar ou editar macros</button><span class="espaco"></span><button class="btn sangue" data-acao="fechar-modal">Fechar</button>');
    },
        'macros-editar': () => { fecharModal(); ctx.estado.ui.aba = 'macros'; if (!(f().macros || []).length) return acoesFicha(ctx)['macro-nova'](); ctx.render(); },
        'macro-nova': el => {
      const ficha = f();
      if (ficha.macros.length >= 30) return ctx.avisar('Limite de 30 macros por ficha.', true);
      const noCombate = el?.dataset?.combate === '1';
      const passo = noCombate ? { tipo: 'acerto', formula: '1d6', comFicha: true } : novoPassoMacro(ficha);
      const m = { uid: uid(), nome: noCombate ? 'Novo ataque' : 'Nova macro', noCombate, passos: [passo] };
      ficha.macros.push(m);
      ITENS_ABERTOS.add(m.uid);
      ctx.salvarFicha(normalizar(ficha)); ctx.render();
    },
        'macro-remover': el => { const ficha = f(), m = ficha.macros[Number(el.dataset.i)]; if (!m || !confirm(`Remover a macro "${m.nome}"?`)) return; ficha.macros.splice(Number(el.dataset.i), 1); salvar(); },
        'macro-passo-add': el => {
      const ficha = f(), m = ficha.macros[Number(el.dataset.i)];
      if (!m || m.passos.length >= 8) return;
      m.passos.push(novoPassoMacro(ficha));
      ctx.salvarFicha(normalizar(ficha)); ctx.render();
    },
        'macro-passo-remover': el => { const m = f().macros[Number(el.dataset.i)]; if (!m) return; m.passos.splice(Number(el.dataset.j), 1); salvar(); },
        'macro-dano-add': el => {
      const passo = f().macros[Number(el.dataset.i)]?.passos[Number(el.dataset.j)];
      if (!passo || passo.danosExtras.length >= LIMITE_DANOS_EXTRAS_MACRO) return;
      passo.danosExtras.push({ formula: '', tipo: '', multiplicaCritico: false });
      salvar();
    },
        'macro-dano-remover': el => {
      const passo = f().macros[Number(el.dataset.i)]?.passos[Number(el.dataset.j)];
      const n = Number(el.dataset.n);
      if (!passo?.danosExtras[n]) return;
      passo.danosExtras.splice(n, 1);
      salvar();
    },
        'macro-janela': el => janelaDoPasso(f(), Number(el.dataset.i), Number(el.dataset.j), el.dataset.grupo),
        // Soma ou tira uma modificação, maldição, poder ou habilidade de um passo
        'macro-por': el => {
      if (el.dataset.trava) return ctx.avisar(el.dataset.trava, true);
      const ficha = f(), { grupo, id, tirar } = el.dataset, i = Number(el.dataset.i), j = Number(el.dataset.j), p = ficha.macros[i]?.passos[j]; if (!p) return;
      const emUsos = EM_USOS.includes(grupo), k = emUsos ? p.usos.findIndex(u => u.id === id) : id.startsWith('hb:') ? (p.modsProprias || []).findIndex(m => `hb:${m.hb}` === id) : p.mods.indexOf(id), lista = emUsos ? p.usos : id.startsWith('hb:') ? (p.modsProprias ||= []) : p.mods;
      if (id === 'ficha') p.comFicha = !p.comFicha;
      else if (k >= 0) lista.splice(k, 1);
      else if (emUsos) {
        const o = contaDoPasso(ficha, derivar(ficha), p).ops.find(x => x.id === id); if (!o) return;
        if (p.usos.length >= 20) return ctx.avisar('São no máximo 20 escolhas por passo.', true);
        if (o.ritual) p.usos = p.usos.filter(u => !u.id.startsWith(`rit:${o.ritual}:`)); // o mesmo ritual não se soma
        if (o.quando === 'acerto') p.usos = p.usos.filter(u => !u.id.startsWith('furtivo')); // um golpe por ataque
        p.usos.push({ id, nome: o.nome });
      } else {
        const alvo = armaParaMod(ficha, p), o = alvo && opcoesMod(ficha, 'arma', { ...alvo, modsProprias: semRepetir(alvo.modsProprias, p.modsProprias) }, GRUPOS[grupo][1]).find(x => x.id === id); if (!o) return;
        lista.push(o.propria || id);
      }
      const nova = normalizar(ficha); ctx.salvarFicha(nova); ctx.render();
      if (!tirar) janelaDoPasso(nova, i, j, grupo);
    },
        'macro-cobrar': el => { const ficha = f(), i = Number(el.dataset.i), j = Number(el.dataset.j), p = ficha.macros[i]?.passos[j]; if (!p) return; p.cobrarRitual = el.checked; const nova = normalizar(ficha); ctx.salvarFicha(nova); ctx.render(); janelaDoPasso(nova, i, j, 'rit'); },
        'macro-executar': async el => {
      if (estado.macroExecutando) return;
      const m = f().macros[Number(el.dataset.i)];
      if (!m?.passos.length) return ctx.avisar('Esta macro ainda não tem passos.', true);
      const passos = m.passos.map(p => ({ ...p, danosExtras: p.danosExtras.map(e => ({ ...e, formula: e.formula.trim() })) }));
      for (const [j, p] of passos.entries()) {
        if (!ehAtaque(p)) continue;
        const formula = formulaAtaque(p);
        const partes = p.danosExtras.map((e, n) => [`dano extra ${n + 1}`, e.formula]);
        if (formula) partes.unshift(['dados de dano', formula]);
        for (const [campo, expressao] of partes) {
          try { analisar(expressao); } catch (e) {
            return ctx.avisar(`Passo ${j + 1}, ${campo}: ${e.message}`, true);
          }
        }
      }
      estado.macroExecutando = true;
      try {
        const linhas = [], avisos = [], autor = quem(), K = derivar(f()).pd ? 'PD' : 'PE';
        const tem = () => { const ficha = f(), dx = derivar(ficha); return dx.atual[dx.pd ? 'pd' : 'pe'] + ficha.recursos.peTemp; };
        const pagar = (custo, nome) => { const ficha = f(); if (!gastar(ficha, derivar(ficha), custo, undefined, undefined, nome)) return false; ctx.salvarFicha(ficha); return true; };
        // Usa um poder antes de rolar (liga o efeito ou só cobra). false = não deu: a macro para ali
        const usar = async o => {
          if (o.ativo) { linhas.push([o.nome, 'já ativo']); return true; }
          const antes = tem(), [tipo, lista, id] = o.id.split(':');
          const ok = tipo === 'hb' ? await acoesFicha(ctx)['mec-usar']({ dataset: { lista, uid: id } })
            : tipo === 'usar' && !HABILIDADES_MANUAIS.has(o.nome) ? await acoesFicha(ctx).usar({ dataset: { nome: o.nome } })
              : pagar(o.custo && o.custo + derivar(f()).custoCondicao, [[o.nome.replace(/ \(.*\)$/, ''), o.custo]]);
          const gastou = antes - tem();
          linhas.push([o.nome, !ok ? 'não deu para usar' : gastou > 0 ? `−${gastou} ${K}` : 'usado', ok ? o.texto : '']);
          return ok;
        };
        if (m.usaPd && m.pd > 0) {
          if (!pagar(m.pd, `Macro: ${m.nome || 'sem nome'}`)) return ctx.avisar(`${K} insuficiente para a macro (precisa de ${m.pd}).`, true);
          linhas.push([`Gastou ${m.pd} ${K}`, '']);
        }
        passos: for (const p of passos) {
          let c = contaDoPasso(f(), derivar(f()), p);
          if (p.cobrarRitual) for (const o of c.escolhidos.filter(o => o.quando === 'ritual' && o.meu && !o.ativo && (RITUAIS_EM_SI[o.ritual] || (p.tipo === 'ataque' && RITUAIS_DE_ARMA[o.ritual])))) {
            const antes = tem(), ok = await conjurarNaMacro(ctx, o, p.alvo);
            linhas.push([o.nome, ok ? `−${antes - tem()} ${K}` : ok === false ? 'o ritual não funcionou' : 'conjuração cancelada']);
            if (!ok) break passos;
          }
          c = contaDoPasso(f(), derivar(f()), p);
          for (const u of c.fora) linhas.push([u.nome || u.id, 'não disponível agora']);
          if (p.tipo === 'habilidade' && !c.antes.length) { linhas.push(['Poder não escolhido ou que a ficha não tem mais', '—']); continue; }
          for (const o of c.antes) if (!await usar(o)) break passos;
          if (p.tipo === 'habilidade') continue;
          c = contaDoPasso(f(), derivar(f()), p); // com os efeitos que acabaram de ligar
          const cobrar = async () => { if (await pagarGastos(c.g)) return true; linhas.push([c.g.nomes.join(', '), `sem ${K} suficiente (precisa de ${c.g.custo})`]); return false; };
          const pagos = () => [...c.g.nomes, c.g.custo && `−${c.g.custo} ${K}`];
          if (p.tipo === 'pericia') {
            const per = c.per;
            if (!per) { linhas.push(['Perícia não escolhida', '—']); continue; }
            if (per.bloqueada) { linhas.push([per.nome, 'exige treinamento']); continue; }
            if (per.id === 'reflexos' && c.d.reflexosFalha) { linhas.push([per.nome, 'falha automática']); continue; }
            if (!await cobrar()) break;
            const r = await testar({ titulo: `${m.nome} · ${per.nome}`, quem: autor, pericia: per.id, decide: false, dados: somarDados(per.dados, c.g.dados), bonus: per.bonus + c.g.bonus }, per.atrUsado);
            danoDaIdade(per.atrUsado); await cobrarCaos(r, c.g.caos); consumirProximas(ctx);
            linhas.push([per.nome, r.total, pagos().filter(Boolean).join(' · ')]);
          } else if (ehAtaque(p)) {
            if (!c.a) { linhas.push(['Arma não escolhida ou removida do inventário', '—']); continue; }
            const nome = c.a.nome, ataque = `${nome} (${c.a.periciaNome})`;
            if (!ataqueValido(c.a)) { linhas.push([ataque, 'não pôde atacar']); break; }
            if (!await cobrar()) break;
            if (p.tipo === 'ataque') { const { mods, modsProprias } = f().armas.find(x => x.uid === p.alvo) || c.a; consumirDisparo({ ...c.a, mods, modsProprias }); } // a maldição que só a macro soma não cobra preço da ficha
            const a = comGastos(c.base, c.g);
            const r = await testar({ titulo: `${m.nome} · ${ataque}`, quem: autor, decide: false, extra: a.extra, dados: a.dados, bonus: a.bonus, margem: a.margem, mult: a.mult, gruposCritico: a.gruposCritico, tipo: 'ataque' }, a.atrUsado);
            danoDaIdade(a.atrUsado); await cobrarCaos(r, c.g.caos); consumirProximas(ctx);
            const chance = Math.max(0, ...c.escolhidos.map(o => o.falha || 0)), d10 = chance && await rolarDanoUI({ titulo: `${m.nome} · chance de falha`, quem: autor, formula: '1d10', rotulo: 'CHANCE DE FALHA', contra: true });
            const falhou = !!d10 && d10.total <= chance; if (d10) linhas.push(['Chance de falha (1d10)', d10.total, falhou ? `de 1 a ${chance}: errou` : 'passou']);
            const acertou = !falhou && (r.dt ? r.total >= r.dt : !c.acerto || await perguntarAcerto(`${m.nome} · ${ataque}`, autor, r.total));
            linhas.push([ataque, r.total, [!acertou && 'errou: sem dano', r.critico && acertou && 'crítico', ...pagos()].filter(Boolean).join(' · ')]);
            if (!acertou) continue;
            const golpe = c.acerto ? cobrarAcerto(ctx, c.acerto.dado) : { partes: [] };
            if (c.acerto) linhas.push([c.acerto.nome, golpe ? `−${c.custoAcerto} ${K}` : `sem ${K} suficiente`]);
            avisos.push(...modsDe(a).filter(x => x.aoAcertar).map(x => `${x.nome}: ${x.aoAcertar}`), ...c.g.notas, golpe?.nota);
            const partes = [...a.partes, ...golpe?.partes || []], formula = somarPartes(a.formula, golpe?.partes || []);
            const danos = p.danosExtras.map(extra => {
              const multiplica = r.critico && extra.multiplicaCritico;
              return { formula: extra.formula, tipo: nomeTipoDano(extra.tipo), titulo: 'Dano extra', multiplicador: multiplica ? a.mult : 1, multiplicarExpressao: multiplica };
            });
            if (formula) danos.unshift({ formula, partes, tipo: nomeTipoDano(c.g.tipo || (p.tipo === 'ataque' ? p.tipoDanoArma : p.tipoDano)) || (p.tipo === 'ataque' && TIPOS_DANO[a.tipo]) || '', multiplicador: r.critico && a.gruposCritico ? a.mult : 1, gruposCritico: a.gruposCritico, adicional: r.critico ? a.criticoExtra : '', titulo: 'Dano' });
            let totalDano = 0;
            for (const parte of danos) {
              const tituloDano = `${parte.titulo} · ${nome}${parte.tipo ? ` (${parte.tipo})` : ''}`;
              const r2 = await rolarDanoUI({
                titulo: `${m.nome} · ${tituloDano}`, quem: autor, formula: parte.formula, partes: parte.partes,
                multiplicador: parte.multiplicador, gruposCritico: parte.gruposCritico, multiplicarExpressao: parte.multiplicarExpressao, adicional: parte.adicional,
                arma: 'macro', rotulo: parte.tipo ? `DANO DE ${parte.tipo.toUpperCase()}` : 'DANO',
              });
              if (!r2) continue;
              totalDano += r2.total;
              const separado = r2.partes && resultadoSeparado(r2);
              if (separado) { for (const [n, v, l] of separado) linhas.push([`${n} · ${nome}`, String(v).replace('.', ','), [n === 'Dano da arma' && parte.multiplicador > 1 && `crítico ×${parte.multiplicador}`, l.length > 1 && l.map(x => `${x.nome} ${x.valor}`).join(' · ')].filter(Boolean).join(' · ')]); if (danos.length < 2) linhas.push([`Dano total · ${nome}`, r2.total]); }
              else linhas.push([tituloDano, r2.total, [parte.multiplicador > 1 && `crítico ×${parte.multiplicador}`, r2.partes && textoOrigem(r2)].filter(Boolean).join(' · ')]);
            }
            if (danos.length > 1) linhas.push([`Dano total · ${nome}`, totalDano]);
          } else if (p.tipo === 'gasto') {
            if (!pagar(p.valor, p.rotulo || `Macro: ${m.nome || 'sem nome'}`)) { linhas.push([`Gastar ${p.valor} ${K}`, `sem ${K} suficiente`]); break; }
            linhas.push([p.rotulo || 'Gastar', `−${p.valor} ${K}`]);
          } else {
            if (!p.formula) { linhas.push(['Fórmula vazia', '—']); continue; }
            const r = await rolarDanoUI({ titulo: `${m.nome} · ${p.rotulo || p.formula}`, quem: autor, formula: p.formula, rotulo: (p.rotulo || 'Rolagem').toUpperCase() });
            if (r) linhas.push([p.rotulo || p.formula, r.total, '']);
          }
        }
        ctx.render();
        abrirModal(`Macro · ${m.nome}`, `<div class="macro-resultado">${linhas.map(([n, t, x]) => `<div class="def-linha"><span>${esc(n)}${x ? `<small class="apagado">${esc(x)}</small>` : ''}</span><b>${esc(String(t))}</b></div>`).join('')}</div>${avisos.filter(Boolean).map(x => `<p class="aviso-regra">${esc(x)}</p>`).join('')}${m.nota ? `<p class="apagado" style="margin-top:8px">${esc(m.nota)}</p>` : ''}`,
          '<button class="btn sangue" data-acao="fechar-modal">Fechar</button>');
      } catch (e) {
        console.error(e);
        ctx.avisar('Erro ao executar a macro: ' + e.message, true);
      } finally {
        estado.macroExecutando = false;
      }
    },
        'rol-formula': async () => { const v = (document.getElementById('rol-formula')?.value || '').trim(); if (!v) return ctx.avisar('Escreva uma fórmula, como 2d6+3.', true); await rolarDanoUI({ titulo: `Rolagem ${v}`, quem: quem(), formula: v, rotulo: 'ROLAGEM' }); },
        'rol-teste': async () => {
      const n = inteiro(document.getElementById('rol-teste-qtd')?.value, 0, 10, 1), bonus = inteiro(document.getElementById('rol-teste-bonus')?.value, -99, 99, 0), dt = document.getElementById('rol-teste-dt')?.value;
      if (dt) proxima.dt = String(inteiro(dt, 0, 99, 0));
      await rolarTesteUI({ titulo: `Teste ${n || 2}d20${n ? '' : ' (pior)'}`, quem: quem(), dados: n >= 1 ? { qtd: n, pior: false } : { qtd: 2, pior: true }, bonus });
      proxima.dt = '';
    },
        'rol-salvar': () => {
      const ficha = f(), nome = (document.getElementById('rol-salvar-nome')?.value || '').trim(), formula = (document.getElementById('rol-salvar-formula')?.value || '').replace(/\s+/g, '');
      try { rolar(formula); } catch (e) { return ctx.avisar(e.message, true); }
      if (!/d/i.test(formula)) return ctx.avisar('A fórmula precisa ter pelo menos um dado (ex.: 1d6).', true);
      if (ficha.rolagensSalvas.length >= 40) return ctx.avisar('Limite de 40 rolagens salvas.', true);
      ficha.rolagensSalvas.push({ uid: uid(), nome: nome || formula, formula }); salvar(); ctx.avisar('Rolagem salva.');
    },
        'rol-salva': el => { const r = f().rolagensSalvas[Number(el.dataset.i)]; if (r) rolarDanoUI({ titulo: r.nome, quem: quem(), formula: r.formula, rotulo: 'ROLAGEM' }); },
        'rol-remover': el => { const ficha = f(); ficha.rolagensSalvas.splice(Number(el.dataset.i), 1); salvar(); },
  };
}
