// volkXiTi — carrossel leve 1080x1350 com ffmpeg puro (sem navegador/Playwright)
// Uso: node motor/carrossel.mjs --pasta video-NOME --titulo "Capa" --slides "Slide 1|Slide 2|Slide 3"
// Gera carrossel/slide-01.png ... + legenda.txt na pasta do projeto.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { caminhoFfmpeg, exigirFfmpeg, fonteLivre, resolverPasta } from './dependencias.mjs';

const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : null; };
const pasta = resolverPasta(arg('pasta') || '.');
const titulo = arg('titulo') || 'volkXiTi';
const slides = [titulo, ...(arg('slides') || '').split('|').map((s) => s.trim()).filter(Boolean)].slice(0, 20);
if (slides.length < 2) console.log('Aviso: carrossel só com a capa (passe --slides "Um|Dois|Três").');
const saida = path.join(pasta, 'carrossel');
fs.mkdirSync(saida, { recursive: true });
const fonte = caminhoFfmpeg(fonteLivre());
const FFMPEG = exigirFfmpeg();
const quebra = (t, n = 16) => { const ws = t.split(/\s+/).flatMap((w) => w.length > n ? w.match(new RegExp('.{1,' + n + '}', 'g')) : [w]); const ls = []; let l = ''; for (const w of ws) { if ((l + ' ' + w).trim().length > n && l) { ls.push(l); l = w; } else l = (l + ' ' + w).trim(); } if (l) ls.push(l); return ls.join('\n'); };

for (const f of fs.readdirSync(saida)) if (/^slide-\d{2}\.png$/.test(f)) fs.rmSync(path.join(saida, f), { force: true });
slides.forEach((texto, i) => {
  const arq = path.join(saida, `slide-${String(i + 1).padStart(2, '0')}.png`);
  const txt = path.join(saida, `.slide-${i}.txt`);
  fs.writeFileSync(txt, quebra(texto.toUpperCase(), i === 0 ? 14 : 18));
  const fundo = i === 0 ? '0x14100D' : '0xF3EAD9', cor = i === 0 ? '0xF3EAD9' : '0x14100D';
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${fundo}:s=1080x1350`,
    '-vf', `drawtext=fontfile='${fonte}':textfile='${caminhoFfmpeg(txt)}':expansion=none:fontsize=${i === 0 ? 84 : 62}:fontcolor=${cor}:x=(w-text_w)/2:y=(h-text_h)/2:line_spacing=18,drawtext=fontfile='${fonte}':text='${i + 1}/${slides.length}':fontsize=36:fontcolor=0xB3402A:x=w-text_w-48:y=h-84`,
    '-frames:v', '1', arq], { stdio: 'inherit' });
  fs.rmSync(txt, { force: true });
  if (r.status !== 0) { console.error('Falhou no slide', i + 1); process.exit(1); }
  console.log('slide', arq);
});
fs.writeFileSync(path.join(saida, 'legenda.txt'), `${titulo}\n\n${slides.slice(1).join('\n')}\n`);
console.log('Carrossel pronto em', saida);
