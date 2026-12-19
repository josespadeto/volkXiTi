// volkXiTi — dependências do sistema (sem npm, sem downloads)
// Baseado no VolktraEditor (AGPL-3.0). Aqui o ffmpeg é o do sistema (apt/winget install ffmpeg),
// não o ffmpeg-static; nada de Playwright/transformers no caminho principal.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PASTA_MODELOS_VOZ = path.join(RAIZ, 'modelos-voz');
export const PROJETOS = path.join(RAIZ, 'projetos');
export const PASTA_CLAUDE = null; // volkXiTi não usa Claude Code

export function resolverPasta(nome = '.') {
  if (path.isAbsolute(nome)) return nome;
  const emProjetos = path.resolve(PROJETOS, nome);
  const daRaiz = path.resolve(RAIZ, nome);
  if (fs.existsSync(emProjetos)) return emProjetos;
  if (fs.existsSync(daRaiz)) return daRaiz;
  return /^(video|voz)-/i.test(path.basename(nome)) && !/[\\/]/.test(nome) ? emProjetos : daRaiz;
}

export const WINDOWS = process.platform === 'win32';
/** comando existe no PATH? (sem shell: funciona no Linux e no Windows) */
export function noPath(cmd) {
  const r = spawnSync(cmd, ['-version'], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  return !r.error && r.status === 0 ? cmd : null;
}
/** caminho seguro dentro de filtro do ffmpeg (drawtext/ass): barras normais e ':' escapado (C:\ no Windows) */
export function caminhoFfmpeg(p) {
  return String(p).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

export function ffmpeg() {
  const p = process.env.VOLKXITI_FFMPEG || noPath('ffmpeg');
  if (!p || (/[\\/]/.test(p) && !fs.existsSync(p)))
    throw new Error(WINDOWS
      ? 'ffmpeg não encontrado. Instale com: winget install Gyan.FFmpeg  (depois feche e reabra o terminal)'
      : 'ffmpeg não encontrado. Instale com: sudo apt install ffmpeg');
  return p;
}
/** fonte pesada para carrossel/thumbnail: a do programa, senão uma do sistema */
export function fonteLivre() {
  const pastaFontesWin = path.join(process.env.WINDIR || process.env.SystemRoot || 'C:\\Windows', 'Fonts');
  const candidatas = [
    path.join(RAIZ, 'fontes', 'montserrat-900.ttf'),
    // Windows: fontes do sistema (fallback quando o .ttf do programa não veio no clone)
    path.join(pastaFontesWin, 'arialbd.ttf'),
    path.join(pastaFontesWin, 'segoeuib.ttf'),
    path.join(pastaFontesWin, 'calibrib.ttf'),
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
  ];
  const achada = candidatas.find((f) => fs.existsSync(f));
  if (!achada) throw new Error(WINDOWS
    ? 'Nenhuma fonte encontrada. Baixe a Montserrat pelo programa: node motor/fontes.mjs --baixar "Montserrat" --peso 900'
    : 'Nenhuma fonte encontrada (fontes/montserrat-900.ttf sumiu?). Reinstale o volkXiTi ou: sudo apt install fonts-dejavu');
  return achada;
}
export function ffprobe() { return process.env.VOLKXITI_FFPROBE || noPath('ffprobe'); }
export function exigirFfmpeg() {
  try { return ffmpeg(); } catch (e) { console.error(`\n${e.message}\n`); process.exit(1); }
}
// Compatibilidade: módulos antigos chamavam playwright()/transformers().
// Na versão leve eles não existem de propósito — erro claro em vez de baixar 400 MB.
export function playwright() { throw new Error('volkXiTi leve: sem Playwright/navegador no motor.'); }
export async function transformers() { throw new Error('volkXiTi leve: Whisper é opcional (motor/transcrever-opcional.mjs) ou importe um .srt.'); }
