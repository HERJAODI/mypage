// Bygger statisk side: recipes/*.md + static/* -> dist/
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, cpSync } from 'node:fs';

const SITE = { name: 'Oppskrifter', lang: 'nb' };
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>')
  .replace(/\[(.+?)\]\((https?:[^)]+)\)/g, '<a href="$2">$1</a>');

function parse(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  (m ? m[1] : '').split('\n').forEach(l => { const i = l.indexOf(':'); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
  return { meta, body: m ? m[2] : src };
}

function render(body) {
  let out = '', list = null, ing = false;
  const close = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const line of body.split('\n')) {
    let m;
    if ((m = line.match(/^##\s+(.*)/))) { close(); ing = /ingrediens/i.test(m[1]); out += `<h2>${inline(m[1])}</h2>`; }
    else if ((m = line.match(/^[-*]\s+(.*)/))) { if (list !== 'ul') { close(); list = 'ul'; out += `<ul${ing ? ' class="ing"' : ''}>`; } out += `<li>${inline(m[1])}</li>`; }
    else if ((m = line.match(/^\d+\.\s+(.*)/))) { if (list !== 'ol') { close(); list = 'ol'; out += '<ol>'; } out += `<li>${inline(m[1])}</li>`; }
    else if (line.trim()) { close(); out += `<p>${inline(line)}</p>`; }
  }
  close(); return out;
}

const page = (title, content, root = '') => `<!doctype html>
<html lang="${SITE.lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><link rel="stylesheet" href="${root}style.css"></head>
<body><main><header class="top"><a href="${root || './'}">← ${SITE.name}</a></header>${content}
<footer>herjan.no</footer></main></body></html>`;

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('static', 'dist', { recursive: true });

const recipes = readdirSync('recipes').filter(f => f.endsWith('.md')).map(f => {
  const slug = f.replace(/\.md$/, '');
  const { meta, body } = parse(readFileSync(`recipes/${f}`, 'utf8'));
  return { slug, title: meta.title || slug, portions: meta.portions || '', tags: (meta.tags || '').split(',').map(t => t.trim()).filter(Boolean), body };
}).sort((a, b) => a.title.localeCompare(b.title, 'nb'));

for (const r of recipes) {
  mkdirSync(`dist/${r.slug}`, { recursive: true });
  const html = `<h1>${esc(r.title)}</h1><p class="meta">${esc(r.portions)}${r.portions && r.tags.length ? ' · ' : ''}${esc(r.tags.join(', '))}</p>${render(r.body)}
<script>document.querySelectorAll('.ing li').forEach(li=>li.onclick=()=>li.classList.toggle('done'))</script>`;
  writeFileSync(`dist/${r.slug}/index.html`, page(r.title, html, '../'));
}

const allTags = [...new Set(recipes.flatMap(r => r.tags))].sort((a, b) => a.localeCompare(b, 'nb'));
const idx = `<h1>${SITE.name}</h1>
<input id="q" type="search" placeholder="Søk …" autocomplete="off">
<div class="tags">${allTags.map(t => `<button data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
<ul class="list">${recipes.map(r => `<li data-s="${esc((r.title + ' ' + r.tags.join(' ')).toLowerCase())}" data-t="${esc(r.tags.join('|'))}"><a href="${r.slug}/">${esc(r.title)}<small>${esc(r.tags.join(', '))}</small></a></li>`).join('')}</ul>
<p class="empty" id="empty">Ingen treff.</p>
<script>
const q=document.getElementById('q'),items=[...document.querySelectorAll('.list li')],btns=[...document.querySelectorAll('.tags button')];let tag='';
function f(){const s=q.value.toLowerCase().trim();let n=0;items.forEach(li=>{const ok=li.dataset.s.includes(s)&&(!tag||li.dataset.t.split('|').includes(tag));li.hidden=!ok;if(ok)n++});document.getElementById('empty').style.display=n?'none':'block'}
q.oninput=f;btns.forEach(b=>b.onclick=()=>{tag=tag===b.dataset.t?'':b.dataset.t;btns.forEach(x=>x.classList.toggle('on',x.dataset.t===tag));f()});
</script>`;
writeFileSync('dist/index.html', page(SITE.name, idx));
console.log(`Bygget ${recipes.length} oppskrifter -> dist/`);
