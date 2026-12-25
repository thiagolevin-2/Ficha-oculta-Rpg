// trilhas.js — o que o painel de cada trilha guarda na ficha (reservas, escolhas e usos da missão) e os gastos das habilidades, sem tela.
import { AMALDICOADOS } from './amaldicoados.js?v=0.84.1';
import { MODIFICACAO, RITUAIS, TRILHA } from './catalogo.js?v=0.84.1';

const int = (v, max) => Math.min(max, Math.max(0, Math.round(Number(v)) || 0)), txt = (v, n) => String(v ?? '').slice(0, n), lista = (l, n) => (Array.isArray(l) ? l : []).slice(0, n);
const maldicao = id => typeof id === 'string' && ((Object.hasOwn(MODIFICACAO, id) && !!MODIFICACAO[id].maldicao) || Object.hasOwn(AMALDICOADOS, id));
// ppGastos: pontos de possessão gastos · sanPresa: Sanidade do Multifacetado · emprestadas: maldições reproduzidas, que saem no fim da missão · falhos: itens que não dá para estudar de novo
// daMissao: habilidades de uma vez por missão já usadas · rituais: aprendidos de itens (não contam no limite) · saber: usos do Presente do Saber na missão
export const normalizarPainel = p => ({ ppGastos: int(p?.ppGastos, 99), ppTurno: int(p?.ppTurno, 1e9), ppNoTurno: int(p?.ppNoTurno, 99), sanPresa: int(p?.sanPresa, 999), alvo: txt(p?.alvo, 80), pistas: int(p?.pistas, 20), presa: txt(p?.presa, 80),
  memorizadas: [...new Set(lista(p?.memorizadas, 40))].filter(maldicao), emprestadas: lista(p?.emprestadas, 40).filter(x => maldicao(x?.mod)).map(x => ({ uid: txt(x.uid, 60), mod: x.mod })),
  falhos: lista(p?.falhos, 60).map(x => txt(x, 60)), usadas: [...new Set(lista(p?.usadas, 40))].filter(id => Object.hasOwn(TRILHA, id)), rituais: [...new Set(lista(p?.rituais, 40))].filter(id => RITUAIS.some(r => r.id === id)), saber: int(p?.saber, 99), selosLivres: int(p?.selosLivres, 9), daMissao: lista(p?.daMissao, 20).map(x => txt(x, 60)) });
// Acaba a missão: volta a Sanidade presa, saem as maldições reproduzidas, e os usos recomeçam. A presa e as maldições memorizadas ficam.
export function novaMissao(f) {
  const p = f.painel; if (!p) return;
  for (const { uid, mod } of p.emprestadas) {
    const x = [...f.armas, ...f.protecoes, ...f.itens].find(y => y.uid === uid), k = x?.maldicoes ? x.maldicoes.indexOf(mod) : -1; if (!x) continue;
    if (k >= 0) { x.maldicoes.splice(k, 1); x.elementosMaldicoes?.splice(k, 1); } else x.mods = (x.mods || []).filter(m => m !== mod);
  }
  Object.assign(p, { sanPresa: 0, alvo: '', pistas: 0, emprestadas: [], usadas: [], daMissao: [], saber: 0 });
  f.efeitos = f.efeitos.filter(e => e.uid !== 'trilha-alvo');
}
// Começa um interlúdio: sai o que valia "até o próximo interlúdio"
export function novoInterludio(f) {
  f.interludio.acoes = []; f.efeitos = f.efeitos.filter(e => e.dura !== 'interludio'); f.poderes = f.poderes.filter(p => p.ate !== 'interludio');
  if (f.painel) f.painel.selosLivres = 0;
}
export const ACOES_DA_TRILHA = { ensaiar: 'Ensaiar combate', estudar: 'Estudar fraquezas', maldicao: 'Trabalhar com maldições', selos: 'Fazer selos', reprogramar: 'Reprogramação Mental' };
// Presente da Obsessão (SaH p. 28): o bônus de treinamento vira +35 nas perícias de Força e Vigor e em Intimidação, e −10 nas outras de Presença
export const presenteDaObsessao = (pericias, graus) => Object.fromEntries(pericias.filter(p => ['for', 'vig', 'pre'].includes(p.atr)).map(p => [p.id, (p.atr !== 'pre' || p.id === 'intimidacao' ? 35 : -10) - graus[p.grau].bonus]));
// Explosivos com dano fácil de rolar: [dados, atributo da DT]
export const EXPLOSIVOS = { 'Granada de fragmentação': [['8d6'], 'agi'], 'Mina antipessoal': [['12d6'], 'int'], Dinamite: [['4d6', '4d6'], 'agi'], 'Explosivo plástico': [['16d6'], 'int'], 'Granada incendiária': [['6d6'], 'agi'], 'Granada Ctrl+C Ctrl+V': [['8d6'], 'agi'], 'Granada de Gás Lacrimogêneo': [['4d6'], 'agi'], 'Galão vermelho': [['12d6'], ''] };
export const dobrarDados = f => f.replace(/(\d+)d/g, (_, n) => `${n * 2}d`);

// O que cada habilidade gasta e rola, para a janela da trilha. c = { d, at, n(trilha) = quantas habilidades dela você tem }
// quantos: pergunta e multiplica o custo · sobe: custo a mais por uso na cena · cena / rodada / missao: uma vez · formula + cura: rola e recupera PV (em você ou no aliado)
// metade: pergunta o dano e sofre só a metade · peTemp: PE temporários · pv1: fica com 1 PV · san1: troca 10 PV por 1 de Sanidade
export const GASTOS = {
  'Inspirar Confiança': [{ custo: 2, texto: 'Reação: um aliado rola de novo um teste recém-realizado.' }],
  'Estrategista': [{ custo: 1, quantos: 'Quantos aliados você vai direcionar?', max: c => c.at.int, texto: 'Ação padrão: cada aliado ganha uma ação de movimento no próximo turno dele.' }],
  'Brecha na Guarda': [{ custo: 2, rodada: true, texto: 'Reação: você ou um aliado faz um ataque adicional contra o inimigo que acabou de sofrer dano.' }],
  'Oficial Comandante': [{ custo: 5, texto: 'Ação padrão: cada aliado que você possa ver recebe uma ação padrão a mais no próximo turno.' }],
  'Revidar': [{ custo: 2, texto: 'Reação, ao bloquear: um ataque corpo a corpo contra quem atacou.' }],
  'Força Opressora': [{ nome: 'Manobra depois do acerto', custo: 1, texto: 'Derrubar ou empurrar como ação livre. Empurrar: +5 a cada 10 pontos de dano causado.' }, { nome: 'Atacar o alvo derrubado', custo: 1, texto: 'Um ataque adicional contra o alvo caído.' }],
  'Ataque Extra': [{ custo: 2, rodada: true, texto: 'Um ataque a mais.' }],
  'Surto de Adrenalina': [{ custo: 5, rodada: true, texto: 'Uma ação padrão ou de movimento a mais.' }],
  'Cai Dentro': [{ custo: 1, texto: 'Reação: o oponente faz Vontade (DT Vig) ou ataca você no lugar do aliado.', dt: 'vig' }],
  'Duro de Matar': [{ custo: 2, metade: true, texto: 'Reação: o dano cai à metade.' }],
  'Abraçar a Dor': [{ custo: 2, metade: true, texto: 'Reação: o dano não paranormal cai à metade.' }],
  'Disparo Impactante': [{ custo: 2, texto: 'Em vez de causar dano: derrubar, desarmar, empurrar ou quebrar.' }],
  'Paramédico': c => Array.from({ length: Math.max(1, c.n('medico')) }, (_, i) => ({ nome: `Curar ${i + 2}d10 PV`, custo: 2 + i, formula: `${i + 2}d10`, cura: true, texto: 'Ação padrão, em você ou em um aliado adjacente.' })),
  'Equipe de Trauma': [{ custo: 2, resgate: true, texto: 'Ação padrão: remove uma condição negativa (exceto morrendo) de um aliado adjacente.' }],
  'Reanimação': [{ custo: 10, cena: true, texto: 'Ação completa: traz de volta quem morreu nesta cena (exceto por dano massivo).' }],
  'Discurso Motivador': c => (c.n('negociador') >= 3 ? [{ nome: 'Discurso com +2d20', custo: 8, texto: 'Você e os aliados em alcance curto, até o fim da cena.', ef: { dadosTodas: 2 }, dura: 'cena' }] : []),
  'Eu Conheço um Cara': [{ custo: 0, missao: true, texto: 'Uma vez por missão: peça um favor à sua rede de contatos.' }],
  'Truque de Mestre': [{ custo: 5, texto: 'Simule uma habilidade que viu um aliado usar nesta cena. Pague também o custo dela.' }],
  'Remendão': [{ custo: 1, texto: 'Ação completa: tira a condição quebrado de um equipamento adjacente até o fim da cena.' }],
  'Leitor Contumaz': [{ nome: 'Dado de leitura', custo: 0, formula: '1d8', texto: 'O bônus da ação Ler, em qualquer perícia.' }, { nome: 'Dado de leitura aumentado', custo: 2, formula: '2d8', texto: 'O mesmo bônus, com +1 dado.' }],
  'Rato de Biblioteca': [{ custo: 0, cena: true, texto: 'Num lugar com muitos livros: receba o benefício de Ler ou de Revisar caso.' }],
  'Determinação Inquestionável': [{ custo: 5, cena: true, texto: 'Ação padrão: tira uma condição de medo, mental ou de paralisia de você (toque nela em Condições e efeitos).' }],
  'Só Mais um Passo': [{ custo: 5, rodada: true, pv1: true, texto: 'Quando o dano levaria você a 0 PV: fica com 1 PV. Não vale contra dano massivo.' }],
  'Anular Ritual': [{ custo: 1, quantos: 'Quantos pontos o conjurador pagou pelo ritual?', max: () => 99, texto: 'Pague o mesmo custo do ritual e vença um teste oposto de Ocultismo.' }],
  'Absorver Agonia': [{ custo: 0, peTemp: 'Qual o círculo do ritual que levou o inimigo a 0 PV?', max: () => 4, texto: 'Recebe pontos temporários iguais ao círculo do ritual.' }],
  'Parareligiosidade': [{ custo: 2, texto: 'Ao conjurar: soma ao ritual o efeito de um catalisador ritualístico à sua escolha.' }],
  'Chagas da Resistência': [{ custo: 0, san1: true, texto: 'Quando a Sanidade chega a 0: gaste 10 PV e fique com 1.' }],
  'O Sorriso': [{ nome: 'Acalmar a si mesmo', custo: 0, cena: true, texto: 'Uma vez por cena, com um teste de Diplomacia.' }],
  'Método Investigativo': [{ custo: 2, sobe: 2, texto: 'O evento de investigação vira “sem evento”. Custa +2 a cada novo uso na cena.' }],
  'Terapia': [{ custo: 2, rodada: true, texto: 'O teste de Profissão (psicólogo) substitui a resistência falha contra dano mental.' }],
  'A Sanidade Está Lá Fora': [{ custo: 5, texto: 'Ação de movimento: remove todas as condições de medo ou mentais de uma pessoa adjacente, ou suas.' }],
  'Proteger Reféns': [{ nome: 'Virar o alvo', custo: 2, texto: 'Reação: você recebe o efeito negativo no lugar de um ser a até 3 m.' }, { nome: 'Sofrer só a metade', custo: 2, metade: true, texto: 'O dano recebido no lugar do ser cai à metade.' }],
  'Frase de Efeito': [{ nome: 'No crítico de um aliado', custo: 2, texto: 'O multiplicador do ataque dele vira a sua Presença, ou aumenta em +1 se ela não for maior. No seu crítico, marque na janela do dano.' }],
};
