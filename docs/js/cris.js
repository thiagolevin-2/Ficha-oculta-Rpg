// cris.js — traz agentes do C.R.I.S. (crisordemparanormal.com, encerrou em 23/12/2026).
// Dois caminhos: o link público (enquanto o C.R.I.S. estiver no ar) ou a cópia .json baixada por este site.
import { ARMAS, ATRIBUTOS, CLASSES, ELEMENTOS, ITENS_CATALOGO, NEX, nivelDoNex, ORIGENS, PATENTES, patenteDosPP, PERICIAS, PODERES, PODERES_PARANORMAIS, PROTECOES, RITUAIS, TIPOS_DANO, TRILHAS } from './catalogo.js?v=0.84.2';
import { normalizar, derivar, propsDaArma } from './regras.js?v=0.84.2';
import { baixarArquivo, esc, escolherArquivo, reduzirImagem, semAcento } from './util.js?v=0.84.2';
import { abrirModal, fecharModal } from './rolagem.js?v=0.84.2';
import { homebrewsDaFicha } from './cris-homebrew.js?v=0.84.2';

const API = 'https://firestore.googleapis.com/v1/projects/cris-ordem-paranormal/databases/(default)/documents/';
const FOTOS = { sheetPictureURL: 'retrato', sheetPictureHurtURL: 'machucado', sheetPictureDyingURL: 'morrendo', sheetPictureDisturbedURL: 'perturbado', sheetPictureCrazyURL: 'enlouquecendo' };
const MAX_AGENTES = 30;

// ---------- ler ----------
// "https://crisordemparanormal.com/agente/<id>" (também as páginas de stream) ou só o id
export const idsDoTexto = t => [...new Set(String(t || '').match(/(?<![A-Za-z0-9])[A-Za-z0-9]{20}(?![A-Za-z0-9])/g) || [])].slice(0, MAX_AGENTES);

// O Firestore devolve cada valor com o tipo: { integerValue: "5" } → 5
function valor(x) {
  if (x.mapValue) return campos(x.mapValue.fields);
  if (x.arrayValue) return (x.arrayValue.values || []).map(valor);
  if ('integerValue' in x) return Number(x.integerValue);
  return Object.values(x)[0];
}
const campos = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, valor(v)]));

// O servidor de fotos do C.R.I.S. só deixa MOSTRAR a imagem em outro site, não baixar: a pessoa copia ou salva e anexa na janela.
export const urlFoto = v => { try { const u = new URL(v); return u.protocol === 'https:' && u.hostname === 'firebasestorage.googleapis.com' ? u.href : ''; } catch { return ''; } };
// Um agente pelo id → { dados, foto } (o formato guardado na cópia; foto = data URL anexada pela pessoa)
export async function buscarDocumento(colecao, id) {
  let r;
  try { r = await fetch(`${API}${colecao}/${id}`); } catch { throw new Error('não consegui falar com o C.R.I.S. (sem internet ou ele já saiu do ar)'); }
  if (!r.ok) throw Object.assign(new Error(r.status === 404 ? 'ficha não encontrada: confira se o link é de um agente' : `o C.R.I.S. não liberou a leitura (erro ${r.status})`), { status: r.status });
  return campos((await r.json()).fields);
}
export async function buscarAgente(id) {
  const dados = await buscarDocumento('characters', id);
  // O C.R.I.S. entrega até as fichas privadas; quem marcou "privada" não quis mostrar, então respeitamos.
  if (dados.private) throw new Error('ficha privada: no C.R.I.S., abra a engrenagem da ficha, desligue "Ficha privada" e procure de novo');
  delete dados.uid; // identificador da conta do dono: não serve para nada aqui
  for (const s of dados.skills || []) delete s.description; // texto do livro repetido 28 vezes
  return { dados, foto: '' };
}

// ---------- cópia (.json) ----------
export const TIPO_COPIA = 'cris-agentes';
export const textoDaCopia = lista => JSON.stringify({ tipo: TIPO_COPIA, versao: 1, agentes: lista.map(({ dados, foto, fotos }) => ({ dados, foto, fotos })) });
export const agentesDaCopia = j => (Array.isArray(j?.agentes) ? j.agentes : []).filter(a => a?.dados && typeof a.dados === 'object').slice(0, 100);

// ---------- converter ----------
export const chave = s => semAcento(s).replace(/[^a-z0-9]+/g, ' ').trim();
export const achar = (lista, nome) => { const k = chave(nome); return k ? lista.find(x => chave(x.nome) === k) : undefined; };
export const lista = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
export const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
export const categoria = c => Math.max(0, ['0', 'I', 'II', 'III', 'IV'].indexOf(String(c)));
const ehFormula = v => /^[0-9d+\-\s]*\d[0-9d+\-\s]*$/i.test(v);
export const linhas = (...partes) => partes.filter(Boolean).join('\n');
// Os textos do C.R.I.S. são HTML do editor: vira texto puro (o DOMParser não executa nada)
export function semHtml(h) {
  const t = String(h ?? '').replace(/<li[^>]*>/gi, '• ').replace(/<br[^>]*>|<\/(p|li|h[1-6]|div)>/gi, '\n');
  return new DOMParser().parseFromString(t, 'text/html').body.textContent.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}
export const modsEmTexto = i => { const m = lista(i.mods).map(x => x.name).filter(Boolean); return m.length ? `Modificações e maldições (já somadas nos números): ${m.join(', ')}.` : ''; };

function converterArma(item, ataque, conferir) {
  const x = { ...item, ...ataque }, cat = achar(ARMAS, x.name);
  const extras = lista(x.aditionalDamage).map(e => String(e.value ?? '').trim()).filter(v => v && v !== '0');
  const bruto = [String(x.damage ?? '').trim(), ...extras].filter(Boolean).join('+').replace(/\s+/g, ''); // o dano extra não multiplica no crítico (igual ao C.R.I.S.)
  const danoOk = ehFormula(bruto) && bruto.length <= 40;
  const pontaria = x.skillUsed ? x.skillUsed === 'Pontaria' : !!x.type && x.type !== 'Corpo a Corpo';
  const props = propsDaArma({ nome: cat?.nome }), arremessa = pontaria && cat?.uso === 'corpo' && props.includes('arremesso');
  const uso = cat && (arremessa || pontaria === (cat.uso !== 'corpo')) ? cat.uso : !pontaria ? 'corpo' : x.damageAttribute === 'Força' ? 'arremesso' : 'fogo';
  const tipo = Object.keys(TIPOS_DANO).find(t => chave(TIPOS_DANO[t]) === chave(x.damageType));
  const esperados = ['corpo', 'arremesso'].includes(uso) ? ['Força', props.includes('agil') && 'Agilidade'] : [props.includes('forca') ? 'Força' : 'Nenhum'];
  const outraConta = ataque && ((ataque.skillUsed && !['Luta', 'Pontaria'].includes(ataque.skillUsed)) || (ataque.damageAttribute && !esperados.includes(ataque.damageAttribute)));
  if (!danoOk) conferir.push(`${x.name}: dano "${bruto}" não é uma fórmula daqui`);
  if (outraConta) conferir.push(`${x.name}: no C.R.I.S. usava ${ataque.skillUsed} no ataque e ${ataque.damageAttribute} no dano`);
  return {
    ...cat, nome: x.name, uso, props, ...(arremessa ? { modo: 'arremesso:' } : {}), dano: danoOk ? bruto : cat?.dano, margem: num(x.criticalRange) || 20, mult: num(x.criticalMult) || 2,
    prof: cat?.prof || (/pesada/i.test(x.proficiencie) ? 'pesadas' : /t[aá]tica/i.test(x.proficiencie) ? 'taticas' : 'simples'),
    tipo: tipo || cat?.tipo || '', alcance: x.range && x.range !== '-' ? x.range : '—', maos: /duas/i.test(x.handling) ? 2 : cat?.maos || 1,
    categoria: item ? categoria(item.category) : 0, espacos: item ? num(item.slots) : 0, bonusAtaque: num(x.attackBonus), municao: item?.ammunition?.name || '',
    nota: linhas(!danoOk && `Dano no C.R.I.S.: ${bruto}`, outraConta && `No C.R.I.S.: ataque com ${ataque.skillUsed}, dano com ${ataque.damageAttribute}.`,
      !tipo && x.damageType && x.damageType !== '-' && `Tipo de dano: ${x.damageType}.`, extras.length && `Dano extra: ${lista(x.aditionalDamage).map(e => `${e.value} ${e.damageType || ''}`.trim()).join(', ')}.`,
      modsEmTexto(x), !cat && semHtml(item?.description)),
  };
}

// { dados, foto } → { ficha, proprios: [nomes fora do catálogo], conferir: [avisos] }
export function converterAgente({ dados: c, foto = '', fotos = {} }) {
  const proprios = [], conferir = [];
  const proprio = (tipo, nome) => proprios.push(`${nome} (${tipo})`);
  const classe = Object.keys(CLASSES).find(k => chave(CLASSES[k].nome) === chave(c.statsClass)) || Object.keys(CLASSES).find(k => chave(CLASSES[k].nome) === chave(c.className)) || 'combatente';
  const origem = achar(ORIGENS, c.backgroundName);
  const sah = !!(c.isSobrevivendoAoHorror || c.isPdOn || c.isNexLevelOn || origem?.fonte === 'SaH' || CLASSES[classe].soSah);
  const nexNum = parseInt(c.nex, 10) || 5, poderesCris = lista(c.powers);

  // O C.R.I.S. não guarda a trilha: descobre pela trilha com mais habilidades na lista de poderes
  const nomes = new Set(poderesCris.map(p => chave(p.name)));
  const pontos = t => t.habilidades.filter(h => nomes.has(chave(h.nome))).length;
  const trilha = TRILHAS.filter(t => t.classe === classe && (sah || t.fonte !== 'SaH')).sort((a, b) => pontos(b) - pontos(a))[0];

  const f = normalizar({
    modo: sah ? 'sah' : 'padrao', opcionais: { determinacao: !!c.isPdOn, nivelExp: !!c.isNexLevelOn },
    nome: c.name, jogador: c.player, classe, trilha: trilha && pontos(trilha) ? trilha.id : '', conceito: c.className && chave(c.className) !== chave(CLASSES[classe].nome) ? `Classe no C.R.I.S.: ${c.className}` : '',
    origem: origem?.id || (c.backgroundName ? 'propria' : ''), origemPropria: { nome: origem ? '' : c.backgroundName },
    atributos: { agi: c.attributes?.dex, for: c.attributes?.str, int: c.attributes?.int, pre: c.attributes?.pre, vig: c.attributes?.con },
    nex: NEX.includes(nexNum) ? nexNum : 5, nivel: nivelDoNex(nexNum), nexExposicao: c.isNexLevelOn ? parseInt(c.nexString, 10) || 0 : 0,
    pp: c.prestigePoints, creditoManual: c.creditsLimit, limitesItens: c.itemsLimit ? ['I', 'II', 'III', 'IV'].map(k => num(c.itemsLimit[k])) : null,
    retrato: foto, fotos, aparencia: semHtml(c.description?.physical), historia: semHtml(c.description?.history), personalidade: semHtml(c.description?.personal), objetivo: semHtml(c.description?.goal),
  });
  const patente = achar(PATENTES, c.patent);
  if (patente && patente.n !== patenteDosPP(f.pp).n) f.patenteManual = patente.n;
  if (!origem && c.backgroundName) proprio('origem', c.backgroundName);

  // --- poderes: o que a classe, a origem e a trilha já dão não entra de novo ---
  const d0 = derivar(f);
  const jaTem = new Set([...d0.habilidades, ...d0.trilhaHabs.filter(h => h.liberada), { nome: origem?.poder }].map(h => chave(h.nome)));
  for (const p of poderesCris) {
    if (!p.name || jaTem.has(chave(p.name))) continue;
    const oficial = achar(PODERES, p.name), resistir = /^resistir a (sangue|morte|conhecimento|energia)$/.exec(chave(p.name));
    const paranormal = resistir ? achar(PODERES_PARANORMAIS, 'Resistir a Elemento') : achar(PODERES_PARANORMAIS, p.name);
    if (oficial) f.poderes.push({ id: oficial.id, nome: oficial.nome, resumo: '' });
    else if (paranormal) f.paranormais.push({ id: paranormal.id, escolha: resistir?.[1] || '', fonte: 'outro' });
    else { f.habilidadesProprias.push({ nome: p.name, resumo: semHtml(p.description) }); proprio('habilidade', p.name); }
  }

  // --- rituais ---
  for (const r of lista(c.rituals)) {
    const cat = achar(RITUAIS, r.name), els = ELEMENTOS.filter(e => chave(r.element).includes(e.id)), dado = v => (ehFormula(v || '') ? v : '');
    if (!cat) proprio('ritual', r.name);
    f.rituais.push({
      nome: cat?.nome || r.name, elemento: els.length === 1 ? els[0].id : cat?.elemento || els[0]?.id || 'variavel', circulo: num(r.circle) || 1,
      execucao: r.execution, alcance: r.range, alvo: r.target, duracao: r.duration, resistencia: r.save, efeito: semHtml(r.description),
      formula: dado(r.normalDice), formulasAvancadas: { discente: dado(r.discenteDice), verdadeiro: dado(r.verdadeiroDice) },
      discente: dado(r.discenteDice) ? '' : r.discenteDice, verdadeiro: dado(r.verdadeiroDice) ? '' : r.verdadeiroDice,
    });
  }

  // --- inventário e ataques ---
  const itens = lista(c.inventory), ataques = lista(c.attacks);
  for (const i of itens) {
    if (i.itemType === 'weapon') {
      f.armas.push(converterArma(i, ataques.find(a => a.itemId && a.itemId === i.id), conferir));
      if (!achar(ARMAS, i.name)) proprio('arma', i.name);
      if (i.ammunition?.name) f.itens.push({ nome: achar(ITENS_CATALOGO, i.ammunition.name)?.nome || i.ammunition.name, categoria: categoria(i.ammunition.category), espacos: num(i.ammunition.slots), nota: `Munição de ${i.name}.` });
    } else if (i.itemType === 'protection') {
      const cat = achar(PROTECOES, i.name); if (!cat) proprio('proteção', i.name);
      f.protecoes.push({ peso: /escudo/i.test(i.name) ? 'escudo' : /pesad/i.test(i.name) ? 'pesada' : 'leve', rd: 0, ...cat, nome: i.name, defesa: num(i.defense), categoria: categoria(i.category), espacos: num(i.slots), vestida: !!i.equipped, nota: linhas(modsEmTexto(i), cat ? cat.nota : semHtml(i.description)) });
    } else {
      const cat = achar(ITENS_CATALOGO, i.name); if (!cat) proprio('item', i.name);
      f.itens.push({ nome: cat?.nome || i.name, categoria: categoria(i.category), espacos: num(i.slots), nota: linhas(modsEmTexto(i), !cat && semHtml(i.description)) });
    }
  }
  for (const a of ataques) if (!itens.some(i => i.id === a.itemId)) f.armas.push(converterArma(null, a, conferir)); // ataque escrito à mão, sem item
  for (const [k, max, nome] of [['armas', 40, 'armas'], ['protecoes', 10, 'proteções'], ['itens', 120, 'itens'], ['rituais', 80, 'rituais'], ['poderes', 60, 'poderes'], ['habilidadesProprias', 60, 'habilidades próprias']])
    if (f[k].length > max) conferir.push(`só cabem ${max} ${nome}: ${f[k].slice(max).map(x => x.nome).join(', ')} ficou de fora`);

  // --- perícias: o total fica igual ao do C.R.I.S. ---
  const alvoPericia = {};
  for (const s of lista(c.skills)) {
    const p = achar(PERICIAS, s.name); if (!p) continue;
    f.pericias[p.id] = Math.round(num(s.trainingDegree) / 5); alvoPericia[p.id] = num(s.trainingDegree) + num(s.otherBonus);
    const atr = ATRIBUTOS.find(a => a.sigla === s.attribute); if (atr && atr.id !== p.atr) f.atributosPericias[p.id] = atr.id;
  }

  // O jogador pode ter mudado os totais à mão: a diferença para a conta daqui vira "bônus". Medida sem peso na mochila,
  // para a penalidade de carga (que o C.R.I.S. não faz) continuar aparecendo.
  const leve = { armas: [], itens: [] };
  const semPeso = normalizar({ ...f, ...leve, protecoes: f.protecoes.map(p => ({ ...p, espacos: 0 })) }), d = derivar(semPeso), dNu = derivar(normalizar({ ...f, ...leve, protecoes: [] }));
  const dif = (alvo, atual) => (alvo == null ? 0 : num(alvo) - atual);
  Object.assign(f.bonus, { pv: dif(c.maxPv, d.pv), defesa: dif(Math.max(0, 10 + num(c.attributes?.dex) + num(c.protectionDefense) + num(c.bonusDefense)), d.defesa), desl: dif(c.movement, d.desl), carga: dif(c.maxLoad, d.cargaMax), dtRitual: num(c.ritualsDc) && f.rituais.length ? num(c.ritualsDc) - d.dtRitual : 0 });
  if (d.pd) f.bonus.pd = dif(c.maxPd, d.pdMax); else { f.bonus.pe = dif(c.maxPe, d.pe); f.bonus.san = dif(c.maxSan, d.san); }
  for (const [id, alvo] of Object.entries(alvoPericia)) f.bonusPericia[id] = alvo - dNu.PER[id].bonus;

  const marcas = m => (Array.isArray(m) ? m.filter(x => x === true).length : 0);
  const [mente, marcasMente] = c.isPdOn ? [c.pdMode, c.pdMarks] : [c.madnessMode, c.madnessMarks];
  Object.assign(f.recursos, { pv: c.currentPv, pvTemp: Math.max(0, num(c.currentPv) - num(c.maxPv)), pe: c.currentPe, san: c.currentSan, pd: c.currentPd, morrendo: c.deathMode ? marcas(c.deathMarks) : 0, enlouquecendo: mente ? marcas(marcasMente) : 0 });

  const resist = Object.entries(c.resistencias || {}).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ');
  const textos = v => (Array.isArray(v) ? v.map(x => (typeof x === 'string' ? x : x?.label || x?.name || '')).filter(Boolean).join(', ') : '');
  const bloco = (titulo, t) => t && `${titulo}\n${t}\n`;
  f.notas = linhas(bloco('ANOTAÇÕES', semHtml(c.description?.anotation)),
    bloco('OUTROS DADOS DO C.R.I.S.', linhas(c.proficiencies && `Proficiências: ${semHtml(c.proficiencies)}`, c.currentProtection && `Proteção: ${c.currentProtection}`, (c.resistances || resist) && `Resistências: ${[c.resistances, resist].filter(Boolean).join('; ')}`,
      textos(c.imunidades) && `Imunidades: ${textos(c.imunidades)}`, textos(c.vulnerabilidades) && `Vulnerabilidades: ${textos(c.vulnerabilidades)}`, `Bloqueio ${num(c.block)} · Esquiva ${num(c.evade)} · DT dos rituais ${num(c.ritualsDc)}`)));

  const final = normalizar(f), df = derivar(normalizar({ ...final, ...leve, protecoes: semPeso.protecoes }));
  const confere = (nome, esperado, veio) => { if (esperado != null && num(esperado) !== veio) conferir.push(`${nome}: ${num(esperado)} no C.R.I.S., ${veio} aqui`); };
  confere('PV máximo', c.maxPv, df.pv); confere('Deslocamento', c.movement, df.desl);
  if (df.pd) confere('PD máximo', c.maxPd, df.pdMax); else { confere('PE máximo', c.maxPe, df.pe); confere('Sanidade máxima', c.maxSan, df.san); }
  for (const [k, id] of Object.entries({ dex: 'agi', str: 'for', int: 'int', pre: 'pre', con: 'vig' })) confere(ATRIBUTOS.find(a => a.id === id).nome, c.attributes?.[k], final.atributos[id]);
  // só depois da conferência: as condições mudam a Defesa e as perícias
  if (c.deathMode) final.condicoes.push('morrendo');
  if (mente) final.condicoes.push('enlouquecendo');
  const resolver = homebrewsDaFicha(final).map(r => r.uid); if (resolver.length) final.homebrewsResolver = resolver;
  return { ficha: final, proprios, conferir };
}

// ---------- tela: janela "Importar do C.R.I.S." ----------
let achados = []; // [{ dados, foto, ficha, proprios, conferir }] já convertidos, esperando o "Importar"
let erros = [];
let busca = 0;    // procurar de novo (ou fechar) descarta a resposta da busca antiga

function blocoFoto(c, f, i) {
  const fotos = Object.entries(FOTOS).map(([campo, estado]) => [estado, urlFoto(c[campo]), estado === 'retrato' ? f.retrato : f.fotos[estado]]).filter(([, u]) => u);
  if (!fotos.length) return '';
  return `${fotos.every(([, , guardada]) => guardada) ? '' : '<p class="apagado">O C.R.I.S. não deixa o site baixar as fotos: copie cada imagem (botão direito ou toque longo) e clique em Colar, ou salve e escolha o arquivo.</p>'}${fotos.map(([estado, u, guardada]) => `<div class="linha" style="flex-wrap:wrap;align-items:center;margin-top:6px"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><img src="${esc(guardada || u)}" alt="Foto do agente: ${estado}" referrerpolicy="no-referrer" style="width:72px;height:72px;object-fit:cover"></a>
    <div style="flex:1;min-width:200px"><b>${guardada ? '✓ Foto guardada na ficha' : 'Falta guardar a foto'}${estado === 'retrato' ? '' : `: ${estado}`}</b>
    <div class="linha" style="margin-top:4px;flex-wrap:wrap"><button class="btn pequeno" data-acao="cris-foto-colar" data-i="${i}" data-estado="${estado}">Colar foto copiada</button><button class="btn pequeno" data-acao="cris-foto-arquivo" data-i="${i}" data-estado="${estado}">Escolher arquivo</button></div></div></div>`).join('')}`;
}
function cartaoAchado({ dados, ficha: f, proprios, conferir }, i) {
  const d = derivar(f), conta = [[f.poderes.length + f.paranormais.length + f.habilidadesProprias.length, 'poderes e habilidades além dos da classe e da origem'], [f.rituais.length, 'ritual(is)'], [f.armas.length, 'arma(s) e ataque(s)'], [f.protecoes.length + f.itens.length, 'item(ns)']];
  return `<div class="hab"><b>${esc(f.nome || 'Sem nome')}</b> <small class="apagado">${esc(CLASSES[f.classe].nome)} · ${esc(d.textoNivel)} · PV ${esc(d.atual.pv)}/${esc(d.pv)}</small>
    <p style="margin:4px 0">${conta.map(([n, t]) => `${n} ${t}`).join(' · ')}</p>
    ${blocoFoto(dados, f, i)}
    ${proprios.length ? `<details><summary>${proprios.length} fora do catálogo: entra(m) como próprio(s)</summary><p class="apagado">${proprios.map(esc).join(' · ')}</p></details>` : ''}
    ${conferir.length ? `<p class="aviso-ocr"><b>Confira depois:</b> ${conferir.map(esc).join(' · ')}</p>` : ''}</div>`;
}
const htmlResultado = () => `${erros.map(e => `<p class="aviso-ocr">${esc(e)}</p>`).join('')}${achados.length ? `<div class="lista-hab">${achados.map(cartaoAchado).join('')}</div>
  <div class="linha fim" style="margin-top:10px;flex-wrap:wrap"><button class="btn" data-acao="cris-baixar">Baixar cópia</button><button class="btn sangue" data-acao="cris-importar">Importar ${achados.length} agente(s)</button></div>` : ''}`;
function mostrarResultado(html) { const alvo = document.getElementById('cris-resultado'); if (alvo) alvo.innerHTML = html; }
function converter(lista) {
  for (const a of lista) try { achados.push({ ...a, ...converterAgente(a) }); } catch (e) { console.error(e); erros.push(`${a.dados?.name || 'Agente'}: não consegui converter esta ficha.`); }
}
function abrirJanela() {
  achados = []; erros = []; busca++;
  abrirModal('Importar do C.R.I.S.', `<p style="margin-top:0">O C.R.I.S. encerrou em <b>23/12/2026</b>. Se você baixou a cópia (.json) dos seus agentes antes disso, abra ela aqui.</p>
    <div class="linha" style="margin:8px 0"><button class="btn sangue" data-acao="importar" autofocus>Abrir uma cópia (.json)</button></div>
    <p class="apagado">Só tem o endereço do agente? Tente abaixo: funciona apenas enquanto o servidor do C.R.I.S. ainda responder.</p>
    <label class="campo"><span>Links dos agentes, um por linha</span><textarea id="cris-links" rows="4" placeholder="https://crisordemparanormal.com/agente/…"></textarea></label>
    <div class="linha" style="margin:8px 0;flex-wrap:wrap"><button class="btn" data-acao="cris-buscar">Procurar fichas</button></div>
    <div id="cris-resultado" aria-live="polite"></div>`, '', true);
}
// O "Importar" de sempre também aceita a cópia do C.R.I.S.
export function abrirCopia(j) {
  abrirJanela(); converter(agentesDaCopia(j));
  if (!achados.length && !erros.length) erros.push('Esta cópia não tem nenhum agente.');
  mostrarResultado(htmlResultado());
}
async function anexarFoto(ctx, { i, estado }, imagem) {
  const a = achados[i]; if (!a || !imagem) return;
  try { const foto = await reduzirImagem(imagem); if (estado === 'retrato') a.foto = a.ficha.retrato = foto; else (a.fotos ||= {})[estado] = a.ficha.fotos[estado] = foto; mostrarResultado(htmlResultado()); } catch (e) { ctx.avisar(e.message, true); }
}
export async function imagemCopiada(ctx) {
  try {
    for (const item of await navigator.clipboard.read()) { const tipo = item.types.find(t => /^image\//.test(t)); if (tipo) return await item.getType(tipo); }
    ctx.avisar('Não há imagem copiada. Copie a foto e tente de novo.', true);
  } catch { ctx.avisar('O navegador não deixou colar. Salve a foto e use Escolher arquivo.', true); }
  return null;
}
export const acoesCris = ctx => ({
  'cris-abrir': abrirJanela,
  'cris-buscar': async () => {
    const ids = idsDoTexto(document.getElementById('cris-links')?.value), esta = ++busca;
    achados = []; erros = [];
    if (!ids.length) { erros.push('Não achei nenhum link de agente. Ele é parecido com https://crisordemparanormal.com/agente/ seguido de 20 letras e números.'); return mostrarResultado(htmlResultado()); }
    mostrarResultado(`<p class="apagado">Procurando ${ids.length} ficha(s)…</p>`);
    const r = await Promise.allSettled(ids.map(buscarAgente));
    if (esta !== busca) return;
    r.forEach((x, i) => { if (x.status === 'rejected') erros.push(`${ids[i]}: ${x.reason.message}.`); });
    converter(r.filter(x => x.status === 'fulfilled').map(x => x.value));
    mostrarResultado(htmlResultado());
  },
  'cris-foto-arquivo': async el => anexarFoto(ctx, el.dataset, await escolherArquivo('image/png,image/jpeg,image/webp')),
  'cris-foto-colar': async el => anexarFoto(ctx, el.dataset, await imagemCopiada(ctx)),
  'cris-baixar': () => baixarArquivo(`copia-cris-${new Date().toISOString().slice(0, 10)}.json`, textoDaCopia(achados)),
  'cris-importar': () => {
    const n = achados.length; if (!n) return;
    if (!ctx.adicionarFichas(achados.map(a => a.ficha))) return;
    const faltam = achados.map(a => a.ficha).filter(f => f.homebrewsResolver?.length);
    achados = []; fecharModal(); ctx.render(); ctx.avisar(`${n} agente(s) importado(s) do C.R.I.S.`);
    if (faltam.length) abrirModal('Homebrews para resolver', `<p style="margin-top:0">Estes agentes trouxeram coisas que não são dos livros. Escolha, uma por uma, se quer <b>automatizar</b> ou <b>manter como texto</b>.</p><div class="cartoes">${faltam.map(f => `<button class="cartao" data-acao="hbf-abrir" data-id="${esc(f.id)}"><b>${esc(f.nome || 'Sem nome')}</b><small>${f.homebrewsResolver.length} para resolver</small></button>`).join('')}</div>`, '<button class="btn fantasma" data-acao="fechar-modal">Resolver depois</button>');
  },
});
