// armazenamento.js — salva tudo no navegador (localStorage). Sem servidor, sem login.
// Chaves: fichaoculta-fichas (agentes), fichaoculta-mestre (Área do Mestre: a campanha aberta), fichaoculta-campanhas (cartões), fichaoculta-campanha-<id> (fechadas), fichaoculta-tema, fichaoculta-rolagens.
// Várias abas: cada uma lembra o último texto que leu ou gravou; se o do navegador for outro, outra aba mexeu.
import { normalizar } from './regras.js?v=0.84.1';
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
const SOLTOS = ['modelos-itens', 'recebidos', 'elemento', 'animacoes', 'dados-cor', 'dados-visual', 'dados3d', 'dano-medio', 'presencial', 'presencial-mestre', 'tela-acesa'];
export const lerSoltos = () => Object.fromEntries(SOLTOS.map(k => [k, cru('fichaoculta-' + k)]).filter(([, v]) => v != null));
// Grava várias chaves de uma vez (null apaga): ou entra tudo, ou volta como estava
function tudoOuNada(novo) {
  const antes = Object.keys(novo).map(k => [k, cru(k)]), por = (k, v) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
  try { for (const k in novo) por(k, novo[k]); return true; } catch {} // por cima: outra aba nunca vê a lista vazia no meio da troca
  try { for (const k in novo) localStorage.removeItem(k); for (const k in novo) por(k, novo[k]); return true; } // sem espaço para as duas versões: apaga antes
  catch { for (const [k] of antes) localStorage.removeItem(k); for (const [k, v] of antes) por(k, v); return false; }
}
export function restaurarTudo({ fichas, mestre, soltos, campanhas }) {
  const novo = { [CHAVE_FICHAS]: JSON.stringify(fichas), 'fichaoculta-mestre': JSON.stringify(mestre) };
  for (const k of SOLTOS) if (typeof soltos?.[k] === 'string') novo['fichaoculta-' + k] = soltos[k];
  for (const c of lerCartoes()) novo[fechada(c?.id)] = null; // as campanhas daqui saem; as do arquivo entram
  const l = (Array.isArray(campanhas?.cartoes) ? campanhas.cartoes : []).filter(c => typeof c?.id === 'string').slice(0, 50); novo[CHAVE_CAMPANHAS] = l.length ? JSON.stringify(l) : null;
  for (const c of l) if (campanhas.fechadas && Object.hasOwn(campanhas.fechadas, c.id)) novo[fechada(c.id)] = JSON.stringify(campanhas.fechadas[c.id]);
  return tudoOuNada(novo);
}
// Campanhas: a aberta é o próprio fichaoculta-mestre; aqui ficam os cartões de todas e o material das fechadas
const CHAVE_CAMPANHAS = 'fichaoculta-campanhas', CHAVE_ANTES = 'fichaoculta-antes-campanhas', fechada = id => 'fichaoculta-campanha-' + id;
export const cartoesCru = () => cru(CHAVE_CAMPANHAS);
export const lerCartoes = () => { const l = ler(CHAVE_CAMPANHAS, []); return Array.isArray(l) ? l : []; };
export const salvarCartoes = l => gravar(CHAVE_CAMPANHAS, l);
export const lerFechada = id => ler(fechada(id), null);
export const temFechada = id => cru(fechada(id)) != null;
export const lerFechadas = () => Object.fromEntries(lerCartoes().map(c => [c?.id, lerFechada(c?.id)]).filter(([, m]) => m));
export function trocarMestre({ mestre, cartoes, fechadas = {} }) {
  const novo = { [CHAVE_CAMPANHAS]: JSON.stringify(cartoes) };
  for (const id in fechadas) novo[fechada(id)] = fechadas[id] && JSON.stringify(fechadas[id]);
  if (mestre) novo['fichaoculta-mestre'] = JSON.stringify(mestre);
  const ok = tudoOuNada(novo); if (ok && mestre) visto['fichaoculta-mestre'] = novo['fichaoculta-mestre'];
  return ok;
}
// Outra aba abriu outra campanha e esta ainda não soube: gravar agora poria o material de uma no lugar da outra
export const mestreTrocado = id => { const t = cru('fichaoculta-mestre'); if (t == null || t === visto['fichaoculta-mestre']) return false; const c = ler('fichaoculta-mestre', null)?.campanha; return !!c && c !== id; };
// Cópia da Área do Mestre de antes das campanhas. Não faz se for deixar o navegador quase cheio (aí o site pede o backup em arquivo).
export function copiaDeAntes() { const t = cru('fichaoculta-mestre'); return !t || (espacoUsado() + t.length < 4_000_000 && gravar(CHAVE_ANTES, { em: Date.now(), mestre: ler('fichaoculta-mestre', null) })); }
export const lerCopiaDeAntes = () => ler(CHAVE_ANTES, null);
export const apagarCopiaDeAntes = () => { try { localStorage.removeItem(CHAVE_ANTES); } catch {} };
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

// ---------- imagens dos mapas: espaço à parte (IndexedDB), bem maior que o das fichas ----------
// O material da campanha guarda só o id da imagem. O id começa com a hora em que ela entrou (base 36).
export const novaImagemId = () => `${Date.now().toString(36)}-${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`;
let banco = null;
const abrirBanco = () => (banco ||= new Promise((ok, erro) => {
  const r = indexedDB.open('fichaoculta-mapas', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('imagens'); r.onsuccess = () => ok(r.result); r.onerror = () => { banco = null; erro(r.error); };
}));
const noBanco = async (modo, fn) => { const b = await abrirBanco(); return new Promise((ok, erro) => { const t = b.transaction('imagens', modo), r = fn(t.objectStore('imagens')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => erro(t.error); }); };
export const guardarImagens = imgs => noBanco('readwrite', l => { for (const id in imgs) l.put(imgs[id], id); }); // ou entram todas, ou nenhuma
export const lerImagem = id => noBanco('readonly', l => l.get(id)).then(v => v || '');
export async function lerImagens(ids) { const r = {}; for (const id of new Set(ids)) { const v = await lerImagem(id); if (v) r[id] = v; } return r; }
// Apaga as que nenhuma campanha usa mais, um dia depois de entrarem (outra aba pode estar criando o mapa agora)
export async function limparImagens() {
  let uso = ''; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k === 'fichaoculta-mestre' || k.startsWith('fichaoculta-campanha-')) uso += localStorage.getItem(k); }
  const sobras = (await noBanco('readonly', l => l.getAllKeys())).filter(id => !uso.includes(id) && !(Date.now() - parseInt(id, 36) < 86_400_000));
  if (sobras.length) await noBanco('readwrite', l => { for (const id of sobras) l.delete(id); });
  return sobras.length;
}
