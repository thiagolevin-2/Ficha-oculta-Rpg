import { ELEMENTOS, RITUAIS_DE_ARMA, RITUAIS_EM_SI } from './catalogo.js?v=0.85';
// ═══════════ dados ═══════════
// dados.js — rola dados. Base: dados.js do Tabuleiro do Arcana (sorteio justo com crypto)
// + o TESTE do Ordem Paranormal: rola N d20 e fica com o MELHOR (ou o PIOR, se o atributo for 0).

export function d(lados) {
  // sorteio sem viés: descarta valores que deixariam alguns lados mais prováveis
  const limite = Math.floor(0x100000000 / lados) * lados;
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n); while (n[0] >= limite);
  return (n[0] % lados) + 1;
}

// "2d6+3" -> [{ sinal: 1, n: 2, lados: 6 }, { sinal: 1, valor: 3 }]
export function analisar(texto) {
  const limpo = String(texto || '').toLowerCase().replace(/\s+/g, '').replace(/−/g, '-');
  if (!limpo || limpo.length > 80 || !/^[-+]?(\d*d\d+|\d+)([-+](\d*d\d+|\d+))*$/.test(limpo)) throw new Error(`Não entendi "${texto}". Use algo como 2d6+3.`);
  const termos = [];
  for (const m of limpo.matchAll(/([-+]?)(\d*)d(\d+)|([-+]?)(\d+)/g)) {
    if (m[3]) {
      const n = Number(m[2] || 1), lados = Number(m[3]);
      if (n < 1 || n > 100 || lados < 1 || lados > 1000) throw new Error('Use de 1 a 100 dados, com até 1000 lados.');
      termos.push({ sinal: m[1] === '-' ? -1 : 1, n, lados });
    } else termos.push({ sinal: m[4] === '-' ? -1 : 1, valor: Number(m[5]) });
  }
  return termos;
}

// Rola uma expressão de dano/efeito. Crítico no Ordem: MULTIPLICA os dados da arma (x2, x3…); bônus fixos não.
// Multiplica os grupos da arma marcados no cálculo, inclusive Lancinante. Devolve { expr, total, detalhe, dados }.
// A macro pode aplicar o multiplicador a todos os termos de uma parcela de dano extra.
// Dano médio (sem rolar): cada dado vale a média (lados + 1) / 2; o total é arredondado para baixo.
// Segue as mesmas regras de crítico de rolar(): multiplica só os grupos de dados da arma, ou a expressão inteira.
export function media(expr, { multiplicador = 1, gruposCritico = 1, multiplicarExpressao = false } = {}) {
  let total = 0, grupo = 0; const pedacos = [];
  for (const t of analisar(expr)) {
    if (t.valor != null) { const v = multiplicarExpressao ? t.valor * multiplicador : t.valor; total += t.sinal * v; pedacos.push((t.sinal < 0 ? '− ' : '+ ') + v); continue; }
    const n = (grupo++ < gruposCritico || multiplicarExpressao) ? t.n * multiplicador : t.n;
    const m = n * (t.lados + 1) / 2; total += t.sinal * m; pedacos.push((t.sinal < 0 ? '− ' : '+ ') + `${n}d${t.lados}≈${m}`);
  }
  return { expr: String(expr).replace(/\s+/g, ''), total: Math.floor(total), detalhe: pedacos.join(' ').replace(/^\+ /, '') + ' (média)', dados: [] };
}

// Mesa presencial: os dados que a pessoa precisa rolar, já com o crítico, juntos por tipo. [{ sinal, n, lados }] e a soma fixa
export function separar(expr, { multiplicador = 1, gruposCritico = 1, multiplicarExpressao = false } = {}) {
  const dados = []; let fixo = 0, grupo = 0;
  for (const t of analisar(expr)) {
    if (t.valor != null) { fixo += t.sinal * t.valor * (multiplicarExpressao ? multiplicador : 1); continue; }
    const n = grupo++ < gruposCritico || multiplicarExpressao ? t.n * multiplicador : t.n, igual = dados.find(x => x.lados === t.lados && x.sinal === t.sinal);
    if (igual) igual.n += n; else dados.push({ sinal: t.sinal, n, lados: t.lados });
  }
  return { dados, fixo };
}

// De onde veio cada parte do dano, com o que saiu nos dados. partes: [{ nome, f, daArma }] na ordem da fórmula; as "daArma" dividem o primeiro grupo.
// As linhas { nome, conta, valor } somam o total (na média, antes de arredondar). Dado físico: só se sabe a soma de cada tipo de dado, então a linha junta os nomes.
export function origemDoDano({ partes = [], grupos = [], multiplicador = 1, gruposCritico = 1, media: porMedia, fisico }) {
  const linhas = [], juntas = new Map(); let grupo = -1, pos = 0;
  for (const { nome, f, daArma } of partes) {
    const conta = []; let valor = 0;
    for (const t of analisar(f)) {
      if (t.valor != null) { valor += t.sinal * t.valor; continue; }
      if (!daArma || grupo < 0) { grupo++; pos = 0; }
      const vezes = grupo < gruposCritico ? multiplicador : 1, n = t.n * vezes, dados = `${t.sinal < 0 ? '−' : ''}${n}d${t.lados}`, critico = vezes > 1 ? ` · crítico ×${vezes}` : '';
      if (fisico) { const g = grupos.find(x => x.lados === t.lados && (x.sinal || 1) === t.sinal); juntas.set(g, [...(juntas.get(g) || []), `${nome} ${dados}`]); continue; }
      if (porMedia) { valor += t.sinal * n * (t.lados + 1) / 2; conta.push(dados + critico); continue; }
      const v = grupos[grupo].valores.slice(pos, pos += n); valor += t.sinal * v.reduce((a, b) => a + b, 0); conta.push(`${dados} [${v.join(', ')}]${critico}`);
    }
    if (conta.length || valor) linhas.push({ nome, conta: conta.join(' '), valor });
  }
  return [...[...juntas].map(([g, nomes]) => ({ nome: nomes.join(' + '), conta: 'soma dos dados', valor: (g.sinal || 1) * g.valores[0] })), ...linhas];
}

// O dano que vem do ritual Amaldiçoar Arma, separado do dano da arma. As partes do ritual começam com o nome dele
export const ehDoRitual = x => x.nome.startsWith('Amaldiçoar Arma');
// [[nome, fórmula]] da arma e do ritual; null quando não há o que separar
export function danoSeparado({ nome, partes }) {
  const juntar = l => { const n = l.filter(x => x.daArma).reduce((s, x) => s + parseInt(x.f, 10), 0), lados = l.find(x => x.daArma)?.f.replace(/^\d*/, ''); return [...(n ? [n + lados] : []), ...l.filter(x => !x.daArma).map(x => x.f)].reduce((s, f) => s + (s && !/^[+-]/.test(f) ? '+' : '') + f, ''); };
  const ritual = partes.filter(ehDoRitual), arma = partes.filter(x => !ehDoRitual(x));
  return ritual.length && arma.length ? [[nome, juntar(arma), arma], [ritual[0].nome, juntar(ritual), ritual]] : null;
}
// O mesmo com o que saiu nos dados. Dado físico: o ritual que rolou junto com a arma não dá para separar
export function resultadoSeparado(item) {
  const l = origemDoDano(item), r = l.filter(ehDoRitual), arma = l.filter(x => !ehDoRitual(x)), soma = x => x.reduce((s, y) => s + y.valor, 0);
  return r.length && arma.length && !arma.some(x => x.nome.includes('Amaldiçoar Arma')) ? [['Dano da arma', soma(arma), arma], [r[0].nome, soma(r), r]] : null;
}

export function rolar(expr, { multiplicador = 1, gruposCritico = 1, multiplicarExpressao = false } = {}) {
  const termos = analisar(expr);
  let total = 0, grupo = 0;
  const pedacos = [], dados = [];
  for (const t of termos) {
    if (t.valor != null) {
      const valor = multiplicarExpressao ? t.valor * multiplicador : t.valor;
      total += t.sinal * valor;
      pedacos.push((t.sinal < 0 ? '− ' : '+ ') + valor);
      continue;
    }
    const multiplica = grupo++ < gruposCritico || multiplicarExpressao;
    const n = multiplica ? t.n * multiplicador : t.n;
    const valores = Array.from({ length: multiplicarExpressao ? n : Math.min(200, n) }, () => d(t.lados));
    const soma = valores.reduce((a, b) => a + b, 0);
    total += t.sinal * soma;
    dados.push({ lados: t.lados, valores, ...(t.sinal < 0 ? { sinal: -1 } : {}) });
    pedacos.push((t.sinal < 0 ? '− ' : '+ ') + `[${valores.join(', ')}]`);
  }
  const detalhe = pedacos.join(' ').replace(/^\+ /, '');
  return { expr: String(expr).replace(/\s+/g, ''), total, detalhe, dados };
}

// TESTE do Ordem: qtd d20, fica com o melhor (ou pior). bonus = soma fixa. margem = crítico (ataques). valor: o d20 que já saiu na mesa presencial.
export function rolarTeste({ qtd = 1, pior = false, bonus = 0, margem = 21, valor = null } = {}) {
  qtd = Math.max(1, Math.min(20, qtd));
  const valores = valor ? [valor] : Array.from({ length: qtd }, () => d(20));
  const escolhido = pior ? Math.min(...valores) : Math.max(...valores);
  const indice = valores.indexOf(escolhido);
  return { valores, escolhido, indice, pior, bonus, total: escolhido + bonus, critico: escolhido >= margem, natural20: escolhido === 20, natural1: escolhido === 1 };
}

export const comSinal = n => (n >= 0 ? '+' : '−') + Math.abs(n);
// O que rolar numa fórmula de dano, com o crítico já contado: "4d6 + 1d8 +4"
export function textoDano(formula, opcoes, adicional) {
  try {
    const s = separar(formula, opcoes), x = adicional ? separar(adicional) : { dados: [], fixo: 0 }, fixo = s.fixo + x.fixo;
    return [...s.dados, ...x.dados].map((g, i) => `${g.sinal < 0 ? '− ' : i ? '+ ' : ''}${g.n}d${g.lados}`).join(' ') + (fixo ? ` ${comSinal(fixo)}` : '');
  } catch { return formula; }
}
// "3d20+5" no jeito do livro: 3O+5 (O = dado). Aqui escrevemos "3d20 +5" e "pior de 2d20" quando atributo 0.
export const textoTeste = ({ qtd, pior }, bonus, extra = '') => `${pior ? 'pior de ' : ''}${qtd}d20${bonus ? ' ' + comSinal(bonus) : ''}${extra ? ` +${extra}` : ''}`;

// ═══════════ dano ═══════════
const dado = d;
export function sofrerDano(ficha, d, quantidade, { tipo = 'pv', rd = 0, metade = 0, ignorarTemp = false, rolarDado = dado } = {}) {
  const recurso = tipo === 'mental' ? d.pd ? 'pd' : 'san' : 'pv';
  const total = Math.max(0, Math.floor(quantidade / (2 ** metade)) - Math.max(0, rd));
  const absorvido = recurso === 'pv' && !ignorarTemp ? Math.min(ficha.recursos.pvTemp, total) : 0;
  ficha.recursos.pvTemp -= absorvido;
  ficha.recursos[recurso] = Math.max(0, d.atual[recurso] - (total - absorvido)); // não existem PV negativos (LR p. 88)
  let peitoral;
  if (recurso === 'pv' && !ficha.morto && d.atual.pv > 0 && ficha.recursos.pv <= 0
    && ficha.itens?.some(i => i.nome === 'Peitoral da Segunda Chance' && i.ativo && i.qtd > 0)) {
    const esforco = d.pd ? 'pd' : 'pe';
    if (d.atual[esforco] + ficha.recursos.peTemp >= 5) {
      const temporario = Math.min(5, ficha.recursos.peTemp);
      ficha.recursos.peTemp -= temporario;
      ficha.recursos[esforco] = d.atual[esforco] - (5 - temporario);
      const risco = rolarDado(10);
      const dadosCura = risco === 1 ? [] : Array.from({ length: 4 }, () => rolarDado(10));
      ficha.morto = risco === 1;
      ficha.recursos.pv = Math.min(d.pv, dadosCura.reduce((soma, valor) => soma + valor, 0));
      ficha.condicoes = ficha.condicoes.filter(c => c !== 'morrendo');
      peitoral = { risco, dadosCura, morto: ficha.morto };
    }
  }
  // Dano massivo (LR p. 88): metade dos PV totais de uma vez, sem cair a 0. Perda de vida não é dano. A ficha guarda a DT até o teste ser feito.
  if (recurso === 'pv' && !ignorarTemp) ficha.recursos.massivo = ficha.recursos.pv > 0 && !peitoral && total >= d.pv / 2 ? 15 + 2 * Math.floor(total / 10) : ficha.recursos.pv > 0 ? ficha.recursos.massivo || 0 : 0;
  return { total, absorvido, recurso, atual: ficha.recursos[recurso], ...(peitoral ? { peitoral } : {}) };
}

export function recuperar(ficha, d, recurso, quantidade) {
  const maximo = { pv: d.pv, pe: d.pe, pd: d.pdMax, san: d.san }[recurso];
  const novo = Math.min(maximo, d.atual[recurso] + quantidade);
  ficha.recursos[recurso] = novo;
  return novo;
}
// Primeiros Socorros (LR p. 46) e Acalmar (LR p. 44): tira a condição e deixa com 1. Os turnos já contados na cena continuam valendo, e a próxima vez fica 5 mais difícil.
export const dtSocorro = (ficha, c) => 20 + 5 * (ficha.usosCena[`socorro-${c}`] || 0);
export function estabilizar(ficha, c = 'morrendo', recurso = 'pv') {
  for (const x of c === 'morrendo' ? ['morrendo', 'inconsciente'] : [c]) { ficha.condicoes = ficha.condicoes.filter(y => y !== x); delete ficha.prazosCondicao[x]; delete ficha.origemCondicao[x]; }
  if (ficha.recursos[recurso] === 0) ficha.recursos[recurso] = 1;
  ficha.usosCena[`socorro-${c}`] = (ficha.usosCena[`socorro-${c}`] || 0) + 1;
}

export const EVOLUCAO_CONDICAO = { abalado: 'apavorado', fraco: 'debilitado', debilitado: 'inconsciente', fatigado: 'exausto', exausto: 'inconsciente', frustrado: 'esmorecido' };
const DERIVADAS = {
  petrificado: ['inconsciente'], inconsciente: ['indefeso'], paralisado: ['imovel', 'indefeso'],
  indefeso: ['desprevenido'], cego: ['desprevenido', 'lento'], atordoado: ['desprevenido'], surpreendido: ['desprevenido'],
  agarrado: ['imovel', 'desprevenido'], enredado: ['lento', 'vulneravel'], exausto: ['debilitado', 'lento', 'vulneravel'],
  fatigado: ['fraco', 'vulneravel'],
};

export function condicoesEfetivas(condicoes) {
  const resultado = new Set();
  function incluir(id) {
    if (resultado.has(id)) return;
    resultado.add(id);
    for (const derivada of DERIVADAS[id] || []) incluir(derivada);
  }
  condicoes.forEach(incluir);
  return resultado;
}

// Reter Ritual (AS #01 p. 58): atordoado, exausto e pasmo fazem perder o foco e soltar todos os rituais retidos
// (os PE máximos voltam, os atuais não). Devolve quantos rituais foram soltos.
export function perderFoco(ficha) {
  if (!ficha.rituaisRetidos?.length) return 0;
  const efetivas = condicoesEfetivas(ficha.condicoes);
  if (!['atordoado', 'exausto', 'pasmo'].some(c => efetivas.has(c))) return 0;
  const soltos = ficha.rituaisRetidos; ficha.rituaisRetidos = []; for (const r of soltos) tirarRitual(ficha, r.uid); return soltos.length;
}
// ═══════════ status (condições com origem e marcadores) ═══════════
// Marcador: algo que vale no personagem e não é uma condição do catálogo nem um efeito com bônus automático
// (ex.: "−1 de Intelecto permanente" de um desastre paranormal, "ação de movimento extra no próximo turno").
// dura: 'cena' (some no Fim da cena), 'turno' (some depois de N fins de turno), 'permanente' (só sai à mão).
// desfazer: { atributo, valor } — ao tirar o marcador, o jogador pode devolver o atributo.
const novoUid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export function adicionarMarcador(ficha, { tipo = 'negativo', nome, texto = '', origem = '', dura = 'cena', turnos = 0, desfazer = null, guarda = false }) {
  ficha.marcadores = [...(ficha.marcadores || []), { uid: novoUid(), tipo, nome, texto, origem, dura, turnos, desfazer, ...(guarda ? { guarda } : {}) }].slice(-40);
}
// Põe a condição e guarda de onde ela veio (também na condição que ela vira, ex.: abalado → apavorado)
export function marcarCondicao(ficha, id, origem) {
  const antes = new Set(ficha.condicoes);
  adicionarCondicao(ficha, id);
  if (!origem) return;
  ficha.origemCondicao = ficha.origemCondicao || {};
  for (const c of ficha.condicoes) if (!antes.has(c) || c === id) ficha.origemCondicao[c] = origem;
}
// Tira origens de condições que não estão mais na ficha
const limparOrigens = ficha => { for (const c of Object.keys(ficha.origemCondicao || {})) if (!ficha.condicoes.includes(c)) delete ficha.origemCondicao[c]; };

export function adicionarCondicao(ficha, id) {
  const anterior = ficha.condicoes.includes(id);
  if (!anterior) { ficha.condicoes.push(id); perderFoco(ficha); return ficha.condicoes.length; }
  const seguinte = EVOLUCAO_CONDICAO[id];
  if (!seguinte) return;
  ficha.condicoes = ficha.condicoes.filter(x => x !== id);
  adicionarCondicao(ficha, seguinte);
}

export function resolverCondicoesDoTurno(ficha, calcular, rolarDado = dado, testar = rolarTeste) {
  const avisos = [];
  let d = calcular(ficha);
  // Três turnos iniciados na mesma cena, seguidos ou não (LR p. 88)
  for (const [c, nome, limite, fim] of [['morrendo', 'Morrendo', d.limiteMorrendo, 'o agente morre'], ['enlouquecendo', 'Enlouquecendo', 3, 'o agente fica insano e passa para o mestre']]) if (ficha.condicoes.includes(c)) {
    const n = ficha.recursos[c] = Math.min(limite, ficha.recursos[c] + 1);
    avisos.push(`${nome}: turno ${n} de ${limite}${n >= limite ? `, ${fim}` : ''}.`);
  }
  // Se entregou ao medo: na rodada seguinte, 1d4 de Sanidade por nível e fim de paralisado e inconsciente (SaH p. 88)
  if (ficha.usosCena.entregue === 1) {
    let q = 0; for (let i = Math.max(1, Math.ceil((ficha.nex || 5) / 5)); i > 0; i--) q += rolarDado(4, 'Se entregar ao medo: Sanidade');
    recuperar(ficha, d, d.pd ? 'pd' : 'san', q); ficha.usosCena.entregue = 2;
    const saem = ['paralisado', ...(d.atual.pv > 0 ? ['inconsciente'] : [])];
    ficha.condicoes = ficha.condicoes.filter(c => !saem.includes(c)); for (const c of saem) delete ficha.prazosCondicao[c];
    limparOrigens(ficha); avisos.push(`Entregue ao medo: +${q} ${d.pd ? 'PD' : 'de Sanidade'}.`); d = calcular(ficha);
  }
  if (d.condicoesEfetivas.has('em-chamas')) {
    const q = rolarDado(6, 'Em Chamas');
    sofrerDano(ficha, d, q, { rd: d.rd });
    avisos.push(`Em Chamas: ${q} de dano de fogo antes de RD.`);
    d = calcular(ficha);
  }
  if (d.condicoesEfetivas.has('sangrando')) {
    const { qtd, pior } = d.dadosAtributo.vig, t = testar({ qtd, pior, titulo: 'Sangramento: teste de Vigor (DT 20)' });
    if (t.total >= 20) {
      ficha.condicoes = ficha.condicoes.filter(x => x !== 'sangrando');
      avisos.push('Sangramento estabilizado pelo teste de Vigor.');
    } else {
      const q = rolarDado(6, 'Sangramento: PV perdidos');
      sofrerDano(ficha, d, q, { ignorarTemp: true });
      avisos.push(`Sangramento: perda de ${q} PV.`);
    }
  }
  return avisos;
}

// ═══════════ rituais sustentados ═══════════
// 1 PE no começo de cada turno, e só um por vez (dois com o poder Fluxo de Poder). Nada termina sozinho pelo turno: quem joga decide.
export function pararSustentado(ficha, uid) {
  ficha.sustentados = (ficha.sustentados || []).filter(r => r.uid !== uid);
  tirarRitual(ficha, uid);
}
// Tira da ficha e das armas o que um ritual sustentado ou retido mantinha
export function tirarRitual(ficha, uid) {
  ficha.efeitos = ficha.efeitos.filter(e => e.mec !== uid);
  rituaisDasArmas(ficha, r => r.mec !== uid);
}
function rituaisDasArmas(ficha, fica) {
  for (const a of ficha.armas) if (a.rituais) { a.rituais = a.rituais.filter(fica); if (!a.rituais.length) delete a.rituais; }
}
// Põe na ficha o ritual que acabou de ser conjurado: na arma escolhida ou em quem conjura. Conjurar de novo troca o anterior.
// mec: sustentado ou retido que o mantém ('' = até o fim da cena). maisDados: dados a mais do efeito elemental. Devolve o que mudou, em texto
export function ritualNaFicha(ficha, { id, nome, forma, elemento, armaUid, mec = '', maisDados = 0, aliado }) {
  const emSi = RITUAIS_EM_SI[id]?.[forma], daArma = RITUAIS_DE_ARMA[id]?.[forma];
  if (emSi) {
    ficha.efeitos = [...ficha.efeitos.filter(e => e.uid !== `rit:${id}`), { uid: `rit:${id}`, nome, dura: 'cena', nota: emSi.nota, ef: structuredClone(emSi.ef), ...(mec ? { mec } : {}) }];
    return 'ligado em Efeitos ativos';
  }
  if (!daArma) return '';
  const dados = daArma.dados ? daArma.dados.replace(/^\d+/, n => Number(n) + maisDados) : '', a = ficha.armas.find(x => x.uid === armaUid);
  if (!a) return `some na arma do aliado: ${dados ? `+${dados} de dano` : textoRitualDaArma({ id, forma })}`;
  const r = { id, forma, elemento, dados, ...(mec ? { mec } : {}), ...(aliado ? { aliado } : {}) };
  a.rituais = [...(a.rituais || []).filter(x => x.id !== id), r];
  if (id === 'amaldicoar-arma' && ['basica', 'discente', 'verdadeiro'].includes(a.maldicao?.tipo)) Object.assign(a.maldicao, { tipo: '', elemento: '', dados: '' }); // a marca feita à mão era o mesmo ritual: não volta depois da cena
  return `${a.nome} ganhou ${textoRitualDaArma(r)}`;
}
export function textoRitualDaArma(r) {
  const x = RITUAIS_DE_ARMA[r.id][r.forma];
  return r.dados ? `+${r.dados} de dano${r.elemento ? ` de ${ELEMENTOS.find(e => e.id === r.elemento).nome}` : ''}` : [`+${x.bonus} no ataque`, `+${x.margem} na margem de ameaça`, x.mult && `+${x.mult} no multiplicador de crítico`].filter(Boolean).join(', ');
}
// Marca como pago neste turno (e põe na lista). Devolve os nomes dos que terminaram para este caber
export function manterSustentado(ficha, uid, nome) {
  const l = ficha.sustentados || [], ja = l.find(r => r.uid === uid);
  if (ja) { ja.pago = true; return []; }
  const cabem = ficha.poderes.some(p => p.id === 'fluxo-de-poder') ? 2 : 1, saem = l.slice(0, Math.max(0, l.length - cabem + 1));
  for (const r of saem) pararSustentado(ficha, r.uid);
  ficha.sustentados = [...ficha.sustentados || [], { uid, nome, pago: true }];
  return saem.map(r => r.nome);
}
export function lembreteSustentados(ficha, d) {
  const l = (ficha.sustentados || []).filter(r => !r.pago);
  return l.length ? `Pague ${1 + d.custoCondicao} ${d.pd ? 'PD' : 'PE'} para sustentar, ou pare: ${l.map(r => r.nome).join(', ')}.` : '';
}

// ═══════════ turnos ═══════════
export function iniciarTurno(ficha) {
  ficha.gastoTurno = 0;
  ficha.numTurno = (ficha.numTurno || 0) + 1; // separa os gastos de PE por turno
  ficha.efeitos = ficha.efeitos.filter(efeito => efeito.dura !== 'rodada').map(e => (e.dura === 'turno' ? { ...e, dura: 'rodada' } : e)); // 'turno': começa a valer agora e sai no turno seguinte
  for (const r of ficha.sustentados || []) r.pago = false;
  zerarUsos(ficha, 'rodada');
}

export function encerrarTurno(ficha) {
  for (const [id, prazo] of Object.entries(ficha.prazosCondicao || {})) {
    if (prazo > 1) ficha.prazosCondicao[id]--;
    else {
      const travado = id === 'paralisado' ? ficha.origemCondicao[id] : ''; // efeitos de medo 15 e 18: a paralisia vira abalado
      ficha.condicoes = ficha.condicoes.filter(c => c !== id);
      delete ficha.prazosCondicao[id];
      if (travado?.startsWith(DO_MEDO) && ficha.medos.some(m => [15, 18].includes(m.n))) marcarCondicao(ficha, 'abalado', travado);
    }
  }
  ficha.efeitos = ficha.efeitos.flatMap(e => !e.turnos ? [e] : e.turnos > 1 ? [{ ...e, turnos: e.turnos - 1 }] : []);
  limparOrigens(ficha);
  ficha.marcadores = (ficha.marcadores || []).flatMap(m => m.dura !== 'turno' ? [m] : m.turnos > 1 ? [{ ...m, turnos: m.turnos - 1 }] : []);
}

export function fimDeCena(ficha) {
  zerarUsos(ficha, 'rodada'); zerarUsos(ficha, 'cena');
  const retidos = new Set((ficha.rituaisRetidos || []).map(r => r.uid)); // retido dura até soltar
  ficha.efeitos = ficha.efeitos.filter(e => e.dura === 'interludio' || retidos.has(e.mec)); ficha.sustentados = []; rituaisDasArmas(ficha, r => retidos.has(r.mec));
  ficha.poderes = ficha.poderes.filter(p => p.ate !== 'cena');
  const permanentes = new Set(['doente', 'petrificado', 'envenenado', 'asfixiado', 'inconsciente', 'morrendo', 'enlouquecendo']);
  ficha.condicoes = ficha.condicoes.filter(c => (permanentes.has(c) || ficha.origemCondicao?.[c]?.startsWith(DO_MEDO)) && !ficha.prazosCondicao?.[c]); // medo: até recuperar Sanidade
  ficha.prazosCondicao = {};
  limparOrigens(ficha);
  ficha.marcadores = (ficha.marcadores || []).filter(m => m.dura === 'permanente');
  ficha.turnoManualIniciado = false;
  ficha.itens = ficha.itens.filter(i => !i.expiraCena);
  ficha.gastoTurno = 0;
  ficha.recursos.peTemp = ficha.recursos.pvTemp = ficha.recursos.massivo = 0; // pontos temporários somem no fim da cena (LR p. 36)
  ficha.usosCena = {};
  ficha.numCena = (ficha.numCena || 0) + 1; // separa os gastos de PE por cena
  ficha.recursos.morrendo = 0;
  ficha.recursos.enlouquecendo = 0;
}

// ---------- Voltar turno ----------
// Guarda só o que a virada do turno mudou numa ficha. "cheio" são os valores atuais antes da virada (null na ficha = cheio).
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function registrarVirada(antes, depois, cheio = {}) {
  const chaves = Object.keys({ ...antes, ...depois }).filter(k => !igual(antes[k], depois[k]));
  const parte = f => Object.fromEntries(chaves.filter(k => f[k] !== undefined).map(k => [k, structuredClone(f[k])]));
  return { id: depois.id, chaves, antes: parte(antes), depois: parte(depois), cheio };
}
// Desfaz a mudança sem apagar o que aconteceu depois dela (dano tomado, condição nova)
function reverter(antes, depois, agora, cheio) {
  if (igual(agora, depois)) return antes;
  if (igual(antes, depois)) return agora;
  if (typeof agora === 'number' && typeof depois === 'number') return typeof (antes ?? cheio) === 'number' ? agora + (antes ?? cheio) - depois : agora;
  if (Array.isArray(agora) && Array.isArray(antes) && Array.isArray(depois)) {
    const id = x => x?.uid || JSON.stringify(x), em = (l, x) => l.find(y => id(y) === id(x));
    const ficam = agora.filter(x => !em(depois, x) || em(antes, x)).map(x => (em(antes, x) && em(depois, x) ? reverter(em(antes, x), em(depois, x), x) : x));
    return [...ficam, ...antes.filter(x => !em(depois, x) && !em(agora, x))];
  }
  if ([antes, depois, agora].every(x => x && typeof x === 'object' && !Array.isArray(x))) {
    const r = {};
    for (const k of Object.keys({ ...antes, ...depois, ...agora })) { const v = reverter(antes[k], depois[k], agora[k], cheio?.[k]); if (v !== undefined) r[k] = v; }
    return r;
  }
  return agora;
}
export function desfazerVirada(ficha, reg) {
  for (const k of reg.chaves) {
    // o gasto do turno volta ao do turno anterior: o PE já gasto continua gasto
    const v = ['gastoTurno', 'numTurno'].includes(k) ? reg.antes[k] : reverter(reg.antes[k], reg.depois[k], ficha[k], k === 'recursos' ? reg.cheio : undefined);
    if (v === undefined) delete ficha[k]; else ficha[k] = structuredClone(v);
  }
}
import { zerarUsos } from './mecanica.js?v=0.85';
import { DO_MEDO } from './regras.js?v=0.85';


