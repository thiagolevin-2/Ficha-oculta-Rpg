// homebrew.js — o Livro de homebrews (um só para o site: menu, mestre e agentes): formulários por tipo, uso na ficha, exportar e importar.
// h.dados = null: texto livre (é o caso de tudo que foi escrito antes da 0.54). Com dados, entra pronto na ficha.
import { ATRIBUTOS, CLASSES, ELEMENTOS, PERICIAS, TIPOS_DANO, MODIFICACOES, ITEM_INFO, RITUAIS } from './catalogo.js?v=0.84.1';
import { editorMecanica, lerEditor, problemaMecanica } from './ficha-mecanica.js?v=0.84.1';
import { formulaCerta, normalizarMecanica, temPassivo, textoMecanica } from './mecanica.js?v=0.84.1';
import { AMALDICOADOS, ELEMENTOS_MALDICAO, registrarMaldições } from './amaldicoados.js?v=0.84.1';
import { ARMAS_PROF, BASES, CLASSE, CONTA, DE_TRILHA, ESPECIES, FONTE, NIVEL, PROTECOES_PROF, cabe, classeDaFicha, faltaDizer } from './natureza.js?v=0.84.1';
import { MALDICAO, NUMEROS, ONDE, limparModificacao, serveEm } from './modificacao.js?v=0.84.1';
import { categoriaEquipamento, normalizar, imagem, faixaEtaria } from './regras.js?v=0.84.1';
import { acoesAtualizar, oferecerAtualizacao, usaNaFicha } from './atualizar-fichas.js?v=0.84.1';
import { abrirModal, fecharModal } from './rolagem.js?v=0.84.1';
import { comSinal, esc, uid, inteiro, numero, semAcento, baixarArquivo, escolherArquivo, reduzirImagem } from './util.js?v=0.84.1';

const txt = (v, m = 200) => (typeof v === 'string' ? v : '').slice(0, m);
const NOME_EL = Object.fromEntries(ELEMENTOS.map(e => [e.id, e.nome]));
const maiuscula = s => s[0].toUpperCase() + s.slice(1);

// ---------- Campos de cada tipo: [chave, rótulo, tipo, opções | [mín, máx, padrão, passo] | tamanho, dica] ----------
const CATEGORIA = ['categoria', 'Categoria', 'sel', [['0', '0'], ['1', 'I'], ['2', 'II'], ['3', 'III'], ['4', 'IV']]];
const espacos = n => ['espacos', 'Espaços', 'num', [0, 20, n, .5]];
const QTD = ['qtd', 'Quantidade', 'num', [0, 999, 1]], LISTA_PERICIAS = [['', '—'], ...PERICIAS.map(p => [p.id, p.nome])];
const DANOS = ['C', ...Object.keys(TIPOS_DANO).filter(k => k !== 'C')].map(k => [k, maiuscula(TIPOS_DANO[k])]); // corte primeiro: é o padrão de uma arma nova
const OITO = [1, 2, 3, 4, 5, 6, 7, 8], SEIS = OITO.slice(0, 6), TESTES_CRIATURA = [['iniciativa', 'Iniciativa'], ['percepcao', 'Percepção'], ['fortitude', 'Fortitude'], ['reflexos', 'Reflexos'], ['vontade', 'Vontade']];
// Jeitos de atacar que a arma de homebrew pode ter (as propriedades de PROPRIEDADES_ARMA)
export const JEITOS_ARMA = [['agil', 'Ágil (Agilidade no lugar da Força)'], ['duas', 'Dano maior com as duas mãos'], ['rajada', 'Automática (atira rajadas)'], ['arremesso', 'Pode ser arremessada']];
const CAMPOS = {
  Ritual: [
    ['elemento', 'Elemento', 'sel', ELEMENTOS.map(e => [e.id, e.nome])], ['circulo', 'Círculo', 'sel', ['1', '2', '3', '4'].map(n => [n, `${n}º`])],
    ['execucao', 'Execução', 'txt', 40, 'padrão'], ['alcance', 'Alcance', 'txt', 40, 'curto'], ['alvo', 'Alvo', 'txt', 38, '1 ser'], ['area', 'Área', 'txt', 38, 'esfera de 6 m'],
    ['duracao', 'Duração', 'txt', 40, 'cena'], ['resistencia', 'Resistência', 'txt', 60, 'Vontade anula'], ['tipoDados', 'Os dados são de', 'sel', [['dano', 'Dano'], ['cura', 'Cura']]],
    ['formula', 'Dados: forma básica', 'dados', 40, '3d6'], ['formulaDiscente', 'Dados: discente', 'dados', 40, '5d6'], ['custoDiscente', 'Discente: custo a mais (PE)', 'num', [0, 30, 2]],
    ['formulaVerdadeiro', 'Dados: verdadeiro', 'dados', 40, '8d6'], ['custoVerdadeiro', 'Verdadeiro: custo a mais (PE)', 'num', [0, 30, 5]],
    ['efeitoDiscente', 'O que muda na forma discente', 'longo', 400], ['efeitoVerdadeiro', 'O que muda na forma verdadeira', 'longo', 400],
  ],
  Arma: [
    ['uso', 'Tipo de ataque', 'sel', [['corpo', 'Corpo a corpo'], ['arremesso', 'Arremesso'], ['disparo', 'Disparo'], ['fogo', 'Arma de fogo']]], ['prof', 'Proficiência', 'sel', [['simples', 'Simples'], ['taticas', 'Tática'], ['pesadas', 'Pesada']]],
    ['dano', 'Dano', 'dados', 18, '1d8'], ['tipo', 'Tipo de dano', 'sel', DANOS], ['danoSec', 'Dano secundário', 'dados', 18, '1d6'], ['tipoSec', 'Tipo do secundário', 'sel', [['', '—'], ...DANOS, ...ELEMENTOS.filter(e => e.id !== 'energia').map(e => [e.id, e.nome])]],
    ['extraMultiplica', 'Secundário no crítico', 'sel', [['nao', 'Não multiplica'], ['sim', 'Multiplica']]],
    ['margem', 'Margem de ameaça', 'num', [2, 20, 20]], ['mult', 'Multiplicador', 'num', [2, 6, 2]], ['criticoExtra', 'Extra só no crítico', 'dados', 30, '1d8'], ['alcance', 'Alcance', 'txt', 20, 'curto'],
    ['maos', 'Mãos', 'sel', [['1', 'Uma'], ['2', 'Duas']]], ...JEITOS_ARMA.map(([k, n]) => [k, n, 'sel', [['nao', 'Não'], ['sim', 'Sim']]]), ['municao', 'Munição', 'txt', 40, 'Balas curtas'], ['bonusAtaque', 'Bônus no ataque', 'num', [-20, 30, 0]], ['bonusDano', 'Bônus no dano', 'num', [-20, 50, 0]], ['capacidade', 'Tiros por carga (regra de munição)', 'num', [0, 200, 0]], CATEGORIA, espacos(1), ['mods', 'Modificações e maldições', 'mods'],
  ],
  Munição: [['para', 'Para qual arma', 'txt', 60, 'Armas de fogo leves'], QTD, CATEGORIA, espacos(1)],
  Proteção: [['peso', 'Tipo de proteção', 'sel', [['leve', 'Leve'], ['pesada', 'Pesada'], ['escudo', 'Escudo']]], ['defesa', 'Defesa', 'num', [0, 20, 5]], ['rd', 'RD', 'num', [0, 20, 0]], CATEGORIA, espacos(2), ['mods', 'Modificações e maldições', 'mods']],
  Item: [QTD, CATEGORIA, espacos(1)],
  'Item amaldiçoado': [['elemento', 'Elemento', 'sel', ELEMENTOS_MALDICAO.map(e => [e, NOME_EL[e]])], QTD, CATEGORIA, espacos(1), ['maldicoes', 'Maldições de acessório', 'maldicoes']],
  Habilidade: [['fonte', 'De onde vem', 'sel', FONTE], ['trilha', 'De qual trilha', 'sel', DE_TRILHA], ['classe', 'De qual classe', 'sel', CLASSE], ['nivel', 'A partir de', 'sel', NIVEL], ['requisito', 'Pré-requisito', 'txt', 120, 'For 2, NEX 30%'], ['custo', 'Custo', 'txt', 30, '2 PE']],
  Poder: [['conta', 'Que poder é', 'sel', CONTA], ['classe', 'De qual classe', 'sel', CLASSE], ['elemento', 'Elemento', 'sel', [['', '—'], ...ELEMENTOS.filter(e => ['conhecimento', 'energia', 'morte', 'sangue'].includes(e.id)).map(e => [e.id, e.nome])]], ['requisito', 'Pré-requisito', 'txt', 120, 'For 2, NEX 30%'], ['custo', 'Custo', 'txt', 30, '2 PE']],
  Classe: [['base', 'Segue a progressão de', 'sel', BASES], ['herda', 'Habilidades dessa classe', 'sel', [['nao', 'Não ganha, só as que eu criar'], ['sim', 'Ganha, junto com as minhas']]],
    ['pvIni', 'PV iniciais (+ Vigor)', 'num', [1, 99, 16]], ['pvNivel', 'PV por NEX (+ Vigor)', 'num', [0, 30, 3]], ['peIni', 'PE iniciais (+ Presença)', 'num', [0, 30, 3]], ['peNivel', 'PE por NEX (+ Presença)', 'num', [0, 20, 3]], ['sanIni', 'Sanidade inicial', 'num', [0, 99, 16]], ['sanNivel', 'Sanidade por NEX', 'num', [0, 30, 4]],
    ['pdIni', 'Determinação inicial (se usar)', 'num', [0, 99, 8]], ['pdNivel', 'Determinação por NEX', 'num', [0, 30, 4]], ['armas', 'Armas que sabe usar', 'sel', ARMAS_PROF], ['protecoes', 'Proteções que sabe usar', 'sel', PROTECOES_PROF], ['grau', 'Perícias por grau de treinamento (+ Int)', 'num', [0, 10, 3]],
    ...[1, 2, 3, 4].map(i => [`fixa${i}`, `Perícia da classe ${i}`, 'sel', LISTA_PERICIAS]), ['livres', 'Perícias à escolha (+ Int)', 'num', [0, 15, 3]], ['quantas', 'Quantas habilidades', 'sel', OITO.map(i => [String(i), String(i)])],
    ...OITO.flatMap(i => [[`nome${i}`, `Habilidade ${i}`, 'txt', 80], [`nivel${i}`, 'A partir de', 'sel', NIVEL], [`texto${i}`, `O que a habilidade ${i} faz`, 'longo', 6000]])],
  Trilha: [['classe', 'Classe', 'sel', [['', 'Qualquer'], ...Object.entries(CLASSES).filter(([k]) => k !== 'mundano').map(([k, c]) => [k, c.nome])]],
    ...['NEX 10%', 'NEX 40%', 'NEX 65%', 'NEX 99%'].flatMap((n, i) => [[`nome${i + 1}`, `Habilidade de ${n}`, 'txt', 80], [`texto${i + 1}`, `O que ela faz (${n})`, 'longo', 6000]])],
  Origem: [...[1, 2].map(i => [`pericia${i}`, `Perícia treinada ${i}`, 'sel', LISTA_PERICIAS]), ['poder', 'Nome do poder', 'txt', 60]],
  Modificação: [['onde', 'Onde entra', 'sel', ONDE], ['maldicao', 'É uma maldição?', 'sel', MALDICAO], ...[['ataque', 'Bônus no ataque'], ['dano', 'Bônus no dano'], ['dados', 'Dados a mais, iguais aos da arma']].map(([k, n]) => [k, n, 'num', [...NUMEROS[k], 0]]), ['danoDados', 'Dano extra', 'dados', 20, '1d6'], ['multiplica', 'Dano extra no crítico', 'sel', [['nao', 'Não multiplica'], ['sim', 'Multiplica']]],
    ...[['margem', 'Margem de ameaça (+1: 20 vira 19)'], ['mult', 'Multiplicador de crítico a mais'], ['defesa', 'Defesa a mais'], ['rd', 'RD a mais'], ['espacos', 'Espaços a mais ou a menos']].map(([k, n]) => [k, n, 'num', [...NUMEROS[k], 0]])],
  Criatura: [['especie', 'O que é', 'sel', ['Criatura paranormal', 'Pessoa', 'Cultista', 'Animal', 'Outro'].map(n => [n, n])], ['elemento', 'Elemento', 'sel', [['', 'Sem elemento'], ...ELEMENTOS.map(e => [e.id, e.nome])]], ['vd', 'VD', 'num', [0, 999, 20]], ['tamanho', 'Tamanho', 'txt', 20, 'Médio'],
    ['pv', 'PV', 'num', [1, 99999, 20]], ['defesa', 'Defesa', 'num', [0, 99, 15]], ['desl', 'Deslocamento', 'txt', 60, '9m'], ...ATRIBUTOS.map(a => [a.id, a.nome, 'num', [0, 10, 1]]),
    ...TESTES_CRIATURA.map(([k, n]) => [k, `${n} (bônus)`, 'num', [-20, 60, 0]]), ['resistencias', 'Resistências', 'txt', 300, 'Morte 10'], ['vulnerabilidades', 'Vulnerabilidades', 'txt', 300, 'Energia'], ['sentidos', 'Sentidos', 'txt', 200, 'visão no escuro'],
    ['presencaDt', 'Presença perturbadora: DT (0 = não tem)', 'num', [0, 99, 0]], ['presencaDano', 'Presença: dano mental', 'dados', 30, '2d6'], ['presencaNex', 'Presença: NEX imune', 'num', [0, 99, 0]], ['quantosAtaques', 'Quantos ataques', 'sel', ['1', '2', '3', '4', '5', '6', '0'].map(n => [n, n])],
    ...SEIS.flatMap(i => [[`ataque${i}`, `Ataque ${i}`, 'txt', 60, 'Garras'], [`dados${i}`, 'd20 no ataque', 'num', [1, 10, 2]], [`bonus${i}`, 'Bônus no ataque', 'num', [-20, 80, 10]], [`dano${i}`, 'Dano', 'dados', 30, '2d6+5'], [`margem${i}`, 'Margem de ameaça', 'num', [2, 20, 20]], [`mult${i}`, 'Multiplicador', 'num', [2, 6, 2]], [`nota${i}`, 'Detalhe', 'txt', 200, 'corte, alcance curto']]),
    ['habilidades', 'Habilidades e ações', 'longo', 12000]],
  Condição: [['efeito', 'É boa ou ruim', 'sel', [['negativo', 'Ruim (doença, veneno, maldição)'], ['positivo', 'Boa (bênção, proteção)']]], ['dura', 'Quanto dura', 'sel', [['permanente', 'Até alguém tirar'], ['cena', 'Até o fim da cena'], ['turno', 'Alguns turnos']]], ['turnos', 'Quantos turnos', 'num', [1, 99, 3]]],
};
export const TIPOS_HOMEBREW = ['Regra da casa', ...Object.keys(CAMPOS).filter(t => t !== 'Criatura'), 'Criatura', 'Outro'];
export const TIPOS_FICHA = ['Classe', 'Trilha', 'Origem', 'Poder', 'Habilidade', 'Ritual', 'Arma', 'Proteção', 'Munição', 'Item', 'Item amaldiçoado', 'Condição', 'Modificação'];
const PREFIXO = 'Acessório amaldiçoado: ', MALDICOES = Object.keys(AMALDICOADOS).filter(n => n.startsWith(PREFIXO));
const comPartes = tipo => tipo === 'Trilha' || tipo === 'Classe'; // um efeito mecânico para cada uma das 4 habilidades
const quantasPartes = (tipo, d) => (tipo === 'Classe' ? Number(d?.quantas) || 4 : 4);
const comMec = tipo => TIPOS_FICHA.includes(tipo); // os campos da criatura viram ameaça: ela não entra em ficha
// A mesma regra da ficha: a modificação depende do tipo de ataque ou do peso; a maldição de arma vale para qualquer arma
const modServe = (m, chave) => m.para.includes(m.maldicao && !['leve', 'pesada', 'escudo'].includes(chave) ? 'corpo' : chave);
export { formulaCerta };

export function normalizarDados(tipo, d) {
  d = d && typeof d === 'object' ? d : {};
  const o = {};
  // classe da 0.58, sem o campo: conta as que têm nome
  if (tipo === 'Classe' && d.quantas == null) d = { ...d, quantas: Math.max(4, ...OITO.filter(i => d[`nome${i}`])) };
  for (const [k, , t, x] of CAMPOS[tipo]) {
    if (!cabe(tipo, k, o) && tipo !== 'Classe' && tipo !== 'Criatura') o[k] = t === 'sel' ? x[0][0] : t === 'num' ? x[2] : ''; // na classe e na criatura, o que está escondido não se perde
    else if (t === 'txt' || t === 'longo') o[k] = txt(d[k], x);
    else if (t === 'dados') { const v = txt(d[k], x).replace(/\s+/g, ''); o[k] = v && formulaCerta(v) ? v : ''; }
    else if (t === 'num') o[k] = x[3] ? numero(d[k] ?? x[2], x[0], x[1], x[2]) : inteiro(d[k] ?? x[2], x[0], x[1], x[2]);
    else if (t === 'sel') o[k] = x.some(([v]) => v === String(d[k])) ? String(d[k]) : x[0][0];
    else if (t === 'mods') o[k] = [...new Set(Array.isArray(d[k]) ? d[k] : [])].filter(id => MODIFICACOES.some(m => m.id === id && modServe(m, o.uso || o.peso)));
    else o[k] = [...new Set(Array.isArray(d[k]) ? d[k] : [])].filter(n => MALDICOES.includes(n));
  }
  if (tipo === 'Arma' && !o.dano) o.dano = '1d6';
  return o;
}
export function normalizarHomebrew(h) {
  h = h && typeof h === 'object' ? h : {};
  const tipo = TIPOS_HOMEBREW.includes(h.tipo) ? h.tipo : 'Outro', comDados = CAMPOS[tipo] && h.dados && typeof h.dados === 'object';
  const antigos = Array.isArray(h.dados?.efeitos) ? { efeitos: h.dados.efeitos.map(e => ({ ...e, faz: 'bonus', quando: 'sempre' })) } : null; // efeitos de item da 0.54
  const novo = m => { const n = normalizarMecanica(m); if (!n) return null; delete n.forma; return { ...n, gastos: 0, ligado: false }; };
  const partes = comDados && comPartes(tipo) && Array.isArray(h.mecanicas) ? OITO.slice(0, tipo === 'Classe' ? 8 : 4).map((_, i) => novo(h.mecanicas[i])) : null; // trilha: um efeito para cada habilidade
  const m = comDados && comMec(tipo) && !comPartes(tipo) ? novo(h.mecanica || antigos) : null;
  return { id: txt(h.id, 60) || uid(), nome: txt(h.nome, 120) || 'Homebrew', tipo, resumo: txt(h.resumo, 300), texto: txt(h.texto, 20000), tags: txt(h.tags, 200),
    imagem: imagem(h.imagem), dados: comDados ? normalizarDados(tipo, h.dados) : null, ...(m ? { mecanica: m } : {}), ...(txt(h.autor, 60).trim() ? { autor: txt(h.autor, 60).trim() } : {}), ...(h.secreto === true ? { secreto: true } : {}), ...(partes?.some(Boolean) ? { mecanicas: partes } : {}) };
}

// ---------- Homebrew → ficha ----------
const LIMITES = { armas: 40, protecoes: 10, itens: 120, marcadores: 40, rituais: 80, habilidadesProprias: 60, poderes: 60 };
const habilidadesDe = h => OITO.slice(0, quantasPartes(h.tipo, h.dados)).map(i => ({ nome: h.dados[`nome${i}`] || (h.dados[`texto${i}`] || h.mecanicas?.[i - 1] ? `Habilidade ${i}` : ''), resumo: h.dados[`texto${i}`], mecanica: h.mecanicas?.[i - 1] }));
// { lista, item } no formato da ficha; quem valida é o normalizar() de lá. O item guarda de qual homebrew veio
export function paraFicha(h) { const r = converter(h); if (r) r.item.hb = h.id; return r; }
function converter(h) {
  const d = h.dados; if (!d) return null;
  const texto = h.texto || h.resumo, base = { uid: uid(), nome: h.nome, imagem: h.imagem, ...(h.mecanica ? { mecanica: h.mecanica } : {}) }, nota = (...l) => [...l, texto].filter(Boolean).join('\n');
  if (h.tipo === 'Ritual') {
    // com o nome de um ritual do livro, a ficha usaria os dados do livro no lugar destes
    const nome = RITUAIS.some(r => semAcento(r.nome) === semAcento(h.nome.trim())) ? `${h.nome.trim()} (homebrew)` : h.nome;
    return { lista: 'rituais', item: { ...base, ...d, nome, proprio: true, circulo: Number(d.circulo), alvo: [d.alvo, d.area].filter(Boolean).join(' · '), efeito: texto, discente: d.efeitoDiscente, verdadeiro: d.efeitoVerdadeiro,
      formulasAvancadas: { discente: d.formulaDiscente, verdadeiro: d.formulaVerdadeiro }, custosAvancados: { discente: d.custoDiscente, verdadeiro: d.custoVerdadeiro } } };
  }
  if (h.tipo === 'Arma') return { lista: 'armas', item: { ...base, ...d, props: JEITOS_ARMA.map(([k]) => k).filter(k => d[k] === 'sim'), extraMultiplica: d.extraMultiplica === 'sim', dano: d.dano + (d.danoSec ? `+${d.danoSec}` : ''), nota: nota(d.danoSec && `Dano secundário: ${d.danoSec} ${TIPOS_DANO[d.tipoSec] || NOME_EL[d.tipoSec] || ''}`.trim() + '.') } };
  if (h.tipo === 'Proteção') return { lista: 'protecoes', item: { ...base, ...d, vestida: true, nota: nota() } };
  if (h.tipo === 'Poder') return { lista: 'poderes', item: { ...base, id: 'proprio', conta: d.conta, classe: d.classe, elemento: d.elemento, custo: d.custo, requisito: d.requisito, resumo: texto } };
  if (h.tipo === 'Trilha') return { lista: 'trilhaPropria', item: { nome: h.nome, resumo: texto, classe: d.classe, habilidades: habilidadesDe(h) } };
  if (h.tipo === 'Origem') return { lista: 'origemPropria', item: { nome: h.nome, poder: d.poder, resumo: texto, pericias: [d.pericia1, d.pericia2].filter(Boolean), mecanica: h.mecanica } };
  if (h.tipo === 'Habilidade') return { lista: 'habilidadesProprias', item: { ...base, fonte: d.fonte, trilha: d.trilha, classe: d.classe, nivel: Number(d.nivel), requisito: d.requisito, custo: d.custo, resumo: texto } };
  if (h.tipo === 'Condição') return { lista: 'marcadores', item: { ...base, homebrew: true, tipo: d.efeito, texto, dura: d.dura, turnos: d.dura === 'turno' ? d.turnos : 0, desfazer: null } };
  if (h.tipo === 'Classe') return { lista: 'classePropria', item: { nome: h.nome, resumo: texto, base: d.base, herda: d.herda === 'sim', pv: [d.pvIni, d.pvNivel], pe: [d.peIni, d.peNivel], san: [d.sanIni, d.sanNivel], pd: [d.pdIni, d.pdNivel], grau: d.grau, pericias: { fixas: OITO.map(i => d[`fixa${i}`]).filter(Boolean), livres: d.livres }, armas: d.armas, protecoes: d.protecoes, habilidades: habilidadesDe(h).map((x, i) => ({ ...x, nivel: Number(d[`nivel${i + 1}`]) })) } };
  return { lista: 'itens', item: { ...base, categoria: d.categoria, espacos: d.espacos, qtd: d.qtd, ativo: temPassivo(h.mecanica), maldicoes: d.maldicoes || [],
    elementosMaldicoes: (d.maldicoes || []).map(n => ELEMENTOS_MALDICAO.includes(AMALDICOADOS[n].el) ? AMALDICOADOS[n].el : d.elemento), elementoMaldicao: d.elemento || '',
    nota: nota(h.tipo === 'Munição' && `Munição${d.para ? ` para: ${d.para}` : ''}.`, h.tipo === 'Item amaldiçoado' && `Item amaldiçoado de ${NOME_EL[d.elemento]}.`) } };
}
// Põe (ou, com `no` = o que já está lá, troca) um homebrew na ficha. Devolve o problema, ou '' se deu certo
export function colocarNaFicha(ficha, h, no) {
  if (h.tipo === 'Modificação') return 'Modificação não entra sozinha: aplique em Inventário, no botão Modificar ou Amaldiçoar da arma ou proteção.';
  // texto livre ou tipo só de texto: entra escrito, como habilidade própria
  const r = paraFicha(h) || { lista: 'habilidadesProprias', item: { uid: uid(), nome: h.nome, imagem: h.imagem, custo: '', resumo: [comMec(h.tipo) ? '' : `(${h.tipo})`, h.resumo, h.texto].filter(Boolean).join('\n') } }, item = r.item;
  const i = no?.lista === r.lista && Array.isArray(ficha[r.lista]) ? ficha[r.lista].findIndex(x => x.uid === no.uid) : -1;
  if (i < 0 && LIMITES[r.lista] && ficha[r.lista].length >= LIMITES[r.lista]) return `Esta ficha já tem o máximo de ${LIMITES[r.lista]} desse tipo.`;
  if (r.lista === 'classePropria') {
    const troca = item.base !== ficha.classe;
    if ((troca || no?.lista !== r.lista) && !confirm(`O agente passa a ser ${h.nome}, com a progressão de ${CLASSES[item.base].nome}.${troca ? ` Hoje ele é ${classeDaFicha(ficha).nome}: a trilha e os poderes precisam ser conferidos.` : ''} PV, PE e Sanidade máximos mudam${item.pericias.fixas.length ? ', e as perícias da classe ficam treinadas' : ''}. Continuar?`)) return 'A classe não mudou.';
    if (no?.lista === r.lista) item.habilidades.forEach((x, k) => manterUsos(x, no.x.habilidades[k]));
    ficha.classePropria = item; ficha.classe = item.base; for (const p of item.pericias.fixas) ficha.pericias[p] = Math.max(1, ficha.pericias[p] || 0);
  } else if (r.lista === 'trilhaPropria') {
    if (ficha.classe === 'mundano') return 'Mundano não tem trilha.';
    const avisos = [no?.lista !== r.lista && item.classe && item.classe !== ficha.classe && `"${h.nome}" é uma trilha de ${CLASSES[item.classe].nome}, e o agente é ${classeDaFicha(ficha).nome}.`, no?.lista !== r.lista && (ficha.trilha || ficha.trilhaPropria) && 'O agente já tem uma trilha: ela será trocada.'].filter(Boolean);
    if (avisos.length && !confirm(`${avisos.join(' ')} Continuar?`)) return 'A trilha não mudou.';
    if (no?.lista === r.lista) item.habilidades.forEach((x, k) => manterUsos(x, no.x.habilidades[k]));
    ficha.trilhaPropria = item; if (no?.lista !== r.lista || ficha.trilha === 'propria') ficha.trilha = 'propria';
  } else if (r.lista === 'origemPropria') {
    if (no?.lista !== r.lista && ficha.origem && !confirm(`O agente já tem uma origem: "${h.nome}" entra no lugar dela. As perícias da origem antiga continuam treinadas. Continuar?`)) return 'A origem não mudou.';
    if (no?.lista === r.lista) manterUsos(item, no.x);
    ficha.origem = 'propria'; ficha.origemPropria = item;
    item.pericias.forEach((p, k) => { if (!faixaEtaria(ficha)?.origem || ficha.beneficiosOrigem.includes(String(k))) ficha.pericias[p] = Math.max(1, ficha.pericias[p] || 0); });
  } else if (i >= 0) {
    const velho = ficha[r.lista][i]; manterUsos(item, velho);
    ficha[r.lista][i] = { ...velho, ...item, uid: velho.uid, mecanica: item.mecanica, ...(r.lista === 'itens' ? { efeitos: [], ativo: velho.mecanica || velho.efeitos?.length ? velho.ativo : velho.ativo || item.ativo } : {}), ...(r.lista === 'protecoes' ? { vestida: velho.vestida } : {}) };
  } else ficha[r.lista].push(r.lista === 'itens' ? { ...item, qtd: item.qtd || 1 } : item);
  if (h.imagem || no) { const k = r.lista === 'poderes' ? `poder-${i >= 0 ? no.uid : item.uid}` : r.lista === 'origemPropria' ? 'origem' : ''; if (k) { if (h.imagem) ficha.imagensHabilidade[k] = h.imagem; else delete ficha.imagensHabilidade[k]; } }
  // mudou de tipo ao editar: sai do lugar antigo
  if (no && no.lista !== r.lista) { if (no.lista === 'classePropria') ficha.classePropria = undefined; else if (no.lista === 'trilhaPropria') { ficha.trilhaPropria = undefined; if (ficha.trilha === 'propria') ficha.trilha = ''; } else if (no.lista === 'origemPropria') { ficha.origem = ''; ficha.origemPropria = {}; } else ficha[no.lista] = ficha[no.lista].filter(x => x.uid !== no.uid); }
  return '';
}
// Condição do livro numa ficha: põe se falta, tira se já tem. Devolve o problema, ou ''
export function condicaoPropria(ficha, h, por) {
  const tem = ficha.marcadores.filter(m => m.hb === h.id).map(m => m.uid);
  if (por) return tem.length ? '' : colocarNaFicha(ficha, h);
  ficha.marcadores = ficha.marcadores.filter(m => m.hb !== h.id); ficha.efeitos = ficha.efeitos.filter(e => !tem.includes(e.mec));
  return '';
}
const manterUsos = (novo, velho) => { if (novo.mecanica && velho?.mecanica) novo.mecanica = { ...novo.mecanica, gastos: velho.mecanica.gastos, ligado: velho.mecanica.ligado, forma: velho.mecanica.forma }; };
// ---------- Modificação e maldição de homebrew: entram numa arma ou proteção ----------
export const paraMod = h => limparModificacao({ uid: uid(), hb: h.id, nome: h.nome, resumo: h.texto || h.resumo, dados: h.dados, mecanica: h.mecanica });
const deMod = m => normalizarHomebrew({ nome: m.nome, tipo: 'Modificação', texto: m.resumo, dados: m.dados, mecanica: m.mecanica });
export const modificacoesDoLivro = () => doLivro().filter(h => h.tipo === 'Modificação' && h.dados).map(paraMod);
// As que estão nas armas e proteções e faltam no livro
export const modificacoesDosItens = itens => itens.flatMap(x => x.modsProprias || []).filter(m => !dep.pegar().homebrews.some(h => h.id === m.hb)).map(deMod);
export const textoModificacao = m => [...linhasDados({ tipo: 'Modificação', dados: m.dados, mecanica: m.mecanica }).filter(([r]) => !/^(Onde|É uma)/.test(r)).map(([r, v]) => `${r}: ${v}`), m.resumo].filter(Boolean).join(' · ');
// Põe ou tira. Devolve o problema, ou '' se deu certo
export function trocarModificacao(ficha, alvo, m, categoria) {
  const l = alvo.modsProprias || [], velha = l.find(x => x.hb === m.hb);
  if (velha) { alvo.modsProprias = l.filter(x => x !== velha); ficha.efeitos = ficha.efeitos.filter(e => e.mec !== velha.uid); return ''; }
  if (l.length >= 10) return 'Este item já tem 10 modificações de homebrew.';
  if (!m.dados.maldicao && categoria >= 4) return 'Este item já está na categoria IV: tire uma modificação ou maldição antes.';
  alvo.modsProprias = [...l, { ...m, uid: uid() }]; if (m.dados.maldicao) registrarMaldições(ficha);
  return '';
}
const alvosMod = (h, f) => [...f.armas.map((x, i) => ['armas', i, x, x.uso]), ...f.protecoes.map((x, i) => ['protecoes', i, x, x.peso])].filter(([, , , c]) => serveEm(h.dados.onde, c));
const escolherItem = (h, f) => { const l = alvosMod(h, f);
  abrirModal(`Pôr ${h.nome} em qual item?`, l.length ? `<div class="cartoes">${l.map(([lista, i, x]) => `<button class="cartao" data-acao="hb-usar-mod" data-id="${esc(h.id)}" data-ficha="${esc(f.id)}" data-lista="${lista}" data-i="${i}" ${x.modsProprias?.some(m => m.hb === h.id) ? 'disabled' : ''}><b>${esc(x.nome)}</b><small>${x.modsProprias?.some(m => m.hb === h.id) ? 'Já tem esta modificação' : lista === 'armas' ? 'Arma' : 'Proteção'}</small></button>`).join('')}</div>`
    : `<p class="vazio">${esc(f.nome || 'O agente')} não tem nada em que ela entre (${esc(ONDE.find(([k]) => k === h.dados.onde)[1].toLowerCase())}).</p>`); };
function porNaFicha(ctx, h, ficha) {
  if (h.tipo === 'Modificação') return escolherItem(h, ficha);
  const erro = colocarNaFicha(ficha, h); if (erro) return ctx.avisar(erro, true);
  Object.assign(ficha, normalizar(ficha)); ctx.salvarFicha(ficha); fecharModal(); ctx.render();
  ctx.avisar(`${h.nome} entrou na ficha de ${ficha.nome || 'Agente'}.${(h.texto || '').length > 6000 ? ' O texto é longo: na ficha ficaram os primeiros 6 mil caracteres.' : ''}`);
}

export const escolherDoLivro = (ficha, id) => { const h = doLivro().find(x => x.id === id); if (h) porNaFicha(dep.ctx, h, ficha); };

// ---------- Telas ----------
const nomeMod = id => { const m = MODIFICACOES.find(x => x.id === id); return m ? m.nome : id; };
const valorEscrito = ([k, , t, x], v) => t === 'sel' ? x.find(([id]) => id === v)?.[1] : t === 'mods' ? v.map(nomeMod).join(', ') : t === 'maldicoes' ? v.map(n => n.replace(PREFIXO, '')).join(', ')
  : k === 'margem' && v === 20 ? '' : v;
const ataquesDe = d => SEIS.slice(0, Number(d.quantosAtaques)).filter(i => d[`ataque${i}`] || d[`dano${i}`]).map(i => ({ nome: d[`ataque${i}`] || `Ataque ${i}`, dados: d[`dados${i}`], bonus: d[`bonus${i}`], dano: d[`dano${i}`] || '1d6', margem: d[`margem${i}`], mult: d[`mult${i}`], nota: d[`nota${i}`] }));
const linhasCriatura = d => [['O que é', [d.especie, NOME_EL[d.elemento], d.tamanho].filter(Boolean).join(' · ')], ['VD', d.vd], ['PV', d.pv], ['Defesa', d.defesa], ['Deslocamento', d.desl], ['Atributos', ATRIBUTOS.map(a => `${a.sigla} ${d[a.id]}`).join(' · ')], ['Testes', TESTES_CRIATURA.map(([k, n]) => `${n} ${comSinal(d[k])}`).join(' · ')], ['Resistências', d.resistencias], ['Vulnerabilidades', d.vulnerabilidades], ['Sentidos', d.sentidos],
  ['Presença perturbadora', d.presencaDt ? `DT ${d.presencaDt}${d.presencaDano ? `, ${d.presencaDano} mental` : ''}${d.presencaNex ? `, NEX ${d.presencaNex}% imune` : ''}` : ''], ...ataquesDe(d).map(a => [a.nome, `${a.dados}d20${comSinal(a.bonus)} · ${a.dano} · ${a.margem < 20 ? `${a.margem}/` : ''}×${a.mult}${a.nota ? ` · ${a.nota}` : ''}`]), ['Habilidades e ações', d.habilidades]].filter(([, v]) => v !== '' && v != null);
// Criatura do livro → ameaça (quem valida é o normalizarAmeaca do mestre)
export const paraAmeaca = h => { const d = h.dados, descricao = [h.resumo, h.texto].filter(Boolean).join('\n\n'); return { nome: h.nome, imagem: h.imagem, descricao, ...(d ? { ...d, tipo: d.especie, atributos: Object.fromEntries(ATRIBUTOS.map(a => [a.id, d[a.id]])), presenca: { dt: d.presencaDt, dano: d.presencaDano, nex: d.presencaNex }, ataques: ataquesDe(d) } : {}) }; };
export const linhasDados = h => !h.dados ? [] : h.tipo === 'Criatura' ? linhasCriatura(h.dados) : CAMPOS[h.tipo].filter(([k]) => cabe(h.tipo, k, h.dados) && !(/^nivel\d$/.test(k) && !h.dados[`nome${k.slice(5)}`]) && !(JEITOS_ARMA.some(([j]) => j === k) && h.dados[k] !== 'sim') && !(k === 'tipoSec' && !h.dados.danoSec) && !(k === 'multiplica' && !h.dados.danoDados) && !(k === 'maldicao' && !h.dados.maldicao) && !(k === 'tipoDados' && !h.dados.formula) && !(k === 'custoDiscente' && !h.dados.formulaDiscente && !h.dados.efeitoDiscente) && !(k === 'custoVerdadeiro' && !h.dados.formulaVerdadeiro && !h.dados.efeitoVerdadeiro))
  .map(c => [c[1], valorEscrito(c, h.dados[c[0]])]).concat(h.mecanica ? [['Efeito mecânico', textoMecanica(h.mecanica)]] : [], (h.mecanicas || []).flatMap((m, i) => (m && i < quantasPartes(h.tipo, h.dados) ? [[`Efeito mecânico: ${h.dados[`nome${i + 1}`] || `habilidade ${i + 1}`}`, textoMecanica(m)]] : []))).filter(([, v]) => v !== '' && v !== 0 && v !== '—' && v != null);
const blocoDados = h => { const l = linhasDados(h); return l.length ? `<dl class="hb-dados">${l.map(([r, v]) => `<div${String(v).length > 40 ? ' class="hb-inteiro"' : ''}><dt>${esc(r)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''; };
let busca = '', filtro = '';
const foraDaBusca = (texto, tipo) => (!!filtro && tipo !== filtro) || !semAcento(busca).trim().split(/\s+/).filter(Boolean).every(w => texto.includes(w));
// O meu livro e, para quem está jogando numa mesa, o que o mestre compartilhou
const daMesa = () => (dep.mesa.papel === 'jogador' ? dep.mesa.livro : []);
const doLivro = () => [...dep.pegar().homebrews, ...daMesa()];
// Os de certos tipos, em ordem, para o criador e as listas da ficha
export const noLivro = (...tipos) => (dep ? doLivro() : []).filter(h => h.dados && tipos.includes(h.tipo)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
// Nas caixas de Trilha e Origem: o que o livro tem e a ficha ainda não usa
export const opcoesDoLivro = (tipo, jaTem, vale = () => true) => { const l = noLivro(tipo).filter(h => h.id !== jaTem && vale(h)); return l.length ? `<optgroup label="Do livro de homebrews">${l.map(h => `<option value="hb:${esc(h.id)}">${esc(h.nome)}</option>`).join('')}</optgroup>` : ''; };
export const livroProprio = () => dep.pegar().homebrews;
export const idsDoLivro = () => doLivro().map(h => h.id);
const naMesa = () => dep.mesa.papel === 'jogador' && dep.mesa.status === 'conectada';
export const botaoEnviar = attrs => (naMesa() ? `<button class="btn pequeno" ${attrs}>Enviar ao mestre</button>` : '');
// em: { ficha } na aba Homebrews do agente, { mestre: true } na do mestre; h.deQuem: 'mesa' = veio do mestre
function cartaoLivro(h, em, meu = true) {
  const id = `data-id="${esc(h.id)}"`, texto = semAcento(`${h.nome} ${h.tipo} ${h.resumo} ${h.texto} ${h.tags} ${h.autor || ''}`), b = (acao, n, c = '') => `<button class="btn pequeno${c}" data-acao="${acao}" ${id}>${n}</button>`;
  return `<article class="ameaca-bloco homebrew" data-busca-hb="${esc(texto)}" data-tipo-hb="${esc(h.tipo)}" ${foraDaBusca(texto, h.tipo) ? 'hidden' : ''}>
    <div class="npc-topo">${h.imagem ? `<img class="retrato-mini" src="${esc(h.imagem)}" alt="Imagem de ${esc(h.nome)}">` : ''}<div style="flex:1;min-width:0"><div class="titulo-secao"><h3>${esc(h.nome)}</h3><span class="linha">${h.secreto ? '<span class="etiqueta">🔒 só do mestre</span>' : ''}<span class="etiqueta">${esc(h.tipo)}</span></span></div>
    ${h.autor ? `<p class="apagado" style="margin:2px 0;font-size:.85rem">por ${esc(h.autor)}</p>` : ''}${h.resumo ? `<p style="margin:6px 0">${esc(h.resumo)}</p>` : ''}</div></div>${blocoDados(h)}${h.texto ? `<p class="postit-texto">${esc(h.texto)}</p>` : ''}${h.tags ? `<p class="apagado" style="font-size:.8rem">#${esc(h.tags.split(/[,\s]+/).filter(Boolean).join(' #'))}</p>` : ''}
    <div class="linha fim" style="margin-top:8px;flex-wrap:wrap">${!h.dados || !comMec(h.tipo) ? '' : em.ficha ? `<button class="btn pequeno sangue" data-acao="hb-usar" ${id} data-ficha="${esc(em.ficha.id)}">Pôr neste agente</button>` : b('hb-por', 'Pôr numa ficha', ' sangue')}${b('m-hb-ver', 'Ler')}${h.dados && comMec(h.tipo) && dep.ctx.fichas().some(f => usaNaFicha(f, h)) ? b('hb-atualizar', 'Atualizar nas fichas') : ''}${meu ? '' : b('hb-guardar', 'Guardar no meu livro')}${meu ? botaoEnviar(`data-acao="hb-enviar" ${id}`) : ''}${meu && (em.mestre || dep.mesa.papel === 'mestre') ? `<button class="btn pequeno" data-acao="m-mostrar" data-k="hb" ${id}>📢 Mostrar aos jogadores</button>` : ''}${meu && h.tipo === 'Criatura' ? b('hb-ameaca', 'Virar ameaça') : ''}${b('hb-exportar', 'Exportar')}${meu ? b('hb-duplicar', 'Duplicar') + b('hb-editar', 'Editar') + b('hb-apagar', 'Apagar', ' perigo') : ''}</div>
  </article>`;
}
export function abaHomebrew(lista, em = {}) {
  const m = dep.mesa, outros = daMesa(), conta = {}; for (const h of [...lista, ...outros]) conta[h.tipo] = (conta[h.tipo] || 0) + 1;
  if (!conta[filtro]) filtro = '';
  const recebidos = m.papel === 'jogador' ? [] : m.recebidos;
  return `${recebidos.length ? `<section class="painel" style="margin-bottom:14px"><div class="titulo-secao"><h2 class="faixa sangue">Enviados pelos jogadores</h2><span class="contador erro">${recebidos.length}</span></div>${recebidos.map(r => `<div class="hab"><b>${esc(r.homebrew.nome)}</b> <small class="apagado">${esc(r.homebrew.tipo)} · de ${esc(r.quem)}</small>${resumoCurto(r.homebrew) ? `<p style="margin:4px 0">${esc(resumoCurto(r.homebrew))}</p>` : ''}<div class="linha" style="margin-top:6px;flex-wrap:wrap"><button class="btn pequeno sangue" data-acao="hb-aceitar" data-id="${esc(r.id)}">Pôr no livro</button><button class="btn pequeno" data-acao="hb-recebido-ver" data-id="${esc(r.id)}">Ler</button><button class="btn pequeno perigo" data-acao="hb-recusar" data-id="${esc(r.id)}">Recusar</button></div></div>`).join('')}</section>` : ''}
  ${m.papel === 'mestre' ? `<div class="exibir-jogadores"><label class="check"><input type="checkbox" data-acao="m-exibir" data-k="livro" ${dep.pegar().exibir.livro ? 'checked' : ''}><span><b>Compartilhar o livro com a mesa</b><small>Os jogadores conectados veem e usam tudo, menos o que estiver marcado como só do mestre.</small></span></label></div>` : ''}
  <div class="linha" style="margin-bottom:12px;flex-wrap:wrap;align-items:center"><button class="btn sangue" data-acao="hb-novo">+ Novo homebrew</button><button class="btn" data-acao="hb-importar">Importar</button><button class="btn" data-acao="hb-cris">Do C.R.I.S.</button><button class="btn" data-acao="hb-da-ficha">De uma ficha</button>${lista.length ? '<button class="btn" data-acao="hb-exportar">Exportar todos</button>' : ''}</div>
  ${lista.length + outros.length ? `<div class="linha hb-procura"><input type="search" id="hb-busca" data-m-hb-busca value="${esc(busca)}" placeholder="Buscar homebrews (nome, tipo, texto, tags, autor)" aria-label="Buscar homebrews"><select id="hb-filtro" data-m-hb-filtro aria-label="Mostrar só um tipo"><option value="">Todos os tipos (${lista.length + outros.length})</option>${TIPOS_HOMEBREW.filter(t => conta[t]).map(t => `<option value="${esc(t)}" ${t === filtro ? 'selected' : ''}>${esc(t)} (${conta[t]})</option>`).join('')}</select></div>` : ''}
  ${outros.length ? `<h2 class="titulo-vermelho">Da mesa, compartilhado pelo mestre</h2><div class="grade c2" style="margin-bottom:16px">${outros.map(h => cartaoLivro(h, em, false)).join('')}</div>${lista.length ? '<h2 class="titulo-vermelho">Meu livro</h2>' : ''}` : ''}
  ${lista.length ? `<div class="grade c2">${lista.map(h => cartaoLivro(h, em)).join('')}</div>` : outros.length ? '' : '<p class="vazio">O livro está vazio. Crie classes, trilhas, origens, poderes, habilidades, rituais, armas, proteções, itens, modificações e condições prontos para pôr na ficha, ou guarde regras da casa em texto.</p>'}`;
}
// Página do menu: o mesmo livro, fora da área do mestre e da ficha
export function telaLivro() {
  const l = dep.pegar().homebrews;
  return `<div class="pagina"><div class="titulo-secao"><h1 class="faixa sangue">Livro de homebrews</h1><span class="contador">${l.length}</span></div>
    <p class="apagado">Tudo que a mesa criou, num lugar só. O livro é o mesmo aqui, na aba Homebrews de cada agente e na aba Homebrews do mestre. Ele fica salvo neste navegador: para passar a outra pessoa, use a mesa online ou Exportar.</p>${abaHomebrew(l)}</div>`;
}
const opcoes = (ops, v) => ops.map(([id, n]) => `<option value="${esc(id)}" ${id === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
const marcas = (k, ops, v) => `<div class="hb-marcas">${ops.map(o => `<label class="check"><input type="checkbox" data-hb-marca="${k}" value="${esc(o.id)}" ${v.includes(o.id) ? 'checked' : ''}><span><b>${esc(o.nome)}</b>${o.el ? ` <small class="apagado">maldição · ${esc(o.el)}</small>` : ''}<small>${esc(o.resumo)}</small></span></label>`).join('')}</div>`;
function campoForm([k, rot, t, x, dica = ''], d) {
  const v = d[k];
  if (t === 'sel') return `<label class="campo"><span>${rot}</span><select data-hb="${k}">${opcoes(x, v)}</select></label>`;
  if (t === 'num') return `<label class="campo"><span>${rot}</span><input type="number" data-hb="${k}" min="${x[0]}" max="${x[1]}" step="${x[3] || 1}" value="${v}"></label>`;
  if (t === 'txt' || t === 'dados') return `<label class="campo"><span>${rot}</span><input data-hb="${k}" ${t === 'dados' ? 'data-hb-dados' : ''} maxlength="${x}" value="${esc(v)}" placeholder="${esc(dica && `ex.: ${dica}`)}"></label>`;
  if (t === 'longo') return `<label class="campo hb-largo"><span>${rot}</span><textarea data-hb="${k}" maxlength="${x}">${esc(v)}</textarea></label>`;
  const ops = t === 'mods' ? MODIFICACOES.filter(m => modServe(m, d.uso || d.peso)).map(m => ({ id: m.id, nome: m.nome, el: m.maldicao && NOME_EL[m.maldicao], resumo: m.resumo })) : MALDICOES.map(n => ({ id: n, nome: n.replace(PREFIXO, ''), el: NOME_EL[AMALDICOADOS[n].el] || 'à escolha', resumo: ITEM_INFO[n]?.resumo || AMALDICOADOS[n].nota || '' }));
  return `<details class="hb-largo" data-hb-lista="${k}" ${v.length ? 'open' : ''}><summary>${rot}${v.length ? ` (${v.length})` : ''}</summary>${marcas(k, ops, v)}</details>`;
}
// O que está aberto na janela: { id, tipo, imagem, dados, livre, mecanica }
let aberto = null;
const camposDoTipo = () => !CAMPOS[aberto.tipo] ? '' : aberto.livre ? `<p class="apagado">Este é um texto livre. <button type="button" class="btn pequeno" data-acao="hb-preencher">Preencher como ${esc(aberto.tipo)}</button></p>`
  : `<h3 class="titulo-vermelho">${esc(aberto.tipo)}</h3><div class="grade c3">${CAMPOS[aberto.tipo].filter(([k]) => cabe(aberto.tipo, k, aberto.dados)).map(c => campoForm(c, aberto.dados)).join('')}</div>`;
const campoFoto = () => `${aberto.imagem ? `<img src="${esc(aberto.imagem)}" alt="Imagem do homebrew">` : ''}<button type="button" class="btn pequeno fantasma" data-acao="hb-imagem">${aberto.imagem ? 'Trocar imagem' : 'Pôr imagem'}</button>${aberto.imagem ? '<button type="button" class="btn pequeno fantasma" data-acao="hb-imagem-tirar">Tirar imagem</button>' : ''}`;
const leitura = '<details class="hb-leitura" open><summary>Texto do homebrew</summary><div class="texto-livro postit-leitura" id="hb-leitura"></div></details>';
const nomesHabs = () => OITO.map(i => document.querySelector(`#hb-campos [data-hb="nome${i}"]`)?.value || aberto.dados?.[`nome${i}`] || `Habilidade ${i}`);
const abaMecanica = () => comMec(aberto.tipo) && !aberto.livre ? `${leitura}${comPartes(aberto.tipo) ? `<label class="campo"><span>Efeito de qual habilidade</span><select data-hb-hab>${opcoes(nomesHabs().slice(0, quantasPartes(aberto.tipo, aberto.dados)).map((n, i) => [String(i), n]), String(aberto.hab))}</select></label>` : ''}${editorMecanica(comPartes(aberto.tipo) ? aberto.mecanicas[aberto.hab] : aberto.mecanica, /^(Item|Munição)/.test(aberto.tipo) ? 'item' : aberto.tipo === 'Ritual' ? 'ritual' : '')}`
  : `<p class="apagado">${aberto.livre ? `Este é um texto livre. Na aba Descrição, use "Preencher como ${esc(aberto.tipo)}" para liberar o efeito mecânico.` : 'Este tipo é só texto. Para ter efeito na ficha, use Classe, Trilha, Origem, Poder, Habilidade, Ritual, Item, Munição, Proteção, Arma, Modificação ou Condição.'}</p>`;
// O que está no editor agora vai para o homebrew aberto (na trilha, para a habilidade escolhida)
function guardarEditor() { const m = lerEditor(); if (!m || !aberto) return; if (comPartes(aberto.tipo)) aberto.mecanicas[aberto.hab] = m; else aberto.mecanica = m; }
// Quem automatiza precisa ler a descrição enquanto preenche
function atualizarLeitura() {
  const alvo = document.getElementById('hb-leitura'); if (!alvo) return;
  const t = (comPartes(aberto.tipo) && document.querySelector(`#hb-campos [data-hb="texto${aberto.hab + 1}"]`)?.value) || document.getElementById('hb-texto').value || document.getElementById('hb-resumo')?.value || '';
  alvo.textContent = t; alvo.parentElement.hidden = !t.trim();
  if (comPartes(aberto.tipo)) [...document.querySelector('[data-hb-hab]').options].forEach((o, i) => { o.text = nomesHabs()[i]; });
}
function trocarAba(aba) {
  for (const a of ['descricao', 'mecanica']) { document.getElementById(`hb-aba-${a}`).hidden = a !== aba; const b = document.querySelector(`[data-acao="hb-aba"][data-aba="${a}"]`); b.setAttribute('aria-selected', a === aba); b.setAttribute('aria-pressed', a === aba); }
  if (aba === 'mecanica') atualizarLeitura();
}
// em: { naFicha, resolver, aba, salvar(h) → false se não deu, cancelar() }. Sem isso, o homebrew é do livro
export function abrirForm(h, novo, em = {}) {
  aberto = { id: h.id, tipo: h.tipo, imagem: h.imagem, livre: !novo && !h.dados && !!CAMPOS[h.tipo], mecanica: h.mecanica || null, mecanicas: OITO.map((_, i) => h.mecanicas?.[i] || null), hab: 0, em, dados: h.dados || (CAMPOS[h.tipo] ? normalizarDados(h.tipo) : null) };
  abrirModal(novo ? 'Novo homebrew' : `${em.resolver ? 'Automatizar' : 'Editar'} · ${h.nome}`, `${em.resolver ? '<p style="margin-top:0">Confira os campos em <b>Descrição</b> e diga em <b>Efeito mecânico</b> o que ele faz nas contas. Se for outra coisa (um poder, uma parte de trilha), troque o tipo.</p>' : ''}<div class="condicoes" role="tablist" aria-label="Partes do homebrew" style="margin-bottom:14px">${[['descricao', 'Descrição'], ['mecanica', 'Efeito mecânico']].map(([a, n], i) => `<button type="button" role="tab" data-acao="hb-aba" data-aba="${a}" aria-controls="hb-aba-${a}" aria-selected="${!i}" aria-pressed="${!i}">${n}</button>`).join('')}</div>
    <div id="hb-aba-descricao" role="tabpanel"><div class="grade c2"><label class="campo"><span>Nome</span><input id="hb-nome" maxlength="60" value="${esc(novo ? '' : h.nome)}" autofocus></label>
    <label class="campo"><span>Tipo</span><select id="hb-tipo" data-hb-tipo>${(em.naFicha ? TIPOS_FICHA : TIPOS_HOMEBREW).map(t => `<option ${h.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <div class="campo-imagem" id="hb-foto">${campoFoto()}</div><div id="hb-campos">${camposDoTipo()}</div>
    ${em.naFicha ? '' : `<label class="campo"><span>Resumo (uma linha)</span><input id="hb-resumo" maxlength="300" value="${esc(h.resumo)}"></label>`}
    <label class="campo"><span>Descrição completa</span><textarea id="hb-texto" style="min-height:24vh">${esc(h.texto)}</textarea></label>
    ${em.naFicha ? '' : `<label class="campo"><span>Tags (separadas por vírgula)</span><input id="hb-tags" value="${esc(h.tags)}" placeholder="sangue, cura, campanha 2"></label>
    <label class="campo"><span>Quem criou</span><input id="hb-autor" maxlength="60" value="${esc(h.autor || '')}"></label><label class="check"><input type="checkbox" id="hb-secreto" ${h.secreto ? 'checked' : ''}><span><b>Só do mestre</b><small>Fica de fora quando o livro é compartilhado com a mesa.</small></span></label>`}</div>
    <div id="hb-aba-mecanica" role="tabpanel" hidden>${abaMecanica()}</div>`,
  `<button class="btn fantasma" data-acao="hb-cancelar">${em.cancelar ? 'Voltar' : 'Cancelar'}</button><button class="btn sangue" data-acao="hb-salvar">Salvar</button>`, true);
  if (em.aba) trocarAba(em.aba);
}
// ---------- "O que é este homebrew?" ----------
// p: { titulo, texto, naFicha, detalhes (pergunta também classe, trilha e NEX aqui mesmo), dados, voltar(), escolher(tipo, dados) }
let pergunta = null;
export function perguntarEspecie(p) {
  pergunta = p; const l = ESPECIES.filter(([, tipo]) => !p.naFicha || TIPOS_FICHA.includes(tipo));
  abrirModal(p.titulo, `${p.texto ? `<div class="texto-livro postit-leitura hb-leitura-curta">${esc(p.texto)}</div>` : ''}<p class="apagado">A resposta diz à ficha o que conferir: vaga de poder, classe, trilha e NEX.</p>
    <div class="cartoes">${l.map(([id, , , n, x]) => `<button class="cartao" data-acao="hb-especie" data-id="${id}"><b>${esc(n)}</b><small>${esc(x)}</small></button>`).join('')}</div>`, `<button class="btn fantasma" data-acao="hb-especie-voltar">${p.voltar ? 'Voltar' : 'Cancelar'}</button>`, true);
}
const DETALHES = ['trilha', 'classe', 'nivel', 'elemento', 'requisito'];
function responder(id) {
  const [, tipo, preset, nome] = ESPECIES.find(e => e[0] === id) || []; if (!tipo || !pergunta) return;
  const dados = preset && { ...pergunta.dados, ...preset }, campos = pergunta.detalhes && preset ? CAMPOS[tipo].filter(([k]) => DETALHES.includes(k) && !(tipo === 'Habilidade' && k === 'requisito') && cabe(tipo, k, dados)) : [];
  if (!campos.length) return pergunta.escolher(tipo, dados || {});
  pergunta.resposta = { tipo, dados }; const d = normalizarDados(tipo, dados);
  abrirModal(nome, `<div class="grade c2" id="hb-campos">${campos.map(c => campoForm(c, d)).join('')}</div>`, '<button class="btn fantasma" data-acao="hb-especie-de-novo">Voltar</button><button class="btn sangue" data-acao="hb-especie-ok">Continuar</button>');
}
function lerCampos() {
  const d = {}, ler = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
  for (const e of ler('#hb-campos [data-hb]')) d[e.dataset.hb] = e.value;
  for (const l of ler('#hb-campos [data-hb-lista]')) d[l.dataset.hbLista] = ler('input:checked', l).map(e => e.value);
  return d;
}
const redesenhar = () => { document.getElementById('hb-campos').innerHTML = camposDoTipo(); document.getElementById('hb-aba-mecanica').innerHTML = abaMecanica(); atualizarLeitura(); };
// Chamado pelo campoMestre: busca da aba, troca de tipo e troca de arma/proteção (muda a lista de modificações)
export function campoHomebrew(el, final) {
  if ('mHbBusca' in el.dataset || 'mHbFiltro' in el.dataset) { if ('mHbBusca' in el.dataset) busca = el.value; else filtro = el.value; document.querySelectorAll('[data-busca-hb]').forEach(p => { p.hidden = foraDaBusca(p.dataset.buscaHb, p.dataset.tipoHb); }); return true; }
  if ('hbHab' in el.dataset) { if (final && aberto) { guardarEditor(); aberto.hab = Number(el.value) || 0; document.getElementById('hb-aba-mecanica').innerHTML = abaMecanica(); atualizarLeitura(); document.querySelector('[data-hb-hab]').focus(); } return true; }
  if (!('hbTipo' in el.dataset) && !['uso', 'maos', 'peso', 'fonte', 'conta', 'dura', 'quantas', 'quantosAtaques', 'presencaDt', 'onde'].includes(el.dataset.hb)) return 'hb' in el.dataset;
  if (final && aberto) {
    guardarEditor(); const d = { ...aberto.dados, ...lerCampos() }; if (el.dataset.hb === 'quantas') aberto.hab = 0; if ('hbTipo' in el.dataset) aberto.tipo = el.value;
    aberto.dados = CAMPOS[aberto.tipo] ? normalizarDados(aberto.tipo, d) : null; redesenhar();
    if (!('hbTipo' in el.dataset)) document.querySelector(`#hb-campos [data-hb="${el.dataset.hb}"]`)?.focus();
  }
  return true;
}

// ---------- Exportar, importar e guardar no livro ----------
export const TIPO_PACOTE = 'fichaoculta-homebrew';
export const pacote = (homebrews, ameacas = []) => JSON.stringify({ tipo: TIPO_PACOTE, versao: 1, homebrews, ameacas }, null, 2);
const nomeArquivo = n => semAcento(n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'homebrew';
export const exportarPacote = (nome, homebrews, ameacas) => baixarArquivo(`homebrew-${nomeArquivo(nome)}.json`, pacote(homebrews, ameacas));
const assinatura = x => JSON.stringify({ ...x, id: '' });
// Junta ao livro o que ainda não está nela (o mesmo conteúdo não entra duas vezes)
export function juntar(lista, novos, max) {
  const tem = new Set(lista.map(assinatura)); let n = 0;
  for (const x of novos) { const a = assinatura(x); if (tem.has(a) || lista.length >= max) continue; tem.add(a); lista.push({ ...x, id: uid() }); n++; }
  return n;
}
let dep = null, recebido = null;
// De onde a janela foi aberta: o id do agente (aba Homebrews da ficha) ou '' (livro)
let destino = '';
export const irPara = el => { destino = el?.dataset?.ficha || ''; };
export const fichaDestino = () => (destino && dep.ctx.fichas().find(f => f.id === destino)) || null;
// Homebrews para o destino; ameaças vão sempre para o mestre, e modificações para o livro (é de lá que a janela Modificar as tira)
export function receber(hs, as = []) {
  const ficha = fichaDestino(); if (!ficha) return guardarNoLivro(hs, as);
  const mods = hs.filter(h => h.tipo === 'Modificação'); hs = hs.filter(h => h.tipo !== 'Modificação');
  if ((as.length || mods.length) && !guardarNoLivro(mods, as)) return false;
  const erros = [], antes = structuredClone(ficha); let n = 0;
  for (const h of hs) { const e = colocarNaFicha(ficha, h); if (e) erros.push(`${h.nome}: ${e}`); else n++; }
  Object.assign(ficha, normalizar(ficha));
  if (!dep.ctx.salvarFicha(ficha)) { for (const k of Object.keys(ficha)) delete ficha[k]; Object.assign(ficha, antes); return false; }
  fecharModal(); dep.ctx.render(); dep.ctx.avisar([n && `${n} homebrew(s) na ficha de ${ficha.nome || 'Agente'}.`, mods.length && `${mods.length} modificação(ões) no livro: aplique em Inventário, no botão Modificar ou Amaldiçoar da arma ou proteção.`, as.length && `${as.length} ameaça(s) nas do mestre.`, ...erros].filter(Boolean).join(' '), !!erros.length);
  return true;
}
// Se não couber no navegador, desfaz: a janela fica aberta para baixar a cópia
export function guardarNoLivro(hs, as = []) {
  const m = dep.pegar(), antes = [m.homebrews.length, m.ameacas.length], n = juntar(m.homebrews, hs, 500) + juntar(m.ameacas, as, 300), total = hs.length + as.length;
  if (!dep.att()) { m.homebrews.length = antes[0]; m.ameacas.length = antes[1]; dep.att(); return false; }
  fecharModal(); dep.ctx.avisar(n ? `${n} no livro de homebrews.${n < total ? ` ${total - n} já estava(m) nele ou passou do limite.` : ''}` : 'Isso já está no livro.');
  return true;
}
export function abrirPacote(j) {
  recebido = { homebrews: (Array.isArray(j.homebrews) ? j.homebrews : []).slice(0, 500).map(normalizarHomebrew), ameacas: (Array.isArray(j.ameacas) ? j.ameacas : []).slice(0, 300).map(dep.normalizarAmeaca) };
  const l = [...recebido.homebrews.map(h => [h.nome, h.tipo]), ...recebido.ameacas.map(a => [a.nome, `Ameaça · VD ${a.vd}`])];
  if (!l.length) return dep.ctx.avisar('Esse arquivo não tem nenhum homebrew.', true);
  abrirModal(fichaDestino() ? `Pôr na ficha de ${fichaDestino().nome || 'Agente'}` : 'Pôr no livro de homebrews', `<p>${l.length} no arquivo:</p><ul class="jf-lista">${l.map(([n, t]) => `<li><b>${esc(n)}</b> <small class="apagado">${esc(t)}</small></li>`).join('')}</ul>`,
    `<button class="btn fantasma" data-acao="fechar-modal">Cancelar</button><button class="btn sangue" data-acao="hb-receber">${fichaDestino() ? 'Pôr na ficha' : 'Pôr no livro'}</button>`);
}
const resumoCurto = h => linhasDados(h).slice(0, 3).map(([r, v]) => `${r}: ${v}`).join(' · ');

export function acoesHomebrew(d) {
  dep = d; const { ctx, pegar, att } = d;
  const achar = id => pegar().homebrews.find(h => h.id === id), qualquer = id => doLivro().find(h => h.id === id), recebido1 = el => d.mesa.recebidos.find(r => r.id === el.dataset.id), tirarRecebido = r => d.guardarRecebidos(d.mesa.recebidos.filter(x => x.id !== r.id));
  const enviar = h => ctx.avisar(d.enviarAoMestre(h) ? `${h.nome} foi para o mestre: ele decide se entra no livro da mesa.` : 'Você não está conectado a uma mesa.', !naMesa());
  const ler = (h, meu) => abrirModal(h.nome, `${h.imagem ? `<img class="retrato-grande" src="${esc(h.imagem)}" alt="Imagem de ${esc(h.nome)}">` : ''}<p class="apagado" style="margin-top:0">${esc([h.tipo, h.autor && `por ${h.autor}`, h.tags].filter(Boolean).join(' · '))}</p>${h.resumo ? `<p><b>${esc(h.resumo)}</b></p>` : ''}${blocoDados(h)}<div class="texto-livro postit-leitura">${esc(h.texto) || (h.dados ? '' : '<span class="apagado">Sem texto.</span>')}</div>`,
    `${meu ? `<button class="btn" data-acao="hb-editar" data-id="${esc(h.id)}">Editar</button>` : ''}<button class="btn sangue" data-acao="fechar-modal">Fechar</button>`, true);
  return {
    ...acoesAtualizar(ctx, qualquer),
    'hb-novo': el => { irPara(el); const f = fichaDestino(), abrir = (tipo, dados) => abrirForm(normalizarHomebrew({ tipo, dados: dados && CAMPOS[tipo] ? { ...normalizarDados(tipo), ...dados } : null }), true, f ? { naFicha: true, salvar: h => receber([h]) } : {});
      if (TIPOS_FICHA.includes(el.dataset.tipo)) abrir(el.dataset.tipo); else perguntarEspecie({ titulo: 'O que você vai criar?', naFicha: !!f, escolher: abrir }); },
    'hb-especie': el => responder(el.dataset.id),
    'hb-especie-voltar': () => { if (pergunta?.voltar) pergunta.voltar(); else fecharModal(); },
    'hb-especie-de-novo': () => perguntarEspecie(pergunta),
    'hb-especie-ok': () => { const { tipo, dados } = pergunta.resposta; pergunta.escolher(tipo, { ...dados, ...lerCampos() }); },
    'hb-cancelar': () => { const c = aberto?.em.cancelar; if (c) c(); else fecharModal(); },
    'hb-editar': el => { const h = achar(el.dataset.id); if (h) abrirForm(h); },
    'hb-aba': el => trocarAba(el.dataset.aba),
    'hb-preencher': () => { guardarEditor(); aberto.livre = false; redesenhar(); },
    'hb-imagem': async () => {
      const arq = await escolherArquivo('image/*'); if (!arq || !aberto) return;
      let url = ''; try { url = imagem(await reduzirImagem(arq)); } catch (e) { return ctx.avisar(e.message, true); } if (!url) return ctx.avisar('Não consegui ler essa imagem.', true);
      aberto.imagem = url; const box = document.getElementById('hb-foto'); if (box) box.innerHTML = campoFoto();
    },
    'hb-imagem-tirar': () => { aberto.imagem = ''; document.getElementById('hb-foto').innerHTML = campoFoto(); },
    'hb-salvar': () => {
      const v = id => document.getElementById(id)?.value || '';
      if (!v('hb-nome').trim()) trocarAba('descricao');
      if (!v('hb-nome').trim()) return ctx.avisar('Dê um nome ao homebrew.', true);
      const ruim = [...document.querySelectorAll('#hb-campos [data-hb-dados]')].find(e => e.value.trim() && !formulaCerta(e.value.trim()));
      if (ruim) { trocarAba('descricao'); ruim.focus(); return ctx.avisar(`Não entendi "${ruim.value}". Use dados como 2d6+3.`, true); }
      guardarEditor(); const { mecanica, mecanicas, em } = aberto, partes = aberto.livre || !comMec(aberto.tipo) ? [] : comPartes(aberto.tipo) ? mecanicas.slice(0, quantasPartes(aberto.tipo, lerCampos())) : [mecanica], ruimMec = partes.findIndex(m => problemaMecanica(m));
      if (ruimMec >= 0) { if (comPartes(aberto.tipo) && ruimMec !== aberto.hab) { aberto.hab = ruimMec; document.getElementById('hb-aba-mecanica').innerHTML = abaMecanica(); } trocarAba('mecanica'); return ctx.avisar(problemaMecanica(partes[ruimMec]), true); }
      const h = normalizarHomebrew({ id: aberto.id, mecanica, mecanicas, nome: v('hb-nome').trim(), tipo: aberto.tipo, resumo: v('hb-resumo').trim(), texto: v('hb-texto'), tags: v('hb-tags').trim(), autor: v('hb-autor'), secreto: !!document.getElementById('hb-secreto')?.checked, imagem: aberto.imagem, dados: aberto.livre || !aberto.dados ? null : { ...aberto.dados, ...lerCampos() } });
      if (faltaDizer(h)) { trocarAba('descricao'); document.querySelector('#hb-campos [data-hb="fonte"], #hb-campos [data-hb="conta"]')?.focus(); return ctx.avisar(h.tipo === 'Poder' ? 'Diga que poder é: de classe, geral, paranormal ou extra.' : 'Diga de onde vem a habilidade: de uma trilha, de uma classe ou por fora.', true); }
      if (em.salvar) { if (em.salvar(h) !== false && !em.cancelar) fecharModal(); return; }
      const l = pegar().homebrews, i = l.findIndex(x => x.id === h.id); if (i < 0 && l.length >= 500) return ctx.avisar('O livro já tem 500 homebrews.', true);
      const mudou = i >= 0 && h.dados; if (i >= 0) l[i] = h; else l.push(h); fecharModal(); if (att() && mudou) oferecerAtualizacao(ctx, h, true);
    },
    'm-hb-ver': el => { const h = qualquer(el.dataset.id); if (h) ler(h, !!achar(h.id)); },
    'hb-duplicar': el => { const m = pegar(), h = achar(el.dataset.id); if (!h) return; if (m.homebrews.length >= 500) return ctx.avisar('O livro já tem 500 homebrews.', true);
      const copia = { ...structuredClone(h), id: uid(), nome: `${h.nome} (cópia)`.slice(0, 120) }; m.homebrews.splice(m.homebrews.indexOf(h) + 1, 0, copia); if (att()) abrirForm(copia); },
    'hb-ameaca': el => { const m = pegar(), h = achar(el.dataset.id); if (!h) return; if (m.ameacas.length >= 300) return ctx.avisar('O mestre já tem 300 ameaças.', true);
      m.ameacas.push(d.normalizarAmeaca(paraAmeaca(h))); if (att()) ctx.avisar(h.dados ? `${h.nome} está em Mestre › Ameaças, com PV, Defesa e ataques. É só pôr no combate.` : `${h.nome} está em Mestre › Ameaças. Edite lá para pôr PV, Defesa e ataques, ou preencha a criatura aqui no livro.`); },
    // mesa online: o jogador propõe, o mestre decide
    'hb-enviar': el => { const h = achar(el.dataset.id); if (h) enviar(h); },
    'hb-guardar': el => { const h = daMesa().find(x => x.id === el.dataset.id); if (h) guardarNoLivro([h]); },
    'hb-aceitar': el => { const r = recebido1(el); if (r && guardarNoLivro([{ ...r.homebrew, autor: r.homebrew.autor || r.quem }])) { tirarRecebido(r); ctx.render(); } },
    'hb-recebido-ver': el => { const r = recebido1(el); if (r) ler(r.homebrew, false); },
    'hb-recusar': el => { const r = recebido1(el); if (r && confirm(`Recusar "${r.homebrew.nome}", de ${r.quem}?`)) { tirarRecebido(r); ctx.render(); } },
    'hb-apagar': el => { const h = achar(el.dataset.id), m = pegar(); if (!h || !confirm(`Apagar "${h.nome}"? As fichas que já usam continuam com ele, sem ligação com o livro.`)) return; m.homebrews = m.homebrews.filter(x => x !== h); att(); },
    'hb-exportar': el => { const h = qualquer(el.dataset.id); exportarPacote(h ? h.nome : 'livro', h ? [h] : pegar().homebrews); },
    'hb-importar': async el => {
      irPara(el);
      const arq = await escolherArquivo('.json,application/json'); if (!arq) return;
      if (arq.size > 20_000_000) return ctx.avisar('Arquivo grande demais.', true);
      let j = null; try { j = JSON.parse(await arq.text()); } catch { /* o aviso abaixo serve */ }
      if (d.abrirOutro(j)) return;
      if (j?.tipo !== TIPO_PACOTE) return ctx.avisar('Esse arquivo não é de homebrews exportados por este site.', true);
      abrirPacote(j);
    },
    'hb-receber': () => { if (recebido && receber(recebido.homebrews, recebido.ameacas)) recebido = null; },
    'hb-do-mestre': el => { const h = d.mostrados()[Number(el.dataset.i)]?.homebrew; if (h) guardarNoLivro([h]); },
    // do livro para a ficha: pelo cartão (escolhe a ficha) ou pela ficha (escolhe o homebrew)
    'hb-por': el => { const h = qualquer(el.dataset.id), fs = ctx.fichas(); if (!h) return; if (!fs.length) return ctx.avisar('Nenhuma ficha salva neste navegador.', true);
      abrirModal(`Pôr ${h.nome} em qual ficha?`, `<div class="cartoes">${fs.map(f => `<button class="cartao" data-acao="hb-usar" data-id="${esc(h.id)}" data-ficha="${esc(f.id)}"><b>${esc(f.nome || 'Sem nome')}</b><small>NEX ${esc(f.nex)}%</small></button>`).join('')}</div>`); },
    'hb-colecao': el => { const f = ctx.fichaAtual(), l = noLivro(...el.dataset.tipos.split(',')); if (!f) return;
      abrirModal('Do livro de homebrews', l.length ? `<input type="search" placeholder="Procurar…" data-filtro-modal aria-label="Procurar no livro"><div class="cartoes" style="margin-top:10px">${l.map(h => `<button class="cartao" data-acao="hb-usar" data-id="${esc(h.id)}" data-ficha="${esc(f.id)}" data-busca="${esc(semAcento(`${h.nome} ${h.tipo} ${h.tags}`))}"><b>${esc(h.nome)}</b><small>${esc(h.tipo)}${resumoCurto(h) ? ` · ${esc(resumoCurto(h))}` : ''}</small>${h.resumo ? `<small class="apagado">${esc(h.resumo)}</small>` : ''}</button>`).join('')}</div>`
        : `<p class="vazio">Nada deste tipo no <a href="#/homebrews">Livro de homebrews</a>. Crie ou importe lá.</p>`, '', true); },
    'hb-usar': el => { const h = qualquer(el.dataset.id), f = ctx.fichas().find(x => x.id === el.dataset.ficha); if (h && f) porNaFicha(ctx, h, f); },
    'hb-usar-mod': el => { const h = qualquer(el.dataset.id), f = ctx.fichas().find(x => x.id === el.dataset.ficha), alvo = h && f && alvosMod(h, f).find(([l, i]) => l === el.dataset.lista && i === Number(el.dataset.i))?.[2]; if (!alvo || alvo.modsProprias?.some(m => m.hb === h.id)) return;
      const erro = trocarModificacao(f, alvo, paraMod(h), categoriaEquipamento(alvo)); if (erro) return ctx.avisar(erro, true);
      Object.assign(f, normalizar(f)); ctx.salvarFicha(f); fecharModal(); ctx.render(); ctx.avisar(`${h.nome} aplicada em ${alvo.nome}.`); },
  };
}
