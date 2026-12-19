// volkXiTi — transcrição OPCIONAL e leve (só sob demanda, nada baixa na instalação)
// Caminho principal sem IA: importe um .srt (motor/srt.mjs).
// Se você já tiver o Whisper da OpenAI instalado no Python (pip install openai-whisper),
// este script usa o modelo "tiny" (o menor, ~75 MB, baixa 1x no primeiro uso) ou "base".
// Uso: node motor/transcrever-opcional.mjs --pasta video-NOME [--modelo tiny|base]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { resolverPasta } from './dependencias.mjs';
import { srtParaPalavras } from './srt.mjs';

const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : null; };
const pasta = resolverPasta(arg('pasta') || '.');
const modelo = ['tiny', 'base'].includes(arg('modelo')) ? arg('modelo') : 'tiny';
const ed = (() => { try { return JSON.parse(fs.readFileSync(path.join(pasta, 'edicao.json'), 'utf8')); } catch { return {}; } })();
const video = path.join(pasta, ed.narracao || ed.video || 'original.mp4');
if (!fs.existsSync(video)) { console.error('Não achei o vídeo:', video); process.exit(1); }
const tem = spawnSync('sh', ['-c', 'command -v whisper'], { encoding: 'utf8' }).status === 0;
if (!tem) {
  console.error('Whisper não instalado (é opcional). Opções:');
  console.error('  1) importe um .srt:  node motor/srt.mjs --pasta ' + path.basename(pasta) + ' --srt legenda.srt');
  console.error('  2) instale o leve:   pip install --user openai-whisper   (modelo tiny baixa ~75 MB 1x)');
  process.exit(2);
}
console.log(`Transcrevendo com Whisper "${modelo}" (sequencial, pode demorar nesta máquina)...`);
const r = spawnSync('whisper', [video, '--model', modelo, '--language', 'pt', '--output_format', 'srt', '--output_dir', pasta, '--fp16', 'False'], { stdio: 'inherit' });
if (r.status !== 0) process.exit(1);
const srt = path.basename(video).replace(/\.[^.]+$/, '') + '.srt';
if (!fs.existsSync(path.join(pasta, srt))) { console.error('O Whisper rodou mas não gerou', srt); process.exit(1); }
const palavras = srtParaPalavras(fs.readFileSync(path.join(pasta, srt), 'utf8'));
fs.writeFileSync(path.join(pasta, 'palavras.json'),
  JSON.stringify({ duracao: palavras.at(-1)?.t1 || 0, texto: palavras.map((p) => p.w).join(' '), palavras }, null, 1));
console.log(palavras.length, 'palavras -> palavras.json');
