// volkXiTi — QR code gerado localmente, sem dependências (modo byte, correção M).
// Implementação enxuta do padrão QR (ISO/IEC 18004) para o link de pareamento:
// versões 1–10, máscara escolhida pela menor penalidade. Nada sai da máquina.

// Tabelas do nível de correção M (índice = versão; 0 não usado)
const ECC_POR_BLOCO = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const NUM_BLOCOS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

// --- corpo finito GF(256), polinômio primitivo 0x11D ---
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x; LOG[x] = i;
  x <<= 1; if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function divisorReedSolomon(grau) {
  const res = new Array(grau).fill(0); res[grau - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < grau; j++) {
      res[j] = gfMul(res[j], raiz);
      if (j + 1 < grau) res[j] ^= res[j + 1];
    }
    raiz = gfMul(raiz, 0x02);
  }
  return res;
}
function restoReedSolomon(dados, divisor) {
  const res = new Array(divisor.length).fill(0);
  for (const b of dados) {
    const fator = b ^ res.shift(); res.push(0);
    divisor.forEach((coef, i) => { res[i] ^= gfMul(coef, fator); });
  }
  return res;
}

function modulosBrutos(versao) {
  let r = (16 * versao + 128) * versao + 64;
  if (versao >= 2) {
    const nAlinh = Math.floor(versao / 7) + 2;
    r -= (25 * nAlinh - 10) * nAlinh - 55;
    if (versao >= 7) r -= 36;
  }
  return r;
}
const codewordsDados = (versao) =>
  Math.floor(modulosBrutos(versao) / 8) - ECC_POR_BLOCO[versao] * NUM_BLOCOS[versao];

function posicoesAlinhamento(versao) {
  if (versao === 1) return [];
  const n = Math.floor(versao / 7) + 2;
  const passo = versao === 32 ? 26
    : Math.ceil((versao * 4 + 4) / (n * 2 - 2)) * 2;
  const res = [6];
  for (let pos = versao * 4 + 10, i = 0; i < n - 1; i++, pos -= passo) res.splice(1, 0, pos);
  return res;
}

// Monta os codewords finais (dados + correção, intercalados por bloco)
function codewordsFinais(bytes, versao) {
  const capacidadeBits = codewordsDados(versao) * 8;
  const bits = [];
  const empurrar = (valor, n) => { for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); };
  empurrar(0b0100, 4); // modo byte
  empurrar(bytes.length, versao <= 9 ? 8 : 16);
  for (const b of bytes) empurrar(b, 8);
  empurrar(0, Math.min(4, capacidadeBits - bits.length)); // terminador
  empurrar(0, (8 - bits.length % 8) % 8); // alinha no byte
  for (let pad = 0xec; bits.length < capacidadeBits; pad ^= 0xec ^ 0x11) empurrar(pad, 8);
  const dados = [];
  for (let i = 0; i < bits.length; i += 8)
    dados.push(bits.slice(i, i + 8).reduce((a, b) => a << 1 | b, 0));

  const nBlocos = NUM_BLOCOS[versao], ecc = ECC_POR_BLOCO[versao];
  const total = Math.floor(modulosBrutos(versao) / 8);
  const nCurtos = nBlocos - total % nBlocos;
  const tamCurto = Math.floor(total / nBlocos);
  const divisor = divisorReedSolomon(ecc);
  const blocos = [];
  let k = 0;
  for (let i = 0; i < nBlocos; i++) {
    const tam = tamCurto - ecc + (i >= nCurtos ? 1 : 0);
    const bloco = dados.slice(k, k + tam); k += tam;
    const completo = [...bloco, ...restoReedSolomon(bloco, divisor)];
    // bloco curto ganha um zero fictício entre dados e correção, para alinhar
    // a intercalação; ele é pulado na hora de intercalar (condição abaixo)
    if (i < nCurtos) completo.splice(tam, 0, 0);
    blocos.push(completo);
  }
  const res = [];
  for (let i = 0; i < blocos[0].length; i++)
    blocos.forEach((b, j) => { if (i !== tamCurto - ecc || j >= nCurtos) res.push(b[i]); });
  return res;
}

const bit = (x, i) => (x >>> i) & 1;

function desenharFuncoes(versao, mod, funcao) {
  const tam = mod.length;
  const por = (x, y, escuro) => {
    if (0 <= x && x < tam && 0 <= y && y < tam) { mod[y][x] = escuro; funcao[y][x] = true; }
  };
  for (let i = 0; i < tam; i++) { // temporização
    por(6, i, i % 2 === 0); por(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [tam - 4, 3], [3, tam - 4]]) // localizadores
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      por(cx + dx, cy + dy, dist !== 2 && dist !== 4);
    }
  const alinh = posicoesAlinhamento(versao);
  for (let i = 0; i < alinh.length; i++) for (let j = 0; j < alinh.length; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === alinh.length - 1) ||
        (i === alinh.length - 1 && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
      por(alinh[j] + dx, alinh[i] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  desenharFormato(0, mod, funcao); // reserva (máscara provisória)
  if (versao >= 7) { // informação de versão
    let rem = versao;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bitsVersao = versao << 12 | rem;
    for (let i = 0; i < 18; i++) {
      const escuro = bit(bitsVersao, i) === 1;
      por(tam - 11 + i % 3, Math.floor(i / 3), escuro);
      por(Math.floor(i / 3), tam - 11 + i % 3, escuro);
    }
  }
}

function desenharFormato(mascara, mod, funcao) {
  const tam = mod.length;
  const dados = mascara; // nível M = 0b00 nos 2 bits altos
  let rem = dados;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = (dados << 10 | rem) ^ 0x5412;
  const por = (x, y, escuro) => { mod[y][x] = escuro; funcao[y][x] = true; };
  for (let i = 0; i <= 5; i++) por(8, i, bit(bits, i) === 1);
  por(8, 7, bit(bits, 6) === 1);
  por(8, 8, bit(bits, 7) === 1);
  por(7, 8, bit(bits, 8) === 1);
  for (let i = 9; i < 15; i++) por(14 - i, 8, bit(bits, i) === 1);
  for (let i = 0; i < 8; i++) por(tam - 1 - i, 8, bit(bits, i) === 1);
  for (let i = 8; i < 15; i++) por(8, tam - 15 + i, bit(bits, i) === 1);
  por(8, tam - 8, true); // módulo escuro fixo
}

const MASCARAS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0,
  (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];

function penalidade(mod) {
  const tam = mod.length;
  let pen = 0;
  const historico = (linha) => { // regra 1: sequências de 5+ iguais
    let p = 0, cor = linha[0], n = 1;
    for (let i = 1; i <= linha.length; i++) {
      if (i < linha.length && linha[i] === cor) n++;
      else { if (n >= 5) p += n - 2; if (i < linha.length) { cor = linha[i]; n = 1; } }
    }
    return p;
  };
  for (let y = 0; y < tam; y++) {
    pen += historico(mod[y]);
    pen += historico(mod.map((l) => l[y]));
  }
  for (let y = 0; y < tam - 1; y++) for (let x = 0; x < tam - 1; x++) // regra 2: blocos 2x2
    if (mod[y][x] === mod[y][x + 1] && mod[y][x] === mod[y + 1][x] && mod[y][x] === mod[y + 1][x + 1]) pen += 3;
  const padrao = [true, false, true, true, true, false, true, false, false, false, false];
  const padraoInv = [...padrao].reverse();
  const casa = (seq, i, pat) => pat.every((v, k) => seq[i + k] === v);
  for (let y = 0; y < tam; y++) for (let x = 0; x + 11 <= tam; x++) { // regra 3
    if (casa(mod[y], x, padrao) || casa(mod[y], x, padraoInv)) pen += 40;
    const coluna = mod.map((l) => l[y]);
    if (casa(coluna, x, padrao) || casa(coluna, x, padraoInv)) pen += 40;
  }
  const escuros = mod.flat().filter(Boolean).length; // regra 4: proporção
  const k = Math.ceil(Math.abs(escuros * 20 - tam * tam * 10) / (tam * tam)) - 1;
  pen += Math.max(0, k) * 10;
  return pen;
}

// Matriz de módulos (true = escuro) para o texto; lança se não couber na v10-M.
export function matrizQr(texto) {
  const bytes = [...new TextEncoder().encode(String(texto))];
  let versao = 0;
  for (let v = 1; v <= 10; v++) {
    const usados = 4 + (v <= 9 ? 8 : 16) + bytes.length * 8;
    if (usados <= codewordsDados(v) * 8) { versao = v; break; }
  }
  if (!versao) throw new Error('texto longo demais para o QR local');
  const tam = versao * 4 + 17;
  const dados = codewordsFinais(bytes, versao);

  let melhor = null, melhorPen = Infinity;
  for (let mascara = 0; mascara < 8; mascara++) {
    const mod = Array.from({ length: tam }, () => new Array(tam).fill(false));
    const funcao = Array.from({ length: tam }, () => new Array(tam).fill(false));
    desenharFuncoes(versao, mod, funcao);
    // dados em zigue-zague a partir do canto inferior direito
    let i = 0; // bit atual
    for (let dir = tam - 1; dir >= 1; dir -= 2) {
      if (dir === 6) dir = 5;
      for (let vert = 0; vert < tam; vert++) for (let j = 0; j < 2; j++) {
        const x = dir - j;
        const paraCima = ((dir + 1) & 2) === 0;
        const y = paraCima ? tam - 1 - vert : vert;
        if (!funcao[y][x]) {
          let escuro = i < dados.length * 8 && bit(dados[i >>> 3], 7 - (i & 7)) === 1;
          if (MASCARAS[mascara](x, y)) escuro = !escuro;
          mod[y][x] = escuro; i++;
        }
      }
    }
    desenharFormato(mascara, mod, funcao);
    const pen = penalidade(mod);
    if (pen < melhorPen) { melhorPen = pen; melhor = mod; }
  }
  return melhor;
}

// SVG com margem clara (quiet zone) de 4 módulos; escuro sobre branco p/ câmera.
export function qrSvg(texto, rotulo = 'QR code') {
  const mod = matrizQr(texto);
  const tam = mod.length, margem = 4, total = tam + margem * 2;
  let d = '';
  mod.forEach((linha, y) => linha.forEach((escuro, x) => {
    if (escuro) d += `M${x + margem} ${y + margem}h1v1h-1z`;
  }));
  const esc = String(rotulo).replace(/[&<>"]/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
    `role="img" aria-label="${esc}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#ffffff"/>` +
    `<path d="${d}" fill="#14100d"/></svg>`;
}
