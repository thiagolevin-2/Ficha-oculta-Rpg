// modificacao.js — modificação ou maldição de homebrew. Fica guardada na própria arma ou proteção (item.modsProprias), por isso viaja com a ficha.
import { MODIFICACAO } from './catalogo.js?v=0.84.2';
import { comMecanica, formulaCerta } from './mecanica.js?v=0.84.2';
import { uid } from './util.js?v=0.84.2';

const txt = (v, m) => (typeof v === 'string' ? v : '').slice(0, m), int = (v, [min, max]) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0; };
export const ONDE = [['arma', 'Qualquer arma'], ['corpo', 'Armas corpo a corpo'], ['distancia', 'Armas de arremesso e disparo'], ['fogo', 'Armas de fogo'], ['protecao', 'Qualquer proteção'], ['leve', 'Proteções leves'], ['pesada', 'Proteções pesadas'], ['escudo', 'Escudos']];
export const MALDICAO = [['', 'Não, é modificação comum'], ['conhecimento', 'Sim, de Conhecimento'], ['energia', 'Sim, de Energia'], ['morte', 'Sim, de Morte'], ['sangue', 'Sim, de Sangue']];
export const NUMEROS = { ataque: [-10, 20], dano: [-20, 50], dados: [0, 5], margem: [-5, 10], mult: [0, 3], defesa: [-10, 20], rd: [0, 20], espacos: [-5, 5] };
const DE_ARMA = ['ataque', 'dano', 'dados', 'danoDados', 'multiplica', 'margem', 'mult'], DE_PROTECAO = ['defesa', 'rd'];
const ehDeArma = onde => ['arma', 'corpo', 'distancia', 'fogo'].includes(onde);
export const cabeMod = (k, d) => !(ehDeArma(d.onde) ? DE_PROTECAO : DE_ARMA).includes(k);
// uso da arma (corpo, arremesso, disparo, fogo) ou peso da proteção
export const serveEm = (onde, chave) => ({ arma: ['corpo', 'arremesso', 'disparo', 'fogo'], distancia: ['arremesso', 'disparo'], protecao: ['leve', 'pesada', 'escudo'] }[onde] || [onde]).includes(chave);
export function limparModificacao(m) {
  const d = m?.dados; if (!d || typeof d !== 'object' || !txt(m.nome, 60).trim() || !ONDE.some(([k]) => k === d.onde)) return null;
  const dano = txt(d.danoDados, 20).replace(/\s+/g, ''), n = Object.fromEntries(Object.entries(NUMEROS).map(([k, l]) => [k, cabeMod(k, d) ? int(d[k], l) : 0]));
  return { uid: txt(m.uid, 60) || uid(), hb: txt(m.hb, 60), nome: txt(m.nome, 60), resumo: txt(m.resumo, 2000), ...comMecanica(m),
    dados: { onde: d.onde, maldicao: MALDICAO.some(([k]) => k === d.maldicao) ? d.maldicao : '', ...n, danoDados: cabeMod('danoDados', d) && dano && formulaCerta(dano) ? dano : '', multiplica: d.multiplica === 'sim' ? 'sim' : 'nao' } };
}
// Só acrescenta o campo em quem tem
export const comModsProprias = x => { const l = (Array.isArray(x?.modsProprias) ? x.modsProprias : []).slice(0, 10).map(limparModificacao).filter(Boolean); return l.length ? { modsProprias: l } : {}; };
// Todas as modificações do item (as do catálogo e as de homebrew), no formato do catálogo
export const modsDe = item => [...(item.mods || []).map(id => MODIFICACAO[id]).filter(Boolean),
  ...(item.modsProprias || []).map(m => ({ id: m.uid, nome: m.nome, maldicao: m.dados.maldicao || undefined, ef: { ...m.dados, criticoDados: m.dados.multiplica === 'sim' } }))];
