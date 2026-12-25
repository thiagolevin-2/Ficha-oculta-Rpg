// Aliados, drones e veículos (parte de baixo do Inventário), remédios modificados e os usos de perícia dos Arquivos Secretos.
import { ALIADO, ALIADOS, AVARIAS, DRONES, FORA_UTILITARIO, MOD_ITEM, NOME_DRONE, PERICIA, PERICIAS, POTENCIAS, REGALIAS, REMEDIOS, USOS_PERICIA, VEICULOS, tipoItemMod, ITENS_CATALOGO } from './catalogo.js?v=0.83';
import { aliadosDaFicha, categoriaEquipamento, dadosDoTeste, derivar, limiteDeAliados, normalizar, numerosDrone, temOpcional, vagasDroneTrilha } from './regras.js?v=0.83';
import { marcarCondicao, recuperar, sofrerDano } from './combate.js?v=0.83';
import { registrarMaldições } from './amaldicoados.js?v=0.83';
import { DURA, botoesDados, cat, consumirProximas, fonteTag, gastar, janelaEscolha, janelaMultipla } from './ficha-base.js?v=0.83';
import { fecharModal, rolarDanoUI, rolarTesteUI } from './rolagem.js?v=0.83';
import { esc, inteiro, uid } from './util.js?v=0.83';

const linkLivro = (fonte, pagina) => `<a href="#/acervo/${fonte === 'LR' ? 'base' : fonte.toLowerCase()}/${pagina}">${fonte} p. ${fonte === 'LR' ? pagina - 10 : pagina}</a>`;
const metros = n => String(n).replace('.', ',') + ' m';
const opcaoPericia = (fora = []) => PERICIAS.filter(p => !fora.includes(p.id)).map(p => ({ valor: p.id, nome: p.nome }));

// ---------- Aliados e drones ----------
const seUsa = u => u.custo || u.rolar || u.ef || u.dura || u.teste || u.dorDoAmor;
const nomesUsados = f => (f.gastosPE || []).filter(g => g.turno === f.numTurno && g.cena === f.numCena).map(g => g.nome);
const chaveCena = (a, k) => `aliado:${a.uid}:${k}`.slice(0, 60);
function cartaoAliado(f, d, a) {
  const c = a.escolhe, k$ = d.pd ? 'PD' : 'PE', usados = nomesUsados(f), complexo = a.item?.tipoDrone && temOpcional(f, 'dronesComplexos') ? numerosDrone(a.item) : null;
  const i = a.aliado ? f.aliados.indexOf(a.aliado) : f.itens.indexOf(a.item);
  const habilidades = a.habilidades.map((u, k) => {
    const gasta = u.cena && f.usosCena[chaveCena(a, k)];
    return `<p><b>${esc(u.nome)}.</b> ${esc(u.nota)}${u.cena ? ' <span class="apagado">Uma vez por cena.</span>' : ''} ${seUsa(u) ? `<button class="btn pequeno usar" data-acao="aliado-usar" data-uid="${esc(a.uid)}" data-k="${k}" ${!a.ajuda || gasta ? 'disabled' : ''}>${gasta ? 'Já usada nesta cena' : `Usar (${u.custo ? `−${u.custo} ${k$}` : 'grátis'}${u.rolar ? ` · ${u.rolar}` : ''})`}</button>` : ''}${usados.includes(u.nome) ? ' <span class="etiqueta">usada nesta rodada</span>' : ''}</p>`;
  }).join('');
  return `<div class="hab" data-aliado="${esc(a.uid)}"><span class="meta"><button class="btn pequeno${a.ativo ? '' : ' sangue'}" data-acao="${a.aliado ? 'aliado-ajudar' : 'item-equipar'}" data-i="${i}" aria-pressed="${a.ativo}">${a.ativo ? 'Parar de ajudar' : 'Ajudar você'}</button>${a.aliado ? `<button class="btn pequeno perigo" data-acao="aliado-remover" data-i="${i}" aria-label="Remover ${esc(a.nome)}">✕</button>` : ''}</span>
    <b>${esc(a.nome)}</b> ${a.tipoNome && a.tipoNome !== a.nome ? `<span class="etiqueta">${esc(a.tipoNome)}</span>` : ''}${a.ajuda ? '<span class="etiqueta estado-equipado">Ajudando você</span>' : a.excede ? '<span class="etiqueta alerta">Acima do limite: sem benefício</span>' : ''} <small>${linkLivro(a.fonte, a.pagina)}</small>
    <p><b>Bônus.</b> ${esc(a.bonus)}${c ? ` <button class="btn pequeno${a.pericias.length ? '' : ' sangue'}" data-acao="aliado-pericias" data-i="${i}">${a.pericias.length ? esc(a.pericias.map(p => PERICIA[p].nome).join(' e ')) : 'Escolher perícias'}</button>` : ''} ${a.item ? '' : botoesDados(a.nome, a.bonus)}</p>
    ${habilidades}
    ${complexo ? `<p><b>Drone complexo.</b> ${complexo.pv}/${complexo.pvMax} PV · Defesa ${complexo.defesa} · RD ${complexo.rd} · rodinhas ${metros(complexo.chao)} · voo ${metros(complexo.voo)} <button class="btn pequeno" data-acao="drone-dano" data-i="${i}">Sofrer dano</button>${a.item.danoDrone ? ` <button class="btn pequeno" data-acao="drone-consertar" data-i="${i}">Consertar</button>` : ''}${complexo.pv ? '' : ' <span class="etiqueta alerta">Destruído</span>'}</p>` : ''}
    ${a.aliado ? `<label class="campo"><span>Nome</span><input data-campo="aliados.${i}.nome" id="al-n-${i}" value="${esc(a.nome)}" maxlength="80"></label><label class="campo"><span>Anotação</span><input data-campo="aliados.${i}.nota" id="al-o-${i}" value="${esc(a.aliado.nota)}" placeholder="quem é, onde está, se está machucado"></label>` : ''}</div>`;
}
export function secaoAliados(f, d) {
  const l = aliadosDaFicha(f);
  return `<section class="painel" id="aliados" style="margin-top:14px"><div class="titulo-secao"><h2 class="faixa">Aliados e drones</h2><div class="linha"><button class="btn pequeno" data-acao="aliado-adicionar">+ Aliado</button><button class="btn pequeno" data-acao="drone-adicionar">+ Drone</button></div></div>
    ${l.length ? `<div class="lista-hab">${l.map(a => cartaoAliado(f, d, a)).join('')}</div>` : '<p class="vazio">Nenhum aliado. Um aliado dá um bônus sempre ligado e uma habilidade por rodada.</p>'}
    <p class="apagado" style="font-size:.88rem;margin-top:8px">Cada habilidade é ação livre, uma vez por rodada${l.some(a => a.item?.tipoDrone) || temOpcional(f, 'limiteAliados') ? ' (com drones ou com o limite de aliados, só uma habilidade por rodada no total)' : ''}. Na rodada em que o aliado troca de personagem, ele não ajuda ninguém. Bônus iguais de aliados diferentes não somam.${temOpcional(f, 'limiteAliados') ? ` Limite no seu NEX: ${limiteDeAliados(f)}.` : ''}</p>
  </section>${secaoVeiculos(f, d)}`;
}
// Dentro do cartão do item: tipo, perícia do Utilitário e drone da trilha
export function configDrone(f, it, i) {
  if (it.nome !== NOME_DRONE) return '';
  const usa = [it.tipoDrone === 'utilitario' && ['pericia', it.pericia], (it.mods || []).includes('versatil-utilitario') && ['periciaExtra', it.periciaExtra]].filter(Boolean);
  const vagas = vagasDroneTrilha(f);
  return `<div class="linha" style="margin-top:8px"><button class="btn pequeno${it.tipoDrone ? '' : ' sangue'}" data-acao="drone-tipo" data-i="${i}">${it.tipoDrone ? `Tipo: ${DRONES[it.tipoDrone].nome}` : 'Escolher tipo'}</button>
    ${usa.map(([campo, v]) => `<button class="btn pequeno${v ? '' : ' sangue'}" data-acao="drone-pericia" data-i="${i}" data-k="${campo}">${v ? `Perícia: ${PERICIA[v].nome}` : 'Escolher perícia'}</button>`).join('')}
    ${f.trilha === 'piloto-drone' || it.deTrilha ? `<button class="btn pequeno" data-acao="drone-trilha" data-i="${i}" aria-pressed="${!!it.deTrilha}">${it.deTrilha ? '✓ ' : ''}Drone da trilha Piloto de Drone</button>${it.deTrilha ? `<span class="${it.mods.length > vagas ? 'erro' : 'apagado'}">${it.mods.length}/${vagas} modificações da trilha</span>` : ''}` : ''}</div>`;
}
export function escolherTipoDrone(ctx, i) {
  janelaEscolha({ titulo: 'Tipo do drone', intro: 'O tipo define o bônus e a habilidade. Trocar o tipo tira as modificações que só serviam no antigo.', busca: false,
    opcoes: Object.entries(DRONES).map(([id, t]) => ({ valor: id, nome: t.nome, desc: `${t.pericias.length ? 'Treinado em ' : ''}${t.bonus}. ${t.habilidade.nome} (${t.habilidade.custo} PE): ${t.habilidade.nota}${t.habilidade.rolar ? ` ${t.habilidade.rolar}` : ''}` })),
    aoEscolher: id => {
      const ficha = ctx.fichaAtual(), it = ficha.itens[i]; if (!it) return;
      it.mods = (it.mods || []).filter(m => (!MOD_ITEM[m]?.drone || MOD_ITEM[m].drone === id) && MOD_ITEM[m]?.versatil !== id);
      it.tipoDrone = id; it.ativo = true; it.pericia = '';
      fecharModal(); gravar(ctx, ficha);
      if (id === 'utilitario') periciaDoDrone(ctx, i, 'pericia');
    } });
}
const periciaDoDrone = (ctx, i, campo) => janelaEscolha({ titulo: 'Perícia do drone Utilitário', intro: 'Pelo livro, depois de escolhida ela não muda.', opcoes: opcaoPericia(FORA_UTILITARIO),
  aoEscolher: id => { const ficha = ctx.fichaAtual(); if (ficha.itens[i]) ficha.itens[i][campo] = id; fecharModal(); gravar(ctx, ficha); } });
const gravar = (ctx, ficha) => { Object.assign(ficha, normalizar(ficha)); ctx.salvarFicha(ficha); ctx.render(); };
// Modificações que pedem uma escolha ao serem aplicadas. Devolve true se abriu janela.
export function complementoMod(ctx, i, id, depois) {
  const it = ctx.fichaAtual().itens[i]; if (!it) return false;
  const guardar = campo => valor => { const ficha = ctx.fichaAtual(); ficha.itens[i][campo] = valor; fecharModal(); gravar(ctx, ficha); depois(); };
  if (id === 'gr-dupla' || id === 'md-emulsificante') {
    const teto = categoriaEquipamento({ ...it, mods: it.mods.filter(m => m !== id) }), tipo = tipoItemMod(it);
    janelaEscolha({ titulo: `${MOD_ITEM[id].nome}: segundo efeito`, intro: 'O efeito a mais precisa ser diferente do principal.',
      opcoes: ITENS_CATALOGO.filter(x => x.nome !== it.nome && tipoItemMod(x) === tipo && !/Ctrl/.test(x.nome) && (tipo === 'granada' || (x.categoria || 0) <= teto)).map(x => ({ valor: x.nome, nome: x.nome, desc: x.resumo || '' })), aoEscolher: guardar('efeitoExtra') });
    return true;
  }
  if (id === 'md-potencializador') {
    const r = REMEDIOS[it.nome];
    janelaEscolha({ titulo: 'Potencializador Químico', intro: 'Escolha a melhora que combina com o efeito do medicamento.', busca: false, ordenar: false,
      opcoes: Object.entries(POTENCIAS).map(([k, n]) => ({ valor: k, nome: n[0].toUpperCase() + n.slice(1), desabilitado: (k === 'cura' && !r?.cura) || (k === 'temp' && !r?.temp) })), aoEscolher: guardar('potencia') });
    return true;
  }
  if (id === 'versatil-utilitario') { periciaDoDrone(ctx, i, 'periciaExtra'); return true; }
  return false;
}

// ---------- Veículos ----------
const conta = (v, r) => v.regalias.filter(x => x === r).length, tem = (v, r) => v.regalias.includes(r);
export function numerosVeiculo(v, agi = 0) {
  const danificado = v.pv <= v.pvMax / 2, pneus = tem(v, 'runflat') ? 0 : v.avarias.filter(n => n === 2).length;
  return { defesa: v.defesa + 5 * conta(v, 'lataria') + (v.dirijo ? agi : 0), rd: v.rd + (tem(v, 'janelas') ? 5 : 0), danificado, pneus, maxDados: tem(v, 'rendimento') ? 10 : 5,
    desl: Math.max(0, (danificado ? v.manobra / 2 : v.manobra) - 3 * pneus), cobertura: tem(v, 'janelas') ? 'total, se fechado' : danificado ? 'nenhuma' : 'leve' };
}
// DT superada → metros por rodada (AS #03 p. 127; com Indução Forçada, AS #05 p. 59)
export const manobraPor = (total, inducao) => { const p = Math.min(inducao ? 7 : 6, Math.floor(total / 5)); return p < 1 ? 0 : 12 + 3 * p + (inducao ? 3 : 0); };
function secaoVeiculos(f, d) {
  const l = f.veiculos || [];
  return `<section class="painel" id="veiculos" style="margin-top:14px"><div class="titulo-secao"><h2 class="faixa">Veículos</h2><button class="btn pequeno" data-acao="veiculo-adicionar">+ Veículo</button></div>
    ${l.length ? `<div class="lista-hab">${l.map((v, i) => cartaoVeiculo(f, d, v, i)).join('')}</div>` : '<p class="vazio">Nenhum veículo. Os operacionais da Ordem têm Defesa, RD, PV, combustível e regalias.</p>'}</section>`;
}
function cartaoVeiculo(f, d, v, i) {
  const n = numerosVeiculo(v, d.atributosEfetivos.agi), b = (acao, texto, extra = '') => `<button class="btn pequeno" data-acao="${acao}" data-i="${i}" ${extra}>${texto}</button>`;
  const num = (campo, nome, min = 0) => `<label class="campo"><span>${nome}</span><input type="number" min="${min}" data-campo="veiculos.${i}.${campo}" data-tipo="int" id="ve-${campo}-${i}" value="${v[campo]}"></label>`;
  const usoCena = r => f.usosCena[`veic:${r}:${v.uid}`.slice(0, 60)];
  return `<div class="hab" data-veiculo="${esc(v.uid)}"><span class="meta"><button class="btn pequeno perigo" data-acao="veiculo-remover" data-i="${i}" aria-label="Remover ${esc(v.nome)}">✕</button></span><b>${esc(v.nome)}</b> <span class="etiqueta">cat. ${cat(v.categoria)}</span><span class="etiqueta">${esc(v.tamanho)}</span>${n.danificado ? `<span class="etiqueta alerta">${v.pv ? 'Danificado' : 'Sem PV'}</span>` : ''}
    <div class="numeros-chave" style="margin-top:8px"><div class="chave"><b>${v.pv}/${v.pvMax}</b><span>PV</span></div><div class="chave"><b>${n.defesa}</b><span>Defesa</span></div><div class="chave"><b>${n.rd}</b><span>RD</span></div><div class="chave"><b>${v.manobra ? metros(n.desl) : '—'}</b><span>Deslocamento</span></div><div class="chave"><b>${v.dados}d6</b><span>Combustível</span></div></div>
    <div class="barra" style="--cor:${n.danificado ? 'var(--perigo)' : 'var(--vela)'}"><b style="width:${v.pv / v.pvMax * 100}%"></b></div>
    <p class="apagado">${v.seres} seres médios e ${v.espacos} espaços (ou ${v.espacosTotal} espaços no total). Cobertura para quem está dentro: ${n.cobertura}.</p>
    <div class="linha">${b('veiculo-manobra', 'Manobrar (Pilotagem)')}${b('veiculo-colidir', 'Colidir')}${b('veiculo-dano', 'Sofrer dano')}${b('veiculo-reparar', 'Reparar (Profissão)')}${b('veiculo-parada', 'Parada: rolar combustível', v.dados ? '' : 'disabled')}${b('veiculo-abastecer', 'Galão (+2 dados)', 'data-n="2"')}${b('veiculo-abastecer', 'Encher o tanque', 'data-n="10"')}
      ${tem(v, 'arsenal') ? b('veiculo-uso', `Arsenal Secreto ${v.arsenal}/3`, 'data-k="arsenal"') : ''}${['nitro', 'fumaca'].filter(r => tem(v, r)).map(r => b('veiculo-uso', usoCena(r) ? `${REGALIAS[r].nome}: usado na cena` : `Usar ${REGALIAS[r].nome}`, `data-k="${r}" ${usoCena(r) ? 'disabled' : ''}`)).join('')}</div>
    <p><b>Regalias</b> <span class="${v.regalias.length > v.limiteRegalias ? 'erro' : 'apagado'}">${v.regalias.length}/${v.limiteRegalias}</span> ${b('veiculo-regalia', '+ Regalia')}</p>
    ${v.regalias.map((r, k) => `<p>${esc(REGALIAS[r].nome)}${r === 'estacao' ? ` <button class="btn pequeno${v.pericia ? '' : ' sangue'}" data-acao="veiculo-pericia" data-i="${i}">${v.pericia ? PERICIA[v.pericia].nome : 'Escolher perícia'}</button>` : ''} <small class="apagado">${esc(REGALIAS[r].resumo)} ${linkLivro(REGALIAS[r].fonte, REGALIAS[r].pagina)}</small> <button class="icone-btn" data-acao="veiculo-tirar" data-i="${i}" data-lista="regalias" data-k="${k}" aria-label="Tirar ${esc(REGALIAS[r].nome)}">✕</button></p>`).join('')}
    ${v.avarias.length ? `<p><b>Avarias</b></p>${v.avarias.map((a, k) => `<p><span class="etiqueta alerta">${AVARIAS[a][0]}</span> <small>${AVARIAS[a][1]}</small> <button class="icone-btn" data-acao="veiculo-tirar" data-i="${i}" data-lista="avarias" data-k="${k}" aria-label="Consertar ${AVARIAS[a][0]}">✕</button></p>`).join('')}` : ''}
    <details><summary>Editar nome e números</summary><div class="grade-mini" style="margin-top:8px"><label class="campo"><span>Nome</span><input data-campo="veiculos.${i}.nome" id="ve-n-${i}" value="${esc(v.nome)}" maxlength="80"></label>${num('pv', 'PV atuais')}${num('pvMax', 'PV máximos', 1)}${num('defesa', 'Defesa')}${num('rd', 'RD')}${num('seres', 'Seres', 1)}${num('espacos', 'Espaços')}${num('espacosTotal', 'Espaços no total')}${num('limiteRegalias', 'Limite de regalias')}</div>
      <div class="linha">${b('veiculo-dirijo', `${v.dirijo ? '✓ ' : ''}Eu dirijo (soma sua Agilidade na Defesa)`, `aria-pressed="${v.dirijo}"`)}</div></details></div>`;
}

// ---------- Usos de perícia dos Arquivos Secretos (aba Agente) ----------
export function usosPericia(f, d) {
  return `<details class="usos-pericia" style="margin-top:10px" data-guardar-aberto="usos-pericia"><summary class="ui">Mais usos de perícia (Arquivos Secretos)</summary><div class="lista-hab" style="margin-top:8px">${USOS_PERICIA.map(u => {
    const p = d.PER[u.pericia], pode = p.grau >= u.grau, gasta = u.cena && f.usosCena[`uso:${u.id}`];
    return `<div class="hab${pode ? '' : ' trancada'}"><b>${u.nome}</b> <span class="etiqueta">${p.nome}${u.grau ? ` · ${['', 'treinado', 'veterano'][u.grau]}` : ''}</span> <small>${linkLivro(u.fonte, u.pagina)}</small><p>${esc(u.resumo)}</p><div class="linha">${pode ? u.dts.map(([dt, nome]) => `<button class="btn pequeno" data-acao="uso-pericia" data-id="${u.id}" data-dt="${dt}" ${gasta ? 'disabled' : ''}>${nome ? nome + ' · ' : ''}DT ${dt}</button>`).join('') + (gasta ? '<span class="etiqueta">já usado na cena</span>' : '') : `<span class="apagado">Exige ser ${['', 'treinado', 'veterano'][u.grau]} em ${p.nome}.</span>`}</div></div>`;
  }).join('')}</div></details>`;
}

export function acoesAliados(ctx, h) {
  const { f, salvar, quem, testar } = h;
  const veic = el => (f().veiculos || [])[Number(el.dataset.i)];
  const pedir = (texto, padrao) => { const r = prompt(texto, padrao); return r == null ? null : inteiro(r, 0, 9999, 0); };
  const ativar = (ficha, nome, dura, nota, ef = {}) => { ficha.efeitos = [...ficha.efeitos.filter(e => e.nome !== nome), { uid: uid(), nome, dura, nota: nota.slice(0, 200), ef }]; };
  const semPE = (ficha, d, custo, nome) => custo && !gastar(ficha, d, custo + d.custoCondicao, undefined, undefined, [[nome, custo]]);
  // dano no veículo: RD, e dano massivo se um golpe só tirar metade dos PV totais
  const danoNoVeiculo = async (v, bruto) => {
    const total = Math.max(0, bruto - numerosVeiculo(v).rd), massivo = total >= v.pvMax / 2;
    v.pv = Math.max(0, v.pv - total); salvar();
    if (!massivo) return ctx.avisar(`${v.nome}: −${total} PV.`);
    const r = await rolarDanoUI({ titulo: `${v.nome}: dano massivo`, quem: quem(), formula: '1d8', rotulo: 'AVARIA', usarMedia: false, contra: true });
    if (!r) return;
    v.avarias.push(r.total - 1); if (v.avarias.length > 12) v.avarias.shift();
    salvar(); ctx.avisar(`${v.nome}: −${total} PV. ${AVARIAS[r.total - 1].join(': ')}`, true);
  };
  return {
    'aliado-adicionar': () => janelaEscolha({ titulo: 'Novo aliado', intro: 'O mestre decide quem ajuda você. Escolha as regras; o nome dá para trocar depois. Todos podem ser usados em qualquer mesa.',
      opcoes: ALIADOS.map(a => ({ valor: a.id, nome: a.nome, desc: `${a.bonus} ${a.habilidades[0].nome}${a.habilidades[0].custo ? ` (${a.habilidades[0].custo} PE)` : ''}: ${a.habilidades[0].nota}`, tag: `<span class="etiqueta">${a.grupo}</span>${fonteTag(a.fonte)}` })),
      aoEscolher: tipo => {
        const ficha = f(); if ((ficha.aliados || []).length >= 12) return ctx.avisar('A ficha guarda até 12 aliados.', true);
        ficha.aliados = [...ficha.aliados || [], { uid: uid(), tipo, nome: ALIADO[tipo].nome, ativo: true, pericias: [], nota: '' }];
        fecharModal(); gravar(ctx, ficha);
        if (ALIADO[tipo].escolhe) acoesAliados(ctx, h)['aliado-pericias']({ dataset: { i: String(ficha.aliados.length - 1) } });
      } }),
    'aliado-pericias': el => {
      const i = Number(el.dataset.i), c = ALIADO[f().aliados?.[i]?.tipo]?.escolhe; if (!c) return;
      janelaMultipla({ titulo: `${f().aliados[i].nome}: perícias`, intro: `Escolha ${c.qtd}: ${c.como === 'dados' ? '+1d20 em cada uma' : 'você é considerado treinado nelas'}.`, max: c.qtd, opcoes: opcaoPericia(c.fora).filter(o => !c.atr || PERICIA[o.valor].atr === c.atr),
        aoConfirmar: ids => { const ficha = f(); ficha.aliados[i].pericias = ids; fecharModal(); gravar(ctx, ficha); } });
    },
    'aliado-ajudar': el => { const a = f().aliados[Number(el.dataset.i)]; if (!a) return; a.ativo = !a.ativo; salvar(); },
    'aliado-remover': el => { const ficha = f(), i = Number(el.dataset.i); if (!confirm(`Remover o aliado "${ficha.aliados[i].nome}"?`)) return; ficha.aliados.splice(i, 1); salvar(); },
    'aliado-usar': async el => {
      const ficha = f(), d = derivar(ficha), a = aliadosDaFicha(ficha).find(x => x.uid === el.dataset.uid), k = Number(el.dataset.k), u = a?.habilidades[k];
      if (!u || !a.ajuda) return;
      const chave = chaveCena(a, k), titulo = `${a.nome}: ${u.nome}`, msgs = [], todas = new Set(aliadosDaFicha(ficha).flatMap(x => x.habilidades.map(y => y.nome))), repetiu = nomesUsados(ficha).filter(n => todas.has(n));
      if (u.cena && ficha.usosCena[chave]) return ctx.avisar('Esta habilidade já foi usada nesta cena.', true);
      if (d.semAcoes && u.nome !== 'Ainda é Útil') return ctx.avisar('As condições atuais impedem a ação.', true);
      if (semPE(ficha, d, u.custo, u.nome)) return ctx.avisar(`${d.pd ? 'PD' : 'PE'} insuficiente (precisa de ${u.custo + d.custoCondicao}).`, true);
      if (u.custo) msgs.push(`−${u.custo + d.custoCondicao} ${d.pd ? 'PD' : 'PE'}`);
      if (u.cena) ficha.usosCena[chave] = 1;
      if (u.dura) { ativar(ficha, titulo, u.dura, u.nota, u.motorista ? (d.PER.pilotagem.grau ? { dadosPericia: { pilotagem: 1 } } : { pericia: { pilotagem: 5 } }) : u.ef); msgs.push(`ativo ${DURA[u.dura]}`); }
      if (u.nome === 'Ainda é Útil') { ficha.condicoes = ficha.condicoes.filter(c => c !== 'morrendo'); ficha.recursos.morrendo = 0; msgs.push('estabilizado'); }
      salvar();
      if (u.teste) await rolarTesteUI({ titulo, quem: quem(), dados: { qtd: u.teste[0], pior: false }, bonus: u.teste[1] });
      const formula = u.dorDoAmor ? '1d8+1' : u.rolar, r = formula && await rolarDanoUI({ titulo, quem: quem(), formula, rotulo: u.dorDoAmor ? 'DANO' : u.rotulo, contra: !!u.dorDoAmor });
      if (r && u.dorDoAmor) { sofrerDano(ficha, derivar(ficha), r.total, { ignorarTemp: true }); ficha.recursos.peTemp += 10; msgs.push(`−${r.total} PV, +10 PE temporários`); }
      else if (r && u.rotulo === 'CURA' && confirm(`Recuperar ${r.total} PV em você? Cancele se foi em outra pessoa.`)) { recuperar(ficha, derivar(ficha), 'pv', r.total); msgs.push(`+${r.total} PV`); }
      else if (r) msgs.push(`${formula} = ${r.total}`);
      salvar();
      ctx.avisar(`${titulo}${msgs.length ? ': ' + msgs.join(' · ') : ''}.${repetiu.length ? ` Atenção: ${repetiu.join(' e ')} já saiu nesta rodada.` : ''}`, !!repetiu.length);
    },
    'drone-adicionar': () => {
      const ficha = f(), it = ITENS_CATALOGO.find(x => x.nome === NOME_DRONE); if (ficha.itens.length >= 120) return ctx.avisar('O inventário está cheio.', true);
      ficha.itens.push({ uid: uid(), nome: it.nome, categoria: it.categoria, espacos: it.espacos, qtd: 1, nota: '', mods: [] });
      gravar(ctx, ficha); escolherTipoDrone(ctx, ficha.itens.length - 1);
    },
    'drone-tipo': el => escolherTipoDrone(ctx, Number(el.dataset.i)),
    'drone-pericia': el => periciaDoDrone(ctx, Number(el.dataset.i), el.dataset.k === 'periciaExtra' ? 'periciaExtra' : 'pericia'),
    'drone-trilha': el => { const it = f().itens[Number(el.dataset.i)]; if (!it) return; it.deTrilha = !it.deTrilha; gravar(ctx, f()); },
    'drone-dano': el => {
      const it = f().itens[Number(el.dataset.i)]; if (!it) return;
      const n = numerosDrone(it), q = pedir(`Dano no drone, antes da RD ${n.rd}:`, '10'); if (q == null) return;
      const total = Math.min(n.pv, Math.max(0, q - n.rd)); it.danoDrone = (it.danoDrone || 0) + total; salvar();
      ctx.avisar(n.pv - total ? `Drone: −${total} PV. Danificado, mas funciona.` : 'O drone foi destruído.', n.pv === total);
    },
    'drone-consertar': el => { const it = f().itens[Number(el.dataset.i)]; if (!it) return; delete it.danoDrone; salvar(); ctx.avisar('Drone inteiro de novo.'); },
    'usar-remedio': el => {
      const it = f().itens.find(x => x.uid === el.dataset.uid); if (!it?.qtd) return;
      const usar = async mim => {
        fecharModal();
        const ficha = f(), item = ficha.itens.find(x => x.uid === it.uid); if (!item?.qtd) return;
        const feitos = [REMEDIOS[item.nome], item.mods.includes('md-emulsificante') && REMEDIOS[item.efeitoExtra]].filter(Boolean), msgs = [], mais = item.mods.includes('md-potencializador') ? item.potencia : '';
        const soma = c => { const l = feitos.map(x => x[c]).filter(Boolean); return l.length ? [...l, ...(mais === c ? ['2d8'] : [])].join('+') : ''; };
        registrarMaldições(ficha, item);
        item.qtd--; if (!item.qtd) ficha.itens = ficha.itens.filter(x => x !== item);
        salvar();
        for (const [c, nome] of [['cura', 'PV'], ['temp', 'PV temporários']]) {
          const formula = soma(c), r = formula && await rolarDanoUI({ titulo: item.nome, quem: quem(), formula, rotulo: 'CURA' }); if (!r) continue;
          if (mim && c === 'cura') recuperar(ficha, derivar(ficha), 'pv', r.total); else if (mim) ficha.recursos.pvTemp += r.total;
          msgs.push(`+${r.total} ${nome}`);
        }
        salvar();
        const fisico = feitos.find(x => x.fisico);
        if (fisico && mim) { ativar(ficha, 'Aplicador de Adrenalina', 'cena', 'No fim da cena, você fica fatigado por uma cena.', { ...fisico.ef, pericia: Object.fromEntries(PERICIAS.filter(p => ['for', 'agi', 'vig'].includes(p.atr)).map(p => [p.id, fisico.fisico + (mais === 'bonus' ? 5 : 0)])) }); msgs.push('+3 m e bônus em For, Agi e Vig até o fim da cena'); }
        for (const m of mim ? item.maldicoes || [] : []) {
          const espiral = m.endsWith('Esforço Espiral');
          if (!espiral && !m.endsWith('Aceleração Espiral')) continue;
          const d = derivar(ficha), k = d.pd ? 'pd' : 'pe';
          if (espiral) { const r = await rolarDanoUI({ titulo: 'Esforço Espiral', quem: quem(), formula: '1d8+1', rotulo: 'CURA' }); if (r) { recuperar(ficha, derivar(ficha), k, r.total); msgs.push(`+${r.total} ${k.toUpperCase()}`); } }
          else if (confirm(`Aceleração Espiral: gastar 3 ${k.toUpperCase()} por uma ação padrão a mais nesta cena?`)) { if (semPE(ficha, d, 3, 'Aceleração Espiral')) msgs.push(`${k.toUpperCase()} insuficiente para a ação a mais`); else { ativar(ficha, 'Aceleração Espiral', 'cena', 'Uma ação padrão a mais (não serve para conjurar ritual). Desative ao usar.'); msgs.push('ação padrão a mais'); } }
          const P = derivar(ficha).PER.fortitude, t = await testar({ titulo: `${espiral ? 'Esforço' : 'Aceleração'} Espiral: Fortitude DT 20`, quem: quem(), pericia: P.id, dados: P.dados, bonus: P.bonus }, P.atrUsado, ficha, 20);
          if (t.total >= 20) continue;
          if (espiral) { marcarCondicao(ficha, 'frustrado', 'Esforço Espiral'); msgs.push('falhou: envelhece 1 ano e fica frustrado até o fim da cena'); }
          else { const r = await rolarDanoUI({ titulo: 'Aceleração Espiral: um órgão envelhece', quem: quem(), formula: '2d8', rotulo: 'DANO', contra: true }); if (r) { sofrerDano(ficha, derivar(ficha), r.total, { ignorarTemp: true }); msgs.push(`falhou: −${r.total} PV`); } }
        }
        gravar(ctx, ficha);
        ctx.avisar(`${item.nome} usado${mim ? '' : ' em outra pessoa'}${msgs.length ? ': ' + msgs.join(' · ') : ''}.`);
      };
      janelaEscolha({ titulo: `Usar ${it.nome}`, busca: false, ordenar: false, intro: esc([ITENS_CATALOGO.find(x => x.nome === it.nome)?.resumo, it.efeitoExtra && ITENS_CATALOGO.find(x => x.nome === it.efeitoExtra)?.resumo].filter(Boolean).join(' ')),
        opcoes: [{ valor: 'mim', nome: 'Em mim', desc: 'O site aplica PV, PV temporários e bônus.' }, { valor: 'outro', nome: 'Em outra pessoa', desc: 'Só rola e gasta o item.' }], aoEscolher: v => usar(v === 'mim') });
    },
    // ----- veículos -----
    'veiculo-adicionar': () => janelaEscolha({ titulo: 'Novo veículo', busca: false, ordenar: false, intro: 'A categoria depende da patente mais alta do grupo. Dá para editar todos os números e montar qualquer outro veículo.',
      opcoes: Object.entries(VEICULOS).map(([id, v]) => ({ valor: id, nome: v.nome, desc: `Categoria ${cat(v.categoria)} · Defesa ${v.defesa} · RD ${v.rd} · ${v.pv} PV · ${v.seres} seres · ${v.regalias} regalia(s)` })),
      aoEscolher: id => {
        const ficha = f(), v = VEICULOS[id]; if ((ficha.veiculos || []).length >= 5) return ctx.avisar('A ficha guarda até 5 veículos.', true);
        ficha.veiculos = [...ficha.veiculos || [], { nome: v.nome, categoria: v.categoria, tamanho: v.tamanho, defesa: v.defesa, rd: v.rd, pvMax: v.pv, pv: v.pv, seres: v.seres, espacos: v.espacos[0], espacosTotal: v.espacos[1], limiteRegalias: v.regalias, regalias: v.vem || [] }];
        fecharModal(); gravar(ctx, ficha);
      } }),
    'veiculo-remover': el => { const v = veic(el); if (!v || !confirm(`Remover o veículo "${v.nome}"?`)) return; f().veiculos.splice(Number(el.dataset.i), 1); salvar(); },
    'veiculo-dirijo': el => { const v = veic(el); if (!v) return; v.dirijo = !v.dirijo; salvar(); },
    'veiculo-regalia': el => {
      const v = veic(el); if (!v) return;
      janelaEscolha({ titulo: `Regalias · ${v.nome}`, opcoes: Object.entries(REGALIAS).map(([id, r]) => ({ valor: id, nome: r.nome, desc: r.resumo, tag: fonteTag(r.fonte), desabilitado: conta(v, id) >= (r.vezes || 1) })),
        aoEscolher: id => { v.regalias.push(id); fecharModal(); salvar(); if (id === 'estacao') acoesAliados(ctx, h)['veiculo-pericia'](el); if (v.regalias.length > v.limiteRegalias) ctx.avisar(`${v.nome} passou do limite de ${v.limiteRegalias} regalia(s) da categoria.`, true); } });
    },
    'veiculo-pericia': el => { const v = veic(el); if (!v) return; janelaEscolha({ titulo: 'Estação de Trabalho', intro: 'Testes desta perícia dentro do veículo recebem +2 (some na hora).', opcoes: opcaoPericia(['luta', 'pilotagem', 'pontaria']), aoEscolher: id => { v.pericia = id; fecharModal(); salvar(); } }); },
    'veiculo-tirar': el => { const v = veic(el), l = el.dataset.lista === 'avarias' ? 'avarias' : 'regalias'; if (!v) return; v[l].splice(Number(el.dataset.k), 1); v.dados = Math.min(v.dados, numerosVeiculo(v).maxDados); salvar(); },
    'veiculo-dano': async el => { const v = veic(el); if (!v) return; const q = pedir(`Dano no veículo, antes da RD ${numerosVeiculo(v).rd}:`, '20'); if (q != null) await danoNoVeiculo(v, q); },
    'veiculo-manobra': async el => {
      const v = veic(el); if (!v) return;
      const P = derivar(f()).PER.pilotagem, n = numerosVeiculo(v);
      const r = await testar({ titulo: `${v.nome}: manobra`, quem: quem(), pericia: P.id, decide: true, dados: dadosDoTeste(P.valorAtr, P.ajuste - n.pneus), bonus: P.bonus + (tem(v, 'velocidade') ? 5 : 0) }, P.atrUsado);
      consumirProximas(ctx); v.manobra = manobraPor(r.total, tem(v, 'inducao')); salvar();
      ctx.avisar(v.manobra ? `${v.nome}: ${metros(numerosVeiculo(v).desl)} por rodada até o fim da cena.` : 'Abaixo de DT 5: o veículo não ganha deslocamento de manobra.', !v.manobra);
    },
    'veiculo-colidir': async el => {
      const v = veic(el); if (!v) return;
      const m = pedir('Quantos metros o veículo andou antes de bater?', '15'), dados = Math.min(200, Math.floor((m || 0) / 1.5) * (tem(v, 'parachoques') ? 2 : 1)); if (!dados) return;
      const r = await rolarDanoUI({ titulo: `${v.nome}: colisão`, quem: quem(), formula: `${dados}d6`, rotulo: 'DANO' }); if (!r) return;
      ctx.avisar(`O alvo faz Reflexos contra a sua Pilotagem${tem(v, 'parachoques') ? ' (DT +5)' : ''}: se perder, ${r.total} de dano.`);
      if (confirm(`O alvo foi atingido? O veículo sofre metade do dano (${Math.floor(r.total / 2)}, antes da RD).`)) await danoNoVeiculo(v, Math.floor(r.total / 2));
    },
    'veiculo-parada': async el => {
      const v = veic(el); if (!v?.dados) return;
      const furado = v.avarias.includes(6) ? 1 : 0, rola = v.dados - furado, r = rola ? await rolarDanoUI({ titulo: `${v.nome}: combustível`, quem: quem(), formula: `${rola}d6`, rotulo: 'COMBUSTÍVEL', usarMedia: false, cadaDado: true }) : { grupos: [] }; if (!r) return;
      const perde = furado + r.grupos.flatMap(g => g.valores).filter(x => x === 1).length;
      v.dados -= perde; salvar(); ctx.avisar(v.dados ? `Combustível: −${perde} dado(s), restam ${v.dados}d6.` : 'Acabou o combustível.', !v.dados);
    },
    'veiculo-abastecer': el => { const v = veic(el); if (!v) return; v.dados = Math.min(numerosVeiculo(v).maxDados, v.dados + (Number(el.dataset.n) || 2)); salvar(); ctx.avisar(`Combustível: ${v.dados}d6.`); },
    'veiculo-uso': el => {
      const v = veic(el), k = el.dataset.k, ficha = f(); if (!v) return;
      if (k === 'arsenal') { if (v.arsenal >= 3) { if (!confirm('O arsenal já foi usado 3 vezes. Começou outra missão? Zerar a conta?')) return; v.arsenal = 0; } else v.arsenal++; return salvar(); }
      if (!['nitro', 'fumaca'].includes(k)) return;
      ficha.usosCena[`veic:${k}:${v.uid}`.slice(0, 60)] = 1; salvar();
      ctx.avisar(k === 'nitro' ? `Deslocamento dobrado por 1 rodada: ${metros(numerosVeiculo(v).desl * 2)}.` : 'Fumaça ao redor do veículo, como uma granada de fumaça.');
    },
    'veiculo-reparar': async el => {
      const v = veic(el), ficha = f(), P = derivar(ficha).PER.profissao; if (!v) return;
      if (P.bloqueada) return ctx.avisar('Reparar exige treino na Profissão ligada a consertos.', true);
      if (ficha.interludio.acoes.length >= 2) return ctx.avisar('Sem ações de interlúdio disponíveis (aba Notas).', true);
      ficha.interludio.acoes.push('manutencao'); salvar();
      const { total } = await testar({ titulo: `Reparar ${v.nome}`, quem: quem(), pericia: P.id, decide: true, dados: P.dados, bonus: P.bonus }, P.atrUsado);
      const [pv, tira] = total >= 30 ? [v.pvMax, 99] : total >= 25 ? [v.pvMax / 2, 99] : total >= 20 ? [v.pvMax / 2, 3] : total >= 15 ? [v.pvMax / 2, 1] : total >= 10 ? [20, 0] : [0, 0];
      v.pv = Math.min(v.pvMax, v.pv + Math.floor(pv));
      const sobra = v.avarias.length > tira && tira > 0; if (!sobra && tira) v.avarias = [];
      salvar(); ctx.avisar(pv ? `${v.nome}: ${v.pv}/${v.pvMax} PV.${sobra ? ` Tire ${tira} avaria(s) da lista, à sua escolha.` : ''}` : 'O reparo não deu resultado.', !pv);
    },
    // ----- usos de perícia -----
    'uso-pericia': async el => {
      const ficha = f(), d = derivar(ficha), u = USOS_PERICIA.find(x => x.id === el.dataset.id), dt = Number(el.dataset.dt), P = d.PER[u?.pericia];
      if (!u?.dts.some(([n]) => n === dt) || P.grau < u.grau || (u.cena && ficha.usosCena[`uso:${u.id}`])) return;
      if (d.semAcoes) return ctx.avisar('As condições atuais impedem a ação.', true);
      if (semPE(ficha, d, u.custo, u.nome)) return ctx.avisar(`${d.pd ? 'PD' : 'PE'} insuficiente.`, true);
      if (u.cena) ficha.usosCena[`uso:${u.id}`] = 1;
      salvar();
      if (u.id === 'rastrear') await rolarDanoUI({ titulo: `${u.nome}: ações completas`, quem: quem(), formula: '1d4+1', rotulo: 'AÇÕES', contra: true });
      const { total } = await testar({ titulo: `${u.nome} · DT ${dt}`, quem: quem(), pericia: P.id, dados: P.dados, bonus: P.bonus }, P.atrUsado, ficha, dt);
      consumirProximas(ctx);
      if (total < dt) return ctx.avisar(`${u.nome}: falhou (${total} contra DT ${dt}).`, true);
      const cincos = Math.floor((total - dt) / 5);
      if (u.id === 'blindar' && dt === 20) ativar(ficha, u.nome, 'cena', 'Só no próximo teste de Vontade: desative depois dele.', { pericia: { vontade: 5 } });
      if (u.id === 'analisar') ativar(ficha, u.nome, 'cena', 'Até o fim do seu próximo turno: desative depois.', { todasPericias: 2 + cincos, defesa: 2 + cincos });
      const emMim = u.id === 'resguardar' && confirm('O rito protege você?\n\nOK = em mim\nCancelar = na pessoa adjacente');
      if (emMim) ativar(ficha, u.nome, 'cena', '', { pericia: { vontade: 2 } });
      salvar();
      ctx.avisar(`${u.nome}: ${{ blindar: dt === 20 ? '+5 no próximo teste de Vontade.' : 'o aliado faz Vontade DT 20; se passar, recebe +5 no próximo teste de Vontade.', obter: `${1 + cincos} informação(ões).`, rastrear: 'você refez o trajeto do aparelho.', analisar: `+${2 + cincos} em testes e na Defesa.`, resguardar: `${emMim ? 'você recebe' : 'a pessoa adjacente recebe'} +2 em testes de Vontade até o fim da cena.` }[u.id]}`);
    },
  };
}
