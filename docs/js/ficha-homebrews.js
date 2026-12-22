// ficha-homebrews.js — aba HOMEBREWS da ficha: o que é próprio do agente, criar, importar e resolver o que veio do C.R.I.S.
import { ehSobrevivente, niveisTrilha, normalizar } from './regras.js?v=0.61';
import { classeNova, faltaDizer, nivelAlcancado, habilidadeVale, textoNatureza } from './natureza.js?v=0.61';
import { classificar, homebrewsDaFicha, responderHomebrew } from './cris-homebrew.js?v=0.61';
import { abaHomebrew, abrirForm, botaoEnviar, colocarNaFicha, guardarNoLivro, linhasDados, modificacoesDosItens, TIPOS_FICHA } from './homebrew.js?v=0.61';
import { botoesMecanica } from './ficha-mecanica.js?v=0.61';
import { textoMecanica } from './mecanica.js?v=0.61';
import { NEX } from './catalogo.js?v=0.61';
import { enviarHomebrew } from './mesa.js?v=0.61';
import { pegarMestre } from './mestre.js?v=0.61';
import { fecharModal } from './rolagem.js?v=0.61';
import { esc } from './util.js?v=0.61';

export const rotuloNivel = (f, nivel) => (ehSobrevivente(f) ? `Estágio ${nivel}` : `NEX ${NEX[nivel - 1]}%`);
const ref = r => `data-lista="${r.lista}" data-uid="${esc(r.uid)}"`;
function corpo(f, d, { homebrew: h, lista, x }) {
  if (h.tipo === 'Trilha') {
    const ativa = f.trilha === 'propria', niveis = niveisTrilha(f);
    return `${ativa ? '' : '<p class="aviso-regra">Esta trilha não está em uso. Escolha-a em Habilidades › Trilha.</p>'}${h.texto ? `<p class="postit-texto">${esc(h.texto)}</p>` : ''}
      ${x.habilidades.slice(0, niveis.length).map((a, i) => { if (!a.nome) return ''; const tem = ativa && d.trilhaHabs.some(t => t.uid === a.uid && t.liberada);
        return `<div class="hab${tem ? '' : ' trancada'}"><span class="meta"><span class="etiqueta">${esc(rotuloNivel(f, niveis[i]))}</span></span><b>${esc(a.nome)}</b>${a.resumo ? `<p class="postit-texto">${esc(a.resumo)}</p>` : ''}${tem ? botoesMecanica('trilhaPropria', a, false) : a.mecanica ? `<p class="mec-texto"><b>Efeito mecânico:</b> ${esc(textoMecanica(a.mecanica))}</p>` : ''}</div>`; }).join('')}`;
  }
  if (h.tipo === 'Classe') {
    const ativa = !!classeNova(f);
    return `${ativa ? '' : '<p class="aviso-regra">Esta classe não está em uso: o agente mudou de classe. Edite e salve para voltar a ela.</p>'}<p style="margin:6px 0">${linhasDados(h).filter(([r]) => !/^(Efeito mecânico|Quantas habilidades|Habilidade \d|A partir de|O que a habilidade)/.test(r)).map(([r, v]) => `<b>${esc(r)}:</b> ${esc(v)}`).join(' · ')}</p>${h.texto ? `<p class="postit-texto">${esc(h.texto)}</p>` : ''}
      ${x.habilidades.filter(a => a.nome).map(a => { const tem = ativa && nivelAlcancado(f, a.nivel); return `<div class="hab${tem ? '' : ' trancada'}"><span class="meta"><span class="etiqueta">${esc(rotuloNivel(f, a.nivel))}</span></span><b>${esc(a.nome)}</b>${a.resumo ? `<p class="postit-texto">${esc(a.resumo)}</p>` : ''}${tem ? botoesMecanica('classePropria', a, false) : a.mecanica ? `<p class="mec-texto"><b>Efeito mecânico:</b> ${esc(textoMecanica(a.mecanica))}</p>` : ''}</div>`; }).join('')}`;
  }
  const natureza = textoNatureza(x, f), vale = lista !== 'habilidadesProprias' || habilidadeVale(f, x);
  const l = linhasDados(h).filter(([r]) => r !== 'Efeito mecânico' && !(['Habilidade', 'Poder'].includes(h.tipo) && /^(De |Que poder|A partir|Elemento)/.test(r)));
  return `${natureza ? `<p style="margin:6px 0"><span class="etiqueta">${esc(natureza)}</span>${vale ? '' : ' <small class="apagado">ainda não está valendo</small>'}</p>` : ''}${l.length ? `<p style="margin:6px 0">${l.map(([r, v]) => `<b>${esc(r)}:</b> ${esc(v)}`).join(' · ')}</p>` : ''}${h.texto ? `<p class="postit-texto">${esc(h.texto)}</p>` : ''}${botoesMecanica(lista, x, false, !vale)}`;
}
export function abaHomebrews(f, d, ui) {
  const livro = pegarMestre().homebrews, noLivro = ui.homebrews === 'livro', partes = `<div class="condicoes" role="tablist" aria-label="Homebrews" style="margin-bottom:14px">${[['agente', 'Deste agente'], ['livro', `📖 Livro de homebrews (${livro.length})`]].map(([k, n]) => `<button role="tab" data-acao="hbf-parte" data-parte="${k}" aria-selected="${noLivro === (k === 'livro')}" aria-pressed="${noLivro === (k === 'livro')}">${n}</button>`).join('')}</div>`;
  if (noLivro) return `${partes}<p class="apagado">O livro é um só: o que você põe aqui também está no menu <a href="#/homebrews">Livro de homebrews</a> e na área do mestre. <b>Pôr neste agente</b> copia para a ficha.</p>${abaHomebrew(livro, { ficha: f })}`;
  const todos = homebrewsDaFicha(f), pendente = r => f.homebrewsResolver?.includes(r.uid), faltam = todos.filter(pendente), id = `data-ficha="${esc(f.id)}"`;
  const cartao = r => `<article class="painel homebrew-ficha" data-hbf="${esc(r.uid)}"><div class="npc-topo">${r.homebrew.imagem ? `<img class="retrato-mini" src="${esc(r.homebrew.imagem)}" alt="Imagem de ${esc(r.homebrew.nome)}">` : ''}<div class="titulo-secao" style="flex:1;min-width:0"><h3>${esc(r.homebrew.nome)}</h3><span class="etiqueta">${esc(r.homebrew.tipo)}</span></div></div>
    ${corpo(f, d, r)}
    <div class="linha fim" style="margin-top:8px;flex-wrap:wrap">${pendente(r) ? `<button class="btn pequeno sangue" data-acao="hbf-editar" ${ref(r)}>Automatizar</button><button class="btn pequeno" data-acao="hbf-texto" ${ref(r)}>Manter como texto</button>` : `${faltaDizer(r.homebrew) ? `<button class="btn pequeno sangue" data-acao="hbf-dizer" ${ref(r)}>Dizer o que é</button>` : ''}<button class="btn pequeno" data-acao="hbf-editar" ${ref(r)}>Editar</button><button class="btn pequeno" data-acao="hbf-colecao" ${ref(r)}>Guardar no livro</button>${botaoEnviar(`data-acao="hbf-enviar" ${ref(r)}`)}`}<button class="btn pequeno perigo" data-acao="hbf-remover" ${ref(r)}>Remover</button></div></article>`;
  const grupos = TIPOS_FICHA.map(t => [t, todos.filter(r => r.homebrew.tipo === t && !pendente(r))]).filter(([, l]) => l.length);
  return `${partes}<section class="painel"><div class="titulo-secao"><h2 class="faixa">Homebrews do agente</h2><span class="contador">${todos.length}</span></div>
    <p class="apagado">Classes, trilhas, poderes, habilidades, rituais, armas, itens, condições e origem criados por você ou pela mesa. O que entra aqui também aparece na aba certa da ficha.</p>
    <div class="linha" style="flex-wrap:wrap"><button class="btn sangue" data-acao="hb-novo" ${id}>+ Criar homebrew</button><button class="btn" data-acao="hb-cris" ${id}>Do C.R.I.S.</button><button class="btn" data-acao="hb-importar" ${id}>Importar arquivo</button><button class="btn" data-acao="hbf-parte" data-parte="livro">Do livro de homebrews</button></div></section>
  ${faltam.length ? `<section class="painel" style="margin-top:14px"><div class="titulo-secao"><h2 class="faixa sangue">Vieram do C.R.I.S.: falta resolver</h2><span class="contador erro">${faltam.length}</span></div>
    <p><b>Automatizar</b> abre o formulário para você dizer o que o homebrew faz nas contas. <b>Manter como texto</b> deixa a descrição escrita e só valem os números que já vieram preenchidos.</p>
    <div class="linha" style="margin-bottom:10px"><button class="btn pequeno" data-acao="hbf-textos">Manter todos como texto</button></div><div class="grade c2">${faltam.map(cartao).join('')}</div></section>` : ''}
  ${grupos.map(([t, l]) => `<section style="margin-top:14px"><h2 class="titulo-vermelho">${esc(t)}</h2><div class="grade c2">${l.map(cartao).join('')}</div></section>`).join('') || (faltam.length ? '' : '<p class="vazio">Nenhum homebrew neste agente. Crie um, traga do C.R.I.S. ou use um do livro.</p>')}`;
}
export function acoesHomebrewsFicha(ctx, { f }) {
  const achar = el => homebrewsDaFicha(f()).find(r => r.lista === el.dataset.lista && r.uid === el.dataset.uid);
  const resolvido = uids => { const ficha = f(); ficha.homebrewsResolver = (ficha.homebrewsResolver || []).filter(u => !uids.includes(u)); };
  const gravar = () => { const ficha = f(); Object.assign(ficha, normalizar(ficha)); ctx.salvarFicha(ficha); ctx.render(); };
  // guarda a resposta (pode mudar de lugar: de habilidade para poder, por exemplo) e tira da lista do que falta
  const guardar = (r, h) => { const erro = colocarNaFicha(f(), h, r); if (erro) return ctx.avisar(erro, true); resolvido([r.uid]); fecharModal(); gravar(); };
  return {
    'hbf-dizer': el => { const r = achar(el); if (r) classificar(r.homebrew, { naFicha: true, pronto: h => guardar(r, h) }); },
    'hbf-editar': el => { const r = achar(el), id = f().id; if (!r) return; const falta = f().homebrewsResolver?.includes(r.uid);
      const abrir = h0 => abrirForm(h0, false, { naFicha: true, resolver: falta, aba: falta && !['Ritual', 'Classe', 'Trilha'].includes(h0.tipo) ? 'mecanica' : 'descricao', salvar: h => {
        const ficha = ctx.fichas().find(x => x.id === id); if (!ficha) return true;
        const erro = colocarNaFicha(ficha, h, r); if (erro) { ctx.avisar(erro, true); return false; }
        ficha.homebrewsResolver = (ficha.homebrewsResolver || []).filter(u => u !== r.uid);
        Object.assign(ficha, normalizar(ficha)); ctx.salvarFicha(ficha); ctx.render(); return true;
      } });
      if (falta) classificar(r.homebrew, { naFicha: true, pronto: abrir }); else abrir(r.homebrew); },
    'hbf-texto': el => { const r = achar(el); if (!r) return; if (faltaDizer(r.homebrew)) classificar(r.homebrew, { naFicha: true, pronto: h => guardar(r, h) }); else { resolvido([r.uid]); gravar(); } },
    'hbf-textos': () => {
      const l = homebrewsDaFicha(f()).filter(r => f().homebrewsResolver?.includes(r.uid) && faltaDizer(r.homebrew)), fim = () => { resolvido([...(f().homebrewsResolver || [])]); fecharModal(); gravar(); };
      if (!l.length) return fim();
      classificar(l[0].homebrew, { titulo: l.length > 1 ? `O que são estas ${l.length} habilidades?` : '', texto: l.map(r => r.homebrew.nome).join(' · '), naFicha: true, pronto: dito => { for (const r of l) { const erro = colocarNaFicha(f(), responderHomebrew(r.homebrew, dito.tipo, dito.dados), r); if (erro) return ctx.avisar(`${r.homebrew.nome}: ${erro}`, true); } fim(); } });
    },
    'hbf-parte': el => { ctx.estado.ui.homebrews = el.dataset.parte; ctx.render(); },
    'hbf-colecao': el => { const r = achar(el); if (r) guardarNoLivro([r.homebrew, ...modificacoesDosItens([r.x])]); },
    'hbf-enviar': el => { const r = achar(el); if (r) ctx.avisar(enviarHomebrew(r.homebrew) ? `${r.homebrew.nome} foi para o mestre: ele decide se entra no livro da mesa.` : 'Você não está conectado a uma mesa.'); },
    'hbf-remover': el => {
      const r = achar(el), ficha = f(); if (!r || !confirm(`Remover "${r.homebrew.nome}" deste agente?`)) return;
      if (r.lista === 'classePropria') { ficha.efeitos = ficha.efeitos.filter(e => !r.x.habilidades.some(h => h.uid === e.mec)); ficha.classePropria = undefined; }
      else if (r.lista === 'trilhaPropria') { ficha.efeitos = ficha.efeitos.filter(e => !r.x.habilidades.some(h => h.uid === e.mec)); ficha.trilhaPropria = undefined; if (ficha.trilha === 'propria') ficha.trilha = ''; }
      else if (r.lista === 'origemPropria') { ficha.origem = ''; ficha.origemPropria = {}; }
      else ficha[r.lista] = ficha[r.lista].filter(x => x.uid !== r.uid);
      ficha.efeitos = ficha.efeitos.filter(e => e.mec !== r.uid); resolvido([r.uid]); gravar();
    },
    // depois de importar um agente do C.R.I.S.: abre a aba do agente que tem o que resolver
    'hbf-abrir': el => { fecharModal(); location.hash = `#/agente/${el.dataset.id}`; setTimeout(() => { ctx.estado.ui.aba = 'homebrews'; ctx.render(); }, 0); },
  };
}
