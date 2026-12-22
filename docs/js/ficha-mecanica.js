// ficha-mecanica.js — efeito mecânico: o editor (aba do homebrew e janela na ficha) e o botão Usar.
import { derivar, normalizar } from './regras.js?v=0.58';
import { marcarCondicao, recuperar, sofrerDano } from './combate.js?v=0.58';
import { ALVOS, CUSTOS, EM, FAZ, LISTAS, QUANDO, daLista, USOS, efeitoValido, fontes, normalizarMecanica, temUso, textoEfeito, textoMecanica, textoUsos, zerarUsos } from './mecanica.js?v=0.58';
import { abrirModal, fecharModal, rolarDanoUI } from './rolagem.js?v=0.58';
import { gastar } from './ficha-base.js?v=0.58';
import { esc, uid } from './util.js?v=0.58';

// ---------- editor ----------
const ops = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
const sel = (k, rot, l, v) => `<label class="campo"><span>${rot}</span><select data-mec="${k}">${ops(l, v)}</select></label>`;
function linha(e, i) {
  const faz = ALVOS[e.faz] ? e.faz : 'bonus', dados = ['dano', 'cura', 'pvTemp'].includes(faz);
  return `<fieldset class="mec-linha" data-mec-linha><legend>Efeito ${i + 1}</legend>${sel('faz', 'O que faz', FAZ, faz)}
    ${faz === 'pvTemp' ? '' : sel('alvo', { bonus: 'Em quê', dano: 'Tipo de dano', cura: 'O que recupera', condicao: 'Condição' }[faz], ALVOS[faz], e.alvo)}
    ${dados ? `<label class="campo"><span>Quanto</span><input data-mec="formula" maxlength="40" value="${esc(e.formula ?? '')}" placeholder="ex.: 2d6+3"></label>` : ''}
    ${faz === 'bonus' ? `<label class="campo"><span>Quanto</span><input type="number" data-mec="valor" min="-50" max="50" value="${esc(e.valor ?? '')}" placeholder="ex.: 2 ou -2"></label>${sel('quando', 'Quando vale', QUANDO, e.quando)}` : ''}
    ${faz === 'condicao' ? sel('em', 'Em quem', EM, e.em) : ''}
    <button type="button" class="btn pequeno fantasma" data-acao="mec-tirar" data-i="${i}" aria-label="Tirar o efeito ${i + 1}">Tirar</button></fieldset>`;
}
export function editorMecanica(m, item = false) {
  const efeitos = m?.efeitos || [], usos = item ? USOS : USOS.filter(([k]) => k !== 'item');
  return `<div class="mec-editor" data-mec-editor data-item="${item ? 1 : ''}"><p class="apagado" style="margin-top:0">O que vale "sempre" ou "só machucado" (metade dos PV ou menos) entra sozinho nos números${item ? ', com o item equipado' : ' (proteção: enquanto vestida)'}. O resto acontece no botão <b>Usar</b> da ficha.</p>
    ${efeitos.map(linha).join('') || '<p class="vazio">Nenhum efeito ainda.</p>'}
    <button type="button" class="btn pequeno" data-acao="mec-mais">+ Efeito</button>
    <div class="grade c2" style="margin-top:14px"><div class="mec-par"><label class="campo"><span>Custo para usar</span><input type="number" data-mec-geral="custo" min="0" max="99" value="${esc(m?.custo?.n || 0)}"></label><label class="campo"><span>Paga em</span><select data-mec-geral="custoTipo">${ops(CUSTOS, m?.custo?.tipo)}</select></label></div>
    <div class="mec-par"><label class="campo"><span>Quantos usos</span><input type="number" data-mec-geral="usos" min="1" max="99" value="${esc(m?.usos?.n || 1)}"></label><label class="campo"><span>Limite</span><select data-mec-geral="por">${ops(usos, m?.usos?.por)}</select></label></div></div></div>`;
}
const caixa = () => document.querySelector('.modal [data-mec-editor]');
// O que está escrito agora, mesmo incompleto (para redesenhar sem perder nada)
export function lerEditor() {
  const c = caixa(); if (!c) return null; const g = k => c.querySelector(`[data-mec-geral="${k}"]`).value;
  return { efeitos: [...c.querySelectorAll('[data-mec-linha]')].map(l => Object.fromEntries([...l.querySelectorAll('[data-mec]')].map(e => [e.dataset.mec, e.value]))), custo: { n: g('custo'), tipo: g('custoTipo') }, usos: { n: g('usos'), por: g('por') } };
}
// Texto do problema, ou '' se dá para salvar
export function problemaMecanica(m) {
  const i = (m?.efeitos || []).findIndex(e => !efeitoValido(e)); if (i < 0) return '';
  return `Efeito ${i + 1}: ${['dano', 'cura', 'pvTemp'].includes(m.efeitos[i].faz) ? 'escreva quanto, com dados como 2d6+3' : 'escreva quanto é o bônus (diferente de 0)'}.`;
}
const redesenhar = m => { const c = caixa(); if (c) c.outerHTML = editorMecanica(m, !!c.dataset.item); };
export function campoMecanica(el, final) {
  if (!('mec' in el.dataset) && !('mecGeral' in el.dataset)) return false;
  if (final && el.dataset.mec === 'faz') { const i = [...document.querySelectorAll('[data-mec-linha]')].indexOf(el.closest('[data-mec-linha]')); redesenhar(lerEditor()); document.querySelectorAll('[data-mec-linha]')[i]?.querySelector('[data-mec="faz"]')?.focus(); }
  return true;
}

// ---------- na ficha ----------
const restam = m => (['cena', 'dia'].includes(m.usos.por) ? `${Math.max(0, m.usos.n - m.gastos)} de ${m.usos.n} ${m.usos.por === 'cena' ? 'nesta cena' : 'hoje'}` : textoUsos(m));
const ref = (lista, x) => `data-lista="${lista}" data-uid="${esc(x.uid)}"`;
// Botões do cartão (habilidade ou item). editar: mostra também o botão que abre o editor
export function botoesMecanica(lista, x, editar = true, trancada = false) {
  const m = x.mecanica, acabou = m && ['cena', 'dia'].includes(m.usos.por) && m.gastos >= m.usos.n;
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
    'mec-editar': el => { const x = achar(el); if (!x) return; abrirModal(`Efeito mecânico · ${x.nome}`, editorMecanica(x.mecanica, el.dataset.lista === 'itens'), `<button class="btn fantasma" data-acao="fechar-modal">Cancelar</button><button class="btn sangue" data-acao="mec-salvar" ${ref(el.dataset.lista, x)}>Salvar</button>`, true); },
    'mec-salvar': el => {
      const x = achar(el), m = lerEditor(), erro = problemaMecanica(m); if (!x || !m) return; if (erro) return ctx.avisar(erro, true);
      const nova = normalizarMecanica({ ...m, gastos: x.mecanica?.gastos, ligado: x.mecanica?.ligado && m.efeitos.some(e => e.quando === 'ligado') });
      if (nova) x.mecanica = nova; else delete x.mecanica;
      if (!nova?.efeitos.some(e => e.quando === 'cena')) f().efeitos = f().efeitos.filter(e => e.mec !== x.uid);
      fecharModal(); salvar();
    },
    'mec-desligar': el => { const x = achar(el); if (!x?.mecanica) return; x.mecanica.ligado = false; salvar(); ctx.avisar(`${x.nome} desligado.`); },
    'mec-novo-dia': () => { zerarUsos(f(), 'dia'); salvar(); ctx.avisar('Usos do dia renovados.'); },
    'mec-usar': async el => {
      const ficha = f(), x = achar(el), m = x?.mecanica; if (!m) return;
      const d = derivar(ficha), msgs = [], limite = ['cena', 'dia'].includes(m.usos.por);
      if (limite && m.gastos >= m.usos.n) return ctx.avisar(`${x.nome}: os usos ${m.usos.por === 'cena' ? 'desta cena' : 'de hoje'} acabaram.`, true);
      if (el.dataset.lista === 'itens' && !x.qtd) return ctx.avisar(`${x.nome}: sem unidades.`, true);
      if (m.custo.n) {
        const { n, tipo } = m.custo, mental = tipo === 'san' ? (d.pd ? 'pd' : 'san') : 'pv', nome = tipo === 'pe' ? (d.pd ? 'PD' : 'PE') : mental.toUpperCase();
        if (tipo === 'pe') { const total = n + d.custoCondicao; if (!gastar(ficha, d, total, d.limiteAcao, total, [[x.nome, n]])) return ctx.avisar(`${nome} insuficiente (precisa de ${total}).`, true); msgs.push(`−${total} ${nome}`); }
        else { if (d.atual[mental] < n) return ctx.avisar(`${nome} insuficiente (precisa de ${n}).`, true); sofrerDano(ficha, d, n, { tipo: tipo === 'san' ? 'mental' : 'pv', ignorarTemp: true }); msgs.push(`−${n} ${nome}`); }
      }
      if (limite) m.gastos++; else if (m.usos.por === 'item' && el.dataset.lista === 'itens') { x.qtd--; msgs.push(`resta(m) ${x.qtd}`); }
      const cena = m.efeitos.filter(e => e.quando === 'cena'), ligar = m.efeitos.filter(e => e.quando === 'ligado');
      if (cena.length) { ficha.efeitos = [...ficha.efeitos.filter(e => e.mec !== x.uid), { uid: uid(), nome: x.nome, dura: 'cena', ef: {}, mec: x.uid, nota: cena.map(e => textoEfeito({ ...e, quando: 'sempre' })).join(', ').slice(0, 200) }]; msgs.push(...cena.map(textoEfeito)); }
      if (ligar.length) { m.ligado = true; msgs.push('ligado'); }
      for (const e of m.efeitos.filter(y => y.faz === 'condicao')) { if (e.em === 'mim') marcarCondicao(ficha, e.alvo, x.nome); msgs.push(textoEfeito(e)); }
      const rolar = m.efeitos.filter(e => ['dano', 'cura', 'pvTemp'].includes(e.faz)), id = ficha.id, titulo = x.nome, por = quem();
      salvar(); // o custo já fica salvo: a rolagem pode demorar ou a pessoa pode sair da tela
      for (const e of rolar) {
        const r = await rolarDanoUI({ titulo: `${titulo}: ${{ dano: 'dano', cura: 'cura', pvTemp: 'PV temporários' }[e.faz]}`, quem: por, formula: e.formula, rotulo: { cura: 'CURA', pvTemp: 'PV TEMP.' }[e.faz] || (e.alvo ? ALVOS.dano.find(([k]) => k === e.alvo)[1].toUpperCase() : 'DANO') });
        const agora = ctx.fichas().find(y => y.id === id); if (!r || !agora) continue;
        if (e.faz === 'dano') { msgs.push(`${r.total} de dano`); continue; }
        if (e.faz === 'cura') { const da = derivar(agora), k = e.alvo === 'pv' ? 'pv' : da.pd ? 'pd' : e.alvo; recuperar(agora, da, k, Math.max(0, r.total)); if (agora.recursos.pv > 0) agora.recursos.morrendo = 0; msgs.push(`+${r.total} ${k.toUpperCase()}`); }
        else { agora.recursos.pvTemp += Math.max(0, r.total); msgs.push(`+${r.total} PV temporários`); }
        Object.assign(agora, normalizar(agora)); ctx.salvarFicha(agora); ctx.render();
      }
      ctx.avisar(`${titulo}${msgs.length ? `: ${msgs.join(' · ')}` : ' usado'}.`);
    },
  };
}
