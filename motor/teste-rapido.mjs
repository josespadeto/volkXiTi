// volkXiTi — teste rápido de sanidade (npm test)
// Confere sintaxe de todos os módulos e o comportamento básico da legenda .srt.
// Não renderiza vídeo: para o teste completo, rode `npm run exemplo`.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { srtParaPalavras } from './srt.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0;
const conferir = (nome, ok) => {
  console.log((ok ? '  ok  ' : 'FALHA ') + nome);
  if (!ok) falhas++;
};

const modulos = [
  ...fs.readdirSync(path.join(RAIZ, 'motor')).filter((f) => f.endsWith('.mjs')).map((f) => 'motor/' + f),
  'interface/servidor.mjs',
];
for (const m of modulos) {
  const r = spawnSync(process.execPath, ['--check', path.join(RAIZ, m)], { encoding: 'utf8' });
  conferir('sintaxe ' + m, r.status === 0);
}

const palavras = srtParaPalavras(
  '1\n00:00:01,000 --> 00:00:03,000\nolá *mundo* bonito\n\n' +
  '2\n00:00:03,500 --> 00:00:04,000\nfim\n');
conferir('.srt válido vira palavras com tempo', palavras.length === 4 && palavras[0].t0 === 1);
conferir('.srt malformado não inventa palavras', srtParaPalavras('sem tempo nenhum').length === 0);
conferir('interface presente', fs.existsSync(path.join(RAIZ, 'interface', 'publico', 'index.html')));
for (const f of ['interface/publico/parear.html', 'interface/publico/manifest.webmanifest',
  'interface/publico/sw.js', 'interface/publico/icone.svg',
  'abrir-volkXiTi-celular.sh', 'abrir-volkXiTi-celular.bat'])
  conferir('modo celular: ' + f, fs.existsSync(path.join(RAIZ, f)));
const ajuda = spawnSync(process.execPath, [path.join(RAIZ, 'interface', 'servidor.mjs'), '--help'],
  { encoding: 'utf8' });
conferir('--help explica o modo celular', ajuda.status === 0 && ajuda.stdout.includes('--celular'));
conferir('licença AGPL presente', fs.existsSync(path.join(RAIZ, 'LICENSE')));

if (falhas) { console.error('\n' + falhas + ' falha(s) no teste rápido.'); process.exit(1); }
console.log('\nTeste rápido aprovado (' + modulos.length + ' módulos).');
