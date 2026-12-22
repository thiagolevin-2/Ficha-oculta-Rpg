// armazenamento.js — salva tudo no navegador (localStorage). Sem servidor, sem login.
// Chaves: fichaoculta-fichas (agentes), fichaoculta-mestre (Área do Mestre), fichaoculta-tema, fichaoculta-rolagens.
// Várias abas: cada uma lembra o último texto que leu ou gravou; se o do navegador for outro, outra aba mexeu.
import { normalizar } from './regras.js?v=0.61';
const CHAVE_FICHAS = 'fichaoculta-fichas';
const ler = (k, padrao) => { try { const v = localStorage.getItem(k); return v == null ? padrao : JSON.parse(v); } catch { return padrao; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { console.warn('Não consegui salvar', e); return false; } };

const visto = {}; // chave → último texto conhecido por esta aba
const cru = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lembrar = k => { visto[k] = cru(k); return ler(k, null); };
const salvarVisto = (k, v) => { const ok = gravar(k, v); if (ok) visto[k] = cru(k); return ok; };
// O que outra aba gravou, ou null se nada mudou (dados apagados ou estragados não derrubam o que está aberto aqui)
const deFora = k => { const t = cru(k); if (t == null || t === visto[k]) return null; visto[k] = t; return ler(k, null); };
export const LIMITE_FICHAS = 200;
const limpar = l => (Array.isArray(l) ? l.slice(0, LIMITE_FICHAS).map(normalizar) : []);
export const carregarFichas = () => limpar(lembrar(CHAVE_FICHAS));
export const fichasDeFora = () => { const l = deFora(CHAVE_FICHAS); return Array.isArray(l) ? limpar(l) : null; };
export const salvarFichas = fichas => salvarVisto(CHAVE_FICHAS, fichas);
// Lixeira de agentes: 30 dias, até 20
const CHAVE_LIXEIRA = 'fichaoculta-lixeira';
export const lerLixeira = () => { const l = ler(CHAVE_LIXEIRA, []); return (Array.isArray(l) ? l : []).filter(x => x?.ficha && Date.now() - x.em < 30 * 86_400_000).slice(0, 20); };
export const salvarLixeira = l => gravar(CHAVE_LIXEIRA, l.slice(0, 20));
export const lerCopia = () => ler('fichaoculta-copia', null); // { feito, lembrar }: backup
export const salvarCopia = c => gravar('fichaoculta-copia', c);
// Backup completo: além das fichas e do mestre, os modelos de item, os homebrews à espera e as preferências
const SOLTOS = ['modelos-itens', 'recebidos', 'elemento', 'animacoes', 'dados-cor', 'dados-visual', 'dados3d', 'dano-medio'];
export const lerSoltos = () => Object.fromEntries(SOLTOS.map(k => [k, cru('fichaoculta-' + k)]).filter(([, v]) => v != null));
export function restaurarTudo({ fichas, mestre, soltos }) {
  const novo = { [CHAVE_FICHAS]: JSON.stringify(fichas), 'fichaoculta-mestre': JSON.stringify(mestre) };
  for (const k of SOLTOS) if (typeof soltos?.[k] === 'string') novo['fichaoculta-' + k] = soltos[k];
  const antes = Object.keys(novo).map(k => [k, cru(k)]), por = (k, v) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
  try { for (const k in novo) localStorage.removeItem(k); for (const k in novo) por(k, novo[k]); return true; }
  catch { for (const [k] of antes) localStorage.removeItem(k); for (const [k, v] of antes) por(k, v); return false; }
}
const CHAVE_MODELOS_ITENS = 'fichaoculta-modelos-itens';
export function carregarModelosItens() {
  const itens = ler(CHAVE_MODELOS_ITENS, []);
  if (!Array.isArray(itens)) return [];
  return itens.slice(0, 120).flatMap(item => item?.nome && item?.uid ? normalizar({ itens: [item] }).itens : []);
}
export const salvarModelosItens = itens => gravar(CHAVE_MODELOS_ITENS, itens.slice(0, 120));
export const carregarMestre = () => lembrar('fichaoculta-mestre');
export const mestreDeFora = () => deFora('fichaoculta-mestre');
export const salvarMestre = m => salvarVisto('fichaoculta-mestre', m);
// A escolha é estética, global e independente da afinidade do personagem.
const ELEMENTOS_VISUAIS_VALIDOS = ['sangue', 'morte', 'conhecimento', 'energia', 'medo'];
export const carregarElemento = () => {
  try { const e = localStorage.getItem('fichaoculta-elemento'); return ELEMENTOS_VISUAIS_VALIDOS.includes(e) ? e : 'sangue'; }
  catch { return 'sangue'; }
};
// Animações: 'sistema' (segue o "reduzir movimento" do sistema) ou 'sempre' (ligadas mesmo assim)
export const carregarAnimacoes = () => {
  try { return localStorage.getItem('fichaoculta-animacoes') === 'sistema' ? 'sistema' : 'sempre'; }
  catch { return 'sempre'; }
};
export const salvarAnimacoes = v => { try { localStorage.setItem('fichaoculta-animacoes', v === 'sempre' ? 'sempre' : 'sistema'); } catch {} };
export const salvarElemento = e => { if (!ELEMENTOS_VISUAIS_VALIDOS.includes(e)) return; try { localStorage.setItem('fichaoculta-elemento', e); } catch {} };
export const carregarRolagens = () => { const r = ler('fichaoculta-rolagens', []); return Array.isArray(r) ? r.slice(0, 60) : []; };
export const salvarRolagens = r => gravar('fichaoculta-rolagens', r.slice(0, 60));
export function espacoUsado() {
  try { let t = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('fichaoculta-')) t += (localStorage.getItem(k) || '').length; } return t; } catch { return 0; }
}
