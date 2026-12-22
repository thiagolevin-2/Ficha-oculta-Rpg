// mecanica.js — o "efeito mecânico" de um homebrew (habilidade, item, proteção ou arma): dados e contas, sem tela.
// { efeitos: [{ faz, alvo, valor | formula, quando, em }], custo: { n, tipo }, usos: { n, por }, gastos, ligado }
import { ATRIBUTOS, CONDICOES, ELEMENTOS, PERICIAS, TIPOS_DANO } from './catalogo.js?v=0.58';
import { media } from './combate.js?v=0.58';
import { classeNova, habilidadeVale, nivelAlcancado } from './natureza.js?v=0.58';
import { origemAtiva, trilhaDaFicha, trilhaLiberada } from './regras.js?v=0.58';

const int = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0; };
export const formulaCerta = v => { if (typeof v !== 'string' || v.length > 40) return false; try { media(v); return /\d/.test(v); } catch { return false; } };

export const FAZ = [['bonus', 'Bônus/penalidade'], ['dano', 'Causa dano'], ['cura', 'Cura'], ['pvTemp', 'Dá PV temporários'], ['condicao', 'Aplica condição']];
export const QUANDO = [['sempre', 'Sempre'], ['cena', 'Ao usar, na cena'], ['ligado', 'Só quando ligado'], ['machucado', 'Só machucado']];
export const ALVOS_BONUS = [...PERICIAS.map(p => [`pericia:${p.id}`, p.nome]), ...ATRIBUTOS.map(a => [`atributo:${a.id}`, `Atributo: ${a.nome}`]),
  ...Object.entries({ ataque: 'Testes de ataque', dano: 'Dano das armas', defesa: 'Defesa', resistencia: 'Testes de resistência', rd: 'RD', desl: 'Deslocamento (m)', pv: 'PV máximos', pe: 'PE máximos', carga: 'Espaços de carga' }).map(([k, n]) => [`${k}:`, n])];
export const ALVOS = {
  bonus: ALVOS_BONUS, dano: [['', 'Sem tipo'], ...Object.entries(TIPOS_DANO), ...ELEMENTOS.filter(e => e.id !== 'variavel' && e.id !== 'energia').map(e => [e.id, e.nome]), ['mental', 'mental']],
  cura: [['pv', 'PV'], ['san', 'Sanidade'], ['pe', 'PE']], pvTemp: [['', 'PV temporários']], condicao: CONDICOES.map(c => [c.id, c.nome]),
};
export const EM = [['alvo', 'no alvo'], ['mim', 'em mim']];
export const CUSTOS = [['pe', 'PE'], ['pv', 'PV'], ['san', 'Sanidade']];
export const USOS = [['', 'Sem limite'], ['cena', 'por cena'], ['dia', 'por dia'], ['item', 'gasta 1 unidade do item']];
const tem = (ops, v) => ops.some(([k]) => k === v), nomeDe = (ops, v) => ops.find(([k]) => k === v)?.[1] || '';

// Uma linha válida ou null
export function efeitoValido(e) {
  if (!e || typeof e !== 'object' || !tem(FAZ, e.faz) || !tem(ALVOS[e.faz], e.alvo ?? '')) return null;
  const o = { faz: e.faz, alvo: e.alvo ?? '' };
  if (e.faz === 'bonus') { o.valor = int(e.valor, -50, 50); o.quando = tem(QUANDO, e.quando) ? e.quando : 'sempre'; return o.valor ? o : null; }
  if (e.faz === 'condicao') { o.em = e.em === 'mim' ? 'mim' : 'alvo'; return o; }
  o.formula = String(e.formula ?? '').replace(/\s+/g, ''); return formulaCerta(o.formula) ? o : null;
}
export function normalizarMecanica(m) {
  if (!m || typeof m !== 'object') return null;
  const efeitos = (Array.isArray(m.efeitos) ? m.efeitos : []).slice(0, 12).map(efeitoValido).filter(Boolean), n = int(m.custo?.n, 0, 99);
  const por = tem(USOS, m.usos?.por) ? m.usos.por : '';
  if (!efeitos.length && !n && !por) return null;
  return { efeitos, custo: { n, tipo: tem(CUSTOS, m.custo?.tipo) ? m.custo.tipo : 'pe' }, usos: { n: Math.max(1, int(m.usos?.n, 0, 99)), por }, gastos: int(m.gastos, 0, 99), ligado: !!m.ligado };
}
// Só acrescenta o campo em quem tem (as outras fichas não mudam)
export const comMecanica = x => { const m = normalizarMecanica(x?.mecanica); return m ? { mecanica: m } : {}; };

const sinal = n => (n > 0 ? '+' : '−') + Math.abs(n);
export function textoEfeito(e) {
  const alvo = nomeDe(ALVOS[e.faz], e.alvo);
  if (e.faz === 'bonus') return `${sinal(e.valor)} em ${alvo}${{ cena: ' até o fim da cena', ligado: ' quando ligado', machucado: ' se machucado' }[e.quando] || ''}`;
  if (e.faz === 'dano') return `${e.formula} de dano${e.alvo ? ` (${alvo.toLowerCase()})` : ''}`;
  if (e.faz === 'cura') return `cura ${e.formula} de ${alvo}`;
  return e.faz === 'pvTemp' ? `${e.formula} PV temporários` : `${alvo} ${nomeDe(EM, e.em)}`;
}
export const textoCusto = m => (m.custo.n ? `${m.custo.n} ${nomeDe(CUSTOS, m.custo.tipo)}` : '');
export const textoUsos = m => (!m.usos.por ? '' : m.usos.por === 'item' ? 'gasta 1 unidade' : `${m.usos.n}× ${nomeDe(USOS, m.usos.por)}`);
export const textoMecanica = m => [...m.efeitos.map(textoEfeito), textoCusto(m) && `custa ${textoCusto(m)}`, textoUsos(m)].filter(Boolean).join(' · ');
// Vale sozinho (sem botão)? E tem algo para o botão Usar fazer?
export const temPassivo = m => !!m?.efeitos.some(e => e.faz === 'bonus' && ['sempre', 'machucado'].includes(e.quando));
export const temUso = m => !!m && (!!m.custo.n || !!m.usos.por || m.efeitos.some(e => e.faz !== 'bonus' || ['cena', 'ligado'].includes(e.quando)));

// ---------- na ficha ----------
export const LISTAS = ['classePropria', 'trilhaPropria', 'origemPropria', 'habilidadesProprias', 'poderes', 'itens', 'protecoes', 'armas'];
// O que a ficha tem de cada lugar. Trilha e origem próprias: só enquanto estão em uso, e a trilha só o que já foi alcançado
export const daLista = (f, lista) => (lista === 'trilhaPropria' ? (f.trilha === 'propria' && trilhaDaFicha(f)?.habilidades.filter(h => trilhaLiberada(f, h.nivel)).map(h => f.trilhaPropria.habilidades.find(x => x.uid === h.uid))) || []
  : lista === 'classePropria' ? (classeNova(f)?.habilidades || []).filter(h => h.nome && nivelAlcancado(f, h.nivel))
  : lista === 'origemPropria' ? (f.origem === 'propria' && origemAtiva(f) ? [f.origemPropria] : []) : f[lista] || []);
export const fontes = f => LISTAS.flatMap(lista => daLista(f, lista).filter(x => x.mecanica && (lista !== 'habilidadesProprias' || habilidadeVale(f, x))).map(x => ({ lista, x, m: x.mecanica })));
const emUso = (lista, x) => (lista === 'itens' ? x.qtd > 0 && (x.ativo || x.escrito) : lista === 'protecoes' ? x.vestida : true);
export const temMachucado = f => fontes(f).some(({ m }) => m.efeitos.some(e => e.quando === 'machucado'));
export function passivosMecanica(f, machucado) {
  return fontes(f).flatMap(({ lista, x, m }) => {
    const cena = (f.efeitos || []).some(e => e.mec === x.uid), vale = { sempre: emUso(lista, x), machucado: machucado && emUso(lista, x), ligado: m.ligado, cena };
    const l = m.efeitos.filter(e => e.faz === 'bonus' && vale[e.quando]); if (!l.length) return [];
    const ef = { fonte: x.nome, pericia: {}, atr: {} };
    for (const e of l) { const [k, alvo] = e.alvo.split(':'), o = k === 'pericia' ? ef.pericia : k === 'atributo' ? ef.atr : ef, c = alvo || k; o[c] = (o[c] || 0) + e.valor; }
    return [ef];
  });
}
export function zerarUsos(f, por) { for (const { m } of fontes(f)) if (m.usos.por === por) m.gastos = 0; }
