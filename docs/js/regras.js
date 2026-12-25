import { condicoesEfetivas } from './combate.js?v=0.85';
import { comMecanica, doLivroHb, passivosMecanica, temQuando } from './mecanica.js?v=0.85';
import { ACOES_DA_TRILHA, normalizarPainel } from './trilhas.js?v=0.85';
import { SACRIFICIO, efeitosDoMonstro, monstroDaFicha, naPele, normalizarMonstro } from './monstruoso.js?v=0.85';
import { avisosNatureza, classeDaFicha, classeNova, herdaBase, limparClasse, limparHabilidade, limparPoder, nivelAlcancado, ocupaVaga, semNatureza } from './natureza.js?v=0.85';
import { comModsProprias, modsDe } from './modificacao.js?v=0.85';
import { ARMAS, CONDICOES, ITENS_CATALOGO, OPCIONAIS, OPCIONAIS_LIVRES, PROPRIEDADES_ARMA, QUATRO_ELEMENTOS, RITUAIS_DO_MONSTRUOSO, RITUAIS_DE_ARMA, TEXTOS_DA_REGRA, usaBalasLongas } from './catalogo.js?v=0.85';
import { ATRIBUTOS, PERICIAS, PERICIA, GRAUS, NEX, nivelDoNex, CLASSES, ORIGEM, TRILHA, PODER, PODERES, VIRARAM_GERAIS, PATENTES, patenteDosPP, PROG_PATENTE, CIRCULOS, DESLOCAMENTO_BASE, EFEITO_CONDICAO, CRIACAO_ATRIBUTOS, PROTECOES, ALTERACOES_GERAIS, ALTERACOES_ELEMENTO, PODERES_PARANORMAIS, PODER_PARANORMAL, FORA_DO_TRANSCENDER, USAVEIS, TROCAS_PERICIA, MODIFICACAO, RITUAIS } from './catalogo.js?v=0.85';
import { TREINO_ESCOLHA, ALIADO, ALIADO_ITEM, AVARIAS, CAPACIDADE_ARMAS, DRONES, limiteTranscenderItens, MOD_ACESSORIOS, MOD_ITEM, NOME_DRONE, PASSIVOS_ITENS, POTENCIAS, REGALIAS } from './catalogo.js?v=0.85';
import { passivosDeItens, passivoAmaldicoado, AMALDICOADOS, CONJURACAO, ELEMENTOS_MALDICAO, nomeMaldicao } from './amaldicoados.js?v=0.85';
// ═══════════ aprendizado ═══════════
export const RITUAIS_DE_TRILHA = {
  'canalizar-o-medo': 'conduite',
  'conhecendo-o-medo': 'graduado',
  'lamina-do-medo': 'lamina',
  'medo-tangivel': 'flagelador',
  'presenca-do-medo': 'intuitivo',
};

export const circuloDeAprender = nex => nex >= 75 ? 3 : nex >= 45 ? 2 : 1;

function cabemNosLimites(rituais, vagas) {
  const limites = vagas.slice().sort((a, b) => b - a);
  return rituais.slice().sort((a, b) => b - a).every((c, i) => c <= (limites[i] ?? 0));
}

// Vaga de ritual "à sua escolha" dada por trilha ou origem (círculo e elemento certos), fora das vagas comuns
export const vagaAberta = (d, r) => d.vagasAbertas.some(v => v.circulo === r.circulo && (r.elementos?.length ? r.elementos : [r.elemento]).some(e => e === v.elemento || e === 'variavel' && v.elemento !== 'medo'));
export function problemaAoAprender(ficha, derivada, ritual) {
  const trilha = RITUAIS_DE_TRILHA[ritual.id];
  if (ficha.rituais.some(r => r.nome === ritual.nome)) return 'Ritual já conhecido.';
  if (ritual.fonte === 'SaH' && ficha.modo !== 'sah') return 'Este ritual pertence ao modo Sobrevivendo ao Horror.';
  if (trilha && !vagaAberta(derivada, ritual)) return ficha.trilha === trilha && derivada.trilhaHabs.some(h => h.nivel === 20 && h.liberada)
    ? '' : 'Este ritual exige a habilidade final da trilha correspondente.';
  if (ritual.ritualExigido && !ficha.rituais.some(r => r.nome === ritual.ritualExigido)) return `Exige conhecer ${ritual.ritualExigido}.`;
  if (ritual.requerAfinidades && !ritual.requerAfinidades.some(el => derivada.afinidade === el)) return 'Falta afinidade com um dos elementos exigidos.';
  if (derivada.vagasEspecificas.includes(ritual.id) || vagaAberta(derivada, ritual)) return '';
  const niveis = ficha.rituais.filter(r => !r.proprio && !derivada.vagasEspecificas.includes(r.idCatalogo)).map(r => r.circulo);
  return cabemNosLimites([...niveis, ritual.circulo], derivada.vagasRituais)
    ? '' : 'Nenhuma vaga permite este círculo neste momento.';
}

export function viaPoder(ficha, d, poder) {
  if (poder.id === 'transcender' && d.transcenderTrilhaLivre > 0) return 'trilha'; // Ele Me Ensina (Possuído)
  if (poder.id === 'transcender' && d.transcenderSeparado) return d.transcenderNexLivre > 0 ? 'nex' : '';
  const possuiVivencia = d.faixa?.id === 'adulto' && ficha.classe !== 'mundano';
  const vivenciaUsada = ficha.poderes.some(p => p.via === 'vivencia');
  const vagasComuns = d.slotsPoder - Number(possuiVivencia) + Number(d.versatilidade && !ficha.escolhas.versatilidade);
  const comuns = ficha.poderes.filter(p => !p.via && ocupaVaga(p) && !(p.id === 'transcender' && d.transcenderSeparado)).length;
  const total = comuns + Number(vivenciaUsada);
  if (total >= vagasComuns + Number(possuiVivencia)) return '';
  const elegivelVivencia = poder.classe === ficha.classe || poder.classe === 'todas';
  if (possuiVivencia && !vivenciaUsada && elegivelVivencia && poder.id !== 'transcender') return 'vivencia';
  return comuns + Number(!possuiVivencia && vivenciaUsada) < vagasComuns ? 'classe' : '';
}

// ═══════════ idade ═══════════
export const FAIXAS_IDADE = [
  { id: 'crianca', nome: 'Criança', min: 9, max: 12, origem: 1, base: { for: 0, vig: 0 }, teto: { for: 1, vig: 1 } },
  { id: 'adolescente', nome: 'Adolescente', min: 13, max: 16, origem: 2, base: { for: 0 }, teto: { for: 2 } },
  { id: 'jovem', nome: 'Jovem', min: 17, max: 24 },
  { id: 'adulto', nome: 'Adulto', min: 25, max: 44, peso: 1 },
  { id: 'maduro', nome: 'Maduro', min: 45, max: 64, peso: 2, nex: 5 },
  { id: 'idoso', nome: 'Idoso', min: 65, max: Infinity, peso: 3, nex: 10 },
];

export const PESOS_IDADE = {
  catarata: ['Catarata', '−5 em Percepção e Pontaria.'],
  definhamento: ['Definhamento', '−5 em Fortitude e manobras.'],
  devagar: ['Devagar, Jovem!', '−3 m de deslocamento. Sem investidas.'],
  distraido: ['Distraído', 'Surpreendido na primeira rodada de ação e perde o primeiro turno de investigação.'],
  fragil: ['Frágil', '−2 PV por etapa de NEX.'],
  gota: ['Gota', 'Sofre 1d6 de dano ao testar Agilidade ou esquivar.'],
  juntas: ['Juntas Duras', '−5 em Acrobacia e Reflexos.'],
  melancolico: ['Melancólico', '−1 PE por etapa de NEX.'],
  meuTempo: ['No Meu Tempo', '−5 em Intuição e Vontade.'],
  pulmao: ['Pulmão Ruim', 'Sofre 1d6 de dano ao testar Força. Testa Fortitude desde a primeira rodada sem respirar. Investir causa fadiga até o fim da cena.'],
  rabugento: ['Rabugento', '−5 em testes de Presença, exceto Intimidação.'],
  recurvado: ['Recurvado', 'Tamanho Pequeno, sem bônus de Furtividade.'],
  sono: ['Sono Ruim', 'Qualidade do descanso uma categoria abaixo.'],
  teimoso: ['Teimoso', 'Sem bônus por ajuda, para dar ou receber.'],
  tosse: ['Tosse', 'Role 1d6 no começo da rodada de ação ou investigação. Em 1, perde o turno. Em interpretação, role em testes de perícia de Presença. Em 1, sofre −5.'],
};

export function faixaEtaria(ficha) {
  if (!ficha.opcionais?.idade || !/^\d+$/.test(String(ficha.idade).trim())) return undefined;
  const anos = Number(ficha.idade);
  return FAIXAS_IDADE.find(faixa => anos >= faixa.min && anos <= faixa.max);
}

export const temPeso = (ficha, id) => !!faixaEtaria(ficha)?.peso && ficha.pesosIdade?.includes(id);
export const origemAtiva = ficha => !faixaEtaria(ficha)?.origem || ficha.beneficiosOrigem?.includes('poder');
export const tetoEtario = (ficha, atributo, teto) => Math.min(teto, faixaEtaria(ficha)?.teto?.[atributo] ?? teto);
export const aumentoPermitido = (ficha, atributo, teto) => (
  (faixaEtaria(ficha)?.id !== 'idoso' || ['int', 'pre'].includes(atributo))
  && ficha.atributos[atributo] < tetoEtario(ficha, atributo, teto)
);

// ═══════════ efeitos-rituais ═══════════
const PERFIS = {
  'cicatrizacao': {
    basica: { formula: '3d8+3', cura: true, envelhece: true },
    discente: { formula: '5d8+5', cura: true, envelhece: true },
    verdadeiro: { formula: '7d8+7', cura: true, envelhece: true },
  },
  'decadencia': {
    basica: { formula: '2d8+2', teste: 'fortitude', sucesso: 'metade' },
    discente: { formula: '3d8+3', exigeAtaque: true },
    verdadeiro: { formula: '8d8+8', teste: 'fortitude', sucesso: 'metade' },
  },
  'esfolar': {
    basica: { formula: '3d4+3', teste: 'reflexos', sucesso: 'metade', condicao: 'sangrando' },
    discente: { formula: '5d4+5', teste: 'reflexos', sucesso: 'metade', condicao: 'sangrando' },
    verdadeiro: { formula: '10d4+10', teste: 'reflexos', sucesso: 'metade', condicao: 'sangrando', condicaoNoSucesso: 'sangrando' },
  },
  'desfazer-sinapses': {
    basica: { formula: '2d6+2', teste: 'vontade', sucesso: 'metade', condicao: 'frustrado', turnos: 1 },
    discente: { formula: '3d6+3', teste: 'vontade', sucesso: 'metade', condicao: 'frustrado', turnos: 1 },
    verdadeiro: { formula: '8d6+8', teste: 'vontade', sucesso: 'metade', condicao: 'esmorecido', condicaoNoSucesso: 'frustrado', turnos: 1 },
  },
  'eletrocussao': {
    basica: { formula: '3d6', teste: 'fortitude', sucesso: 'metade', condicao: 'vulneravel', turnos: 1 },
  },
  'definhar': {
    basica: { teste: 'fortitude', condicao: 'fatigado', condicaoNoSucesso: 'vulneravel' },
    discente: { teste: 'fortitude', condicao: 'exausto', condicaoNoSucesso: 'fatigado' },
    verdadeiro: { teste: 'fortitude', condicao: 'exausto', condicaoNoSucesso: 'fatigado' },
  },
};

export function perfilRitual(id, forma) {
  return PERFIS[id]?.[forma || 'basica'];
}

export function podeResolverRitual(id, formula, resistencia) {
  return Object.hasOwn(PERFIS, id) || !!(formula && /^(Fortitude|Reflexos|Vontade) (reduz|anula|evita)/i.test(resistencia));
}

// ═══════════ fabricacao ═══════════
export function parametrosFabricacao({ categoria, consumivel, improvisado, kit, mascate, propria }) {
  const improviso = Boolean(improvisado && !consumivel);
  return {
    acoes: consumivel || propria ? 1 : 2,
    quantidade: consumivel && propria ? 2 : 1,
    dt: 15 + 5 * categoria - (improviso ? mascate ? 10 : 5 : 0),
    penalidade: kit ? 0 : -5,
    improviso,
  };
}

// ═══════════ regras ═══════════
// regras.js — o MOTOR do sistema. A ficha guarda só as ESCOLHAS; derivar(ficha) calcula o resto.
// (mesma ideia do derive() do core.js do Arcana)


export const VERSAO_FICHA = 1;
export const LIMITE_DANOS_EXTRAS_MACRO = 12;
export function quantidadeMaldicoes(item) {
  return item.maldicoes?.length ?? modsDe(item).filter(m => m.maldicao).length;
}
// Remendão (LR p. 31): equipamento geral (nem munição, nem item amaldiçoado do livro) conta uma categoria abaixo
const MUNICAO = /^(balas|cartuchos|flechas|combustível|foguete|munição|dardos)/i;
export const categoriaDoItem = (f, i) => categoriaEquipamento(i, Number(!MUNICAO.test(i.nome) && !Object.hasOwn(AMALDICOADOS, i.nome) && temTrilha(f, 'tecnico', 8)));
export function categoriaEquipamento(item, reducao = 0) {
  if (item.deTrilha) return item.categoria; // Piloto de Drone: as modificações da trilha não aumentam a categoria
  const maldicoes = quantidadeMaldicoes(item);
  const extras = (item.mods || []).length + (item.modsProprias?.length || 0) + (item.maldicoes?.length || 0);
  return Math.min(4, Math.max(0, item.categoria + extras + Number(maldicoes > 0) - reducao));
}
const modsEquipamento = mods => (Array.isArray(mods) ? mods : []).filter(m => typeof m === 'string' && Object.hasOwn(MODIFICACAO, m));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const txt = (v, max = 200) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);
const int = (v, min, max, padrao = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao; };
export const imagem = v => (typeof v === 'string' && v.length < 200000 && /^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(v) ? v : '');
const lista = (v, max = 200) => (Array.isArray(v) ? v.slice(0, max) : []);
const FORMULA = /^[0-9d+\-\s]{0,40}$/i;
const modoDeAtacar = v => (/^\w*:\w*$/.test(txt(v, 30)) ? txt(v, 30) : ''); // "jeito:atributo", como "rajada:" ou ":agi"; o que a arma não permite é ignorado em derivar
// Efeitos de cena vindos de arquivos: só números ou nomes de atributo
const VAL = v => (['int', 'pre', 'vig', 'agi', 'for'].includes(v) ? v : Number.isFinite(+v) ? Math.max(-50, Math.min(50, +v)) : 0);
// Rituais conjurados na arma (Amaldiçoar Arma, Arma Atroz). mec: o ritual sustentado ou retido que os mantém; sem ele, duram a cena
function comRituaisDaArma(a) {
  const l = lista(a?.rituais, 4).filter(r => Object.hasOwn(RITUAIS_DE_ARMA, r?.id) && ['basica', 'discente', 'verdadeiro'].includes(r.forma))
    .map(r => ({ id: r.id, forma: r.forma, elemento: ['sangue', 'morte', 'conhecimento', 'energia'].includes(r.elemento) ? r.elemento : '', dados: FORMULA.test(txt(r.dados, 20)) ? txt(r.dados, 20) : '', ...(r.mec ? { mec: txt(r.mec, 60) } : {}), ...(r.aliado ? { aliado: true } : {}) }));
  return l.length ? { rituais: l } : {};
}
function limparEf(ef) {
  const o = {};
  if (!ef || typeof ef !== 'object') return o;
  for (const k of ['defesa', 'resistencia', 'rd', 'rdMental', 'desl', 'todasPericias', 'dadosTodas', 'ataque', 'ataqueDados', 'dano', 'margemTodas', 'multTodas', 'moshPit', 'dtRitual', 'limiteAcao']) if (ef[k] != null) o[k] = VAL(ef[k]);
  for (const k of ['pericia', 'dadosPericia']) if (ef[k] && typeof ef[k] === 'object') o[k] = Object.fromEntries(Object.entries(ef[k]).filter(([p]) => PERICIA[p]).map(([p, v]) => [p, VAL(v)]));
  for (const k of ['arma', 'assassinar', 'noAtaque']) if (ef[k]) o[k] = true;
  if (Array.isArray(ef.imune)) o.imune = CONDICOES.map(c => c.id).filter(id => ef.imune.includes(id));
  return o;
}
const semAcento = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const RITUAL_POR_NOME = new Map(RITUAIS.map(r => [semAcento(r.nome), r]));
// "Amaldiçoar Arma (Sangue)" e "Amaldiçoar Arma de Morte" são o mesmo ritual, com o elemento no nome
const ritualDoCatalogo = nome => { const n = semAcento(nome).replace(/\s+/g, ' ').trim(); return RITUAL_POR_NOME.get(n) || (/^amaldicoar arma ?[(–:-]? ?(de )?(conhecimento|energia|morte|sangue)\)?$/.test(n) ? RITUAL_POR_NOME.get('amaldicoar arma') : undefined); };

// do mais grave para o mais leve
export const ESTADOS_FOTO = [['morrendo', 'Morrendo', 'PV em 0'], ['enlouquecendo', 'Enlouquecendo', 'Sanidade em 0'], ['machucado', 'Machucado', 'PV na metade ou menos'], ['perturbado', 'Perturbado', 'Sanidade na metade ou menos']];

// ---------- Ficha nova ----------
export function novaFicha(modo = 'padrao', opcionais = {}) {
  return normalizar({ id: uid(), modo, opcionais, nome: '', classe: 'combatente', origem: '', atributos: { agi: 1, for: 1, int: 1, pre: 1, vig: 1 } });
}

// ---------- Normalizar: limpa e completa TUDO que chega (arquivo importado, localStorage velho…) ----------
export function normalizar(f) {
  f = f && typeof f === 'object' ? f : {};
  const modo = f.modo === 'sah' ? 'sah' : 'padrao';
  const o = f.opcionais || {};
  const opcionais = modo === 'sah' ? {
    determinacao: !!o.determinacao || !!o.patentes, nivelExp: !!o.nivelExp && !o.patentes, patentes: !!o.patentes, ferimentos: !!o.ferimentos, progressaoNex: !!o.progressaoNex,
    transcenderSan: !!o.transcenderSan,
  } : { determinacao: false, nivelExp: false, patentes: false, ferimentos: false, progressaoNex: false, transcenderSan: false };
  for (const k of OPCIONAIS_LIVRES) opcionais[k] = !!o[k];
  let classe = CLASSES[f.classe] ? f.classe : 'combatente';
  if (CLASSES[classe].soSah && modo !== 'sah') classe = 'combatente';
  const atributos = {};
  for (const a of ATRIBUTOS) atributos[a.id] = int(f.atributos?.[a.id], 0, tetoEtario(f, a.id, 7), faixaEtaria(f)?.base?.[a.id] ?? 1);
  const pericias = {};
  for (const p of PERICIAS) { const g = int(f.pericias?.[p.id], 0, 3, 0); if (g) pericias[p.id] = g; }
  const bonusPericia = {};
  for (const p of PERICIAS) { const b = int(f.bonusPericia?.[p.id], -50, 50, 0); if (b) bonusPericia[p.id] = b; }
  const origem = ORIGEM[f.origem] && (ORIGEM[f.origem].fonte !== 'SaH' || modo === 'sah') ? f.origem : (f.origem === 'propria' ? 'propria' : '');
  const daClasse = limparClasse(f.classePropria), daTrilha = trilhaPropria(f.trilhaPropria), naPropria = f.trilha === 'propria' && !!daTrilha && classe !== 'mundano';
  const trilhaOk = naPropria || TRILHA[f.trilha] && TRILHA[f.trilha].classe === classe && (TRILHA[f.trilha].fonte !== 'SaH' || modo === 'sah' || classe === 'sobrevivente');
  const r = f.recursos || {};
  const ficha = {
    id: txt(f.id, 60) || uid(), versao: VERSAO_FICHA, modo, opcionais,
    nome: txt(f.nome, 80), jogador: txt(f.jogador, 80), conceito: txt(f.conceito, 160), idade: txt(f.idade, 20),
    pesosIdade: [...new Set(lista(f.pesosIdade, 15))].filter(id => Object.hasOwn(PESOS_IDADE, id)).slice(0, faixaEtaria(f)?.peso || 0),
    treinoOrigem: Array.isArray(f.treinoOrigem) ? f.treinoOrigem.slice(0, 2).map(id => PERICIA[id] ? id : '') : null,
    treinoOutrasFontes: [...new Set(lista(f.treinoOutrasFontes, 40))].filter(id => PERICIA[id]),
    beneficiosOrigem: [...new Set(lista(f.beneficiosOrigem, 3))].filter(id => ['0', '1', 'poder'].includes(id)).slice(0, faixaEtaria(f)?.origem || 3),
    aparencia: txt(f.aparencia, 10000), historia: txt(f.historia, 30000), notas: txt(f.notas, 30000), personalidade: txt(f.personalidade, 10000), objetivo: txt(f.objetivo, 10000),
    retrato: typeof f.retrato === 'string' && f.retrato.startsWith('data:image/') && f.retrato.length < 400000 ? f.retrato : '',
    fotos: Object.fromEntries(ESTADOS_FOTO.map(([id]) => [id, imagem(f.fotos?.[id])]).filter(([, v]) => v)),
    atributos, classe, trilha: trilhaOk ? f.trilha : '', origem,
    origemPropria: { nome: txt(f.origemPropria?.nome, 60), poder: txt(f.origemPropria?.poder, 60), resumo: txt(f.origemPropria?.resumo, 6000), ...(Array.isArray(f.origemPropria?.pericias) ? { pericias: f.origemPropria.pericias.filter(p => PERICIAS.some(x => x.id === p)).slice(0, 2) } : {}), uid: 'origem', ...comMecanica(f.origemPropria), ...doLivroHb(f.origemPropria) },
    ...(daTrilha ? { trilhaPropria: daTrilha } : {}), ...(daClasse ? { classePropria: daClasse } : {}),
    nex: classe === 'mundano' ? 0 : NEX.includes(Number(f.nex)) ? Number(f.nex) : 5,
    nivel: int(f.nivel, 1, 20, 1), nexExposicao: int(f.nexExposicao, 0, 99, 0),
    chamadosRecusados: int(f.chamadosRecusados, 0, FAIXAS_NEX.filter(x => f.nexExposicao >= x).length), // vezes em que escolheu não transcender
    estagio: int(f.estagio, 1, 5, 1), pp: int(f.pp, 0, 9999, 0),
    patenteManual: int(f.patenteManual, 0, 5, 0),
    limitesItens: Array.isArray(f.limitesItens) && f.limitesItens.length === 4 ? f.limitesItens.map(v => int(v, 0, 20, 0)) : null,
    creditoManual: ['Baixo', 'Médio', 'Alto', 'Ilimitado'].includes(f.creditoManual) ? f.creditoManual : '',
    pericias, bonusPericia,
    atributosPericias: Object.fromEntries(PERICIAS.flatMap(p => ATRIBUTOS.some(a => a.id === f.atributosPericias?.[p.id]) ? [[p.id, f.atributosPericias[p.id]]] : [])),
    permissoesMesa: Object.fromEntries(Object.entries(f.permissoesMesa || {}).filter(([codigo, acesso]) => /^OCULTA-[A-Z0-9]{4}$/.test(codigo) && ['consulta', 'editar'].includes(acesso)).slice(-100)),
    turnoManualIniciado: !!f.turnoManualIniciado,
    profissao: txt(f.profissao, 40),
    poderes: lista(f.poderes, 60).map(p => ({ id: PODER[p?.id] ? p.id : 'proprio', nome: txt(p?.nome, 80), resumo: txt(p?.resumo, 6000), ...(!PODER[p?.id] ? { ...comMecanica(p), ...doLivroHb(p), ...limparPoder(p), ...(p?.custo ? { custo: txt(p.custo, 30) } : {}), ...(p?.requisito ? { requisito: txt(p.requisito, 120) } : {}) } : {}), escolha: txt(p?.escolha, 60), via: txt(p?.via, 60), ...(['cena', 'interludio'].includes(p?.ate) ? { ate: p.ate } : {}), deVersatilidade: !!p?.deVersatilidade && !TRILHA[f.escolhas?.versatilidade], uid: txt(p?.uid, 60) || uid() }))
      .filter(p => p.id !== 'proprio' || p.nome),
    habilidadesProprias: lista(f.habilidadesProprias, 60).map(h => ({ ...comMecanica(h), ...doLivroHb(h), ...limparHabilidade(h), nome: txt(h?.nome, 80), resumo: txt(h?.resumo, 6000), custo: txt(h?.custo, 30), ...(h?.requisito ? { requisito: txt(h.requisito, 120) } : {}), imagem: imagem(h?.imagem), uid: txt(h?.uid, 60) || uid() })).filter(h => h.nome),
    notasHabilidade: Object.fromEntries(Object.entries(f.notasHabilidade || {}).slice(0, 120).map(([k, v]) => [txt(k, 80), txt(v, 1500)])),
    imagensHabilidade: Object.fromEntries(Object.entries(f.imagensHabilidade || {}).slice(0, 120).map(([k, v]) => [txt(k, 80), imagem(v)]).filter(([, v]) => v)),
    ...(lista(f.homebrewsResolver, 300).length ? { homebrewsResolver: [...new Set(lista(f.homebrewsResolver, 300))].filter(u => u === 'origem' ? f.origem === 'propria' : ['habilidadesProprias', 'poderes', 'rituais', 'armas', 'protecoes', 'itens'].some(k => lista(f[k], 200).some(x => x?.uid === u))) } : {}),
    // Campos vazios (ritual aprendido em versão antiga, por exemplo) são completados com os dados do catálogo.
    rituais: lista(f.rituais, 80).map(x => { const c = ritualDoCatalogo(x?.nome) || {}; const vazio = (v, max, alt) => txt(v, max) || txt(alt, max); return ({
      ...(!c.id || x?.proprio ? { ...comMecanica(x), ...doLivroHb(x) } : {}),
      formulasAvancadas: Object.fromEntries(['discente', 'verdadeiro'].map(id => [id, txt(x?.formulasAvancadas?.[id], 40).trim()])),
      custosAvancados: { discente: int(x?.custosAvancados?.discente, 0, 30, 2), verdadeiro: int(x?.custosAvancados?.verdadeiro, 0, 30, 5) },
      tipoDados: c.id && !x?.proprio ? c.tipoDados || 'dano' : x?.tipoDados === 'cura' || x?.tipoDados === 'dano' ? x.tipoDados : c.tipoDados || 'dano', // ritual do catálogo segue o catálogo
      rolagemExtra: FORMULA.test(txt(x?.rolagemExtra, 40)) ? txt(x?.rolagemExtra, 40) : '',
      elementos: c.elementos || [], idCatalogo: c.id || '', ...(x?.jaConhecia ? { jaConhecia: true } : {}), proprio: !c.id || !!x?.proprio,
      uid: txt(x?.uid, 60) || uid(), nome: txt(x?.nome, 80) || 'Ritual', elemento: txt(x?.elemento, 20) || c.elemento || 'conhecimento', circulo: int(x?.circulo ?? c.circulo, 1, 4, 1),
      execucao: vazio(x?.execucao, 40, c.execucao), alcance: vazio(x?.alcance, 40, c.alcance), alvo: vazio(x?.alvo, 80, c.alvo || c.area || c.efeitoArea), duracao: vazio(x?.duracao, 40, c.duracao), resistencia: vazio(x?.resistencia, 60, c.resistencia),
      efeito: vazio(x?.efeito, 6000, c.resumo), formula: txt(x?.formula, 40).trim() || (FORMULA.test(txt(c.dados, 40)) ? txt(c.dados, 40) : ''), discente: txt(x?.discente, 400), verdadeiro: txt(x?.verdadeiro, 400), imagem: imagem(x?.imagem),
    }); }),
    armas: lista(f.armas, 40).map(a => ({
      ...comMecanica(a), ...doLivroHb(a), ...comModsProprias(a),
      imagem: imagem(a?.imagem), uid: txt(a?.uid, 60) || uid(), nome: txt(a?.nome, 60) || 'Arma', prof: ['simples', 'taticas', 'pesadas'].includes(a?.prof) ? a.prof : 'simples',
      uso: ['corpo', 'disparo', 'fogo', 'arremesso'].includes(a?.uso) ? a.uso : 'corpo', categoria: int(a?.categoria, 0, 4, 0),
      dano: FORMULA.test(txt(a?.dano, 40)) && txt(a?.dano, 40) ? txt(a?.dano, 40) : '1d4', margem: int(a?.margem, 2, 20, 20), mult: int(a?.mult, 2, 6, 2),
      alcance: txt(a?.alcance, 20), tipo: txt(a?.tipo, 3), espacos: Number.isFinite(+a?.espacos) ? Math.min(20, Math.max(0, +a.espacos)) : 1,
      capacidade: int(a?.capacidade ?? CAPACIDADE_ARMAS[a?.nome], 0, 200), carregada: int(a?.carregada, 0, 200), reserva: int(a?.reserva, 0, 9999),
      bonusAtaque: int(a?.bonusAtaque, -20, 30, 0), bonusDano: int(a?.bonusDano, -20, 50, 0), maos: int(a?.maos, 1, 2, 1), municao: txt(a?.municao, 40), nota: txt(a?.nota, 6000),
      favorita: !!a?.favorita, ferramenta: !!a?.ferramenta, balasLongas: !!a?.balasLongas, extraMultiplica: !!a?.extraMultiplica,
      reducaoMotivos: lista(a?.reducaoMotivos, 5).filter(m => ['ferramentas-paranormais'].includes(m)),
      reducaoOutra: int(a?.reducaoOutra, 0, 4, 0), reducaoOutraNome: txt(a?.reducaoOutraNome, 60),
      criticoExtra: FORMULA.test(txt(a?.criticoExtra, 30)) && /\d/.test(txt(a?.criticoExtra, 30)) ? txt(a?.criticoExtra, 30).replace(/\s+/g, '').replace(/^\+/, '') : '',
      ...(Array.isArray(a?.props) ? { props: Object.keys(PROPRIEDADES_ARMA).filter(k => a.props.includes(k)) } : {}), ...(modoDeAtacar(a?.modo) ? { modo: modoDeAtacar(a.modo) } : {}),
      mods: modsEquipamento(a?.mods), maldicao: { tipo: txt(a?.maldicao?.tipo, 20), elemento: txt(a?.maldicao?.elemento, 20), dados: FORMULA.test(txt(a?.maldicao?.dados, 20)) ? txt(a?.maldicao?.dados, 20) : '', texto: txt(a?.maldicao?.texto, 600) },
      ...comRituaisDaArma(a),
    })),
    protecoes: lista(f.protecoes, 10).map(p => ({ ...comMecanica(p), ...doLivroHb(p), ...comModsProprias(p), imagem: imagem(p?.imagem), uid: txt(p?.uid, 60) || uid(), nome: txt(p?.nome, 60) || 'Proteção', peso: ['leve', 'pesada', 'escudo'].includes(p?.peso) ? p.peso : 'leve', defesa: int(p?.defesa, 0, 20, 5), rd: int(p?.rd, 0, 20, 0), categoria: int(p?.categoria, 0, 4, 1), espacos: Number.isFinite(+p?.espacos) ? Math.min(20, Math.max(0, +p.espacos)) : 2, vestida: p?.vestida !== false, mods: modsEquipamento(p?.mods), nota: txt(p?.nota, 6000) })),
    penalidadeSanPermanente: int(f.penalidadeSanPermanente, 0, 999),
    projetosFabricacao: lista(f.projetosFabricacao, 20).filter(p => p?.nome).map(p => ({
      uid: txt(p.uid, 60) || uid(), nome: txt(p.nome, 80), categoria: int(p.categoria, 0, 4), espacos: int(p.espacos, 0, 20, 1),
      dt: int(p.dt, 5, 35, 15), penalidade: p.penalidade === -5 ? -5 : 0,
      exigidas: int(p.exigidas, 1, 3, 1), feitas: int(p.feitas, 0, 3), qtd: int(p.qtd, 1, 2, 1), improviso: !!p.improviso,
    })),
    interludio: {
      descanso: int(f.interludio?.descanso, 0, 3, 1),
      acoes: lista(f.interludio?.acoes, 2).filter(a => ['dormir', 'relaxar', 'revisar', 'manutencao', 'alimentar', 'exercitar', 'ler', 'transcender', ...Object.keys(ACOES_DA_TRILHA)].includes(a)),
    },
    itens: lista(f.itens, 120).map(i => {
      const maldicoes = (Array.isArray(i?.maldicoes) ? i.maldicoes : []).flatMap((nome, k) => {
        if (typeof nome !== 'string' || nome === nomeMaldicao(nome) || !Object.hasOwn(AMALDICOADOS, nome)) return [];
        const el = i.elementosMaldicoes?.[k];
        return [{ nome, el: ELEMENTOS_MALDICAO.includes(el) ? el : '' }];
      });
      return {
      ...comMecanica(i), ...doLivroHb(i), imagem: imagem(i?.imagem), expiraCena: !!i?.expiraCena, ...([1, 2].includes(i?.autoral) ? { autoral: i.autoral } : {}), ...(i?.seloMeu ? { seloMeu: true } : {}), ...(i?.tatuagem ? { tatuagem: true } : {}), diasVestido: int(i?.diasVestido, 0, 999, 0), ativo: !!i?.ativo, carga: int(i?.carga, 0, 999, 0), usosDia: int(i?.usosDia, 0, 99, 0),
      ritualConjuracao: (i?.nome === CONJURACAO || maldicoes.some(m => m.nome === CONJURACAO)) && RITUAIS.some(r => r.circulo === 1 && r.id === i?.ritualConjuracao) ? i.ritualConjuracao : '',
      ritualSelo: RITUAIS.some(r => r.id === i?.ritualSelo) ? i.ritualSelo : '',
      poderDedo: PODER_PARANORMAL[i?.poderDedo] ? i.poderDedo : '',
      periciaKit: PERICIA[i?.periciaKit] ? i.periciaKit : '',
      escrito: !!i?.escrito, pericia: PERICIA[i?.pericia] ? i.pericia : '', periciaExtra: PERICIA[i?.periciaExtra] ? i.periciaExtra : '',
      mods: [...new Set(lista(i?.mods, 12))].filter(id => MOD_ACESSORIOS.some(m => m[0] === id) || Object.hasOwn(MOD_ITEM, id)),
      ...(Object.hasOwn(DRONES, i?.tipoDrone) ? { tipoDrone: i.tipoDrone } : {}), ...(i?.deTrilha ? { deTrilha: true } : {}), ...(i?.danoDrone > 0 ? { danoDrone: int(i.danoDrone, 0, 999) } : {}),
      ...(txt(i?.efeitoExtra, 80) ? { efeitoExtra: txt(i.efeitoExtra, 80) } : {}), ...(Object.hasOwn(POTENCIAS, i?.potencia) ? { potencia: i.potencia } : {}),
      elemento: ['sangue', 'morte', 'conhecimento', 'energia'].includes(i?.elemento) ? i.elemento : '', // componentes ritualísticos
      maldicoes: maldicoes.map(m => m.nome), elementosMaldicoes: maldicoes.map(m => m.el),
      elementoMaldicao: ELEMENTOS_MALDICAO.includes(i?.elementoMaldicao) ? i.elementoMaldicao : '',
      efeitos: lista(i?.efeitos, 6).map(e => ({ tipo: TIPOS_EFEITO_ITEM.includes(e?.tipo) ? e.tipo : '', alvo: txt(e?.alvo, 30), valor: int(e?.valor, -20, 20, 0) }))
        .filter(e => e.tipo && e.valor && (e.tipo === 'pericia' ? !!PERICIA[e.alvo] : e.tipo === 'atributo' ? ['agi', 'for', 'int', 'pre', 'vig'].includes(e.alvo) : true)),
       uid: txt(i?.uid, 60) || uid(), nome: txt(i?.nome, 80) || 'Item', categoria: int(i?.categoria, 0, 4, 0), espacos: Number.isFinite(+i?.espacos) ? Math.min(20, Math.max(0, +i.espacos)) : 1, qtd: int(i?.qtd, 0, 999, 1), nota: txt(i?.nota, 6000) };
    }),
    recursos: { pv: r.pv == null ? null : int(r.pv, 0, 9999), pe: r.pe == null ? null : int(r.pe, 0, 9999), san: r.san == null ? null : int(r.san, 0, 9999), pd: r.pd == null ? null : int(r.pd, 0, 9999), pvTemp: int(r.pvTemp, 0, 999), peTemp: int(r.peTemp, 0, 999), morrendo: int(r.morrendo, 0, 9), enlouquecendo: int(r.enlouquecendo, 0, 3),
      semPv: r.semPv === true, semSan: r.semSan === true, massivo: int(r.massivo, 0, 9999, 0) }, // massivo: DT do teste de Fortitude que falta fazer
    morto: !!f.morto,
    maldicoesAceitas: Object.fromEntries(Object.entries(f.maldicoesAceitas || {}).slice(0, 800).filter(([k, el]) =>
      /^(item|arma|protecao):[^\s]{1,110}$/.test(k) && ['conhecimento', 'energia', 'morte', 'sangue', 'medo'].includes(el))),
    prazosCondicao: Object.fromEntries(Object.entries(f.prazosCondicao || {}).slice(0, 40).filter(([id]) => f.condicoes?.includes(id)).map(([id, n]) => [id, int(n, 1, 99)])),
    condicoes: lista(f.condicoes, 40).filter(c => typeof c === 'string' && c.length < 30),
    origemCondicao: Object.fromEntries(Object.entries(f.origemCondicao || {}).filter(([id]) => f.condicoes?.includes(id)).slice(0, 40).map(([id, o]) => [id, txt(o, 120)])),
    marcadores: lista(f.marcadores, 40).filter(m => txt(m?.nome, 80)).map(m => ({
      uid: txt(m.uid, 60) || uid(), tipo: m.tipo === 'positivo' ? 'positivo' : 'negativo', nome: txt(m.nome, 80), texto: txt(m.texto, m.homebrew ? 6000 : 200), ...(m.homebrew ? { homebrew: true, imagem: imagem(m.imagem), ...comMecanica(m), ...doLivroHb(m) } : {}), origem: txt(m.origem, 120),
      dura: ['cena', 'turno', 'permanente'].includes(m.dura) ? m.dura : 'cena', turnos: int(m.turnos, 0, 99, 0), ...(m.guarda === true ? { guarda: true } : {}),
      desfazer: m.desfazer && ATRIBUTOS.some(a => a.id === m.desfazer.atributo) ? { atributo: m.desfazer.atributo, valor: int(m.desfazer.valor, -5, 5, 0) } : null })),
    ferimentos: lista(f.ferimentos, 10).filter(a => ['agi', 'for', 'int', 'pre', 'vig'].includes(a)),
    escolhas: { ...Object.fromEntries(['elementoTrilha', 'elementoOrigem'].map(k => [k, QUATRO_ELEMENTOS.includes(f.escolhas?.[k]) ? f.escolhas[k] : ''])), trilhaElite: [13, 20].includes(Number(f.escolhas?.trilhaElite)) ? Number(f.escolhas.trilhaElite) : 0, versatilidade: TRILHA[f.escolhas?.versatilidade] ? f.escolhas.versatilidade : '', eleMeEnsina: TRILHA[f.escolhas?.eleMeEnsina]?.classe === 'ocultista' ? f.escolhas.eleMeEnsina : '', flashback: ORIGEM[f.escolhas?.flashback] ? f.escolhas.flashback : '', forcaSaber: PERICIA[f.escolhas?.forcaSaber] ? f.escolhas.forcaSaber : '', numeroSorte: txt(f.escolhas?.numeroSorte, 20), sangueFervente: f.escolhas?.sangueFervente === 'agi' ? 'agi' : 'for', perito: (Array.isArray(f.escolhas?.perito) ? f.escolhas.perito : []).filter(id => PERICIA[id] && id !== 'luta' && id !== 'pontaria').slice(0, 2), experimento: PERICIA[f.escolhas?.experimento] ? f.escolhas.experimento : '',
      treino: Object.fromEntries(Object.entries(TREINO_ESCOLHA).map(([k, x]) => [k, x.opcoes.includes(f.escolhas?.treino?.[k]) ? f.escolhas.treino[k] : ''])) },
    paranormais: lista(f.paranormais, 40).filter(p => PODER_PARANORMAL[p?.id]).map(p => ({ uid: txt(p.uid, 60) || uid(), id: p.id, trocaRitualUsada: !!p.trocaRitualUsada, transcenderUid: txt(p.transcenderUid, 60), circuloAprender: int(p.circuloAprender, 0, 3), escolha: txt(p.escolha, 40), afinidade: !!p.afinidade, fonte: ['transcender', 'origem', 'item', 'outro'].includes(p.fonte) ? p.fonte : 'outro' })),
    medos: lista(f.medos, 20).filter(x => x && Number.isInteger(x.n) && x.n >= 2 && x.n <= 20).map(x => ({ uid: txt(x.uid, 60) || uid(), n: x.n })),
    insanidades: lista(f.insanidades, 20).filter(x => x && Number.isInteger(x.n) && x.n >= 1 && x.n <= 20).map(x => ({ uid: txt(x.uid, 60) || uid(), n: x.n, missao: !!x.missao })),
    // Macros: sequências reutilizadas na aba Combate.
    macros: lista(f.macros, 30).map(m => ({ uid: txt(m?.uid, 60) || uid(), nome: txt(m?.nome, 60) || 'Macro', nota: txt(m?.nota, 300),
      noCombate: !!m?.noCombate, usaPd: !!m?.usaPd, pd: int(m?.pd, 0, 99, 1), // gastar PE/PD ao executar (o jogador marca e escolhe quanto)
      passos: lista(m?.passos, 8).map(p => ({ tipo: ['pericia', 'ataque', 'acerto', 'habilidade', 'formula', 'gasto'].includes(p?.tipo) ? p.tipo : 'formula', alvo: txt(p?.alvo, 90), formula: txt(p?.formula, 40), rotulo: txt(p?.rotulo, 40), valor: int(p?.valor, 0, 99, 1),
        pericia: PERICIAS.some(x => x.id === p?.pericia) ? p.pericia : '', alcanceAtaque: ['distancia', 'fogo'].includes(p?.alcanceAtaque) ? p.alcanceAtaque : 'corpo',
        atributoDano: p?.atributoDano === 'nenhum' || ATRIBUTOS.some(a => a.id === p?.atributoDano) ? p.atributoDano : '',
        modoArma: modoDeAtacar(p?.modoArma), danoArma: txt(p?.danoArma, 40).trim(), tipoDanoArma: txt(p?.tipoDanoArma, 20), tipoDano: txt(p?.tipoDano, 20),
        danosExtras: lista(p?.danosExtras, LIMITE_DANOS_EXTRAS_MACRO).map(e => ({
          formula: txt(e?.formula, 40).trim(), tipo: txt(e?.tipo, 20), multiplicaCritico: e?.multiplicaCritico === true,
        })),
        criticoProprio: !!p?.criticoProprio, margem: int(p?.margem, 2, 20, 20), mult: int(p?.mult, 2, 6, 2),
        // o que a macro soma só neste passo: modificações e maldições, poderes e habilidades, a divisão do Ataque Especial e, no que foi escrito à mão, os bônus que a ficha já dá
        mods: [...new Set(modsEquipamento(p?.mods))], ...comModsProprias(p), divisao: /^\d:\d$/.test(p?.divisao) ? p.divisao : '0:1', comFicha: p?.comFicha === true, cobrarRitual: p?.cobrarRitual === true, ajusteDados: int(p?.ajusteDados, -9, 9, 0), ajusteBonus: int(p?.ajusteBonus, -99, 99, 0),
        usos: lista(p?.usos, 20).map(u => ({ id: txt(u?.id, 90), nome: txt(u?.nome, 60) })).filter(u => u.id) })) })),
    rolagensSalvas: lista(f.rolagensSalvas, 40).filter(r => r && txt(r.formula, 40) && /d/i.test(r.formula) && FORMULA.test(txt(r.formula, 40))).map(r => ({ uid: txt(r.uid, 60) || uid(), nome: txt(r.nome, 60) || 'Rolagem', formula: txt(r.formula, 40).replace(/\s+/g, '') })),
    efeitos: lista(f.efeitos, 30).map(e => ({ uid: txt(e?.uid, 60) || uid(), nome: txt(e?.nome, 80) || 'Efeito', dura: ['cena', 'rodada', 'turno', 'proxima', 'interludio'].includes(e?.dura) ? e.dura : 'cena', nota: txt(e?.nota, 200), ef: limparEf(e?.ef), ...(TRILHA[e?.trilha] ? { trilha: e.trilha, ate: int(e.ate, 2, 13, 2), ...(e.so ? { so: true } : {}) } : {}), ...(e?.mec ? { mec: txt(e.mec, 60) } : {}), ...(e?.turnos ? { turnos: int(e.turnos, 1, 99) } : {}) })),
    ...(f.monstruoso ? { monstruoso: normalizarMonstro(f.monstruoso) } : {}),
    ...(f.painel ? { painel: normalizarPainel(f.painel) } : {}), // reservas, escolhas e usos do painel da trilha
    usosCena: Object.fromEntries(Object.entries(f.usosCena || {}).slice(0, 40).map(([k, v]) => [txt(k, 60), int(v, 0, 99, 0)])),
    gastoTurno: int(f.gastoTurno, 0, 999, 0),
    numTurno: int(f.numTurno, 0, 1e9, 0), numCena: int(f.numCena, 0, 1e9, 0),
    ...(lista(f.aliados, 12).length ? { aliados: lista(f.aliados, 12).filter(a => Object.hasOwn(ALIADO, a?.tipo)).map(a => ({ uid: txt(a.uid, 60) || uid(), tipo: a.tipo, nome: txt(a.nome, 80) || ALIADO[a.tipo].nome, ativo: a.ativo !== false, pericias: lista(a.pericias, 2).filter(p => PERICIA[p]), nota: txt(a.nota, 2000) })) } : {}),
    ...(lista(f.veiculos, 5).length ? { veiculos: lista(f.veiculos, 5).filter(v => v && typeof v === 'object').map(v => { const pvMax = int(v.pvMax, 1, 9999, 100); return { uid: txt(v.uid, 60) || uid(), nome: txt(v.nome, 80) || 'Veículo', categoria: int(v.categoria, 0, 4, 2), tamanho: txt(v.tamanho, 20) || 'Grande', defesa: int(v.defesa, 0, 99, 8), rd: int(v.rd, 0, 99, 5), pvMax, pv: int(v.pv, 0, pvMax, pvMax), seres: int(v.seres, 1, 99, 4), espacos: int(v.espacos, 0, 999, 20), espacosTotal: int(v.espacosTotal, 0, 9999, 100), limiteRegalias: int(v.limiteRegalias, 0, 20, 1), regalias: lista(v.regalias, 20).filter(r => Object.hasOwn(REGALIAS, r)), pericia: PERICIA[v.pericia] ? v.pericia : '', avarias: lista(v.avarias, 12).filter(n => Number.isInteger(n) && AVARIAS[n]), dados: int(v.dados, 0, 10, 5), manobra: int(v.manobra, 0, 99, 0), arsenal: int(v.arsenal, 0, 3, 0), dirijo: v.dirijo !== false, nota: txt(v.nota, 2000) }; }) } : {}),
    // registro de PE/PD gastos, com o nome da habilidade (Combate › Gastos de PE)
    gastosPE: lista(f.gastosPE, 300).filter(g => g && txt(g.nome, 60)).map(g => ({ nome: txt(g.nome, 60), custo: int(g.custo, 0, 999, 0), turno: int(g.turno, 0, 1e9, 0), cena: int(g.cena, 0, 1e9, 0) })),
    // regra opcional Reter Ritual (AS #01 p. 58): PE presos em rituais retidos
    rituaisRetidos: lista(f.rituaisRetidos, 20).filter(r => r && txt(r.nome, 80)).map(r => ({ uid: txt(r.uid, 60) || uid(), nome: txt(r.nome, 80), custo: int(r.custo, 0, 99, 0) })),
    // rituais sustentados: pago = o PE deste turno já foi gasto
    sustentados: lista(f.sustentados, 4).filter(r => r && txt(r.nome, 80)).map(r => ({ uid: txt(r.uid, 60) || uid(), nome: txt(r.nome, 80), pago: r.pago === true })),
    cargasAntecipacao: int(f.cargasAntecipacao, 0, 20, 0),
    mochilaUtilidades: txt(f.mochilaUtilidades, 60), // uid do item guardado na Mochila de Utilidades
    aumentos: lista(f.aumentos, 10).filter(a => ['agi', 'for', 'int', 'pre', 'vig'].includes(a)),
    grausAplicados: int(f.grausAplicados, 0, 10, 0),
    bonus: Object.fromEntries(['defesa', 'esquiva', 'pv', 'pe', 'san', 'pd', 'desl', 'carga', 'rd', 'resistencia', 'iniciativaDados', 'paranormais', 'rituais', 'dtRitual', 'pericias'].map(k => [k, int(f.bonus?.[k], -99, 999, 0)])),
    elementoAfinidade: txt(f.elementoAfinidade, 20),
    // Livro de Regras p. 124: em NEX 50% o personagem se CONECTA a um elemento; a AFINIDADE só se desenvolve no próximo Transcender.
    // Fichas antigas (sem o campo) que já tinham elemento continuam com afinidade.
    afinidadeAtiva: typeof f.afinidadeAtiva === 'boolean' ? f.afinidadeAtiva && !!txt(f.elementoAfinidade, 20) : !!txt(f.elementoAfinidade, 20),
    nexAlt: { pen25: ['diplomacia', 'enganacao', 'intimidacao'].includes(f.nexAlt?.pen25) ? f.nexAlt.pen25 : '', pen35: ['atletismo', 'fortitude', 'reflexos'].includes(f.nexAlt?.pen35) ? f.nexAlt.pen35 : '', atr35: ['agi', 'for', 'int', 'vig'].includes(f.nexAlt?.atr35) ? f.nexAlt.atr35 : '' },
    criadoEm: txt(f.criadoEm, 40) || new Date().toISOString(), atualizadoEm: txt(f.atualizadoEm, 40) || new Date().toISOString(),
  };
  marcarZerados(ficha);
  return ficha;
}
// Ao chegar a 0 PV: inconsciente e morrendo. Voltar a ter PV só acorda, continua morrendo (LR p. 88).
// Ao chegar a 0 de Sanidade: enlouquecendo; recuperar 1 ponto tira, e também acaba com os efeitos de medo sem prazo próprio (SaH p. 88).
export const DO_MEDO = 'Efeito de medo';
export function marcarZerados(f) {
  const r = f.recursos, tirar = l => { f.condicoes = f.condicoes.filter(c => !l.includes(c)); for (const c of l) { delete f.prazosCondicao[c]; delete f.origemCondicao[c]; } };
  const acordado = f.poderes.some(p => p.id === 'apego-angustiado') || temTrilha(f, 'tropa', 20), semPv = r.pv === 0, semSan = (usaPD(f) ? r.pd : r.san) === 0;
  if (semPv && !r.semPv) f.condicoes = [...new Set([...f.condicoes, 'morrendo', ...(acordado ? [] : ['inconsciente'])])];
  if (!semPv && r.semPv) tirar(['inconsciente']);
  if (semSan && !r.semSan && !usaPD(f)) f.condicoes = [...new Set([...f.condicoes, 'enlouquecendo'])];
  if (!semSan && r.semSan) { f.medos = []; tirar(['enlouquecendo', ...f.condicoes.filter(c => c !== 'morrendo' && !f.prazosCondicao[c] && f.origemCondicao[c]?.startsWith(DO_MEDO))]); }
  r.semPv = semPv; r.semSan = semSan;
}

// ---------- Ajudantes ----------
// Foto conforme o estado. Se a do estado mais grave não existe, vale a do seguinte; sem nenhuma, a normal.
export function fotoDoEstado(f, d) {
  const cond = id => f.condicoes.includes(id);
  const agora = { morrendo: f.morto || d.atual.pv <= 0 || cond('morrendo'), enlouquecendo: (!d.pd && d.atual.san <= 0) || cond('enlouquecendo'), machucado: d.machucado, perturbado: !d.pd && d.atual.san <= d.san / 2 };
  const id = ESTADOS_FOTO.find(([k]) => agora[k] && f.fotos[k])?.[0];
  return id ? f.fotos[id] : f.retrato;
}
export const temOpcional = (f, k) => (OPCIONAIS_LIVRES.includes(k) || f.modo === 'sah') && !!f.opcionais?.[k];
// Texto que vale no lugar do padrão quando a regra opcional está ligada: { nome da regra, página, texto } ou null
export function textoDaRegra(f, nome) {
  for (const [k, r] of Object.entries(TEXTOS_DA_REGRA)) {
    const vale = k === 'sobrevivente' ? ehSobrevivente(f) : k === 'determinacao' ? usaPD(f) : temOpcional(f, k);
    if (vale && Object.hasOwn(r.habilidades, nome)) return { regra: r.nome, pagina: r.pagina, texto: r.habilidades[nome] };
  }
  return null;
}
export const usaPD = f => temOpcional(f, 'determinacao') || temOpcional(f, 'patentes');
export const ehSobrevivente = f => f.classe === 'sobrevivente';
// NEX separado da experiência (só vale como EXPOSIÇÃO): regras NEX & Experiência, Patentes e o Sobrevivente
export const nexSeparado = f => f.classe !== 'mundano' && f.modo === 'sah' && (!!f.opcionais?.nivelExp || !!f.opcionais?.patentes || f.classe === 'sobrevivente');
// valor de NEX (exposição) da ficha
// Patente: o jogador pode escolher à mão (patenteManual 1–5) ou deixar pelos pontos de prestígio
export const patenteDaFicha = f => (f.patenteManual ? PATENTES[f.patenteManual - 1] : patenteDosPP(f.pp));
export const nexDaFicha = f => (nexSeparado(f) ? f.nexExposicao : f.nex);
export const FAIXAS_NEX = [25, 35, 50, 60, 75, 90]; // onde o Outro Lado chama (SaH pp. 98–102)
// Progressão de NEX do SaH vale com NEX separado e na trilha Monstruoso
// Agora é OPCIONAL: só vale com a caixinha "Progressão de NEX" ligada
export const usaProgressaoNex = f => f.modo === 'sah' && !!f.opcionais?.progressaoNex;
// O que a ficha usa do Sobrevivendo ao Horror. Enquanto houver algo, ela não volta para as Regras Padrão (a volta apagaria origem, trilha e regras).
export function usaSaH(f) {
  const doSaH = x => x?.fonte === 'SaH', equipamento = [...ARMAS, ...PROTECOES, ...ITENS_CATALOGO].filter(doSaH).map(x => x.nome);
  return [...new Set([
    ...[ORIGEM[f.origem], ORIGEM[f.escolhas.flashback], f.classe === 'sobrevivente' ? null : TRILHA[f.trilha], TRILHA[f.escolhas.versatilidade],
      ...f.paranormais.map(p => PODER_PARANORMAL[p.id]), ...f.rituais.map(r => RITUAIS.find(x => x.id === r.idCatalogo))].filter(doSaH),
    ...f.poderes.filter(p => !p.via || p.via === 'vivencia').map(p => PODER[p.id]).filter(p => p && (doSaH(p) || p.classe === 'geral' || VIRARAM_GERAIS.includes(p.id) && p.classe !== f.classe)),
    ...f.poderes.filter(p => p.via && p.via !== 'vivencia').map(p => PODER[p.id]).filter(doSaH),
    ...[...f.armas, ...f.protecoes, ...f.itens].filter(i => equipamento.includes(i.nome)),
    ...[...f.armas, ...f.protecoes].flatMap(i => (i.mods || []).map(id => MODIFICACAO[id])).filter(doSaH),
    ...f.projetosFabricacao,
    ...Object.entries(OPCIONAIS).filter(([k]) => !OPCIONAIS_LIVRES.includes(k) && f.opcionais[k]).map(([, o]) => ({ nome: `regra ${o.nome}` })),
  ].map(x => x.nome))];
}
export const poderesDisponiveis = f => PODERES.filter(p => p.fonte !== 'SaH' || f.modo === 'sah');

// nível de progressão: 1..20 (ou 1..5 para estágio/patente)
export function nivelProgressao(f) {
  if (f.classe === 'mundano') return 1;
  if (ehSobrevivente(f)) return f.estagio;
  if (temOpcional(f, 'patentes')) return patenteDaFicha(f).n;
  if (temOpcional(f, 'nivelExp')) return f.nivel;
  return nivelDoNex(f.nex);
}
// "nível equivalente" (1..20) para pré-requisitos e bônus "por 5% de NEX"
export function nivelEquivalente(f) {
  if (f.classe === 'mundano') return 0;
  if (ehSobrevivente(f)) return 0;
  if (temOpcional(f, 'patentes')) return patenteDaFicha(f).limitePd;
  if (temOpcional(f, 'nivelExp')) return f.nivel;
  return nivelDoNex(f.nex);
}
export function textoNivel(f) {
  if (f.classe === 'mundano') return 'NEX 0% · Mundano';
  if (ehSobrevivente(f)) return `Estágio ${f.estagio}${f.modo === 'sah' ? ` · NEX ${f.nexExposicao}%` : ''}`;
  if (temOpcional(f, 'patentes')) return `${patenteDaFicha(f).nome} · NEX ${f.nexExposicao}%`;
  if (temOpcional(f, 'nivelExp')) return `Nível ${f.nivel} · NEX ${f.nexExposicao}%`;
  return `NEX ${f.nex}%`;
}

// Efeitos de origem + trilha + poderes já obtidos
// Bônus iguais de itens amaldiçoados não se acumulam: vale o maior (LR p. 145). As penalidades de cada um continuam
function semAcumular(l) {
  const maior = new Map(), limpar = (o, caminho) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => {
    const onde = caminho + k; if (v && typeof v === 'object' && !Array.isArray(v)) return [[k, limpar(v, onde + '.')]];
    if (typeof v !== 'number' || v <= 0) return [[k, v]];
    const tem = maior.get(onde) || 0; maior.set(onde, Math.max(tem, v)); return v > tem ? [[k, v - tem]] : [];
  }));
  return l.map(e => limpar(e, ''));
}
function efeitosAtivos(f, passivosItens) {
  const efs = [], vale = ef => ef && (!ef.comLeve || f.protecoes.some(p => p.vestida && p.peso === 'leve')) && (!ef.seOrigem || (ef.seOrigem === f.origem && origemAtiva(f)));
  const o = ORIGEM[f.origem];
  if (o?.ef && origemAtiva(f)) efs.push({ fonte: o.poder, ...o.ef });
  const t = TRILHA[f.trilha];
  if (t) for (const h of t.habilidades) if (vale(h.ef) && trilhaLiberada(f, h.nivel)) efs.push({ fonte: h.nome, ...h.ef });
  for (const p of f.poderes) { const d = PODER[p.id]; if (vale(d?.ef)) efs.push({ fonte: d.nome, ...d.ef, escolha: p.escolha }); }
  const tv = TRILHA[f.escolhas?.versatilidade]; if (vale(tv?.habilidades[0]?.ef)) efs.push({ fonte: tv.habilidades[0].nome + ' (Versatilidade)', ...tv.habilidades[0].ef });
  for (const e of trilhasEmprestadas(f)) if (e.de !== 'Versatilidade') for (const h of TRILHA[e.id].habilidades) if ((e.so ? h.nivel === e.ate : h.nivel <= e.ate) && vale(h.ef)) efs.push({ fonte: `${h.nome} (${e.de})`, ...h.ef });
  const fb = ORIGEM[f.escolhas?.flashback]; if (fb?.ef && f.poderes.some(p => p.id === 'flashback')) efs.push({ fonte: fb.poder + ' (Flashback)', ...fb.ef });
  const poderesParanormais = [...f.paranormais];
  // SaH p. 98: com NEX separado, o poder paranormal cresce com o NEX (exposição), e não com o nível
  const cincos = NEX.filter(x => x <= f.nexExposicao).length;
  const porNex = ef => (nexSeparado(f) && (ef.pvPorNivel || ef.pePorNivel)
    ? { ...ef, pvPorNivel: 0, pePorNivel: 0, pv: (ef.pv || 0) + (ef.pvPorNivel || 0) * cincos, pe: (ef.pe || 0) + (ef.pePorNivel || 0) * cincos } : ef);
  for (const item of f.itens) {
    if (item.nome === 'Dedo Decepado' && item.qtd && item.ativo && item.diasVestido >= 7
      && item.poderDedo && !poderesParanormais.some(p => p.id === item.poderDedo)) poderesParanormais.push({ id: item.poderDedo });
  }
  for (const p of poderesParanormais) { const d = PODER_PARANORMAL[p.id]; if (!d) continue; if (p.afinidade) { if (d.efAfinidade) efs.push({ fonte: d.nome + ' (afinidade)', ...porNex(d.efAfinidade) }); } else if (d.ef) efs.push({ fonte: d.nome, ...porNex(d.ef) }); }
  return efs.concat(passivosItens);
}
// Efeitos de itens comuns EQUIPADOS (campo "ativo"): os fixos da tabela PASSIVOS_ITENS (catalogo.js, cada nome
// conta uma vez) e os que o jogador escolheu no próprio item (perícia, atributo, Defesa… para somar ou diminuir).
export const TIPOS_EFEITO_ITEM = ['pericia', 'atributo', 'defesa', 'desl', 'rd', 'carga', 'pv', 'pe', 'resistencia'];
export function passivosComuns(f) {
  const out = [], vistos = new Set();
  for (const it of f.itens || []) {
    if (!(it.qtd > 0) || AMALDICOADOS[it.nome]) continue;
    // maldições de acessório aplicadas no item (Amaldiçoar): valem com o acessório equipado
    if (it.escrito || it.ativo) for (const [k, n] of (it.maldicoes || []).entries()) {
      const passivo = passivoAmaldicoado(it, n, it.elementosMaldicoes?.[k]);
      if (passivo) out.push({ fonte: `${it.nome} (${nomeMaldicao(n)})`, ...passivo, amaldicoado: true });
    }
    if (!it.ativo) continue;
    const def = PASSIVOS_ITENS[it.nome];
    if (def && !vistos.has(it.nome)) {
      vistos.add(it.nome);
      const { acessorio, exige, ...ef } = def;
      if (!exige || f.pericias?.[exige] >= 1 || f.poderes?.some(p => PODER[p.id]?.ef?.treinaOuMais === exige)) out.push({ fonte: it.nome, ...ef, ...(acessorio ? { acessorioItem: acessorio } : {}) });
    }
    if (it.efeitos?.length) {
      const ef = { fonte: it.nome, pericia: {}, atr: {} };
      for (const e of it.efeitos) {
        if (e.tipo === 'pericia') ef.pericia[e.alvo] = (ef.pericia[e.alvo] || 0) + e.valor;
        else if (e.tipo === 'atributo') ef.atr[e.alvo] = (ef.atr[e.alvo] || 0) + e.valor;
        else ef[e.tipo] = (ef[e.tipo] || 0) + e.valor;
      }
      out.push(ef);
    }
  }
  return out;
}
// ---------- Aliados e drones ----------
// Bônus e habilidades do drone pelo tipo e pelas modificações (AS #09 pp. 45–47)
export function doDrone(it) {
  const mods = it.mods || [], partes = [], habilidades = [], ef = { treina: {} };
  for (const [id, pericia] of [[it.tipoDrone, it.pericia], ...mods.map(m => [MOD_ITEM[m]?.versatil, it.periciaExtra])]) {
    const t = DRONES[id]; if (!t || partes.some(p => p.id === id)) continue;
    const forte = id === it.tipoDrone && mods.includes(t.forte), g = forte ? 2 : 1;
    const pericias = t.escolhe ? [pericia].filter(Boolean) : [...t.pericias, ...(forte ? t.tambem || [] : [])];
    for (const p of pericias) ef.treina[p] = { g: Math.max(g, ef.treina[p]?.g || 0), dado: 1 };
    if (t.defesa) ef.defesa = forte ? 10 : t.defesa;
    const nomes = pericias.map(p => PERICIA[p].nome).join(' e ');
    partes.push({ id, texto: t.defesa ? `+${ef.defesa} na Defesa` : t.escolhe && !nomes ? 'escolha a perícia do Utilitário' : !nomes ? (forte && t.bonusForte) || t.bonus : `${forte ? 'veterano' : 'treinado'} em ${nomes} (se já for, +1d20)${t.bonus.includes(';') ? t.bonus.slice(t.bonus.indexOf(';')) : ''}` });
    habilidades.push(...(forte ? t.melhor : [t.habilidade]));
  }
  return { bonus: partes.map(p => p.texto).join('; '), ef, habilidades };
}
// Números do drone na regra opcional Drones Complexos (AS #09 pp. 49–50); a trilha Piloto de Drone tem teto
export function numerosDrone(it) {
  const base = categoriaEquipamento(it) >= 4 ? [9, 12, 20, 15, 80] : [6, 9, 15, 10, 50];
  for (const m of it.mods || []) { const c = MOD_ITEM[m]?.complexo; if (c) { base[0] += c[0]; base[1] += c[0]; base[2] += c[1]; base[3] += c[2]; base[4] += c[3]; } }
  const [chao, voo, defesa, rd, pvMax] = it.deTrilha ? base.map((v, k) => Math.min(v, [15, 18, 40, 20, 200][k])) : base;
  return { chao, voo, defesa, rd, pvMax, pv: Math.max(0, pvMax - (it.danoDrone || 0)) };
}
// Todos os aliados da ficha, na ordem em que ajudam: pessoas e animais, depois drones e o cão adestrado (que são itens)
export function aliadosDaFicha(f) {
  const gente = (f.aliados || []).map(a => { const t = ALIADO[a.tipo], ef = { ...t.ef }, c = t.escolhe;
    if (c && a.pericias.length) ef[c.como === 'dados' ? 'dados' : 'treina'] = Object.fromEntries(a.pericias.map(p => [p, c.como === 'dados' ? 1 : { g: 1 }]));
    return { ...t, ef, uid: a.uid, nome: a.nome, tipoNome: t.nome, ativo: a.ativo, pericias: a.pericias, aliado: a }; });
  const deItens = f.itens.filter(i => i.qtd > 0 && (i.nome === NOME_DRONE && i.tipoDrone || ALIADO_ITEM[i.nome])).map(i => ({ ...(ALIADO_ITEM[i.nome] || { ...doDrone(i), fonte: 'AS09', pagina: 45 }), uid: i.uid, item: i,
    nome: i.tipoDrone ? `Drone ${DRONES[i.tipoDrone].nome}` : i.nome, ativo: i.ativo && !(temOpcional(f, 'dronesComplexos') && i.tipoDrone && !numerosDrone(i).pv) }));
  const todos = [...gente, ...deItens], limite = temOpcional(f, 'limiteAliados') ? limiteDeAliados(f) : Infinity;
  let n = 0;
  return todos.map(a => ({ ...a, ajuda: a.ativo && ++n <= limite, excede: a.ativo && n > limite }));
}
// Modificações que o drone da trilha Piloto de Drone aceita sem subir de categoria
export const vagasDroneTrilha = f => f.trilha === 'piloto-drone' ? [[20, 7], [13, 4], [8, 2]].find(([n]) => trilhaLiberada(f, n))?.[1] || 0 : 0;
// O livro repete NEX 80% nas duas últimas faixas (AS #09 p. 48): aqui 80% já dá três
export const limiteDeAliados = f => { const n = nivelEquivalente(f); return n <= 4 ? 1 : n < 16 ? 2 : 3; };
// Um efeito só, já sem somar bônus iguais de aliados diferentes
function efeitoDosAliados(f) {
  const l = aliadosDaFicha(f).filter(a => a.ajuda && a.ef), ef = { fonte: `Aliados: ${l.map(a => a.nome).join(', ')}`, treina: {}, dados: {}, pericia: {}, rdElemento: {}, danoAliado: [], danoCorpoAliado: [] };
  if (!l.length) return [];
  const maior = (o, k, v) => { o[k] = Math.max(o[k] || 0, v); };
  for (const { ef: e, nome } of l) for (const [k, v] of Object.entries(e)) {
    if (k === 'treina') for (const [p, t] of Object.entries(v)) { const x = ef.treina[p] ||= {}; for (const c of ['g', 'dado', 'mais']) maior(x, c, t[c] || 0); }
    else if (['dados', 'pericia', 'rdElemento'].includes(k)) for (const [p, n] of Object.entries(v)) maior(ef[k], p, n);
    else if (k === 'danoDados') ef.danoAliado.push(...v.map(x => ({ nome: `Aliado: ${nome}`, f: x })));
    else if (k === 'danoCorpo') ef.danoCorpoAliado.push(...v.map(x => ({ nome: `Aliado: ${nome}`, f: x })));
    else { if (k === 'dadoCorpo') ef.quemDado = nome; maior(ef, k, v); }
  }
  return [ef];
}
// a habilidade de trilha "nivel" (2, 8, 13, 20 — ou 2/4 do Sobrevivente) já foi alcançada?
export const niveisTrilha = f => (ehSobrevivente(f) ? [2, 4] : [2, 8, 13, 20]);
// trilha homebrew: sempre 4 habilidades (NEX 10, 40, 65 e 99%); vazia = não tem
function trilhaPropria(t) {
  if (!t || typeof t !== 'object' || !txt(t.nome, 60).trim()) return null;
  return { ...doLivroHb(t), uid: 'trilha', nome: txt(t.nome, 60), resumo: txt(t.resumo, 6000), classe: CLASSES[t.classe] ? t.classe : '', habilidades: [0, 1, 2, 3].map(i => { const h = t.habilidades?.[i]; return { uid: `trilha-${i + 1}`, nome: txt(h?.nome, 80), resumo: txt(h?.resumo, 6000), ...comMecanica(h) }; }) };
}
export const trilhaDaFicha = f => (f.trilha === 'propria' && f.trilhaPropria ? { id: 'propria', nome: f.trilhaPropria.nome, aviso: f.trilhaPropria.resumo, habilidades: niveisTrilha(f).map((nivel, i) => ({ ...f.trilhaPropria.habilidades[i], nivel })).filter(h => h.nome) } : TRILHA[f.trilha]);
export function trilhaLiberada(f, nivelHab) {
  if (ehSobrevivente(f)) return f.estagio >= nivelHab;
  if (temOpcional(f, 'patentes')) { const p = patenteDaFicha(f).n; return (nivelHab === 2 && p >= 3) || (nivelHab === 8 && p >= 4) || (nivelHab >= 13 && p >= 5 && (!f.escolhas?.trilhaElite || f.escolhas.trilhaElite === nivelHab)); }
  return nivelProgressao(f) >= nivelHab;
}

// Habilidades de outra trilha: Versatilidade, Ele Me Ensina, Multifacetado e Reprogramação Mental. ate = nível da última habilidade recebida
export const trilhasEmprestadas = f => [{ id: nivelProgressao(f) >= 10 && f.escolhas?.versatilidade, ate: 2, de: 'Versatilidade' }, { id: f.trilha === 'possuido' && trilhaLiberada(f, 13) && f.escolhas?.eleMeEnsina, ate: 2, de: 'Ele Me Ensina' },
  ...(f.efeitos || []).filter(e => e.trilha).map(e => ({ id: e.trilha, ate: e.ate, so: e.so, de: e.nome.split(':')[0], uid: e.uid }))].filter(e => TRILHA[e.id]);
export const temTrilha = (f, id, nivel) => (f.trilha === id && trilhaLiberada(f, nivel)) || trilhasEmprestadas(f).some(e => e.id === id && (e.so ? nivel === e.ate : nivel <= e.ate));

// ---------- Rolar: quantos dados e qual bônus num teste ----------
// Rola tantos d20 quanto o atributo e fica com o MELHOR. Atributo 0: 2d20 e fica com o PIOR.
// Penalidade que deixaria menos de 1 dado: rola o que rolaria se ela fosse bônus e fica com o PIOR (LR p. 11).
export function dadosDoTeste(base, extra = 0) {
  const n = base + extra;
  return { ...(n >= 1 ? { qtd: n, pior: false } : { qtd: extra < 0 && base >= 1 ? base - extra : 2 - n, pior: true }), base, extra };
}
// d20 a mais ou a menos por cima de um teste já montado (próxima rolagem, poderes, rituais). Sem "base", ele veio pronto (ameaça)
export const somarDados = (t, mais) => (!mais ? t : t.base == null ? dadosDoTeste(t.pior ? 2 - t.qtd : t.qtd, mais) : dadosDoTeste(t.base, t.extra + mais));

// 8: condições com o mesmo efeito não se acumulam: em cada teste vale só a que mais tira dados (LR p. 313).
// pericia: vazia num teste só de atributo · ataque: 'corpo' ou 'longe' num ataque · ofuscadoNex: a alteração de Conhecimento, que também é uma condição
function piorCondicao({ condicoesEfetivas: condicoes, ofuscadoNex: x }, atr, pericia = '', ataque = '') {
  let pior = { nome: '', v: 0 };
  const efeitos = [...condicoes].filter(c => EFEITO_CONDICAO[c]).map(c => [CONDICOES.find(y => y.id === c)?.nome || c, EFEITO_CONDICAO[c]]);
  if (x) efeitos.push(['Terceiro Olho (NEX)', { ataque: x, luta: x, pontaria: x, percepcao: x }]);
  for (const [nome, e] of efeitos) {
    const v = (e.todos || 0) + (e[atr] || 0) + (pericia && e.pericias || 0) + Math.min(e[pericia] || 0, ataque && e.ataque || 0, ataque === 'corpo' && e.corpo || 0);
    if (v < pior.v) pior = { nome, v };
  }
  return pior;
}

// ---------- Quantas perícias a regra dá (LR p. 24, 49; classes p. 35, 39, 43; SaH p. 31, 111-113) ----------
// Treinadas: 2 da origem + as da classe + Intelecto. Aumentos de grau: 2, 3 ou 5 + Int em NEX 35% e de novo em 70%.
// Treinamento em Perícia dá 2 passos, que servem para treinar ou para subir grau.
// O que um poder treina sozinho não conta. Se a ficha passou da conta e tem uma perícia que um poder treina, o treino dela é o do poder (sem o +2).
export function contaPericias(f, { int: intelecto, porGrau, slotsGrau, efs }) {
  const cls = classeDaFicha(f), faixa = faixaEtaria(f), nome = id => PERICIA[id].nome;
  const origem = f.origem === 'propria' ? { ...f.origemPropria, pericias: f.origemPropria.pericias?.length ? f.origemPropria.pericias : faixa?.origem ? [] : ['*', '*'] } : ORIGEM[f.origem];
  const daOrigem = (origem?.pericias || []).filter((_, i) => !faixa?.origem || f.beneficiosOrigem.includes(String(i)));
  const esperto = f.trilha === 'esperto' && trilhaLiberada(f, 2) ? 1 : 0, treinamentos = f.poderes.filter(p => p.id === 'treinamento-em-pericia').length;
  const direito = Math.max(0, daOrigem.length + cls.pericias.fixas.length + cls.pericias.livres + intelecto + esperto + Math.min(0, f.bonus.pericias)), direitoGrau = slotsGrau * porGrau;
  const livres = 2 * treinamentos + Math.max(0, f.bonus.pericias);
  const graus = Object.values(f.pericias).filter(g => g >= 1);
  let treinadas = graus.length, subidas = graus.reduce((s, g) => s + g - 1, 0);
  const sobra = () => Math.max(0, treinadas - direito) + Math.max(0, subidas - direitoGrau) - livres;
  const doPoder = new Set();
  for (const { treinaOuMais: id } of efs) if (id && f.pericias[id] && !doPoder.has(id) && treinadas > direito && sobra() > 0) { doPoder.add(id); treinadas--; }
  const fe = efs.find(e => e.veteranoOuDado)?.veteranoOuDado, veteranoDoPoder = f.pericias[fe] >= 2 && subidas > direitoGrau && sobra() > 0;
  if (veteranoDoPoder) subidas--;
  const maxTreinadas = direito + livres, maxSubidas = direitoGrau + Math.max(0, livres - Math.max(0, treinadas - direito));
  const faltam = Math.max(0, direito - treinadas) + Math.max(0, livres - Math.max(0, treinadas - direito) - Math.max(0, subidas - direitoGrau));
  const avisos = [];
  if (treinadas > maxTreinadas) avisos.push(`Perícias treinadas: ${treinadas} de ${maxTreinadas} permitidas (${treinadas - maxTreinadas} a mais).`);
  if (subidas > maxSubidas) avisos.push(`Graus de perícia: ${subidas} aumento(s) de ${maxSubidas} permitido(s). Veterano gasta 1 aumento, expert gasta 2.`);
  if (faltam) avisos.push(`Perícias: ${faltam === 1 ? 'falta 1' : `faltam ${faltam}`} para treinar (${treinadas} de ${maxTreinadas}).`);
  const obrigatorias = [];
  for (const g of cls.pericias.fixas) if (!g.some(p => f.pericias[p])) { obrigatorias.push(...g); avisos.push(`A classe "${cls.nome}" treina ${g.map(nome).join(' ou ')}, que não está treinada.`); }
  for (const p of daOrigem) if (p !== '*' && !f.pericias[p]) { obrigatorias.push(p); avisos.push(`A origem "${origem.nome}" treina ${nome(p)}, que não está treinada.`); }
  const linhas = [
    ['Origem', daOrigem.length, daOrigem.map(p => (p === '*' ? 'à escolha' : nome(p))).join(' e ') || (origem ? 'nenhuma nesta idade' : 'escolha a origem')],
    [`Classe: ${cls.nome}`, cls.pericias.fixas.length + cls.pericias.livres, [...cls.pericias.fixas.map(g => g.map(nome).join(' ou ')), `${cls.pericias.livres} à escolha`].join(' + ')],
    ['Intelecto', intelecto, 'uma por ponto; bônus de item não conta'],
    ...(esperto ? [['Esperto', 1, 'trilha de sobrevivente']] : []),
    ...(treinamentos ? [['Treinamento em Perícia', 2 * treinamentos, 'treina ou sobe o grau']] : []),
  ];
  return { linhas, treinadas, maxTreinadas, subidas, maxSubidas, direitoGrau, faltam, soGrau: treinadas >= direito, doPoder, veteranoDoPoder, obrigatorias, avisos,
    porPoder: [...new Set(efs.filter(e => e.treinaOuMais && (!f.pericias[e.treinaOuMais] || doPoder.has(e.treinaOuMais))).map(e => `${nome(e.treinaOuMais)} (${e.fonte})`))] };
}

// ---------- Jeitos de atacar com a arma ----------
export const propsDaArma = a => a.props || Object.keys(PROPRIEDADES_ARMA).filter(k => PROPRIEDADES_ARMA[k].armas.includes(a.nome));
const dadoMaior = dano => dano.replace(/d(\d+)/, (t, n) => `d${[4, 6, 8, 10, 12].find(x => x > n) || n}`);
// O ataque comum e os que as propriedades e modificações da arma abrem. A escolha do jogador fica em arma.modo: "jeito:atributo"
function jeitosDaArma(f, a, props) {
  const mods = a.mods || [], semAlcance = !a.alcance || a.alcance === '—', empuxo = mods.includes('mal-empuxo'), abre = { rajada: mods.includes('ferrolho'), arremesso: empuxo };
  const outros = Object.entries(PROPRIEDADES_ARMA).filter(([k, p]) => p.jeito && p.para.includes(a.uso) && (props.includes(k) || abre[k])).map(([id, p]) => ({ id, ...p.jeito }));
  for (const j of outros) {
    if (j.id === 'rajada') { if (mods.includes('compensador')) j.dados = 0; if (temOpcional(f, 'municao')) j.mais = 2; }
    if (j.id === 'arremesso') { if (semAlcance) j.alcance = 'Curto'; if (empuxo) j.mais = 1; else if (semAlcance) j.dados = -1; }
    j.efeito = [j.dados && '−1d20', j.mais && `+${j.mais} dado${j.mais > 1 ? 's' : ''}`, j.passo && dadoMaior(a.dano)].filter(Boolean).join(', ');
  }
  return [{ id: '', nome: outros.find(j => j.antes)?.antes || { corpo: 'Corpo a corpo', arremesso: 'Arremesso' }[a.uso] || 'Tiro' }, ...outros];
}

const deElemento = e => (e ? ` (${e[0].toUpperCase()}${e.slice(1)})` : '');

// ---------- DERIVAR ----------
export function derivar(f, { armaUid, modoArma, periciaAtaque, atributoDano, ritualExtra, semMachucado } = {}) {
  const cls = classeDaFicha(f);
  const faixa = faixaEtaria(f);
  const crianca = faixa?.id === 'crianca', pequeno = crianca || temPeso(f, 'recurvado');
  const efeitosCondicao = condicoesEfetivas(f.condicoes); for (const e of f.efeitos) for (const c of e.ef.imune || []) efeitosCondicao.delete(c);
  const at = { ...f.atributos };
  // homebrew "só machucado": a metade é medida sem ele, para o próprio bônus não ligar e desligar a si mesmo
  const mental = usaPD(f) ? 'pd' : 'san', olha = q => !semMachucado && f.recursos[q === 'machucado' ? 'pv' : mental] != null && temQuando(f, q), pelaMetade = { machucado: olha('machucado'), perturbado: olha('perturbado') };
  if (pelaMetade.machucado || pelaMetade.perturbado) {
    const cheio = derivar(f, { semMachucado: true });
    pelaMetade.machucado &&= f.recursos.pv <= cheio.pv / 2; pelaMetade.perturbado &&= f.recursos[mental] <= (mental === 'pd' ? cheio.pdMax : cheio.san) / 2;
  }
  const [aliados = {}] = efeitoDosAliados(f);
  const doOutroLado = [...passivosDeItens(f).map(e => ({ ...e, amaldicoado: true })), ...passivosComuns(f)];
  const passivosItens = [...semAcumular(doOutroLado.filter(e => e.amaldicoado)), ...doOutroLado.filter(e => !e.amaldicoado), ...passivosMecanica(f, pelaMetade), ...(aliados.fonte ? [aliados] : [])];
  for (const e of passivosItens) for (const [k, v] of Object.entries(e.atr || {})) if (k in at) at[k] += v;
  // Monstruoso: primeiro os atributos, depois os efeitos que dependem deles
  const elTrilha = f.escolhas.elementoTrilha || (QUATRO_ELEMENTOS.includes(f.elementoAfinidade) ? f.elementoAfinidade : ''), monstro = monstroDaFicha(f, x => trilhaLiberada(f, x), elTrilha);
  if (monstro) { for (const [k, v] of Object.entries(monstro.atr)) at[k] = Math.max(0, at[k] + v); passivosItens.push(...efeitosDoMonstro(monstro, at)); if (monstro.somaNoTeste) monstro.bonusAtributo[monstro.somaNoTeste] = at[monstro.somaNoTeste]; }
  const forcaSaber = f.trilha === 'bibliotecario' && trilhaLiberada(f, 20);
  if (forcaSaber) at.int += 1;
  const n = nivelProgressao(f);
  const neq = nivelEquivalente(f);
  const efs = efeitosAtivos(f, passivosItens);
  const soma = k => efs.reduce((s, e) => s + (Number(e[k]) || 0), 0);
  const tem = k => efs.some(e => e[k]);
  const avisos = [];
  const pd = usaPD(f), patentes = temOpcional(f, 'patentes') && f.classe !== 'mundano', complexa = temOpcional(f, 'conjuracaoComplexa');
  const semTranscender = temOpcional(f, 'naoTranscender') && !tem('possuido');
  if (temOpcional(f, 'naoTranscender') && !semTranscender) avisos.push('"Não transcender" não vale para o Possuído: a trilha troca os poderes de ocultista por Transcender.');
  const transcenderCustaSan = !pd && (!!f.opcionais?.transcenderSan || !(nexSeparado(f) || ehSobrevivente(f)));
  const racional = tem('racional');
  // Pontos sacrificados em Ser Testado não mudam PV nem PE (AS07 p. 81)
  const atMax = monstro?.sacrificio ? { ...at, ...Object.fromEntries(Object.entries(SACRIFICIO).filter(([el]) => el === monstro.el).map(([, [a]]) => [a, at[a] + monstro.sacrificio])) } : at;
  const atrPadrao = racional ? atMax.int : at.pre - soma('semPE'), atrPE = !monstro?.atrPE ? atrPadrao : monstro.peOpcional ? Math.max(atrPadrao, atMax[monstro.atrPE]) : atMax[monstro.atrPE];

  // --- PV ---
  let pv;
  if (ehSobrevivente(f)) {
    pv = cls.pv[0] + atMax.vig + (f.estagio - 1) * cls.pv[1];
    if (TRILHA[f.trilha]?.id === 'durao' && f.estagio >= 2) pv += 4 + (f.estagio >= 3 ? 2 : 0);
  } else if (patentes) pv = cls.patente.pv[0] + atMax.vig + (n - 1) * (cls.patente.pv[1] + atMax.vig);
  else pv = cls.pv[0] + atMax.vig + (n - 1) * (cls.pv[1] + atMax.vig);
  if (temPeso(f, 'fragil')) pv -= 2 * Math.max(1, neq);
  pv += soma('pvPorNivel') * neq + soma('pv') + f.bonus.pv;
  if (temOpcional(f, 'ferimentos')) pv -= f.ferimentos.filter(a => a === 'vig').length * Math.max(1, neq);

  // --- PE / SAN / PD ---
  let pe = 0, san = 0, pdMax = 0;
  const pePorEfeitos = (faixa?.id === 'adolescente' ? 5 : 0) - (temPeso(f, 'melancolico') ? Math.max(1, neq) : 0) + (forcaSaber ? at.int : 0) + soma('pe') + soma('pePorNivel') * Math.max(1, neq) + soma('pePor2Niveis') * Math.floor(neq / 2) + (tem('peDedicacao') ? 1 + Math.floor((neq - 1) / 2) : 0);
  if (pd) {
    if (ehSobrevivente(f)) pdMax = cls.pd[0] + atrPE + (f.estagio - 1) * cls.pd[1];
    else if (patentes) pdMax = cls.patente.pd[0] + atrPE + (n - 1) * (cls.patente.pd[1] + atrPE);
    else pdMax = cls.pd[0] + atrPE + (n - 1) * (cls.pd[1] + atrPE);
    pdMax += -f.penalidadeSanPermanente + pePorEfeitos + soma('san') + f.bonus.pd + f.bonus.pe;
  } else {
    if (ehSobrevivente(f)) { pe = cls.pe[0] + atrPE + (f.estagio - 1) * cls.pe[1]; san = cls.san[0] + (f.estagio - 1) * cls.san[1] - (transcenderCustaSan ? f.poderes.filter(p => p.id === 'transcender').length * cls.san[1] : 0); }
    else {
      pe = cls.pe[0] + atrPE + (n - 1) * (cls.pe[1] + atrPE);
      const transcender = f.poderes.filter(p => p.id === 'transcender').length;
      san = cls.san[0] + (n - 1) * cls.san[1] - (transcenderCustaSan ? transcender * cls.san[1] : 0);
    }
    if (tem('sanMetade')) san = Math.floor(san / 2);
    san += soma('sanPorNivel') * neq + soma('san') + f.bonus.san - f.penalidadeSanPermanente;
    pe += pePorEfeitos + f.bonus.pe;
  }

  const sanPresa = f.painel?.sanPresa || 0; if (pd) pdMax -= sanPresa; else san -= sanPresa; // Multifacetado: só volta no fim da missão
  const peRetido = (f.rituaisRetidos || []).reduce((s, r) => s + r.custo, 0); // Reter Ritual: os PE retidos saem do máximo
  if (pd) pdMax -= peRetido; else pe -= peRetido;
  pv = Math.max(0, pv); pe = Math.max(0, pe); san = Math.max(0, san); pdMax = Math.max(0, pdMax);

  // Só machucado: Inquebrável (LR p. 27) e Sangue Prazeroso (AS01 p. 47)
  if (f.recursos.pv != null && f.recursos.pv <= pv / 2) {
    if (temTrilha(f, 'tropa', 20)) efs.push({ fonte: 'Inquebrável', defesa: 5, rd: 5 });
    if (f.paranormais.some(p => p.id === 'sangue-prazeroso')) efs.push({ fonte: 'Sangue Prazeroso', rd: 5 });
  }

  // --- Progressão de NEX (SaH): alterações por exposição ---
  const nexAtual = nexDaFicha(f);
  const alteracoesNex = [];
  const dadosNex = {}, bonusNex = {};
  if (usaProgressaoNex(f)) {
    for (const g of ALTERACOES_GERAIS) alteracoesNex.push({ ...g, atingida: nexAtual >= g.nex });
    if (nexAtual >= 25) { if (f.nexAlt.pen25) bonusNex[f.nexAlt.pen25] = (bonusNex[f.nexAlt.pen25] || 0) - 5; else avisos.push('NEX 25%: escolha a perícia com −5 (aba Habilidades).'); }
    if (nexAtual >= 35) {
      if (f.nexAlt.pen35) bonusNex[f.nexAlt.pen35] = (bonusNex[f.nexAlt.pen35] || 0) - 5; else avisos.push('NEX 35%: escolha a perícia com −5 (aba Habilidades).');
      if (f.nexAlt.atr35) { if (pd) pdMax += atMax[f.nexAlt.atr35]; else pe += atMax[f.nexAlt.atr35]; } else avisos.push('NEX 35%: escolha o atributo somado nos PE (aba Habilidades).');
    }
    const el = ALTERACOES_ELEMENTO[f.elementoAfinidade];
    if (nexAtual >= 50 && !el && !semTranscender) avisos.push('NEX 50%: escolha a afinidade elemental (aba Notas).');
    if (el && nexAtual >= 60 && !f.afinidadeAtiva && !semTranscender) avisos.push('Alterações do elemento: só valem com a afinidade, que vem ao transcender depois de NEX 50%. Se isso já aconteceu, marque "Afinidade desenvolvida" em Regras.');
    if (el) for (const a of el) {
      const atingida = nexAtual >= a.nex && f.afinidadeAtiva; // são da afinidade, que só vem ao transcender depois de NEX 50% (SaH p. 99)
      alteracoesNex.push({ ...a, nome: `${f.elementoAfinidade[0].toUpperCase() + f.elementoAfinidade.slice(1)} ${a.nex}%`, atingida });
      if (atingida && a.ef) for (const [k, v] of Object.entries(a.ef)) dadosNex[k] = (dadosNex[k] || 0) + v;
    }
  }

  const ritNex = alteracoesNex.filter(a => a.atingida && a.ritual);
  // Conhecimento 60% e 75%: ofuscado permanente (a condição marcada à mão não soma de novo)
  const ofuscadoNex = !efeitosCondicao.has('cego') && ritNex.some(a => a.ritual === 'terceiro-olho') ? (nexAtual >= 75 ? -2 : -1) : 0;
  const condicoes = { condicoesEfetivas: efeitosCondicao, ofuscadoNex };

  // --- limite de PE por turno ---
  let limitePE = ehSobrevivente(f) ? 1 : patentes ? patenteDaFicha(f).limitePd : n;
  limitePE = Math.max(1, limitePE + soma('limitePE'));
  const limiteRitual = limitePE + soma('limiteAcao') + (temTrilha(f, 'intuitivo', 8) ? at.pre : 0);

  // --- d20 a mais ou a menos em cada atributo, com nome. Estes se acumulam; as condições ficam à parte (piorCondicao) ---
  const fontesDados = { agi: [], for: [], int: [], pre: [], vig: [] };
  if (temOpcional(f, 'ferimentos')) for (const a of f.ferimentos) fontesDados[a].push(['Ferimento debilitante', -1]);
  const defesaCondicao = Math.min(0, ...[...efeitosCondicao].map(c => EFEITO_CONDICAO[c]?.defesa || 0));

  // --- carga ---
  let cargaMax = at.for > 0 ? at.for * 5 : 2;
  if (tem('cargaInt')) cargaMax = Math.max(cargaMax, (at.for + at.int) * 5);
  if (tem('cargaIntExtra')) cargaMax += at.int;
  cargaMax += soma('carga') + f.bonus.carga;
  const espacoArmas = f.armas.reduce((s, a) => s + Math.max(0, a.espacos + modsDe(a).reduce((x, m) => x + (m.ef?.espacos || 0), 0)), 0);
  const espacoProt = f.protecoes.reduce((s, p) => s + Math.max(0, p.espacos + modsDe(p).reduce((x, m) => x + (m.ef?.espacos || 0), 0)), 0);
  const temMochilaUtil = f.poderes.some(p => p.id === 'mochila-de-utilidades');
  const itemMochila = temMochilaUtil ? f.itens.find(i => i.uid === f.mochilaUtilidades && i.qtd > 0) || null : null;
  if (temMochilaUtil && !itemMochila) avisos.push('Mochila de Utilidades: escolha o item guardado nela (aba Inventário).');
  const espacoUnidade = i => Math.max(0, i.espacos - Number((i.mods || []).includes('discreto')));
  const espacoItens = f.itens.reduce((s, i) => s + espacoUnidade(i) * Math.max(0, i.qtd), 0) - (itemMochila ? Math.min(1, espacoUnidade(itemMochila)) : 0);
  const cargaUsada = Math.round((espacoArmas + espacoProt + espacoItens) * 100) / 100;
  const sobrecarregado = cargaUsada > cargaMax;
  if (cargaUsada > cargaMax * 2) avisos.push('Carga acima do dobro do limite: não dá para carregar tudo isso.');

  // --- proficiências ---
  const prof = { ...(cls.prof || {}) };
  if (tem('profPesada')) prof.pesada = true;
  if (tem('profTaticas')) prof.taticas = true;
  if (tem('profPesadas')) prof.pesadas = true;
  if (f.poderes.some(p => p.id === 'armamento-pesado')) prof.pesadas = true;
  if (tem('profArsenal')) { prof[prof.taticas ? 'pesadas' : 'taticas'] = true; prof[prof.leve ? 'pesada' : 'leve'] = true; }
  

  // --- proteção / Defesa ---
  const vestidas = f.protecoes.filter(p => p.vestida);
  let defProt = 0, rd = soma('rd') + f.bonus.rd, penalCarga = 0;
  const modsP = p => modsDe(p).map(m => m.ef || {});
  for (const p of vestidas) {
    const mp = modsP(p);
    defProt += p.defesa + mp.reduce((x, e) => x + (e.defesa || 0), 0);
    const rdCinetica = p.mods.some(m => MODIFICACAO[m].rdCinetica) && (p.peso === 'pesada' ? 5 : 2);
    rd += Math.max(p.rd, rdCinetica || 0, ...mp.map(e => e.rdPara || 0)) + mp.reduce((x, e) => x + (e.rd || 0), 0);
    if (p.peso === 'pesada') { penalCarga += 5; if (tem('tanque')) { defProt += 2; rd += 2; } }
  }
  if (sobrecarregado) penalCarga += 5;
  // Sem proficiência com o que veste (LR p. 62). Escudo conta como proteção pesada
  const semProf = vestidas.filter(p => !prof.pesada && (p.peso === 'leve' ? !prof.leve : ['pesada', 'escudo'].includes(p.peso)) && !PROTECOES.some(x => x.dispensaProf && x.nome === p.nome));
  if (semProf.length) {
    for (const a of ['agi', 'for']) fontesDados[a].push(['Proteção sem proficiência', -2]);
    avisos.push(`${semProf.map(p => p.nome).join(' e ')}: você não tem proficiência. −2d20 nos testes de Força e Agilidade, ataques incluídos.`);
  }
  const temPoder = id => f.poderes.some(p => p.id === id);
  // efeitos ativos (ligados pelo jogador; somem no "Fim da cena")
  const valor = v => (typeof v === 'string' ? at[v] || 0 : v || 0);
  const ativo = { defesa: 0, resistencia: 0, rd: 0, rdMental: 0, desl: 0, todasPericias: 0, dadosTodas: 0, ataque: 0, ataqueDados: 0, dano: 0, margemTodas: 0, multTodas: 0, moshPit: 0, dtRitual: 0, limiteAcao: 0, pericia: {}, dadosPericia: {}, arma: false };
  for (const e of f.efeitos) for (const [k, v] of Object.entries(e.ef)) {
    if (k === 'pericia' || k === 'dadosPericia') for (const [p, x] of Object.entries(v)) ativo[k][p] = (ativo[k][p] || 0) + valor(x);
    else if (k === 'arma') ativo.arma = true; else if (!['assassinar', 'noAtaque', 'imune'].includes(k)) ativo[k] += valor(v);
  }
  for (const e of passivosItens) {
    for (const k of ['rdMental', 'dtRitual', 'ataque', 'ataqueDados', 'dano', 'todasPericias', 'dadosTodas']) if (e[k]) ativo[k] += e[k];
    for (const [p, x] of Object.entries(e.dadosPericia || {})) ativo.dadosPericia[p] = (ativo.dadosPericia[p] || 0) + x;
  }
  // Sangue Fervente: machucado dá +1 (ou +2 com afinidade) em Agilidade ou Força
  const sf = f.paranormais.find(p => p.id === 'sangue-fervente');
  const pvAtualPrevio = f.recursos.pv;
  const sangueFervente = sf && pvAtualPrevio != null && pvAtualPrevio <= pv / 2 ? (f.paranormais.some(p => p.id === 'sangue-fervente' && p.afinidade) ? 2 : 1) : 0;
  if (sangueFervente) { fontesDados[f.escolhas.sangueFervente].push(['Sangue Fervente', sangueFervente]); if (f.escolhas.sangueFervente === 'agi') ativo.defesa += sangueFervente; else ativo.dano += sangueFervente; }
  const ajusteDados = Object.fromEntries(Object.entries(fontesDados).map(([a, l]) => [a, l.reduce((s, [, v]) => s + v, 0)]));
  const doAtivo = k => [...f.efeitos.map(e => [e.nome, valor(e.ef[k])]), ...passivosItens.map(e => [e.fonte, e[k]]), ...(k === 'dano' && sangueFervente && f.escolhas.sangueFervente !== 'agi' ? [['Sangue Fervente', sangueFervente]] : [])]; // cada efeito que soma, com nome
  const sentidoTatico = 0, combateDefensivo = f.efeitos.some(e => e.ef?.ataqueDados < 0);
  let defesa = 10 + (crianca ? 2 : 0) + at.agi + defProt + soma('defesa') + f.bonus.defesa + defesaCondicao - (sobrecarregado ? 5 : 0) + ativo.defesa;
  // Defesa por partes (para a ficha mostrar de onde vem cada ponto); a soma das partes é a Defesa
  const efsItens = passivosItens.filter(e => e.defesa);
  const defItensEf = efsItens.reduce((s, e) => s + Number(e.defesa), 0);
  const defesaPartes = {
    base: 10 + (crianca ? 2 : 0), agilidade: at.agi,
    itens: defProt + defItensEf,
    itensFontes: [...vestidas.map(p => `${p.nome} +${p.defesa + modsP(p).reduce((x, e) => x + (e.defesa || 0), 0) + (p.peso === 'pesada' && tem('tanque') ? 2 : 0)}`), ...efsItens.map(e => `${e.fonte} ${e.defesa > 0 ? '+' : ''}${e.defesa}`)],
    habilidades: soma('defesa') - defItensEf,
    habilidadesFontes: efs.filter(e => e.defesa && !efsItens.some(x => x.fonte === e.fonte)).map(e => `${e.fonte} ${e.defesa > 0 ? '+' : ''}${e.defesa}`),
    efeitos: ativo.defesa,
    efeitosFontes: [...f.efeitos.filter(e => e.ef?.defesa).map(e => e.nome), ...(sangueFervente && f.escolhas.sangueFervente === 'agi' ? ['Sangue Fervente'] : [])],
    penalidades: defesaCondicao - (sobrecarregado ? 5 : 0),
    penalidadesFontes: (() => { const conds = [...efeitosCondicao].filter(c => EFEITO_CONDICAO[c]?.defesa);
      return [...(sobrecarregado ? ['Sobrecarregado −5'] : []), ...conds.map(c => `${c[0].toUpperCase() + c.slice(1)} −${-EFEITO_CONDICAO[c].defesa}`), ...(conds.length > 1 ? ['condições não acumulam: vale a maior'] : [])]; })(),
    outros: f.bonus.defesa,
  };
  rd += ativo.rd;
  if (efeitosCondicao.has('petrificado')) rd = Math.max(10, rd);
  let desl = (crianca ? 6 : DESLOCAMENTO_BASE) - (temPeso(f, 'devagar') ? 3 : 0) + soma('desl') + f.bonus.desl - (sobrecarregado ? 3 : 0) + ativo.desl;

  if (efeitosCondicao.has('imovel')) desl = 0;
  else if (efeitosCondicao.has('caido')) desl = Math.min(desl, 1.5);
  else if (efeitosCondicao.has('lento')) desl = Math.floor(desl / 3) * 1.5;
  desl = Math.max(0, desl);

  // --- perícias ---
  for (const e of efs) if (e.treinaEscolha) { e.treinaOuMais = f.escolhas.treino[e.treinaEscolha]; if (!e.treinaOuMais) avisos.push(`${TREINO_ESCOLHA[e.treinaEscolha].nome}: escolha a perícia treinada (aba Habilidades).`); }
  const treinos = efs.filter(e => e.treinaOuMais), intTreino = f.atributos.int + (forcaSaber ? 1 : 0); // aumento temporário de Intelecto não dá perícia (LR p. 49)
  let slotsGrau = 0;
  if (patentes) slotsGrau = (n >= 3 ? 1 : 0) + (n >= 5 ? 1 : 0); else if (!ehSobrevivente(f)) for (let i = 1; i <= n; i++) if ((cls.prog[i] || []).includes('grau')) slotsGrau++;
  const porGrau = (cls.grauTreinamento || 0) + intTreino, treino = contaPericias(f, { int: intTreino, porGrau, slotsGrau, efs });
  avisos.push(...treino.avisos);
  const bonusEf = {};
  for (const e of efs) if (e.pericia) for (const [k, v] of Object.entries(e.pericia)) bonusEf[k] = (bonusEf[k] || 0) + v;
  const resist = (crianca ? 5 : 0) + soma('resistencia') + f.bonus.resistencia + ativo.resistencia;
  const dadosEf = {};
  if (tem('experimento')) { if (f.escolhas.experimento) bonusEf[f.escolhas.experimento] = (bonusEf[f.escolhas.experimento] || 0) + 2; else avisos.push('Mutação (Experimento): escolha a perícia com +2 (aba Habilidades).'); dadosEf.diplomacia = (dadosEf.diplomacia || 0) - 1; }
  for (const e of efs) if (!passivosItens.includes(e)) for (const [k, v] of Object.entries(e.dadosPericia || {})) dadosEf[k] = (dadosEf[k] || 0) + v; // os de itens já estão em "ativo"
  const acessorios = f.itens.filter(i => i.escrito && i.qtd > 0);
  const acessoriosFixos = efs.filter(e => e.acessorioItem).map(e => e.acessorioItem); // Amuleto sagrado, Pé de morto…
  const pericias = PERICIAS.map(p => {
    let grau = f.pericias[p.id] || 0;
    let extra = (bonusEf[p.id] || 0) + (f.bonusPericia[p.id] || 0) + (bonusNex[p.id] || 0) + ativo.todasPericias + (ativo.pericia[p.id] || 0);
    let doPoder = treino.doPoder.has(p.id);
    for (const e of treinos) if (e.treinaOuMais === p.id) { if (doPoder) doPoder = false; else if (grau >= 1) extra += e.soSe && f.profissao && !semAcento(f.profissao).includes(e.soSe) ? 0 : e.treinaMais ?? 2; else grau = 1; } // soSe: o +5 do Granadeiro é só para Profissão (químico)
    if (efs.some(e => e.veteranoOuDado === p.id)) { if (grau < 2) grau = 2; else if (!treino.veteranoDoPoder) dadosEf[p.id] = (dadosEf[p.id] || 0) + 1; }
    const grauBase = grau; // sem a ajuda de aliados: é daqui que o grau sobe
    const doAliado = aliados.treina?.[p.id]; let dadoAliado = aliados.dados?.[p.id] || 0;
    if (doAliado) { if (grau >= doAliado.g) { dadoAliado = Math.max(dadoAliado, doAliado.dado); extra += doAliado.mais; } else grau = doAliado.g; }
    if (monstro) grau = monstro.perdidas.includes(p.id) ? 0 : Math.max(grau, monstro.graus[p.id] || 0);
    let atr = p.atr;
    if (p.id === 'vontade' && racional && at.int > at.pre) atr = 'int';
    if (p.id === 'intimidacao' && f.poderes.some(x => x.id === 'valentao') && at.for > at.pre) atr = 'for';
    if (p.id === 'ocultismo' && f.poderes.some(x => x.id === 'olhar-sinistro') && at.pre > at.int) atr = 'pre';
    if (forcaSaber && f.escolhas.forcaSaber === p.id) atr = 'int';
    if (p.id === 'enganacao' && monstro?.peOpcional && monstro.el === 'conhecimento' && at.int > at.pre) atr = 'int'; // Ser Macabro
    atr = f.atributosPericias?.[p.id] || atr;
    extra += monstro?.bonusAtributo[atr] || 0;
    if (p.id === 'intuicao' && tem('intEmIntuicao')) extra += at.int;
    if (p.carga) extra -= penalCarga;
    if (['fortitude', 'reflexos', 'vontade'].includes(p.id)) extra += resist;
    if (p.id === 'ocultismo' && usaProgressaoNex(f) && nexAtual >= 25 && grau >= 1) extra += 2;
    if (!['luta', 'pontaria'].includes(p.id)) {
      const bonusAcessorio = acessorios.map(i => i.pericia === p.id ? i.mods.includes('aprimorado') ? 5 : 2 : i.mods.includes('funcao') && i.periciaExtra === p.id ? i.mods.includes('aprimorado-extra') ? 5 : 2 : 0);
      extra += Math.max(0, ...bonusAcessorio, ...acessoriosFixos.map(a => a[p.id] || 0));
    }
    if (crianca && p.id === 'furtividade') extra += 2;
    if (temPeso(f, 'catarata') && ['percepcao', 'pontaria'].includes(p.id)) extra -= 5;
    if (temPeso(f, 'definhamento') && p.id === 'fortitude') extra -= 5;
    if (temPeso(f, 'juntas') && ['acrobacia', 'reflexos'].includes(p.id)) extra -= 5;
    if (temPeso(f, 'meuTempo') && ['intuicao', 'vontade'].includes(p.id)) extra -= 5;
    if (temPeso(f, 'rabugento') && atr === 'pre' && p.id !== 'intimidacao') extra -= 5;
    const bonus = GRAUS[grau].bonus + extra;
    const condicao = piorCondicao(condicoes, atr, p.id);
    const ajuste = condicao.v + ajusteDados[atr] + (dadosNex[p.id] || 0) + (dadosEf[p.id] || 0) + dadoAliado + ativo.dadosTodas + (ativo.dadosPericia[p.id] || 0) + (f.poderes.some(x => x.id === 'foco-em-pericia' && x.escolha === p.id) ? 1 : 0);
    const valorAtr = at[atr];
    const bloqueada = p.treinada && grau === 0 && !(p.id === 'ocultismo' && usaProgressaoNex(f) && nexAtual >= 25);
    if (f.pericias[p.id] === 2 && neq < 7 && !ehSobrevivente(f)) avisos.push(`${p.nome}: veterano só a partir de NEX 35% (nível 7).`);
    if (f.pericias[p.id] === 3 && neq < 14 && !ehSobrevivente(f)) avisos.push(`${p.nome}: expert só a partir de NEX 70% (nível 14).`);
    const kitAcessorio = acessorios.some(i => i.periciaKit === p.id && i.mods.includes('instrumental'));
    return { ...p, kitAcessorio, atrUsado: atr, grau, grauBase, bonus, ajuste, condicao, dados: dadosDoTeste(valorAtr, ajuste), bloqueada, valorAtr, extra: monstro?.extraAtributo[atr] || '' };
  });
  const PER = Object.fromEntries(pericias.map(p => [p.id, p]));

  // --- ataques ---
  const potente = temPoder('ritual-potente') ? at.int : 0, intenso = temPoder('ritual-intenso') ? at.pre : 0, bonusRituais = potente + intenso; // dano e cura: LR p. 34 e AS #01 p. 44
  const potenteNaArma = temOpcional(f, 'potenteNaArma') && f.rituais.some(r => r.idCatalogo === 'amaldicoar-arma') ? [['Ritual Potente', potente], ['Ritual Intenso', intenso]].filter(([, v]) => v > 0).map(([nome, v]) => ({ nome: `Amaldiçoar Arma: ${nome}`, f: String(v) })) : [];
  const favorita = nivel => temTrilha(f, 'aniquilador', nivel), favoritaReducao = favorita(20) ? 3 : favorita(8) ? 2 : favorita(2) ? 1 : 0;
  const armasCalc = [...f.armas];
  if (ativo.arma) { const afin = f.paranormais.some(p => p.id === 'arma-de-sangue' && p.afinidade); armasCalc.unshift({ uid: 'arma-sangue', nome: 'Arma de Sangue', prof: 'simples', uso: 'corpo', categoria: 0, dano: afin ? '1d10' : '1d6', margem: 20, mult: 2, alcance: '—', tipo: 'S', espacos: 0, bonusAtaque: 0, bonusDano: 0, automatica: true }); }
  else if (f.paranormais.some(p => p.id === 'arma-de-sangue' && p.afinidade)) armasCalc.unshift({ uid: 'arma-sangue', nome: 'Arma de Sangue (permanente)', prof: 'simples', uso: 'corpo', categoria: 0, dano: '1d10', margem: 20, mult: 2, alcance: '—', tipo: 'S', espacos: 0, bonusAtaque: 0, bonusDano: 0, automatica: true });
  // Artista Marcial: ataque desarmado automático (1d6, 1d8 em NEX 35%, 1d10 em NEX 70%)
  if (temPoder('artista-marcial')) armasCalc.unshift({ uid: 'desarmado', nome: 'Desarmado (Artista Marcial)', prof: 'simples', uso: 'corpo', categoria: 0, dano: neq >= 14 ? '1d10' : neq >= 7 ? '1d8' : '1d6', margem: 20, mult: 2, alcance: '—', tipo: 'I', espacos: 0, bonusAtaque: 0, bonusDano: 0, props: ['agil'], automatica: true });
  if (monstro) armasCalc.unshift(...monstro.armas.map(a => ({ prof: 'simples', uso: 'corpo', categoria: 0, margem: 20, mult: 2, alcance: '—', espacos: 0, bonusAtaque: 0, bonusDano: 0, ...a, automatica: true })));
  const dadosDe = atr => at[atr] + ajusteDados[atr] + piorCondicao(condicoes, atr, 'luta', 'corpo').v, maiorForAgi = dadosDe('agi') > dadosDe('for') ? 'agi' : 'for';
  const nomeAtr = id => ATRIBUTOS.find(x => x.id === id)?.nome;
  // Ataque também é teste de perícia (LR p. 82): o que vale para todas as perícias, ou para a usada, entra nele. O efeito que já diz quanto dá no ataque (até 0) vale só por isso
  const noAtaque = (soDele, deTodas, id) => [...f.efeitos.map(e => [e.nome, e.ef]), ...passivosItens.map(e => [e.fonte, { ...e, pericia: {} }])] // a perícia dos passivos já está no bônus dela
    .map(([nome, e]) => [nome, valor(e[soDele] ?? (valor(e[deTodas]) + (id ? valor(e.pericia?.[id]) : 0)))]);
  const ataques = armasCalc.map(arma => {
    const daMacro = arma.uid === armaUid, props = propsDaArma(arma), jeitos = jeitosDaArma(f, arma, props);
    // Arma ágil (LR p. 59): Agilidade no lugar da Força. Lâmina Maldita (LR p. 35): Ocultismo no ataque com a arma do ritual Amaldiçoar Arma
    const agilEm = j => props.includes('agil') || !!j.agil || (props.includes('desarmado') && temPoder('artista-marcial'));
    const daArma = arma.rituais || [], conjurada = daArma.some(r => r.id === 'amaldicoar-arma'), aMao = ['basica', 'discente', 'verdadeiro'].includes(arma.maldicao?.tipo); // o mesmo ritual não se soma: o conjurado vale no lugar do marcado à mão
    const laminaMaldita = temTrilha(f, 'lamina', 2) && (conjurada || aMao);
    const opcoes = jeitos.flatMap(j => [...((j.uso || arma.uso) === 'corpo' && agilEm(j) ? [['agi', ' com Agilidade'], ['for', ' com Força']] : [['', '']]), ...(laminaMaldita ? [['ocultismo', ' com Ocultismo']] : [])]
      .map(([atr, com]) => ({ valor: `${j.id}:${atr}`, nome: (j.nome + com).replace('Corpo a corpo com', 'Com') + (j.efeito ? ` (${j.efeito})` : '') })));
    // Vale a escolha da macro, depois a da arma; sem uma que sirva, o ataque comum com o maior atributo
    const [idJeito, escolha] = ([daMacro && modoArma, arma.modo].find(m => opcoes.some(o => o.valor === m)) || ':').split(':'), jeito = jeitos.find(j => j.id === idJeito), agil = agilEm(jeito);
    const a = { ...arma, nome: jeito.id ? `${arma.nome} (${jeito.nome.toLowerCase()})` : arma.nome, uso: jeito.uso || arma.uso, maos: jeito.maos || arma.maos, alcance: jeito.alcance || arma.alcance, dano: jeito.passo ? dadoMaior(arma.dano) : arma.dano };
    const atrCorpo = ['agi', 'for'].includes(escolha) ? escolha : agil ? maiorForAgi : 'for';
    const periciaPadrao = escolha === 'ocultismo' ? escolha : a.uso === 'corpo' ? 'luta' : 'pontaria';
    const pericia = daMacro && Object.hasOwn(PER, periciaAtaque) ? periciaAtaque : periciaPadrao;
    const atrLuta = atrCorpo !== escolha && dadosDe(PER.luta.atrUsado) > dadosDe(atrCorpo) ? PER.luta.atrUsado : atrCorpo; // o atributo trocado na tabela de perícias continua valendo, se for maior
    const pe = pericia === 'luta' && agil ? periciaComAtributo(f, { ...condicoes, PER, atributosEfetivos: at, ajusteDados, bonusAtributo: monstro?.bonusAtributo, extraAtributo: monstro?.extraAtributo }, pericia, atrLuta) : PER[pericia];
    const modoUsado = `${jeito.id}:${escolha || (a.uso === 'corpo' && agil ? atrCorpo : '')}`;
    const profEspecial = (a.uso === 'fogo' && temPoder('balistica-avancada'))
      || (['corpo', 'disparo'].includes(arma.uso) && temPoder('ninja-urbano'));
    const longas = usaBalasLongas(a) && temTrilha(f, 'atirador', 2), ferramenta = a.ferramenta && tem('ferramenta');
    const temProf = longas || (ferramenta && a.prof !== 'pesadas') || a.prof === 'simples' || (a.prof === 'taticas' ? !!prof.taticas || profEspecial : !!prof.pesadas);
    // De onde vem cada parte do teste de ataque: d20 a mais ou a menos e bônus
    let ajuste = 0, bonusAtaque = 0, danoExtra = 0, dadosExtras = 0; const partesAtaque = { dados: [[`${nomeAtr(pe.atrUsado)} ${at[pe.atrUsado]}`, at[pe.atrUsado]]], bonus: [] };
    const maisD20 = (nome, n) => { if (n) { ajuste += n; partesAtaque.dados.push([nome, n]); } }, maisAtaque = (nome, v) => { if (v) { bonusAtaque += v; partesAtaque.bonus.push([nome, v]); } };
    const condicao = piorCondicao(condicoes, pe.atrUsado, pericia, a.uso === 'corpo' ? 'corpo' : 'longe'); maisD20(condicao.nome, condicao.v);
    for (const [nome, v] of fontesDados[pe.atrUsado]) maisD20(nome, v);
    if (!temProf) maisD20('Arma sem proficiência', -2); // LR p. 54
    // nos homebrews, "+d20 em Luta" e "em Pontaria" são fora de ataques
    maisD20(`${pe.nome}: outros poderes`, pe.ajuste - pe.condicao.v - ajusteDados[pe.atrUsado] - ativo.dadosTodas - (['luta', 'pontaria'].includes(pericia) ? ativo.dadosPericia[pericia] || 0 : 0));
    for (const [nome, v] of noAtaque('ataqueDados', 'dadosTodas')) maisD20(nome, v);
    for (const e of f.efeitos) if (e.ef.noAtaque) maisD20(e.nome, valor(e.ef.dadosPericia?.[pericia]));
    maisD20(jeito.nome, jeito.dados);
    maisAtaque(`${pe.nome} (${GRAUS[pe.grau].nome.toLowerCase()})`, GRAUS[pe.grau].bonus); maisAtaque(`${pe.nome}: itens e outros poderes`, pe.bonus - GRAUS[pe.grau].bonus - ativo.todasPericias - (ativo.pericia[pericia] || 0) - (monstro?.bonusAtributo[pe.atrUsado] || 0));
    maisAtaque('Ser Experimentado', monstro?.bonusAtributo[pe.atrUsado]);
    maisAtaque('Bônus no ataque da arma', a.bonusAtaque); for (const [nome, v] of noAtaque('ataque', 'todasPericias', pericia)) maisAtaque(nome, v);
    const notas = [], dadosDaArma = [], fixos = []; // de onde vem cada parte do dano
    const maisDano = (nome, v) => { if (v) { danoExtra += v; fixos.push({ nome, f: String(v) }); } }, maisDados = (nome, n) => { if (n) { dadosExtras += n; dadosDaArma.push([nome, n]); } };
    maisDados(jeito.nome, jeito.mais);
    if (props.includes('improvisada') && temPoder('especialista-em-armas-improvisadas')) { maisDados('Especialista em Armas Improvisadas', 1); notas.push('Especialista em Armas Improvisadas +1 dado'); }
    else if (props.includes('improvisada') || props.includes('desajeitada')) { const nome = props.includes('improvisada') ? 'Improvisada' : 'Desajeitada'; maisD20(nome, -1); notas.push(`${nome} −1d20`); }
    const atrDanoPadrao = ['corpo', 'arremesso'].includes(a.uso) ? atrCorpo : tem('agiDisparo') ? 'agi' : '';
    const atrDano = daMacro && atributoDano ? atributoDano : atrDanoPadrao;
    maisDano(nomeAtr(atrDano) + (atrDano === 'agi' && !['corpo', 'arremesso'].includes(a.uso) && atrDano === atrDanoPadrao ? ' (Tiro Certeiro)' : ''), at[atrDano]);
    if (props.includes('forca') && !['corpo', 'arremesso'].includes(a.uso) && !(daMacro && atributoDano)) maisDano('Força', at.for);
    maisDano('Bônus no dano da arma', a.bonusDano); for (const [nome, v] of doAtivo('dano')) maisDano(nome, v);
    const ehFogo = a.uso === 'fogo' || props.includes('fogo');
    for (const e of efs) { if (a.uso === 'corpo') { maisDano(e.fonte, Number(e.danoCorpo)); maisDados(e.quemDado ? `Aliado: ${e.quemDado}` : e.fonte, Number(e.dadoCorpo)); } if (ehFogo) maisDano(e.fonte, Number(e.danoFogo)); }
    if (ehFogo && temTrilha(f, 'incursor', 2)) { maisDano('Close Quarters Battle (Tática)', PER.tatica.bonus); notas.push('Close Quarters Battle +Tática'); }
    if (temPoder('ninja-urbano') && ['corpo', 'disparo'].includes(arma.uso)) { maisDano('Ninja Urbano', 2); notas.push('Ninja Urbano +2'); }
    // Maldição Predadora (Livro de Regras p. 146): a margem de ameaça dobra antes de qualquer aumento (19 vira 17).
    const margemBase = (a.mods || []).some(m => MODIFICACAO[m]?.ef?.margemDobro) ? 21 - (21 - a.margem) * 2 : a.margem;
    let margem = margemBase - (a.uso === 'corpo' ? soma('margemCorpo') : 0) - soma('margemTodas') - ativo.margemTodas;
    const mult = a.mult + soma('multTodas') + ativo.multTodas + modsDe(a).reduce((s, m) => s + (m.ef?.mult || 0), 0) + daArma.reduce((s, r) => s + (RITUAIS_DE_ARMA[r.id][r.forma].mult || 0), 0);
    if (ferramenta) { maisAtaque('Ferramenta de Trabalho', 1); maisDano('Ferramenta de Trabalho', 1); margem -= 1; notas.push('Ferramenta de Trabalho'); }
    if (longas) { maisDano('Mira de Elite (Intelecto)', at.int); notas.push('Mira de Elite +Int'); }
    // Redução de categoria (Editar arma › "Por que a categoria diminuiu"): favorita do Aniquilador, Ferramentas Paranormais e motivo do mestre
    const reducoesCategoria = [];
    if (a.favorita && favoritaReducao) reducoesCategoria.push([`Arma favorita (${favorita(20) ? 'Máquina de Matar' : favorita(8) ? 'Técnica Secreta' : 'A Favorita'})`, favoritaReducao]);
    if ((a.reducaoMotivos || []).includes('ferramentas-paranormais') && temPoder('ferramentas-paranormais')) reducoesCategoria.push(['Ferramentas Paranormais', 1]);
    if (a.reducaoOutra) reducoesCategoria.push([a.reducaoOutraNome || 'Outro motivo (mestre)', a.reducaoOutra]);
    const reducao = reducoesCategoria.reduce((s, [, n]) => s + n, 0);
    if (a.favorita && favoritaReducao) { notas.push(`Favorita (−${favoritaReducao} cat.)`); if (favorita(20)) { margem -= 2; maisDados('Máquina de Matar', 1); } }
    const extrasDados = [], dadosDeCritico = [];
    for (const { nome, maldicao, ef: e = {} } of modsDe(a)) { maisAtaque(nome, e.ataque); maisDano(nome, e.dano); margem -= e.margem || 0; maisDados(nome, e.dados); if (e.danoDados) (e.criticoDados ? dadosDeCritico : extrasDados).push({ nome: nome + deElemento(maldicao), f: e.danoDados }); if (e.mult) notas.push(`+${e.mult} mult.`); notas.push(nome); }
    for (const r of daArma) {
      const nome = RITUAIS.find(x => x.id === r.id).nome, x = RITUAIS_DE_ARMA[r.id][r.forma]; maisAtaque(nome, x.bonus); margem -= x.margem || 0;
      const doLivro = Number.parseInt(x.dados, 10), aMais = Number.parseInt(r.dados, 10) - doLivro; // efeito elemental no símbolo (SaH p. 115): os dados além dos da forma
      if (r.dados) extrasDados.push(...(aMais > 0 ? [{ nome: nome + deElemento(r.elemento), f: x.dados }, { nome: `${nome}: efeito elemental`, f: x.dados.replace(/^\d+/, aMais) }] : [{ nome: nome + deElemento(r.elemento), f: r.dados }]), ...(r.aliado ? [] : potenteNaArma));
    }
    if (a.maldicao?.tipo && !(conjurada && aMao)) { if (a.maldicao.dados) extrasDados.push({ nome: (a.maldicao.tipo === 'propria' ? 'Maldição da arma' : 'Amaldiçoar Arma') + deElemento(a.maldicao.elemento), f: a.maldicao.dados }, ...(aMao ? potenteNaArma : [])); notas.push(`Amaldiçoada${a.maldicao.elemento ? ' (' + a.maldicao.elemento + ')' : ''}`); }
    for (const x of [...aliados.danoAliado || [], ...(a.uso === 'corpo' ? aliados.danoCorpoAliado || [] : [])]) { extrasDados.push(x); notas.push(`Aliado +${x.f}`); }
    if (ativo.moshPit > 0) extrasDados.push({ nome: 'Mosh Pit', f: `${ativo.moshPit}d6` });
    if (monstro?.danoAtaque) extrasDados.push({ nome: 'Ser Testado' + deElemento('sangue'), f: monstro.danoAtaque });
    const extra = [monstro?.extraAtaque, a.uso === 'corpo' && monstro?.extraCorpo, monstro?.extraAtributo[pe.atrUsado]].filter(Boolean).join('+'); // dados somados ao teste
    if (combateDefensivo) notas.push('Combate Defensivo −1d20');
    // Arma de dano fixo (homebrew "5"): não tem dado próprio, então nada para aumentar nem multiplicar
    const base = a.dano.match(/^\s*(\d*)d(\d+)/i), qtd = Number(base?.[1]) || 1, sobra = a.dano.slice(base?.[0].length || 0).replace(/\s+/g, '').toLowerCase();
    const resto = sobra && (base || dadosDeCritico.length) && !/^[+-]/.test(sobra) ? '+' + sobra : sobra;
    const juntar = l => l.map(x => '+' + x.f).join('');
    const formula = (base ? `${qtd + dadosExtras}d${base[2]}` : '') + juntar(dadosDeCritico) + resto + juntar(extrasDados) + (danoExtra ? (danoExtra > 0 ? `+${danoExtra}` : `${danoExtra}`) : '');
    // As mesmas partes da fórmula, na mesma ordem e com nome. daArma: dividem entre si o primeiro grupo de dados
    const partes = [...(base ? [[arma.nome, qtd], ...dadosDaArma].map(([nome, n]) => ({ nome, f: `${n}d${base[2]}`, daArma: true })) : []), ...dadosDeCritico, ...(resto ? [{ nome: arma.nome, f: resto }] : []), ...extrasDados, ...fixos];
    return { ...a, extra, mult, gruposCritico: (base ? 1 : 0) + (juntar(dadosDeCritico).match(/\d*d\d+/g) || []).length + (a.extraMultiplica ? (resto.match(/\d*d\d+/gi) || []).length : 0), bloqueadaTamanho: pequeno && a.maos === 2, pericia, periciaNome: pe.nome, atrUsado: pe.atrUsado, gasta: jeito.gasta || 1, opcoes, modoUsado, dados: dadosDoTeste(at[pe.atrUsado], ajuste), bonus: bonusAtaque, formula, partes, partesAtaque, margem: Math.max(2, margem), temProf, notas, categoriaEfetiva: categoriaEquipamento(a, reducao), categoriaSemReducao: categoriaEquipamento(a, 0), reducoesCategoria };
  });

  // --- habilidades liberadas ---
  const habilidades = [];
  if (ehSobrevivente(f)) for (const h of cls.habilidades) { if (f.estagio >= h.nivel && !h.nome.startsWith('Trilha')) habilidades.push({ ...h, fonte: 'Classe' }); }
  else if (patentes) { for (const h of cls.habilidades) if (h.nivel === 1 || (h.uid && nivelAlcancado(f, h.nivel))) habilidades.push({ ...h, fonte: 'Classe' }); }
  else for (const h of cls.habilidades) if (n >= h.nivel) habilidades.push({ ...h, fonte: 'Classe' });
  const trilha = trilhaDaFicha(f);
  const trilhaHabs = trilha ? trilha.habilidades.map(h => ({ ...h, liberada: trilhaLiberada(f, h.nivel) })) : [];
  if (complexa && trilha?.id === 'conduite') { const h = trilhaHabs.find(x => x.nome === 'Anular Ritual'); if (h) Object.assign(h, { nome: 'Mesclar Elemento', resumo: 'Na 1ª etapa da conjuração, pode somar o efeito de um segundo elemento ao ritual.' }); } // SaH p. 117
  if (patentes && n >= 5 && trilhaHabs.filter(h => h.nivel >= 13).length > 1 && !f.escolhas.trilhaElite) avisos.push('Agente de elite: escolha a 3ª ou a 4ª habilidade da trilha (aba Habilidades). As duas ficam valendo até você escolher.');

  // --- quantos poderes/aumentos/graus a ficha já tem direito ---
  let slotsPoder = 0, slotsAtributo = 0, trilhaEm = 2, versatilidade = false;
  if (ehSobrevivente(f)) { slotsAtributo = f.estagio >= 3 ? 1 : 0; trilhaEm = 2; }
  else if (patentes) { slotsPoder = n - 1; slotsAtributo = (n >= 2 ? 1 : 0) + (n >= 4 ? 1 : 0); trilhaEm = 3; }
  else {
    for (let i = 1; i <= n; i++) { const p = cls.prog[i] || []; if (p.includes('poder')) slotsPoder++; if (p.includes('atributo')) slotsAtributo++; if (p.includes('versatilidade')) versatilidade = true; }
  }
  if (faixa?.id === 'adulto' && f.classe !== 'mundano') slotsPoder++;
  // Transcender x poderes paranormais (contados separados)
  const transcenderes = f.poderes.filter(p => p.id === 'transcender').length;
  const transcenderSeparado = nexSeparado(f); // SaH p. 98: com NEX separado, Transcender deixa de ser poder de classe (vale também para o sobrevivente)
  // Vagas de Transcender dadas por habilidade (Ele Me Ensina, do Possuído): não ocupam poder de classe
  const transcenderExtra = f.escolhas.eleMeEnsina ? 0 : soma('transcenderExtra'); // Ele Me Ensina: transcender OU o poder de outra trilha
  const transcenderTrilha = f.poderes.filter(p => p.id === 'transcender' && p.via === 'trilha').length;
  const transcenderTrilhaLivre = Math.max(0, transcenderExtra - transcenderTrilha);
  const chamadosNex = FAIXAS_NEX.filter(x => nexAtual >= x).length;
  const limiteTranscender = (transcenderSeparado ? chamadosNex : slotsPoder + (versatilidade ? 1 : 0)) + transcenderExtra;
  // NEX separado: cada faixa de NEX é um "chamado"; quem não transcende antes do próximo perde a chance (Livro de Regras p. 110).
  // Por isso fica no máximo 1 Transcender pendente, mesmo que faixas antigas tenham passado sem uso.
  const chamadosAbertos = transcenderSeparado && !semTranscender ? Math.max(0, chamadosNex - (transcenderes - transcenderTrilha) - (f.chamadosRecusados || 0)) : 0;
  const transcenderNexLivre = Math.min(1, chamadosAbertos);
  const pontosPossessao = tem('possuido') ? 3 + 2 * transcenderes : 0; // Possuído: 3 + 2 por Transcender
  const paranormalDaOrigem = ORIGEM[f.origem]?.id === 'cultista' && origemAtiva(f) ? 1 : 0;
  const porItens = temOpcional(f, 'transcenderItens') ? f.paranormais.filter(p => p.fonte === 'item').length : 0, limiteItens = limiteTranscenderItens(nexAtual); // Transcender com Itens (AS #01 p. 57)
  if (porItens > limiteItens) avisos.push(`Transcender com Itens: ${porItens} de ${limiteItens} poder(es) permitidos no seu NEX.`);
  const limiteParanormais = transcenderes + porItens + paranormalDaOrigem + (f.bonus.paranormais || 0);
  const paranormaisProprios = f.poderes.filter(p => p.conta === 'paranormal');
  const paranormaisUsados = f.paranormais.filter(p => !FORA_DO_TRANSCENDER.includes(PODER_PARANORMAL[p.id].elemento)).length + paranormaisProprios.length;
  if (transcenderes > limiteTranscender) avisos.push(`Transcender: ${transcenderes} de ${limiteTranscender} permitidos${transcenderSeparado ? ' (um a cada faixa de NEX 25/35/50/60/75/90%)' : ''}.`);
  if (paranormaisUsados > limiteParanormais) avisos.push(`Poderes paranormais: ${paranormaisUsados} de ${limiteParanormais} permitidos.`);
  const porElemento = {};
  for (const p of f.paranormais) { const def = PODER_PARANORMAL[p.id]; const el = def.elemento === 'variavel' ? semAcento(p.escolha) : def.elemento; if (el) porElemento[el] = (porElemento[el] || 0) + 1; }
  for (const p of paranormaisProprios) if (p.elemento) porElemento[p.elemento] = (porElemento[p.elemento] || 0) + 1;
  const expansao = f.paranormais.filter(p => p.id === 'expansao-de-conhecimento').length;
  const poderesEscolhidos = f.poderes.filter(p => (!p.via || p.via === 'vivencia') && ocupaVaga(p) && !(transcenderSeparado && p.id === 'transcender')).length;
  const pontosCriacao = (ehSobrevivente(f) ? CRIACAO_ATRIBUTOS.pontosSobrevivente : CRIACAO_ATRIBUTOS.pontos);
  const somaAtr = ATRIBUTOS.reduce((s, a) => s + f.atributos[a.id], 0);
  const esperado = 5 + pontosCriacao + slotsAtributo;
  if (somaAtr > esperado + (Object.values(f.atributos).some(v => v === 0) ? 1 : 0)) avisos.push(`Atributos somam ${somaAtr}; o esperado é até ${esperado} (+1 se um atributo estiver em 0).`);
  // Versatilidade (NEX 50%) é contada à parte dos poderes de classe
  const conta = p => (!p.via || p.via === 'vivencia') && ocupaVaga(p) && !(transcenderSeparado && p.id === 'transcender');
  const usouVersatilidade = versatilidade && (!!TRILHA[f.escolhas.versatilidade] || f.poderes.some(p => p.deVersatilidade));
  const poderesDeClasse = poderesEscolhidos - (f.poderes.some(p => p.deVersatilidade && conta(p)) ? 1 : 0);
  const cultista = ORIGEM[f.origem]?.id === 'cultista' ? 1 : 0;
  if (poderesDeClasse > slotsPoder + cultista + (versatilidade && !usouVersatilidade ? 1 : 0)) avisos.push(`Você tem ${poderesDeClasse} poderes de classe; o nível atual dá direito a ${slotsPoder}${versatilidade ? ' (a Versatilidade é contada à parte)' : ''}.`);
  if (versatilidade && !usouVersatilidade) avisos.push(poderesDeClasse > slotsPoder + cultista
    ? 'Versatilidade (NEX 50%): você tem um poder de classe além das vagas. Se ele veio da Versatilidade, marque-o na aba Poderes com "É da Versatilidade".'
    : 'Versatilidade (NEX 50%) ainda não escolhida: um poder de classe a mais OU a 1ª habilidade de outra trilha da sua classe.');
  if (!f.trilha && trilhaLiberada(f, 2)) avisos.push('Escolha sua trilha.');
  if (!f.origem) avisos.push('Escolha uma origem.');
  for (const i of f.itens) if (i.nome === NOME_DRONE && i.qtd > 0) {
    if (!i.tipoDrone) avisos.push('Drone de Combate Tático: escolha o tipo no Inventário.');
    if (i.deTrilha && i.mods.length > vagasDroneTrilha(f)) avisos.push(`Drone da trilha: ${i.mods.length} de ${vagasDroneTrilha(f)} modificações permitidas no seu NEX.`);
  }
  const semVez = aliadosDaFicha(f).filter(a => a.excede).map(a => a.nome);
  if (semVez.length) avisos.push(`Limite de aliados (${limiteDeAliados(f)}): ${semVez.join(', ')} não dá benefício.`);

  // --- rituais ---
  const circuloClasse = f.classe === 'ocultista' && herdaBase(f) ? (patentes ? Math.max(1, n - 1) : n >= 17 ? 4 : n >= 11 ? 3 : n >= 5 ? 2 : 1) : 1;
  const circulosAprender = f.paranormais.filter(p => p.id === 'aprender-ritual').slice(0, Math.max(0, at.int))
    .map(p => p.circuloAprender || circuloDeAprender(nexAtual));
  const circuloMax = Math.max(circuloClasse, ...circulosAprender);
  const dtRitual = 10 + limitePE + at[monstro?.atrDT || 'pre'] + ativo.dtRitual + f.bonus.dtRitual;
  const elementosEsp = f.poderes.filter(p => p.id === 'especialista-em-elemento').map(p => semAcento(p.escolha));
  const elementosMestre = f.poderes.filter(p => p.id === 'mestre-em-elemento').map(p => semAcento(p.escolha));
  const prediletos = f.poderes.filter(p => p.id === 'ritual-predileto').map(p => semAcento(p.escolha));
  const tatuagem = f.poderes.find(p => p.id === 'tatuagem-ritualistica');
  const eficientes = f.trilha === 'graduado' && trilhaLiberada(f, 13) ? 5 : 0;
  // Rituais dados por NEX, trilha, origem ou poder: não ocupam vaga. desconto: quem já conhecia paga −1 PE (e aí ocupa a vaga normal)
  const daOrigem = id => origemAtiva(f) && f.origem === id || temPoder('flashback') && f.escolhas.flashback === id;
  const monstruoso = trilhaLiberada(f, 2) && RITUAIS_DO_MONSTRUOSO[f.trilha];
  if (monstro && !elTrilha) avisos.push('Trilha Monstruoso: escolha o elemento (aba Habilidades).');
  else if (monstro && f.elementoAfinidade && f.elementoAfinidade !== elTrilha) avisos.push(`Trilha Monstruoso: a afinidade precisa ser com o elemento escolhido na trilha (${elTrilha}).`);
  if (monstro?.tipo === 'comb' && monstro.fixo && elTrilha === 'energia' && (vestidas.length || acessorios.length)) avisos.push('Ser Aterrorizante (Energia): você não se beneficia mais de itens vestidos. Tire a proteção e os acessórios da ficha.');
  const elOrigem = ['exorcizado', 'ferido-por-ritual'].some(daOrigem) ? f.escolhas.elementoOrigem : '';
  if (['exorcizado', 'ferido-por-ritual'].some(daOrigem) && !elOrigem) avisos.push('Origem: escolha o elemento (aba Habilidades).');
  const daTrilha = Object.entries(monstruoso || {}).flatMap(([nivel, por]) => (trilhaLiberada(f, Number(nivel)) && por[elTrilha]) || []);
  const rituaisGanhos = [...ritNex.map(a => ({ ritual: a.ritual, fonte: `da alteração de NEX ${a.nex}%`, permanente: a.permanente, desconto: true })),
    ...daTrilha.filter(x => typeof x === 'string').map(ritual => ({ ritual, fonte: 'da trilha', desconto: ritual === 'cicatrizacao' })),
    ...(f.paranormais.some(p => p.id === 'paralinguistica-ampliada') ? [{ ritual: 'compreensao-paranormal', fonte: 'de Paralinguística Ampliada', desconto: true }] : [])];
  const rituais = (ritualExtra ? [...f.rituais, ritualExtra] : f.rituais).map(r => {
    const elementos = r.elementos?.length ? r.elementos : [semAcento(r.elemento)], notas = []; let reduziu = false; const reduzir = nome => { if (!reduziu) { reduziu = true; custo -= 1; notas.push(nome); } }; // reduções não se acumulam; a do Ritual Predileto, sim (LR p. 34)
    let custo = CIRCULOS[r.circulo - 1].custo, dt = dtRitual + eficientes;
    if (eficientes) notas.push('Rituais Eficientes +5 DT');
    if (elementos.some(el => elementosEsp.includes(el))) { dt += 2; notas.push('Especialista em Elemento +2 DT'); }
    if (elementos.some(el => elementosMestre.includes(el))) reduzir('Mestre em Elemento −1');
    if (prediletos.includes(semAcento(r.nome))) { custo -= 1; notas.push('Ritual Predileto −1'); }
    const marcado = naPele(f, monstro, r);
    if (marcado && monstro.tem(13)) { dt += 2; notas.push('Ser Rasgado +2 DT'); }
    if (marcado || tatuagem && (complexa ? semAcento(tatuagem.escolha) === semAcento(r.nome) : /^pessoal/i.test(r.alcance) && /^você/i.test(r.alvo))) reduzir('Tatuagem Ritualística −1');
    const alt = rituaisGanhos.find(g => g.ritual === r.idCatalogo && g.desconto);
    if (alt && (alt.permanente || r.jaConhecia) && alt.ritual !== 'aprimorar-fisico') reduzir(alt.permanente ? 'Alteração de NEX −1' : 'Já conhecia o ritual −1'); // Aprimorar Físico: só em você, na janela de conjurar
    const semDano = ['alterar-memoria', 'ouvir-os-sussurros', 'teletransporte'].includes(r.idCatalogo); // o dado é de dias, sim ou não e distância
    if (!semDano && (r.formula || Object.values(r.formulasAvancadas || {}).some(Boolean))) { if (potente) notas.push('Ritual Potente +Int'); if (intenso) notas.push('Ritual Intenso +Pre'); }
    return { ...r, marcado, reduziu, custo: Math.max(1, custo), dt, bonusFormula: semDano ? 0 : bonusRituais, notas };
  });

  // --- quantos rituais pode conhecer ---
  const vagasRituais = [];
  if (f.classe === 'ocultista' && herdaBase(f)) {
    vagasRituais.push(1, 1, 1);
    for (let nivel = 2; nivel <= n; nivel++) {
      const circulo = patentes ? Math.max(1, nivel - 1) : nivel >= 17 ? 4 : nivel >= 11 ? 3 : nivel >= 5 ? 2 : 1;
      vagasRituais.push(circulo);
      if (patentes) vagasRituais.push(circulo);
    }
  }
  if (temTrilha(f, 'graduado', 2)) {
    for (let c = 1; c <= circuloClasse; c++) vagasRituais.push(c);
  }
  // Grimório Ritualístico (LR p. 35): Intelecto em rituais de 1º ou 2º círculo, e mais um a cada círculo novo
  if (temTrilha(f, 'graduado', 8)) { for (let i = 0; i < intTreino; i++) vagasRituais.push(2); for (let c = 3; c <= circuloClasse; c++) vagasRituais.push(c); }
  if (f.trilha === 'esoterico' && trilhaLiberada(f, 4)) vagasRituais.push(1);
  // Lâmina Maldita ensina um ritual específico. Se já o conhece, vem o benefício de custo.
  const vagasEspecificas = temTrilha(f, 'lamina', 2) ? ['amaldicoar-arma'] : [];
  for (const [id, trilha] of Object.entries(RITUAIS_DE_TRILHA)) {
    if (f.trilha === trilha && trilhaLiberada(f, 20)) vagasEspecificas.push(id);
  }
  for (const id of f.painel?.rituais || []) if (!vagasEspecificas.includes(id) && f.rituais.some(r => r.idCatalogo === id)) vagasEspecificas.push(id); // Compreensão de Maldições: não contam no limite
  for (const g of rituaisGanhos) if (!g.permanente && !vagasEspecificas.includes(g.ritual) && !(g.desconto && f.rituais.some(r => r.idCatalogo === g.ritual && r.jaConhecia))) vagasEspecificas.push(g.ritual);
  // "à sua escolha": o primeiro ritual da ficha que serve ocupa a vaga; as que sobram ficam abertas
  const vagasAbertas = [...daTrilha.filter(Array.isArray), ...(elOrigem && daOrigem('ferido-por-ritual') ? [[1, elOrigem]] : [])].map(([circulo, elemento]) => ({ circulo, elemento })).filter(v => {
    const r = f.rituais.find(x => !x.proprio && x.circulo === v.circulo && (x.elementos.length ? x.elementos : [x.elemento]).includes(v.elemento) && !vagasEspecificas.includes(x.idCatalogo));
    if (r) vagasEspecificas.push(r.idCatalogo);
    return !r;
  });
  vagasRituais.push(...circulosAprender);
  for (let i = 0; i < Math.min(80, Math.max(0, f.bonus.rituais)); i++) vagasRituais.push(circuloMax);
  const limiteRituais = vagasRituais.length + vagasEspecificas.length + vagasAbertas.length;

  // --- patente e itens por categoria ---
  const patBase = patenteDaFicha(f), itemProfissao = ehSobrevivente(f) || f.classe === 'mundano' ? 0 : PER.profissao.grauBase; // Profissão: um item a mais, de categoria I, II ou III pelo grau (LR p. 48)
  const patente = { ...patBase, itens: f.classe === 'mundano' ? [1, 0, 0, 0] : f.limitesItens || patBase.itens.map((n, i) => n + Number(i + 1 === itemProfissao)), itemProfissao: f.limitesItens ? 0 : itemProfissao, credito: f.creditoManual || patBase.credito, itensEditados: !!f.limitesItens, creditoEditado: !!f.creditoManual };
  const usoCategoria = [0, 0, 0, 0, 0], categoriaItens = {};
  for (const a of ataques) if (!a.automatica) usoCategoria[a.categoriaEfetiva]++;
  for (const p of f.protecoes) usoCategoria[categoriaEquipamento(p)]++;
  for (const i of f.itens) if (i.qtd > 0 && !i.deTrilha && !i.autoral && !i.tatuagem) usoCategoria[categoriaItens[i.uid] = Math.max(0, categoriaDoItem(f, i) - (i === itemMochila ? 1 : 0))]++;
  if (!ehSobrevivente(f)) for (let c = 1; c <= 4; c++) if (usoCategoria[c] > patente.itens[c - 1]) avisos.push(`Itens de categoria ${'I'.repeat(c).replace('IIII', 'IV')}: ${usoCategoria[c]} de ${patente.itens[c - 1]} permitidos pela patente${patente.itemProfissao === c ? ' e pela Profissão' : ''}.`);

  // --- recursos atuais (null = cheio) ---
  const atual = {
    pv: Math.min(f.recursos.pv ?? pv, pv), pe: Math.min(f.recursos.pe ?? pe, pe),
    san: Math.min(f.recursos.san ?? san, san), pd: Math.min(f.recursos.pd ?? pdMax, pdMax),
  };
  const machucado = atual.pv <= pv / 2;

  // --- iniciativa ---
  const iniciativa = PER.iniciativa;
  const bloqueio = PER.fortitude.grau >= 1 ? PER.fortitude.bonus + (temTrilha(f, 'tropa', 2) ? at.vig : 0) + soma('bloqueio') : null;
  let rdMental = (tem('rdMentalInt') ? at.int : 0) + ativo.rdMental;
  const rdElemento = {};
  const fontesRD = [...passivosItens, ...vestidas.flatMap(modsP)];
  for (const e of fontesRD) for (const [el, valor] of Object.entries(e.rdElemento || {})) rdElemento[el] = Math.max(rdElemento[el] || 0, valor);
  const ate = (el, v) => { if (el) rdElemento[el] = Math.max(rdElemento[el] || 0, v); };
  for (const p of f.paranormais) if (p.id === 'resistir-a-elemento') ate(semAcento(p.escolha), p.afinidade ? 20 : 10); // LR p. 114
  if (temTrilha(f, 'intuitivo', 13)) for (const el of QUATRO_ELEMENTOS) ate(el, 10); // Inabalável: dano paranormal (LR p. 35)
  if (daOrigem('transtornado-arrependido')) rdMental += 2 + Math.floor(((porElemento.sangue || 0) + f.rituais.filter(r => (r.elementos.length ? r.elementos : [semAcento(r.elemento)]).includes('sangue') && (!r.elementos.length || semAcento(r.elemento) === 'variavel' || semAcento(r.elemento) === 'sangue')).length) / 2); // Sofrimento de Sangue (AS01 p. 43)
  if (elOrigem && daOrigem('exorcizado')) rdElemento[elOrigem] = Math.max(rdElemento[elOrigem] || 0, 5); // O Que Restou (AS #07)
  if (f.trilha === 'intuitivo' && trilhaLiberada(f, 13)) rdMental = Math.max(rdMental, 10);
  const esquiva = PER.reflexos.grau >= 1 ? PER.reflexos.bonus : null; // bônus de Reflexos somado à Defesa ao esquivar (LR p. 88)
  const esquivaTotal = esquiva == null ? null : defesa + esquiva + f.bonus.esquiva;

  // --- PENDÊNCIAS: o que falta fazer na ficha ---
  const transcenderLivres = (transcenderSeparado ? transcenderNexLivre : Math.max(0, slotsPoder + (versatilidade ? 1 : 0) - poderesEscolhidos)) + transcenderTrilhaLivre;
  const pend = [];
  const aumentosFaltando = Math.max(0, slotsAtributo - f.aumentos.length);
  if (aumentosFaltando) pend.push({ id: 'atributo', texto: `${aumentosFaltando} aumento(s) de atributo para escolher`, acao: 'aumento-atributo' });
  if (treino.faltam) pend.push({ id: 'pericias-classe', texto: `${treino.faltam} perícia(s) para treinar: a regra dá ${treino.maxTreinadas} e você tem ${treino.treinadas}`, acao: 'treinar-pericias' });
  const grausFaltando = treino.subidas >= treino.direitoGrau ? 0 : Math.max(0, slotsGrau - f.grausAplicados); // quem subiu os graus à mão não deve nada
  if (grausFaltando) pend.push({ id: 'grau', texto: `${grausFaltando} grau(s) de treinamento: ${porGrau} perícias para virar ${neq >= 14 ? 'veterano ou expert' : 'veterano'}`, acao: 'grau-treinamento' });
  const poderesLivres = Math.max(0, slotsPoder + (versatilidade ? 1 : 0) - poderesEscolhidos - (versatilidade && f.escolhas.versatilidade ? 1 : 0));
  if (poderesLivres) pend.push({ id: 'poder', texto: `${poderesLivres} poder(es) de classe para escolher${transcenderSeparado || semTranscender ? '' : ' (Transcender conta como um)'}`, acao: 'escolher-poder' });
  if (transcenderSeparado && transcenderNexLivre) pend.push({ id: 'transcender', texto: 'Transcender disponível: seu NEX chegou a uma faixa de alteração (25/35/50/60/75/90%). É opcional, mas se não transcender antes da próxima faixa, perde esta chance.', acao: 'transcender' });
  if (transcenderTrilhaLivre) pend.push({ id: 'transcender-trilha', texto: 'Ele Me Ensina: Transcender (ou o primeiro poder de outra trilha de ocultista, anotado à mão)', acao: 'transcender' });
  if (nexAtual >= 50 && !f.elementoAfinidade && !semTranscender) pend.push({ id: 'conexao', texto: 'NEX 50%: escolher o elemento de conexão (vira afinidade no próximo Transcender)', acao: 'escolher-conexao' });
  if (paranormaisUsados < limiteParanormais) pend.push({ id: 'paranormal', texto: `${limiteParanormais - paranormaisUsados} poder(es) paranormal(is) para escolher`, acao: 'janela-paranormal' });
  if (limiteRituais && f.rituais.length < limiteRituais) pend.push({ id: 'rituais', texto: `${limiteRituais - f.rituais.length} ritual(is) para aprender (até o ${circuloMax}º círculo)${rituaisGanhos.filter(g => vagasEspecificas.includes(g.ritual) && !f.rituais.some(r => r.idCatalogo === g.ritual)).map(g => ` · ${RITUAIS.find(r => r.id === g.ritual).nome}, ${g.fonte}`).join('')}${vagasAbertas.map(v => ` · um ritual de ${v.elemento[0].toUpperCase() + v.elemento.slice(1)} de ${v.circulo}º círculo, da ${v.circulo === 1 ? 'origem' : 'trilha'}`).join('')}`, aba: 'rituais' });
  avisos.push(...avisosNatureza(f, { nivelEq: neq, PER }));
  const semDizer = semNatureza(f).length;
  if (semDizer) pend.push({ id: 'natureza', texto: `${semDizer} homebrew(s) sem dizer o que é: poder de classe, de trilha, habilidade nova…`, aba: 'homebrews' });
  if (f.homebrewsResolver?.length) pend.push({ id: 'homebrews', texto: `${f.homebrewsResolver.length} homebrew(s) do C.R.I.S.: automatizar ou manter como texto`, aba: 'homebrews' });
  if (monstro?.el && !monstro.feito) pend.push({ id: 'monstruoso', texto: `Monstruoso: ${monstro.etapa} de hoje`, acao: 'monstro-janela' });
  if (!f.trilha && trilhaLiberada(f, 2)) pend.push({ id: 'trilha', texto: 'Escolher a trilha', aba: 'habilidades' });
  if (versatilidade && !f.escolhas.versatilidade && poderesEscolhidos <= slotsPoder) pend.push({ id: 'versatilidade', texto: 'Escolher a Versatilidade (NEX 50%)', acao: 'versatilidade' });

  return {
    monstro, limiteMorrendo: 3 + (monstro?.turnosMorrendo || 0), bonusAtributo: monstro?.bonusAtributo || {}, extraAtributo: monstro?.extraAtributo || {},
    faixa, pequeno, atributosEfetivos: at, ...condicoes,
    dadosAtributo: Object.fromEntries(Object.keys(fontesDados).map(a => [a, dadosDoTeste(at[a], ajusteDados[a] + piorCondicao(condicoes, a).v)])), // teste só de atributo
    semAcoes: f.morto || ['inconsciente', 'atordoado', 'pasmo', 'fascinado', 'surpreendido'].some(c => efeitosCondicao.has(c)),
    podeInvestir: !efeitosCondicao.has('imovel') && !efeitosCondicao.has('lento') && !efeitosCondicao.has('caido') && !temPeso(f, 'devagar'),
    custoCondicao: efeitosCondicao.has('alquebrado') ? 1 : 0, reflexosFalha: ['indefeso', 'inconsciente', 'paralisado'].some(c => efeitosCondicao.has(c)), manobraIdade: (pequeno ? -2 : 0) - (temPeso(f, 'definhamento') ? 5 : 0),
    pendencias: pend, afinidade: f.afinidadeAtiva ? f.elementoAfinidade : '', transcenderLivres, limiteRituais, bonusRituais, porGrau, contaPericias: treino, nomesAtivos: f.efeitos.map(e => e.nome),
    nivel: n, nivelEq: neq, textoNivel: textoNivel(f), nexAtual, alteracoesNex, nexSeparado: nexSeparado(f), progressaoNex: usaProgressaoNex(f), complexa, pd, pv, pe, san, pdMax, peRetido, atual, machucado, limitePE, limiteRitual: limiteRitual + ativo.limiteAcao,
    defesa, rd, desl, cargaMax, cargaUsada, sobrecarregado, itemMochila: itemMochila?.uid || '', temMochilaUtil, penalCarga, prof, pericias, PER, ataques, habilidades, trilha, trilhaHabs,
    poderesEscolhidos, expansao, forcaSaber, slotsPoder, slotsAtributo, slotsGrau, versatilidade, trilhaEm, transcenderes, limiteTranscender, transcenderSeparado, semTranscender, transcenderCustaSan, chamadosAbertos, transcenderNexLivre, transcenderTrilhaLivre, pontosPossessao, possuido: tem('possuido'), limiteParanormais, paranormaisUsados, paranormalDaOrigem, porElemento, ativo, sangueFervente,
    limiteAcao: limitePE + soma('limiteAcao') + ativo.limiteAcao, circuloMax, vagasRituais, vagasEspecificas, vagasAbertas, rituaisGanhos, elementoDaTrilha: monstruoso ? elTrilha : null, elementoDaOrigem: ['exorcizado', 'ferido-por-ritual'].some(daOrigem) ? elOrigem : null, dtRitual, rituais, patente, usoCategoria, categoriaItens,
    iniciativa, bloqueio, esquiva, esquivaTotal, defesaPartes, rdMental, rdElemento, sentidoTatico, combateDefensivo, avisos: [...new Set(avisos)], efs, ajusteDados,
    progressao: progressaoTexto(f, n),
  };
}

// Lista "o que ganhou em cada NEX/estágio/patente" (mostra até o nível atual + o próximo)
export function progressaoTexto(f, n) {
  const cls = classeDaFicha(f);
  const nomes = { trilha: 'Habilidade de trilha', poder: `Poder de ${cls.nome.toLowerCase()}`, atributo: 'Aumento de atributo', grau: `Grau de treinamento (${cls.grauTreinamento} + Int perícias)`, versatilidade: 'Versatilidade' };
  const linhas = [];
  if (ehSobrevivente(f)) {
    for (const h of cls.habilidades) linhas.push({ rotulo: `Estágio ${h.nivel}`, itens: [h.nome], atingido: f.estagio >= h.nivel });
  } else if (temOpcional(f, 'patentes') && f.classe !== 'mundano') { // o mundano não tem patente (LR p. 171)
    for (const p of PATENTES) linhas.push({ rotulo: p.nome, itens: [...PROG_PATENTE[f.classe][p.n], ...(p.n === 1 && classeNova(f) ? classeNova(f).habilidades.filter(h => h.nome && h.nivel === 1).map(h => h.nome) : [])], atingido: n >= p.n });
  } else {
    for (let i = 1; i <= 20; i++) {
      const itens = (cls.prog[i] || []).map(x => nomes[x] || x);
      if (!itens.length) continue;
      linhas.push({ rotulo: temOpcional(f, 'nivelExp') ? `Nível ${i}` : `NEX ${NEX[i - 1]}%`, itens, atingido: n >= i });
    }
  }
  return linhas;
}

// Requisitos simples ("Agi 2", "For 2", "treinado em X", "NEX 30%"): devolve true/false/null (não sei avaliar)
const paraId = nome => semAcento(nome).replace(/[^a-z0-9]+/g, '-');
const HABILIDADES_DO_LIVRO = new Set([...Object.values(CLASSES).flatMap(c => c.habilidades), ...Object.values(TRILHA).flatMap(x => x.habilidades)].map(h => paraId(h.nome)));
export function cumpreRequisito(f, d, req) {
  if (!req) return true;
  let ok = true;
  for (const parte of req.split(/,\s*/)) {
    if (/^(Agi|For|Int|Pre|Vig) \d( ou (Agi|For|Int|Pre|Vig) \d)*$/i.test(parte)) { if (!parte.split(/ ou /i).some(x => (f.atributos[x.slice(0, 3).toLowerCase()] || 0) >= Number(x.at(-1)))) ok = false; continue; }
    if (/^capacidade de conjurar rituais/i.test(parte)) { if (f.classe !== 'ocultista' && !f.rituais.length) ok = false; continue; }
    const nx = parte.match(/^NEX (\d+)%$/);
    if (nx) { if (d.nivelEq < NEX.indexOf(Number(nx[1])) + 1) ok = false; continue; }
    const tr = parte.match(/^treinado em (.+)$/i);
    if (tr) {
      const nomes = tr[1].split(/ ou | e /);
      const alg = nomes.map(nm => PERICIAS.find(p => p.nome.toLowerCase() === nm.trim().toLowerCase())).filter(Boolean);
      if (alg.length) { const e = / e /.test(tr[1]); const t = alg.map(p => d.PER[p.id].grau >= 1); if (e ? !t.every(Boolean) : !t.some(Boolean)) ok = false; }
      continue;
    }
    const grau = parte.match(/^(veterano|expert) em (.+)$/i);
    if (grau) {
      const p = PERICIAS.find(x => semAcento(x.nome) === semAcento(grau[2]));
      if (!p || d.PER[p.id].grau < (grau[1].toLowerCase() === 'expert' ? 3 : 2)) ok = false;
      continue;
    }
    const doElemento = parte.match(/^(Especialista|Mestre) em Elemento no elemento/i); // qual elemento: a janela de escolha confere
    if (doElemento) {
      if (!f.poderes.some(p => p.id === `${doElemento[1].toLowerCase()}-em-elemento`)) ok = false;
      continue;
    }
    if (PODER[parte.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')]) {
      const id = parte.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');
      if (!f.poderes.some(p => p.id === id)) ok = false;
    } else if (HABILIDADES_DO_LIVRO.has(paraId(parte))) { // habilidade de classe ou de trilha
      const tem = [...d.habilidades, ...d.trilhaHabs.filter(h => h.liberada), ...trilhasEmprestadas(f).flatMap(e => TRILHA[e.id].habilidades.filter(h => (e.so ? h.nivel === e.ate : h.nivel <= e.ate)))];
      if (!tem.some(h => paraId(h.nome) === paraId(parte))) ok = false;
    }
  }
  return ok;
}

// Quais poderes a ficha pode escolher (classe + todas + gerais no SaH)
export function poderesParaFicha(f) {
  return poderesDisponiveis(f).filter(p => {
    if (p.classe === f.classe || p.classe === 'todas') return true;
    if (f.modo === 'sah' && (p.classe === 'geral' || VIRARAM_GERAIS.includes(p.id))) return true;
    return false;
  });
}

// Poderes de OUTRAS classes (Especialista Diletante / Expansão de Conhecimento), em ordem alfabética
export function poderesDeOutrasClasses(f) {
  return poderesDisponiveis(f).filter(p => ['combatente', 'especialista', 'ocultista'].includes(p.classe) && p.classe !== f.classe)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
}

// ---------- Gastar PE/PD numa rolagem (passo 9) ----------
// Devolve as opções que a ficha tem para uma perícia ou um ataque. Cada opção:
// { id, nome, custo, bonus (soma fixa), dados (+D), dadoExtra ('1d6'), danoPor5 (Ataque Especial), maxPassos, nota }
export function periciaComAtributo(f, d, id, atributo) {
  const p = d.PER[id];
  if (!p || !Object.hasOwn(d.atributosEfetivos, atributo) || atributo === p.atrUsado) return p;
  const condicao = piorCondicao(d, atributo, id), ajuste = p.ajuste + d.ajusteDados[atributo] - d.ajusteDados[p.atrUsado] + condicao.v - p.condicao.v;
  const rabugento = temPeso(f, 'rabugento') && id !== 'intimidacao';
  const bonus = p.bonus + (d.bonusAtributo?.[atributo] || 0) - (d.bonusAtributo?.[p.atrUsado] || 0) + (rabugento ? 5 * (Number(p.atrUsado === 'pre') - Number(atributo === 'pre')) : 0);
  const valorAtr = d.atributosEfetivos[atributo];
  return { ...p, extra: d.extraAtributo?.[atributo] || '', atrUsado: atributo, valorAtr, ajuste, condicao, bonus, dados: dadosDoTeste(valorAtr, ajuste) };
}

// ---------- Rolar de novo (Afortunado e parecidos) ----------
// rolagem: { valores (se for teste de d20), tipo, pericia, arma (dano de arma), rotulo }. Cada opção:
//   dado: 'd20' ou 'outros' (até o valor `ate`), com max dados por rolagem ou todos de uma vez · teste: rola o teste inteiro de novo (com: usando outra perícia)
//   melhor: fica com o melhor (senão, vale o novo) · abre: a janela abre sozinha quando sai um dado que serve · falha: só depois de falhar · uso: onde contar o uso
const RESISTENCIAS = ['fortitude', 'reflexos', 'vontade'];
export function opcoesRerrolar(f, d, rolagem) {
  const ops = [], teste = !!rolagem.valores, per = rolagem.tipo === 'teste' ? rolagem.pericia : '', dano = !teste && (rolagem.arma || /^DANO/.test(rolagem.rotulo || ''));
  const par = id => f.paranormais.find(p => p.id === id), poder = id => f.poderes.some(p => p.id === id), trilha = (id, n) => temTrilha(f, id, n);
  const op = (id, nome, custo, regra, mais) => ops.push({ id, nome, custo: custo && custo + d.custoCondicao, regra, max: 1, ...mais });
  const afortunado = par('afortunado'), percepcao = par('percepcao-paranormal'), apatia = par('apatia-herege');
  if (afortunado && !teste) op('afortunado', 'Afortunado', 0, 'Uma vez por rolagem, role de novo um dado que deu 1 (menos d20).', { dado: 'outros', ate: 1, abre: true });
  if (afortunado?.afinidade && teste) op('afortunado-d20', 'Afortunado (afinidade)', 0, 'Uma vez por teste, role de novo um d20 que deu 1.', { dado: 'd20', ate: 1, abre: true });
  if (percepcao && per) op('percepcao-paranormal', 'Percepção Paranormal', 0, `Ao procurar pistas em cena de investigação, role de novo ${percepcao.afinidade ? 'até dois d20' : 'um d20'} abaixo de 10. Vale o novo.`, { dado: 'd20', ate: 9, max: percepcao.afinidade ? 2 : 1, abre: per === 'investigacao' });
  if (par('zona-dos-sussurros')?.afinidade && rolagem.arma) op('zona-dos-sussurros', 'Zona dos Sussurros (afinidade)', 0, 'Se o alvo está desprevenido (corpo a corpo ou alcance curto) ou flanqueado, role de novo os dados que deram 1 ou 2. Fica o melhor.', { dado: 'outros', ate: 2, todos: true, melhor: true, abre: true });
  const relogio = f.itens.find(i => i.nome === 'Relógio de Arnaldo' && i.qtd > 0);
  if (relogio) op('relogio-de-arnaldo', 'Relógio de Arnaldo', 1 + relogio.usosDia, 'Uma vez por rodada, role de novo um dado que deu 1. O custo sobe 1 a cada uso no dia.', { dado: teste ? 'd20' : 'outros', ate: 1, abre: true, uso: { item: relogio.uid } });
  if (teste && trilha('perseverante', 2)) op('solucoes-improvisadas', 'Soluções Improvisadas', 2, 'Uma vez por teste, role de novo um dos d20. Fica o melhor.', { dado: 'd20', ate: 20, melhor: true });
  const refaz = (id, nome, custo, regra, mais = {}) => op(id, nome, custo, regra, { teste: true, ...mais });
  if (per) {
    const com = id => ({ dados: d.PER[id].dados, bonus: d.PER[id].bonus }), mateiro = ORIGEM[origemAtiva(f) && ORIGEM[f.origem]?.gasto?.rerrolar ? f.origem : poder('flashback') ? f.escolhas.flashback : ''];
    if (mateiro?.gasto?.rerrolar && mateiro.gasto.pericias.includes(per)) refaz('origem', mateiro.poder, mateiro.gasto.custo, 'Role o teste de novo. Fica o melhor.', { melhor: true });
    if (trilha('agente-secreto', 8) && ['diplomacia', 'enganacao'].includes(per)) refaz('o-sorriso', 'O Sorriso', 2, 'Quando falhar, role o teste de novo. Vale o novo.', { falha: true });
    if (trilha('exorcista', 8) && RESISTENCIAS.includes(per)) refaz('poder-da-fe', 'Poder da Fé', 2, 'Quando falhar, repita a resistência usando Religião. Vale o novo.', { falha: true, com: com('religiao') });
    if (poder('resposta-rapida') && per === 'percepcao') refaz('resposta-rapida', 'Resposta Rápida', 2, 'Quando falhar para não ficar desprevenido, role de novo usando Reflexos.', { falha: true, com: com('reflexos') });
    if (apatia && per === 'vontade') refaz('apatia-herege', 'Apatia Herege', 2, `Contra uma condição de medo, role de novo. ${apatia.afinidade ? 'Fica o melhor.' : 'Vale o novo. Decida antes de o mestre dizer o resultado.'}`, { melhor: !!apatia.afinidade });
    if (RESISTENCIAS.includes(per) && f.protecoes.some(p => p.vestida && p.mods.includes('mal-profetica'))) refaz('mal-profetica', 'Proteção Profética', 2, 'Role a resistência de novo. Vale o novo.');
  }
  for (const a of aliadosDaFicha(f).filter(a => a.ajuda)) {
    const ali = (nome, serve, mais) => { const h = a.habilidades.find(x => x.nome === nome); if (h && serve) op(`aliado-${a.uid}-${semAcento(nome)}`, `${a.nome}: ${nome}`, h.custo, h.nota, mais); };
    if (a.tipoNome === 'Jae-Yoon') ali('Figura Influente', ['diplomacia', 'enganacao', 'intimidacao'].includes(per), { teste: true, melhor: true });
    ali('Direção da Stella', per === 'pilotagem', { teste: true, falha: true });
    ali('Alertar Perigo', RESISTENCIAS.includes(per), { teste: true });
    ali('Prestar Ajuda', per && [a.item?.pericia, a.item?.periciaExtra].includes(per), { teste: true });
    ali('Porrada Rítmica', dano, { dado: 'outros', ate: 2, todos: true, abre: true });
    if (a.tipoNome === 'Alê' && teste && !f.usosCena[`rerrolar:${a.uid}`]) op(`aliado-${a.uid}`, a.nome, 0, 'Uma vez por cena, role um teste de novo. Fica o melhor.', { teste: true, melhor: true, uso: { cena: `rerrolar:${a.uid}` } });
  }
  return ops;
}
// Tudo o que foi escolhido para gastar numa rolagem (janela "Gastar PE" ou macro), somado e com nome. divisao: "2:1" = 2 passos do Ataque Especial no ataque e 1 no dano
export function somarGastos(escolhidos, divisao = '0:0') {
  const g = { custo: 0, minimo: 0, bonus: 0, dados: 0, margem: 0, mult: 0, extras: [], nomes: [], cobrar: [], dano: [], ataque: { dados: [], bonus: [] }, notas: [] };
  const pagar = (nome, custo, minimo = custo) => { g.custo += custo; g.minimo = Math.max(g.minimo, minimo); g.cobrar.push([nome, custo]); };
  for (const o of escolhidos) {
    if (o.maxPassos) {
      const pedido = divisao.split(':').map(Number), at = Math.min(pedido[0], o.maxPassos), dn = Math.min(pedido[1], o.maxPassos - at); if (!at && !dn) continue;
      pagar(o.nome, o.custoPorPassos(at + dn), o.custoPorPassos(1));
      if (at) { g.bonus += at * o.valorPasso; g.ataque.bonus.push([o.nome, at * o.valorPasso]); }
      if (dn) g.dano.push({ nome: o.nome, f: String(dn * o.valorPasso) });
      g.nomes.push(`${o.nome}: ${[at && `+${at * o.valorPasso} ataque`, dn && `+${dn * o.valorPasso} dano`].filter(Boolean).join(', ')}`);
      continue;
    }
    const nome = o.nome.replace(/ \(.*\)$/, '');
    pagar(nome, o.custo); g.nomes.push(nome);
    for (const k of ['bonus', 'dados', 'margem', 'mult']) g[k] += o[k] || 0;
    for (const k of ['troca', 'atr', 'caos', 'carga', 'assassinar', 'tipo']) if (o[k]) g[k] = o[k];
    if (o.bonus) g.ataque.bonus.push([nome, o.bonus]);
    if (o.dados) g.ataque.dados.push([nome, o.dados]);
    if (o.dadoExtra) g.extras.push(o.dadoExtra);
    if (o.dano) g.dano.push({ nome, f: o.dano });
    if (o.nota) g.notas.push(`${nome}: ${o.nota}.`);
  }
  return g;
}
export const somarPartes = (formula, partes) => formula + partes.map(p => '+' + p.f).join('');
// O ataque (de derivar) já com o que foi escolhido
export const comGastos = (a, g) => ({ ...a, dados: somarDados(a.dados, g.dados), bonus: a.bonus + g.bonus, margem: Math.max(2, a.margem - g.margem), mult: a.mult + g.mult, formula: somarPartes(a.formula, g.dano), partes: [...a.partes, ...g.dano],
  partesAtaque: { dados: [...a.partesAtaque.dados, ...g.ataque.dados], bonus: [...a.partesAtaque.bonus, ...g.ataque.bonus] } });
// Infiltrador (LR p. 30) e quem ganhou a habilidade por Versatilidade, por Multifacetado ou da aliada Jae-Yoon (AS02 p. 53). O PE só é gasto quando o ataque acerta.
export function ataqueFurtivo(f, d) {
  const tem = temTrilha(f, 'infiltrador', 2), jae = aliadosDaFicha(f).some(a => a.ajuda && a.id === 'hexatombe-jae-yoon');
  if (!tem && !jae) return null;
  const d8 = f.poderes.some(x => x.id === 'assassinato-furtivo'), dobro = f.efeitos.some(e => e.ef?.assassinar); // Assassinato Furtivo (AS02 p. 53): +1d6, ou d8 no lugar do d6
  const dados = ((trilhaLiberada(f, 20) ? 4 : trilhaLiberada(f, 13) ? 3 : trilhaLiberada(f, 8) ? 2 : 1) + (d8 ? 1 : 0) + (tem && jae ? 1 : 0)) * (dobro ? 2 : 1);
  return { dados, d8, dobro, assassinar: temTrilha(f, 'infiltrador', 13), dt: 10 + d.limitePE + d.atributosEfetivos.agi,
    usado: f.gastosPE.some(g => g.nome === 'Ataque Furtivo' && g.turno === f.numTurno && g.cena === f.numCena) };
}
export const textoAssassinar = g => `Até o fim do seu próximo turno, o primeiro Ataque Furtivo que causar dano a ele dobra os dados furtivos (+${g.dados * (g.dobro ? 1 : 2)}d6), e o alvo faz Fortitude DT ${g.dt}: se falhar, fica inconsciente ou morrendo, à sua escolha.`;
export function opcoesGasto(f, d, alvo) {
  const ops = [];
  const n = d.nivel, patentes = temOpcional(f, 'patentes');
  if (alvo.tipo === 'pericia') {
    const p = periciaComAtributo(f, d, alvo.id, alvo.atr);
    if (f.classe === 'especialista' && herdaBase(f)) {
      if (p.grau === 0) {
        ops.push({ id: 'ecletico', nome: 'Eclético', custo: 2, bonus: 5, nota: 'faz o teste como treinado' });
        const engenhosidade = patentes ? false : n >= 8;
        if (engenhosidade) ops.push({ id: 'engenhosidade', nome: 'Eclético + Engenhosidade', custo: 4, bonus: 10, nota: 'como veterano' });
        if (engenhosidade && n >= 15) ops.push({ id: 'engenhosidade-expert', nome: 'Eclético + Engenhosidade (expert)', custo: 6, bonus: 15, nota: 'como expert' });
      }
      if (f.escolhas.perito.includes(p.id) && p.grau >= 1) {
        const passo = patentes ? Math.max(0, d.patente.n - 2) : n >= 17 ? 3 : n >= 11 ? 2 : n >= 5 ? 1 : 0;
        const custo = (patentes ? 1 : 2) + passo;
        ops.push({ id: 'perito', nome: 'Perito', custo, dadoExtra: ['1d6', '1d8', '1d10', '1d12'][passo] });
      }
    }
    if (['sobrevivente', 'mundano'].includes(f.classe)) ops.push({ id: 'empenho', nome: 'Empenho', custo: 1, bonus: 2 });
    if (f.trilha === 'esperto' && trilhaLiberada(f, 4) && f.escolhas.perito.includes(p.id) && p.grau >= 1) ops.push({ id: 'entendido', nome: 'Entendido', custo: 1, dadoExtra: '1d4' });
    const temPoder = id => f.poderes.some(x => x.id === id), origens = [origemAtiva(f) && f.origem, temPoder('flashback') && f.escolhas.flashback].filter(id => ORIGEM[id]); // a própria e a do Flashback
    // trocar a perícia do teste (origens) e usar Intelecto como base (Conhecimento Aplicado / Prático)
    for (const t of TROCAS_PERICIA) {
      const [tipo, id] = t.fonte.split(':');
      if (tipo === 'origem' && !origens.includes(id)) continue;
      if (t.para === p.id || (t.de && !t.de.includes(p.id))) continue;
      ops.push({ id: 'troca-' + t.para, nome: `${t.nome}: usar ${PERICIA[t.para].nome}`, custo: t.custo, troca: t.para, nota: t.nota || '' });
    }
    const pratico = temTrilha(f, 'bibliotecario', 2);
    if ((temPoder('conhecimento-aplicado') || pratico) && p.atrUsado !== 'int' && !['luta', 'pontaria'].includes(p.id))
      ops.push({ id: 'atr-int', nome: pratico ? 'Conhecimento Prático: usar Intelecto' : 'Conhecimento Aplicado: usar Intelecto', custo: pratico && temPoder('conhecimento-aplicado') ? 1 : 2, atr: 'int' });
    if (temPoder('maos-firmes') && p.id === 'furtividade') ops.push({ id: 'maos-firmes', nome: 'Mãos Firmes', custo: 2, dados: 1, nota: 'esconder-se ou mexer em objetos' });
    if (temPoder('minha-dor-me-impulsiona') && ['acrobacia', 'atletismo', 'furtividade'].includes(p.id) && d.atual.pv <= d.pv - 5) ops.push({ id: 'minha-dor', nome: 'Minha Dor me Impulsiona', custo: 1, dadoExtra: '1d6' });
    origens.forEach((id, i) => {
      const g = ORIGEM[id].gasto;
      if (g && !g.rerrolar && (!g.atr || g.atr.includes(p.atrUsado)) && (!g.pericias || g.pericias.includes(p.id)) && !(g.exceto || []).includes(p.id))
        ops.push({ id: i ? 'flashback' : 'origem', nome: ORIGEM[id].poder, custo: g.custo, bonus: g.bonus, nota: g.nota || '' });
    });
    if (p.id === 'vontade' && usaPD(f) && origens.includes('vitima')) ops.push({ id: 'cicatrizes', nome: 'Cicatrizes Psicológicas', custo: 0, dados: 1, nota: 'só contra efeitos de medo' });
    if (temPoder('papinho-sedutor') && p.atrUsado === 'pre') ops.push({ id: 'papinho', nome: 'Papinho Sedutor', custo: 1, bonus: 5, nota: 'para seduzir alguém' });
    if (temTrilha(f, 'criptologista', 8) && p.id === 'ocultismo') ops.push({ id: 'caligrafia', nome: 'Caligrafia Eficiente', custo: 0, bonus: 5, nota: 'só para identificar rituais' });
    if (temTrilha(f, 'maledictologo', 2) && p.id === 'ocultismo') ops.push({ id: 'identificacao-macabra', nome: 'Identificação Macabra', custo: 1, dadoExtra: '1d10', nota: 'identificar item amaldiçoado ou ritual' });
  }
  if (alvo.tipo === 'ataque') {
    const a = d.ataques[alvo.i];
    if (f.classe === 'combatente' && herdaBase(f)) {
      const max = patentes ? Math.max(1, d.patente.n - 1) : n >= 17 ? 4 : n >= 11 ? 3 : n >= 5 ? 2 : 1;
      const dobra = f.trilha === 'guerreiro' && trilhaLiberada(f, 20) && a.uso === 'corpo';
      ops.push({ id: 'ataque-especial', nome: 'Ataque Especial', maxPassos: max, custoPorPassos: k => (patentes ? k : k + 1), valorPasso: dobra ? 10 : 5, nota: dobra ? 'Potência Máxima: já com os bônus dobrados.' : '' });
    }
    const temPoderA = id => f.poderes.some(x => x.id === id);
    // Especialista em Matar (AS02): +4 no ataque ou dano por passo; 2 PE (+4), NEX 25% 3 PE (+8), 55% 4 PE (+12), 85% 5 PE (+16)
    if (temPoderA('especialista-em-matar') && !ops.some(o => o.id === 'ataque-especial'))
      ops.push({ id: 'ataque-especial', nome: 'Especialista em Matar', maxPassos: n >= 17 ? 4 : n >= 11 ? 3 : n >= 5 ? 2 : 1, custoPorPassos: k => k + 1, valorPasso: 4 });
    if (temPoderA('tiro-intuitivo') && a.uso !== 'corpo') ops.push({ id: 'tiro-intuitivo', nome: 'Tiro Intuitivo', custo: 0, margem: 2, nota: 'ataque à distância sem mirar' },
      { id: 'tiro-intuitivo-pe', nome: 'Tiro Intuitivo: crítico', custo: 2, mult: 1, nota: 'junto com o Tiro Intuitivo; se acertar, ignora até 10 de RD' });
    // Técnica Secreta e Técnica Sublime (LR p. 25): só com a arma favorita, 2 PE por efeito
    if (a?.favorita && temTrilha(f, 'aniquilador', 8)) { const tecnica = (id, nome, mais) => ops.push({ id: `tecnica-${id}`, nome: `Técnica Secreta: ${nome}`, custo: 2, ...mais });
      tecnica('amplo', 'Amplo', { nota: 'atinge mais um alvo adjacente ao original, com o mesmo teste' }); tecnica('destruidor', 'Destruidor', { mult: 1 });
      if (temTrilha(f, 'aniquilador', 13)) { tecnica('letal', 'Letal', { margem: 2 }); tecnica('letal-2', 'Letal, segunda vez', { margem: 3, nota: 'junto com Letal: +5 no total' }); tecnica('perfurante', 'Perfurante', { nota: 'ignora até 5 de RD do alvo' }); } }
    if (f.trilha === 'durao' && trilhaLiberada(f, 4)) ops.push({ id: 'pancada', nome: 'Pancada Forte', custo: 1, dados: 1 });
    for (const m of new Set(modsDe(a || {}))) if (m.usar) ops.push({ id: m.id, nome: `Maldição ${m.nome}`, ...m.usar });
    const furtivo = ataqueFurtivo(f, d);
    if (furtivo?.assassinar && !furtivo.dobro) ops.push({ id: 'assassinar', nome: 'Assassinar', custo: 3, assassinar: true, nota: `Antes de atacar, gaste a ação de movimento para analisar um alvo em alcance curto. ${textoAssassinar(furtivo)}` });
  }
  const temPar = id => f.paranormais.some(x => x.id === id);
  if (temPar('valer-se-do-caos')) ops.push({ id: 'caos', nome: 'Valer-se do Caos', custo: 0, dados: 1, caos: f.paranormais.some(x => x.id === 'valer-se-do-caos' && x.afinidade) ? 2 : 5, nota: 'se falhar ou o dado extra sair baixo, perde 1d4 de Sanidade' });
  if (temPar('antecipar-vitalidade')) {
    const max = f.atributos.vig + (f.paranormais.some(x => x.id === 'antecipar-vitalidade' && x.afinidade) ? 2 : 0);
    if (f.cargasAntecipacao < max) ops.push({ id: 'antecipar', nome: `Antecipar Vitalidade (${f.cargasAntecipacao}/${max} cargas)`, custo: 0, dados: 1, carga: true });
  }
  return ops;
}
