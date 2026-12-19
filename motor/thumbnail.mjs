// volkXiTi — thumbnail/capa leve com ffmpeg puro
// Uso: node motor/thumbnail.mjs --pasta video-NOME --texto "TÍTULO" [--tempo 1.5] [--vertical]
// Saída: thumb.jpg 1280x720 (ou capa.jpg 1080x1920 com --vertical)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { caminhoFfmpeg, exigirFfmpeg, fonteLivre, resolverPasta } from './dependencias.mjs';

const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : null; };
const pasta = resolverPasta(arg('pasta') || '.');
const vertical = process.argv.includes('--vertical');
const [W, H] = vertical ? [1080, 1920] : [1280, 720];
const texto = (arg('texto') || 'volkXiTi').toUpperCase();
const tempo = arg('tempo') || '1.5';
const ed = (() => { try { return JSON.parse(fs.readFileSync(path.join(pasta, 'edicao.json'), 'utf8')); } catch { return {}; } })();
const video = [ed.saida, ed.video, 'video_editado.mp4', 'original.mp4'].filter(Boolean)
  .map((v) => path.join(pasta, v)).find((v) => fs.existsSync(v));
const fonte = caminhoFfmpeg(fonteLivre());
fs.mkdirSync(pasta, { recursive: true });
const linhas = texto.slice(0, 90).split(/\s+/).filter(Boolean)
  .reduce((ls, w) => { const u = ls.at(-1); if (u && (u + ' ' + w).length <= 14) ls[ls.length - 1] = u + ' ' + w; else ls.push(w.slice(0, 16)); return ls; }, [])
  .slice(0, vertical ? 5 : 3);
const txt = path.join(pasta, '.thumb.txt');
fs.writeFileSync(txt, linhas.join('\n'));
// título comprido encolhe para caber na largura e na altura
const maiorLinha = Math.max(...linhas.map((l) => l.length), 1);
const fonteTam = Math.max(40, Math.min(vertical ? 110 : 96,
  Math.floor((W - 90) / (maiorLinha * 0.72)), Math.floor((vertical ? 620 : 330) / linhas.length)));
const saida = path.join(pasta, vertical ? 'capa.jpg' : 'thumb.jpg');
const durVideo = video ? (() => { const m = String(spawnSync(exigirFfmpeg(), ['-hide_banner', '-i', video]).stderr).match(/Duration: (\d+):(\d+):([\d.]+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; })() : 0;
const tempoOk = String(durVideo && +tempo >= durVideo ? Math.max(0, durVideo / 2) : Math.max(0, +tempo || 0));
const entrada = video ? ['-ss', tempoOk, '-i', video] : ['-f', 'lavfi', '-i', `color=c=0x14100D:s=${W}x${H}`];
const r = spawnSync(exigirFfmpeg(), ['-hide_banner', '-loglevel', 'error', '-y', ...entrada,
  '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},eq=brightness=-0.08:saturation=1.1,drawtext=fontfile='${fonte}':textfile='${caminhoFfmpeg(txt)}':expansion=none:fontsize=${fonteTam}:fontcolor=white:borderw=8:bordercolor=black:x=(w-text_w)/2:y=h-text_h-${vertical ? 420 : 90}:line_spacing=14`,
  '-frames:v', '1', '-q:v', '3', saida], { stdio: 'inherit' });
fs.rmSync(txt, { force: true });
if (r.status !== 0) { console.error('Não consegui gerar a thumbnail (veja o erro do ffmpeg acima).'); process.exit(1); }
console.log('Pronto:', saida);
