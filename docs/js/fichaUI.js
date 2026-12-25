// Tela da FICHA: monta a página do agente e junta as ações e caixinhas de todas as abas.
// Cada aba fica no seu arquivo (ficha-agente.js, ficha-combate.js, ficha-rituais.js…); as peças comuns, em ficha-base.js.

import { faixaEtaria, PESOS_IDADE, derivar, normalizar, ehSobrevivente, temOpcional, fotoDoEstado } from './regras.js?v=0.84.2';
import { MALDICOES_ARMA, MODOS, NEX, nivelDoNex, ORIGEM, RITUAIS } from './catalogo.js?v=0.84.2';
import { esc, botaoAbrir, recolhida } from './util.js?v=0.84.2';
import { estado } from './ficha-base.js?v=0.84.2';
import { abaAgente, acoesAgente, painelPendencias } from './ficha-agente.js?v=0.84.2';
import { abaCombate, acoesCombate } from './ficha-combate.js?v=0.84.2';
import { abaMacros, abaRolagens, acoesMacros } from './ficha-macros.js?v=0.84.2';
import { abaHabilidades, abaPoderes, acoesPoderes } from './ficha-poderes.js?v=0.84.2';
import { abaRituais, acoesRituais, atualizarEtapaSimbolo, janelaPreviaRitual } from './ficha-rituais.js?v=0.84.2';
import { abaInventario, acoesInventario } from './ficha-inventario.js?v=0.84.2';
import { acoesAliados } from './ficha-aliados.js?v=0.84.2';
import { abaNotas, acoesNotas, atualizarRegras } from './ficha-notas.js?v=0.84.2';
import { classeDaFicha } from './natureza.js?v=0.84.2';
import { abaHomebrews, acoesHomebrewsFicha } from './ficha-homebrews.js?v=0.84.2';
import { acoesMonstruoso } from './ficha-monstruoso.js?v=0.84.2';
import { acoesTrilha } from './ficha-trilha.js?v=0.84.2';
import { acoesMecanica } from './ficha-mecanica.js?v=0.84.2';
import { ABAS, avisosDeRegra, ferramentasFicha } from './ficha-base.js?v=0.84.2';

// ---------- Tela ----------
// O app.js importa daqui: estas vêm de outros arquivos da ficha
export { carregarTextos } from './ficha-base.js?v=0.84.2';
export { filtrarRitualDesconhecido } from './ficha-rituais.js?v=0.84.2';

const corpos = () => ({ agente: abaAgente, combate: abaCombate, rolagens: abaRolagens, macros: (fx, dx) => abaMacros(fx, dx), habilidades: abaHabilidades, poderes: abaPoderes, rituais: abaRituais, inventario: abaInventario, homebrews: abaHomebrews, notas: abaNotas });
const PARA_LER = ['agente', 'combate', 'habilidades', 'poderes', 'rituais', 'inventario', 'homebrews', 'notas'];
// Deixa só o que se lê (papel e link): sem catálogo, condições que não valem e campos vazios; caixa de texto vira texto
function soLeitura(raiz) {
  raiz.querySelector('.caixas-ritual')?.closest('.painel').remove(); // o grimório é o catálogo do jogo, não a ficha
  raiz.querySelectorAll('.ajuda-modo, input[placeholder="qtd"], .condicoes button[aria-pressed="false"]:not([role="tab"])').forEach(x => x.remove());
  for (const x of raiz.querySelectorAll('.campo')) { const c = x.querySelector('input, textarea, select'); if (c && (!c.value || (c.value === '0' && c.dataset.campo?.startsWith('bonus.')))) x.remove(); }
  for (const x of raiz.querySelectorAll('details')) if (x.querySelector('summary + textarea')?.value === '') x.remove();
  for (const x of raiz.querySelectorAll('textarea')) { const p = document.createElement('p'); p.className = 'texto-impresso'; p.textContent = x.value; x.replaceWith(p); }
}
// Imprime todas as abas de uma vez: monta uma cópia só para o papel e tira depois
export function imprimirFicha(f) {
  const d = derivar(f), telas = corpos(), papel = document.createElement('div');
  papel.innerHTML = cabecalho(f, d) + PARA_LER.map(id => `<section class="aba-impressa"><h2>${esc(ABAS.find(([x]) => x === id)[1])}</h2>${telas[id](f, d, {})}</section>`).join('');
  for (const x of papel.querySelectorAll('details')) x.open = true;
  papel.querySelectorAll('[role="tablist"]').forEach(x => x.remove());
  soLeitura(papel); mandarAoPapel(papel);
}
export function mandarAoPapel(papel) {
  document.getElementById('impressao')?.remove(); papel.id = 'impressao';
  document.body.append(papel); document.body.classList.add('imprimindo');
  addEventListener('afterprint', () => { papel.remove(); document.body.classList.remove('imprimindo'); }, { once: true });
  print();
}
// Ficha recebida por link: as mesmas abas, sem nada que mude ou role. Ela não está entre os agentes de quem abriu.
const LIVRES = ['aba', 'mostrar', 'sub-combate'];
export function telaLeitura(f, ui) {
  const d = derivar(f), aba = PARA_LER.includes(ui.aba) ? ui.aba : 'agente', nomeAba = ABAS.find(([id]) => id === aba)[1], molde = document.createElement('template');
  estado.dAtual = d;
  molde.innerHTML = `${cabecalho(f, d)}<div class="ficha-fixa">${barraVitais(f, d, '')}
    ${botaoAbrir('abas', `<span>${esc(nomeAba)}</span><small>trocar de aba</small>`, '<span>Escolha a aba</span><small>fechar</small>')}
    <nav class="abas${recolhida('abas')}" role="tablist" data-guardar-rolagem="abas">${PARA_LER.map(id => `<button role="tab" data-acao="aba" data-aba="${id}" aria-selected="${aba === id}">${ABAS.find(([x]) => x === id)[1]}</button>`).join('')}</nav></div>
    <div class="secao-aba"><span>${esc(nomeAba)}</span><small>SÓ LEITURA</small></div><div class="conteudo-aba">${corpos()[aba](f, d, { subCombate: ui.subCombate })}</div>`;
  soLeitura(molde.content);
  for (const x of molde.content.querySelectorAll('[data-acao]')) if (!LIVRES.includes(x.dataset.acao) || /^Editar/.test(x.textContent)) { if (x.matches('.btn, .icone-btn, [role="tab"]')) x.remove(); else { x.removeAttribute('data-acao'); if (x.tagName === 'BUTTON') x.disabled = true; } }
  for (const x of molde.content.querySelectorAll('input, select')) x.setAttribute('disabled', '');
  return `<div class="pagina pagina-ficha so-leitura">${f.morto ? '<p class="etiqueta alerta" role="status">Agente morto</p>' : ''}
  <section class="painel ficha-recebida"><div><b>Ficha recebida por link, só para leitura</b><p class="apagado">Como estava em ${new Date(f.atualizadoEm).toLocaleDateString('pt-BR')}. Ela não está salva neste navegador.</p></div><button class="btn sangue" data-acao="ver-adicionar">Adicionar aos meus agentes</button></section>
  ${molde.innerHTML}</div>`;
}
export function telaFicha(f, ui, botoes = '') {
  const d = derivar(f);
  estado.dAtual = d;
  const aba = ui.aba || 'agente';
  const corpo = (corpos()[aba] || abaAgente)(f, d, ui);
  return `<div class="pagina pagina-ficha">
  ${f.morto ? '<p class="etiqueta alerta" role="status">Agente morto</p>' : ''}
  <div class="ficha-identificador"><span>DOSSIÊ DE AGENTE / REGISTRO INDIVIDUAL</span><span class="selo">CONFIDENCIAL</span></div>
  ${cabecalho(f, d)}
  <div class="ficha-fixa">${barraVitais(f, d, botoes)}
  ${botaoAbrir('abas', `<span>${esc(ABAS.find(([id]) => id === aba)?.[1] || 'Agente')}</span><small>trocar de aba</small>`, '<span>Escolha a aba</span><small>fechar</small>')}
  <nav class="abas${recolhida('abas')}" role="tablist" data-guardar-rolagem="abas">${ABAS.map(([id, nome]) => `<button role="tab" data-acao="aba" data-aba="${id}" aria-selected="${aba === id}">${nome}</button>`).join('')}</nav></div>
  <div class="secao-aba"><span>${String(ABAS.findIndex(([id]) => id === aba) + 1).padStart(2, '0')} / ${esc(ABAS.find(([id]) => id === aba)?.[1] || 'Agente')}</span><small>ARQUIVO PESSOAL · ALTERAÇÕES SALVAS AUTOMATICAMENTE</small></div>
  <div class="ficha-alertas">${avisosDeRegra(d)}${aba === 'agente' ? painelPendencias(d) : ''}</div>
  <div class="conteudo-aba">${corpo}</div></div>`;
}
// Fica presa no topo junto das abas: os números consultados o tempo todo na sessão
function barraVitais(f, d, botoes) {
  const item = (sigla, nome, cor, v, max) => `<span class="vital" role="img" style="--cor:${cor}" aria-label="${nome}: ${v}${max == null ? '' : ` de ${max}`}"><small>${sigla}</small> <b>${v}</b>${max == null ? '' : `<i>/${max}</i>`}</span>`;
  const n = f.condicoes.length;
  const recursos = d.pd ? item('PD', 'Determinação', 'var(--pd)', d.atual.pd, d.pdMax)
    : item('PE', 'Esforço', 'var(--pe)', d.atual.pe, d.pe) + item('SAN', 'Sanidade', 'var(--san)', d.atual.san, d.san);
  return `<div class="barra-vitais" role="group" aria-label="Resumo do agente">${item('PV', 'Vida', 'var(--pv)', d.atual.pv, d.pv)}${recursos}${item('DEF', 'Defesa', 'var(--linha-forte)', d.defesa)}${n ? `<button class="btn pequeno" data-acao="ver-status">${n} ${n > 1 ? 'condições' : 'condição'}</button>` : ''}${botoes}</div>`;
}
function cabecalho(f, d) {
  const cls = classeDaFicha(f);
  const origem = ORIGEM[f.origem]?.nome || (f.origem === 'propria' ? f.origemPropria.nome || 'Origem própria' : 'Sem origem');
  const foto = fotoDoEstado(f, d);
  return `<header class="ficha-cabeca">
    <button class="retrato" data-acao="retrato" style="${foto ? `background-image:url(${esc(foto)})` : ''}" aria-label="Fotos do agente">${foto ? '' : 'Retrato'}</button>
    <div><h1><input data-campo="nome" id="f-nome" value="${esc(f.nome)}" placeholder="Nome do agente" aria-label="Nome do agente" maxlength="80"></h1>
      <div class="sub-cabeca">
        <span class="etiqueta">${esc(cls.nome)}</span>${d.faixa ? `<span class="etiqueta">${esc(d.faixa.nome)} · ${esc(f.idade)} anos</span>` : ''}${d.trilha ? `<span class="etiqueta">${esc(d.trilha.nome)}</span>` : ''}${ORIGEM[f.origem] ? `<button class="etiqueta etiqueta-origem" data-acao="ver-origem" data-id="${esc(f.origem)}" aria-label="Ler origem ${esc(origem)}">${esc(origem)}</button>` : `<span class="etiqueta">${esc(origem)}</span>`}
        <span class="etiqueta" style="border-color:var(--sangue)">${esc(d.textoNivel)}</span>
        ${ehSobrevivente(f) ? '' : `<span class="etiqueta">${esc(d.patente.nome)}</span>`}
        <span class="etiqueta ${f.modo === 'sah' ? 'sah' : 'lr'}">${esc(MODOS[f.modo].nome)}</span>
      </div></div>
    <div class="linha acoes-cabeca">
      <button class="btn pequeno" data-acao="subir-nivel">${ehSobrevivente(f) ? '+ Estágio' : temOpcional(f, 'patentes') ? '+ Prestígio' : temOpcional(f, 'nivelExp') ? '+ Nível' : '+ NEX'}</button>
      <button class="btn pequeno" data-acao="regras-ficha" title="Modo e regras opcionais desta ficha">Regras</button>
      <button class="btn pequeno" data-acao="exportar-ficha">Exportar</button>
      <button class="btn pequeno" data-acao="compartilhar">Compartilhar</button>
      <button class="btn pequeno fantasma" data-acao="imprimir">Imprimir</button>
    </div></header>`;
}
// Junta as ações de todas as abas (cada aba guarda as suas no próprio arquivo)
export function acoesFicha(ctx) {
  const h = ferramentasFicha(ctx);
  return { ...acoesAgente(ctx, h), ...acoesMacros(ctx, h), ...acoesPoderes(ctx, h), ...acoesCombate(ctx, h), ...acoesNotas(ctx, h), ...acoesInventario(ctx, h), ...acoesAliados(ctx, h), ...acoesRituais(ctx, h), ...acoesMecanica(ctx, h), ...acoesMonstruoso(ctx, h), ...acoesTrilha(ctx, h), ...acoesHomebrewsFicha(ctx, h) };
}
// Caixinhas (checkbox) da ficha
export function checksFicha(ctx) {
  const f = () => ctx.fichaAtual();
  return {
    'conj-etapa': () => atualizarEtapaSimbolo(),
    // Editar arma: escolher a forma do Amaldiçoar Arma já escreve o dano
    'maldicao-tipo': el => { const m = MALDICOES_ARMA.find(x => x.id === el.value); if (m && m.id !== 'propria') document.querySelector('.modal [data-maldicao="dados"]').value = m.dados || ''; },
    'macro-cobrar': el => acoesFicha(ctx)['macro-cobrar'](el),
    'monstro-pele': el => acoesFicha(ctx)['monstro-pele'](el),
    // ritual desconhecido: o botão Conjurar só destrava com as informações confirmadas (SaH p. 117)
    'conj-info': el => { const b = document.querySelector('.modal [data-acao="conjurar-confirmar"][data-desconhecido]'); if (b) b.disabled = !el.checked; },
    // A caixinha do grimório não muda sozinha: abre a pré-visualização, e "Aprender"/"Esquecer" decidem.
    'ritual-catalogo': el => {
      const ficha = f(); const r = RITUAIS.find(x => x.id === el.dataset.id); if (!r) return;
      el.checked = !el.checked;
      janelaPreviaRitual(ficha, derivar(ficha), r);
    },
    'mochila-utilidades': el => { const ficha = f(); ficha.mochilaUtilidades = el.checked ? el.dataset.uid : ''; ctx.salvarFicha(normalizar(ficha)); Object.assign(ficha, normalizar(ficha)); ctx.render(); },
    'afinidade-ativa': el => { const ficha = f(); ficha.afinidadeAtiva = el.checked; ctx.salvarFicha(normalizar(ficha)); Object.assign(ficha, normalizar(ficha)); ctx.render(); },
    'ritual-esquecer': el => { const ficha = f(); const r = ficha.rituais[Number(el.dataset.i)]; if (!confirm(`Esquecer o ritual "${r.nome}"?`)) { el.checked = true; return; } ficha.rituais.splice(Number(el.dataset.i), 1); ctx.salvarFicha(ficha); ctx.render(); },
    'peso-idade': el => {
      const ficha = f(), id = el.dataset.id;
      if (!Object.hasOwn(PESOS_IDADE, id)) return;
      ficha.pesosIdade = el.checked ? [...new Set([...ficha.pesosIdade, id])].slice(0, faixaEtaria(ficha)?.peso || 0) : ficha.pesosIdade.filter(x => x !== id);
      ctx.salvarFicha(ficha); ctx.render(); atualizarRegras(ficha);
    },
    'opcional': el => {
      const ficha = f(), k = el.dataset.k, ligou = el.checked; ficha.opcionais[k] = ligou;
      if (k === 'patentes' && ligou) { ficha.opcionais.determinacao = true; ficha.opcionais.nivelExp = false; }
      if (k === 'nivelExp' && ligou) ficha.opcionais.patentes = false;
      // 1 nível = 5% de NEX (SaH p. 98): quem já evoluiu não volta ao nível 1 ao separar, nem perde os níveis ao juntar de novo
      if (k === 'nivelExp') { if (ligou) ficha.nivel = Math.max(ficha.nivel, nivelDoNex(ficha.nex)); else ficha.nex = Math.max(ficha.nex, NEX[ficha.nivel - 1]); }
      if ((k === 'nivelExp' || k === 'patentes') && ligou && ficha.nex > 5 && !ficha.nexExposicao
        && confirm(`Este agente está em NEX ${ficha.nex}%${k === 'nivelExp' ? ` e fica no nível ${ficha.nivel}` : ''}. E a exposição ao paranormal, começa em quanto?\n\nOK: ${ficha.nex}%, mantendo o que ele já viveu.\nCancelar: 0%, como um personagem novo.`)) ficha.nexExposicao = ficha.nex;
      const n = normalizar(ficha); Object.assign(ficha, n); ctx.salvarFicha(ficha); ctx.render(); atualizarRegras(ficha);
    },
  };
}
