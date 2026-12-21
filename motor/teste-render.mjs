// volkXiTi — teste de regressão de renderização (npm run test:render)
// Reproduz os problemas relatados em 2026-12-19: vídeo horizontal em saída 9:16
// ficava deitado no meio (fundo borrado) e legenda ausente sem aviso.
// Gera vídeos sintéticos, renderiza e confere dimensões + legenda no quadro.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { textoParaLegenda, gravarLegenda } from './legenda-texto.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'volkxiti-teste-'));
let falhas = 0;
const conferir = (nome, ok) => { console.log((ok ? '  ok  ' : 'FALHA ') + nome); if (!ok) falhas++; };
const rodar = (cmd, args, op = {}) => spawnSync(cmd, args, { encoding: 'utf8', cwd: RAIZ, ...op });

const SRT = '1\n00:00:00,300 --> 00:00:02,800\nOla mundo teste legenda\n';
function cenario(nome, tamanho, { comSrt = true, horizontal = false, encaixe = 'cortar',
  legendaEscrita = false, filtro = '', edicaoExtra = null, rotacao = 0, dur = 3, audioOriginal = true } = {}) {
  const pasta = path.join(TMP, 'video-' + nome);
  fs.mkdirSync(pasta, { recursive: true });
  rodar('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi',
    '-i', `color=c=0x204060:size=${tamanho}:rate=30:duration=${dur}`,
    '-f', 'lavfi', '-i', audioOriginal ? `sine=frequency=220:duration=${dur}` : 'anullsrc=r=48000:cl=stereo',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-t', String(dur), '-shortest',
    path.join(pasta, 'original.mp4')]);
  if (comSrt) {
    fs.writeFileSync(path.join(pasta, 'legenda.srt'), SRT);
    rodar(process.execPath, ['motor/srt.mjs', '--pasta', pasta, '--srt', 'legenda.srt']);
  }
  if (legendaEscrita)
    gravarLegenda(pasta, textoParaLegenda('Ola mundo teste legenda escrita na tela', 3));
  rodar(process.execPath, ['motor/montar.mjs', '--pasta', pasta,
    horizontal ? '--horizontal' : '--vertical', '--encaixe', encaixe, '--sem-musica', '--refazer']);
  if (filtro || edicaoExtra) {
    const arq = path.join(pasta, 'edicao.json');
    const ed = JSON.parse(fs.readFileSync(arq, 'utf8'));
    if (filtro) ed.filtro = filtro;
    if (edicaoExtra) Object.assign(ed, edicaoExtra);
    fs.writeFileSync(arq, JSON.stringify(ed, null, 1));
  }
  if (rotacao) { // metadado de rotação como o celular grava (displaymatrix)
    const tmp = path.join(pasta, 'rot.mp4');
    rodar('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(pasta, 'original.mp4'),
      '-c', 'copy', '-metadata:s:v', 'rotate=' + rotacao, tmp]);
    if (fs.existsSync(tmp)) fs.renameSync(tmp, path.join(pasta, 'original.mp4'));
  }
  const r = rodar(process.execPath, ['motor/editar.mjs', '--pasta', pasta]);
  const saida = path.join(pasta, 'video_editado.mp4');
  const probe = rodar('ffprobe', ['-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height', '-of', 'csv=p=0', saida]);
  const [w, h] = (probe.stdout || '').trim().split(',').map(Number);
  // quadro do meio: legenda queimada muda os pixels da faixa da legenda
  const quadro = path.join(pasta, 'quadro.png');
  rodar('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1.5', '-i', saida,
    '-frames:v', '1', '-vf', 'crop=iw:ih/4:0:ih*0.62,scale=64:64', quadro]);
  return { pasta, saida, w, h, log: (r.stdout || '') + (r.stderr || ''),
    quadroBytes: fs.existsSync(quadro) ? fs.readFileSync(quadro) : Buffer.alloc(0) };
}

const vert = cenario('horiz-para-vertical', '1280x720');
conferir('horizontal -> 9:16 sai 1080x1920', vert.w === 1080 && vert.h === 1920);
const semLeg = cenario('sem-legenda', '1280x720', { comSrt: false });
conferir('sem .srt avisa que sai sem legenda', /SEM legenda/.test(semLeg.log));
conferir('legenda queimada muda o quadro (com != sem)',
  vert.quadroBytes.length > 0 && !vert.quadroBytes.equals(semLeg.quadroBytes));
const escrita = cenario('legenda-escrita', '1280x720', { comSrt: false, legendaEscrita: true, filtro: 'vivo' });
conferir('legenda escrita sem .srt sai 1080x1920', escrita.w === 1080 && escrita.h === 1920);
conferir('legenda escrita queimada muda o quadro (com != sem)',
  escrita.quadroBytes.length > 0 && !escrita.quadroBytes.equals(semLeg.quadroBytes));
conferir('filtro de cor básico é aplicado', /Filtro de cor: vivo/.test(escrita.log));
const horiz = cenario('vertical-para-horizontal', '720x1280', { horizontal: true });
conferir('vertical -> 16:9 sai 1920x1080', horiz.w === 1920 && horiz.h === 1080);

// QA celular: o vídeo tem que OCUPAR a tela (não só legenda e som).
// Cor média do quadro inteiro: fundo sintético 0x204060 é azulado e
// escuro; tela preta (vídeo fora) teria média ~0 nos três canais.
function corMedia(saida) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', '1.5', '-i', saida,
    '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 1024 });
  const b = r.stdout || Buffer.alloc(0);
  return b.length >= 3 ? [b[0], b[1], b[2]] : [0, 0, 0];
}
for (const [nome, tam, op] of [
  ['ocupacao-vertical', '720x1280', {}],
  ['ocupacao-quadrado', '1080x1080', {}],
  ['ocupacao-fundo-borrado', '1280x720', { encaixe: 'fundo-borrado' }],
  ['ocupacao-zoom-extremo', '1280x720', { edicaoExtra: { zooms: [{ t: 0, zoom: 5 }], carimbos: [{ t: 0.2, txt: 'TESTE', zoom: 0.5, final: true }] } }],
  ['ocupacao-rotacao-90', '1280x720', { rotacao: 90 }],
  ['ocupacao-rotacao-270', '1280x720', { rotacao: 270 }],
  ['ocupacao-impar', '718x1278', {}],
]) {
  const c = cenario(nome, tam, op);
  const [r, g, b] = corMedia(c.saida);
  conferir(nome + ' sai 1080x1920 e vídeo ocupa a tela (cor média ' + [r, g, b].join(',') + ')',
    c.w === 1080 && c.h === 1920 && b > 40 && b > r);
}

// música enviada pelo usuário (PC 0.6.0): loop, sem loop, fade, volume e ducking.
// Música sintética de 2 s (1234 Hz) posta em sons/musicas, como o usuário faria;
// mede-se o volume médio só na faixa dos 1234 Hz de cada trecho da saída.
const pastaMusicas = path.join(RAIZ, 'sons', 'musicas');
fs.mkdirSync(pastaMusicas, { recursive: true });
const arqMusicaTeste = path.join(pastaMusicas, 'teste-sintetica-1234.wav');
rodar('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=1234:duration=2',
  '-ac', '2', '-ar', '48000', arqMusicaTeste]);
function volumeTrecho(saida, ini, durTrecho) {
  const r = rodar('ffmpeg', ['-hide_banner', '-ss', String(ini), '-t', String(durTrecho), '-i', saida,
    '-af', 'bandpass=f=1234:width_type=o:width=0.3,volumedetect', '-f', 'null', '-']);
  const m = String(r.stderr || '').match(/mean_volume:\s*(-?[\d.]+|-inf) dB/);
  return !m || m[1] === '-inf' ? -99 : +m[1];
}
const musicaBase = { musica: 'teste-sintetica-1234', musicaFadeIn: 0, musicaFadeOut: 0,
  musicaVolume: { normal: 0.32, narrando: 0.32 }, musicaAbaixarNaFala: false, zoomInicio: false,
  fundo: { normal: 0.25, narrando: 0.25 } }; // áudio original baixo: a música manda na medição
try {
  const comLoop = cenario('musica-loop', '720x1280', { dur: 6, audioOriginal: false,
    edicaoExtra: { ...musicaBase, musicaRepetir: true } });
  const vLoopFim = volumeTrecho(comLoop.saida, 4.5, 1);
  conferir('música enviada repete e cobre o fim do vídeo (' + vLoopFim + ' dB)', vLoopFim > -45);
  const semLoop = cenario('musica-sem-loop', '720x1280', { dur: 6, audioOriginal: false,
    edicaoExtra: { ...musicaBase, musicaRepetir: false } });
  const vSemLoopFim = volumeTrecho(semLoop.saida, 4.5, 1);
  conferir('sem repetir, o fim fica sem música (' + vSemLoopFim + ' dB)', vSemLoopFim < -60);
  const comFade = cenario('musica-fade-volume', '720x1280', { dur: 6, audioOriginal: true,
    edicaoExtra: { ...musicaBase, musicaRepetir: true, musicaFadeOut: 3,
      musicaVolume: { normal: 0.6, narrando: 0.6 } } });
  const vFadeIni = volumeTrecho(comFade.saida, 0.2, 0.8), vFadeFim = volumeTrecho(comFade.saida, 5.2, 0.7);
  conferir('fade out abaixa o fim da música (' + vFadeIni + ' -> ' + vFadeFim + ' dB)',
    vFadeIni - vFadeFim > 8);
  const volBaixo = cenario('musica-volume-baixo', '720x1280', { dur: 6, audioOriginal: true,
    edicaoExtra: { ...musicaBase, musicaRepetir: true,
      musicaVolume: { normal: 0.04, narrando: 0.04 } } });
  const vBaixo = volumeTrecho(volBaixo.saida, 0.2, 0.8);
  conferir('volume da música muda o nível (' + vBaixo + ' dB baixo x ' + vFadeIni + ' dB alto)',
    vFadeIni - vBaixo > 5);
  const comDuck = cenario('musica-ducking', '720x1280', { dur: 6, audioOriginal: true,
    edicaoExtra: { ...musicaBase, musicaRepetir: true, musicaAbaixarNaFala: true,
      musicaVolume: { normal: 0.6, narrando: 0.06 } } });
  const vDuck = volumeTrecho(comDuck.saida, 1.0, 1);
  conferir('ducking abaixa a música durante a fala da legenda (' + vDuck + ' dB x ' + vFadeIni + ' dB)',
    vFadeIni - vDuck > 5);
} finally {
  fs.rmSync(arqMusicaTeste, { force: true });
}

fs.rmSync(TMP, { recursive: true, force: true });
if (falhas) { console.error('\n' + falhas + ' falha(s) no teste de renderização.'); process.exit(1); }
console.log('\nTeste de renderização aprovado.');
