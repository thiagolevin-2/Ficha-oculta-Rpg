// mecanica.js — o "efeito mecânico" de um homebrew (habilidade, item, proteção ou arma): dados e contas, sem tela.
// { efeitos: [{ faz, alvo, valor | formula, vezes, quando, em, forma (ritual) }], forma (a última lançada), custo: { n, tipo }, usos: { n, por }, acao, alcance, resiste: { teste, com, dt, passa }, gastos, ligado }
import { ATRIBUTOS, CONDICOES, ELEMENTOS, PERICIAS, TIPOS_DANO } from './catalogo.js?v=0.84.1';
import { media } from './combate.js?v=0.84.1';
import { novoDiaMonstro } from './monstruoso.js?v=0.84.1';
import { classeNova, habilidadeVale, nivelAlcancado } from './natureza.js?v=0.84.1';
import { nivelEquivalente, origemAtiva, trilhaDaFicha, trilhaLiberada } from './regras.js?v=0.84.1';

const int = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0; };
export const formulaCerta = v => { if (typeof v !== 'string' || v.length > 40) return false; try { media(v); return /\d/.test(v); } catch { return false; } };

export const FAZ = [['bonus', 'Bônus/penalidade'], ['dados', 'Dados a mais ou a menos (d20)'], ['treina', 'Treina uma perícia'], ['prof', 'Dá proficiência'], ['dano', 'Causa dano'], ['cura', 'Cura'], ['pvTemp', 'PV/PE temporários'], ['condicao', 'Aplica condição'], ['tira', 'Tira condição']];
export const QUANDO = [['sempre', 'Sempre'], ['cena', 'Ao usar, na cena'], ['rodada', 'Ao usar, até seu próximo turno'], ['proxima', 'Ao usar, na próxima rolagem'], ['ligado', 'Só quando ligado'], ['machucado', 'Só machucado'], ['perturbado', 'Só perturbado']];
export const SOZINHOS = ['sempre', 'machucado', 'perturbado']; // valem sem o botão Usar
const AO_USAR = ['cena', 'rodada', 'proxima'];
// Valor que cresce: multiplica o bônus, ou soma nos dados
export const ESCALA = [['', '—'], ...ATRIBUTOS.map(a => [a.id, a.nome]), ['nivel', 'cada 5% de NEX'], ['nivel2', 'cada 10% de NEX'], ['nivel4', 'cada 20% de NEX']];
export const fatorDe = (f, k) => (!k ? 1 : k in f.atributos ? f.atributos[k] : Math.floor(nivelEquivalente(f) / ({ nivel2: 2, nivel4: 4 }[k] || 1))); // atributo da ficha, sem os bônus: um efeito não alimenta o outro
const TIPOS_RD = [...Object.entries(TIPOS_DANO).filter(([k]) => k !== 'E'), ...ELEMENTOS.filter(e => e.id !== 'variavel').map(e => [e.id, e.nome])];
const GRUPOS = { // nomes iguais aos que as contas da ficha (regras.js) já usam
  'Combate': { defesa: 'Defesa', ataque: 'Testes de ataque', dano: 'Dano das armas', danoCorpo: 'Dano corpo a corpo', danoFogo: 'Dano das armas de fogo', margemTodas: 'Margem de ameaça (+1: 20 vira 19)', multTodas: 'Multiplicador de crítico', bloqueio: 'Bloqueio' },
  'Agente': { pv: 'PV máximos', pe: 'PE máximos', san: 'Sanidade máxima', limitePE: 'Limite de PE por turno', desl: 'Deslocamento (m)', carga: 'Espaços de carga', dtRitual: 'DT dos rituais' },
  'Testes': { resistencia: 'Testes de resistência', todasPericias: 'Todas as perícias' },
};
export const ALVOS_BONUS = [...Object.entries(GRUPOS).flatMap(([g, l]) => Object.entries(l).map(([k, n]) => [`${k}:`, n, g])), ...PERICIAS.map(p => [`pericia:${p.id}`, p.nome, 'Perícias']), ...ATRIBUTOS.map(a => [`atributo:${a.id}`, `Atributo: ${a.nome}`, 'Atributos']),
  ['rd:', 'RD', 'Resistência a dano'], ['rdMental:', 'RD mental', 'Resistência a dano'], ...TIPOS_RD.map(([k, n]) => [`rdElemento:${k}`, `RD contra ${n}`, 'Resistência a dano'])];
export const ALVOS = {
  bonus: ALVOS_BONUS, dano: [['', 'Sem tipo'], ...Object.entries(TIPOS_DANO), ...ELEMENTOS.filter(e => e.id !== 'variavel' && e.id !== 'energia').map(e => [e.id, e.nome]), ['mental', 'mental']],
  cura: [['pv', 'PV'], ['san', 'Sanidade'], ['pe', 'PE']], pvTemp: [['', 'PV temporários'], ['pe', 'PE temporários']], condicao: CONDICOES.map(c => [c.id, c.nome]), tira: CONDICOES.map(c => [c.id, c.nome]),
  dados: [['ataqueDados:', 'Testes de ataque'], ['dadosTodas:', 'Todas as perícias (e ataques)'], ...PERICIAS.map(p => [`dadosPericia:${p.id}`, p.nome + (['luta', 'pontaria'].includes(p.id) ? ' (fora de ataques)' : ''), 'Perícias'])],
  treina: PERICIAS.map(p => [p.id, p.nome]), prof: [['profTaticas', 'Armas táticas'], ['profPesadas', 'Armas pesadas'], ['profPesada', 'Proteções pesadas']],
};
export const EM = [['alvo', 'no alvo'], ['mim', 'em mim']];
export const CUSTOS = [['pe', 'PE'], ['pv', 'PV'], ['san', 'Sanidade']];
export const USOS = [['', 'Sem limite'], ['rodada', 'por rodada'], ['cena', 'por cena'], ['dia', 'por dia'], ['item', 'gasta 1 unidade do item']];
export const CONTADOS = ['rodada', 'cena', 'dia'];
export const ACAO = [['', '—'], ...['Livre', 'Movimento', 'Padrão', 'Completa', 'Reação', 'Ação de interlúdio'].map(n => [n.toLowerCase(), n])];
export const ALCANCE = [['', '—'], ...['Pessoal', 'Toque', 'Curto', 'Médio', 'Longo', 'Extremo', 'Ilimitado'].map(n => [n.toLowerCase(), n])];
export const RESISTE = [['', 'Não resiste'], ['fortitude', 'Fortitude'], ['reflexos', 'Reflexos'], ['vontade', 'Vontade']];
export const DT_COM = [...ATRIBUTOS.map(a => [a.id, `10 + limite de PE + ${a.nome}`]), ['fixa', 'Número fixo']];
export const PASSA = [['anula', 'anula'], ['metade', 'reduz à metade'], ['parcial', 'reduz o efeito']];
// Ritual: o efeito vale em qual forma
export const FORMAS = [['', 'Todas as formas'], ['basica', 'Só na básica'], ['avancadas', 'Discente e verdadeira'], ['discente', 'Só na discente'], ['verdadeiro', 'Só na verdadeira']];
export const naForma = (e, forma) => !e.forma || !forma || e.forma === forma || (e.forma === 'avancadas' && forma !== 'basica');
const tem = (ops, v) => ops.some(([k]) => k === v), nomeDe = (ops, v) => ops.find(([k]) => k === v)?.[1] || '';

// Uma linha válida ou null
export const efeitoValido = e => { const o = semForma(e); return o && e.forma && tem(FORMAS, e.forma) ? { ...o, forma: e.forma } : o; };
function semForma(e) {
  if (!e || typeof e !== 'object' || !tem(FAZ, e.faz) || !tem(ALVOS[e.faz], e.alvo ?? '')) return null;
  const o = { faz: e.faz, alvo: e.alvo ?? '' }, vezes = tem(ESCALA, e.vezes) && e.vezes ? { vezes: e.vezes } : {};
  if (e.faz === 'treina' || e.faz === 'prof') return o;
  if (e.faz === 'dados') { o.valor = int(e.valor, -5, 5); o.quando = tem(QUANDO, e.quando) ? e.quando : 'sempre'; return o.valor ? o : null; }
  if (e.faz === 'tira') { o.em = e.em === 'alvo' ? 'alvo' : 'mim'; return o; }
  if (e.faz === 'bonus') { o.valor = int(e.valor, -50, 50); o.quando = tem(QUANDO, e.quando) ? e.quando : 'sempre'; return o.valor ? { ...o, ...vezes } : null; }
  if (e.faz === 'condicao') { o.em = e.em === 'mim' ? 'mim' : 'alvo'; return o; }
  o.formula = String(e.formula ?? '').replace(/\s+/g, ''); return formulaCerta(o.formula) ? { ...o, ...vezes } : null;
}
export function normalizarMecanica(m) {
  if (!m || typeof m !== 'object') return null;
  const efeitos = (Array.isArray(m.efeitos) ? m.efeitos : []).slice(0, 12).map(efeitoValido).filter(Boolean), n = int(m.custo?.n, 0, 99);
  const por = tem(USOS, m.usos?.por) ? m.usos.por : '';
  const r = m.resiste, resiste = r?.teste && tem(RESISTE, r.teste) ? { teste: r.teste, com: tem(DT_COM, r.com) ? r.com : 'pre', dt: Math.max(1, int(r.dt, 0, 60)), passa: tem(PASSA, r.passa) ? r.passa : 'anula' } : null;
  const mais = { ...(m.acao && tem(ACAO, m.acao) ? { acao: m.acao } : {}), ...(m.alcance && tem(ALCANCE, m.alcance) ? { alcance: m.alcance } : {}), ...(resiste ? { resiste } : {}) }; // só em quem tem
  if (!efeitos.length && !n && !por && !Object.keys(mais).length) return null;
  if (['basica', 'discente', 'verdadeiro'].includes(m.forma)) mais.forma = m.forma;
  return { efeitos, custo: { n, tipo: tem(CUSTOS, m.custo?.tipo) ? m.custo.tipo : 'pe' }, usos: { n: Math.max(1, int(m.usos?.n, 0, 99)), por }, gastos: int(m.gastos, 0, 99), ligado: !!m.ligado, ...mais };
}
// hb: de qual homebrew do livro isto veio (para "Atualizar nas fichas")
export const doLivroHb = x => (typeof x?.hb === 'string' && x.hb ? { hb: x.hb.slice(0, 60) } : {});
// Só acrescenta o campo em quem tem (as outras fichas não mudam)
export const comMecanica = x => { const m = normalizarMecanica(x?.mecanica); return m ? { mecanica: m } : {}; };

const sinal = n => (n > 0 ? '+' : '−') + Math.abs(n);
export const textoEfeito = e => escrever(e) + (e.forma ? ` (${{ basica: 'forma básica', avancadas: 'discente e verdadeira', discente: 'discente', verdadeiro: 'verdadeira' }[e.forma]})` : '');
function escrever(e) {
  const alvo = nomeDe(ALVOS[e.faz], e.alvo), quando = { cena: ' até o fim da cena', rodada: ' até o próximo turno', proxima: ' na próxima rolagem', ligado: ' quando ligado', machucado: ' se machucado', perturbado: ' se perturbado' }[e.quando] || '';
  const vezes = !e.vezes ? '' : e.vezes.startsWith('nivel') ? ` a ${nomeDe(ESCALA, e.vezes)}` : ` por ponto de ${nomeDe(ESCALA, e.vezes)}`;
  if (e.faz === 'bonus') return `${sinal(e.valor)} em ${alvo}${vezes}${quando}`;
  if (e.faz === 'dados') return `${sinal(e.valor)} dado${Math.abs(e.valor) > 1 ? 's' : ''} em ${alvo}${quando}`;
  if (e.faz === 'treina') return `treina ${alvo} (ou +2, se já treinada)`;
  if (e.faz === 'prof') return `proficiência com ${alvo.toLowerCase()}`;
  if (e.faz === 'tira') return `tira ${alvo} ${e.em === 'mim' ? 'de mim' : 'do alvo'}`;
  const formula = e.formula + (vezes && (e.vezes.startsWith('nivel') ? ` (+1${vezes})` : ` + ${nomeDe(ESCALA, e.vezes)}`));
  if (e.faz === 'dano') return `${formula} de dano${e.alvo ? ` (${alvo.toLowerCase()})` : ''}`;
  if (e.faz === 'cura') return `cura ${formula} de ${alvo}`;
  return e.faz === 'pvTemp' ? `${formula} ${alvo}` : `${alvo} ${nomeDe(EM, e.em)}`;
}
export const textoCusto = m => (m.custo.n ? `${m.custo.n} ${nomeDe(CUSTOS, m.custo.tipo)}` : '');
export const textoUsos = m => (!m.usos.por ? '' : m.usos.por === 'item' ? 'gasta 1 unidade' : `${m.usos.n}× ${nomeDe(USOS, m.usos.por)}`);
// DT do teste do alvo; sem a ficha, escreve a conta
export const dtMecanica = (m, d) => (m.resiste.com === 'fixa' ? m.resiste.dt : d ? 10 + d.limitePE + (d.atributosEfetivos[m.resiste.com] || 0) : nomeDe(DT_COM, m.resiste.com));
export const textoResiste = (m, d) => (m.resiste ? `${nomeDe(RESISTE, m.resiste.teste)} DT ${dtMecanica(m, d)} ${nomeDe(PASSA, m.resiste.passa)}` : '');
export const textoMecanica = m => [m.acao && `ação: ${m.acao}`, m.alcance && `alcance: ${m.alcance}`, ...m.efeitos.map(textoEfeito), textoResiste(m), textoCusto(m) && `custa ${textoCusto(m)}`, textoUsos(m)].filter(Boolean).join(' · ');
// Vale sozinho (sem botão)? E tem algo para o botão Usar fazer?
export const temPassivo = m => !!m?.efeitos.some(e => ['treina', 'prof'].includes(e.faz) || SOZINHOS.includes(e.quando));
export const temUso = m => !!m && (!!m.custo.n || !!m.usos.por || !!m.resiste || m.efeitos.some(e => !['treina', 'prof'].includes(e.faz) && !SOZINHOS.includes(e.quando)));
export const aoUsar = m => AO_USAR.map(q => [q, m.efeitos.filter(e => e.quando === q)]).filter(([, l]) => l.length);

// ---------- na ficha ----------
export const LISTAS = ['classePropria', 'trilhaPropria', 'origemPropria', 'habilidadesProprias', 'poderes', 'rituais', 'itens', 'protecoes', 'armas', 'modsProprias', 'marcadores'];
// O que a ficha tem de cada lugar. Trilha e origem próprias: só enquanto estão em uso, e a trilha só o que já foi alcançado
export const daLista = (f, lista) => (lista === 'trilhaPropria' ? (f.trilha === 'propria' && trilhaDaFicha(f)?.habilidades.filter(h => trilhaLiberada(f, h.nivel)).map(h => f.trilhaPropria.habilidades.find(x => x.uid === h.uid))) || []
  : lista === 'classePropria' ? (classeNova(f)?.habilidades || []).filter(h => h.nome && nivelAlcancado(f, h.nivel))
  : lista === 'origemPropria' ? (f.origem === 'propria' && origemAtiva(f) ? [f.origemPropria] : [])
  : lista === 'modsProprias' ? [...f.armas, ...f.protecoes.filter(p => p.vestida)].flatMap(x => x.modsProprias || []) : f[lista] || []);
export const fontes = f => LISTAS.flatMap(lista => daLista(f, lista).filter(x => x.mecanica && (lista !== 'habilidadesProprias' || habilidadeVale(f, x))).map(x => ({ lista, x, m: x.mecanica })));
const emUso = (lista, x) => (lista === 'itens' ? x.qtd > 0 && (x.ativo || x.escrito) : lista === 'protecoes' ? x.vestida : lista !== 'rituais'); // ritual não vale sozinho: só depois de lançado
export const temQuando = (f, quando) => fontes(f).some(({ m }) => m.efeitos.some(e => e.quando === quando));
export function passivosMecanica(f, { machucado, perturbado } = {}) {
  return fontes(f).flatMap(({ lista, x, m }) => {
    const uso = emUso(lista, x), vale = { sempre: uso, machucado: machucado && uso, perturbado: perturbado && uso, ligado: m.ligado };
    for (const q of AO_USAR) vale[q] = (f.efeitos || []).some(e => e.mec === x.uid && e.dura === q);
    const l = m.efeitos.filter(e => vale[e.quando] && naForma(e, m.forma)), fixos = uso ? m.efeitos.filter(e => e.faz === 'treina' || e.faz === 'prof') : []; if (!l.length && !fixos.length) return [];
    const ef = { fonte: x.nome, pericia: {}, atr: {}, dadosPericia: {}, rdElemento: {} };
    for (const e of l) { const [k, alvo] = e.alvo.split(':'), o = k === 'atributo' ? ef.atr : alvo ? ef[k] : ef, c = alvo || k; o[c] = (o[c] || 0) + e.valor * fatorDe(f, e.vezes); }
    for (const e of fixos) if (e.faz === 'prof') ef[e.alvo] = true;
    return [ef, ...fixos.filter(e => e.faz === 'treina').map(e => ({ fonte: x.nome, treinaOuMais: e.alvo }))];
  });
}
export function zerarUsos(f, por) { if (por === 'dia') novoDiaMonstro(f); for (const { m } of fontes(f)) if (m.usos.por === por) m.gastos = 0; }
