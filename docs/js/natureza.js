// natureza.js — o que cada homebrew É para as regras (poder de classe, habilidade de trilha, classe nova…): opções, contas e avisos.
import { CLASSES, NEX, PERICIAS, TRILHA, TRILHAS } from './catalogo.js?v=0.65';
import { cumpreRequisito, ehSobrevivente, faixaEtaria, nivelEquivalente, nivelProgressao, temOpcional, trilhaDaFicha, trilhaLiberada } from './regras.js?v=0.65';
import { cabeMod } from './modificacao.js?v=0.65';
import { comMecanica, doLivroHb } from './mecanica.js?v=0.65';

const txt = (v, m) => (typeof v === 'string' ? v : '').slice(0, m), int = (v, min, max, p) => { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== '' && v != null ? Math.min(max, Math.max(min, n)) : p; };
const um = (ops, v) => (ops.some(([k]) => k === String(v ?? '')) ? String(v ?? '') : ''), nomeDe = (ops, v) => ops.find(([k]) => k === String(v ?? ''))?.[1] || '';
const JOGAVEIS = Object.entries(CLASSES).filter(([k]) => k !== 'mundano').map(([k, c]) => [k, c.nome]);
export const CONTA = [['', 'Falta dizer'], ['classe', 'Poder de classe'], ['geral', 'Poder geral (qualquer classe)'], ['paranormal', 'Poder paranormal'], ['extra', 'Poder extra, dado pelo mestre']];
export const FONTE = [['', 'Falta dizer'], ['trilha', 'De uma trilha'], ['classe', 'De uma classe'], ['extra', 'Habilidade nova, por fora']];
export const CLASSE = [['', 'Qualquer classe'], ...JOGAVEIS, ['propria', 'A classe nova do agente']];
export const DE_TRILHA = [['', 'A trilha do agente, seja qual for'], ['propria', 'A trilha própria do agente'], ...TRILHAS.map(t => [t.id, `${t.nome} (${CLASSES[t.classe].nome})`])];
export const NIVEL = NEX.map((n, i) => [String(i + 1), `NEX ${n}%`]);
export const BASES = JOGAVEIS.filter(([k]) => k !== 'sobrevivente');
export const ARMAS_PROF = [['simples', 'Simples'], ['taticas', 'Simples e táticas'], ['pesadas', 'Simples, táticas e pesadas']], PROTECOES_PROF = [['', 'Nenhuma'], ['leve', 'Leves'], ['pesada', 'Leves e pesadas']];
// A pergunta "o que é este homebrew?": [id, tipo, o que já fica respondido, nome, explicação]
export const ESPECIES = [
  ['poder-classe', 'Poder', { conta: 'classe' }, 'Poder de classe', 'Ocupa uma vaga de poder de classe. A ficha confere a classe e o pré-requisito.'],
  ['poder-geral', 'Poder', { conta: 'geral' }, 'Poder geral', 'Qualquer classe pode ter. Ocupa a mesma vaga de poder de classe.'],
  ['poder-paranormal', 'Poder', { conta: 'paranormal' }, 'Poder paranormal', 'Conta no limite de poderes paranormais, que vem de Transcender.'],
  ['poder-extra', 'Poder', { conta: 'extra' }, 'Poder extra', 'Dado pelo mestre: não ocupa vaga nenhuma.'],
  ['hab-trilha', 'Habilidade', { fonte: 'trilha', nivel: '2' }, 'Habilidade de trilha', 'Entra numa trilha que já existe. Só vale com a trilha e o NEX certos.'],
  ['hab-classe', 'Habilidade', { fonte: 'classe' }, 'Habilidade de classe', 'A classe ganha de graça em certo NEX. Não ocupa vaga.'],
  ['hab-nova', 'Habilidade', { fonte: 'extra' }, 'Habilidade nova', 'Por fora da classe e da trilha: vale sempre e não ocupa vaga.'],
  ['classe', 'Classe', null, 'Classe nova', 'PV, PE, Sanidade, proficiências e habilidades próprias.'],
  ['trilha', 'Trilha', null, 'Trilha nova', 'Até 4 habilidades, liberadas pelo NEX.'], ['origem', 'Origem', null, 'Origem nova', 'Duas perícias treinadas e um poder.'],
  ...[['ritual', 'Ritual', 'Elemento, círculo, três formas e efeitos.'], ['arma', 'Arma', 'Dano, crítico e alcance.'], ['protecao', 'Proteção', 'Defesa e RD.'], ['municao', 'Munição', 'Ocupa espaço e se gasta.'], ['item', 'Item', 'Qualquer objeto comum.'], ['amaldicoado', 'Item amaldiçoado', 'Com elemento e maldições.']].map(([id, t, x]) => [id, t, null, t, x]),
  ['modificacao', 'Modificação', null, 'Modificação ou maldição', 'Melhora qualquer arma ou proteção, pela janela Modificar.'],
  ['condicao', 'Condição', null, 'Condição, doença ou veneno', 'Bênção, maldição ou doença: vale enquanto durar.'],
  ['regra', 'Regra da casa', null, 'Regra da casa', 'Só texto, para consultar.'], ['criatura', 'Criatura', null, 'Criatura', 'PV, Defesa e ataques. Vira ameaça pronta para o combate.'], ['outro', 'Outro', null, 'Outra coisa', 'Só texto.'],
];
// Quais perguntas fazem sentido, dada a resposta principal
export const cabe = (tipo, k, d) => (tipo === 'Habilidade' ? { trilha: d.fonte === 'trilha', classe: d.fonte === 'classe', nivel: ['trilha', 'classe'].includes(d.fonte) }[k] ?? true
  : tipo === 'Modificação' ? cabeMod(k, d)
  : tipo === 'Condição' ? k !== 'turnos' || d.dura === 'turno'
  : tipo === 'Arma' ? k !== 'extraMultiplica' || !!d.danoSec
  : tipo === 'Criatura' ? { presencaDano: !!Number(d.presencaDt), presencaNex: !!Number(d.presencaDt) }[k] ?? !(Number(/^(?:ataque|dados|bonus|dano|margem|mult|nota)(\d)$/.exec(k)?.[1]) > Number(d.quantosAtaques))
  : tipo === 'Classe' ? !(Number(/^(?:nome|nivel|texto)(\d)$/.exec(k)?.[1]) > Number(d.quantas))
  : tipo === 'Poder' ? { classe: d.conta === 'classe', elemento: d.conta === 'paranormal' }[k] ?? true : true);
export const faltaDizer = h => !!h.dados && ((h.tipo === 'Habilidade' && !h.dados.fonte) || (h.tipo === 'Poder' && !h.dados.conta));

// ---------- o que fica guardado na ficha (só em quem tem) ----------
export const limparPoder = p => { const conta = um(CONTA, p?.conta); return conta ? { conta, ...(conta === 'classe' ? { classe: um(CLASSE, p.classe) } : {}), ...(conta === 'paranormal' ? { elemento: ['conhecimento', 'energia', 'morte', 'sangue'].includes(p.elemento) ? p.elemento : '' } : {}) } : {}; };
export const limparHabilidade = h => { const fonte = um(FONTE, h?.fonte); return fonte ? { fonte, ...(fonte === 'trilha' ? { trilha: um(DE_TRILHA, h.trilha) } : {}), ...(fonte === 'classe' ? { classe: um(CLASSE, h.classe) } : {}), ...(fonte !== 'extra' ? { nivel: int(h.nivel, 1, 20, 1) } : {}) } : {}; };
export function limparClasse(c) {
  if (!c || typeof c !== 'object' || !txt(c.nome, 60).trim() || !BASES.some(([k]) => k === c.base)) return null;
  const par = (v, a, b, p) => [int(v?.[0], 0, a, p[0]), int(v?.[1], 0, b, p[1])], b = CLASSES[c.base];
  return { ...doLivroHb(c), uid: 'classe', nome: txt(c.nome, 60), resumo: txt(c.resumo, 6000), base: c.base, herda: !!c.herda, pv: par(c.pv, 99, 30, b.pv), pe: par(c.pe, 30, 20, b.pe), san: par(c.san, 99, 30, b.san), pd: par(c.pd, 99, 30, b.pd), grau: int(c.grau, 0, 10, b.grauTreinamento),
    pericias: { fixas: [...new Set(Array.isArray(c.pericias?.fixas) ? c.pericias.fixas : [])].filter(p => PERICIAS.some(x => x.id === p)).slice(0, 4), livres: int(c.pericias?.livres, 0, 15, b.pericias.livres) },
    armas: ARMAS_PROF.some(([k]) => k === c.armas) ? c.armas : 'simples', protecoes: um(PROTECOES_PROF, c.protecoes),
    habilidades: Array.from({ length: Math.min(8, Math.max(4, c.habilidades?.length || 0)) }, (_, i) => { const h = c.habilidades?.[i]; return { uid: `classe-${i + 1}`, nome: txt(h?.nome, 80), nivel: int(h?.nivel, 1, 20, 1), resumo: txt(h?.resumo, 6000), ...comMecanica(h) }; }) };
}
// ---------- classe nova: a progressão é a da base; números, proficiências e habilidades são os dela ----------
export const classeNova = f => (f.classePropria && f.classePropria.base === f.classe ? f.classePropria : null);
export const herdaBase = f => classeNova(f)?.herda ?? true; // Ataque Especial, Perito, rituais do ocultista…
export function classeDaFicha(f) {
  const b = CLASSES[f.classe], c = classeNova(f); if (!c) return b;
  const suas = c.habilidades.filter(h => h.nome), prog = {};
  for (let i = 1; i <= 20; i++) prog[i] = [...[b.prog?.[i] || []].flat().filter(x => c.herda || ['trilha', 'poder', 'atributo', 'grau', 'versatilidade'].includes(x)), ...suas.filter(h => h.nivel === i).map(h => h.nome)];
  return { ...b, nome: c.nome, lema: c.resumo, pv: c.pv, pe: c.pe, san: c.san, pd: c.pd, grauTreinamento: c.grau, prog, prof: { simples: true, ...(c.armas !== 'simples' ? { taticas: true } : {}), ...(c.armas === 'pesadas' ? { pesadas: true } : {}), ...(c.protecoes ? { leve: true } : {}), ...(c.protecoes === 'pesada' ? { pesada: true } : {}) },
    proficiencias: [`Armas: ${nomeDe(ARMAS_PROF, c.armas).toLowerCase()}`, `Proteções: ${nomeDe(PROTECOES_PROF, c.protecoes).toLowerCase()}`], habilidades: [...(c.herda ? b.habilidades : []), ...suas] };
}
// ---------- contas ----------
export const ocupaVaga = p => p.id !== 'proprio' || ['classe', 'geral'].includes(p.conta);
export const nivelAlcancado = (f, nivel) => (ehSobrevivente(f) ? f.estagio : temOpcional(f, 'patentes') ? nivelEquivalente(f) : nivelProgressao(f)) >= nivel;
const daTrilha = (f, h) => !!f.trilha && (!h.trilha || h.trilha === f.trilha);
export const daClasse = (f, x) => !x.classe || (x.classe === 'propria' ? !!classeNova(f) : x.classe === f.classe);
export function habilidadeVale(f, h) {
  if (h.fonte === 'trilha') return daTrilha(f, h) && trilhaLiberada(f, ehSobrevivente(f) ? h.nivel : h.nivel <= 2 ? 2 : h.nivel <= 8 ? 8 : h.nivel <= 13 ? 13 : 20) && (temOpcional(f, 'patentes') || nivelAlcancado(f, h.nivel));
  return h.fonte !== 'classe' || (daClasse(f, h) && nivelAlcancado(f, h.nivel));
}
const nivelEscrito = (f, n) => (f && ehSobrevivente(f) ? `estágio ${n}` : `NEX ${NEX[n - 1]}%`);
// "Poder de classe · Ocultista", "Habilidade de trilha · Lâmina Paranormal · NEX 40%"
export function textoNatureza(x, f) {
  if (x.conta) return [nomeDe(CONTA, x.conta), x.conta === 'classe' && nomeDe(CLASSE, x.classe), x.elemento && x.elemento[0].toUpperCase() + x.elemento.slice(1)].filter(Boolean).join(' · ');
  if (x.fonte === 'trilha') return `Habilidade de trilha · ${x.trilha === 'propria' ? f?.trilhaPropria?.nome || 'trilha própria' : TRILHA[x.trilha]?.nome || 'qualquer trilha'} · ${nivelEscrito(f, x.nivel)}`;
  if (x.fonte === 'classe') return `Habilidade de classe · ${x.classe === 'propria' ? f?.classePropria?.nome || 'classe nova' : nomeDe(CLASSE, x.classe)} · ${nivelEscrito(f, x.nivel)}`;
  return x.fonte === 'extra' ? 'Habilidade nova' : '';
}
export const semNatureza = f => [...f.poderes.filter(p => p.id === 'proprio' && !p.conta), ...f.habilidadesProprias.filter(h => !h.fonte)].filter(x => !f.homebrewsResolver?.includes(x.uid));
export function avisosNatureza(f, d) {
  const l = [], agente = classeDaFicha(f).nome;
  for (const p of f.poderes) if (p.id === 'proprio') {
    if (p.conta === 'classe' && !daClasse(f, p)) l.push(`"${p.nome}" é poder de ${nomeDe(CLASSE, p.classe)}, e o agente é ${agente}.`);
    if (cumpreRequisito(f, d, p.requisito) === false) l.push(`"${p.nome}": pré-requisito não cumprido (${p.requisito}).`);
  }
  for (const h of f.habilidadesProprias) {
    if (h.fonte === 'trilha' && !daTrilha(f, h)) l.push(`"${h.nome}" é habilidade de ${h.trilha ? `trilha (${h.trilha === 'propria' ? 'a trilha própria' : TRILHA[h.trilha].nome})` : 'trilha'}, e o agente ${f.trilha ? `é ${trilhaDaFicha(f)?.nome}` : 'ainda não tem trilha'}: ela não está valendo.`);
    if (h.requisito && cumpreRequisito(f, d, h.requisito) === false) l.push(`"${h.nome}": pré-requisito não cumprido (${h.requisito}).`);
    if (h.fonte === 'classe' && !daClasse(f, h)) l.push(`"${h.nome}" é habilidade de ${nomeDe(CLASSE, h.classe)}, e o agente é ${agente}: ela não está valendo.`);
  }
  for (const p of classeNova(f)?.pericias.fixas || []) if (!f.pericias[p]) l.push(`A classe "${agente}" treina ${PERICIAS.find(x => x.id === p).nome}, que não está treinada.`);
  const t = f.trilha === 'propria' && f.trilhaPropria; if (t && t.classe && t.classe !== f.classe) l.push(`A trilha "${t.nome}" é de ${CLASSES[t.classe].nome}, e o agente é ${agente}.`);
  if (f.origem === 'propria' && !faixaEtaria(f)?.origem) for (const p of f.origemPropria.pericias || []) if (!f.pericias[p]) l.push(`A origem "${f.origemPropria.nome}" treina ${PERICIAS.find(x => x.id === p).nome}, que não está treinada.`);
  return l;
}
