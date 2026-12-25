// monstruoso.js — as três trilhas Monstruoso (SaH p. 17–21; Arquivo Secreto #07 p. 80–87): regras e contas, sem tela.
// A etapa do dia liga os efeitos; "dormir" no interlúdio ou "Encerrar o dia" desliga. Quem soma na ficha é o derivar (regras.js).
import { PERICIA } from './catalogo.js?v=0.84.1';

export const MONSTRO = {
  monstruoso: { tipo: 'comb', etapa: 'etapa ritualística', artigo: 'a', acao: '' },
  'monstruoso-especialista': { tipo: 'esp', etapa: 'experimento', artigo: 'o', acao: 'Ação completa e 1 componente do elemento.' },
  'monstruoso-ocultista': { tipo: 'ocu', etapa: 'escarificação', artigo: 'a', acao: 'Ação completa e 1 componente do elemento.' },
};
export const ATR_DO_ELEMENTO = { sangue: 'for', morte: 'vig', conhecimento: 'int', energia: 'agi' };
// Ser Testado: o atributo que pode ser sacrificado e o verbo do livro
export const SACRIFICIO = { sangue: ['int', 'devorar', 'devorado'], morte: ['for', 'necrosar', 'necrosado'], conhecimento: ['agi', 'inexistir', 'inexistido'], energia: ['vig', 'queimar', 'queimado'] };
const NOME_ATR = { for: 'Força', agi: 'Agilidade', int: 'Intelecto', pre: 'Presença', vig: 'Vigor' };
const NOME_EL = { sangue: 'Sangue', morte: 'Morte', conhecimento: 'Conhecimento', energia: 'Energia' };
export const IMUNE = 999; // RD que vale como imunidade

const int = (v, max) => Math.min(max, Math.max(0, Math.round(Number(v)) || 0));
const ids = (l, max) => [...new Set(Array.isArray(l) ? l : [])].filter(id => Object.hasOwn(PERICIA, id)).slice(0, max);
export const normalizarMonstro = m => ({ feito: !!m?.feito, sacrificio: int(m?.sacrificio, 9), pericias: ids(m?.pericias, 3), perdidas: ids(m?.perdidas, 30),
  foraDaPele: (Array.isArray(m?.foraDaPele) ? m.foraDaPele : []).filter(x => typeof x === 'string').map(x => x.slice(0, 60)).slice(0, 200),
  item: String(m?.item ?? '').slice(0, 80), testesFome: int(m?.testesFome, 99), falhasFome: int(m?.falhasFome, 4) });
// Acaba o dia: os efeitos saem, os pontos sacrificados e as perícias esquecidas voltam
export function novoDiaMonstro(f) { if (f.monstruoso) Object.assign(f.monstruoso, { feito: false, sacrificio: 0, perdidas: [] }); }

// O que vale agora. liberada(nível): a trilha já deu a habilidade? Pela Versatilidade vem só a primeira. null = não é Monstruoso
export function monstroDaFicha(f, liberada, elemento) {
  const propria = Object.hasOwn(MONSTRO, f.trilha), id = propria ? f.trilha : Object.hasOwn(MONSTRO, f.escolhas?.versatilidade || '') ? f.escolhas.versatilidade : '';
  const tem = n => (propria ? liberada(n) : n === 2);
  if (!id || !tem(2)) return null;
  const e = normalizarMonstro(f.monstruoso), { tipo } = MONSTRO[id], el = elemento || '', fixo = tipo === 'comb' && tem(20);
  const ativo = !!el && (e.feito || fixo), m = { id, ...MONSTRO[id], el, atributo: ATR_DO_ELEMENTO[el] || '', tem, feito: e.feito, fixo, ativo, estado: e, atr: {}, bonusAtributo: {}, extraAtributo: {}, graus: {}, perdidas: [], armas: [], turnosMorrendo: 0, manobra: 0, sacrificio: 0 };
  const mais = (a, n) => { m.atr[a] = (m.atr[a] || 0) + n; };
  if (tem(13)) mais('pre', -1); // permanente, com ou sem a etapa do dia
  if (tem(20) && tipo !== 'comb') mais('pre', -1);
  if (!ativo) return m;
  if (tipo === 'comb') {
    if (tem(8)) { m.atrPE = m.atributo; m.peOpcional = true; if (el === 'conhecimento') mais('int', 1); if (el === 'morte') m.turnosMorrendo = 1; }
    if (tem(13) && el === 'sangue') m.armas.push({ uid: 'mordida', nome: 'Mordida', dano: '1d8', tipo: 'P' });
    if (tem(13) && el === 'conhecimento') m.perdidas = e.perdidas;
    if (tem(20)) { mais(m.atributo, 1); mais({ sangue: 'int', morte: 'pre', conhecimento: 'for', energia: 'for' }[el], -1); }
    return m;
  }
  m.atrPE = m.atributo;
  if (tipo === 'ocu') { m.atrDT = m.atributo; mais(m.atributo, 1); if (tem(20)) mais(m.atributo, 1); return m; }
  if (tem(13)) mais(m.atributo, 1);
  if (tem(20)) mais(m.atributo, 1);
  m.somaNoTeste = m.atributo;
  if (el === 'sangue') m.manobra = tem(20) ? 5 : 2;
  if (el === 'conhecimento') for (const p of e.pericias.slice(0, tem(20) ? 3 : 2)) m.graus[p] = tem(20) ? 3 : 1;
  if (!tem(8)) return m;
  const [queima] = SACRIFICIO[el]; m.sacrificio = Math.min(e.sacrificio, f.atributos[queima] || 0); // só pontos próprios
  if (m.sacrificio) mais(queima, -m.sacrificio);
  const n = 1 + m.sacrificio;
  if (el === 'conhecimento') m.extraAtributo.int = `${n}d6`;
  if (el === 'energia') m.extraAtaque = `${n}d6`;
  if (el === 'morte') { m.turnosMorrendo = n; m.pvTempCena = `${2 * n}d8`; }
  if (el === 'sangue') { m.danoAtaque = `${n}d${tem(13) ? 8 : 6}`; if (tem(13)) { m.extraCorpo = '1d8'; m.armas.push({ uid: 'braco-sangue', nome: 'Braço de Sangue (desarmado)', dano: '1d3', tipo: 'I' }); } }
  return m;
}

// Os efeitos que entram como passivos, com o nome da habilidade. at: atributos já com tudo somado
export function efeitosDoMonstro(m, at) {
  if (!m?.ativo) return [];
  const { el, tem } = m, l = [], por = (fonte, ef) => l.push({ fonte, ...ef });
  if (m.tipo === 'comb') {
    const rd = tem(20) ? 20 : tem(13) ? 15 : tem(8) ? 10 : 5, d = tem(8) ? -2 : -1;
    por('Ser Amaldiçoado', {
      sangue: { rdElemento: { B: rd, sangue: rd }, dadosPericia: { ciencias: d, intuicao: d } },
      morte: { rdElemento: { P: rd, morte: tem(20) ? IMUNE : rd }, dadosPericia: { diplomacia: d, enganacao: d }, pv: at.for },
      conhecimento: { rdElemento: { B: rd, conhecimento: rd }, dadosPericia: { atletismo: d, acrobacia: d }, defesa: at.int },
      energia: { rdElemento: { C: rd, F: rd, energia: rd }, dadosPericia: { investigacao: d, percepcao: d }, bloqueio: at.agi },
    }[el]);
    if (tem(8) && el === 'morte') por('Ser Macabro', { dadosPericia: { intimidacao: 1 } });
  }
  if (m.tipo === 'esp') {
    if (el === 'sangue') por('Ser Experimentado', { pericia: { furtividade: tem(20) ? -5 : -2 } });
    if (el === 'energia') por('Ser Experimentado', { desl: tem(20) ? 12 : 6 });
    if (tem(8) && el === 'energia') por('Ser Testado', { defesa: 2 * (1 + m.sacrificio) });
    if (tem(8) && el === 'sangue') por('Ser Testado', { rd: 2 * (1 + m.sacrificio) });
  }
  return l;
}
// Ritual marcado na pele, do elemento da trilha. Em Ser Mutilado, um ritual de Medo de 4º círculo conta como do elemento
export const naPele = (f, m, r) => m?.tipo === 'ocu' && m.ativo && m.tem(8) && !m.estado.foraDaPele.includes(r.uid)
  && ((r.elementos?.length ? r.elementos : [r.elemento]).map(x => String(x).toLowerCase()).includes(m.el) || (m.tem(20) && f.rituais.find(x => x.circulo === 4 && /medo/i.test(x.elemento))?.uid === r.uid));

// O que a etapa do dia recupera
export function recuperaNaEtapa(m) {
  const n = m.tem(20) ? 4 : m.tem(13) ? 3 : m.tem(8) ? 2 : 1;
  return m.tipo === 'esp' ? { recurso: 'pv', formula: `${n}d8+${n}` } : m.tipo === 'ocu' ? { recurso: 'pe', formula: `1d${[4, 6, 8, 12][n - 1]}` } : null;
}

// Efeitos de cada habilidade para a janela, já com os números de agora. O texto do livro vai inteiro logo abaixo.
export function linhasDoMonstro(m, at) {
  const { tipo, el, tem } = m, atr = NOME_ATR[m.atributo], n = 1 + m.sacrificio;
  if (!el) return {};
  if (tipo === 'comb') {
    const rd = tem(20) ? 20 : tem(13) ? 15 : tem(8) ? 10 : 5, dados = tem(8) ? '−2d20' : '−1d20';
    return {
      2: { sangue: [`Resistência a balístico e Sangue ${rd}`, 'Faro', `Contra-ataque que acerta: +${at.vig} no dano (Vigor)`, `${dados} em Ciências e Intuição`],
        morte: [`Resistência a perfuração ${rd}${tem(20) ? ' e imunidade a Morte' : ` e Morte ${rd}`}`, 'Imune a fadiga', `+${at.for} PV (Força)`, `${dados} em Diplomacia e Enganação`],
        conhecimento: [`Resistência a balístico e Conhecimento ${rd}`, 'Visão no escuro', `+${at.int} na Defesa (Intelecto)`, `${dados} em Atletismo e Acrobacia`],
        energia: [`Resistência a corte, eletricidade, fogo${tem(13) ? ', químico' : ''} e Energia ${rd}`, `+${at.agi} na RD do bloqueio (Agilidade)`, `${dados} em Investigação e Percepção`] }[el],
      8: { sangue: ['PE pela Força, se for maior que a Presença'], morte: ['+1d20 em Intimidação', 'PE pelo Vigor, se for maior que a Presença', 'Só morre no 4º turno morrendo na cena', 'Não precisa comer nem beber, mas sente a fome da trilha'],
        conhecimento: ['+1 de Intelecto', 'PE e Enganação pelo Intelecto, se for maior que a Presença'], energia: ['PE pela Agilidade, se for maior que a Presença'] }[el],
      13: ['−1 de Presença (permanente)', ...{ sangue: ['50% de chance de ignorar o dano a mais de crítico ou ataque furtivo', 'Mordida 1d8 na aba Combate'], morte: ['Pode voltar sozinho quando está morrendo'], conhecimento: ['Troca uma perícia treinada por dados de bônus'], energia: ['A resistência vale também para dano químico', 'Recupera PE de fontes elétricas'] }[el]],
      20: ['Os efeitos ficam permanentes (a etapa ainda evita a fome e a sede)', 'Conta como criatura paranormal', ...{ sangue: ['+1 de Força, −1 de Intelecto', 'A mordida que causa dano recupera 5 PV (10 no crítico)', 'Aprende Forma Monstruosa'],
        morte: ['+1 de Vigor, −1 de Presença', 'Volta à vida no dia seguinte, menos se cair a 0 PV por fogo ou Energia', 'Aprende Fim Inevitável'], conhecimento: ['+1 de Intelecto, −1 de Força', 'Percepção às Cegas', 'Aprende um ritual de Conhecimento de 4º círculo'],
        energia: ['+1 de Agilidade, −1 de Força', 'Paira a 1,5 m do chão, com deslocamento 12 m, e ignora terreno difícil e dano de queda', 'Imune a paralisia de origem física', 'Não aproveita itens vestidos', 'Aprende Deflagração de Energia'] }[el]],
    };
  }
  if (tipo === 'esp') return {
    2: [`PE por ${atr}, no lugar da Presença`, `+${at[m.atributo]} nos testes de ${atr}`, ...{ sangue: [tem(20) ? 'Tamanho Enorme: +5 em manobras, −5 em Furtividade' : 'Tamanho Grande: +2 em manobras, −2 em Furtividade'], morte: [`${tem(20) ? '4d6' : '2d6'} PV temporários ao fazer o experimento`, `${tem(20) ? 'Duas ações padrão a mais' : 'Uma ação padrão a mais'} por cena`],
      conhecimento: [tem(20) ? 'Expert em três perícias escolhidas' : 'Treinado em duas perícias escolhidas'], energia: [`Saca ${tem(20) ? 'até três itens' : 'um item'} por rodada como ação livre`, `+${tem(20) ? 12 : 6} m de deslocamento`] }[el]],
    8: { sangue: [`+${n}d${tem(13) ? 8 : 6} de dano de Sangue nos ataques`, `RD ${2 * n}`], morte: [`${n} turno(s) a mais morrendo`, `${2 * n}d8 PV temporários no início de cada cena`], conhecimento: [`+${n}d6 nos testes de Intelecto`], energia: [`+${n}d6 nos testes de ataque`, `+${2 * n} na Defesa`] }[el],
    13: ['−1 de Presença (permanente)', `+1 de ${atr}`, ...{ sangue: ['+1d8 nos testes de ataque corpo a corpo', 'Ataque desarmado extra com o braço'], morte: ['O braço envelhece itens ou vê o passado deles'], conhecimento: ['O braço detecta ameaças ou mergulha na mente de alguém'], energia: ['O braço atravessa a matéria e pode ter um item acoplado'] }[el]],
    20: ['−1 de Presença (permanente)', `+1 de ${atr}`, `Aprende ${{ sangue: 'Vínculo de Sangue', morte: 'Distorção Temporal', conhecimento: 'Controle Mental', energia: 'Teletransporte' }[el]}`],
  };
  return {
    2: [`PE e DT dos rituais por ${atr}, no lugar da Presença`, `+1 de ${atr}`],
    8: [`Tatuagem Ritualística em todos os rituais de ${NOME_EL[el]} marcados: −1 PE`, `+5 nos testes de concentração com rituais de ${NOME_EL[el]} marcados`],
    13: ['−1 de Presença (permanente)', `+2 na DT dos rituais de ${NOME_EL[el]} marcados`, ...(el === 'morte' ? ['Aprende Cicatrização, ou paga 1 PE a menos se já conhecia', 'Ao conjurar outro ritual de Morte, pode conjurar Cicatrização como ação de movimento'] : [])],
    20: ['−1 de Presença (permanente)', `+1 de ${atr}`, 'Rituais marcados sem fala, gestos nem componentes', `Aprende um ritual de ${NOME_EL[el]} e um de Medo, de 4º círculo. O de Medo conta como de ${NOME_EL[el]}`],
  };
}

// Botões da janela. custo em PE; ate: gasta de 1 até o atributo; cena: usos por cena; ef/dura: efeito que fica ligado
const PODERES = {
  comb: {
    sangue: { 2: [{ id: 'contra', nome: 'Contra-ataque acertou', texto: 'Soma o Vigor no próximo dano. Sai no teste seguinte.', ef: { dano: 'vig' }, dura: 'proxima' }],
      8: [{ id: 'devorar', nome: 'Recuperar PV', texto: 'Movimento: 1d8 PV por PE, até a sua Força.', ate: 'for', recupera: 'pv', dado: 8 }],
      13: [{ id: 'mordida', nome: 'Mordida extra', texto: 'Uma vez por rodada, ao agredir com outra arma.', custo: 1, arma: 'mordida' }, { id: 'ignorar', nome: 'Ignorar o dano a mais?', texto: 'Crítico ou ataque furtivo contra você: 50% de chance.', sorte: 50 }],
      20: [{ id: 'saciar', nome: 'Mordida causou dano', texto: '+5 PV.', recupera: 'pv', formula: '5' }, { id: 'saciar-critico', nome: 'Mordida crítica', texto: '+10 PV.', recupera: 'pv', formula: '10' }, { id: 'instinto', nome: 'Sofri dano', texto: 'Vontade DT 10 + o dano. Se falhar, a próxima ação padrão é conjurar Forma Monstruosa.', instinto: true }] },
    morte: { 13: [{ id: 'voltar', nome: 'Voltar de morrendo', texto: 'No início do seu turno: Vigor DT 15 para acordar com 1 PV.', voltar: true }, { id: 'colheita', nome: 'Crítico ou inimigo a 0 PV', texto: 'Recupera 2 PE.', recupera: 'pe', formula: '2' }] },
    conhecimento: { 13: [{ id: 'esquecer', nome: 'Deixar de ser treinado', texto: 'Troca uma perícia por dados de bônus iguais ao Intelecto, até o fim da cena.', esquecer: true }, { id: 'lembrar', nome: 'Usar 1 dado de bônus', texto: '+1d20 no próximo teste.', dadoGuardado: true, ef: { dadosTodas: 1 }, dura: 'proxima' }] },
    energia: { 8: [{ id: 'descarga', nome: 'Descarga no golpe', texto: 'Acertou corpo a corpo: +1d6 de Energia por PE, até a sua Agilidade.', ate: 'agi', dano: 6 }],
      13: [['1d4', 'Aparelho portátil'], ['2d4', 'Moto ou carro elétrico'], ['4d4', 'Fonte do tamanho de uma casa']].map(([formula, nome]) => ({ id: `fonte-${formula}`, nome, texto: `Movimento e tocar a fonte: ${formula} PE. A fonte queima.`, recupera: 'pe', formula })) },
  },
  esp: {
    sangue: { 13: [{ id: 'braco', nome: 'Ataque com o braço', texto: 'Uma vez por rodada, ao atacar com outra arma.', custo: 1, arma: 'braco-sangue' }] },
    morte: { 2: [{ id: 'acao', nome: 'Ação padrão a mais', texto: 'Marque quando usar.', cena: m => (m.tem(20) ? 2 : 1) }], 8: [{ id: 'inicio-cena', nome: 'Começou a cena', texto: 'Rola os PV temporários da cena.', cena: () => 1, temporarios: true }],
      13: [{ id: 'envelhecer', nome: 'Envelhecer item', texto: 'Primeiro toque: 50 de dano de Morte no item.', custo: 3 }, { id: 'passado', nome: 'Ver o passado do item', texto: 'Primeiro toque: visão da última pessoa que o usou, por 1 minuto.', custo: 3 }] },
    conhecimento: { 13: [{ id: 'detectar', nome: 'Tocar a própria cabeça', texto: 'Ação completa: Detecção de Ameaças (discente) até o fim da cena.', custo: 3, ef: {}, dura: 'cena' }, { id: 'mergulho', nome: 'Tocar a cabeça de outro ser', texto: 'Ação completa: Mergulho Mental por 3 rodadas, sem teste de resistência.', custo: 3 }] },
    energia: { 13: [{ id: 'corporeidade', nome: 'Manipular a corporeidade', texto: 'Movimento: até o fim da cena, o braço atravessa superfícies.', custo: 2, ef: {}, dura: 'cena' }, { id: 'criativo', nome: 'Usei o braço no teste', texto: '+5 no próximo teste, se o mestre aceitar.', precisa: 'corporeidade', ef: { todasPericias: 5 }, dura: 'proxima' }] },
  },
  ocu: {
    sangue: { 13: [{ id: 'servir', nome: 'Servir o sangue', texto: 'Ao conjurar ritual de Sangue, com um movimento: você perde 2d8+2 PV e um aliado adjacente recebe +1d20 em testes de Agilidade, Força e Vigor na cena.', perdePv: '2d8+2' }] },
    morte: {},
    conhecimento: { 13: [{ id: 'revelar', nome: 'Revelações do alvo', texto: 'Ao conjurar ritual de Conhecimento, com um movimento: 5 perguntas de sim ou não.', custo: 2 }, { id: 'oculto', nome: 'Ver o que está oculto', texto: 'Se o alvo do ritual for você: até o fim da cena.', custo: 2, ef: {}, dura: 'cena' }] },
    energia: { 13: [{ id: 'salto', nome: 'Saltar 3 m', texto: 'Ao conjurar ritual de Energia, com um movimento: teletransporte e Defesa igual aos PE do ritual, por 1 rodada.', custo: 3, salto: true, dura: 'rodada' }] },
  },
};
const QUANDO_REACAO = { conhecimento: 'condição mental ou de medo', energia: 'condição de paralisia ou de sentidos', sangue: 'machucado ou com condição de fadiga', morte: 'morrendo ou com condição de sentidos' };
export function poderesDoMonstro(m, nivel) {
  if (!m.el || !m.tem(nivel)) return [];
  const l = PODERES[m.tipo][m.el][nivel] || [];
  return m.tipo === 'ocu' && nivel === 8 ? [{ id: 'reacao', nome: 'Conjurar como reação', texto: `Um ritual marcado, quando estiver: ${QUANDO_REACAO[m.el]}.`, cena: () => 1 }, ...l] : l;
}
