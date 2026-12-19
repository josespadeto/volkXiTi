// =====================================================================================
// VolktraEditor — BIBLIOTECA DE FONTES (serve para todos os vídeos)
// As fontes ficam na pasta fontes\ (.ttf / .otf). O catálogo fontes\fontes.json guarda
// de onde veio cada uma (origem/licença). O nome que a legenda usa é lido de dentro do arquivo.
//
// Uso pelo terminal (na pasta principal do VolktraEditor):
//   node motor\fontes.mjs                         lista as fontes da biblioteca
//   node motor\fontes.mjs --baixar "Anton"        baixa do Google Fonts (grátis, OFL)
//   node motor\fontes.mjs --baixar "Montserrat" --peso 900
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogoFontesKit } from './premium.mjs';

export const PASTA_FONTES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fontes');
export const FONTE_PADRAO = 'montserrat-900.ttf'; // volkXiTi: fonte livre (OFL), sem copiar fonte do Windows
const ARQ_CATALOGO = path.join(PASTA_FONTES, 'fontes.json');
const EXT = ['.ttf', '.otf'];

// ------------------------------------------------------------------ lê os nomes de dentro do arquivo (tabela "name")
export function lerNomes(arq) {
  const b = fs.readFileSync(arq);
  const tag = b.toString('latin1', 0, 4);
  if (tag !== '\x00\x01\x00\x00' && tag !== 'OTTO' && tag !== 'true') throw new Error('não é uma fonte TTF/OTF');
  const n = b.readUInt16BE(4);
  const tab = {};
  for (let i = 0; i < n; i++) { const r = 12 + i * 16; tab[b.toString('latin1', r, r + 4)] = b.readUInt32BE(r + 8); }
  const name = tab.name ?? null;
  if (name === null) throw new Error('fonte sem tabela de nomes');
  // tamanho: a legenda (.ass/libass) usa winAscent+winDescent como "altura" da fonte; o navegador usa o em.
  // escala = px do navegador para cada 1 de tamanho da legenda (para a prévia ficar igual ao vídeo)
  let escala = 1;
  if (tab.head !== undefined && tab['OS/2'] !== undefined) {
    const upm = b.readUInt16BE(tab.head + 18), alt = b.readUInt16BE(tab['OS/2'] + 74) + b.readUInt16BE(tab['OS/2'] + 76);
    if (upm && alt) escala = +(upm / alt).toFixed(4);
  }
  const qtd = b.readUInt16BE(name + 2), base = name + b.readUInt16BE(name + 4);
  const achados = {};
  for (let i = 0; i < qtd; i++) {
    const r = name + 6 + i * 12;
    const plat = b.readUInt16BE(r), enc = b.readUInt16BE(r + 2), lang = b.readUInt16BE(r + 4), id = b.readUInt16BE(r + 6);
    const len = b.readUInt16BE(r + 8), off = base + b.readUInt16BE(r + 10);
    let txt = null, nota = 0;
    if (plat === 3 && (enc === 1 || enc === 0)) { // Windows, UTF-16BE
      const s = Buffer.from(b.subarray(off, off + len)); s.swap16(); txt = s.toString('utf16le');
      nota = lang === 0x409 ? 3 : 2;
    } else if (plat === 1 && enc === 0) { txt = b.toString('latin1', off, off + len); nota = 1; } // Mac
    if (txt && (!achados[id] || achados[id].nota < nota)) achados[id] = { txt, nota };
  }
  const v = (id) => achados[id]?.txt?.trim() || null;
  return { familia: v(16) || v(1), estilo: v(17) || v(2), completo: v(4) || v(1), postscript: v(6), escala };
}

// ------------------------------------------------------------------ métricas (largura das letras, altura das maiúsculas)
// Usado pelo editar.mjs para desenhar a "caixa" atrás da palavra falada no lugar certo.
// px de uma medida da fonte = medida * tamanhoDaLegenda / (winAscent + winDescent)  (é assim que o libass escala)
const cacheMet = new Map();
// fontes do sistema usadas quando o .ttf da biblioteca não veio (clone do GitHub sem binários)
const FONTES_SISTEMA = [
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
  'C:\\Windows\\Fonts\\arialbd.ttf',
  'C:\\Windows\\Fonts\\segoeuib.ttf',
  '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
];
export function resolverArquivoFonte(arquivo) {
  const naBiblioteca = path.join(PASTA_FONTES, path.basename(arquivo || FONTE_PADRAO));
  if (fs.existsSync(naBiblioteca)) return naBiblioteca;
  return FONTES_SISTEMA.find((f) => fs.existsSync(f)) || null;
}
export function metricas(arquivo) {
  const arq = resolverArquivoFonte(arquivo);
  if (!arq) { // nenhuma fonte legível: métrica aproximada, a legenda sai com a fonte padrão do sistema
    const upm = 1000;
    return { upm, winA: 900, winD: 300, altura: 1200, capH: 700, tem: () => true,
      largura: (txt) => [...txt].length * upm * 0.62 };
  }
  if (cacheMet.has(arq)) return cacheMet.get(arq);
  const b = fs.readFileSync(arq);
  const tab = {};
  for (let i = 0, n = b.readUInt16BE(4); i < n; i++) { const r = 12 + i * 16; tab[b.toString('latin1', r, r + 4)] = b.readUInt32BE(r + 8); }
  const upm = b.readUInt16BE(tab.head + 18);
  const os2 = tab['OS/2'];
  const winA = b.readUInt16BE(os2 + 74), winD = b.readUInt16BE(os2 + 76);
  const capH = b.readUInt16BE(os2) >= 2 ? b.readInt16BE(os2 + 88) : 0;
  const numH = b.readUInt16BE(tab.hhea + 34);
  // cmap: procura a subtabela Unicode (formato 12 ou 4)
  const cmap = tab.cmap, mapa = new Map();
  let melhor = null;
  for (let i = 0, n = b.readUInt16BE(cmap + 2); i < n; i++) {
    const r = cmap + 4 + i * 8, plat = b.readUInt16BE(r), enc = b.readUInt16BE(r + 2), off = cmap + b.readUInt32BE(r + 4);
    const fmt = b.readUInt16BE(off);
    const nota = (fmt === 12 ? 2 : fmt === 4 ? 1 : 0) * ((plat === 3 && (enc === 1 || enc === 10)) || plat === 0 ? 1 : 0);
    if (nota && (!melhor || nota > melhor.nota)) melhor = { off, fmt, nota };
  }
  if (melhor?.fmt === 4) {
    const o = melhor.off, seg = b.readUInt16BE(o + 6) / 2;
    const ends = o + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ranges = deltas + seg * 2;
    for (let s = 0; s < seg; s++) {
      const fim = b.readUInt16BE(ends + s * 2), ini = b.readUInt16BE(starts + s * 2), delta = b.readInt16BE(deltas + s * 2), ro = b.readUInt16BE(ranges + s * 2);
      if (ini === 0xFFFF) continue;
      for (let c = ini; c <= fim; c++) {
        let g;
        if (ro === 0) g = (c + delta) & 0xFFFF;
        else { g = b.readUInt16BE(ranges + s * 2 + ro + (c - ini) * 2); if (g) g = (g + delta) & 0xFFFF; }
        if (g) mapa.set(c, g);
      }
    }
  } else if (melhor?.fmt === 12) {
    const o = melhor.off;
    for (let i = 0, n = b.readUInt32BE(o + 12); i < n; i++) {
      const r = o + 16 + i * 12, ini = b.readUInt32BE(r), fim = Math.min(b.readUInt32BE(r + 4), ini + 0xFFFF), g0 = b.readUInt32BE(r + 8);
      for (let c = ini; c <= fim; c++) mapa.set(c, g0 + c - ini);
    }
  }
  const avancoGlifo = (g) => b.readUInt16BE(tab.hmtx + Math.min(g, numH - 1) * 4);
  const m = {
    upm, winA, winD, altura: winA + winD,
    capH: capH > 0 ? capH : Math.round(upm * 0.7),
    tem: (ch) => mapa.has(ch.codePointAt(0)),
    // largura do texto em unidades da fonte (sem kerning; serve para posicionar a caixa)
    largura: (txt) => [...txt].reduce((s, ch) => s + avancoGlifo(mapa.get(ch.codePointAt(0)) ?? 0), 0),
  };
  cacheMet.set(arq, m);
  return m;
}
// a fonte tem as letras com acento do português? (senão a legenda sai com "quadradinhos")
const ACENTOS = 'ÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç';
export function faltamAcentos(arquivo) {
  try { const m = metricas(arquivo); return [...ACENTOS].filter((c) => !m.tem(c)).join(''); } catch { return ''; }
}

// ------------------------------------------------------------------ catálogo
function lerCatalogo() { try { return JSON.parse(fs.readFileSync(ARQ_CATALOGO, 'utf8')); } catch { return {}; } }
function gravarCatalogo(c) { fs.writeFileSync(ARQ_CATALOGO, JSON.stringify(c, null, 1), 'utf8'); }
export function registrar(arquivo, info) { const c = lerCatalogo(); c[arquivo] = { ...c[arquivo], ...info }; gravarCatalogo(c); }

export function listarFontes() {
  fs.mkdirSync(PASTA_FONTES, { recursive: true });
  const cat = { ...catalogoFontesKit(), ...lerCatalogo() }; // as do Kit Premium têm o catálogo delas em premium\fontes
  const lista = [];
  for (const arquivo of fs.readdirSync(PASTA_FONTES).sort()) {
    if (!EXT.includes(path.extname(arquivo).toLowerCase())) continue;
    try {
      const nomes = lerNomes(path.join(PASTA_FONTES, arquivo));
      lista.push({ arquivo, ...nomes, padrao: arquivo === FONTE_PADRAO, semAcentos: faltamAcentos(arquivo), ...(cat[arquivo] || {}) });
    } catch (e) { lista.push({ arquivo, erro: e.message }); }
  }
  // padrão primeiro, depois por nome
  return lista.sort((a, b) => (b.padrao - a.padrao) || String(a.completo || a.arquivo).localeCompare(String(b.completo || b.arquivo)));
}

// nome que vai no estilo da legenda (.ass): o nome completo é único por peso (ex.: "Montserrat Black")
// + ajuste de tamanho: toda fonte sai com o mesmo "em" da Arial Black aprovada (senão umas ficam miúdas)
export function fonteParaLegenda(arquivo) {
  const arq = resolverArquivoFonte(arquivo);
  if (!arq) return { nome: 'Sans', ajuste: 1 }; // libass/fontconfig resolve; legenda não some
  const n = lerNomes(arq);
  const arqPadrao = resolverArquivoFonte(FONTE_PADRAO);
  const escalaPadrao = arqPadrao ? lerNomes(arqPadrao).escala : n.escala;
  return { nome: n.completo || n.familia, ajuste: escalaPadrao / n.escala };
}
export const nomeParaLegenda = (arquivo) => fonteParaLegenda(arquivo).nome;

// ------------------------------------------------------------------ baixar do Google Fonts (grátis, licença OFL)
const slug = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export async function baixarGoogle(familia, peso = 400, italico = false) {
  familia = String(familia || '').trim();
  peso = Number(peso) || 400;
  if (!/^[\p{L}\p{N} ]{2,60}$/u.test(familia)) throw new Error('Nome de fonte inválido.');
  // sem cabeçalho de navegador o Google devolve .ttf com o peso já fixo (não variável)
  const eixo = italico ? `ital,wght@1,${peso}` : `wght@${peso}`;
  const css = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(familia).replace(/%20/g, '+')}:${eixo}`, { headers: { 'User-Agent': 'volkXiTi' } });
  if (!css.ok) throw new Error(`O Google Fonts não tem "${familia}" no peso ${peso}${italico ? ' itálico' : ''}. Confira o nome em fonts.google.com.`);
  const url = (await css.text()).match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.ttf)\)/)?.[1];
  if (!url) throw new Error('Não achei o arquivo .ttf dessa fonte.');
  const r = await fetch(url);
  if (!r.ok) throw new Error('Falha ao baixar a fonte.');
  const bytes = Buffer.from(await r.arrayBuffer());
  if (bytes.length > 5 * 1024 * 1024) throw new Error('Fonte grande demais (mais de 5 MB); não baixei.');
  const tag = bytes.toString('latin1', 0, 4);
  if (tag !== '\x00\x01\x00\x00' && tag !== 'OTTO' && tag !== 'true') throw new Error('O arquivo baixado não é uma fonte TTF válida; não gravei.');
  const arquivo = `${slug(familia)}-${peso}${italico ? 'i' : ''}.ttf`;
  fs.mkdirSync(PASTA_FONTES, { recursive: true });
  fs.writeFileSync(path.join(PASTA_FONTES, arquivo), bytes);
  registrar(arquivo, { origem: 'Google Fonts', licenca: 'OFL (grátis, pode usar em vídeo comercial)', baixadaEm: new Date().toISOString() });
  return arquivo;
}

// ------------------------------------------------------------------ terminal
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
  if (arg('baixar')) console.log('Baixada:', await baixarGoogle(arg('baixar'), arg('peso', 400), process.argv.includes('--italico')));
  for (const f of listarFontes()) console.log(f.erro ? `  ${f.arquivo}  (ERRO: ${f.erro})` : `  ${f.arquivo.padEnd(30)} ${f.completo}${f.padrao ? '  [padrão]' : ''}${f.origem ? '  — ' + f.origem : ''}${f.semAcentos ? '  ⚠ SEM ACENTOS: ' + f.semAcentos : ''}`);
}
