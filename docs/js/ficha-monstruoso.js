// ficha-monstruoso.js — a janela "Modificações do Monstruoso": etapa do dia, escolhas, efeitos e poderes. As contas estão em monstruoso.js.
import { ATRIBUTOS, NEX, PERICIAS } from './catalogo.js?v=0.84.1';
import { recuperar, sofrerDano } from './combate.js?v=0.84.1';
import { ELEM, ELEMENTOS_OPCOES, consumirProximas, gastar, janelaEscolha, janelaMultipla, textoCompleto } from './ficha-base.js?v=0.84.1';
import { ehComponente, nomeComponente } from './ficha-inventario.js?v=0.84.1';
import { acoesFicha } from './fichaUI.js?v=0.84.1';
import { zerarUsos } from './mecanica.js?v=0.84.1';
import { SACRIFICIO, linhasDoMonstro, naPele, normalizarMonstro, poderesDoMonstro, recuperaNaEtapa } from './monstruoso.js?v=0.84.1';
import { derivar } from './regras.js?v=0.84.1';
import { abrirModal, fecharModal, rolarDanoUI, rolarSolto } from './rolagem.js?v=0.84.1';
import { esc, inteiro, uid } from './util.js?v=0.84.1';

const HABS = { comb: { 2: 'Ser Amaldiçoado', 8: 'Ser Macabro', 13: 'Ser Assustador', 20: 'Ser Aterrorizante' }, esp: { 2: 'Ser Experimentado', 8: 'Ser Testado', 13: 'Ser Expurgado', 20: 'Ser Apavorante' }, ocu: { 2: 'Ser Escarificado', 8: 'Ser Perfurado', 13: 'Ser Rasgado', 20: 'Ser Mutilado' } };
const nomeAtr = id => ATRIBUTOS.find(a => a.id === id).nome, ORIGEM_FOME = 'Fome e sede do Monstruoso', maiuscula = t => t[0].toUpperCase() + t.slice(1);
const situacao = m => (!m.el ? 'Escolha o elemento' : m.feito ? `${maiuscula(m.etapa)} de hoje: ${m.artigo === 'o' ? 'feito' : 'feita'}` : m.fixo ? 'Efeitos permanentes' : `Falta ${m.artigo} ${m.etapa} de hoje`);

export const botaoMonstro = d => (d.monstro ? `<div class="linha" style="margin:4px 0 12px"><button class="btn sangue" data-acao="monstro-janela">Modificações do Monstruoso</button> <span class="etiqueta${d.monstro.ativo ? '' : ' alerta'}">${esc(situacao(d.monstro))}</span></div>` : '');
export const linhaMonstro = d => (d.monstro ? `<div class="status-item ${d.monstro.ativo ? 'positivo' : 'negativo'}"><div><b>Monstruoso${d.monstro.el ? ` · ${ELEM[d.monstro.el].nome}` : ''}</b><small>${esc(situacao(d.monstro))}</small></div><button class="btn pequeno" data-acao="monstro-janela">Modificações</button></div>` : '');

function janela(f) {
  const d = derivar(f), m = d.monstro; if (!m) return;
  const e = m.estado, k = d.pd ? 'PD' : 'PE', at = d.atributosEfetivos, linhas = linhasDoMonstro(m, at), rec = recuperaNaEtapa(m);
  const botao = (acao, texto, extra = '', classe = 'btn pequeno') => `<button class="${classe}" data-acao="${acao}" ${extra}>${texto}</button>`;
  const poder = p => {
    const max = p.cena?.(m), usado = f.usosCena[`monstro-${p.id}`] || 0, guardados = f.usosCena['monstro-dados'] || 0;
    const travado = !m.ativo || (max && usado >= max) || (p.dadoGuardado && !guardados) || (p.precisa && !f.efeitos.some(x => x.nome === p.precisa || x.uid === `monstro-${p.precisa}`));
    const preco = p.custo ? `${p.custo + d.custoCondicao} ${k}` : p.ate ? `1 a ${Math.max(1, at[p.ate])} ${k}` : max ? `${max - usado} de ${max} na cena` : p.dadoGuardado ? `${guardados} guardado(s)` : '';
    return `<div class="def-linha"><span><b>${esc(p.nome)}</b><small class="apagado">${esc(p.texto)}</small></span><span class="linha">${preco ? `<span class="etiqueta">${preco}</span>` : ''}${botao('monstro-usar', 'Usar', `data-id="${p.id}" aria-label="Usar: ${esc(p.nome)}" ${travado ? 'disabled' : ''}`, 'btn pequeno usar')}</span></div>`;
  };
  const escolhas = nivel => {
    if (m.tipo === 'esp' && nivel === 2 && m.el === 'conhecimento') { const max = m.tem(20) ? 3 : 2, l = e.pericias.slice(0, max); return `<div class="def-linha"><span><b>Perícias escolhidas (${l.length} de ${max})</b><small class="apagado">${l.map(id => esc(PERICIAS.find(p => p.id === id).nome)).join(', ') || 'Nenhuma ainda.'}</small></span>${botao('monstro-pericias', 'Escolher')}</div>`; }
    if (m.tipo === 'esp' && nivel === 8) { const [a, verbo, feito] = SACRIFICIO[m.el], n = m.sacrificio, max = f.atributos[a];
      return `<div class="def-linha"><span><b>${maiuscula(verbo)} ${nomeAtr(a)}: ${n} de ${max}</b><small class="apagado">Cada ponto ${feito} aumenta os efeitos acima, até o fim do dia. Não muda PV, ${k}, Sanidade nem perícias treinadas.</small></span><span class="linha" style="flex-wrap:nowrap">${botao('monstro-sacrificio', '−', `data-n="-1" aria-label="Devolver 1 ponto de ${nomeAtr(a)}" ${m.ativo && n > 0 ? '' : 'disabled'}`)}${botao('monstro-sacrificio', '+', `data-n="1" aria-label="${maiuscula(verbo)} 1 ponto de ${nomeAtr(a)}" ${m.ativo && n < max ? '' : 'disabled'}`)}</span></div>`; }
    if (m.tipo === 'esp' && nivel === 13 && m.el === 'energia') return `<div class="def-linha"><span><b>Item acoplado ao braço</b><small class="apagado">${esc(e.item) || 'Nenhum. Acoplar custa uma ação de interlúdio.'}</small></span>${botao('monstro-item', e.item ? 'Trocar' : 'Acoplar')}</div>`;
    if (m.tipo === 'ocu' && nivel === 8) { const l = f.rituais.filter(r => e.foraDaPele.includes(r.uid) || naPele(f, { ...m, ativo: true }, r));
      return `<p style="margin:8px 0 4px"><b>Rituais marcados na pele</b></p>${l.map(r => `<label class="check hab"><input type="checkbox" data-acao-check="monstro-pele" data-uid="${esc(r.uid)}" ${e.foraDaPele.includes(r.uid) ? '' : 'checked'}><span>${esc(r.nome)}</span></label>`).join('') || `<p class="apagado">Você ainda não conhece rituais de ${ELEM[m.el].nome}.</p>`}`; }
    if (m.perdidas.length && nivel === 13) return `<p class="apagado">Perícias esquecidas até o fim do próximo interlúdio: ${m.perdidas.map(id => esc(PERICIAS.find(p => p.id === id).nome)).join(', ')}.</p>`;
    return '';
  };
  const bloco = nivel => { const nome = HABS[m.tipo][nivel], tem = m.tem(nivel), poderes = poderesDoMonstro(m, nivel), livro = textoCompleto('habilidades', nome);
    return `<div class="hab${tem ? '' : ' trancada'}"><span class="meta"><span class="etiqueta">NEX ${NEX[nivel - 1]}%</span>${tem ? `<span class="etiqueta${m.ativo ? '' : ' alerta'}">${m.ativo ? 'Valendo' : 'Desligado'}</span>` : ''}</span><b>${nome}</b>
      ${linhas[nivel] ? `<ul class="novidades-lista">${linhas[nivel].map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${tem && m.el ? escolhas(nivel) + poderes.map(poder).join('') : ''}
      ${livro ? `<details class="texto-livro-box"><summary>Texto completo do livro</summary><div class="texto-completo">${esc(livro)}</div></details>` : ''}</div>`; };
  const avisos = [m.tipo === 'comb' && d.nexAtual >= 75 ? 'NEX 75%: você está permanentemente perturbado e perdeu o suporte da Ordem.' : '', m.tipo === 'comb' && d.nexAtual >= 99 ? 'NEX 99%: sua Sanidade é reduzida a 1. Quando ficar enlouquecendo, fica confuso.' : '', m.tipo === 'esp' && m.tem(13) && !m.ativo ? 'Sem o experimento de hoje, o braço paranormal está inutilizado.' : ''].filter(Boolean);
  abrirModal(`Monstruoso${m.el ? ` · ${ELEM[m.el].nome}` : ''}`, `<div class="monstro-janela">
    ${m.el ? '' : `<p>Escolha o elemento da trilha. Se você desenvolver afinidade, ela precisa ser com ele.</p>`}
    <div class="linha" role="group" aria-label="Elemento da trilha">${ELEMENTOS_OPCOES.map(([id, nome]) => botao('monstro-elemento', nome, `data-el="${id}" aria-pressed="${m.el === id}"`, `btn pequeno${m.el === id ? ' sangue' : ''}`)).join('')}</div>
    ${m.el ? `<div class="hab" style="margin:12px 0"><b>${esc(situacao(m))}</b>
      <p>${m.feito ? `Vale até o fim do dia. Dormir no interlúdio encerra o dia sozinho.` : `${m.acao ? m.acao + ' ' : 'Uma vez por dia. '}${rec ? `Recupera ${rec.formula} ${rec.recurso === 'pe' ? k : 'PV'} e liga` : 'Liga'} os efeitos abaixo.${m.fixo ? ' Os efeitos já são permanentes: ela só evita a fome e a sede.' : ''}`}</p>
      <div class="linha">${m.feito ? botao('monstro-fim-dia', 'Encerrar o dia', '', 'btn') : botao('monstro-etapa', `Fazer ${m.artigo} ${m.etapa} de hoje`, '', 'btn sangue') + botao('monstro-fome', `Passei o dia sem fazer: Fortitude DT ${15 + e.testesFome}`, '', 'btn')}</div>
      ${m.feito ? '' : `<p class="apagado" style="font-size:.88rem">Sem ${m.artigo === 'o' ? 'ele' : 'ela'}, valem as regras de fome e sede: cada falha piora (fraco, debilitado, inconsciente, morte)${e.falhasFome ? `. Falhas até agora: ${e.falhasFome}` : ''}.</p>`}
      ${m.ativo ? `<p>${k} calculados por <b>${nomeAtr(m.atrPE && (!m.peOpcional || at[m.atrPE] > at.pre) ? m.atrPE : 'pre')}</b>${m.atrDT ? `, DT dos rituais <b>${d.dtRitual}</b>` : ''}${m.manobra ? ` · manobras <b>+${m.manobra}</b>` : ''}${m.turnosMorrendo ? ` · morre no <b>${d.limiteMorrendo}º</b> turno morrendo` : ''}</p>` : ''}</div>` : ''}
    ${avisos.map(t => `<p class="aviso-regra">⚠ ${t}</p>`).join('')}
    ${m.el ? `<div class="lista-hab">${[2, 8, 13, 20].filter(n => n === 2 || d.trilha?.id === m.id).map(bloco).join('')}</div>` : ''}</div>`,
    '<button class="btn sangue" data-acao="fechar-modal">Pronto</button>', true);
}

export function acoesMonstruoso(ctx, h) {
  const { f, salvar, quem, testar } = h;
  const estado = ficha => (ficha.monstruoso ||= normalizarMonstro());
  const mudar = fn => { const ficha = f(); fn(estado(ficha), ficha); salvar(); const janelaAberta = () => document.querySelector('.monstro-janela')?.closest('.modal'), topo = janelaAberta()?.scrollTop; janela(ficha); if (topo) janelaAberta().scrollTop = topo; };
  const tirarFome = (e, ficha) => { for (const c of ['fraco', 'debilitado']) if (ficha.origemCondicao[c] === ORIGEM_FOME) { ficha.condicoes = ficha.condicoes.filter(x => x !== c); delete ficha.origemCondicao[c]; } Object.assign(e, { testesFome: 0, falhasFome: 0 }); };
  const devolver = (ficha, recurso, n) => { const d = derivar(ficha); return recuperar(ficha, d, recurso === 'pe' && d.pd ? 'pd' : recurso, n); };
  return {
    'monstro-janela': () => janela(f()),
    'monstro-elemento': el => mudar((e, ficha) => { if (ficha.escolhas.elementoTrilha === el.dataset.el) return; if (e.feito && !confirm('Trocar o elemento desliga os efeitos de hoje. Trocar?')) return; Object.assign(e, { feito: false, sacrificio: 0, perdidas: [] }); ficha.escolhas.elementoTrilha = el.dataset.el; }),
    'monstro-etapa': async () => {
      const m = derivar(f()).monstro, rec = recuperaNaEtapa(m), msgs = []; if (m.feito) return;
      const cura = rec ? await rolarSolto(`${maiuscula(m.etapa)}: ${rec.recurso.toUpperCase()}`, rec.formula, quem()) : 0;
      const temp = m.tipo === 'esp' && m.el === 'morte' ? await rolarSolto('PV temporários', m.tem(20) ? '4d6' : '2d6', quem()) : 0;
      mudar((e, ficha) => {
        if (m.tipo !== 'comb') { const it = ficha.itens.find(i => ehComponente(i) && i.nome === nomeComponente(m.el) && i.qtd > 0); if (it) it.qtd--; msgs.push(it ? '1 componente gasto' : `sem componente de ${ELEM[m.el].nome} no inventário: acerte com o mestre`); }
        e.feito = true; tirarFome(e, ficha);
        if (cura) { devolver(ficha, rec.recurso, cura); msgs.unshift(`+${cura} ${rec.recurso === 'pe' && derivar(ficha).pd ? 'PD' : rec.recurso.toUpperCase()}`); }
        if (temp) { ficha.recursos.pvTemp += temp; msgs.unshift(`+${temp} PV temporários`); }
      });
      ctx.avisar(`${maiuscula(m.etapa)}: efeitos ligados até o fim do dia${msgs.length ? ` · ${msgs.join(' · ')}` : ''}.`);
    },
    'monstro-fim-dia': () => { mudar((e, ficha) => zerarUsos(ficha, 'dia')); ctx.avisar('Novo dia: faça a etapa de hoje para ligar os efeitos.'); },
    'monstro-fome': async () => {
      const ficha = f(), P = derivar(ficha).PER.fortitude, dt = 15 + estado(ficha).testesFome; fecharModal();
      const r = await testar({ titulo: `Fome e sede · DT ${dt}`, quem: quem(), pericia: P.id, dados: P.dados, bonus: P.bonus }, P.atrUsado, ficha, dt), dono = f(), e = estado(dono);
      zerarUsos(dono, 'dia'); e.testesFome++;
      if (r.total < dt) {
        const c = ['fraco', 'debilitado', 'inconsciente'][e.falhasFome++];
        if (c) { dono.condicoes = [...new Set([...dono.condicoes, c])]; dono.origemCondicao[c] = ORIGEM_FOME; }
        ctx.avisar(c ? `Fome e sede: falhou. Você fica ${c}.` : 'Fome e sede: quarta falha. O agente morre.', true);
      } else ctx.avisar('Fome e sede: resistiu hoje.');
      salvar();
    },
    'monstro-sacrificio': el => mudar(e => { e.sacrificio = Math.max(0, derivar(f()).monstro.sacrificio + Number(el.dataset.n)); }),
    'monstro-pericias': () => { const max = derivar(f()).monstro.tem(20) ? 3 : 2; janelaMultipla({ titulo: 'Ser Experimentado: perícias', intro: `Escolha até ${max}. Enquanto o experimento valer, você é ${max === 3 ? 'expert' : 'treinado'} nelas.`, max, opcoes: PERICIAS.map(p => ({ valor: p.id, nome: p.nome })), aoConfirmar: l => { if (l.length) mudar(e => { e.pericias = l.slice(0, max); }); } }); },
    'monstro-item': () => { const nome = prompt('Qual item de uma mão está acoplado ao braço? (vazio = nenhum)', estado(f()).item); if (nome != null) mudar(e => { e.item = nome.trim().slice(0, 80); }); },
    'monstro-pele': el => mudar(e => { const u = el.dataset.uid; e.foraDaPele = el.checked ? e.foraDaPele.filter(x => x !== u) : [...new Set([...e.foraDaPele, u])]; }),
    'monstro-usar': async el => {
      const ficha = f(), d = derivar(ficha), m = d.monstro, k = d.pd ? 'PD' : 'PE'; if (!m?.ativo) return;
      const p = [2, 8, 13, 20].flatMap(n => poderesDoMonstro(m, n)).find(x => x.id === el.dataset.id); if (!p) return;
      const chave = `monstro-${p.id}`, usado = ficha.usosCena[chave] || 0; if (p.cena && usado >= p.cena(m)) return;
      if (p.esquecer) return janelaEscolha({ titulo: 'Deixar de ser treinado', intro: `Você recebe ${d.atributosEfetivos.int} dado(s) de bônus nesta cena. A perícia volta no fim do próximo interlúdio.`, opcoes: d.pericias.filter(x => x.grau >= 1).map(x => ({ valor: x.id, nome: x.nome })),
        aoEscolher: id => mudar((e, dono) => { e.perdidas = [...new Set([...e.perdidas, id])]; dono.usosCena['monstro-dados'] = (dono.usosCena['monstro-dados'] || 0) + d.atributosEfetivos.int; }) });
      let custo = p.custo || 0, qtd = 0, bonus = 0;
      if (p.ate) { const max = d.atributosEfetivos[p.ate], n = prompt(`${p.nome}: quantos ${k}? (1 a ${max})`, '1'); if (n == null) return; qtd = custo = inteiro(n, 0, max, 0); if (!qtd) return; }
      if (p.salto) { const n = prompt(`Quantos ${k} você gastou no ritual de Energia?`, '1'); if (n == null) return; bonus = inteiro(n, 0, 99, 0); }
      if (custo && !gastar(ficha, d, custo + d.custoCondicao, d.limiteAcao, custo, p.nome)) return ctx.avisar(`${k} insuficiente (precisa de ${custo + d.custoCondicao}).`, true);
      if (p.cena) ficha.usosCena[chave] = usado + 1;
      if (p.dadoGuardado) ficha.usosCena['monstro-dados']--;
      if (p.ef || p.salto) ficha.efeitos = [...ficha.efeitos.filter(x => x.uid !== chave || p.dadoGuardado), { uid: p.dadoGuardado ? uid() : chave, nome: p.nome, dura: p.dura, nota: p.texto.slice(0, 200), ef: p.salto ? { defesa: bonus } : { ...p.ef } }];
      ctx.salvarFicha(ficha);
      if (p.arma) { fecharModal(); ctx.render(); return acoesFicha(ctx)['rolar-ataque']({ dataset: { i: String(derivar(ficha).ataques.findIndex(a => a.uid === p.arma)) } }); }
      if (p.dano) { fecharModal(); ctx.render(); return rolarDanoUI({ titulo: p.nome, quem: quem(), formula: `${qtd}d${p.dano}`, rotulo: 'DANO DE ENERGIA' }); }
      if (p.instinto) { const n = prompt('Quanto dano você sofreu?', ''); if (n == null) return; const dt = 10 + inteiro(n, 0, 9999, 0), V = d.PER.vontade; fecharModal();
        const r = await testar({ titulo: `Instinto bestial · Vontade DT ${dt}`, quem: quem(), pericia: V.id, dados: V.dados, bonus: V.bonus }, V.atrUsado, ficha, dt); consumirProximas(ctx);
        return ctx.avisar(r.total >= dt ? 'Você se controlou.' : 'Falhou: a sua próxima ação padrão deve ser conjurar Forma Monstruosa.', r.total < dt); }
      if (p.voltar) { fecharModal(); const r = await testar({ titulo: 'Vigor DT 15 · voltar de morrendo', quem: quem(), dados: d.dadosAtributo.vig, bonus: d.bonusAtributo.vig || 0 }, 'vig', ficha, 15); if (r.total < 15) return ctx.avisar('Não passou: continua morrendo.', true);
        const dono = f(); dono.condicoes = dono.condicoes.filter(c => !['morrendo', 'inconsciente'].includes(c)); if (derivar(dono).atual.pv <= 0) dono.recursos.pv = 1; salvar(); return ctx.avisar('Você acorda com 1 PV.'); }
      let aviso = p.nome;
      if (p.sorte) { const n = await rolarSolto(p.nome, '1d100', quem()); aviso = n <= p.sorte ? `Deu ${n}: ignorou o dano a mais.` : `Deu ${n}: não ignorou.`; }
      if (p.recupera) { const f1 = p.formula || `${qtd}d${p.dado}`, n = /d/.test(f1) ? await rolarSolto(p.nome, f1, quem()) : Number(f1); devolver(f(), p.recupera, n); aviso = `${p.nome}: +${n} ${p.recupera === 'pe' ? k : 'PV'}.`; }
      if (p.temporarios) { const n = await rolarSolto('PV temporários da cena', m.pvTempCena, quem()); f().recursos.pvTemp += n; aviso = `Início da cena: +${n} PV temporários.`; }
      if (p.perdePv) { const n = await rolarSolto(p.nome, p.perdePv, quem(), { contra: true }); sofrerDano(f(), derivar(f()), n, { ignorarTemp: true }); aviso = `${p.nome}: você perdeu ${n} PV. O aliado recebe +1d20 em testes de Agilidade, Força e Vigor na cena.`; }
      if (custo) aviso += `${/[.!]$/.test(aviso) ? '' : '.'} −${custo + d.custoCondicao} ${k}.`;
      mudar(() => {}); ctx.avisar(aviso);
    },
  };
}
