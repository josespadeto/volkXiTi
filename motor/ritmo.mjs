// =====================================================================================
// VolktraEditor — RITMO: acha os TRECHOS PARADOS de um vídeo pronto (onde a pessoa costuma sair do vídeo)
// O Claude não assiste: este script mede o vídeo segundo a segundo e junta 4 sinais:
//   troca de plano (corte), movimento na tela, fala (legenda.srt / palavras.json) e som que acontece (pancada, efeito, música subindo).
// Trecho parado = vários segundos seguidos sem corte, quase sem movimento, sem fala e sem som novo.
// Plano longo = o mesmo plano por muito tempo (mesmo com fala): bom lugar para um corte, zoom ou texto.
//
// Uso (na pasta principal do VolktraEditor):
//   node motor\ritmo.mjs --pasta video-NOME                  confere o vídeo pronto (video_editado.mp4)
//   node motor\ritmo.mjs --pasta video-NOME --de ARQUIVO     outro arquivo (ex.: cortes\01-x.mp4)
//   --parado 6  --plano 12                                   limites em segundos (padrão: 6 e 12 no vídeo longo; 3 e 6 em Shorts até 3 min)
// Saída: lista dos trechos, um gráfico por minuto no terminal e trabalho\ritmo.json. O conferir.mjs usa este módulo.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { exigirFfmpeg, resolverPasta, RAIZ } from './dependencias.mjs';

const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const FPS_A = 6, LW = 64, LH = 36; // 6 quadros por segundo em 64x36 cinza: rápido e suficiente para corte/movimento

function lerSaida(ff, args, porBloco) {
  return new Promise((ok, falha) => {
    const p = spawn(ff, args, { windowsHide: true }); let resto = Buffer.alloc(0), err = '';
    p.stdout.on('data', (d) => { resto = Buffer.concat([resto, d]); resto = porBloco(resto); });
    p.stderr.on('data', (d) => { err += d; if (err.length > 20000) err = err.slice(-10000); });
    p.on('close', (c) => (c === 0 ? ok() : falha(new Error('ffmpeg: ' + err.slice(-300)))));
  });
}

/** fala do vídeo pronto, em segundos: legenda.srt (já no tempo do vídeo) ou palavras.json + narracaoInicio */
function trechosDeFala(pasta, arq) {
  const base = path.basename(arq, path.extname(arq)), srts = [path.join(path.dirname(arq), base + '.srt'), path.join(pasta, 'legenda.srt')];
  const srt = srts.find((f) => fs.existsSync(f) && (path.basename(arq) === 'video_editado.mp4' || f.startsWith(arq.slice(0, -4))));
  if (srt) {
    const ms = (t) => { const [h, m, x] = t.split(':'); const [s, mi] = x.split(','); return (+h * 60 + +m) * 60 + +s + +mi / 1000; };
    return [...fs.readFileSync(srt, 'utf8').matchAll(/(\d\d:\d\d:\d\d,\d{3}) --> (\d\d:\d\d:\d\d,\d{3})/g)].map((m) => [ms(m[1]), ms(m[2])]);
  }
  return null; // sem legenda: a fala sai do áudio (energia na faixa de voz)
}

export async function medirRitmo(arq, { pasta = path.dirname(arq), parado, plano } = {}) {
  const ff = exigirFfmpeg();
  // ---- imagem: diferença entre quadros (movimento) e corte (diferença enorme e de uma vez)
  const tamQ = LW * LH, difs = []; let ant = null;
  await lerSaida(ff, ['-hide_banner', '-loglevel', 'error', '-i', arq, '-an', '-vf', `fps=${FPS_A},scale=${LW}:${LH}:flags=area,format=gray`, '-f', 'rawvideo', '-'], (buf) => {
    let o = 0;
    for (; o + tamQ <= buf.length; o += tamQ) {
      const q = buf.subarray(o, o + tamQ);
      if (ant) { let s = 0; for (let i = 0; i < tamQ; i++) s += Math.abs(q[i] - ant[i]); difs.push(s / tamQ); } else difs.push(0);
      ant = Buffer.from(q);
    }
    return buf.subarray(o);
  });
  const DUR = difs.length / FPS_A, NS = Math.ceil(DUR);
  // ---- som: energia a cada 50 ms (geral e na faixa de voz) → acontecimentos (subida brusca) e fala, se não houver legenda
  const SR = 8000, J = SR / 20, rms = [], voz = [];
  await lerSaida(ff, ['-hide_banner', '-loglevel', 'error', '-i', arq, '-vn', '-ar', String(SR), '-af', 'pan=mono|c0=0.5*c0+0.5*c1,asplit[a][b];[b]bandpass=f=1000:width_type=o:w=2[v];[a][v]amerge=inputs=2', '-f', 'f32le', '-'], (buf) => {
    const n = Math.floor(buf.length / 8 / J) * J; // 2 canais f32 (geral, voz)
    for (let k = 0; k < n; k += J) { let e = 0, ev = 0; for (let i = k; i < k + J; i++) { const a = buf.readFloatLE(i * 8), b = buf.readFloatLE(i * 8 + 4); e += a * a; ev += b * b; } rms.push(10 * Math.log10(e / J + 1e-10)); voz.push(10 * Math.log10(ev / J + 1e-10)); }
    return buf.subarray(n * 8);
  });
  // ---- por segundo
  const corteQ = difs.map((d, i) => d > 28 && d > 3 * Math.max(1, (difs[i - 1] ?? 0), (difs[i + 1] ?? 0) * 0.6)); // quadro de corte
  const seg = Array.from({ length: NS }, (_, s) => {
    const q = difs.slice(s * FPS_A, (s + 1) * FPS_A), cortes = corteQ.slice(s * FPS_A, (s + 1) * FPS_A).filter(Boolean).length;
    const mov = q.length ? q.filter((_, i) => !corteQ[s * FPS_A + i]).reduce((a, b) => a + b, 0) / Math.max(1, q.length - cortes) : 0;
    const e = rms.slice(s * 20, (s + 1) * 20), sobe = e.some((v, i) => i >= 2 && v - Math.min(e[i - 1], e[i - 2]) > 9 && v > -38); // pancada/efeito
    return { s, mov: +mov.toFixed(2), cortes, som: sobe, fala: false };
  });
  const fala = trechosDeFala(pasta, arq);
  if (fala) for (const [a, b] of fala) for (let s = Math.floor(a); s < Math.min(NS, Math.ceil(b)); s++) seg[s].fala = true;
  else { const piso = [...voz].sort((a, b) => a - b)[Math.floor(voz.length * 0.2)] ?? -60; for (let k = 0; k < voz.length; k++) if (voz[k] > piso + 14 && voz[k] > -40) seg[Math.min(NS - 1, Math.floor(k / 20))].fala = true; }
  // movimento "parado": abaixo de um limite absoluto ou do quarto mais calmo do próprio vídeo
  const ordem = seg.map((x) => x.mov).sort((a, b) => a - b), calmo = Math.min(1.6, ordem[Math.floor(ordem.length * 0.25)] ?? 1);
  const curto = DUR <= 180, LP = parado ?? (curto ? 3 : 6), LPL = plano ?? (curto ? 6 : 12);
  const nada = (x) => !x.cortes && !x.fala && !x.som && x.mov <= Math.max(calmo, 0.6);
  const parados = [], planos = [];
  for (let s = 0; s < NS;) { if (!nada(seg[s])) { s++; continue; } let e = s; while (e < NS && nada(seg[e])) e++; if (e - s >= LP && s > 0.5 && e < NS - 1) parados.push({ de: s, ate: e }); s = e; }
  let ini = 0; for (let s = 1; s <= NS; s++) if (s === NS || seg[s].cortes) { if (s - ini >= LPL) { const m = seg.slice(ini, s).reduce((a, x) => a + x.mov, 0) / (s - ini); if (m < 4) planos.push({ de: ini, ate: s, mov: +m.toFixed(1) }); } ini = s; }
  const nCortes = seg.reduce((a, x) => a + x.cortes, 0), pctFala = seg.filter((x) => x.fala).length / Math.max(1, NS);
  return { arquivo: arq, duracao: +DUR.toFixed(2), cortesPorMin: +(nCortes / Math.max(1 / 60, DUR / 60)).toFixed(1), fala: Math.round(pctFala * 100), limites: { parado: LP, plano: LPL }, parados, planos, segundos: seg };
}

/** texto do relatório (lista + gráfico por minuto no vídeo longo, por 10 s no curto) */
export function relatorioRitmo(r) {
  const l = [`Ritmo: ${r.cortesPorMin} trocas de plano por minuto · fala em ${r.fala}% do tempo · ${r.duracao.toFixed(0)} s`];
  if (r.parados.length) { l.push(`TRECHOS PARADOS (≥ ${r.limites.parado} s sem corte, movimento, fala nem som novo):`); for (const p of r.parados) l.push(`  ${mmss(p.de)}–${mmss(p.ate)} (${p.ate - p.de} s)`); }
  else l.push('Trechos parados: nenhum.');
  if (r.planos.length) { l.push(`PLANOS LONGOS (mesmo plano por ≥ ${r.limites.plano} s, pouco movimento): bom lugar para corte, zoom ou texto`); for (const p of r.planos.slice(0, 30)) l.push(`  ${mmss(p.de)}–${mmss(p.ate)} (${p.ate - p.de} s)`); if (r.planos.length > 30) l.push(`  ... e mais ${r.planos.length - 30}`); }
  const passo = r.duracao > 180 ? 60 : 10, blocos = Math.ceil(r.duracao / passo);
  l.push(`Por ${passo === 60 ? 'minuto' : '10 s'} (█ = acontece coisa · ░ = parado · c = cortes):`);
  for (let b = 0; b < blocos; b++) {
    const s = r.segundos.slice(b * passo, (b + 1) * passo), vivos = s.filter((x) => x.cortes || x.fala || x.som || x.mov > 1.5).length / Math.max(1, s.length);
    const n = Math.round(vivos * 20), c = s.reduce((a, x) => a + x.cortes, 0);
    l.push(`  ${mmss(b * passo).padStart(5)} ${'█'.repeat(n)}${'░'.repeat(20 - n)} ${String(Math.round(vivos * 100)).padStart(3)}% · ${c} c`);
  }
  return l.join('\n');
}

// ---------- terminal ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
  const PASTA = resolverPasta(arg('pasta', '.')), CFG = lerJson(path.join(PASTA, 'edicao.json')) || {};
  const ARQ = path.resolve(PASTA, arg('de', CFG.saida || 'video_editado.mp4'));
  if (!fs.existsSync(ARQ)) { console.log('Não achei', ARQ); process.exit(1); }
  console.log('Medindo o ritmo de', path.relative(RAIZ, ARQ), '...');
  const r = await medirRitmo(ARQ, { pasta: PASTA, parado: arg('parado') ? +arg('parado') : undefined, plano: arg('plano') ? +arg('plano') : undefined });
  fs.mkdirSync(path.join(PASTA, 'trabalho'), { recursive: true });
  fs.writeFileSync(path.join(PASTA, 'trabalho', 'ritmo.json'), JSON.stringify({ ...r, segundos: undefined }, null, 1));
  console.log(relatorioRitmo(r));
}
