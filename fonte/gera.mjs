// Gera o site pronto (index.html, site.js, sitemap.xml, robots.txt) a partir de site.dc.html.
// Uso: npm install && npm run gera            (endereço público em ENDERECO)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'htmlparser2';
import esbuild from 'esbuild';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SAIDA = path.resolve(AQUI, '..');
const ENDERECO = (process.env.ENDERECO || 'https://nicolasjunior2030-create.github.io/meu-chapa-burger/').replace(/\/?$/, '/');
const FONE = '5584981249396';
const TITULO = 'Meu Chapa Burger | Hambúrguer artesanal em Natal, RN';
const RESUMO = 'Hambúrgueres caseiros, baguetes, combos, fritas, milk shakes e açaí em Felipe Camarão, Natal. Veja o cardápio com preços e peça pelo WhatsApp. Quarta a domingo, das 18h às 23h.';

let fonte = fs.readFileSync(path.join(AQUI, 'site.dc.html'), 'utf8');
const troca = (de, para) => { if (!fonte.includes(de)) throw new Error('trecho não encontrado: ' + de.slice(0, 80)); fonte = fonte.split(de).join(para); };

// 1. O que muda fora do Claude: mapa de verdade no lugar do desenho.
const local = 'R. Nossa Sra. do Rosário, 167, Felipe Camarão, Natal - RN, 59072-220';
troca('<svg role="img" aria-label="Desenho de mapa ilustrativo"', '<svg aria-hidden="true"');
fonte = fonte.replace(/<p style="[^"]*">Desenho provisório\.[^<]*<\/p>/, () => `<iframe title="Mapa com a localização do Meu Chapa Burger" src="https://www.google.com/maps?q=${encodeURIComponent(local).replace(/&/g, '&amp;')}&amp;hl=pt-BR&amp;z=16&amp;output=embed" loading="lazy" allowfullscreen referrerpolicy="no-referrer-when-downgrade" style="position: absolute; inset: 0; width: 100%; height: 100%; border: 0"></iframe>`);
if (fonte.includes('Desenho provisório')) throw new Error('mapa provisório ainda na página');

// 2. Fotos com nome próprio e dois tamanhos.
const imagens = JSON.parse(fs.readFileSync(path.join(AQUI, 'imagens.json'), 'utf8'));
const foto = (url) => { const i = imagens[url.replace('/_blob/', '')]; if (!i) throw new Error('foto sem arquivo: ' + url); return i; };
const arquivo = (i, w) => 'img/' + i.n + (i.n.startsWith('logo') ? '' : '-' + w) + '.webp';

const estilo = fonte.match(/<helmet>[\s\S]*?<style>([\s\S]*?)<\/style>[\s\S]*?<\/helmet>/)[1];
const corpo = fonte.match(/<\/helmet>([\s\S]*?)<\/x-dc>/)[1];
const classe = fonte.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1];

// 3. Marcação do canvas -> chamadas h() do Preact.
const js = JSON.stringify;
const caminho = (e, loc) => { const k = e.trim(); if (k === 'true' || k === 'false') return k; return loc.has(k.split('.')[0]) ? k : 'v.' + k; };
const texto = (t, loc) => { const p = t.split(/\{\{(.*?)\}\}/); return p.length === 1 ? js(t) : p.map((x, i) => (i % 2 ? `(${caminho(x, loc)} ?? "")` : x && js(x))).filter(Boolean).join(' + '); };
const valor = (t, loc) => { const m = t.match(/^\{\{(.*?)\}\}$/); return m ? caminho(m[1], loc) : texto(t, loc); };
const EVENTO = { onClick: 'onClick', onKeyDown: 'onKeyDown', onChange: 'onInput' };
const filhos = (n, loc) => n.children.map((c) => no(c, loc)).filter(Boolean);
function no(n, loc) {
  if (n.type === 'text') { if (!n.data.trim()) return n.data.includes('\n') ? '' : js(' '); return texto(n.data.replace(/\s*\n\s*/g, ' '), loc); }
  if (n.type !== 'tag' && n.type !== 'script' && n.type !== 'style') return '';
  const a = { ...n.attribs };
  if (n.name === 'sc-if') return `${valor(a.value, loc)} ? h(Fragment, null, ${filhos(n, loc).join(', ')}) : null`;
  if (n.name === 'sc-for') { const d = new Set([...loc, a.as]); return `${valor(a.list, loc)}.map((${a.as}) => h(Fragment, { key: ${a.as}.id || ${a.as}.nome }, ${filhos(n, d).join(', ')}))`; }
  if (n.name === 'img' && a.src?.startsWith('/_blob/')) {
    const i = foto(a.src), abre = i.n === 'abertura';
    a.src = arquivo(i, i.w.at(-1));
    if (i.w.length > 1) { a.srcset = i.w.map((w) => arquivo(i, w) + ' ' + w + 'w').join(', '); a.sizes = abre ? '(max-width: 920px) 140vw, 1400px' : '(max-width: 920px) 60vw, 440px'; }
    if (!abre && a.loading) a.decoding = 'async';
  }
  const p = Object.entries(a).filter(([k]) => !k.startsWith('hint-')).map(([k, x]) => `${js(EVENTO[k] || k)}: ${x === '' && k !== 'alt' ? 'true' : valor(x, loc)}`);
  return `h(${js(n.name)}, ${p.length ? '{ ' + p.join(', ') + ' }' : 'null'}${filhos(n, loc).map((c) => ', ' + c).join('')})`;
}
const raiz = parseDocument(corpo, { lowerCaseTags: false, lowerCaseAttributeNames: false, recognizeSelfClosing: true });
const arvore = filhos(raiz, new Set());
if (arvore.length !== 1) throw new Error('esperava uma raiz só');
const modulo = `import { h, Fragment, Component as Base } from 'preact';
class DCLogic extends Base {}
${classe}
Component.prototype.render = function () { const v = this.renderVals(); return ${arvore[0]}; };
export { Component, h };`;

const comum = { bundle: true, write: false, minify: true, target: ['es2020', 'safari14'], charset: 'utf8', legalComments: 'none' };
const monta = async (codigo, extra) => (await esbuild.build({ ...comum, ...extra, stdin: { contents: codigo, resolveDir: AQUI, loader: 'js' } })).outputFiles[0].text;
const pagina = await monta(`${modulo}
import { renderToString } from 'preact-render-to-string';
export const html = renderToString(h(Component, { whatsapp: '${FONE}' }));`, { format: 'esm', platform: 'node' });
const { html } = await import('data:text/javascript;base64,' + Buffer.from(pagina).toString('base64'));
const app = await monta(`${modulo}
import { hydrate } from 'preact';
hydrate(h(Component, { whatsapp: '${FONE}' }), document.getElementById('site'));`, { format: 'iife' });
const marca = (t) => createHash('sha256').update(t).digest('hex').slice(0, 10);
fs.writeFileSync(path.join(SAIDA, 'site.js'), app);

// 4. A abertura espera o logotipo carregar (até 2 s). Se a internet não ajudar, o site abre sem ela.
const espera = `(function(d){var r=d.documentElement,m=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;if(m)return;r.classList.add('espera');var f=['img/logo-grande.webp','img/logo-letras.webp'],n=0,t=setTimeout(function(){r.classList.add('sem-intro');r.classList.remove('espera')},2000);f.forEach(function(u){var i=new Image();i.onload=function(){if(++n===f.length){clearTimeout(t);r.classList.remove('espera')}};i.src=u})})(document)`;
const fontes = `@font-face{font-family:Archivo;font-weight:400 900;font-stretch:62% 125%;font-display:swap;src:url(fontes/archivo.woff2) format('woff2')}
@font-face{font-family:'IBM Plex Mono';font-weight:400;font-display:swap;src:url(fontes/plex-400.woff2) format('woff2')}
@font-face{font-family:'IBM Plex Mono';font-weight:600;font-display:swap;src:url(fontes/plex-600.woff2) format('woff2')}`;
const css = fontes + estilo + `.espera .intro,.espera .intro *,.espera .intro *::after,.espera .hero *,.espera .in-cab{animation-play-state:paused!important}.sem-intro{--hero:.1s!important}.sem-intro .intro{display:none}.sem-intro .burger{animation-delay:0s}.sem-intro .in-cab{animation:none}`;
const ficha = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Restaurant', name: 'Meu Chapa Burger', alternateName: 'Meu Chapa Burguer', url: ENDERECO, image: ENDERECO + 'img/compartilhar.jpg', logo: ENDERECO + 'img/icone-512.png', telephone: '+55 84 98124-9396', servesCuisine: ['Hambúrguer', 'Lanches'], menu: ENDERECO + '#cardapio', sameAs: ['https://www.instagram.com/meuchapaburger'], address: { '@type': 'PostalAddress', streetAddress: 'R. Nossa Sra. do Rosário, 167, Felipe Camarão', addressLocality: 'Natal', addressRegion: 'RN', postalCode: '59072-220', addressCountry: 'BR' }, openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: '18:00', closes: '23:00' }] });
const sha = (t) => `'sha256-${createHash('sha256').update(t).digest('base64')}'`;
const csp = `default-src 'none'; script-src 'self' ${sha(espera)}; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; manifest-src 'self'; frame-src https://www.google.com; base-uri 'none'; form-action 'none'`;
fs.writeFileSync(path.join(SAIDA, 'index.html'), `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${TITULO}</title>
<meta name="description" content="${RESUMO}">
<link rel="canonical" href="${ENDERECO}">
<meta name="theme-color" content="#0B0908">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="Meu Chapa Burger">
<meta property="og:title" content="Meu Chapa Burger, Natal RN">
<meta property="og:description" content="O sabor que conquista na primeira mordida. Veja o cardápio e peça pelo WhatsApp.">
<meta property="og:url" content="${ENDERECO}">
<meta property="og:image" content="${ENDERECO}img/compartilhar.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Logotipo do Meu Chapa Burger com brasas">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="img/icone-64.png" type="image/png" sizes="64x64">
<link rel="apple-touch-icon" href="img/icone-180.png">
<link rel="preload" href="fontes/archivo.woff2" as="font" type="font/woff2" crossorigin>
<style>${css}</style>
<script>${espera}</script>
<script src="site.js?v=${marca(app)}" defer></script>
<script type="application/ld+json">${ficha}</script>
</head>
<body><div id="site">${html}</div></body>
</html>
`);
fs.writeFileSync(path.join(SAIDA, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${ENDERECO}sitemap.xml\n`);
fs.writeFileSync(path.join(SAIDA, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${ENDERECO}</loc></url></urlset>\n`);
fs.writeFileSync(path.join(SAIDA, '.nojekyll'), '');
fs.writeFileSync(path.join(SAIDA, '404.html'), `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Página não encontrada | Meu Chapa Burger</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:20px;padding:24px;box-sizing:border-box;background:#0B0908;color:#FAF7F2;font:18px/1.5 Arial,sans-serif;text-align:center}h1{margin:0;font-size:34px;line-height:1.1}p{margin:0}a{display:inline-flex;align-items:center;min-height:52px;padding:0 26px;border-radius:4px;background:#D81E2C;color:#fff;font-weight:700;text-decoration:none}</style>
</head>
<body><h1>Essa página não existe, meu chapa</h1><p>Mas o cardápio está logo ali.</p><a href="${new URL(ENDERECO).pathname}">Ver o cardápio</a></body>
</html>
`);
console.log('index.html', Math.round(fs.statSync(path.join(SAIDA, 'index.html')).size / 1024) + ' KB', 'site.js', Math.round(app.length / 1024) + ' KB', 'artigos', (html.match(/<article/g) || []).length, 'blob', html.includes('_blob'), 'chaves', html.includes('{{'));
