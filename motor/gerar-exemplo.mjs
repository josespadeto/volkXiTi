// volkXiTi — gera um exemplo curto sintético e edita (teste rápido, sem IA)
// Uso: node motor/gerar-exemplo.mjs   → projetos/video-exemplo/video_editado.mp4
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { RAIZ, exigirFfmpeg } from './dependencias.mjs';
import { montarEdicao } from './montar.mjs';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`volkXiTi — exemplo rápido
Uso: node motor/gerar-exemplo.mjs
Gera um vídeo sintético de 6 s e edita em projetos/video-exemplo/
(sobrescreve só esse projeto de teste). Serve para conferir a instalação.`);
  process.exit(0);
}

const pasta = path.join(RAIZ, 'projetos', 'video-exemplo');
console.log('Gerando o exemplo em projetos/video-exemplo/ (sobrescreve esse projeto de teste, só ele).');
fs.mkdirSync(pasta, { recursive: true });
const FFMPEG = exigirFfmpeg();
// vídeo sintético 720x1280, 6 s, com tom de voz simulado (sine) — leve de gerar
let r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=30:d=6',
  '-f', 'lavfi', '-i', 'sine=frequency=220:d=6',
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-shortest', path.join(pasta, 'original.mp4')], { stdio: 'inherit' });
if (r.status !== 0) process.exit(1);
const palavras = 'isto é um *teste* rápido do volkXiTi leve na sua máquina'.split(' ')
  .map((w, i) => ({ w, t0: +(0.3 + i * 0.55).toFixed(2), t1: +(0.8 + i * 0.55).toFixed(2) }));
fs.writeFileSync(path.join(pasta, 'palavras.json'),
  JSON.stringify({ duracao: 6, texto: palavras.map((p) => p.w).join(' '), palavras }, null, 1));
fs.writeFileSync(path.join(pasta, 'edicao.json'),
  JSON.stringify(montarEdicao(palavras, { musica: 'suave' }), null, 1));
r = spawnSync(process.execPath, [path.join(RAIZ, 'motor', 'editar.mjs'), '--pasta', 'video-exemplo'], { stdio: 'inherit', cwd: RAIZ });
process.exit(r.status ?? 1);
