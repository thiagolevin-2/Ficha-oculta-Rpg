// sw.js — guarda o site inteiro no aparelho, para abrir sem internet e como aplicativo.
// MARCA e ARQUIVOS são escritos por ferramentas/nova-versao.cjs: rode-o depois de mudar QUALQUER arquivo do site,
// senão quem já visitou continua vendo a cópia guardada.
const MARCA = '0.84.1-4d7bdcee';
const ARQUIVOS = ["assets/icone-192.png","assets/icone-512.png","assets/icone-apple.png","assets/icone-cheio-512.png","dados/bestiario.json","dados/biblioteca.json","dados/textos.json","desenhos.css","estilo.css","index.html","js/amaldicoados.js","js/app.js","js/armazenamento.js","js/atualizar-fichas.js","js/backup.js","js/campanha.js","js/catalogo.js","js/cenario.js","js/combate.js","js/compartilhar.js","js/contaminacao.js","js/criador.js","js/cris-homebrew.js","js/cris.js","js/dados3d.js","js/entrega.js","js/ficha-agente.js","js/ficha-aliados.js","js/ficha-base.js","js/ficha-combate.js","js/ficha-homebrews.js","js/ficha-inventario.js","js/ficha-macros.js","js/ficha-mecanica.js","js/ficha-monstruoso.js","js/ficha-notas.js","js/ficha-poderes.js","js/ficha-rituais.js","js/ficha-trilha.js","js/fichaUI.js","js/homebrew.js","js/instalar.js","js/mapa-palco.js","js/mapa.js","js/mecanica.js","js/mesa.js","js/mestre.js","js/missao.js","js/modificacao.js","js/monstruoso.js","js/natureza.js","js/novidades.js","js/regras.js","js/rolagem.js","js/simbolos.js","js/trilhas.js","js/util.js","manifest.webmanifest"];
const CACHE = `ficha-oculta-${MARCA}`, FONTES = 'ficha-oculta-fontes', EXTRAS = 'ficha-oculta-extras';
const LETRAS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const url = nome => new URL(nome, registration.scope).href;

self.addEventListener('install', ev => ev.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.all(ARQUIVOS.map(async nome => { const r = await fetch(`${url(nome)}?v=${MARCA}`, { cache: 'reload' }); if (!r.ok) throw new Error(`${nome}: ${r.status}`); await c.put(url(nome), r); }));
})()));
self.addEventListener('activate', ev => ev.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('ficha-oculta-') && ![CACHE, FONTES, EXTRAS].includes(k)) await caches.delete(k);
  await clients.claim();
})()));
self.addEventListener('message', ev => {
  if (ev.data === 'atualizar') skipWaiting(); // só quando a pessoa toca em Atualizar
  else if (ehFonte(ev.data?.letras)) ev.waitUntil(guardarLetras(ev.data.letras).catch(() => {}));
});
const ehFonte = u => { try { return LETRAS.includes(new URL(u).hostname); } catch { return false; } };
async function fonte(u) {
  const c = await caches.open(FONTES), tem = await c.match(u); if (tem) return tem;
  const r = await fetch(u, { mode: 'cors', credentials: 'omit' }); if (r.ok) await c.put(u, r.clone());
  return r;
}
// A folha de letras e os arquivos do alfabeto latino que ela pede (na primeira visita eles baixam antes de o sw existir)
async function guardarLetras(folha) {
  const css = await (await fonte(folha)).clone().text();
  await Promise.allSettled(css.split('@font-face').filter(b => b.includes('U+0000-00FF')).flatMap(b => b.match(/https:[^)"']+/g) || []).filter(ehFonte).map(fonte));
}
// Imagens que o dono do site põe em assets/imagens: a da internet vale primeiro, a guardada quando não há internet
async function extra(pedido) {
  const c = await caches.open(EXTRAS);
  try { const r = await fetch(pedido); if (r.ok) await c.put(pedido, r.clone()); return r; }
  catch (e) { const tem = await c.match(pedido); if (tem) return tem; throw e; }
}
self.addEventListener('fetch', ev => {
  const r = ev.request; if (r.method !== 'GET') return;
  if (ehFonte(r.url)) return ev.respondWith(fonte(r.url));
  if (!r.url.startsWith(registration.scope)) return; // mesa online, C.R.I.S.: sempre pela internet
  const nome = decodeURIComponent(r.url.slice(registration.scope.length).split(/[?#]/)[0]) || 'index.html';
  if (ARQUIVOS.includes(nome)) ev.respondWith(caches.open(CACHE).then(c => c.match(url(nome))).then(tem => tem || fetch(r)));
  else if (r.mode !== 'navigate') ev.respondWith(extra(r));
});
