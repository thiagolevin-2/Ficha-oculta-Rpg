// atualizar-fichas.js — o homebrew foi corrigido no livro: mostra quais fichas mudam, e o quê, e só então troca nelas.
import { homebrewsDaFicha } from './cris-homebrew.js?v=0.84.1';
import { colocarNaFicha, idsDoLivro, linhasDados, normalizarHomebrew, paraFicha, paraMod, textoModificacao } from './homebrew.js?v=0.84.1';
import { normalizar } from './regras.js?v=0.84.1';
import { abrirModal, fecharModal } from './rolagem.js?v=0.84.1';
import { esc } from './util.js?v=0.84.1';

const SOLTAS = ['classePropria', 'trilhaPropria', 'origemPropria'], LISTAS = ['rituais', 'armas', 'protecoes', 'itens', 'poderes', 'habilidadesProprias', 'marcadores'];
const equipamentos = f => [...f.armas, ...f.protecoes];
// Conta rápida, para saber se o botão aparece no cartão
export const usaNaFicha = (f, h) => (h.tipo === 'Modificação' ? equipamentos(f).some(x => x.modsProprias?.some(m => m.hb === h.id))
  : SOLTAS.some(k => f[k]?.hb === h.id) || LISTAS.some(k => f[k].some(x => x.hb === h.id)));

// O que é do agente continua: quantidade, modificações e maldições que ele pôs, e os turnos que faltam da condição
function comUsoDaFicha(h, x) {
  const d = { ...h.dados }, junta = k => { if (Array.isArray(d[k])) d[k] = [...new Set([...d[k], ...(x[k] || [])])]; };
  if ('qtd' in d) d.qtd = x.qtd;
  if (h.tipo === 'Condição' && x.turnos) d.turnos = x.turnos;
  junta('mods'); junta('maldicoes');
  return { ...h, dados: d };
}
// Como o homebrew fica depois de passar pela ficha, para comparar com o que está nela
function naFicha(h) {
  const { lista, item } = paraFicha(h), solta = SOLTAS.includes(lista);
  const f = normalizar({ modo: 'sah', classe: h.dados.base || 'combatente', trilha: 'propria', origem: 'propria', [lista]: solta ? item : [item], ...(h.imagem ? { imagensHabilidade: { origem: h.imagem, [`poder-${item.uid}`]: h.imagem } } : {}) });
  return homebrewsDaFicha(f).find(r => r.lista === lista)?.homebrew;
}
const linhas = h => new Map([['Nome', h.nome], ...linhasDados(h), ['Descrição', h.texto]]);
function diferencas(antes, depois) {
  const a = linhas(antes), b = linhas(depois), l = [...new Set([...a.keys(), ...b.keys()])].filter(k => String(a.get(k) ?? '') !== String(b.get(k) ?? ''));
  if (antes.imagem !== depois.imagem) l.push('Imagem');
  const curto = v => (v == null || v === '' ? 'nada' : String(v));
  return l.map(k => (k === 'Imagem' || curto(a.get(k)).length + curto(b.get(k)).length > 90 ? k : `${k}: ${curto(a.get(k))} → ${curto(b.get(k))}`));
}
// Uma linha por coisa que muda: { ficha, r (o que está na ficha) ou alvo + m (modificação), muda, ligado }
export function oQueMuda(fichas, h, livro) {
  const l = [];
  for (const ficha of fichas) {
    if (h.tipo === 'Modificação') {
      const nova = paraMod(h); if (!nova) continue;
      for (const alvo of equipamentos(ficha)) for (const m of alvo.modsProprias || []) if (m.hb === h.id) {
        const antes = textoModificacao(m), depois = textoModificacao(nova);
        if (m.nome !== nova.nome || antes !== depois || m.dados.onde !== nova.dados.onde) l.push({ ficha, alvo, m, ligado: true, em: alvo.nome, muda: [m.nome !== nova.nome && `Nome: ${m.nome} → ${nova.nome}`, antes !== depois && `${antes || 'nada'} → ${depois || 'nada'}`, m.dados.onde !== nova.dados.onde && 'Onde entra'].filter(Boolean) });
      }
      continue;
    }
    for (const r of homebrewsDaFicha(ficha)) {
      const ligado = r.x.hb === h.id;
      // posto antes da 0.62 não tem a ligação: vale o mesmo nome e tipo, mas a pessoa é quem marca
      if (!ligado && (livro.has(r.x.hb) || r.homebrew.tipo !== h.tipo || r.homebrew.nome.trim() !== h.nome.trim())) continue;
      const depois = naFicha(comUsoDaFicha(h, r.x)), muda = depois ? diferencas(r.homebrew, depois) : [];
      if (muda.length) l.push({ ficha, r, ligado, em: r.homebrew.nome, muda });
    }
  }
  return l;
}
let aberta = null;
// depoisDeSalvar: só abre se houver o que mudar, sem avisar que está tudo igual
export function oferecerAtualizacao(ctx, h, depoisDeSalvar) {
  const l = oQueMuda(ctx.fichas(), h, new Set(idsDoLivro()));
  if (!l.length) { if (!depoisDeSalvar) ctx.avisar('As fichas já estão iguais ao livro.'); return; }
  aberta = { h, l };
  abrirModal(`Atualizar ${h.nome} nas fichas`, `<p style="margin-top:0">${depoisDeSalvar ? 'Salvo no livro. ' : ''}Veja o que muda em cada ficha e desmarque as que devem ficar como estão. Quantidade, usos gastos e modificações do agente continuam; o que foi escrito à mão neste homebrew, dentro da ficha, é trocado pelo texto do livro.</p>
    <div class="lista-hab">${l.map((x, i) => `<label class="check hab"><input type="checkbox" data-atualizar="${i}" ${x.ligado ? 'checked' : ''}><span><b>${esc(x.ficha.nome || 'Sem nome')}</b>${x.alvo ? ` <small class="apagado">em ${esc(x.em)}</small>` : ''}${x.ligado ? '' : ' <small class="apagado">tem um homebrew com o mesmo nome, posto numa versão antiga: confira se é este</small>'} <small>${x.muda.map(esc).join(' · ')}</small></span></label>`).join('')}</div>`,
  '<button class="btn fantasma" data-acao="fechar-modal">Agora não</button><button class="btn sangue" data-acao="hb-atualizar-ok">Atualizar as marcadas</button>', true);
}
export const acoesAtualizar = (ctx, achar) => ({
  'hb-atualizar': el => { const h = achar(el.dataset.id); if (h) oferecerAtualizacao(ctx, h); },
  'hb-atualizar-ok': () => {
    const { h, l } = aberta || {}, marcadas = [...document.querySelectorAll('[data-atualizar]:checked')].map(e => l?.[Number(e.dataset.atualizar)]).filter(Boolean);
    if (!marcadas.length) return ctx.avisar('Marque pelo menos uma ficha.', true);
    const erros = [], feitas = new Set();
    for (const { ficha: de, r, alvo, m } of marcadas) {
      const ficha = ctx.fichas().find(f => f.id === de.id); if (!ficha) continue;
      if (alvo) { const x = equipamentos(ficha).find(y => y.uid === alvo.uid), i = x?.modsProprias?.findIndex(y => y.uid === m.uid) ?? -1; if (i < 0) continue; x.modsProprias[i] = { ...paraMod(h), uid: m.uid }; }
      else {
        const erro = colocarNaFicha(ficha, normalizarHomebrew(comUsoDaFicha(h, r.x)), r); if (erro) { erros.push(`${ficha.nome || 'Agente'}: ${erro}`); continue; }
      }
      Object.assign(ficha, normalizar(ficha)); if (ctx.salvarFicha(ficha)) feitas.add(ficha.id);
    }
    aberta = null; fecharModal(); ctx.render(); ctx.avisar([feitas.size && `${h.nome} atualizado em ${feitas.size} ficha(s).`, ...erros].filter(Boolean).join(' ') || 'Nada mudou.', !!erros.length);
  },
});
