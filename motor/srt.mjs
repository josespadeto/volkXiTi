// volkXiTi — importa legenda .srt e gera palavras.json (tempo estimado por palavra)
// Uso: node motor/srt.mjs --pasta video-NOME --srt legenda.srt
// Sem IA e sem download: distribui as palavras de cada bloco pelo tempo do bloco.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolverPasta } from './dependencias.mjs';

export function srtParaPalavras(texto) {
  const palavras = [];
  const blocos = String(texto).replace(/^\ufeff/, '').replace(/\r/g, '').split(/\n\n+/);
  // milissegundos podem vir com 1-3 dígitos: ,5 = 500 ms
  const tempo = (s) => { const m = s.match(/(\d+):(\d{1,2}):(\d{1,2})[,.](\d{1,3})/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0') / 1000 : null; };
  for (const b of blocos) {
    const linhas = b.split('\n').filter(Boolean);
    const i = linhas.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    let [a, z] = linhas[i].split('-->').map((x) => tempo(x.trim()));
    const txt = linhas.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\{[^}]*\}/g, '').trim();
    if (a == null || z == null || !txt) continue;
    if (z <= a) z = a + 0.5; // fim antes do começo: assume meio segundo
    const ws = txt.split(/\s+/).filter(Boolean);
    const passo = (z - a) / ws.length;
    ws.forEach((w, k) => palavras.push({ w, t0: +(a + k * passo).toFixed(3), t1: +(a + (k + 1) * passo).toFixed(3) }));
  }
  return palavras.sort((x, y) => x.t0 - y.t0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : null; };
  const pasta = resolverPasta(arg('pasta') || '.');
  const srt = arg('srt');
  if (!srt) { console.error('Uso: node motor/srt.mjs --pasta video-NOME --srt legenda.srt'); process.exit(1); }
  const caminho = path.resolve(pasta, srt);
  if (!fs.existsSync(caminho)) { console.error('Não achei a legenda:', caminho); process.exit(1); }
  const palavras = srtParaPalavras(fs.readFileSync(caminho, 'utf8'));
  if (!palavras.length) {
    console.error('Nenhuma fala com tempo encontrada nesse .srt. O formato esperado é:');
    console.error('  1\n  00:00:01,000 --> 00:00:03,000\n  texto da fala');
    process.exit(2);
  }
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, 'palavras.json'),
    JSON.stringify({ duracao: palavras.at(-1)?.t1 || 0, texto: palavras.map((p) => p.w).join(' '), palavras }, null, 1));
  console.log(palavras.length, 'palavras ->', path.join(pasta, 'palavras.json'));
}
