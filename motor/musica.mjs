// =====================================================================================
// VolktraEditor — MÚSICA DE FUNDO gerada por código (sem baixar nada; usada pelo editar.mjs)
//
// Este arquivo é o MOTOR (acordes, timbres, bateria, baixo, estrutura). As receitas das músicas prontas (MUSICAS) vêm
// do Kit Premium (premium\musicas.mjs); receitas novas criadas pelo usuário com o Claude entram em RECEITAS/MUSICAS abaixo.
// Cada uma tem ESTRUTURA (intro sem bateria → parte A → parte B mais cheia, com melodia → quebra, em vídeos longos)
// e muda de um vídeo para outro: o sorteio (semente = pasta do vídeo, ou "musicaSemente" no edicao.json) escolhe
// o tom (-3 a +2 semitons), o andamento (±4%), a sequência de acordes, o desenho do arpejo e a melodia.
// O mesmo vídeo refeito sai com a mesma música.
//
// Terminal:
//   node motor\musica.mjs --amostras        gera as amostras de ouvir da tela (premium\publico\musicas\<id>.mp3)
//   node motor\musica.mjs --tocar lofi --semente 5 --dur 40 --saida teste.wav
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarPremium } from './premium.mjs';

// as músicas prontas vêm do KIT PREMIUM (premium\musicas.mjs); sem ele, a lista fica vazia e o usuário usa as músicas
// que importa na biblioteca de sons (menu Sons e músicas) ou cria receitas novas aqui com o Claude
export const MUSICAS = { suave:'Suave', alegre:'Alegre', lofi:'Lo-fi', epica:'Épica', divertida:'Divertida', relax:'Relax' }; // volkXiTi: receitas próprias abaixo

// ---------- acordes (midi; tom de referência Dó maior / Lá menor) ----------
const TIPOS = { M: [0, 4, 7], m: [0, 3, 7], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], sus2: [0, 2, 7], m9: [0, 3, 7, 14], sus4: [0, 5, 7], dim: [0, 3, 6], aug: [0, 4, 8], 6: [0, 4, 7, 9] };
const NOTA = { C: 0, 'C#': 1, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const ac = (txt) => { const m = txt.match(/^([A-G](?:#|b)?)(.*)$/); const r = 48 + NOTA[m[1]]; return (TIPOS[m[2] || 'M'] || TIPOS.M).map((i) => r + i); };
const prog = (txt) => txt.split(' ').map(ac);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// ---------- receitas ----------
// bpm · progs (3 opções; A e B sorteadas) · tr: transposição base · bateria: padrão (colcheias 0–7 do compasso)
// baixo: longo | oitavas | pulso | contratempo | drone · pad: timbre/volume · arp/mel: timbre, volume, densidade
const RECEITAS = {
  // volkXiTi: 6 receitas próprias e leves (o motor de acordes é o original)
  suave:    { bpm: 76,  tr: 0, progs: ['Cmaj7 Am7 Fmaj7 G7', 'Fmaj7 Em7 Dm7 Cmaj7', 'Am7 Fmaj7 Cmaj7 G7'],
              pad: { tipo: 'rhodes', vol: 0.8 }, baixo: 'longo', arp: { timbre: 'piano', vol: 0.5, esparso: true }, mel: { timbre: 'flauta', vol: 0.5, dens: 0.25 } },
  alegre:   { bpm: 112, tr: 2, progs: ['C G Am F', 'F C G Am', 'C Am F G'],
              pad: { tipo: 'serra', vol: 0.5 }, baixo: 'oitavas', bumbo: [0, 4], palma: [2, 6], chimbal: 0.7,
              arp: { timbre: 'pluck', vol: 0.8 }, mel: { timbre: 'marimba', vol: 0.8, dens: 0.45 } },
  lofi:     { bpm: 72,  tr: -2, swing: 0.12, vinil: true, abafado: true,
              progs: ['Dm9 G7 Cmaj7 Am7', 'Fmaj7 Em7 Dm7 G7', 'Am7 Dm7 G7 Cmaj7'],
              pad: { tipo: 'rhodes', vol: 0.9 }, baixo: 'longo', bumbo: [0, 5], caixa: [2, 6], chimbal: 0.4,
              arp: { timbre: 'piano', vol: 0.45, esparso: true }, mel: { timbre: 'rhodes', vol: 0.6, dens: 0.3 } },
  epica:    { bpm: 88,  tr: -3, crescer: true, progs: ['Am F C G', 'Dm Am F G', 'Am Em F G'],
              pad: { tipo: 'cordas', vol: 1 }, baixo: 'drone', tambor: true,
              arp: { timbre: 'piano', vol: 0.7 }, mel: { timbre: 'trompa', vol: 0.8, dens: 0.35 } },
  divertida:{ bpm: 124, tr: 3, progs: ['C F G C', 'G C F G', 'F G C Am'],
              pad: { tipo: 'serra', vol: 0.4 }, baixo: 'saltitante', bumbo: [0, 2, 4, 6], palma: [2, 6], chimbal: 0.8,
              arp: { timbre: 'xilofone', vol: 0.8 }, mel: { timbre: 'marimba', vol: 0.9, dens: 0.55 } },
  relax:    { bpm: 64,  tr: -1, progs: ['Cmaj7 Fmaj7 Am7 G7', 'Fmaj7 Cmaj7 Dm7 Em7', 'Am7 Cmaj7 Fmaj7 G7'],
              pad: { tipo: 'rhodes', vol: 0.7 }, baixo: 'drone', arp: { timbre: 'sino', vol: 0.4, esparso: true }, mel: { timbre: 'flauta', vol: 0.45, dens: 0.2 } },
};

// ---------- timbres (x = tempo desde o começo da nota, f = frequência) ----------
const TAB = 8192, SENO = new Float32Array(TAB + 1);
for (let i = 0; i <= TAB; i++) SENO[i] = Math.sin((2 * Math.PI * i) / TAB);
// S(x) = sin(2πx) por tabela com interpolação (bem mais rápido que Math.sin; inaudível na música de fundo)
const S = (x) => { const p = (x - Math.floor(x)) * TAB, i = p | 0; return SENO[i] + (SENO[i + 1] - SENO[i]) * (p - i); };
const TIMBRES = {
  sino: (f, x) => (S(f * x) + 0.3 * S(2 * f * x)) * Math.exp(-x * 8) * Math.min(1, x * 400),
  pluck: (f, x) => { let v = 0; for (let h = 1; h <= 6; h++) v += S(f * h * x) / h * Math.exp(-x * (5 + 3 * h)); return v * Math.min(1, x * 600) * 0.9; },
  rhodes: (f, x) => S(f * x + 0.25 * Math.exp(-x * 4) * S(f * x)) * Math.exp(-x * 2.6) * Math.min(1, x * 200),
  caixinha: (f, x) => (S(f * x) + 0.35 * S(f * 4.17 * x) * Math.exp(-x * 6)) * Math.exp(-x * 3.5) * Math.min(1, x * 900),
  marimba: (f, x) => (S(f * x) + 0.22 * S(f * 3.93 * x) * Math.exp(-x * 25)) * Math.exp(-x * 9) * Math.min(1, x * 700),
  piano: (f, x) => (S(f * x) + 0.45 * S(2 * f * x) * Math.exp(-x * 4) + 0.2 * S(3 * f * x) * Math.exp(-x * 6)) * Math.exp(-x * 3) * Math.min(1, x * 500),
  serra: (f, x) => { let v = 0; for (let h = 1; h <= 7; h++) v += S(f * h * x) / h ** 1.25; return v * Math.exp(-x * 5) * Math.min(1, x * 300) * 0.6; },
  cordinha: (f, x) => { let v = 0; for (let h = 1; h <= 5; h++) v += S(f * h * x) / h ** 1.4; return v * Math.exp(-x * 7) * Math.min(1, x * 150) * 0.7; },
  trompa: (f, x) => { const vib = 1 + 0.004 * S(5 * x) * Math.min(1, x * 2); let v = 0; for (let h = 1; h <= 6; h++) v += S(f * vib * h * x) / h ** 1.6; return v * Math.min(1, x * 10) * 0.55; },
  violao: (f, x) => { let v = 0; for (let h = 1; h <= 8; h++) v += S(f * h * 1.0007 ** h * x) / h * Math.exp(-x * (1.8 + 1.1 * h)); return v * Math.min(1, x * 900) * 0.8; },
  ukulele: (f, x) => { let v = 0; for (let h = 1; h <= 6; h++) v += S(f * h * x) / h * Math.exp(-x * (4 + 2.2 * h)); return v * Math.min(1, x * 900) * 0.85; },
  xilofone: (f, x) => (S(f * x) + 0.4 * S(f * 3 * x) * Math.exp(-x * 30) + 0.15 * S(f * 6.3 * x) * Math.exp(-x * 60)) * Math.exp(-x * 12) * Math.min(1, x * 900),
  lead: (f, x) => { const vib = 1 + 0.0025 * S(4.5 * x) * Math.min(1, Math.max(0, x - 0.25) * 2); let v = 0; for (let h = 1; h <= 5; h++) v += S(f * vib * h * x * (h % 2 ? 1 : 1.002)) / h ** 1.8; return v * Math.min(1, x * 9) * 0.5; },
  flauta: (f, x) => { const vib = 1 + 0.006 * S(5.5 * x) * Math.min(1, x * 3); return (S(f * vib * x) + 0.18 * S(2 * f * vib * x) + 0.05 * S(3 * f * x)) * Math.min(1, x * 12) * 0.6; },
};

// quanto tempo cada timbre ainda soa (depois disso a nota é cortada: não calcula silêncio)
const SOA = { sino: 0.75, pluck: 0.6, rhodes: 1.3, caixinha: 1.3, marimba: 0.55, piano: 1.2, serra: 0.6, cordinha: 0.55, trompa: 2, violao: 1.4, ukulele: 0.7, xilofone: 0.45, flauta: 2, lead: 2 };
// timbres de nota sustentada (a melodia segura a nota em vez de deixar o som morrer sozinho)
const LONGAS = ['trompa', 'flauta', 'lead'];

// pads extras (camada de acorde): { tipo: (f, x) => amostra } — o kit e as receitas do usuário podem trazer (ex.: órgão)
const PADS = {};

// ---------- Kit Premium: receitas das músicas prontas (+ timbres e pads extras)
const KIT = await carregarPremium('musicas.mjs');
if (KIT) {
  Object.assign(MUSICAS, KIT.MUSICAS || {}); Object.assign(RECEITAS, KIT.RECEITAS || {});
  Object.assign(TIMBRES, KIT.TIMBRES || {}); Object.assign(SOA, KIT.SOA || {}); LONGAS.push(...(KIT.LONGAS || [])); Object.assign(PADS, KIT.PADS || {});
}
// música que entra quando pedem uma que não existe (null = nenhuma receita: sai silêncio)
export const MUSICA_RESERVA = () => (RECEITAS.tensao ? 'tensao' : Object.keys(RECEITAS)[0] || null);

// pseudo-aleatório com semente
function sorteador(semente) {
  let h = (Math.floor(Math.abs(semente)) >>> 0) ^ 0x9e3779b9;
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function sementeDe(txt) { let h = 2166136261; for (const ch of String(txt)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) % 1000000 + 1; }

// estilo: id do MUSICAS (desconhecido = tensao) · dur em s · semente = número
// humores (opcional) = [{ de, ate, humor }] a música acompanha o momento do vídeo, trocando no compasso:
//   perigo (sem melodia, só batida grave + camada de tensão dissonante) · calmo (sem bateria, mais vazia) ·
//   acao (bateria cheia mesmo na intro) · vitoria (parte cheia com melodia)
export const HUMORES = ['perigo', 'calmo', 'acao', 'vitoria'];
export function gerarMusica({ estilo = 'tensao', dur, sr = 48000, semente = 1, humores = [], fadeIn = 0.3, fadeOut = 1.0 }) {
  if (!RECEITAS[estilo]) estilo = MUSICA_RESERVA();
  if (!estilo) { const n = Math.ceil((dur + 1) * sr); return { L: new Float32Array(n), R: new Float32Array(n), info: { estilo: null, bpm: 0, tom: 0, progA: '-', progB: '-' } }; }
  const R0 = RECEITAS[estilo];
  const rnd = sorteador(semente * 7 + 3), esc = (l) => l[Math.floor(rnd() * l.length)];
  const N = Math.ceil((dur + 1) * sr), ML = new Float32Array(N), MR = new Float32Array(N);
  // variação deste vídeo
  const tr = R0.tr + esc([-3, -2, -1, 0, 0, 1, 2]);
  const bpm = R0.bpm * (0.96 + rnd() * 0.08);
  const iA = Math.floor(rnd() * 3), iB = (iA + 1 + Math.floor(rnd() * 2)) % 3;
  const progA = prog(R0.progs[iA]).map((c) => c.map((m) => m + tr)), progB = prog(R0.progs[iB]).map((c) => c.map((m) => m + tr));
  const padraoArp = esc([[0, 1, 2, 1, 2, 0, 1, 2], [0, 2, 1, 2, 0, 2, 1, 2], [0, 1, 2, 3, 2, 1, 2, 1], [2, 1, 0, 1, 2, 1, 0, 2]]);
  const motivo = (dens) => Array.from({ length: 16 }, (_, k) => (k % 4 === 0 ? rnd() < 0.85 : rnd() < dens) ? Math.floor(rnd() * 4) : -1);
  const motA = motivo(R0.mel.dens), motB = motivo(R0.mel.dens + 0.1);

  const t8 = 30 / bpm, compasso = 8 * t8, nComp = Math.ceil((dur + 0.5) / compasso);
  const add = (t, d, fn, pan = 0) => {
    const i0 = Math.floor(t * sr), n = Math.floor(d * sr);
    for (let i = 0; i < n && i0 + i < N; i++) { if (i0 + i < 0) continue; const v = fn(i / sr, t + i / sr); ML[i0 + i] += v * (1 - pan); MR[i0 + i] += v * (1 + pan); }
  };
  let sr2 = 11; const ruido = () => { sr2 = (sr2 * 16807) % 2147483647; return sr2 / 1073741823.5 - 1; };
  // "bombear" (sidechain): o pad abaixa a cada tempo (eletrônica)
  const bomba = (tAbs) => { const fase = (tAbs % (2 * t8)) / (2 * t8); return 0.35 + 0.65 * Math.min(1, fase * 3.2); };

  // estrutura: intro (sem bateria) → A → B → A → (quebra) → B …
  const intro = nComp <= 6 ? 1 : 2, tamSec = nComp > 22 ? 8 : 4;
  const secao = (c) => {
    if (c < intro) return 'intro';
    const i = Math.floor((c - intro) / tamSec);
    if (nComp > 26 && i % 4 === 3) return 'quebra';
    return i % 2 ? 'B' : 'A';
  };
  const ENERGIA = { intro: 0.45, A: 0.8, B: 1, quebra: 0.55 };

  const humorEm = (t) => { let h = null; for (const x of humores || []) if (t >= x.de && t < x.ate && HUMORES.includes(x.humor)) h = x.humor; return h; };
  for (let c = 0; c < nComp; c++) {
    const tc = c * compasso, hum = humorEm(tc + compasso / 2), sec0 = secao(c);
    const sec = hum === 'vitoria' && sec0 !== 'B' ? 'B' : hum === 'acao' && sec0 === 'intro' ? 'A' : sec0;
    const pg = sec === 'B' ? progB : progA, acorde = pg[c % 4];
    const crescer = R0.crescer ? Math.min(1, 0.6 + 0.4 * c / Math.max(1, nComp - 1)) : 1;
    const en = ENERGIA[sec] * crescer * (hum === 'calmo' ? 0.6 : hum === 'acao' || hum === 'vitoria' ? 1.1 : 1), bateria = hum !== 'calmo' && (sec === 'A' || sec === 'B');
    const leve = hum === 'perigo'; // perigo: só o grave da bateria (bumbo/tambor), sem palma, caixa e chimbal

    // pad (acorde do compasso inteiro)
    const pad = R0.pad;
    add(tc, compasso + 0.3, (x, tAbs) => {
      const env = Math.min(1, x / (pad.tipo === 'cordas' ? 0.5 : 0.25)) * Math.min(1, Math.max(0, (compasso + 0.3 - x) / 0.35));
      let v = 0;
      for (const m of acorde) {
        const f = hz(m);
        if (pad.tipo === 'cordas') { for (const d of [0.996, 1.004]) for (let h = 1; h <= 4; h++) v += S(f * d * h * x) / h ** 1.3 * 0.5; }
        else if (pad.tipo === 'serra') { for (let h = 1; h <= 5; h++) v += S(f * h * x) / h ** 1.4; v += 0.5 * S(f * 1.006 * x); }
        else if (pad.tipo === 'rhodes') v += TIMBRES.rhodes(f, x % (4 * t8)) * 0.9 + S(f * x) * 0.15;
        else if (PADS[pad.tipo]) v += PADS[pad.tipo](f, x);
        else if (pad.tipo === 'escuro') v += S(f / 2 * x) * 0.9 + S(f * 1.003 * x) * 0.5 + S(f * 1.5 * x) * 0.12 * (0.5 + 0.5 * S(0.2 * x));
        else v += S(f * x) + 0.5 * S(f * 1.003 * x);
      }
      return v * 0.035 * pad.vol * env * (pad.bombear ? bomba(tAbs) : 1) * (0.7 + 0.3 * en) * (sec === 'intro' ? 1.5 : 1);
    }, 0);

    for (let k = 0; k < 8; k++) {
      const t = tc + k * t8 + (k % 2 ? (R0.swing || 0) * t8 : 0);
      // ----- bateria
      if (bateria) {
        if (R0.bumbo?.includes(k)) add(t, 0.4, (x) => Math.sin(2 * Math.PI * (45 + 90 * Math.exp(-x * 30)) * x) * Math.exp(-x * 9) * 0.9 * (R0.bumboVol ?? 1));
        if (R0.palma?.includes(k) && !leve) { let a = 0; add(t, 0.2, (x) => { const r = ruido(); a += 0.5 * (r - a); return (r - a) * Math.exp(-x * 22) * 0.45 * (R0.palmaVol ?? 1); }); }
        if (R0.caixa?.includes(k) && !leve) { let a = 0; const dc = R0.caixaGrande ? 6 : 18, dd = R0.caixaGrande ? 0.34 : 0.25; add(t, dd, (x) => { const r = ruido(); a += 0.35 * (r - a); return ((r - a) * (R0.caixaGrande ? 0.8 : 0.6) + Math.sin(2 * Math.PI * 185 * x) * 0.5 * Math.exp(-x * (R0.caixaGrande ? 12 : 0))) * Math.exp(-x * dc) * (R0.caixaGrande ? Math.min(1, (dd - x) * 40) : 1) * 0.5 * (R0.caixaVol ?? 1); }); }
        if (R0.chimbalRolo && !leve) { const n = c % 2 === 1 && k >= 6 ? 3 : 2; for (let j = 0; j < n; j++) { let a = 0; add(t + (j * t8) / n, R0.chimbalDecai ? 0.12 : 0.04, (x) => { const r = ruido(); a += 0.6 * (r - a); return (r - a) * Math.exp(-x * (R0.chimbalDecai ?? 90)) * (j ? 0.11 : 0.17) * R0.chimbal; }, 0.25); } }
        if (R0.shaker && !leve) for (let j = 0; j < 2; j++) { let a = 0; add(t + (j * t8) / 2, 0.07, (x) => { const r = ruido(); a += 0.8 * (r - a); return (r - a) * Math.min(1, x * 250) * Math.exp(-x * 45) * (j ? 0.1 : 0.06) * (R0.shakerVol ?? 1); }, 0.2); }
        if (R0.aro && !leve && (c % 2 ? [2, 4] : [0, 3, 6]).includes(k)) add(t, 0.06, (x) => (Math.sin(2 * Math.PI * 1750 * x) * 0.6 + ruido() * 0.25) * Math.exp(-x * 70) * 0.32, -0.2);
        if (R0.chimbal && !leve && !R0.chimbalRolo) {
          const aberto = R0.chimbalAberto && k % 2 === 1;
          let a = 0; add(t, aberto ? 0.18 : 0.05, (x) => { const r = ruido(); a += 0.6 * (r - a); return (r - a) * Math.exp(-x * (aberto ? 22 : 80)) * (k % 2 ? 0.12 : 0.2) * R0.chimbal * (sec === 'B' ? 1.1 : 0.9); }, k % 2 ? 0.3 : -0.3);
        }
        if (R0.tambor && (k === 0 || k === 3 || (sec === 'B' && k === 6))) { let a = 0; add(t, 0.9, (x) => { const r = ruido(); a += 0.08 * (r - a); return (Math.sin(2 * Math.PI * (52 + 40 * Math.exp(-x * 14)) * x) * 0.95 + a * 1.2) * Math.exp(-x * 4) * (k === 0 ? 0.9 : 0.6) * en; }); }
      }
      if (R0.pulso && sec !== 'intro' && (k === 0 || k === 2)) add(t, 0.35, (x) => Math.sin(2 * Math.PI * (40 + 20 * Math.exp(-x * 20)) * x) * Math.exp(-x * 12) * (k ? 0.45 : 0.7));
      if (R0.pulso && R0.chimbal) { let a = 0; add(t, 0.03, (x) => { const r = ruido(); a += 0.7 * (r - a); return (r - a) * Math.exp(-x * 150) * 0.12 * R0.chimbal; }, 0.4); }

      // ----- baixo
      const raiz = hz(acorde[0] - 12);
      const corpoBaixo = (f, d, vol) => add(t, d, (x) => { let v = 0; for (let h = 1; h <= 5; h++) v += S(f * h * x) / h; return v * Math.exp(-x * (d > t8 * 2 ? 1.2 : 7)) * Math.min(1, x * 200) * Math.min(1, (d - x) * 30) * vol; });
      if (sec !== 'intro' || R0.baixo === 'drone') {
        if (R0.baixo === 'longo' && (k === 0 || k === 4 || (k === 7 && sec === 'B'))) corpoBaixo(raiz / 2, k === 7 ? t8 : t8 * 3.5, 0.3);
        if (R0.baixo === 'oitavas') corpoBaixo(k % 2 ? raiz : raiz / 2, t8 * 0.9, 0.28);
        if (R0.baixo === 'pulso') corpoBaixo(raiz / 2, t8 * 0.95, 0.32);
        if (R0.baixo === 'contratempo' && k % 2) corpoBaixo(raiz / 2, t8 * 0.8, 0.4);
        if (R0.baixo === 'drone' && k === 0) corpoBaixo(raiz / 2, compasso, 0.33 * (0.6 + 0.4 * en));
        if (R0.baixo === 'quinta' && [0, 3, 4, 7].includes(k)) corpoBaixo(k % 4 === 0 ? raiz / 2 : hz(acorde[2] - 24), k % 4 === 0 ? t8 * 2.6 : t8 * 0.9, 0.3);
        if (R0.baixo === 'saltitante' && k % 2 === 0) corpoBaixo(k % 4 === 0 ? raiz / 2 : hz(acorde[2] - 24), t8 * 0.5, 0.3);
        // 808: grave longo com "soco" no começo (a nota cai um pouco), segue o bumbo e segura até a próxima batida
        if (R0.baixo === '808' && R0.bumbo?.includes(k)) {
          const prox = R0.bumbo.find((p) => p > k) ?? 8 + R0.bumbo[0], d = (prox - k) * t8, f = raiz / 2;
          add(t, d, (x) => Math.tanh(1.8 * S(f * x + (0.5 * f * (1 - Math.exp(-x * 40))) / 40)) * Math.min(1, x * 300) * Math.exp(-x * 0.9) * Math.min(1, (d - x) * 25) * 0.42 * (R0.baixoVol ?? 1));
        }
      }

      // ----- arpejo (e semicolcheias, no épico e na eletrônica)
      const arp = R0.arp;
      const notasArp = arp.semi && sec !== 'intro' ? [0, 0.5] : [0];
      // violão/ukulele batido: o acorde inteiro em golpes (para baixo no tempo, para cima no contratempo, mais fraco)
      if (arp.batida) {
        if (arp.batida.includes(k)) {
          const sobe = k % 2 === 1;
          let notas = [acorde[0], ...acorde.slice(1).map((m) => m + 12), acorde[0] + 12].sort((a, b) => a - b);
          if (sobe) notas = notas.slice(-3).reverse();
          const vol = 0.085 * arp.vol * (0.55 + 0.45 * en) * (sobe ? 0.6 : 1), da = SOA[arp.timbre];
          notas.forEach((m, j) => add(t + j * 0.013, da, (x) => TIMBRES[arp.timbre](hz(m), x) * vol * Math.min(1, (da - x) * 20), (j / notas.length - 0.5) * 0.5));
        }
      } else for (const meio of notasArp) {
        if (arp.esparso && sec !== 'intro' && rnd() < (sec === 'B' ? 0.35 : 0.5)) continue;
        const idx = padraoArp[(k + (meio ? 3 : 0)) % 8] % acorde.length, f = hz(acorde[idx] + 12);
        const vol = 0.16 * arp.vol * (0.55 + 0.45 * en) * (meio ? 0.7 : 1), pan = k % 2 ? 0.35 : -0.35;
        const da = SOA[arp.timbre];
        add(t + meio * t8, da, (x) => TIMBRES[arp.timbre](f, x) * vol * Math.min(1, (da - x) * 20), pan);
        if (!R0.abafado && !meio) add(t + t8 * 1.5, da, (x) => TIMBRES[arp.timbre](f, x) * vol * 0.22 * Math.min(1, (da - x) * 20), -pan); // eco
      }

      // ----- melodia (só na parte B e na quebra; volta a cada 2 compassos)
      if ((sec === 'B' || sec === 'quebra') && hum !== 'perigo' && hum !== 'calmo') {
        const mot = sec === 'B' ? motB : motA, i = mot[(c % 2) * 8 + k];
        if (i >= 0) {
          const f = hz(acorde[i % acorde.length] + 24), longa = LONGAS.includes(R0.mel.timbre);
          const d = longa ? t8 * 2.8 : SOA[R0.mel.timbre], vol = 0.14 * R0.mel.vol * (sec === 'quebra' ? 0.7 : 1);
          add(t, d, (x) => TIMBRES[R0.mel.timbre](f, x) * vol * (longa ? Math.min(1, (d - x) * 6) : 1), 0.1);
          if (!R0.abafado) add(t + t8 * 3, d, (x) => TIMBRES[R0.mel.timbre](f, x) * vol * 0.2 * (longa ? Math.min(1, (d - x) * 6) : 1), -0.3);
        }
      }
    }
    // perigo: camada de tensão (grave com segunda menor batendo + cordas agudas em trêmulo), entra e sai no compasso
    if (hum === 'perigo') {
      const r = hz(acorde[0] - 12), entra = humorEm(tc - compasso / 2) !== 'perigo', sai = humorEm(tc + compasso * 1.5) !== 'perigo';
      add(tc, compasso, (x) => {
        const env = (entra ? Math.min(1, x / (compasso * 0.6)) : 1) * (sai ? Math.min(1, (compasso - x) / (compasso * 0.5)) : 1);
        const trem = 0.6 + 0.4 * S(7 * x);
        return (S(r * x) * 0.5 + S(r * 1.0595 * x) * 0.35 + (S(r * 8 * x) + S(r * 8.475 * x)) * 0.05 * trem) * 0.09 * env;
      }, 0);
    }
    // subida (ruído que abre) no último compasso antes de a música encher
    if (secao(c + 1) === 'B' && sec !== 'B' && c + 1 < nComp) { let a = 0; add(tc + compasso / 2, compasso / 2, (x) => { const u = x / (compasso / 2); a += (0.01 + 0.3 * u * u) * (ruido() - a); return a * u * u * 0.5; }, 0); }
  }
  // chiado de vinil (lo-fi): estalinhos + chiado baixinho
  if (R0.vinil) { let a = 0; for (let i = 0; i < N; i++) { const r = ruido(); a += 0.02 * (r - a); let v = a * 0.04; if (r > 0.9993) v += (ruido() * 0.5); ML[i] += v; MR[i] += v; } }
  // abafado (lo-fi): passa-baixa suave na mistura toda
  if (R0.abafado) { let l = 0, r = 0; for (let i = 0; i < N; i++) { l += 0.28 * (ML[i] - l); r += 0.28 * (MR[i] - r); ML[i] = l; MR[i] = r; } }
  // normaliza + entrada e saída suaves
  let pico = 1e-9; for (let i = 0; i < N; i++) pico = Math.max(pico, Math.abs(ML[i]), Math.abs(MR[i]));
  const ganho = 0.85 * (R0.ganho ?? 1); // ganho: as mais cheias (pad contínuo, grave 808) abaixam para soar no nível das outras
  for (let i = 0; i < N; i++) { const t = i / sr, env = (fadeIn > 0 ? Math.min(1, t / fadeIn) : 1) * (fadeOut > 0 ? Math.max(0, Math.min(1, (dur - t) / fadeOut)) : 1); ML[i] *= ganho / pico * env; MR[i] *= ganho / pico * env; }
  return { L: ML, R: MR, info: { estilo, bpm: Math.round(bpm), tom: tr, progA: R0.progs[iA], progB: R0.progs[iB] } };
}

export function gravarWav(arq, L, R, sr = 48000) {
  const N = L.length, wav = Buffer.alloc(44 + N * 4);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + N * 4, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) { wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4); wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4); }
  fs.writeFileSync(arq, wav);
}

// ---------- terminal ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, p) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : p; };
  const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { exigirFfmpeg } = await import('./dependencias.mjs');
  const { spawnSync } = await import('node:child_process');
  if (process.argv.includes('--amostras')) {
    const ff = exigirFfmpeg(), dir = path.join(RAIZ, 'premium', 'publico', 'musicas'); // amostras das músicas do Kit Premium
    fs.mkdirSync(dir, { recursive: true });
    for (const id of Object.keys(MUSICAS)) {
      // amostra de 24 s: dá para ouvir a intro, a parte A e a B
      const { L, R, info } = gerarMusica({ estilo: id, dur: 24, semente: 1 });
      const wav = path.join(dir, `${id}.wav`); gravarWav(wav, L, R);
      spawnSync(ff, ['-v', 'error', '-y', '-i', wav, '-b:a', '128k', path.join(dir, `${id}.mp3`)], { windowsHide: true });
      fs.unlinkSync(wav);
      console.log(`${id.padEnd(12)} ${info.bpm} BPM · ${info.progA} → ${info.progB}`);
    }
    console.log(`Amostras em ${dir}`);
  } else {
    const estilo = arg('--tocar', 'tensao'), dur = Number(arg('--dur', 30)), semente = Number(arg('--semente', 1));
    const saida = path.resolve(arg('--saida', `musica-${estilo}.wav`));
    const { L, R, info } = gerarMusica({ estilo, dur, semente });
    gravarWav(saida, L, R);
    console.log(`${saida} · ${JSON.stringify(info)}`);
  }
}
