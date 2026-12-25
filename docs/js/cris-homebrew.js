// cris-homebrew.js — traz homebrews do C.R.I.S. (encerrou em 23/12/2026) pelo link ou pela cópia .json, e de uma ficha daqui.
import { ARMAS, ELEMENTOS, ITEM_INFO, ITENS_CATALOGO, PROTECOES, TIPOS_DANO } from './catalogo.js?v=0.84.1';
import { AMALDICOADOS } from './amaldicoados.js?v=0.84.1';
import { achar, buscarDocumento, categoria, chave, imagemCopiada, linhas, lista, modsEmTexto, num, semHtml, urlFoto } from './cris.js?v=0.84.1';
import { CLASSES } from './catalogo.js?v=0.84.1';
import { faltaDizer } from './natureza.js?v=0.84.1';
import { propsDaArma } from './regras.js?v=0.84.1';
import { JEITOS_ARMA, abrirForm, fichaDestino, formulaCerta, irPara, linhasDados, modificacoesDosItens, normalizarHomebrew, perguntarEspecie, receber } from './homebrew.js?v=0.84.1';
import { abrirModal } from './rolagem.js?v=0.84.1';
import { baixarArquivo, comSinal, esc, escolherArquivo, reduzirImagem } from './util.js?v=0.84.1';

const GRUPOS = { habilidade: 'homebrewPowers', ritual: 'homebrewRituals', item: 'homebrewItems', ameacas: 'homebrewCreatures' };
export const TIPO_COPIA_HB = 'cris-homebrews';
// "…/homebrews/ritual/<id>" → { grupo, id }. Só o código, sem o endereço: grupo vazio (procura nos quatro)
export function linksDoTexto(t) {
  const r = new Map();
  for (const m of String(t || '').matchAll(/(?:homebrews\/(habilidade|ritual|item|ameacas)\/)?(?<![A-Za-z0-9])([A-Za-z0-9]{20})(?![A-Za-z0-9])/g)) if (!r.has(m[2])) r.set(m[2], { grupo: m[1] || '', id: m[2] });
  return [...r.values()].slice(0, 60);
}
async function buscar({ grupo, id }) {
  let erro;
  for (const g of grupo ? [grupo] : Object.keys(GRUPOS)) try {
    const dados = await buscarDocumento(GRUPOS[g], id);
    if (dados.private) throw new Error('homebrew privado no C.R.I.S.');
    delete dados.uid; delete dados.pictureFullPath; // identificador da conta do dono: não serve para nada aqui
    return { grupo: g, dados };
  } catch (e) { erro = e; if (e.status !== 404) break; }
  throw erro.status === 404 ? new Error('homebrew não encontrado: confira se o link é de um homebrew') : erro;
}

// ---------- converter ----------
const texto = v => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const semTraco = v => { const t = texto(v); return t === '-' ? '' : t; };
const elemento = v => ELEMENTOS.find(e => chave(v).includes(e.id))?.id || (/^varia/.test(chave(v)) ? 'variavel' : '');
const tipoDano = v => Object.keys(TIPOS_DANO).find(t => chave(TIPOS_DANO[t]) === chave(v)) || '';
const maiuscula = s => s && s[0].toUpperCase() + s.slice(1);
const danos = v => lista(v).map(x => [texto(x.value), texto(x.damageType).toLowerCase()].filter(Boolean).join(' ')).filter(Boolean).join(' + ');
const IGNORAR = ['id', 'uid', 'name', 'description', 'itemType', 'tag', 'hasAutomation', 'isAutomationOn', 'automationId', 'isDefault', 'private', 'equipped', 'mods', 'pictureURL', 'pictureFullPath', 'sheetPictureURL', 'sheetPictureFullPath', 'fullPictureURL', 'fullPictureFullPath', 'element', 'category', 'slots'];
// O que o C.R.I.S. tinha e aqui não tem campo: vai escrito, para nada sumir calado
function sobras(c, usados, conferir) {
  const l = Object.entries(c).filter(([k, v]) => !IGNORAR.includes(k) && !usados.includes(k) && v !== '' && v != null && v !== false && (typeof v !== 'object' || Object.keys(v).length))
    .map(([k, v]) => `${k}: ${semHtml(typeof v === 'object' ? JSON.stringify(v) : v)}`);
  if (l.length) conferir.push('há dados sem campo próprio aqui: ficaram no fim do texto');
  return l.length && `Outros dados do C.R.I.S.:\n${l.join('\n')}`;
}
function dado(v, nome, conferir, notas, max = 40) {
  const t = semTraco(v).replace(/\s+/g, ''); if (!t || t === '0') return '';
  if (t.length <= max && formulaCerta(t)) return t;
  conferir.push(`${nome}: "${texto(v)}" não é uma fórmula daqui`); notas.push(`${nome} no C.R.I.S.: ${texto(v)}`); return '';
}
const comTexto = (h, notas, conferir) => {
  const t = linhas(h.texto, ...notas);
  if (t.length > 20000) conferir.push('o texto passou de 20 mil caracteres e foi cortado');
  return normalizarHomebrew({ ...h, texto: t });
};
export function converterHomebrew({ grupo, dados: c, foto = '' }) {
  const conferir = [], notas = [], nome = texto(c.name) || 'Homebrew', base = { nome, texto: semHtml(c.description), imagem: foto, tags: 'C.R.I.S.' };
  const cat = String(categoria(c.category)), comum = { categoria: cat, espacos: num(c.slots) }, mods = modsEmTexto(c);
  if (mods) { notas.push(mods); conferir.push('confira se as modificações já estão somadas nos números'); }
  let tipo, dados, usados;
  if (grupo === 'ritual') {
    tipo = 'Ritual'; usados = ['circle', 'execution', 'range', 'area', 'target', 'effect', 'duration', 'save', 'normalDice', 'discenteDice', 'verdadeiroDice'];
    const el = elemento(c.element); if (!el) conferir.push(`elemento "${texto(c.element)}" não reconhecido`);
    dados = { elemento: el || 'variavel', circulo: String(num(c.circle) || 1), execucao: texto(c.execution), alcance: semTraco(c.range), alvo: semTraco(c.target), area: semTraco(c.area), duracao: semTraco(c.duration), resistencia: semTraco(c.save),
      formula: dado(c.normalDice, 'Dados da forma básica', conferir, notas), formulaDiscente: dado(c.discenteDice, 'Dados da forma discente', conferir, notas), formulaVerdadeiro: dado(c.verdadeiroDice, 'Dados da forma verdadeira', conferir, notas) };
    for (const [k, v, max] of [['Alvo', dados.alvo, 38], ['Área', dados.area, 38], ['Execução', dados.execucao, 40], ['Alcance', dados.alcance, 40], ['Duração', dados.duracao, 40], ['Resistência', dados.resistencia, 60]]) if (v.length > max) { notas.push(`${k}: ${v}`); conferir.push(`${k.toLowerCase()} não coube no campo: inteiro no texto`); }
    if (semTraco(c.effect)) notas.push(`Efeito: ${semHtml(c.effect)}`);
  } else if (grupo === 'habilidade') { tipo = 'Habilidade'; dados = { custo: '' }; usados = []; if (elemento(c.element)) notas.push(`Elemento: ${texto(c.element)}.`);
  } else if (c.itemType === 'weapon') {
    tipo = 'Arma'; usados = ['proficiencie', 'type', 'handling', 'damage', 'secondaryDamage', 'secondaryDamageType', 'aditionalDamage', 'criticalRange', 'criticalMult', 'range', 'damageType', 'ammunition', 'ammunitionName', 'attackBonus'];
    const extra = lista(c.aditionalDamage), sec = [typeof c.secondaryDamage === 'object' ? c.secondaryDamage?.value : c.secondaryDamage, ...extra.map(e => e.value)].map(texto).filter(v => v && v !== '0' && v !== '-').join('+');
    const nomeSec = c.secondaryDamageType || c.secondaryDamage?.damageType || extra[0]?.damageType || '', td = tipoDano(c.damageType);
    if (!td && semTraco(c.damageType)) { notas.push(`Tipo de dano no C.R.I.S.: ${texto(c.damageType)}.`); conferir.push(`tipo de dano "${texto(c.damageType)}" não existe em arma daqui`); }
    if (extra.length > 1) notas.push(`Danos extras: ${danos(extra)}.`);
    dados = { ...comum, uso: /disparo/i.test(c.type) ? 'disparo' : /arremesso/i.test(c.type) ? 'arremesso' : /fogo/i.test(c.type) ? 'fogo' : 'corpo', prof: /pesada/i.test(c.proficiencie) ? 'pesadas' : /t[aá]tica/i.test(c.proficiencie) ? 'taticas' : 'simples',
      dano: dado(c.damage, 'Dano', conferir, notas, 18), tipo: td || 'C', danoSec: dado(sec, 'Dano secundário', conferir, notas, 18), tipoSec: tipoDano(nomeSec) || elemento(nomeSec), margem: num(c.criticalRange) || 20, mult: num(c.criticalMult) || 2,
      alcance: semTraco(c.range), maos: /duas/i.test(c.handling) ? '2' : '1', municao: texto(c.ammunition?.name || c.ammunitionName), bonusAtaque: num(c.attackBonus) };
  } else if (c.itemType === 'protection') { tipo = 'Proteção'; usados = ['defense']; dados = { ...comum, defesa: num(c.defense), rd: 0, peso: /escudo/i.test(nome) ? 'escudo' : /pesad/i.test(`${nome} ${base.texto}`) ? 'pesada' : 'leve' }; conferir.push(`o C.R.I.S. não diz se é leve, pesada ou escudo: entrou como ${dados.peso}`);
  } else if (c.itemType === 'ammunition') { tipo = 'Munição'; usados = []; dados = comum;
  } else if (c.itemType === 'cursedItem') { tipo = 'Item amaldiçoado'; usados = []; const el = elemento(c.element); dados = { ...comum, elemento: el }; if (!el) conferir.push(`elemento "${texto(c.element)}" não reconhecido`);
  } else { tipo = 'Item'; usados = []; dados = comum; if (texto(c.tag)) notas.push(`Tipo no C.R.I.S.: ${texto(c.tag)}.`); }
  const resto = sobras(c, usados, conferir); if (resto) notas.push(resto);
  return { homebrew: comTexto({ ...base, tipo, dados }, notas, conferir), conferir };
}
const TESTES = [['perception', 'percepcao', 'Percepção', 'pre'], ['initiative', 'iniciativa', 'Iniciativa', 'dex'], ['fortitude', 'fortitude', 'Fortitude', 'con'], ['reflex', 'reflexos', 'Reflexos', 'dex'], ['will', 'vontade', 'Vontade', 'pre']];
export function converterAmeaca({ dados: c, foto = '', fotoInteira = '' }, normalizarAmeaca) {
  const conferir = [], notas = [], ataques = [], blocos = [], at = c.attributes || {};
  const el = elemento(c.element), tipo = { criatura: 'Criatura paranormal', pessoa: 'Pessoa', animal: 'Animal', cultista: 'Cultista' }[chave(c.creatureType)] || 'Outro';
  if (tipo === 'Outro' && c.creatureType) notas.push(`Tipo no C.R.I.S.: ${texto(c.creatureType)}`);
  const dif = TESTES.filter(([k, , , a]) => c.skills?.[k] && num(c.skills[k].rollNumber) !== num(at[a]));
  if (dif.length) { notas.push(`Dados dos testes no C.R.I.S.: ${dif.map(([k, , n]) => `${n} ${num(c.skills[k].rollNumber)}d20${comSinal(num(c.skills[k].rollBonus))}`).join(', ')}`); conferir.push('alguns testes rolavam outra quantidade de dados: está nas notas'); }
  if (lista(c.extraSkills).length) blocos.push(`PERÍCIAS\n${lista(c.extraSkills).map(s => `${texto(s.name)} ${num(s.rollNumber)}d20${comSinal(num(s.rollBonus))}`).join(', ')}`);
  for (const x of lista(c.powers)) blocos.push(linhas(texto(x.name).toUpperCase(), semHtml(x.description)));
  for (const x of lista(c.actions)) {
    const extras = [], quando = texto(x.type);
    for (const a of lista(x.attacks)) {
      const f = lista(a.damage).map(d => texto(d.value).replace(/\s+/g, '')).filter(Boolean).join('+'), vezes = num(a.numberOfAttacks), ok = /^[0-9d+-]{1,30}$/i.test(f) && formulaCerta(f), n = num(a.rollNumber);
      const linha = `${vezes > 1 ? `${vezes}× ` : ''}${texto(a.name) || 'Ataque'}: ${n}d20${comSinal(num(a.rollBonus))}, dano ${danos(a.damage) || '—'}, crítico ${num(a.criticalRange) || 20}/x${num(a.criticalMult) || 2}${semTraco(a.range) && `, alcance ${texto(a.range)}`}`;
      if (!ok || n < 1 || n > 10 || ataques.length >= 12) { extras.push(`Ataque ${linha}`); conferir.push(`ataque "${texto(a.name)}" ficou só no texto das habilidades`); continue; }
      ataques.push({ nome: texto(a.name) || 'Ataque', dados: n, bonus: num(a.rollBonus), dano: f, margem: num(a.criticalRange) || 20, mult: num(a.criticalMult) || 2, nota: [vezes > 1 && `${vezes} ataques`, quando && `ação ${quando}`, semTraco(a.range), lista(a.damage).map(d => texto(d.damageType).toLowerCase()).filter(Boolean).join(' e ')].filter(Boolean).join(' · ') });
    }
    if (lista(x.tests).length) extras.push(`Teste: ${lista(x.tests).map(s => `${texto(s.skillName)} DT ${num(s.dt)}${s.reduceEffect ? ' reduz' : ' evita'}${lista(s.damage).length ? ` (${danos(s.damage)})` : ''}`).join('; ')}`);
    if (lista(x.automaticDamage).length) extras.push(`Dano sem teste: ${danos(x.automaticDamage)}`);
    if (lista(x.macros).length) extras.push(`Rolagens: ${lista(x.macros).map(m => texto(m.value)).join(', ')}`);
    const d = semHtml(x.description); if (d || extras.length) blocos.push(linhas(`${texto(x.name).toUpperCase()}${quando ? ` (ação ${quando})` : ''}`, d, ...extras));
  }
  const tipos = v => (Array.isArray(v) ? v.map(texto).filter(Boolean) : []), imune = [...tipos(c.imunidades), texto(c.imunidadesAditional)].filter(Boolean).join(', ');
  const usados = ['vd', 'creatureType', 'creatureSize', 'skills', 'defense', 'pvMax', 'pvCurrent', 'attributes', 'movement', 'altMovements', 'extraSkills', 'perceptionType', 'presencaPerturbadora', 'resistencias', 'vulnerabilidades', 'imunidades', 'imunidadesAditional', 'powers', 'actions', 'secondaryElements', 'enigmaDoMedo'];
  const resto = sobras(c, usados, conferir); if (resto) notas.push(resto);
  const a = { nome: texto(c.name), tipo, elemento: el, elementos: [...new Set([el, ...tipos(c.secondaryElements).map(elemento)])].filter(Boolean), vd: c.vd, tamanho: maiuscula(texto(c.creatureSize)), pv: num(c.pvMax) || num(c.pvCurrent), defesa: c.defense,
    desl: c.movement == null ? '' : `${num(c.movement)}m`, deslAlt: lista(c.altMovements).map(m => `${texto(m.title)} ${num(m.value)}m`).join(', '), atributos: { agi: at.dex, for: at.str, int: at.int, pre: at.pre, vig: at.con },
    ...Object.fromEntries(TESTES.map(([k, n]) => [n, num(c.skills?.[k]?.rollBonus)])), resistencias: [Object.entries(c.resistencias || {}).filter(([, v]) => num(v) > 0).map(([k, v]) => `${k} ${v}`).join(', '), imune && `imune a ${imune}`].filter(Boolean).join('; '),
    vulnerabilidades: tipos(c.vulnerabilidades).join(', '), sentidos: texto(c.perceptionType), presenca: { dt: c.presencaPerturbadora?.dt, dano: texto(c.presencaPerturbadora?.dice).replace(/\s+/g, ''), nex: c.presencaPerturbadora?.nex },
    ataques, habilidades: blocos.join('\n\n'), enigma: semHtml(c.enigmaDoMedo), descricao: semHtml(c.description), notas: notas.join('\n'), imagem: foto, imagemInteira: fotoInteira };
  const ameaca = normalizarAmeaca(a);
  for (const [k, n] of [['habilidades', 'as habilidades'], ['enigma', 'o enigma de medo'], ['descricao', 'a descrição'], ['notas', 'as notas'], ['resistencias', 'as resistências']]) if (a[k].length > ameaca[k].length) conferir.push(`não coube tudo: ${n} foi cortado(a) em ${ameaca[k].length} caracteres`);
  for (const [k, n] of [['vd', 'VD'], ['pv', 'PV'], ['defesa', 'Defesa']]) if (num(a[k]) !== ameaca[k]) conferir.push(`${n}: ${num(a[k])} no C.R.I.S., ${ameaca[k]} aqui`);
  for (const k of Object.keys(a.atributos)) if (num(a.atributos[k]) !== ameaca.atributos[k]) conferir.push(`${k.toUpperCase()}: ${num(a.atributos[k])} no C.R.I.S., ${ameaca.atributos[k]} aqui`);
  return { ameaca, conferir };
}

// ---------- o que é próprio numa ficha daqui → homebrews ----------
const LUGAR = { Ritual: 'rituais', Arma: 'armas', Proteção: 'protecoes', Habilidade: 'habilidadesProprias', Poder: 'poderes', Classe: 'classePropria', Trilha: 'trilhaPropria', Origem: 'origemPropria', Condição: 'marcadores' };
// As linhas que o próprio site escreve na anotação ao pôr na ficha: saem do texto (e voltam para o campo) para não repetir
const semGeradas = t => String(t || '').replace(/^(Dano secundário: .*\.|Munição( para: .*)?\.|Item amaldiçoado de .*\.)(\n|$)/gm, '');
export function homebrewsDaFicha(f) {
  const tipoSec = t => { const n = /^Dano secundário: \S+ (.+)\.$/m.exec(t || '')?.[1] || ''; return tipoDano(n) || elemento(n); };
  const r = [], por = (tipo, x, texto, dados, mecanica = x.mecanica, lista = LUGAR[tipo] || 'itens', mais = {}) => r.push({ x, lista, uid: x.uid, homebrew: normalizarHomebrew({ id: x.hb, nome: x.nome, tipo, imagem: x.imagem, texto, dados, mecanica, ...mais }), conferir: [] });
  const oficial = n => ['Utensílio', 'Vestimenta'].includes(n) || Object.hasOwn(ITEM_INFO, n) || Object.hasOwn(AMALDICOADOS, n) || achar(ITENS_CATALOGO, n);
  for (const x of f.rituais) if (x.proprio) por('Ritual', x, x.efeito, { ...x, alvo: x.alvo.split(' · ')[0], area: x.alvo.split(' · ').slice(1).join(' · '), formulaDiscente: x.formulasAvancadas.discente, formulaVerdadeiro: x.formulasAvancadas.verdadeiro, custoDiscente: x.custosAvancados.discente, custoVerdadeiro: x.custosAvancados.verdadeiro, efeitoDiscente: x.discente, efeitoVerdadeiro: x.verdadeiro });
  for (const x of f.armas) if (!achar(ARMAS, x.nome)) { const [, dano, danoSec = ''] = /^([^+]*)(?:\+(.*d.*))?$/i.exec(x.dano) || [0, x.dano]; por('Arma', x, semGeradas(x.nota), { ...x, ...Object.fromEntries(JEITOS_ARMA.map(([k]) => [k, propsDaArma(x).includes(k) ? 'sim' : 'nao'])), extraMultiplica: x.extraMultiplica ? 'sim' : 'nao', dano, danoSec, tipoSec: tipoSec(x.nota) }); }
  for (const x of f.protecoes) if (!achar(PROTECOES, x.nome)) por('Proteção', x, x.nota, x);
  for (const x of f.itens) if (!oficial(x.nome)) por(x.elementoMaldicao ? 'Item amaldiçoado' : /^Munição\b/.test(x.nota) ? 'Munição' : 'Item', x, semGeradas(x.nota), { ...x, elemento: x.elementoMaldicao, para: /^Munição para: (.*)\.$/m.exec(x.nota)?.[1] || '' }, x.efeitos.length ? { ...x.mecanica, efeitos: [...(x.mecanica?.efeitos || []), ...x.efeitos.map(e => ({ faz: 'bonus', quando: 'sempre', alvo: `${e.tipo}:${e.tipo === 'pericia' || e.tipo === 'atributo' ? e.alvo : ''}`, valor: e.valor }))] } : x.mecanica);
  for (const x of f.poderes) if (x.id === 'proprio') por('Poder', { ...x, imagem: f.imagensHabilidade[`poder-${x.uid}`] }, x.resumo, { ...x });
  if (f.classePropria && CLASSES[f.classePropria.base]) { const x = f.classePropria; por('Classe', x, x.resumo, { ...x, herda: x.herda ? 'sim' : 'nao', pvIni: x.pv[0], pvNivel: x.pv[1], peIni: x.pe[0], peNivel: x.pe[1], sanIni: x.san[0], sanNivel: x.san[1], pdIni: x.pd[0], pdNivel: x.pd[1], livres: x.pericias.livres, ...Object.fromEntries(x.pericias.fixas.map((p, i) => [`fixa${i + 1}`, p])), ...Object.fromEntries(x.habilidades.flatMap((h, i) => [[`nome${i + 1}`, h.nome], [`nivel${i + 1}`, h.nivel], [`texto${i + 1}`, h.resumo]])) }, null, 'classePropria', { mecanicas: x.habilidades.map(h => h.mecanica) }); }
  if (f.trilhaPropria) { const x = f.trilhaPropria; por('Trilha', x, x.resumo, { classe: x.classe, ...Object.fromEntries(x.habilidades.flatMap((h, i) => [[`nome${i + 1}`, h.nome], [`texto${i + 1}`, h.resumo]])) }, null, 'trilhaPropria', { mecanicas: x.habilidades.map(h => h.mecanica) }); }
  if (f.origem === 'propria') { const x = f.origemPropria; por('Origem', { ...x, nome: x.nome || 'Origem própria', imagem: f.imagensHabilidade.origem }, x.resumo, { poder: x.poder, pericia1: x.pericias?.[0], pericia2: x.pericias?.[1] }); }
  for (const x of f.marcadores) if (x.homebrew) por('Condição', x, x.texto, { efeito: x.tipo, dura: x.dura, turnos: x.turnos || 1 });
  for (const x of f.habilidadesProprias) por('Habilidade', x, x.resumo, { ...x });
  return r;
}

// Pergunta o que é (só quando ainda não se sabe) e devolve o homebrew já respondido. Aba Homebrews da ficha e importação usam a mesma
export function classificar(h, { titulo, texto, naFicha, voltar, pronto }) {
  if (!faltaDizer(h)) return pronto(h);
  perguntarEspecie({ titulo: titulo || `O que é "${h.nome}"?`, texto: texto ?? h.texto, naFicha, detalhes: true, dados: h.dados, voltar, escolher: (tipo, dados) => pronto(responderHomebrew(h, tipo, dados)) });
}
export const responderHomebrew = (h, tipo, dados) => normalizarHomebrew({ ...h, tipo, dados: { custo: h.dados?.custo, requisito: h.dados?.requisito, ...dados } });

// ---------- tela ----------
let achados = [], erros = [], busca = 0, dep = null;
const converter = a => ({ ...a, ...(a.grupo === 'ameacas' ? converterAmeaca(a, dep.normalizarAmeaca) : converterHomebrew(a)) });
const deLa = a => !!a.dados && !!a.homebrew, falta = a => deLa(a) && !a.resolvido;
const FOTOS = a => (a.grupo === 'ameacas' ? [['foto', a.dados.sheetPictureURL, 'Imagem de perfil'], ['fotoInteira', a.dados.fullPictureURL, 'Imagem inteira']] : [['foto', a.dados?.pictureURL, 'Imagem']]).map(([k, u, n]) => [k, urlFoto(u), n]).filter(([, u]) => u);
function cartao(a, i) {
  const x = a.ameaca || a.homebrew, resumo = a.ameaca ? `VD ${x.vd} · PV ${x.pv} · Defesa ${x.defesa} · ${x.ataques.length} ataque(s)` : linhasDados(x).slice(0, 5).map(([r, v]) => `${r}: ${v}`).join(' · ');
  return `<div class="hab"><b>${esc(x.nome)}</b> <small class="apagado">${esc(a.ameaca ? 'Ameaça' : x.tipo)}</small>${resumo ? `<p style="margin:4px 0">${esc(resumo)}</p>` : ''}
    ${FOTOS(a).map(([k, u, n]) => `<div class="linha" style="flex-wrap:wrap;align-items:center;margin-top:6px"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><img class="retrato-mini" src="${esc(u)}" alt="${n} no C.R.I.S."></a><div style="flex:1;min-width:200px"><b>${a[k] ? `✓ ${n} guardada` : `${n}: falta guardar`}</b>
      <div class="linha" style="margin-top:4px;flex-wrap:wrap"><button class="btn pequeno" data-acao="hb-cris-colar" data-i="${i}" data-k="${k}">Colar imagem copiada</button><button class="btn pequeno" data-acao="hb-cris-arquivo" data-i="${i}" data-k="${k}">Escolher arquivo</button></div></div></div>`).join('')}
    ${deLa(a) ? `<div class="linha hb-resolver" role="group" aria-label="Como ${esc(x.nome)} entra"><button class="btn pequeno${falta(a) ? ' sangue' : ''}" data-acao="hb-cris-automatizar" data-i="${i}" aria-pressed="${a.resolvido === 'auto'}">${a.resolvido === 'auto' ? '✓ Automatizado (editar)' : 'Automatizar'}</button><button class="btn pequeno" data-acao="hb-cris-texto" data-i="${i}" aria-pressed="${a.resolvido === 'texto'}">${a.resolvido === 'texto' ? '✓ Fica como texto' : 'Manter como texto'}</button></div>` : ''}
    ${a.conferir.length ? `<p class="aviso-ocr"><b>Confira:</b> ${[...new Set(a.conferir)].map(esc).join(' · ')}</p>` : ''}</div>`;
}
function mostrar(html) {
  const alvo = document.getElementById('hb-cris-resultado'); if (!alvo) return; const n = achados.filter(falta).length, ficha = fichaDestino();
  alvo.innerHTML = html ?? `${erros.map(e => `<p class="aviso-ocr">${esc(e)}</p>`).join('')}${achados.length ? `${achados.some(a => a.dados && FOTOS(a).length) ? '<p class="apagado">O C.R.I.S. não deixa o site baixar as imagens: copie cada uma (botão direito ou toque longo) e use Colar, ou salve e escolha o arquivo.</p>' : ''}${achados.some(deLa) ? `<p><b>Automatizar:</b> você confere os campos e diz o que o homebrew faz nas contas da ficha. <b>Manter como texto:</b> fica a descrição, e só valem os números que já vieram preenchidos.</p>` : ''}<div class="lista-hab">${achados.map(cartao).join('')}</div>${n ? `<p role="status" class="aviso-regra">Falta resolver ${n}: escolha automatizar ou manter como texto em cada um.</p>` : ''}
    <div class="linha fim" style="margin-top:10px;flex-wrap:wrap">${achados[0].dados ? '<button class="btn" data-acao="hb-cris-baixar">Baixar cópia dos originais</button>' : ''}${n > 1 ? `<button class="btn" data-acao="hb-cris-textos">Manter os ${n} como texto</button>` : ''}<button class="btn sangue" data-acao="hb-cris-importar" ${n ? 'disabled' : ''}>${ficha ? `Pôr ${achados.length} na ficha de ${esc(ficha.nome || 'Agente')}` : `Pôr ${achados.length} no livro`}</button></div>` : ''}`;
}
function juntarAchados(l) { for (const a of l) try { achados.push(converter(a)); } catch (e) { console.error(e); erros.push(`${texto(a.dados?.name) || 'Homebrew'}: não consegui converter.`); } }
// Fechou no meio: o que falta resolver continua lá ao abrir de novo
function abrirJanela(manter) {
  if (manter !== true) { achados = []; erros = []; busca++; }
  abrirModal('Homebrews do C.R.I.S.', `<p style="margin-top:0">O C.R.I.S. encerrou em <b>23/12/2026</b>. Se você baixou a cópia (.json) dos seus homebrews antes disso, abra ela aqui.</p>
    <div class="linha" style="margin:8px 0"><button class="btn sangue" data-acao="hb-importar" data-ficha="${esc(fichaDestino()?.id || '')}" autofocus>Abrir uma cópia (.json)</button></div>
    <p class="apagado">Só tem o endereço do homebrew? Tente abaixo: funciona apenas enquanto o servidor do C.R.I.S. ainda responder.</p>
    <label class="campo"><span>Links dos homebrews, um por linha</span><textarea id="hb-cris-links" rows="4" placeholder="https://crisordemparanormal.com/homebrews/ritual/…"></textarea></label>
    <div class="linha" style="margin:8px 0;flex-wrap:wrap"><button class="btn" data-acao="hb-cris-buscar">Procurar homebrews</button></div>
    <div id="hb-cris-resultado"></div>`, '', true);
  if (manter === true) mostrar();
}
export function abrirCopiaHomebrews(j) {
  abrirJanela(); juntarAchados((Array.isArray(j.homebrews) ? j.homebrews : []).filter(a => a?.dados && typeof a.dados === 'object' && Object.hasOwn(GRUPOS, a.grupo)).slice(0, 500));
  if (!achados.length && !erros.length) erros.push('Esta cópia não tem nenhum homebrew.');
  mostrar();
}
async function anexar({ i, k }, arq) {
  const a = achados[i]; if (!a || !arq || !['foto', 'fotoInteira'].includes(k)) return;
  try { a[k] = await reduzirImagem(arq, k === 'fotoInteira' ? 1000 : undefined); if (a.homebrew) a.homebrew = normalizarHomebrew({ ...a.homebrew, imagem: a[k] }); else achados[i] = converter(a); mostrar(); } catch (e) { dep.ctx.avisar(e.message, true); }
}
export function acoesCrisHomebrew(d) {
  dep = d; const { ctx } = d;
  return {
    'hb-cris': el => { irPara(el); abrirJanela(achados.some(falta)); },
    'hb-cris-automatizar': el => { const a = achados[Number(el.dataset.i)]; if (!a?.homebrew) return; const voltar = () => abrirJanela(true);
      classificar(a.homebrew, { naFicha: !!fichaDestino(), voltar, pronto: dito => abrirForm(dito, false, { naFicha: !!fichaDestino(), resolver: true, aba: ['Ritual', 'Classe', 'Trilha'].includes(dito.tipo) ? 'descricao' : 'mecanica', cancelar: voltar, salvar: h => { a.homebrew = h; a.resolvido = 'auto'; voltar(); } }) }); },
    'hb-cris-texto': el => { const a = achados[Number(el.dataset.i)]; if (!a) return; if (a.resolvido === 'auto') { const foto = a.homebrew.imagem; a.homebrew = normalizarHomebrew({ ...converter(a).homebrew, imagem: foto }); } classificar(a.homebrew, { naFicha: !!fichaDestino(), voltar: () => abrirJanela(true), pronto: dito => { const perguntou = dito !== a.homebrew; a.homebrew = dito; a.resolvido = 'texto'; if (perguntou) abrirJanela(true); else mostrar(); document.querySelector(`[data-acao="hb-cris-texto"][data-i="${Number(el.dataset.i)}"]`)?.focus(); } }); },
    'hb-cris-textos': () => { const l = achados.filter(falta), semResposta = l.filter(a => faltaDizer(a.homebrew)), fim = () => { for (const a of l) a.resolvido = 'texto'; };
      if (semResposta.length) return classificar(semResposta[0].homebrew, { titulo: semResposta.length > 1 ? `O que são estas ${semResposta.length} habilidades?` : '', texto: semResposta.map(a => a.homebrew.nome).join(' · '), naFicha: !!fichaDestino(), voltar: () => abrirJanela(true), pronto: dito => { for (const a of semResposta) a.homebrew = responderHomebrew(a.homebrew, dito.tipo, dito.dados); fim(); abrirJanela(true); } });
      fim(); mostrar(); document.querySelector('[data-acao="hb-cris-importar"]')?.focus(); },
    'hb-cris-buscar': async () => {
      const links = linksDoTexto(document.getElementById('hb-cris-links')?.value), esta = ++busca; achados = []; erros = [];
      if (!links.length) { erros.push('Não achei nenhum link de homebrew. Ele é parecido com https://crisordemparanormal.com/homebrews/ritual/ seguido de 20 letras e números.'); return mostrar(); }
      mostrar(`<p class="apagado">Procurando ${links.length} homebrew(s)…</p>`);
      const r = await Promise.allSettled(links.map(buscar)); if (esta !== busca) return;
      r.forEach((x, i) => { if (x.status === 'rejected') erros.push(`${links[i].id}: ${x.reason.message}.`); });
      juntarAchados(r.filter(x => x.status === 'fulfilled').map(x => x.value)); mostrar();
    },
    'hb-cris-colar': async el => { const arq = await imagemCopiada(ctx); if (arq) anexar(el.dataset, arq); },
    'hb-cris-arquivo': async el => anexar(el.dataset, await escolherArquivo('image/png,image/jpeg,image/webp')),
    'hb-cris-baixar': () => baixarArquivo(`copia-cris-homebrews-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ tipo: TIPO_COPIA_HB, versao: 1, homebrews: achados.map(({ grupo, dados, foto, fotoInteira }) => ({ grupo, dados, foto, fotoInteira })) })),
    'hb-cris-importar': () => { if (!achados.some(falta) && receber(achados.filter(a => a.homebrew).map(a => a.homebrew), achados.filter(a => a.ameaca).map(a => a.ameaca))) achados = []; },
    // de uma ficha deste navegador
    'hb-da-ficha': () => { irPara(); const fs = ctx.fichas(); if (!fs.length) return ctx.avisar('Nenhuma ficha salva neste navegador.', true);
      abrirModal('Trazer de qual ficha?', `<p class="apagado" style="margin-top:0">Copia para o livro os rituais, armas, proteções, itens e habilidades que não são do catálogo. A ficha não muda.</p><div class="cartoes">${fs.map(f => `<button class="cartao" data-acao="hb-da-ficha-ver" data-id="${esc(f.id)}"><b>${esc(f.nome || 'Sem nome')}</b><small>NEX ${esc(f.nex)}%</small></button>`).join('')}</div>`); },
    'hb-da-ficha-ver': el => { const f = ctx.fichas().find(x => x.id === el.dataset.id); if (!f) return; busca++; achados = [...homebrewsDaFicha(f), ...modificacoesDosItens([...f.armas, ...f.protecoes]).map(h => ({ homebrew: h, conferir: [] }))]; erros = achados.length ? [] : ['Esta ficha só usa coisas do catálogo.'];
      abrirModal(`Próprios de ${f.nome || 'Agente'}`, '<div id="hb-cris-resultado"></div>', '', true); mostrar(); },
  };
}
