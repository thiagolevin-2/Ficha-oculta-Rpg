// ficha-homebrews.js — aba HOMEBREWS da ficha: o que é próprio do agente, criar, importar e resolver o que veio do C.R.I.S.
import { ehSobrevivente, niveisTrilha, normalizar } from './regras.js?v=0.57';
import { homebrewsDaFicha } from './cris-homebrew.js?v=0.57';
import { abrirForm, colocarNaFicha, guardarNaColecao, linhasDados, TIPOS_FICHA } from './homebrew.js?v=0.57';
import { botoesMecanica } from './ficha-mecanica.js?v=0.57';
import { textoMecanica } from './mecanica.js?v=0.57';
import { NEX } from './catalogo.js?v=0.57';
import { fecharModal } from './rolagem.js?v=0.57';
import { esc } from './util.js?v=0.57';

export const rotuloNivel = (f, nivel) => (ehSobrevivente(f) ? `Estágio ${nivel}` : `NEX ${NEX[nivel - 1]}%`);
const ref = r => `data-lista="${r.lista}" data-uid="${esc(r.uid)}"`;
function corpo(f, d, { homebrew: h, lista, x }) {
  if (h.tipo === 'Trilha') {
    const ativa = f.trilha === 'propria', niveis = niveisTrilha(f);
    return `${ativa ? '' : '<p class="aviso-regra">Esta trilha não está em uso. Escolha-a em Habilidades › Trilha.</p>'}${h.texto ? `<p class="postit-texto">${esc(h.texto)}</p>` : ''}
      ${x.habilidades.slice(0, niveis.length).map((a, i) => { if (!a.nome) return ''; const tem = ativa && d.trilhaHabs.some(t => t.uid === a.uid && t.liberada);
        return `<div class="hab${tem ? '' : ' trancada'}"><span class="meta"><span class="etiqueta">${esc(rotuloNivel(f, niveis[i]))}</span></span><b>${esc(a.nome)}</b>${a.resumo ? `<p class="postit-texto">${esc(a.resumo)}</p>` : ''}${tem ? botoesMecanica('trilhaPropria', a, false) : a.mecanica ? `<p class="mec-texto"><b>Efeito mecânico:</b> ${esc(textoMecanica(a.mecanica))}</p>` : ''}</div>`; }).join('')}`;
  }
  const l = linhasDados(h).filter(([r]) => r !== 'Efeito mecânico');
  return `${l.length ? `<p style="margin:6px 0">${l.map(([r, v]) => `<b>${esc(r)}:</b> ${esc(v)}`).join(' · ')}</p>` : ''}${h.texto ? `<p class="postit-texto">${esc(h.texto)}</p>` : ''}${lista === 'rituais' ? '' : botoesMecanica(lista, x, false)}`;
}
export function abaHomebrews(f, d) {
  const todos = homebrewsDaFicha(f), pendente = r => f.homebrewsResolver?.includes(r.uid), faltam = todos.filter(pendente), id = `data-ficha="${esc(f.id)}"`;
  const cartao = r => `<article class="painel homebrew-ficha" data-hbf="${esc(r.uid)}"><div class="npc-topo">${r.homebrew.imagem ? `<img class="retrato-mini" src="${esc(r.homebrew.imagem)}" alt="Imagem de ${esc(r.homebrew.nome)}">` : ''}<div class="titulo-secao" style="flex:1;min-width:0"><h3>${esc(r.homebrew.nome)}</h3><span class="etiqueta">${esc(r.homebrew.tipo)}</span></div></div>
    ${corpo(f, d, r)}
    <div class="linha fim" style="margin-top:8px;flex-wrap:wrap">${pendente(r) ? `<button class="btn pequeno sangue" data-acao="hbf-editar" ${ref(r)}>Automatizar</button><button class="btn pequeno" data-acao="hbf-texto" ${ref(r)}>Manter como texto</button>` : `<button class="btn pequeno" data-acao="hbf-editar" ${ref(r)}>Editar</button><button class="btn pequeno" data-acao="hbf-colecao" ${ref(r)}>Guardar na coleção</button>`}<button class="btn pequeno perigo" data-acao="hbf-remover" ${ref(r)}>Remover</button></div></article>`;
  const grupos = TIPOS_FICHA.map(t => [t, todos.filter(r => r.homebrew.tipo === t && !pendente(r))]).filter(([, l]) => l.length);
  return `<section class="painel"><div class="titulo-secao"><h2 class="faixa">Homebrews do agente</h2><span class="contador">${todos.length}</span></div>
    <p class="apagado">Trilhas, poderes, habilidades, rituais, armas, itens e origem criados por você ou pela mesa. O que entra aqui também aparece na aba certa da ficha.</p>
    <div class="linha" style="flex-wrap:wrap"><button class="btn sangue" data-acao="hb-novo" ${id}>+ Criar homebrew</button><button class="btn" data-acao="hb-cris" ${id}>Do C.R.I.S.</button><button class="btn" data-acao="hb-importar" ${id}>Importar arquivo</button><button class="btn" data-acao="hb-colecao" data-tipos="${TIPOS_FICHA.join(',')}">Da minha coleção</button></div></section>
  ${faltam.length ? `<section class="painel" style="margin-top:14px"><div class="titulo-secao"><h2 class="faixa sangue">Vieram do C.R.I.S.: falta resolver</h2><span class="contador erro">${faltam.length}</span></div>
    <p><b>Automatizar</b> abre o formulário para você dizer o que o homebrew faz nas contas. <b>Manter como texto</b> deixa a descrição escrita e só valem os números que já vieram preenchidos.</p>
    <div class="linha" style="margin-bottom:10px"><button class="btn pequeno" data-acao="hbf-textos">Manter todos como texto</button></div><div class="grade c2">${faltam.map(cartao).join('')}</div></section>` : ''}
  ${grupos.map(([t, l]) => `<section style="margin-top:14px"><h2 class="titulo-vermelho">${esc(t)}</h2><div class="grade c2">${l.map(cartao).join('')}</div></section>`).join('') || (faltam.length ? '' : '<p class="vazio">Nenhum homebrew neste agente. Crie um, traga do C.R.I.S. ou use um da sua coleção.</p>')}`;
}
export function acoesHomebrewsFicha(ctx, { f }) {
  const achar = el => homebrewsDaFicha(f()).find(r => r.lista === el.dataset.lista && r.uid === el.dataset.uid);
  const resolvido = uids => { const ficha = f(); ficha.homebrewsResolver = (ficha.homebrewsResolver || []).filter(u => !uids.includes(u)); };
  const gravar = () => { const ficha = f(); Object.assign(ficha, normalizar(ficha)); ctx.salvarFicha(ficha); ctx.render(); };
  return {
    'hbf-editar': el => { const r = achar(el), id = f().id; if (!r) return; const falta = f().homebrewsResolver?.includes(r.uid);
      abrirForm(r.homebrew, false, { naFicha: true, resolver: falta, aba: falta && r.homebrew.tipo !== 'Ritual' ? 'mecanica' : 'descricao', salvar: h => {
        const ficha = ctx.fichas().find(x => x.id === id); if (!ficha) return true;
        const erro = colocarNaFicha(ficha, h, r); if (erro) { ctx.avisar(erro, true); return false; }
        ficha.homebrewsResolver = (ficha.homebrewsResolver || []).filter(u => u !== r.uid);
        Object.assign(ficha, normalizar(ficha)); ctx.salvarFicha(ficha); ctx.render(); return true;
      } }); },
    'hbf-texto': el => { resolvido([el.dataset.uid]); gravar(); },
    'hbf-textos': () => { resolvido([...(f().homebrewsResolver || [])]); gravar(); },
    'hbf-colecao': el => { const r = achar(el); if (r) guardarNaColecao([r.homebrew]); },
    'hbf-remover': el => {
      const r = achar(el), ficha = f(); if (!r || !confirm(`Remover "${r.homebrew.nome}" deste agente?`)) return;
      if (r.lista === 'trilhaPropria') { ficha.efeitos = ficha.efeitos.filter(e => !r.x.habilidades.some(h => h.uid === e.mec)); ficha.trilhaPropria = undefined; if (ficha.trilha === 'propria') ficha.trilha = ''; }
      else if (r.lista === 'origemPropria') { ficha.origem = ''; ficha.origemPropria = {}; }
      else ficha[r.lista] = ficha[r.lista].filter(x => x.uid !== r.uid);
      ficha.efeitos = ficha.efeitos.filter(e => e.mec !== r.uid); resolvido([r.uid]); gravar();
    },
    // depois de importar um agente do C.R.I.S.: abre a aba do agente que tem o que resolver
    'hbf-abrir': el => { fecharModal(); location.hash = `#/agente/${el.dataset.id}`; setTimeout(() => { ctx.estado.ui.aba = 'homebrews'; ctx.render(); }, 0); },
  };
}
