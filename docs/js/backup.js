// backup.js — "Salvar tudo" e "Restaurar tudo" num arquivo só, o lembrete de backup e a lixeira de agentes.
import { fecharModal, abrirModal } from './rolagem.js?v=0.84.1';
import { baixarArquivo, escolherArquivo, esc } from './util.js?v=0.84.1';
import { normalizar } from './regras.js?v=0.84.1';
import { espacoUsado, lerCopia, salvarCopia, lerLixeira, salvarLixeira, lerSoltos, restaurarTudo, lerCartoes, lerFechadas, lerImagens, guardarImagens } from './armazenamento.js?v=0.84.1';
import { pegarMestre } from './mestre.js?v=0.84.1';
import { imagemDeMapa } from './mesa.js?v=0.84.1';
import { imagensDoMapa } from './cenario.js?v=0.84.1';

const TIPO_TUDO = 'fichaoculta-tudo', DIA = 86_400_000;
const data = ms => new Date(ms).toLocaleDateString('pt-BR');
const conta = (l, um, varios) => `${(l || []).length} ${(l || []).length === 1 ? um : varios}`;
// c: { cartoes, fechadas }. Conta o material de todas as campanhas; o livro é um só
const resumo = (fichas, m, c) => { const tudo = k => [m, ...Object.values(c?.fechadas || {})].flatMap(x => (Array.isArray(x?.[k]) ? x[k] : []));
  return [conta(fichas, 'agente', 'agentes'), ...(c?.cartoes?.length ? [conta(c.cartoes, 'campanha', 'campanhas')] : []), conta(m?.homebrews, 'homebrew', 'homebrews'), conta(tudo('ameacas'), 'ameaça', 'ameaças'), conta(tudo('npcs'), 'NPC', 'NPCs'), conta(tudo('encontros'), 'encontro', 'encontros'), conta(tudo('mapas'), 'mapa', 'mapas'), conta(tudo('casos'), 'caso', 'casos'), conta(tudo('notas'), 'anotação', 'anotações')].join(' · '); };
const campanhas = () => ({ cartoes: lerCartoes(), fechadas: lerFechadas() });
const temDados = fichas => { const m = pegarMestre(); return [fichas, m.homebrews, m.ameacas, m.npcs, m.encontros, m.mapas, m.casos, m.notas, lerCartoes().slice(1)].some(l => l.length); };

// Aparece 7 dias depois do primeiro dado salvo e 14 dias depois de cada backup
export function avisoBackup(fichas) {
  if (!temDados(fichas)) return '';
  let c = lerCopia(); if (!Number(c?.lembrar)) salvarCopia(c = { feito: 0, lembrar: Date.now() + 7 * DIA });
  if (Date.now() < c.lembrar) return '';
  return `<section class="painel aviso-backup" role="status"><p><b>${c.feito ? `Seu último backup é de ${data(c.feito)}.` : 'Você ainda não fez um backup.'}</b> Suas fichas e a Área do Mestre estão só neste navegador.</p><div class="linha"><button class="btn pequeno sangue" data-acao="backup-tudo">Salvar tudo</button><button class="btn pequeno" data-acao="backup-depois">Lembrar daqui a 7 dias</button></div></section>`;
}
export function painelBackup() {
  const c = lerCopia(), l = lerLixeira();
  return `<section class="painel" style="margin-top:20px"><h2 class="faixa">Cópia de segurança</h2>
    <p>Tudo fica só neste navegador (${Math.round(espacoUsado() / 1024)} KB usados, de cerca de 5.000, sem contar as imagens dos mapas, que têm um espaço à parte). Se os dados do navegador forem limpos, some. "Salvar tudo" guarda num arquivo os agentes, todas as campanhas da Área do Mestre com os mapas, o Livro de homebrews e os seus modelos de item.</p>
    <p class="apagado">${c?.feito ? `Último backup: ${data(c.feito)}.` : 'Nenhum backup feito ainda.'}</p>
    <div class="linha"><button class="btn sangue" data-acao="backup-tudo">Salvar tudo</button><button class="btn" data-acao="backup-restaurar">Restaurar tudo</button></div>
    ${l.length ? `<details data-guardar-aberto="lixeira" style="margin-top:14px"><summary>Lixeira (${l.length})</summary><p class="apagado">Cada agente apagado fica aqui por 30 dias, até o limite de 20.</p>${l.map((x, i) => `<div class="hab linha"><span style="flex:1"><b>${esc(x.ficha.nome || 'Sem nome')}</b> <small class="apagado">apagado em ${data(x.em)}</small></span><button class="btn pequeno" data-acao="lixeira-restaurar" data-i="${i}">Restaurar</button><button class="btn pequeno perigo" data-acao="lixeira-apagar" data-i="${i}">Apagar de vez</button></div>`).join('')}</details>` : ''}</section>`;
}

let escolhido = null;
export function acoesBackup(ctx) {
  const salvar = async () => {
    const c = campanhas(); let imagens = {}; try { imagens = await lerImagens([pegarMestre(), ...Object.values(c.fechadas)].flatMap(m => (Array.isArray(m?.mapas) ? m.mapas : []).flatMap(imagensDoMapa))); } catch { ctx.avisar('Não consegui ler as imagens dos mapas: o backup vai sem elas.', true); }
    baixarArquivo(`ficha-oculta-tudo-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ tipo: TIPO_TUDO, versao: 1, em: Date.now(), fichas: ctx.fichas(), mestre: pegarMestre(), campanhas: c, soltos: lerSoltos(), imagens }));
    salvarCopia({ feito: Date.now(), lembrar: Date.now() + 14 * DIA }); ctx.render(); ctx.avisar('Backup salvo na pasta de downloads.');
  };
  // Outros botões de importar também aceitam o backup completo: devolve false se o arquivo for outra coisa
  ctx.abrirBackup = j => {
    if (j?.tipo !== TIPO_TUDO || !Array.isArray(j.fichas) || !j.mestre || typeof j.mestre !== 'object') return false;
    escolhido = j;
    abrirModal('Restaurar tudo', `<p style="margin-top:0"><b>No arquivo${Number(j.em) ? ` (${data(Number(j.em))})` : ''}:</b> ${esc(resumo(j.fichas, j.mestre, Array.isArray(j.campanhas?.cartoes) ? j.campanhas : null))}</p><p><b>Neste navegador agora:</b> ${esc(resumo(ctx.fichas(), pegarMestre(), campanhas()))}</p>
      <p class="aviso-ocr">O que está no navegador sai e o que está no arquivo entra no lugar. Se tiver algo aqui que não está no arquivo, salve antes.</p>`,
      '<button class="btn fantasma" data-acao="fechar-modal">Cancelar</button><button class="btn" data-acao="backup-tudo">Salvar o que está aqui</button><button class="btn sangue" data-acao="backup-trocar">Trocar tudo</button>');
    return true;
  };
  return {
    'backup-tudo': salvar,
    'backup-depois': () => { salvarCopia({ ...lerCopia(), lembrar: Date.now() + 7 * DIA }); ctx.render(); },
    'backup-restaurar': async () => {
      const arq = await escolherArquivo('.json,application/json'); if (!arq) return;
      let j = null; try { j = JSON.parse(await arq.text()); } catch {}
      if (!ctx.abrirBackup(j)) ctx.avisar('Esse arquivo não é um backup completo. Para uma ficha, use Importar.', true);
    },
    'backup-trocar': async () => {
      if (!escolhido) return;
      const imgs = Object.fromEntries(Object.entries(escolhido.imagens && typeof escolhido.imagens === 'object' ? escolhido.imagens : {}).slice(0, 2000).filter(([id, v]) => id.length <= 80 && imagemDeMapa(v))); // antes das campanhas: se não couber, nada muda
      try { if (Object.keys(imgs).length) await guardarImagens(imgs); } catch { return ctx.avisar('As imagens dos mapas não couberam neste navegador. Nada foi trocado.', true); }
      if (!restaurarTudo(escolhido)) return ctx.avisar('Não coube neste navegador. Nada foi trocado.', true);
      fecharModal(); location.reload(); // tudo é lido e conferido de novo, como ao abrir o site
    },
    'lixeira-restaurar': el => {
      const l = lerLixeira(), x = l[Number(el.dataset.i)]; if (!x) return;
      salvarLixeira(l.filter(y => y !== x)); // sai primeiro: com o armazenamento quase cheio, as duas cópias não cabem
      if (!ctx.adicionarFicha(normalizar(x.ficha))) { salvarLixeira(l); return; }
      ctx.render(); ctx.avisar(`${x.ficha.nome || 'Agente'} voltou para a lista.`);
    },
    'lixeira-apagar': el => {
      const l = lerLixeira(), x = l[Number(el.dataset.i)];
      if (!x || !confirm(`Apagar "${x.ficha.nome || 'Sem nome'}" de vez? Não dá para desfazer.`)) return;
      salvarLixeira(l.filter(y => y !== x)); ctx.render();
    },
  };
}
