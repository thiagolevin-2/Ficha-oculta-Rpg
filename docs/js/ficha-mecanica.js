// ficha-mecanica.js — efeito mecânico: o editor (aba do homebrew e janela na ficha) e o botão Usar.
import { derivar, normalizar } from './regras.js?v=0.83';
import { marcarCondicao, recuperar, sofrerDano } from './combate.js?v=0.83';
import { ACAO, ALCANCE, ALVOS, CONTADOS, CUSTOS, DT_COM, EM, ESCALA, FAZ, FORMAS, LISTAS, PASSA, QUANDO, RESISTE, SOZINHOS, aoUsar, daLista, fatorDe, USOS, efeitoValido, fontes, naForma, normalizarMecanica, temUso, textoEfeito, textoMecanica, textoResiste, textoUsos, zerarUsos } from './mecanica.js?v=0.83';
import { abrirModal, fecharModal, rolarDanoUI } from './rolagem.js?v=0.83';
import { gastar } from './ficha-base.js?v=0.83';
import { esc, uid } from './util.js?v=0.83';

// ---------- editor ----------
// opção com um terceiro valor entra no grupo com esse nome
const ops = (l, v) => l.map(([k, n, g], i) => `${g && g !== l[i - 1]?.[2] ? `<optgroup label="${esc(g)}">` : ''}<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>${g && g !== l[i + 1]?.[2] ? '</optgroup>' : ''}`).join('');
const sel = (k, rot, l, v) => `<label class="campo"><span>${rot}</span><select data-mec="${k}">${ops(l, v)}</select></label>`;
const semAlvo = { bonus: 'Em quê', dados: 'Em quê', treina: 'Qual perícia', prof: 'Com o quê', dano: 'Tipo de dano', cura: 'O que recupera', pvTemp: 'O que dá', condicao: 'Condição', tira: 'Condição' };
function linha(e, i, tipo) {
  const faz = ALVOS[e.faz] ? e.faz : 'bonus', dados = ['dano', 'cura', 'pvTemp'].includes(faz);
  return `<fieldset class="mec-linha" data-mec-linha><legend>Efeito ${i + 1}</legend>${sel('faz', 'O que faz', FAZ.filter(([k]) => tipo !== 'ritual' || !['treina', 'prof'].includes(k)), faz)}
    ${sel('alvo', semAlvo[faz], ALVOS[faz], e.alvo)}
    ${dados ? `<label class="campo"><span>Quanto</span><input data-mec="formula" maxlength="40" value="${esc(e.formula ?? '')}" placeholder="ex.: 2d6+3"></label>${sel('vezes', 'Somar também', ESCALA.map(([k, n]) => [k, k.startsWith('nivel') ? `+1 a ${n}` : n]), e.vezes)}` : ''}
    ${faz === 'bonus' || faz === 'dados' ? `<label class="campo"><span>${faz === 'dados' ? 'Quantos dados' : 'Quanto'}</span><input type="number" data-mec="valor" min="${faz === 'dados' ? -5 : -50}" max="${faz === 'dados' ? 5 : 50}" value="${esc(e.valor ?? '')}" placeholder="ex.: ${faz === 'dados' ? '1 ou -1' : '2 ou -2'}"></label>${faz === 'bonus' ? sel('vezes', 'Multiplicar por', ESCALA, e.vezes) : ''}${sel('quando', 'Quando vale', QUANDO.filter(([k]) => tipo !== 'ritual' || !SOZINHOS.includes(k)), e.quando)}` : ''}
    ${faz === 'condicao' ? sel('em', 'Em quem', EM, e.em) : faz === 'tira' ? sel('em', 'De quem', [['mim', 'de mim'], ['alvo', 'do alvo']], e.em) : ''}${tipo === 'ritual' ? sel('forma', 'Em qual forma', FORMAS, e.forma) : ''}
    <button type="button" class="btn pequeno fantasma" data-acao="mec-tirar" data-i="${i}" aria-label="Tirar o efeito ${i + 1}">Tirar</button></fieldset>`;
}
const geral = (k, rot, l, v) => `<label class="campo"><span>${rot}</span><select data-mec-geral="${k}">${ops(l, v)}</select></label>`;
// tipo: 'item' (gasta unidades), 'ritual' (só vale depois de lançado) ou ''
export function editorMecanica(m, tipo = '') {
  const efeitos = m?.efeitos || [], usos = tipo === 'item' ? USOS : USOS.filter(([k]) => k !== 'item'), r = m?.resiste || {};
  return `<div class="mec-editor" data-mec-editor data-item="${tipo}"><p class="apagado" style="margin-top:0">${tipo === 'ritual' ? 'Os dados das três formas ficam na Descrição. Aqui entra o que o ritual muda: lance o ritual e depois toque em <b>Usar</b>. Cada efeito pode valer em todas as formas ou só em uma. O PE do círculo já é pago ao lançar.' : `O que vale "sempre", "só machucado" (metade dos PV ou menos) ou "só perturbado" (metade da Sanidade ou menos) entra sozinho nos números${tipo === 'item' ? ', com o item equipado' : ' (proteção: enquanto vestida)'}. O resto acontece no botão <b>Usar</b> da ficha.`}</p>
    ${efeitos.map((e, i) => linha(e, i, tipo)).join('') || '<p class="vazio">Nenhum efeito ainda.</p>'}
    <button type="button" class="btn pequeno" data-acao="mec-mais">+ Efeito</button>
    <div class="grade c2" style="margin-top:14px"><div class="mec-par"><label class="campo"><span>Custo para usar</span><input type="number" data-mec-geral="custo" min="0" max="99" value="${esc(m?.custo?.n || 0)}"></label><label class="campo"><span>Paga em</span><select data-mec-geral="custoTipo">${ops(CUSTOS, m?.custo?.tipo)}</select></label></div>
    <div class="mec-par"><label class="campo"><span>Quantos usos</span><input type="number" data-mec-geral="usos" min="1" max="99" value="${esc(m?.usos?.n || 1)}"></label><label class="campo"><span>Limite</span><select data-mec-geral="por">${ops(usos, m?.usos?.por)}</select></label></div>
    <div class="mec-par">${geral('acao', 'Ação', ACAO, m?.acao)}${geral('alcance', 'Alcance', ALCANCE, m?.alcance)}</div>
    <div class="mec-par">${geral('teste', 'O alvo resiste com', RESISTE, r.teste)}${r.teste ? geral('passa', 'Se ele passar', PASSA, r.passa) : ''}</div>
    ${r.teste ? `<div class="mec-par">${geral('com', 'DT', DT_COM, r.com || 'pre')}${r.com === 'fixa' ? `<label class="campo"><span>Qual DT</span><input type="number" data-mec-geral="dt" min="1" max="60" value="${esc(r.dt || 15)}"></label>` : ''}</div>` : ''}</div></div>`;
}
const caixa = () => document.querySelector('.modal [data-mec-editor]');
// O que está escrito agora, mesmo incompleto (para redesenhar sem perder nada)
export function lerEditor() {
  const c = caixa(); if (!c) return null; const g = k => c.querySelector(`[data-mec-geral="${k}"]`)?.value || '';
  return { efeitos: [...c.querySelectorAll('[data-mec-linha]')].map(l => Object.fromEntries([...l.querySelectorAll('[data-mec]')].map(e => [e.dataset.mec, e.value]))), custo: { n: g('custo'), tipo: g('custoTipo') }, usos: { n: g('usos'), por: g('por') }, acao: g('acao'), alcance: g('alcance'), resiste: { teste: g('teste'), com: g('com'), dt: g('dt'), passa: g('passa') } };
}
// Texto do problema, ou '' se dá para salvar
export function problemaMecanica(m) {
  const i = (m?.efeitos || []).findIndex(e => !efeitoValido(e)); if (i < 0) return '';
  return `Efeito ${i + 1}: ${['dano', 'cura', 'pvTemp'].includes(m.efeitos[i].faz) ? 'escreva quanto, com dados como 2d6+3' : m.efeitos[i].faz === 'dados' ? 'escreva quantos dados, de -5 a 5 (diferente de 0)' : 'escreva quanto é o bônus (diferente de 0)'}.`;
}
const redesenhar = m => { const c = caixa(); if (c) c.outerHTML = editorMecanica(m, c.dataset.item); };
export function campoMecanica(el, final) {
  if (!('mec' in el.dataset) && !('mecGeral' in el.dataset)) return false;
  if (final && el.dataset.mec === 'faz') { const i = [...document.querySelectorAll('[data-mec-linha]')].indexOf(el.closest('[data-mec-linha]')); redesenhar(lerEditor()); document.querySelectorAll('[data-mec-linha]')[i]?.querySelector('[data-mec="faz"]')?.focus(); }
  if (final && ['teste', 'com'].includes(el.dataset.mecGeral)) { redesenhar(lerEditor()); caixa().querySelector(`[data-mec-geral="${el.dataset.mecGeral}"]`)?.focus(); }
  return true;
}

// ---------- na ficha ----------
const restam = m => (CONTADOS.includes(m.usos.por) ? `${Math.max(0, m.usos.n - m.gastos)} de ${m.usos.n} ${{ rodada: 'nesta rodada', cena: 'nesta cena', dia: 'hoje' }[m.usos.por]}` : textoUsos(m));
const ref = (lista, x) => `data-lista="${lista}" data-uid="${esc(x.uid)}"`;
// Botões do cartão (habilidade ou item). editar: mostra também o botão que abre o editor
export function botoesMecanica(lista, x, editar = true, trancada = false) {
  const m = x.mecanica, acabou = m && CONTADOS.includes(m.usos.por) && m.gastos >= m.usos.n;
  return `${m ? `<p class="mec-texto"><b>Efeito mecânico:</b> ${esc(textoMecanica(m))}</p>` : ''}<div class="linha" style="flex-wrap:wrap;margin-top:6px">
    ${temUso(m) ? `<button class="btn pequeno sangue" data-acao="mec-usar" ${ref(lista, x)} ${trancada || acabou || (lista === 'itens' && !x.qtd) ? 'disabled' : ''}>Usar${m.custo.n ? ` (${m.custo.n} ${esc(CUSTOS.find(([k]) => k === m.custo.tipo)[1])})` : ''}</button>${restam(m) ? `<span class="etiqueta">${esc(restam(m))}</span>` : ''}` : ''}
    ${m?.ligado ? `<button class="btn pequeno" data-acao="mec-desligar" ${ref(lista, x)}>Desligar</button>` : ''}
    ${editar ? `<button class="btn pequeno fantasma" data-acao="mec-editar" ${ref(lista, x)}>${m ? 'Editar efeito mecânico' : '+ Efeito mecânico'}</button>` : ''}</div>`;
}
export function painelMecanica(f) {
  const l = fontes(f); if (!l.length) return '';
  return `<section class="painel"><div class="titulo-secao"><h2 class="faixa">Seus homebrews</h2>${l.some(({ m }) => m.usos.por === 'dia') ? '<button class="btn pequeno" data-acao="mec-novo-dia">Novo dia</button>' : ''}</div>
    ${l.map(({ lista, x }) => `<div class="hab"><b>${esc(x.nome)}</b>${botoesMecanica(lista, x)}</div>`).join('')}</section>`;
}
export function acoesMecanica(ctx, { f, salvar, quem }) {
  const achar = el => (LISTAS.includes(el.dataset.lista) ? daLista(f(), el.dataset.lista).find(x => x.uid === el.dataset.uid) : null);
  return {
    'mec-mais': () => { const m = lerEditor(); if (!m) return; if (m.efeitos.length >= 12) return ctx.avisar('São no máximo 12 efeitos.', true); m.efeitos.push({ faz: 'bonus' }); redesenhar(m); [...document.querySelectorAll('[data-mec-linha]')].pop()?.querySelector('select')?.focus(); },
    'mec-tirar': el => { const m = lerEditor(); if (!m) return; m.efeitos.splice(Number(el.dataset.i), 1); redesenhar(m); caixa().querySelector('[data-acao="mec-mais"]').focus(); },
    'mec-editar': el => { const x = achar(el); if (!x) return; abrirModal(`Efeito mecânico · ${x.nome}`, editorMecanica(x.mecanica, { itens: 'item', rituais: 'ritual' }[el.dataset.lista]), `<button class="btn fantasma" data-acao="fechar-modal">Cancelar</button><button class="btn sangue" data-acao="mec-salvar" ${ref(el.dataset.lista, x)}>Salvar</button>`, true); },
    'mec-salvar': el => {
      const x = achar(el), m = lerEditor(), erro = problemaMecanica(m); if (!x || !m) return; if (erro) return ctx.avisar(erro, true);
      const nova = normalizarMecanica({ ...m, forma: x.mecanica?.forma, gastos: x.mecanica?.gastos, ligado: x.mecanica?.ligado && m.efeitos.some(e => e.quando === 'ligado') });
      if (nova) x.mecanica = nova; else delete x.mecanica;
      f().efeitos = f().efeitos.filter(e => e.mec !== x.uid || nova?.efeitos.some(y => y.quando === e.dura));
      fecharModal(); salvar();
    },
    'mec-desligar': el => { const x = achar(el); if (!x?.mecanica) return; x.mecanica.ligado = false; salvar(); ctx.avisar(`${x.nome} desligado.`); },
    'mec-novo-dia': () => { zerarUsos(f(), 'dia'); salvar(); ctx.avisar('Usos do dia renovados.'); },
    'mec-usar': async el => { // devolve true quando deu certo: a macro precisa saber
      const ficha = f(), x = achar(el), m = x?.mecanica, forma = el.dataset.forma; if (!m) return;
      if (!forma && el.dataset.lista === 'rituais' && m.efeitos.some(e => e.forma)) return abrirModal(`${x.nome}: qual forma você lançou?`, `<div class="cartoes">${[['basica', 'Básica'], ['discente', 'Discente'], ['verdadeiro', 'Verdadeira']].map(([k, n]) => `<button class="cartao" data-acao="mec-usar" data-forma="${k}" ${ref('rituais', x)}><b>${n}</b><small>${esc(m.efeitos.filter(e => naForma(e, k)).map(e => textoEfeito({ ...e, forma: '' })).join(' · ') || 'Nenhum efeito nesta forma')}</small></button>`).join('')}</div>`);
      const efeitos = m.efeitos.filter(e => naForma(e, forma)), agora = { ...m, efeitos }; if (forma) fecharModal();
      const d = derivar(ficha), msgs = [], limite = CONTADOS.includes(m.usos.por);
      if (limite && m.gastos >= m.usos.n) return ctx.avisar(`${x.nome}: os usos ${{ rodada: 'desta rodada', cena: 'desta cena', dia: 'de hoje' }[m.usos.por]} acabaram.`, true);
      if (el.dataset.lista === 'itens' && !x.qtd) return ctx.avisar(`${x.nome}: sem unidades.`, true);
      if (m.custo.n) {
        const { n, tipo } = m.custo, mental = tipo === 'san' ? (d.pd ? 'pd' : 'san') : 'pv', nome = tipo === 'pe' ? (d.pd ? 'PD' : 'PE') : mental.toUpperCase();
        if (tipo === 'pe') { const total = n + d.custoCondicao; if (!gastar(ficha, d, total, d.limiteAcao, total, [[x.nome, n]])) return ctx.avisar(`${nome} insuficiente (precisa de ${total}).`, true); msgs.push(`−${total} ${nome}`); }
        else { if (d.atual[mental] < n) return ctx.avisar(`${nome} insuficiente (precisa de ${n}).`, true); sofrerDano(ficha, d, n, { tipo: tipo === 'san' ? 'mental' : 'pv', ignorarTemp: true }); msgs.push(`−${n} ${nome}`); }
      }
      if (forma) m.forma = forma;
      if (limite) m.gastos++; else if (m.usos.por === 'item' && el.dataset.lista === 'itens') { x.qtd--; msgs.push(`resta(m) ${x.qtd}`); }
      // "na próxima rolagem" espera os dados daqui de baixo: senão eles mesmos a gastariam
      const proxima = aoUsar(agora).filter(([q]) => q === 'proxima'), porEfeito = (alvo, l) => { alvo.efeitos = [...alvo.efeitos.filter(e => e.mec !== x.uid || !l.some(([q]) => q === e.dura)), ...l.map(([dura, es]) => ({ uid: uid(), nome: x.nome, dura, ef: {}, mec: x.uid, nota: es.map(e => textoEfeito({ ...e, quando: 'sempre', forma: '' })).join(', ').slice(0, 200) }))]; };
      const cena = aoUsar(agora).filter(([q]) => q !== 'proxima'), ligar = efeitos.filter(e => e.quando === 'ligado');
      if (cena.length) porEfeito(ficha, cena); msgs.push(...aoUsar(agora).flatMap(([, l]) => l.map(textoEfeito)));
      if (ligar.length) { m.ligado = true; msgs.push('ligado'); }
      for (const e of efeitos.filter(y => y.faz === 'condicao')) { if (e.em === 'mim') marcarCondicao(ficha, e.alvo, x.nome); msgs.push(textoEfeito(e)); }
      for (const e of efeitos.filter(y => y.faz === 'tira')) { if (e.em === 'mim') { ficha.condicoes = ficha.condicoes.filter(c => c !== e.alvo); delete ficha.prazosCondicao?.[e.alvo]; delete ficha.origemCondicao?.[e.alvo]; } msgs.push(textoEfeito(e)); }
      if (m.resiste) msgs.push(`o alvo testa ${textoResiste(m, d)}`);
      const rolar = efeitos.filter(e => ['dano', 'cura', 'pvTemp'].includes(e.faz)), id = ficha.id, titulo = x.nome, por = quem();
      salvar(); // o custo já fica salvo: a rolagem pode demorar ou a pessoa pode sair da tela
      for (const e of rolar) {
        const r = await rolarDanoUI({ titulo: `${titulo}: ${{ dano: 'dano', cura: 'cura', pvTemp: e.alvo === 'pe' ? 'PE temporários' : 'PV temporários' }[e.faz]}`, quem: por, formula: e.vezes && fatorDe(ficha, e.vezes) > 0 ? `${e.formula}+${fatorDe(ficha, e.vezes)}` : e.formula, rotulo: { cura: 'CURA', pvTemp: e.alvo === 'pe' ? 'PE TEMP.' : 'PV TEMP.' }[e.faz] || (e.alvo ? ALVOS.dano.find(([k]) => k === e.alvo)[1].toUpperCase() : 'DANO') });
        const dono = ctx.fichas().find(y => y.id === id); if (!r || !dono) continue;
        if (e.faz === 'dano') { msgs.push(`${r.total} de dano`); continue; }
        if (e.faz === 'cura') { const da = derivar(dono), k = e.alvo === 'pv' ? 'pv' : da.pd ? 'pd' : e.alvo; recuperar(dono, da, k, Math.max(0, r.total)); if (dono.recursos.pv > 0) dono.recursos.morrendo = 0; msgs.push(`+${r.total} ${k.toUpperCase()}`); }
        else { dono.recursos[e.alvo === 'pe' ? 'peTemp' : 'pvTemp'] += Math.max(0, r.total); msgs.push(`+${r.total} ${e.alvo === 'pe' ? 'PE' : 'PV'} temporários`); }
        Object.assign(dono, normalizar(dono)); ctx.salvarFicha(dono); ctx.render();
      }
      const fim = proxima.length && ctx.fichas().find(y => y.id === id); if (fim) { porEfeito(fim, proxima); ctx.salvarFicha(fim); ctx.render(); }
      ctx.avisar(`${titulo}${msgs.length ? `: ${msgs.join(' · ')}` : ' usado'}.`);
      return true;
    },
  };
}
