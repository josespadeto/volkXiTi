// volkXiTi — teste rápido de sanidade (npm test)
// Confere sintaxe de todos os módulos e o comportamento básico da legenda .srt.
// Não renderiza vídeo: para o teste completo, rode `npm run exemplo`.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { srtParaPalavras } from './srt.mjs';
import { montarEdicao } from './montar.mjs';
import { textoParaLegenda, blocosParaSrt, validarBlocos } from './legenda-texto.mjs';
import { matrizQr, qrSvg } from '../interface/qr.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0;
const conferir = (nome, ok) => {
  console.log((ok ? '  ok  ' : 'FALHA ') + nome);
  if (!ok) falhas++;
};

const modulos = [
  ...fs.readdirSync(path.join(RAIZ, 'motor')).filter((f) => f.endsWith('.mjs')).map((f) => 'motor/' + f),
  'interface/servidor.mjs', 'interface/qr.mjs',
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
conferir('montagem padrão preenche a tela (encaixe cortar)', montarEdicao([], {}).encaixe === 'cortar');
conferir('fundo borrado só quando pedido', montarEdicao([], { encaixe: 'fundo-borrado' }).encaixe === 'fundo-borrado');
const html = fs.readFileSync(path.join(RAIZ, 'interface', 'publico', 'index.html'), 'utf8');
conferir('interface tem seletor de enquadramento', html.includes('id="encaixe"'));
conferir('interface avisa sem legenda .srt', html.includes('sai SEM legenda'));
conferir('licença AGPL presente', fs.existsSync(path.join(RAIZ, 'LICENSE')));
// legenda escrita sem .srt (0.5.0)
const blocosEscritos = textoParaLegenda(
  'Olá mundo, este é um teste de legenda escrita. Ela aparece palavra por palavra no vídeo!', 6);
conferir('legenda escrita vira blocos com tempos', blocosEscritos.length >= 2 &&
  blocosEscritos[0].inicio >= 0 && blocosEscritos.at(-1).fim <= 6 &&
  blocosEscritos.every((b, i) => b.fim > b.inicio && (i === 0 || b.inicio >= blocosEscritos[i - 1].fim)));
conferir('legenda escrita gera .srt que volta como palavras',
  srtParaPalavras(blocosParaSrt(blocosEscritos)).length >= 10);
let erroTextoVazio = false;
try { textoParaLegenda('   ', 6); } catch { erroTextoVazio = true; }
conferir('legenda escrita vazia é recusada com erro', erroTextoVazio);
let erroSemDuracao = false;
try { textoParaLegenda('fala qualquer', 0); } catch { erroSemDuracao = true; }
conferir('legenda escrita sem duração é recusada com erro', erroSemDuracao);
conferir('blocos ajustados à mão são validados',
  validarBlocos([{ inicio: 0.2, fim: 2, texto: 'oi' }], 6)[0].texto === 'oi');
conferir('interface tem editor de legenda escrita', html.includes('id="legenda-texto"') &&
  html.includes('id="distribuir-legenda"'));
conferir('interface tem título de destaque e filtro de cor',
  html.includes('id="titulo-destaque"') && html.includes('id="filtro"'));
// QR local de pareamento (0.5.0)
const matriz = matrizQr('http://192.168.0.10:4610/parear?c=abc123');
conferir('QR local gera matriz com localizadores', matriz.length === 29 &&
  matriz[0][0] && matriz[0][6] && matriz[6][0] && !matriz[7][0]);
conferir('QR local gera SVG', qrSvg('http://192.168.0.10:4610/parear?c=abc123').includes('<svg'));
let erroQrLongo = false;
try { matrizQr('a'.repeat(500)); } catch { erroQrLongo = true; }
conferir('QR local recusa texto longo demais', erroQrLongo);

// música de fundo escolhível (PC 0.6.0)
conferir('interface tem seletor/prévia/envio de música', html.includes('id="musica"') &&
  html.includes('id="musica-ouvir"') && html.includes('id="musica-arquivo"') &&
  html.includes('id="musica-volume"') && html.includes('id="musica-repetir"') &&
  html.includes('id="musica-abaixar"'));
// regressão 0.6.1: código da música fora do painel do celular (senão os
// botões de música só ligavam após clicar em "Gerar QR/código novo")
conferir('música ligada ao abrir a página, fora do painel celular',
  html.indexOf('async function carregarMusicas') > html.indexOf("$('celular-revogar').addEventListener") &&
  html.includes("carregarMusicas();\npainelCelular();"));
conferir('interface linka bibliotecas gratuitas sem embutir música de terceiros',
  html.includes('youtube.com/audiolibrary/music') && html.includes('pixabay.com/music'));
if (falhas) { console.error('\n' + falhas + ' falha(s) no teste rápido.'); process.exit(1); }
console.log('\nTeste rápido aprovado (' + modulos.length + ' módulos).');
