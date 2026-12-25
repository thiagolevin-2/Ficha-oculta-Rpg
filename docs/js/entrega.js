// entrega.js — o mestre entrega um item, uma arma ou uma proteção direto no inventário de um jogador da mesa online.
import { ARMAS, ITENS_CATALOGO, PROTECOES } from './catalogo.js?v=0.84.1';
import { novoDoCatalogo } from './ficha-inventario.js?v=0.84.1';
import { colocarNaFicha, noLivro, normalizarHomebrew, paraFicha } from './homebrew.js?v=0.84.1';
import { normalizar } from './regras.js?v=0.84.1';
import { abrirModal } from './rolagem.js?v=0.84.1';
import { esc, inteiro, semAcento, uid } from './util.js?v=0.84.1';

const LISTAS = { itens: ['Itens', ITENS_CATALOGO, 120], armas: ['Armas', ARMAS, 40], protecoes: ['Proteções', PROTECOES, 10] };
const TIPOS = ['Arma', 'Proteção', 'Item', 'Munição', 'Item amaldiçoado'];

export function janelaEntregar(peer, nome) {
  const cartao = (attrs, x, sub) => `<button class="cartao" data-acao="m-j-item-dar" data-peer="${esc(peer)}" ${attrs} data-busca="${esc(semAcento(`${x.nome} ${x.resumo || ''}`))}"><b>${esc(x.nome)}</b><small>${esc(sub)}</small></button>`;
  const grupo = (titulo, cartoes) => (cartoes.length ? `<h3 class="titulo-vermelho">${titulo}</h3><div class="cartoes">${cartoes.join('')}</div>` : '');
  abrirModal(`Entregar item · ${nome}`, `<div class="grade c2"><label class="campo"><span>Procurar</span><input type="search" placeholder="Nome do item" data-filtro-modal autofocus></label><label class="campo"><span>Quantidade (só itens)</span><input type="number" id="entrega-qtd" min="1" max="99" value="1"></label></div>
    <p class="apagado">Um clique entrega. Chega guardado no inventário: quem joga decide se equipa.</p>
    ${grupo('Do livro de homebrews', noLivro(...TIPOS).map(h => cartao(`data-hb="${esc(h.id)}"`, h, h.tipo)))}
    ${Object.entries(LISTAS).map(([lista, [titulo, l]]) => grupo(titulo, l.map((x, i) => [x, i]).sort((a, b) => a[0].nome.localeCompare(b[0].nome, 'pt')).map(([x, i]) => cartao(`data-lista="${lista}" data-i="${i}"`, x, x.dano ? `dano ${x.dano}` : lista === 'protecoes' ? `Defesa +${x.defesa}` : x.grupo || 'Item')))).join('')}`, '', true);
}
// O comando que vai para o jogador
export function comandoEntrega({ hb, lista, i }) {
  const qtd = inteiro(document.getElementById('entrega-qtd')?.value, 1, 99, 1);
  if (hb) { const h = noLivro(...TIPOS).find(x => x.id === hb); return h && { nome: h.nome, cmd: { acao: 'item', homebrew: { ...h, secreto: false }, qtd } }; }
  const x = LISTAS[lista]?.[1][Number(i)];
  return x && { nome: x.nome, cmd: { acao: 'item', lista, item: lista === 'itens' ? novoDoCatalogo(x) : { ...x }, qtd } };
}
// No navegador do jogador: tudo passa pelo normalizar. Devolve { nome } ou { erro }, ou null se não era um item
export function receberItem(ficha, cmd) {
  let lista = cmd.lista;
  if (cmd.homebrew) {
    const h = normalizarHomebrew(cmd.homebrew); if (!TIPOS.includes(h.tipo) || !h.dados) return null;
    const erro = colocarNaFicha(ficha, h); if (erro) return { erro };
    lista = paraFicha(h).lista;
  } else {
    if (!Object.hasOwn(LISTAS, lista) || typeof cmd.item?.nome !== 'string' || !cmd.item.nome) return null;
    if (ficha[lista].length >= LISTAS[lista][2]) return { erro: `esta ficha já tem o máximo de ${LISTAS[lista][2]} desse tipo.` };
    ficha[lista].push({ ...cmd.item, uid: uid() });
  }
  const novo = ficha[lista].at(-1), qtd = inteiro(cmd.qtd, 1, 99, 1);
  if (lista === 'protecoes') novo.vestida = false;
  if (lista === 'itens') { novo.ativo = false; novo.escrito = false; if (qtd > 1) novo.qtd = qtd; }
  Object.assign(ficha, normalizar(ficha));
  return { nome: `${ficha[lista].at(-1).nome}${lista === 'itens' && qtd > 1 ? ` (${qtd})` : ''}` };
}
