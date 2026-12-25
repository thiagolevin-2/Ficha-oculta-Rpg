// instalar.js — o site como aplicativo: liga o sw.js (abrir sem internet), avisa de versão nova e oferece a instalação.
import { abrirModal } from './rolagem.js?v=0.84.1';
let registro = null, convite = null, versaoNova = false, pediu = false, pronto = false, falhou = false, redesenhar = () => {};
const jaInstalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ehApple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Em localhost fica desligado: quem está mexendo no código precisa ver a mudança na hora
const podeGuardar = () => 'serviceWorker' in navigator && isSecureContext && !['localhost', '127.0.0.1'].includes(location.hostname);

export function ligarApp(render) {
  redesenhar = render;
  addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); convite = ev; render(); });
  addEventListener('appinstalled', () => { convite = null; render(); });
  if (!podeGuardar()) return;
  const sw = navigator.serviceWorker, primeira = !sw.controller;
  let trocas = primeira ? 1 : 0; // na primeira visita o sw assume a página, e isso não é versão nova
  const avisarNova = () => { versaoNova = true; render(); };
  sw.addEventListener('controllerchange', () => { if (pediu) return location.reload(); if (trocas-- > 0) return; avisarNova(); }); // outra aba atualizou
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => {
    registro = r;
    if (r.waiting && sw.controller) avisarNova();
    r.installing?.addEventListener('statechange', ev => { if (ev.target.state === 'redundant' && !sw.controller) { falhou = true; render(); } });
    r.addEventListener('updatefound', () => { const novo = r.installing; novo?.addEventListener('statechange', () => { if (novo.state === 'installed' && sw.controller) avisarNova(); }); });
    let visto = Date.now();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - visto > 3_600_000) { visto = Date.now(); r.update().catch(() => {}); } }); // app que fica dias aberto
  }).catch(e => { console.warn('Sem modo sem internet:', e); falhou = true; render(); });
  sw.ready.then(r => { pronto = true; render(); r.active.postMessage({ letras: document.querySelector('link[href*="fonts.googleapis"][rel=stylesheet]')?.href }); });
}
export const avisoVersao = () => (versaoNova ? `<aside class="sua-vez" role="status"><div><b>Versão nova do site</b><small>O que você salvou continua. A página recarrega.</small></div><button class="btn pequeno sangue" data-acao="app-atualizar">Atualizar</button><button class="icone-btn" data-acao="app-depois" aria-label="Deixar para depois">✕</button></aside>` : '');
export function painelApp() {
  if (!podeGuardar()) return '';
  const instalado = jaInstalado();
  return `<section class="painel painel-app"><h2 class="faixa">Usar como aplicativo</h2>
    <p>${pronto ? 'O site já está guardado neste aparelho: fichas, livro e regras abrem sem internet.' : falhou ? 'Não consegui guardar o site neste aparelho agora: por enquanto ele só abre com internet.' : 'O site está sendo guardado neste aparelho para abrir sem internet…'} A mesa online e a importação do C.R.I.S. continuam precisando de conexão.</p>
    ${instalado ? '<p class="apagado">Você está usando o aplicativo.</p>' : `<div class="linha"><button class="btn" data-acao="app-instalar">Instalar</button></div>`}</section>`;
}
export const acoesApp = {
  'app-atualizar': () => { pediu = true; if (registro?.waiting) registro.waiting.postMessage('atualizar'); else location.reload(); },
  'app-depois': () => { versaoNova = false; redesenhar(); },
  'app-instalar': async () => {
    if (convite) { const c = convite; convite = null; await c.prompt(); return redesenhar(); }
    abrirModal('Instalar o aplicativo', ehApple()
      ? '<p style="margin-top:0">Abra este site no <b>Safari</b>, toque em <b>Compartilhar</b> e em <b>Adicionar à Tela de Início</b>.</p><p class="aviso-ocr">No iPhone e no iPad, o aplicativo guarda as fichas separado do Safari. Antes de instalar, use <b>Salvar tudo</b> na tela Agentes; depois, dentro do aplicativo, use <b>Restaurar tudo</b>.</p>'
      : '<p style="margin-top:0">No menu do navegador, escolha <b>Instalar aplicativo</b> ou <b>Adicionar à tela inicial</b>.</p><p class="apagado">No computador, o Chrome e o Edge também mostram um botão de instalar na barra de endereço. O Firefox para computador pode não ter essa opção: use o site normalmente, que ele também abre sem internet.</p>',
    '<button class="btn sangue" data-acao="fechar-modal">Entendi</button>');
  },
};
