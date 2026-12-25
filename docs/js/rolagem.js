// rolagem.js — rolar testes, ataques e dano; mostrar o resultado; guardar o histórico.
// Os dados 3D (do Arcana) só MOSTRAM um resultado já sorteado: a animação não decide nada.
import { d as sortear, rolarTeste, rolar, media, separar, comSinal, origemDoDano, resultadoSeparado } from './combate.js?v=0.85';
import { animateDice, diceAnimationsEnabled, setDiceAnimations, diceFromValues } from './dados3d.js?v=0.85';
import { carregarRolagens, salvarRolagens } from './armazenamento.js?v=0.85';
import { esc, avisar } from './util.js?v=0.85';
import { somarDados } from './regras.js?v=0.85';
let historico = carregarRolagens();
// modificadores da PRÓXIMA rolagem (bandeja): dados a mais/menos e bônus fixo
export const proxima = { dados: 0, bonus: 0, dt: '' };
let aoMudar = () => {};
export const quandoMudar = fn => { aoMudar = fn; };
export const pegarHistorico = () => historico;
export function limparHistorico() { historico = []; salvarRolagens(historico); aoMudar(); }
export const animacoesLigadas = () => diceAnimationsEnabled();
// Dano médio: em vez de rolar dano, cura e efeitos, usa a média dos dados (arredondada para baixo). Vale neste navegador.
export const danoMedioLigado = () => { try { return localStorage.getItem('fichaoculta-dano-medio') === '1'; } catch { return false; } };
export const ligarDanoMedio = v => { try { localStorage.setItem('fichaoculta-dano-medio', v ? '1' : '0'); } catch {} };
export const ligarAnimacoes = v => setDiceAnimations(v);

// ---------- Mesa presencial: a pessoa rola os dados de verdade e digita o que saiu ----------
const opcao = nome => { try { return localStorage.getItem('fichaoculta-' + nome) === '1'; } catch { return false; } };
const ligarOpcao = (nome, v) => { try { localStorage.setItem('fichaoculta-' + nome, v ? '1' : '0'); } catch {} };
export const presencialLigado = () => opcao('presencial');
// As rolagens do mestre (ameaças, eventos) só pedem dados físicos se ele também ligar a segunda opção
const pedeDados = quem => presencialLigado() && (!!quem && quem !== 'Mestre' || opcao('presencial-mestre'));
const plural = (n, lados) => `${n} ${n === 1 ? 'dado' : 'dados'} de ${lados} lados (${n}d${lados})`;
const DICA_DADO = { 2: 'd2: jogue uma moeda. Cara vale 1 e coroa vale 2.', 3: 'd3: role um d6. 1–2 vale 1, 3–4 vale 2 e 5–6 vale 3.', 100: 'd100: role dois d10, um para a dezena e outro para a unidade. 00 vale 100.' };
// Janela por cima de tudo: não some se a tela mudar nem mexe na janela que está embaixo. Devolve os números digitados, ou null = "o site rola".
function perguntar({ titulo, quem = '', texto, campos = [], conta = () => '', soDigitar = false, pular = 'O site rola desta vez', confirmar = 'Confirmar' }) {
  return new Promise(resolve => {
    const j = document.createElement('dialog'); j.className = 'modal pedir-dados'; j.setAttribute('aria-label', titulo);
    j.innerHTML = `<form><header><h2>${esc(titulo)}</h2></header><div class="corpo-modal">${quem ? `<p class="apagado">${esc(quem)}</p>` : ''}<p class="pedir-texto">${texto}</p>
      <div class="pedir-campos">${campos.map((c, i) => `<label class="campo"><span>${c.rotulo}</span><input type="number" inputmode="numeric" step="1" required min="${c.min}" max="${c.max}" ${i ? '' : 'autofocus'} autocomplete="off"></label>`).join('')}</div>
      <p class="pedir-conta" aria-live="polite">&nbsp;</p></div>
      <footer>${soDigitar ? '' : `<button type="button" class="btn fantasma">${pular}</button>`}<button class="btn sangue">${confirmar}</button></footer></form>`;
    const form = j.firstChild, campo = [...form.querySelectorAll('input')], ler = () => campo.map(c => Number(c.value));
    let pronto = false;
    const fim = r => { pronto = true; j.close(); j.remove(); resolve(r); };
    form.addEventListener('submit', ev => { ev.preventDefault(); fim(ler()); });
    form.addEventListener('input', () => { form.querySelector('.pedir-conta').innerHTML = campo.every(c => c.value && c.validity.valid) ? conta(ler()) : '&nbsp;'; });
    form.querySelector('.btn.fantasma')?.addEventListener('click', () => fim(null));
    j.addEventListener('keydown', ev => ev.stopPropagation()); // Esc e atalhos do site ficam de fora
    j.addEventListener('cancel', ev => ev.preventDefault()); // o PE já foi gasto: só sai com um resultado
    j.addEventListener('close', () => { if (!pronto) j.showModal(); });
    document.body.append(j); j.showModal();
  });
}
const somaTexto = (partes, fixo, total) => (partes.length > 1 || fixo ? `${partes.join(' ')}${fixo ? ` ${fixo > 0 ? '+' : '−'} ${Math.abs(fixo)}` : ''} = <b>${total}</b>` : `<b>${total}</b>`);
// O d20 que valeu (o maior ou o menor), ou null
async function pedirD20({ titulo, quem, qtd, pior, bonus = 0, dt, lembrete = '' }) {
  const r = await perguntar({ titulo, quem, texto: `Role <b>${plural(qtd, 20)}</b>${qtd > 1 ? ` e fique com o <b>${pior ? 'menor' : 'maior'}</b>` : ''}.${dt ? ` DT <b>${dt}</b>.` : ''}${lembrete}`,
    campos: [{ rotulo: qtd > 1 ? (pior ? 'Menor dado' : 'Maior dado') : 'Quanto deu', min: 1, max: 20 }], conta: ([v]) => somaTexto([v], bonus, v + bonus) });
  return r && r[0];
}
// Dano, cura e efeitos: a soma de cada tipo de dado (ou dado por dado, quando a regra olha cada um). Devolve como rolar(), ou null
async function pedirSoma({ titulo, quem, formula, opcoes = {}, adicional = '', cadaDado = false, lembrete = '' }) {
  const s = separar(formula, opcoes), x = adicional ? separar(adicional) : { dados: [], fixo: 0 }, fixo = s.fixo + x.fixo, dados = s.dados;
  for (const g of x.dados) { const igual = dados.find(y => y.lados === g.lados && y.sinal === g.sinal); if (igual) igual.n += g.n; else dados.push(g); }
  if (!dados.length) return null;
  const um = cadaDado ? dados.flatMap(g => Array.from({ length: g.n }, () => ({ ...g, n: 1 }))) : dados, dicas = [...new Set(dados.map(g => DICA_DADO[g.lados]).filter(Boolean))];
  const somar = v => v.reduce((t, n, i) => t + um[i].sinal * n, fixo), partes = v => v.map((n, i) => `${um[i].sinal < 0 ? '− ' : i ? '+ ' : ''}${n}`);
  const v = await perguntar({ titulo, quem, texto: `Role ${dados.map(g => `<b>${plural(g.n, g.lados)}</b>${g.sinal < 0 ? ', que diminui' : ''}`).join(' e ')}.${opcoes.multiplicador > 1 ? ' Os dados do crítico já estão contados.' : ''}${dicas.length ? `<br><small>${dicas.join(' ')}</small>` : ''}${lembrete}`,
    campos: um.map((g, i) => ({ rotulo: cadaDado ? `${i + 1}º d${g.lados}` : g.n > 1 ? `Soma: ${g.n}d${g.lados}` : `Quanto deu: d${g.lados}`, min: g.n, max: g.n * g.lados })), conta: v => somaTexto(partes(v), fixo, somar(v)) });
  if (!v) return null;
  return { total: somar(v), detalhe: v.map((n, i) => `${um[i].sinal < 0 ? '− ' : i ? '+ ' : ''}${um[i].n}d${um[i].lados}: ${n}`).join(' ') + (fixo ? ` ${fixo > 0 ? '+' : '−'} ${Math.abs(fixo)}` : ''), dados: um.map((g, i) => ({ lados: g.lados, valores: [v[i]], ...(g.sinal < 0 ? { sinal: -1 } : {}) })) };
}
// Rolagens pequenas, no meio de outra ação, sem janela de resultado: devolvem só o total
// contra: o dado é um prejuízo de quem rola (ninguém quer trocar um 1). usos: para várias rolagens do mesmo teste contarem como uma só.
export async function rolarSolto(titulo, formula, quem, { contra, usos } = {}) {
  const item = { tipo: 'solto', titulo, quem }, r = pedeDados(quem) && await pedirSoma({ titulo, quem, formula, lembrete: contra ? '' : lembreteRerrolar(item) }); if (r) return r.total;
  const { total, detalhe, dados } = rolar(formula); Object.assign(item, { total, detalhe, grupos: dados });
  await oferecerRerrolar(item, { contra, usos, decide: false });
  return item.total;
}
export async function testeSolto({ titulo, quem, ...t }) {
  const item = { tipo: 'teste', titulo, quem, valores: [], bonus: t.bonus || 0, dt: t.dt }, valor = pedeDados(quem) ? await pedirD20({ titulo, quem, ...t, lembrete: lembreteRerrolar(item) }) : null;
  Object.assign(item, rolarTeste({ ...t, valor }), valor ? { fisico: t.qtd } : {});
  await oferecerRerrolar(item, { decide: false });
  return item.total;
}
// Qual foi um certo d20 já rolado na mesa (Valer-se do Caos olha o último dado)
export const qualDado = async (titulo, quem, texto) => (await perguntar({ titulo, quem, texto, campos: [{ rotulo: 'Quanto deu', min: 1, max: 20 }], conta: ([v]) => `<b>${v}</b>`, soDigitar: true }))[0];
// Na macro: o que depende do acerto só é cobrado se o ataque acertou
export const perguntarAcerto = async (titulo, quem, total) => !!await perguntar({ titulo, quem, texto: `O ataque deu <b>${total}</b>. Acertou o alvo?`, pular: 'Errou', confirmar: 'Acertou' });
// Regras que sorteiam no meio da conta (Em Chamas, Sangramento): ensaia numa cópia, pergunta cada dado que faltar e devolve
// [rolarDado, testar] com as respostas, para a conta de verdade. [] = o site sorteia, como sempre.
export async function ensaiar(quem, rodar) {
  if (!pedeDados(quem) && !opcoesDe({ tipo: 'teste', quem, valores: [] }).some(o => o.abre)) return [];
  const respostas = [], sortes = () => { const fila = [...respostas], pegar = pedido => { if (!fila.length) throw { pedido }; return fila.shift(); }; return [(lados, titulo) => pegar({ titulo, lados }), t => pegar(t)]; };
  for (;;) {
    try { rodar(...sortes()); return sortes(); } catch (e) {
      if (!e?.pedido) throw e;
      const p = e.pedido; respostas.push(p.lados ? await rolarSolto(p.titulo, `1d${p.lados}`, quem, { contra: true }) : { total: await testeSolto({ ...p, quem }) });
    }
  }
}

// ---------- Rolar de novo: Afortunado e parecidos (regras.js, opcoesRerrolar) ----------
// O app.js diz quem está com a ficha aberta: { opcoes, tem (PE disponíveis), k ('PE' ou 'PD'), pagar(opção) } ou null
let fichaQueRola = () => null;
export const definirRerrolar = fn => { fichaQueRola = fn; };
const opcoesDe = item => fichaQueRola(item)?.opcoes || [];
// Mesa presencial: o que é de graça e depende do dado que saiu a pessoa faz com o dado na mão, antes de digitar
const lembreteRerrolar = item => opcoesDe(item).filter(o => o.abre && !o.custo).map(o => `<br><small><b>${esc(o.nome)}:</b> ${esc(o.regra)}</small>`).join('');
const gruposDe = item => item.valores ? [{ lados: 20, valores: item.valores }] : item.grupos || [];
// Crítico: acertar com o dado na margem (LR p. 54). Errou a Defesa, o dado alto não vale nada
const ehCritico = (item, dado) => item.tipo === 'ataque' && dado >= item.margem && !(item.dt && item.total < item.dt);
const servem = (item, o) => gruposDe(item).flatMap((g, i) => (g.lados === 20) !== (o.dado === 'd20') ? [] : g.valores.flatMap((v, j) => v <= o.ate ? [{ i, j, v, lados: g.lados }] : []));
const memoria = new WeakMap(); // item → { usos, depois }
function disponiveis(item, usos, falhou) {
  if (item.media) return [];
  return opcoesDe(item).filter(o => (usos[o.id] || 0) < o.max && !(o.falha && falhou === false)
    && (item.fisico ? item.valores && !(o.abre && !o.custo) : o.teste || servem(item, o).length));
}
function refazerConta(item) {
  if (!item.valores) return;
  const v = item.pior ? Math.min(...item.valores) : Math.max(...item.valores);
  Object.assign(item, { indice: item.valores.indexOf(v), total: v + item.bonus }); item.critico = ehCritico(item, v);
}
const anotar = (item, o, texto) => { item.rerrolado = [...item.rerrolado || [], `${o.nome} (${texto})`]; };
async function rolarDeNovo(item, o, alvo) {
  if (item.valores) item.valores = [...item.valores]; else item.grupos = structuredClone(item.grupos); // o histórico guarda a rolagem de antes
  const antes = item.total;
  if (o.teste) {
    const base = o.com ? { ...o.com.dados, bonus: o.com.bonus } : { qtd: item.fisico || item.valores.length, pior: item.pior, bonus: item.bonus };
    const valor = item.fisico ? await pedirD20({ titulo: o.nome, quem: item.quem, ...base, dt: item.dt }) : null, r = rolarTeste({ ...base, margem: item.margem, valor });
    if (!item.fisico) await animar({ ...item, ...r, titulo: o.nome });
    if (!o.melhor || r.total > antes) { Object.assign(item, { valores: r.valores, pior: !!base.pior, bonus: base.bonus }); if (item.fisico) item.fisico = base.qtd; refazerConta(item); }
    return anotar(item, o, `${antes} → ${r.total}${item.total === r.total ? '' : ', fica o melhor'}`);
  }
  if (item.fisico) {
    const qual = item.pior ? 'menor' : 'maior', [v] = await perguntar({ titulo: o.nome, quem: item.quem, texto: `Role de novo <b>um dos d20</b>${o.melhor ? ' e fique com o melhor dos dois' : ''}. Qual é agora o <b>${qual}</b> dado do teste?`, campos: [{ rotulo: `${qual[0].toUpperCase()}${qual.slice(1)} dado`, min: o.melhor ? item.valores[0] : 1, max: 20 }], conta: ([n]) => somaTexto([n], item.bonus, n + item.bonus), soDigitar: true });
    item.valores[0] = v; refazerConta(item); return anotar(item, o, `${antes} → ${item.total}`);
  }
  const grupos = gruposDe(item), trocas = (o.todos ? servem(item, o) : [alvo]).map(x => ({ ...x, novo: sortear(x.lados) }));
  await animarDados(trocas.map(x => ({ lados: x.lados, valores: [x.novo] })), { label: o.nome, total: trocas.reduce((s, x) => s + x.novo, 0), subtitle: 'ROLANDO DE NOVO', kind: 'check', quem: item.quem });
  for (const x of trocas) {
    const fica = o.melhor ? Math.max(x.v, x.novo) : x.novo, g = grupos[x.i]; g.valores[x.j] = fica;
    if (!item.valores) item.total += (g.sinal || 1) * (fica - x.v);
  }
  refazerConta(item);
  if (item.detalhe) { let n = 0; item.detalhe = item.detalhe.replace(/\[[^\]]*\]/g, () => `[${grupos[n++].valores.join(', ')}]`); }
  anotar(item, o, trocas.map(x => `d${x.lados}: ${x.v} → ${x.novo}${o.melhor && x.novo < x.v ? ', fica o melhor' : ''}`).join('; '));
}
function janelaRerrolar(item, lista, { tem = 0, k = 'PE' }) {
  return new Promise(resolve => {
    const j = document.createElement('dialog'), escolhas = []; j.className = 'modal pedir-dados rerrolar'; j.setAttribute('aria-label', 'Rolar de novo');
    const botao = (o, texto, alvo) => `<button type="button" class="btn" data-n="${escolhas.push({ o, alvo }) - 1}" ${o.custo > tem ? 'disabled' : ''}>${texto}</button>`;
    const botoes = o => {
      if (o.teste) return botao(o, 'Rolar o teste de novo');
      if (item.fisico) return botao(o, 'Rolar um d20 de novo');
      const s = servem(item, o); if (o.todos) return botao(o, s.length > 1 ? `Rolar de novo ${s.length} dados` : `Rolar de novo o d${s[0].lados} que deu ${s[0].v}`);
      return s.filter((x, i) => s.findIndex(y => y.lados === x.lados && y.v === x.v) === i).map(x => botao(o, `Rolar de novo o d${x.lados} que deu <b>${x.v}</b>`, x)).join('');
    };
    const dados = item.valores ? htmlDadosD20(item) : gruposDe(item).flatMap(g => g.valores.map(v => `<span class="${v === 1 ? 'escolhido' : ''}"><small>d${g.lados}</small> ${v}</span>`)).slice(0, 60).join('');
    j.innerHTML = `<header><h2>Rolar de novo?</h2></header><div class="corpo-modal"><p class="apagado">${esc(item.titulo)}${item.dt ? ` · DT ${item.dt}` : ''}</p>
      <div class="resultado-grande"><div class="total">${item.total}</div><div class="dados-d20">${dados}</div></div>
      ${lista.map(o => `<section class="hab"><b>${esc(o.nome)}</b> <span class="etiqueta">${o.custo ? `${o.custo} ${k}` : 'sem custo'}</span><p>${esc(o.regra)}${o.custo > tem ? ` <b>${k} insuficiente.</b>` : ''}</p><div class="linha">${botoes(o)}</div></section>`).join('')}</div>
      <footer><button type="button" class="btn sangue" autofocus>Ficar com ${item.total}</button></footer>`;
    let r = null;
    j.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; r = b.dataset.n ? escolhas[b.dataset.n] : null; j.close(); });
    j.addEventListener('keydown', ev => ev.stopPropagation());
    j.addEventListener('close', () => { j.remove(); resolve(r); });
    document.body.append(j); j.showModal();
  });
}
// decide: o que quem pediu a rolagem faz com o total. Um número = compara com esta DT; true = usa o total na hora;
// false = só abre pelo dado que saiu; sem valor = só mostra, então o que custa PE fica num botão do resultado.
async function oferecerRerrolar(item, { decide, contra = false, usos = {}, pedido = false } = {}) {
  if (contra || !opcoesDe(item).length) return false;
  memoria.set(item, { usos, depois: item.valores ? decide === undefined && !item.dt : item.arma === true }); // na macro, o total já entrou na soma
  const dt = typeof decide === 'number' ? decide : item.dt; let trocou = false;
  for (;;) {
    const falhou = dt && item.valores ? item.total < dt : null, inutil = item.valores && !item.pior && Math.max(...item.valores) === 20;
    const lista = disponiveis(item, usos, falhou), sozinha = !item.fisico && !inutil && lista.some(o => o.abre);
    if (!lista.length || !(pedido || sozinha || decide !== false && (falhou || decide === true))) return trocou;
    const ficha = fichaQueRola(item), r = await janelaRerrolar(item, falhou === false || decide === false ? lista.filter(o => o.abre) : lista, ficha);
    if (!r || !ficha.pagar(r.o)) return trocou;
    usos[r.o.id] = (usos[r.o.id] || 0) + 1; trocou = true;
    await rolarDeNovo(item, r.o, r.alvo);
  }
}
const podeRerrolar = item => { const m = memoria.get(item); return !!m?.depois && disponiveis(item, m.usos, null).length > 0; };
// Botão "Rolar de novo" do resultado
export async function rerrolarUltimo() {
  const item = ultimo, m = item && memoria.get(item); if (!m?.depois) return;
  fecharModal();
  if (await oferecerRerrolar(item, { usos: m.usos, pedido: true })) registrar(item);
  mostrarResultado(item);
}

// ---------- Tela sempre acesa ----------
let trava = null;
export const telaAcesaLigada = () => opcao('tela-acesa');
export const podeTelaAcesa = 'wakeLock' in navigator;
// O navegador solta a trava quando a aba some: pede de novo na volta. Devolve false se ele não deixar (bateria fraca)
export async function manterTelaAcesa() {
  if (!podeTelaAcesa || !telaAcesaLigada() || document.hidden || trava) return true;
  trava = navigator.wakeLock.request('screen');
  try { const t = trava = await trava; t.addEventListener('release', () => { if (trava === t) trava = null; }); if (!telaAcesaLigada()) t.release(); return true; } catch { trava = null; return false; }
}
document.addEventListener('visibilitychange', () => { manterTelaAcesa(); });
manterTelaAcesa();

// Ajustes da mesa presencial, no painel Rolagens
export const htmlPresencial = botaoCola => `<h3 style="margin:12px 0 6px">Mesa presencial</h3>
    <label class="check"><input type="checkbox" data-acao-check="presencial" ${presencialLigado() ? 'checked' : ''}> <span>Usar dados físicos: o site diz o que rolar e você digita o resultado</span></label>
    ${presencialLigado() ? `<label class="check"><input type="checkbox" data-acao-check="presencial-mestre" ${opcao('presencial-mestre') ? 'checked' : ''}> <span>Mestre: também nas ameaças e nas rolagens do mestre</span></label>` : ''}
    ${podeTelaAcesa ? `<label class="check"><input type="checkbox" data-acao-check="tela-acesa" ${telaAcesaLigada() ? 'checked' : ''}> <span>Não deixar a tela apagar</span></label>` : ''}
    ${botaoCola ? '<button class="btn pequeno" style="margin-top:6px" data-acao="cola-dados">📋 Cola de dados</button>' : ''}`;
export const checksPresencial = render => ({
  'presencial': el => { ligarOpcao('presencial', el.checked); render(); avisar(el.checked ? 'Mesa presencial ligada: role os dados de verdade e digite o que saiu.' : 'Mesa presencial desligada: o site volta a rolar.'); },
  'presencial-mestre': el => { ligarOpcao('presencial-mestre', el.checked); render(); },
  'tela-acesa': async el => { const quer = el.checked; ligarOpcao('tela-acesa', quer); if (!quer) { (await trava)?.release?.(); return avisar('A tela volta a apagar sozinha.'); } avisar(await manterTelaAcesa() ? 'A tela fica acesa enquanto o site estiver aberto.' : 'O celular não deixou agora. Pode ser a economia de bateria.', !trava); },
});

// Ouvintes de rolagem: cada rolagem registrada também vai para eles (ex.: o feed da mesa online)
export const ouvintesRolagem = [];
function registrar(item) {
  for (const fn of ouvintesRolagem) { try { fn(item); } catch (e) { console.warn(e); } }
  historico.unshift({ ...item, quando: Date.now() });
  historico = historico.slice(0, 60);
  salvarRolagens(historico);
  aoMudar();
}

// Todos os dados aparecem iguais na animação: não dá para saber antes qual deles vai valer
const dadosAnim = (valores, indice, lados = 20) => valores.slice(0, 12).map(v => ({ sides: lados, value: v, selected: true }));

// Teste de perícia/atributo/ataque. dados: { qtd, pior } (já com condições). bonus: soma fixa.
export async function rolarTesteUI({ titulo, quem = '', dados, bonus = 0, margem = 21, mult = 2, gruposCritico = 1, tipo = 'teste', formulaDano = '', criticoExtra = '', subtitulo = '', tituloDano = '', rotuloDano = '', pericia = '', partesDano, armaUid, decide, extra = '' }) {
  if (extra) { const n = await rolarSolto('Dado extra do teste', extra, quem); bonus += n; titulo += ` (+${extra}: ${n})`; }
  let { qtd, pior } = somarDados(dados, proxima.dados); // dados a mais ou a menos da bandeja
  const bonusTotal = bonus + proxima.bonus;
  const dt = Number(proxima.dt) || null;
  qtd = Math.max(1, Math.min(20, qtd)); proxima.dados = 0; proxima.bonus = 0;
  const valor = pedeDados(quem) ? await pedirD20({ titulo, quem, qtd, pior, bonus: bonusTotal, dt, lembrete: lembreteRerrolar({ tipo, quem, pericia, valores: [] }) }) : null;
  const r = rolarTeste({ qtd, pior, bonus: bonusTotal, margem, valor });
  const item = { tipo, titulo, quem, valores: r.valores, indice: r.indice, pior: r.pior, bonus: bonusTotal, total: r.total, dt, formulaDano, criticoExtra, mult, gruposCritico, margem, tituloDano, rotuloDano, pericia, partesDano, armaUid };
  item.critico = ehCritico(item, r.escolhido);
  if (valor) item.fisico = qtd; // quantos d20 a pessoa rolou; valores guarda só o que valeu
  await animar(item);
  await oferecerRerrolar(item, { decide });
  registrar(item);
  mostrarResultado(item);
  return item;
}

// adicional: dados ou bônus que só entram no crítico (ex.: "1d8+2"); somam ao total sem serem multiplicados.
// usarMedia: força (true) ou proíbe (false) o dano médio; sem valor, segue a opção "Dano médio" do navegador.
// partes: de onde vem cada pedaço da fórmula (as do ataque, em derivar); nota: aviso que sai junto com o resultado.
export async function rolarDanoUI({ titulo, quem = '', formula, multiplicador = 1, gruposCritico = 1, multiplicarExpressao = false, tipo = 'dano', rotulo = '', adicional = '', usarMedia, escondida = false, cadaDado = false, contra = false, arma = false, partes, nota = '' }) {
  const porMedia = usarMedia ?? danoMedioLigado();
  const calc = porMedia ? media : rolar;
  const opcoes = { multiplicador, gruposCritico, multiplicarExpressao };
  let r, extra = null, fisico = false;
  try {
    r = !porMedia && pedeDados(quem) ? await pedirSoma({ titulo, quem, formula, opcoes, adicional, cadaDado, lembrete: contra ? '' : lembreteRerrolar({ tipo, quem, rotulo, arma }) }) : null; fisico = !!r;
    if (!r) { r = calc(formula, opcoes); if (adicional) extra = calc(adicional); }
  } catch (e) { avisar(e.message, true); return null; }
  const formulaTotal = adicional ? `${formula} + ${adicional} (crítico)` : formula;
  const detalhe = extra ? `${r.detalhe} + crítico: ${extra.detalhe}` : r.detalhe;
  const item = { tipo, titulo, quem, formula: formulaTotal, multiplicador, multiplicarExpressao, total: r.total + (extra?.total || 0), detalhe, grupos: [...r.dados, ...(extra?.dados || [])], rotulo, media: porMedia, escondida, fisico, arma,
    ...(partes ? { partes: adicional ? [...partes, { nome: 'Extra do crítico', f: adicional }] : partes, gruposCritico } : {}), ...(nota ? { nota } : {}) };
  if (!porMedia) await animar(item);
  await oferecerRerrolar(item, { contra });
  registrar(item);
  mostrarResultado(item);
  return item;
}

async function animar(item) {
  if (item.fisico || !diceAnimationsEnabled()) return;
  try {
    if (item.valores) {
      await animateDice(dadosAnim(item.valores, item.indice), { label: item.titulo, total: item.total, subtitle: item.pior ? 'MENOS DE 1 DADO: VALE O PIOR' : `${item.valores.length}d20 · VALE O MELHOR`, dc: item.dt, natural: item.valores[item.indice], kind: item.tipo === 'ataque' ? 'attack' : 'check', criticalThreshold: item.margem || 21, quem: item.quem });
    } else {
      // d2 vira moeda e d100 vira dois d10 (dezenas e unidades); outros tamanhos não têm modelo 3D
      await animarDados(item.grupos, { label: item.titulo, total: item.total, subtitle: item.multiplicador > 1 ? `CRÍTICO ×${item.multiplicador}` : (item.rotulo || 'DANO'), kind: item.rotulo === 'CURA' ? 'heal' : item.rotulo === 'EFEITO' ? 'effect' : 'damage', quem: item.quem });
    }
  } catch (e) { console.warn(e); }
}
async function animarDados(grupos, textos) {
  if (!diceAnimationsEnabled()) return;
  try {
    const dice = grupos.filter(g => [2, 4, 6, 8, 10, 12, 20, 100].includes(g.lados)).flatMap(g => diceFromValues(g.lados, g.valores)).slice(0, 24);
    if (dice.length) await animateDice(dice, textos);
  } catch (e) { console.warn(e); }
}

export function htmlDadosD20(item) {
  return item.valores.map((v, i) => `<span class="${i === item.indice ? 'escolhido' : ''}">${v}</span>`).join('');
}
export function vereditoTexto(item) {
  if (item.critico) return ['critico', 'CRÍTICO'];
  if (item.dt) return item.total >= item.dt ? ['sucesso', `SUCESSO (DT ${item.dt})`] : ['falha', `FALHA (DT ${item.dt})`];
  return ['', ''];
}

// Dano de ataque: cada parte com nome e valor
const valorDaParte = v => `${v < 0 ? '−' : ''}${String(Math.abs(v)).replace('.', ',')}`;
const htmlSeparado = item => { const s = resultadoSeparado(item); return s ? `<div class="dano-separado">${s.map(([nome, v]) => `<div class="def-linha"><span>${esc(nome)}</span><b>${valorDaParte(v)}</b></div>`).join('')}</div>` : ''; };
const htmlOrigem = item => `${htmlSeparado(item)}<div class="origem-dano"><h3 class="titulo-vermelho">De onde veio</h3>${origemDoDano(item).map(l => `<div class="def-linha"><span>${esc(l.nome)}${l.conta ? `<small class="apagado">${esc(l.conta)}</small>` : ''}</span><b>${valorDaParte(l.valor)}</b></div>`).join('')}${item.media ? '<p class="apagado">Metade do dado mais meio ponto, em cada dado. O total arredonda para baixo.</p>' : ''}</div>`;
export const textoOrigem = item => origemDoDano(item).map(l => `${l.nome} ${valorDaParte(l.valor)}`).join(' · ');
// O que a ficha aberta pode somar quando o ataque acerta (Ataque Furtivo): o app.js diz qual ficha é
let acertoDe = () => '';
export const definirAcerto = fn => { acertoDe = fn; };
let raizModal = null;
export const definirRaizModal = el => { raizModal = el; };
// A tela é redesenhada ao salvar: guarda como achar de novo o botão que abriu a janela, não o botão
let voltarPara = '';
const comoAchar = el => (!el || el === document.body ? '' : el.id ? `#${CSS.escape(el.id)}` : el.tagName + [...el.attributes].filter(a => /^(data-|href$)/.test(a.name)).map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join(''));
export function fecharModal() {
  const aberta = raizModal?.firstChild; if (raizModal) raizModal.innerHTML = ''; document.body.style.overflow = '';
  if (aberta) requestAnimationFrame(() => {
    if (raizModal.firstChild || !voltarPara) return;
    if (document.activeElement === document.body) document.querySelector(voltarPara)?.focus({ preventScroll: true });
    voltarPara = '';
  });
}
const FOCAVEIS = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';
// Tab e Shift+Tab dão a volta dentro da janela aberta
export function tabNaJanela(ev) {
  const janela = raizModal?.querySelector('.modal'); if (!janela) return;
  const l = [...janela.querySelectorAll(FOCAVEIS)].filter(e => e.getClientRects().length), fora = !janela.contains(document.activeElement);
  if (!l.length || (!fora && document.activeElement !== (ev.shiftKey ? l[0] : l.at(-1)))) return;
  ev.preventDefault(); (ev.shiftKey ? l.at(-1) : l[0]).focus();
}
export function abrirModal(titulo, corpo, rodape = '', largo = false) {
  if (!raizModal.firstChild) voltarPara = comoAchar(document.activeElement) || voltarPara;
  raizModal.innerHTML = `<div class="fundo-modal" data-acao="fechar-modal-fundo"><section class="modal ${largo ? 'largo' : ''}" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
    <header><h2>${esc(titulo)}</h2><button class="icone-btn" data-acao="fechar-modal" aria-label="Fechar">✕</button></header>
    <div class="corpo-modal">${corpo}</div>${rodape ? `<footer>${rodape}</footer>` : ''}</section></div>`;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => raizModal.querySelector('.modal [autofocus], .modal footer .btn.sangue, .modal .icone-btn')?.focus({ preventScroll: true }));
}

// guarda o último ataque para o botão "Rolar dano"
let ultimo = null;
export const ultimaRolagem = () => ultimo;

let efeitoPendente;
export function oferecerEfeitoRitual(item, resolver) {
  const token = crypto.randomUUID();
  efeitoPendente = { token, resolver, item };
  mostrarResultado(item);
}

export async function resolverEfeitoRitual(token) {
  if (efeitoPendente?.token !== token || ultimo !== efeitoPendente.item) return;
  const { resolver } = efeitoPendente;
  efeitoPendente = null;
  fecharModal();
  await resolver();
}

function mostrarResultado(item) {
  ultimo = item;
  let corpo;
  if (item.valores) {
    const [classe, texto] = vereditoTexto(item);
    corpo = `<div class="resultado-grande">${item.critico ? '<span class="respingo-critico" aria-hidden="true"></span>' : ''}<div class="total">${item.total}</div>
      <div class="dados-d20" aria-label="Dados rolados">${htmlDadosD20(item)} ${item.bonus ? `<b>${comSinal(item.bonus)}</b>` : ''}</div>
      <p class="apagado dossie-txt" style="margin-top:6px">${item.pior ? `${item.fisico || item.valores.length}d20, fica com o PIOR.` : `${item.fisico || item.valores.length}d20, fica com o MELHOR.`}${item.fisico ? ' Dado físico.' : ''}${item.tipo === 'ataque' ? ` Crítico em ${item.margem}+ (×${item.mult}).` : ''}</p>
      ${texto ? `<div class="veredito ${classe}">${texto}</div>` : ''}</div>`;
  } else {
    const critico = item.multiplicador > 1 ? ` · crítico ×${item.multiplicador} (${item.multiplicarExpressao ? 'dano extra inteiro' : 'só os dados da arma'})` : '';
    corpo = `<div class="resultado-grande"><div class="total">${item.total}</div><p class="dossie-txt">${esc(item.formula)}${critico}${item.media ? ' · <b>dano médio</b> (sem rolar)' : ''}${item.fisico ? ' · dados físicos' : ''}</p>${item.partes ? '' : `<p class="apagado dossie-txt">${esc(item.detalhe)}</p>`}</div>${item.partes ? htmlOrigem(item) : ''}`;
  }
  if (item.nota) corpo += `<p class="aviso-regra">${esc(item.nota)}</p>`;
  if (item.tipo === 'ataque' && item.formulaDano) corpo += acertoDe(item);
  if (item.rerrolado) corpo += `<p class="apagado dossie-txt" style="text-align:center">Rolou de novo: ${esc(item.rerrolado.join(' · '))}</p>`;
  const deNovo = podeRerrolar(item) ? '<button class="btn fantasma" data-acao="rerrolar-ultimo">Rolar de novo</button>' : '';
  const rodape = deNovo + (efeitoPendente?.item === item
    ? `<button class="btn fantasma" data-acao="fechar-modal">Fechar</button><button class="btn sangue" data-acao="resolver-efeito-ritual" data-token="${efeitoPendente.token}">Resolver efeito do ritual</button>`
    : item.tipo === 'ataque' && item.formulaDano
    ? `<button class="btn${item.critico ? ' fantasma' : ''}" data-acao="rolar-dano-ultimo" data-crit="0">Dano normal</button><button class="btn${item.critico ? ' sangue' : ' fantasma'}" data-acao="rolar-dano-ultimo" data-crit="1">Dano crítico ×${item.mult}${item.criticoExtra ? ` +${esc(item.criticoExtra)}` : ''}</button>`
    : item.tipo === 'ritual' && item.formulaDano
      ? `<button class="btn fantasma" data-acao="fechar-modal">Fechar</button><button class="btn sangue" data-acao="rolar-dano-ultimo" data-crit="0">Rolar ${item.rotuloDano === 'CURA' ? 'cura' : 'dano'} (${esc(item.formulaDano)})</button>`
      : `<button class="btn sangue" data-acao="fechar-modal">Fechar</button>`);
  if (raizModal) abrirModal(item.titulo, corpo, rodape);
}

export function htmlHistorico() {
  if (!historico.length) return '<p class="apagado">Nenhuma rolagem ainda.</p>';
  return historico.map(h => {
    const [classe, texto] = h.valores ? vereditoTexto(h) : ['', ''];
    return `<div class="rolagem-item ${h.critico ? 'critico' : ''}"><span class="total">${h.total}</span><b>${esc(h.titulo)}</b>${h.quem ? ` <small>· ${esc(h.quem)}</small>` : ''}
      <div class="det">${h.valores ? `<span class="dados-d20">${h.valores.map((v, i) => i === h.indice ? `<b>${v}</b>` : v).join(', ')}</span>${h.pior ? ' (pior)' : ''}${h.fisico ? ' (dado físico)' : ''} ${h.bonus ? comSinal(h.bonus) : ''} ${texto ? '· ' + texto : ''}` : `${esc(h.formula)}${h.multiplicador > 1 ? ` ×${h.multiplicador}` : ''}: ${esc(h.partes ? textoOrigem(h) : h.detalhe)}${h.fisico ? ' (dados físicos)' : ''}`}${h.rerrolado ? ` · rolou de novo: ${esc(h.rerrolado.join(' · '))}` : ''}</div></div>`;
  }).join('');
}
