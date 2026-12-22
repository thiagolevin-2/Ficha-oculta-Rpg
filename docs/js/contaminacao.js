// A exposição acompanha o NEX efetivo da ficha. A camada é só visual; os desenhos de cada elemento ficam em infeccao.js.
import { nexDaFicha } from './regras.js?v=0.58';
import { criarInfeccao } from './infeccao.js?v=0.58';
import { sistemaReduzMovimento } from './util.js?v=0.58';
const ELEMENTOS = ['sangue', 'morte', 'conhecimento', 'energia', 'medo'];
const CAIXAS = '.painel, .ficha-cabeca, .ficha-fixa, .avisos-ficha';
let infeccao = null;

export function exposicaoVisual(ficha) {
  const valor = ficha ? Number(nexDaFicha(ficha)) : 0;
  const nex = Number.isFinite(valor) ? Math.max(0, Math.min(99, valor)) : 0;
  return { nex, etapa: Math.floor(nex / 10) };
}

// Chamar depois de desenhar a tela
export function aplicarContaminacao(ficha, elemento, raiz) {
  const { nex, etapa } = exposicaoVisual(ficha), html = document.documentElement;
  html.dataset.contaminacao = String(etapa);
  html.style.setProperty('--infeccao', String(etapa ? nex / 99 : 0));
  if (!infeccao) {
    if (!etapa) return;
    raiz.innerHTML = '<div class="infeccao-area"><canvas></canvas></div><div class="infeccao-area frente"><canvas></canvas></div>';
    const [fundo, frente] = raiz.querySelectorAll('canvas'), soltas = sel => [...document.querySelectorAll('.pagina-ficha :is(' + sel + ')')].filter(e => !e.parentElement.closest('.painel'));
    infeccao = criarInfeccao(fundo, frente, { paineis: () => soltas('.painel, .ficha-cabeca'), caixas: () => soltas(CAIXAS), fixos: () => document.querySelectorAll('.ficha-fixa, .bandeja, .topo, .painel-mesa, .historico, .janela-flutuante'),
      parado: () => sistemaReduzMovimento() && html.dataset.animacoes !== 'sempre' });
  }
  raiz.hidden = !etapa;
  infeccao.definir(ELEMENTOS.includes(elemento) ? elemento : 'sangue', nex);
  infeccao.encaixar();
}
