// volkXiTi — legenda escrita/colada na tela, sem arquivo .srt.
// Divide o texto falado em blocos curtos e distribui os tempos pela duração
// do vídeo (proporcional ao tamanho de cada bloco, com pausa curta entre eles).
// Leve e offline: sem modelo, sem IA paga. O resultado vira legenda.srt +
// palavras.json, e a legenda palavra a palavra queima igual à do .srt importado.
// Uso pelo terminal:
//   node motor/legenda-texto.mjs --pasta video-NOME --duracao 42 --texto "fala aqui"
//   node motor/legenda-texto.mjs --pasta video-NOME --duracao 42 --arquivo fala.txt
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolverPasta } from './dependencias.mjs';
import { srtParaPalavras } from './srt.mjs';

const MAX_PALAVRAS_BLOCO = 7;   // bloco curto, legível em tela vertical
const MAX_LETRAS_BLOCO = 42;
const PAUSA = 0.12;             // respiro entre blocos (s)
const MARGEM_INICIO = 0.15;     // primeira fala não cola no quadro 0

export function limparTextoLegenda(texto) {
  return String(texto || '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Quebra em frases e depois em blocos de até 7 palavras / 42 letras,
// sem partir palavra e respeitando a pontuação quando dá.
export function textoParaBlocos(texto) {
  const limpo = limparTextoLegenda(texto);
  if (!limpo) return [];
  const frases = limpo
    .split(/\n+/)
    .flatMap((linha) => linha.match(/[^.!?…]+[.!?…]+["')\]]*|[^.!?…]+$/g) || [])
    .map((f) => f.trim()).filter(Boolean);
  const blocos = [];
  for (const frase of frases) {
    const palavras = frase.split(/\s+/).filter(Boolean);
    let atual = [];
    const fechar = () => { if (atual.length) { blocos.push(atual.join(' ')); atual = []; } };
    for (const p of palavras) {
      const candidato = [...atual, p].join(' ');
      if (atual.length && (atual.length >= MAX_PALAVRAS_BLOCO || candidato.length > MAX_LETRAS_BLOCO))
        fechar();
      atual.push(p);
      if (/[,;:]$/.test(p) && atual.length >= 4) fechar(); // respiro natural da fala
    }
    fechar();
  }
  return blocos;
}

const pesoBloco = (texto) => Math.max(4, texto.replace(/\s/g, '').length);

// Distribui os blocos pela duração: tempo proporcional ao tamanho do texto.
// Devolve [{ inicio, fim, texto }] em segundos, dentro de [0, duracao].
export function distribuirTempos(blocos, duracao) {
  const dur = Number(duracao);
  if (!blocos.length) throw new Error('escreva ou cole o texto da legenda antes de distribuir os tempos');
  if (!Number.isFinite(dur) || dur <= 0)
    throw new Error('não consegui saber a duração do vídeo para distribuir a legenda — envie o vídeo primeiro');
  const util = Math.max(0.5, dur - MARGEM_INICIO - PAUSA * blocos.length);
  const pesos = blocos.map(pesoBloco);
  const total = pesos.reduce((a, b) => a + b, 0);
  let t = MARGEM_INICIO;
  return blocos.map((texto, i) => {
    const fatia = Math.max(0.4, util * pesos[i] / total);
    const inicio = Math.min(t, Math.max(0, dur - 0.3));
    const fim = Math.min(dur, Math.max(inicio + 0.3, inicio + fatia));
    t = fim + PAUSA;
    return { inicio: +inicio.toFixed(2), fim: +fim.toFixed(2), texto };
  });
}

export function textoParaLegenda(texto, duracao) {
  return distribuirTempos(textoParaBlocos(texto), duracao);
}

const tempoSrt = (s) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const p = (n, n2 = 2) => String(n).padStart(n2, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:` +
    `${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

export function blocosParaSrt(blocos) {
  return blocos.map((b, i) =>
    `${i + 1}\n${tempoSrt(b.inicio)} --> ${tempoSrt(b.fim)}\n${b.texto}\n`).join('\n');
}

// Valida blocos ajustados à mão na tela; devolve normalizados ou lança com
// mensagem clara em pt-BR. duracao (opcional) limita o fim ao vídeo.
export function validarBlocos(entrada, duracao) {
  if (!Array.isArray(entrada) || !entrada.length)
    throw new Error('nenhum bloco de legenda para salvar — escreva o texto e distribua os tempos');
  if (entrada.length > 500) throw new Error('legenda com blocos demais (máximo 500)');
  const dur = Number(duracao);
  const blocos = entrada.map((b, i) => {
    const texto = limparTextoLegenda(b && b.texto).replace(/\n+/g, ' ');
    const inicio = Number(b && b.inicio), fim = Number(b && b.fim);
    if (!texto) throw new Error(`o bloco ${i + 1} da legenda está sem texto`);
    if (!Number.isFinite(inicio) || !Number.isFinite(fim) || inicio < 0 || fim <= inicio)
      throw new Error(`o bloco ${i + 1} da legenda tem tempo inválido (fim precisa ser depois do início)`);
    return {
      inicio: +inicio.toFixed(2),
      fim: +(Number.isFinite(dur) && dur > 0 ? Math.min(fim, dur) : fim).toFixed(2),
      texto: texto.slice(0, 200),
    };
  }).sort((a, b) => a.inicio - b.inicio);
  for (let i = 1; i < blocos.length; i++)
    if (blocos[i].inicio < blocos[i - 1].fim)
      blocos[i].inicio = blocos[i - 1].fim; // encosta no anterior, sem sobrepor
  return blocos.filter((b) => b.fim > b.inicio);
}

// Grava legenda.srt + palavras.json na pasta do projeto (mesmo formato do
// .srt importado, para o motor queimar a legenda do mesmo jeito).
export function gravarLegenda(pasta, blocos) {
  const srt = blocosParaSrt(blocos);
  const palavras = srtParaPalavras(srt);
  if (!palavras.length) throw new Error('não consegui gerar a legenda a partir desse texto');
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, 'legenda.srt'), srt);
  fs.writeFileSync(path.join(pasta, 'palavras.json'),
    JSON.stringify({ duracao: palavras.at(-1)?.t1 || 0,
      texto: palavras.map((p) => p.w).join(' '), palavras }, null, 1));
  return { blocos: blocos.length, palavras: palavras.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : null; };
  const pasta = resolverPasta(arg('pasta') || '.');
  const duracao = Number(arg('duracao'));
  const texto = arg('arquivo') ? fs.readFileSync(path.resolve(pasta, arg('arquivo')), 'utf8')
    : arg('texto') || '';
  try {
    const blocos = textoParaLegenda(texto, duracao);
    const r = gravarLegenda(pasta, blocos);
    console.log(`Legenda escrita pronta: ${r.blocos} blocos, ${r.palavras} palavras -> legenda.srt + palavras.json`);
    for (const b of blocos) console.log(`  ${b.inicio.toFixed(1)}s–${b.fim.toFixed(1)}s  ${b.texto}`);
  } catch (e) {
    console.error('Erro: ' + e.message);
    console.error('Uso: node motor/legenda-texto.mjs --pasta video-NOME --duracao SEGUNDOS --texto "fala aqui"');
    process.exit(1);
  }
}
