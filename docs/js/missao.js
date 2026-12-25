// missao.js — aba Missão da Área do Mestre: casos (ficha de investigação) e relatórios.
// Tudo aqui é só do mestre: nada vai para a mesa online.
import { esc, uid } from './util.js?v=0.84.2';
import { abrirModal, fecharModal } from './rolagem.js?v=0.84.2';

const txt = (v, m = 200) => (typeof v === 'string' ? v : '').slice(0, m);
const linhas = v => String(v || '').split('\n').map(l => l.trim()).filter(Boolean);
const val = id => document.getElementById(id)?.value || '';
export const RESULTADOS = { aberto: 'Em aberto', sucesso: 'Sucesso', fracasso: 'Fracasso' };
export const SUB_MISSAO = [['casos', 'Casos'], ['relatorios', 'Relatórios'], ['notas', 'Anotações']];

const itens = v => (Array.isArray(v) ? v : []).filter(x => txt(x?.texto).trim()).slice(0, 100).map(x => ({ id: txt(x.id, 60) || uid(), texto: txt(x.texto, 500).trim(), ok: !!x.ok }));
export function normalizarCaso(c) {
  c = c && typeof c === 'object' ? c : {};
  return { id: txt(c.id, 60) || uid(), nome: txt(c.nome, 120).trim() || 'Caso sem nome', resumo: txt(c.resumo, 6000), objetivo: txt(c.objetivo, 2000), perguntas: itens(c.perguntas), pistas: itens(c.pistas) };
}
export function normalizarRelatorio(r) {
  r = r && typeof r === 'object' ? r : {};
  return { id: txt(r.id, 60) || uid(), caso: txt(r.caso, 60), titulo: txt(r.titulo, 120).trim() || 'Missão sem nome', equipe: txt(r.equipe, 120), resultado: Object.hasOwn(RESULTADOS, r.resultado) ? r.resultado : 'aberto',
    agentes: txt(r.agentes, 3000), pistas: txt(r.pistas, 20000), baixas: txt(r.baixas, 3000), resumo: txt(r.resumo, 20000) };
}
// Texto do formulário (uma por linha) → itens. A marca fica com a linha igual; se só o texto dela mudou, com a mesma posição.
export function lerItens(texto, antigos) {
  const novas = linhas(texto), sobra = [...antigos], pega = f => { const i = sobra.findIndex(f); return i < 0 ? null : sobra.splice(i, 1)[0]; };
  const iguais = novas.map(l => pega(a => a.texto === l));
  return itens(novas.map((l, i) => ({ ...(iguais[i] || (novas.length === antigos.length && pega(a => a === antigos[i])) || {}), texto: l })));
}
export const juntarLinhas = (atual, novas) => { const tem = linhas(atual); return [...tem, ...novas.filter(l => l && !tem.includes(l))].join('\n'); };

// ---------- Telas ----------
const listaMarcavel = (c, k, vazio) => c[k].length ? `<ul class="missao-itens">${c[k].map(x => `<li><label class="check"><input type="checkbox" data-acao="mi-marcar" data-id="${esc(c.id)}" data-k="${k}" data-item="${esc(x.id)}" ${x.ok ? 'checked' : ''}><span>${esc(x.texto)}</span></label></li>`).join('')}</ul>` : `<p class="apagado">${vazio}</p>`;
const feitas = l => `${l.filter(x => x.ok).length}/${l.length}`;
const listasDoCaso = c => `<h4 class="titulo-vermelho">Perguntas <small>${feitas(c.perguntas)} respondidas</small></h4>${listaMarcavel(c, 'perguntas', 'Nenhuma pergunta.')}
    <h4 class="titulo-vermelho">Pistas <small>${feitas(c.pistas)} encontradas</small></h4>${listaMarcavel(c, 'pistas', 'Nenhuma pista.')}`;
const bloco = (rotulo, v) => v ? `<p class="linha-stat missao-texto"><b>${rotulo}</b>${esc(v)}</p>` : '';
export function telaCasos(m) {
  return `<div class="linha" style="margin-bottom:12px"><button class="btn sangue" data-acao="mi-caso-novo">+ Novo caso</button></div>
  ${m.casos.length ? `<div class="grade c2">${m.casos.map(c => `<article class="ameaca-bloco caso"><h3>${esc(c.nome)}</h3>
    ${bloco('Resumo', c.resumo)}${bloco('Objetivo', c.objetivo)}${listasDoCaso(c)}
    <div class="linha" style="margin-top:8px"><input id="mi-pista-${esc(c.id)}" maxlength="500" placeholder="Nova pista" aria-label="Nova pista de ${esc(c.nome)}" style="flex:1"><button class="btn pequeno" data-acao="mi-pista" data-id="${esc(c.id)}">Adicionar</button></div>
    <div class="linha fim" style="margin-top:10px;flex-wrap:wrap"><button class="btn pequeno sangue" data-acao="mi-rel-novo" data-caso="${esc(c.id)}">Fazer relatório</button><button class="btn pequeno" data-acao="mi-caso-editar" data-id="${esc(c.id)}">Editar</button><button class="btn pequeno perigo" data-acao="mi-caso-apagar" data-id="${esc(c.id)}">Apagar</button></div>
  </article>`).join('')}</div>` : '<p class="vazio">Nenhum caso. Crie um com o resumo, o objetivo, as perguntas a responder e as pistas. Durante a sessão, marque o que os agentes encontrarem.</p>'}`;
}
export function telaRelatorios(m) {
  return `<div class="linha" style="margin-bottom:12px"><button class="btn sangue" data-acao="mi-rel-novo" data-caso="">+ Novo relatório</button></div>
  ${m.relatorios.length ? `<div class="grade c2">${m.relatorios.map(r => { const caso = m.casos.find(c => c.id === r.caso); return `<article class="ameaca-bloco relatorio"><div class="titulo-secao"><h3>${esc(r.titulo)}</h3><span class="etiqueta resultado-${r.resultado}">${RESULTADOS[r.resultado]}</span></div>
    ${caso ? `<p class="apagado" style="margin:0">Caso: ${esc(caso.nome)}</p>` : ''}
    ${bloco('Equipe', r.equipe)}${bloco('Agentes', linhas(r.agentes).join(' · '))}${bloco('Pistas', r.pistas)}${bloco('Baixas', r.baixas)}${bloco('Resumo', r.resumo)}
    <div class="linha fim" style="margin-top:10px;flex-wrap:wrap"><button class="btn pequeno" data-acao="mi-rel-editar" data-id="${esc(r.id)}">Editar</button><button class="btn pequeno perigo" data-acao="mi-rel-apagar" data-id="${esc(r.id)}">Apagar</button></div>
  </article>`; }).join('')}</div>` : '<p class="vazio">Nenhum relatório. Em um caso, "Fazer relatório" já traz os agentes e as pistas encontradas.</p>'}`;
}
// Janela flutuante do Escudo: marcar pistas sem sair do combate
export const janelaMissao = m => m.casos.length ? m.casos.map(c => `<details data-guardar-aberto="caso-${esc(c.id)}"><summary><b>${esc(c.nome)}</b> <small class="apagado">${feitas(c.pistas)} pistas</small></summary>${listasDoCaso(c)}</details>`).join('') : '<p class="apagado">Nenhum caso. Crie na aba Missão.</p>';
const campo = (id, rot, v, dica = '', alto = 80) => `<label class="campo"><span>${rot}</span><textarea id="${id}" placeholder="${dica}" style="min-height:${alto}px">${esc(v)}</textarea></label>`;
const nomeCurto = (id, rot, v) => `<label class="campo"><span>${rot}</span><input id="${id}" maxlength="120" value="${esc(v)}"></label>`;
const rodape = acao => `<button class="btn fantasma" data-acao="fechar-modal">Cancelar</button><button class="btn sangue" data-acao="${acao}">Salvar</button>`;
const oculto = (id, v) => `<input type="hidden" id="${id}" value="${esc(v)}">`;
const emLinhas = l => l.map(x => x.texto).join('\n');
function formCaso(c, novo) {
  abrirModal(novo ? 'Novo caso' : `Editar · ${c.nome}`, `${nomeCurto('mi-nome', 'Nome do caso', novo ? '' : c.nome)}${campo('mi-resumo', 'Resumo', c.resumo, 'O que aconteceu')}${campo('mi-objetivo', 'Objetivo', c.objetivo, 'O que a Ordem quer dos agentes', 60)}
    ${campo('mi-perguntas', 'Perguntas a responder (uma por linha)', emLinhas(c.perguntas), 'Quem fez o ritual?')}${campo('mi-pistas', 'Pistas (uma por linha)', emLinhas(c.pistas), 'Diário queimado no porão', 120)}${oculto('mi-id', novo ? '' : c.id)}`, rodape('mi-caso-salvar'), true);
}
function formRelatorio(m, r, novo) {
  abrirModal(novo ? 'Novo relatório' : `Editar · ${r.titulo}`, `<div class="grade c2">${nomeCurto('mr-titulo', 'Missão', r.titulo)}${nomeCurto('mr-equipe', 'Equipe', r.equipe)}
    <label class="campo"><span>Caso</span><select id="mr-caso"><option value="">Nenhum</option>${m.casos.map(c => `<option value="${esc(c.id)}" ${r.caso === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>
    <label class="campo"><span>Resultado</span><select id="mr-resultado">${Object.entries(RESULTADOS).map(([id, n]) => `<option value="${id}" ${r.resultado === id ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="linha" style="margin:8px 0"><button class="btn pequeno" data-acao="mi-rel-puxar">Puxar agentes e pistas</button><small class="apagado">Acrescenta o que faltar, sem apagar o que você escreveu.</small></div>
    ${campo('mr-agentes', 'Agentes (um por linha)', r.agentes)}${campo('mr-pistas', 'Pistas encontradas', r.pistas)}${campo('mr-baixas', 'Baixas', r.baixas, 'Mortos, feridos e desaparecidos', 60)}${campo('mr-resumo', 'Resumo', r.resumo, 'Como a missão terminou', 120)}${oculto('mr-id', novo ? '' : r.id)}`, rodape('mi-rel-salvar'), true);
}

// ---------- Ações ----------
// pegar(): a Área do Mestre atual (muda ao restaurar um backup) · agentes(): nomes de quem está jogando
export function acoesMissao({ pegar, att, agentes }) {
  const caso = id => pegar().casos.find(c => c.id === id), relatorio = id => pegar().relatorios.find(r => r.id === id);
  const achadas = id => (caso(id)?.pistas || []).filter(p => p.ok).map(p => p.texto);
  const guardar = (lista, x) => { const i = lista.findIndex(y => y.id === x.id); if (i >= 0) lista[i] = x; else lista.unshift(x); fecharModal(); att(); };
  return {
    'mi-sub': el => { pegar().missao = el.dataset.sub; att(); },
    'mi-caso-novo': () => formCaso(normalizarCaso({}), true),
    'mi-caso-editar': el => { const c = caso(el.dataset.id); if (c) formCaso(c); },
    'mi-caso-salvar': () => { const id = val('mi-id'), velho = caso(id);
      guardar(pegar().casos, normalizarCaso({ id, nome: val('mi-nome'), resumo: val('mi-resumo'), objetivo: val('mi-objetivo'), perguntas: lerItens(val('mi-perguntas'), velho?.perguntas || []), pistas: lerItens(val('mi-pistas'), velho?.pistas || []) })); },
    'mi-caso-apagar': el => { const c = caso(el.dataset.id), m = pegar(); if (!c || !confirm(`Apagar o caso "${c.nome}"? Os relatórios dele continuam.`)) return; m.casos = m.casos.filter(x => x !== c); att(); },
    'mi-marcar': el => { const x = caso(el.dataset.id)?.[el.dataset.k]?.find(y => y.id === el.dataset.item); if (!x) return; x.ok = el.checked; att(); },
    'mi-pista': el => { const c = caso(el.dataset.id), texto = val(`mi-pista-${el.dataset.id}`).trim(); if (!c || !texto) return; c.pistas = itens([...c.pistas, { texto }]); att(); },
    'mi-rel-novo': el => { const c = caso(el.dataset.caso); formRelatorio(pegar(), normalizarRelatorio({ caso: c?.id, titulo: c?.nome, agentes: agentes().join('\n'), pistas: achadas(c?.id).join('\n') }), true); },
    'mi-rel-editar': el => { const r = relatorio(el.dataset.id); if (r) formRelatorio(pegar(), r); },
    'mi-rel-puxar': () => { const a = document.getElementById('mr-agentes'), p = document.getElementById('mr-pistas'); a.value = juntarLinhas(a.value, agentes()); p.value = juntarLinhas(p.value, achadas(val('mr-caso'))); },
    'mi-rel-salvar': () => { const m = pegar(); m.missao = 'relatorios'; guardar(m.relatorios, normalizarRelatorio({ id: val('mr-id'), caso: val('mr-caso'), titulo: val('mr-titulo'), equipe: val('mr-equipe'), resultado: val('mr-resultado'), agentes: val('mr-agentes'), pistas: val('mr-pistas'), baixas: val('mr-baixas'), resumo: val('mr-resumo') })); },
    'mi-rel-apagar': el => { const r = relatorio(el.dataset.id), m = pegar(); if (!r || !confirm(`Apagar o relatório "${r.titulo}"?`)) return; m.relatorios = m.relatorios.filter(x => x !== r); att(); },
  };
}
