// volkXiTi — interface local leve (Node puro, zero dependências)
// Uso: node interface/servidor.mjs            → http://localhost:4610 (só neste PC)
//      node interface/servidor.mjs --celular  → também pelo celular, com pareamento
// Fila sequencial: 1 renderização por vez (máquina com ~7,6 GiB de RAM).
// Segurança: por padrão só escuta em 127.0.0.1. No modo celular (opt-in), escuta
// na rede local, mas aparelho remoto só entra com código de pareamento de uso
// único (10 min, máx. 5 tentativas) e sessão revogável; Host/Origin conferidos
// (anti DNS-rebinding/CSRF), upload em fluxo no disco e com limite de tamanho.
// Nunca abra a porta no roteador para a internet: fora de casa, use Tailscale.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { qrSvg } from './qr.mjs';
import { textoParaLegenda, validarBlocos, gravarLegenda } from '../motor/legenda-texto.mjs';
import { MUSICAS } from '../motor/musica.mjs';
import { lerBiblioteca, importarSom, caminhoSom, EXT_AUDIO } from '../motor/sons.mjs';

export const VERSAO = '0.6.0'; // linha do PC (o Android segue numeração própria, 0.6.3+)
const MODO_CELULAR = process.argv.includes('--celular') || process.env.VOLKXITI_CELULAR === '1';
if (process.argv.includes('--version') || process.argv.includes('-v')) {
  console.log('volkXiTi ' + VERSAO);
  process.exit(0);
}
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`volkXiTi ${VERSAO} — interface local do editor leve de vídeos verticais

Uso:
  ./abrir-volkXiTi.sh          abre a interface no Linux (recomendado)
  abrir-volkXiTi.bat           abre a interface no Windows (dois cliques)
  node interface/servidor.mjs  o mesmo, direto pelo Node
  PORTA=4611 ./abrir-volkXiTi.sh   usa outra porta, se a 4610 estiver ocupada
                                   (no Windows: set PORTA=4611 antes de abrir)

Modo celular (o telefone controla, este PC renderiza):
  ./abrir-volkXiTi-celular.sh          Linux
  abrir-volkXiTi-celular.bat           Windows (dois cliques)
  ./abrir-volkXiTi.sh --celular        equivalente, com a opção explícita
  A tela do PC mostra um QR code e um link de pareamento em um toque
  (uso único, válido por 10 minutos), além do código de 6 dígitos como
  alternativa. No celular, na mesma rede Wi-Fi, aponte a câmera para o QR
  ou abra o link. Fora de casa,
  use Tailscale nos dois aparelhos. NUNCA abra a porta no roteador.

Sem --celular, a interface escuta só em http://localhost:4610 (Ctrl+C desliga).
Requer Node 20+ e ffmpeg do sistema. Sem conta, sem IA paga, offline.`);
  process.exit(0);
}

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROJETOS = path.join(RAIZ, 'projetos');
const PORTA = Number(process.env.PORTA || 4610);
const LIMITE_VIDEO = Number(process.env.VOLKXITI_LIMITE_VIDEO_MB || 2048) * 1024 * 1024;
const LIMITE_SRT = 5 * 1024 * 1024;
const LIMITE_MUSICA = 100 * 1024 * 1024; // música enviada (mp3/wav/m4a/ogg...)
const LIMITE_JSON = 512 * 1024; // legenda escrita/blocos editados cabem aqui
if (!Number.isInteger(PORTA) || PORTA < 1 || PORTA > 65535) {
  console.error(`PORTA inválida: "${process.env.PORTA}". Use um número entre 1 e 65535 (padrão 4610).`);
  process.exit(1);
}
fs.mkdirSync(PROJETOS, { recursive: true });

/* ---------- modo celular: pareamento e sessões ----------
   Padrão (sem --celular): só 127.0.0.1, sem autenticação, como sempre.
   Com --celular: escuta na rede, mas aparelho remoto só entra com código
   de 6 dígitos de uso único (10 min, máx. 5 tentativas por endereço,
   depois bloqueia 10 min) e ganha sessão de 30 dias revogável no PC.
   Token da sessão só é guardado como hash; código/token nunca vão ao log. */
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
function enderecosRede() {
  const lista = [];
  for (const [nome, ifs] of Object.entries(os.networkInterfaces())) {
    for (const i of ifs || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const [a, b] = i.address.split('.').map(Number);
      const tailscale = a === 100 && b >= 64 && b <= 127; // faixa CGNAT do Tailscale
      lista.push({ ip: i.address, interface: nome, tipo: tailscale ? 'Tailscale' : 'rede local' });
    }
  }
  return lista.sort((x, y) => (x.tipo === y.tipo ? 0 : x.tipo === 'rede local' ? -1 : 1));
}
const ENDERECOS = MODO_CELULAR ? enderecosRede() : [];
const HOSTS_OK = new Set(['localhost', '127.0.0.1', '::1',
  ...(MODO_CELULAR ? ['127.0.0.2', ...ENDERECOS.map((e) => e.ip)] : [])]);
const VALIDADE_CODIGO_MS = 10 * 60 * 1000;
const VALIDADE_SESSAO_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_TENTATIVAS = 5;
let codigoAtual = null; // { codigo, hash, link, linkHash, expira } — só em memória, nunca em disco
const tentativas = new Map(); // ip -> { n, bloqueadoAte }
const sessoes = new Map(); // sha256(token) -> { criada, expira, ip }
function gerarCodigo() {
  const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  // link/QR de um toque: token aleatório forte, mesmo uso único e validade
  // do código de 6 dígitos; usar um invalida o outro. Nunca é permanente.
  const link = crypto.randomBytes(18).toString('base64url');
  codigoAtual = { codigo, hash: sha256(codigo), link, linkHash: sha256(link),
    expira: Date.now() + VALIDADE_CODIGO_MS };
  tentativas.clear();
  return codigoAtual;
}
const codigoValido = () => codigoAtual && codigoAtual.expira > Date.now() ? codigoAtual : null;
function criarSessao(req, res, tipo) {
  codigoAtual = null; // uso único: código e link morrem juntos
  tentativas.delete(ipRemoto(req));
  const token = crypto.randomBytes(32).toString('base64url');
  sessoes.set(sha256(token), { criada: Date.now(), expira: Date.now() + VALIDADE_SESSAO_MS, ip: ipRemoto(req) });
  console.log('Celular pareado (' + tipo + '). Sessões ativas: ' + sessoes.size + '.');
  return cookieSessao(token);
}
if (MODO_CELULAR) gerarCodigo();
const ehLocal = (req) => {
  // só o loopback exato conta como "neste PC" (127.0.0.2 já é tratado como remoto)
  const ip = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  return ip === '127.0.0.1' || ip === '::1';
};
const ipRemoto = (req) => String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
function tokenDoCookie(req) {
  const m = String(req.headers.cookie || '').match(/(?:^|;\s*)volk_sessao=([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}
function sessaoValida(req) {
  const token = tokenDoCookie(req);
  if (!token) return null;
  const hash = sha256(token);
  const s = sessoes.get(hash);
  if (!s) return null;
  if (s.expira < Date.now()) { sessoes.delete(hash); return null; }
  return hash;
}
const cookieSessao = (token) =>
  `volk_sessao=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${VALIDADE_SESSAO_MS / 1000}`;
const cookieApagar = 'volk_sessao=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0';

/* ---------- ícones PWA gerados por código (sem binário no repositório) ---------- */
const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = TABELA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function pedacoPng(tipo, dados) {
  const tam = Buffer.alloc(4); tam.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tam, corpo, crc]);
}
function gerarIconePng(tamanho) {
  // mesma marca do favicon: fundo tinta arredondado, play laranja, linha do tempo
  const bruto = Buffer.alloc(tamanho * (1 + tamanho * 4));
  const raio = tamanho * 0.22;
  for (let y = 0; y < tamanho; y++) {
    let p = y * (1 + tamanho * 4);
    bruto[p++] = 0; // filtro none
    for (let x = 0; x < tamanho; x++) {
      const nx = x / tamanho, ny = y / tamanho;
      const dx = Math.max(raio / tamanho - nx, nx - (1 - raio / tamanho), 0);
      const dy = Math.max(raio / tamanho - ny, ny - (1 - raio / tamanho), 0);
      let r = 0x14, g = 0x10, b = 0x0d, a = 255;
      if (Math.hypot(dx, dy) > raio / tamanho) a = 0;
      else if (nx > 0.40 && nx < 0.72 && ny > 0.28 && ny < 0.72 &&
        Math.abs(ny - 0.5) < (0.72 - nx) * 0.69) { r = 0xe4; g = 0x57; b = 0x2e; }
      else if (ny > 0.76 && ny < 0.825 && nx > 0.22 && nx < 0.78) {
        if (nx < 0.45) { r = 0xe8; g = 0xb3; b = 0x4b; } else { r = 0xf3; g = 0xea; b = 0xd9; }
      }
      bruto[p++] = r; bruto[p++] = g; bruto[p++] = b; bruto[p++] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamanho, 0); ihdr.writeUInt32BE(tamanho, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pedacoPng('IHDR', ihdr),
    pedacoPng('IDAT', zlib.deflateSync(bruto, { level: 9 })),
    pedacoPng('IEND', Buffer.alloc(0)),
  ]);
}
const ICONES_PNG = { 192: gerarIconePng(192), 512: gerarIconePng(512) };

let fila = Promise.resolve();
let filhoAtual = null;
const trabalhos = new Map();
function enfileirar(id, fn) {
  trabalhos.set(id, { estado: 'na fila', log: '' });
  fila = fila.then(async () => {
    const t = trabalhos.get(id); t.estado = 'rodando';
    try { await fn((s) => { t.log = (t.log + s).slice(-6000); }); t.estado = 'pronto'; }
    catch (e) { t.estado = 'erro'; t.log += '\nERRO: ' + e.message; }
  });
  return trabalhos.get(id);
}
const rodar = (args, log) => new Promise((ok, falha) => {
  const p = spawn(process.execPath, args, { cwd: RAIZ });
  filhoAtual = p;
  p.stdout.on('data', (d) => log(String(d))); p.stderr.on('data', (d) => log(String(d)));
  p.on('error', (e) => { filhoAtual = null; falha(new Error('não consegui iniciar o motor: ' + e.message)); });
  p.on('close', (c) => { filhoAtual = null; c === 0 ? ok() : falha(new Error('o motor saiu com código ' + c + ' (veja o log acima)')); });
});
const json = (res, cod, obj) => {
  res.writeHead(cod, { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
};
// corpo pequeno (JSON) com limite — nunca acumula arquivo grande na RAM
const corpoJson = (req) => new Promise((ok, falha) => {
  const cs = []; let total = 0;
  req.on('data', (c) => { total += c.length; if (total > LIMITE_JSON) { const e=new Error('pedido grande demais'); e.status=413; falha(e); req.destroy(); } else cs.push(c); });
  req.on('end', () => {
    try { ok(JSON.parse(Buffer.concat(cs).toString() || '{}')); }
    catch { const e=new Error('JSON inválido no pedido'); e.status=400; falha(e); }
  });
  req.on('error', falha);
});
// upload em fluxo para o disco, com limite; devolve bytes gravados
const gravarUpload = (req, destino, limite) => new Promise((ok, falha) => {
  const tmp = destino + '.parcial';
  const saida = fs.createWriteStream(tmp);
  let total = 0, estourou = false, terminou = false;
  const erroLimite = () => { const e = new Error(`arquivo grande demais (limite ${Math.round(limite / 1024 / 1024)} MB)`); e.status = 413; return e; };
  saida.on('error', (e) => {
    if (terminou) return; terminou = true;
    fs.rmSync(tmp, { force: true });
    falha(new Error(e.code === 'ENOSPC' ? 'disco cheio: libere espaço e tente de novo' : 'falha ao gravar o arquivo: ' + e.message));
  });
  req.on('data', (c) => {
    total += c.length;
    if (total > limite) {
      if (!estourou) { estourou = true; saida.destroy(); fs.rmSync(tmp, { force: true }); }
      if (total > limite * 2 + 1024 * 1024) req.destroy(); // exagero: corta a conexão
      return; // descarta o resto para conseguir responder o erro ao navegador
    }
    if (!saida.write(c)) { req.pause(); saida.once('drain', () => req.resume()); }
  });
  req.on('end', () => {
    if (terminou) return;
    if (estourou) { terminou = true; falha(erroLimite()); return; }
    saida.end(() => {
      if (terminou) return; terminou = true;
      try { fs.renameSync(tmp, destino); ok(total); }
      catch (e) { fs.rmSync(tmp, { force: true }); falha(e); }
    });
  });
  req.on('error', (e) => {
    if (terminou) return; terminou = true;
    saida.destroy(); fs.rmSync(tmp, { force: true }); falha(e);
  });
});
const idSeguro = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'video';
const pastaDe = (id) => path.join(PROJETOS, 'video-' + idSeguro(id));
// o arquivo enviado é mesmo um vídeo legível pelo ffmpeg?
function sondarVideo(arq) {
  const ff = process.env.VOLKXITI_FFMPEG || 'ffmpeg';
  const r = spawnSync(ff, ['-hide_banner', '-i', arq], { encoding: 'utf8', timeout: 30000 });
  const info = String(r.stderr || '');
  const dur = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
  return { ok: /Stream #.*Video:/.test(info) && !!dur, duracao: dur ? +dur[1] * 3600 + +dur[2] * 60 + +dur[3] : 0 };
}
const MUSICAS_GERADAS = Object.entries(MUSICAS).map(([id, nome]) => ({ id, nome }));
const musicasDoUsuario = () => lerBiblioteca().filter((s) => s.tipo === 'musica');
const musicaValida = (id) => id === '' || !!MUSICAS[id] || musicasDoUsuario().some((s) => s.id === id);
const limitar = (v, padrao, min, max) => Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : padrao;
const BAIXAVEIS = /^(video_editado\.mp4|legenda\.srt|thumb\.jpg|capa\.jpg|carrossel\/(slide-\d{2}\.png|legenda\.txt))$/;

const CSP = "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; " +
  "img-src 'self' data:; media-src 'self'; manifest-src 'self'; worker-src 'self'";
const arquivoPublico = (nome) => fs.readFileSync(path.join(RAIZ, 'interface', 'publico', nome));

const servidor = http.createServer(async (req, res) => {
  // Host/Origin só localhost e, no modo celular, o endereço local/Tailscale
  // detectado na abertura (bloqueia DNS rebinding e site externo chamando a API)
  const hostBruto = String(req.headers.host || '').toLowerCase();
  const host = hostBruto.startsWith('[') ? hostBruto.slice(1, hostBruto.indexOf(']'))
    : hostBruto.split(':')[0];
  if (!HOSTS_OK.has(host)) return json(res, 403, { erro: 'host não permitido' });
  const origem = req.headers.origin;
  if (origem) {
    let okOrigem = false;
    try {
      const o = new URL(origem);
      okOrigem = o.protocol === 'http:' && HOSTS_OK.has(o.hostname.toLowerCase()) &&
        (o.port === '' || o.port === String(PORTA));
    } catch { okOrigem = false; }
    if (!okOrigem) return json(res, 403, { erro: 'origem não permitida' });
  }
  const url = new URL(req.url, 'http://localhost');
  const rota = url.pathname;
  const local = ehLocal(req);
  const hashSessao = local ? null : sessaoValida(req);
  const autenticado = local || !!hashSessao;
  try {
    /* --- casca PWA e pareamento: únicos acessos sem sessão --- */
    if (rota === '/manifest.webmanifest' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'application/manifest+json; charset=utf-8',
        'x-content-type-options': 'nosniff' });
      return res.end(arquivoPublico('manifest.webmanifest'));
    }
    if (rota === '/sw.js' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8',
        'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' });
      return res.end(arquivoPublico('sw.js'));
    }
    if (rota === '/icone.svg' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'image/svg+xml', 'x-content-type-options': 'nosniff' });
      return res.end(arquivoPublico('icone.svg'));
    }
    let mIcone;
    if ((mIcone = rota.match(/^\/icone-(192|512)\.png$/)) && req.method === 'GET') {
      const png = ICONES_PNG[mIcone[1]];
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': png.length,
        'x-content-type-options': 'nosniff' });
      return res.end(png);
    }
    if (rota === '/parear' && req.method === 'GET') {
      if (autenticado) { res.writeHead(302, { location: '/' }); return res.end(); }
      const tokenLink = url.searchParams.get('c');
      if (tokenLink) {
        // um toque: QR/link com token de uso único (10 min), mesma proteção do código
        if (!MODO_CELULAR || local) { res.writeHead(302, { location: '/parear?erro=link' }); return res.end(); }
        const ip = ipRemoto(req);
        const tent = tentativas.get(ip) || { n: 0, bloqueadoAte: 0 };
        const atual = codigoValido();
        const okLink = atual && tent.bloqueadoAte <= Date.now() &&
          crypto.timingSafeEqual(Buffer.from(sha256(tokenLink)), Buffer.from(atual.linkHash));
        if (!okLink) {
          tent.n++;
          if (tent.n >= MAX_TENTATIVAS) { tent.bloqueadoAte = Date.now() + VALIDADE_CODIGO_MS; tent.n = 0; }
          tentativas.set(ip, tent);
          res.writeHead(302, { location: '/parear?erro=link' });
          return res.end();
        }
        res.writeHead(302, { location: '/', 'set-cookie': criarSessao(req, res, 'QR/link'),
          'cache-control': 'no-store' });
        return res.end();
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8',
        'x-content-type-options': 'nosniff', 'content-security-policy': CSP });
      return res.end(arquivoPublico('parear.html'));
    }
    if (rota === '/api/parear' && req.method === 'POST') {
      if (local) return json(res, 400, { erro: 'neste PC não precisa parear: já está dentro' });
      if (!MODO_CELULAR) return json(res, 403, { erro: 'modo celular desligado neste PC' });
      const ip = ipRemoto(req);
      const tent = tentativas.get(ip) || { n: 0, bloqueadoAte: 0 };
      if (tent.bloqueadoAte > Date.now())
        return json(res, 429, { erro: 'muitas tentativas erradas. Espere 10 minutos e gere um código novo no PC.' });
      const corpo = await corpoJson(req);
      const digitado = String(corpo.codigo || '').replace(/\D/g, '');
      const valido = codigoAtual && codigoAtual.expira > Date.now() && digitado.length === 6 &&
        crypto.timingSafeEqual(Buffer.from(sha256(digitado)), Buffer.from(codigoAtual.hash));
      if (!valido) {
        tent.n++;
        if (tent.n >= MAX_TENTATIVAS) { tent.bloqueadoAte = Date.now() + VALIDADE_CODIGO_MS; tent.n = 0; }
        tentativas.set(ip, tent);
        return json(res, 401, { erro: codigoAtual && codigoAtual.expira > Date.now()
          ? 'código errado. Confira os 6 dígitos no terminal do PC.'
          : 'código expirado ou já usado. Gere um novo no PC (botão na tela ou reinicie o modo celular).' });
      }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8',
        'x-content-type-options': 'nosniff', 'cache-control': 'no-store',
        'set-cookie': criarSessao(req, res, 'código') });
      return res.end(JSON.stringify({ ok: true }));
    }
    /* --- daqui em diante: só PC local ou celular pareado --- */
    if (!autenticado) {
      if (rota.startsWith('/api/'))
        return json(res, 401, { erro: 'celular não pareado: abra o endereço no celular e digite o código que aparece no PC' });
      res.writeHead(302, { location: '/parear' });
      return res.end();
    }
    if (rota === '/' || rota === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff',
        'content-security-policy': CSP });
      return res.end(arquivoPublico('index.html'));
    }
    if (rota === '/api/info') return json(res, 200, { nome: 'volkXiTi', versao: VERSAO, porta: PORTA,
      modoCelular: MODO_CELULAR, remoto: !local, pareado: !local && autenticado });
    if (rota === '/api/celular' && req.method === 'GET') {
      if (!local) return json(res, 403, { erro: 'só no PC dá para ver o código de pareamento' });
      const atual = codigoValido();
      return json(res, 200, { modo: MODO_CELULAR,
        enderecos: ENDERECOS.map((e) => {
          const urlBase = `http://${e.ip}:${PORTA}`;
          const link = atual ? `${urlBase}/parear?c=${atual.link}` : null;
          return { url: urlBase, tipo: e.tipo, link,
            qr: link ? qrSvg(link, 'QR para parear o celular (' + e.tipo + ')') : null };
        }),
        codigo: atual ? atual.codigo : null,
        codigoExpiraEmSeg: codigoAtual ? Math.max(0, Math.round((codigoAtual.expira - Date.now()) / 1000)) : 0,
        sessoes: [...sessoes.values()].filter((s) => s.expira > Date.now()).length });
    }
    if (rota === '/api/celular/novo-codigo' && req.method === 'POST') {
      if (!local) return json(res, 403, { erro: 'só no PC dá para gerar código novo' });
      if (!MODO_CELULAR) return json(res, 400, { erro: 'modo celular desligado: abra com --celular' });
      const c = gerarCodigo();
      return json(res, 200, { ok: true, codigo: c.codigo, codigoExpiraEmSeg: VALIDADE_CODIGO_MS / 1000 });
    }
    if (rota === '/api/celular/revogar' && req.method === 'POST') {
      if (!local) return json(res, 403, { erro: 'só no PC dá para desconectar celulares' });
      const n = sessoes.size; sessoes.clear();
      console.log('Sessões de celular revogadas no PC: ' + n + '.');
      return json(res, 200, { ok: true, revogadas: n });
    }
    if (rota === '/api/celular/sair' && req.method === 'POST') {
      if (hashSessao) sessoes.delete(hashSessao);
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8',
        'x-content-type-options': 'nosniff', 'cache-control': 'no-store',
        'set-cookie': cookieApagar });
      return res.end(JSON.stringify({ ok: true }));
    }
    if (rota === '/api/legenda/previa' && req.method === 'POST') {
      const corpo = await corpoJson(req);
      try {
        const blocos = textoParaLegenda(String(corpo.texto || ''), Number(corpo.duracao));
        return json(res, 200, { ok: true, blocos });
      } catch (e) { return json(res, 400, { erro: e.message }); }
    }
    /* --- músicas: geradas pelo programa + biblioteca do usuário (sons/musicas) --- */
    if (rota === '/api/musicas' && req.method === 'GET') {
      return json(res, 200, { geradas: MUSICAS_GERADAS,
        suas: musicasDoUsuario().map((s) => ({ id: s.id, nome: s.nome,
          duracao: s.duracao ?? null, licenca: s.licenca || '', origem: s.origem || '' })) });
    }
    if (rota === '/api/musicas/enviar' && req.method === 'PUT') {
      const nomeOriginal = String(url.searchParams.get('nome') || 'musica.mp3').slice(0, 120);
      const licenca = String(url.searchParams.get('licenca') || '').slice(0, 200) || undefined;
      const ext = path.extname(nomeOriginal).toLowerCase();
      if (!EXT_AUDIO.includes(ext))
        return json(res, 400, { erro: 'formato de música não aceito: envie MP3, WAV, M4A, OGG, FLAC ou AAC' });
      const tmp = path.join(PROJETOS, '.envio-musica-' + crypto.randomBytes(6).toString('hex') + ext);
      try {
        const bytes = await gravarUpload(req, tmp, LIMITE_MUSICA);
        if (!bytes) return json(res, 400, { erro: 'arquivo vazio: escolha a música' });
        const item = await importarSom(tmp, { nomeOriginal, tipo: 'musica', licenca });
        return json(res, 200, { ok: true, musica: { id: item.id, nome: item.nome, duracao: item.duracao } });
      } catch (e) { return json(res, e.status || 400, { erro: e.message }); }
      finally { fs.rmSync(tmp, { force: true }); }
    }
    let mPrevia;
    if ((mPrevia = rota.match(/^\/api\/musicas\/previa\/([a-z0-9-]+)$/)) && req.method === 'GET') {
      const id = mPrevia[1];
      let arq, tipo;
      if (MUSICAS[id]) {
        // prévia de 14 s da receita gerada, em cache (semente fixa: é só para ouvir o estilo)
        const dir = path.join(PROJETOS, '.previas-musica'); fs.mkdirSync(dir, { recursive: true });
        arq = path.join(dir, id + '.wav'); tipo = 'audio/wav';
        if (!fs.existsSync(arq)) {
          await new Promise((ok, falha) => {
            const proc = spawn(process.execPath,
              ['motor/musica.mjs', '--tocar', id, '--dur', '14', '--semente', '1', '--saida', arq],
              { cwd: RAIZ, windowsHide: true });
            proc.on('error', falha);
            proc.on('close', (c) => c === 0 ? ok() : falha(new Error('não consegui gerar a prévia dessa música')));
          });
        }
      } else {
        const minha = musicasDoUsuario().find((s) => s.id === id);
        if (!minha) return json(res, 404, { erro: 'música não encontrada na biblioteca' });
        arq = caminhoSom(minha);
        tipo = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.oga': 'audio/ogg',
          '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.opus': 'audio/opus',
          '.webm': 'audio/webm' }[path.extname(arq).toLowerCase()] || 'application/octet-stream';
      }
      const tam = fs.statSync(arq).size;
      const faixa = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
      if (faixa) { // o player do navegador pede trechos para avançar/voltar
        const ini = faixa[1] ? +faixa[1] : 0;
        const fim = faixa[2] ? Math.min(+faixa[2], tam - 1) : tam - 1;
        if (ini > fim) { res.writeHead(416, { 'content-range': `bytes */${tam}` }); return res.end(); }
        res.writeHead(206, { 'content-type': tipo, 'accept-ranges': 'bytes',
          'content-range': `bytes ${ini}-${fim}/${tam}`, 'content-length': fim - ini + 1,
          'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
        return fs.createReadStream(arq, { start: ini, end: fim }).pipe(res);
      }
      res.writeHead(200, { 'content-type': tipo, 'accept-ranges': 'bytes', 'content-length': tam,
        'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
      return fs.createReadStream(arq).pipe(res);
    }
    if (rota === '/api/projetos' && req.method === 'GET') {
      const lista = fs.readdirSync(PROJETOS, { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name.startsWith('video-')).map((d) => {
          const p = path.join(PROJETOS, d.name), id = d.name.slice(6);
          const slides = (() => { try { return fs.readdirSync(path.join(p, 'carrossel')).filter((f) => /^slide-\d{2}\.png$/.test(f)).sort(); } catch { return []; } })();
          return { id, temVideo: fs.existsSync(path.join(p, 'original.mp4')),
            pronto: fs.existsSync(path.join(p, 'video_editado.mp4')),
            temSrt: fs.existsSync(path.join(p, 'legenda.srt')),
            temThumb: fs.existsSync(path.join(p, 'thumb.jpg')),
            slides, trabalho: trabalhos.get(id) || null, trabalhoCarrossel: trabalhos.get(id + '-carrossel') || null };
        }).sort((a, b) => a.id.localeCompare(b.id));
      return json(res, 200, lista);
    }
    let m;
    if ((m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/(video|srt)$/)) && req.method === 'PUT') {
      const id = idSeguro(m[1]), pasta = pastaDe(id); fs.mkdirSync(pasta, { recursive: true });
      if (m[2] === 'video') {
        const destino = path.join(pasta, 'original.mp4');
        const bytes = await gravarUpload(req, destino, LIMITE_VIDEO);
        if (!bytes) { fs.rmSync(destino, { force: true }); return json(res, 400, { erro: 'arquivo vazio: escolha um vídeo' }); }
        const sonda = sondarVideo(destino);
        if (!sonda.ok) {
          fs.rmSync(destino, { force: true });
          return json(res, 400, { erro: 'esse arquivo não é um vídeo que o ffmpeg consiga ler (tente MP4, MOV ou WebM)' });
        }
        return json(res, 200, { ok: true, id, bytes, duracao: Math.round(sonda.duracao) });
      }
      const destino = path.join(pasta, 'legenda.srt');
      const anterior = fs.existsSync(destino) ? fs.readFileSync(destino) : null;
      const bytes = await gravarUpload(req, destino, LIMITE_SRT);
      try {
        await rodar(['motor/srt.mjs', '--pasta', 'video-' + id, '--srt', 'legenda.srt'], () => {});
      } catch (e) {
        // .srt inválido não apaga a legenda boa que já estava lá
        if (anterior) fs.writeFileSync(destino, anterior); else fs.rmSync(destino, { force: true });
        return json(res, 400, { erro: 'legenda .srt inválida: ' + e.message.replace(/^o motor saiu com código \d+.*$/, 'nenhuma fala com tempo encontrada no arquivo') });
      }
      return json(res, 200, { ok: true, id, bytes });
    }
    if ((m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/editar$/)) && req.method === 'POST') {
      const id = idSeguro(m[1]), pasta = pastaDe(id);
      const op = await corpoJson(req);
      if (!fs.existsSync(path.join(pasta, 'original.mp4')))
        return json(res, 400, { erro: 'envie o vídeo original antes de editar' });
      if (op.musica !== undefined && !musicaValida(String(op.musica)))
        return json(res, 400, { erro: 'música desconhecida: ' + op.musica + ' (escolha uma gerada ou envie a sua em Música de fundo)' });
      const musicaOp = {
        volumePct: limitar(op.musicaVolumePct, 100, 0, 200),
        fadeIn: limitar(op.musicaFadeIn, 0.3, 0, 10),
        fadeOut: limitar(op.musicaFadeOut, 1.5, 0, 10),
        inicio: limitar(op.musicaInicio, 0, 0, 3600),
        repetir: op.musicaRepetir !== false,
        abaixarNaFala: op.musicaAbaixarNaFala !== false,
      };
      const FILTROS_OK = ['', 'vivo', 'quente', 'frio', 'pb', 'suave'];
      if (op.filtro !== undefined && !FILTROS_OK.includes(String(op.filtro)))
        return json(res, 400, { erro: 'filtro de cor desconhecido: ' + op.filtro });
      // legenda escrita/colada na tela (sem .srt): distribui os tempos pela
      // duração real do vídeo e grava legenda.srt + palavras.json
      const temTextoLegenda = String(op.legendaTexto || '').trim().length > 0;
      const temBlocosLegenda = Array.isArray(op.legendaBlocos) && op.legendaBlocos.length > 0;
      let legendaEscrita = null;
      if (temTextoLegenda || temBlocosLegenda) {
        const sonda = sondarVideo(path.join(pasta, 'original.mp4'));
        if (!sonda.ok || !sonda.duracao)
          return json(res, 400, { erro: 'não consegui saber a duração do vídeo para distribuir a legenda escrita' });
        try {
          const blocos = temBlocosLegenda
            ? validarBlocos(op.legendaBlocos, sonda.duracao)
            : textoParaLegenda(String(op.legendaTexto), sonda.duracao);
          legendaEscrita = gravarLegenda(pasta, blocos);
        } catch (e) { return json(res, 400, { erro: e.message }); }
      }
      // editor de linha do tempo: carimbos editados na tela (tempo|texto|cor por linha)
      const CORES_OK = ['verde', 'vermelho', 'branco', 'ouro'];
      const carimbos = String(op.carimbos || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
        const [t, txt, cor] = l.split('|').map((x) => (x || '').trim());
        const tempo = Math.max(0, +String(t).replace(',', '.') || 0);
        return { t: tempo, ate: tempo + 1.7, txt: (txt || '').toUpperCase().slice(0, 60),
          cor: CORES_OK.includes(String(cor || '').toLowerCase()) ? String(cor).toLowerCase() : 'verde', som: 'ding', zoom: 0.1 };
      }).filter((c) => c.txt);
      const encaixe = op.encaixe === 'fundo-borrado' ? 'fundo-borrado' : 'cortar';
      if (op.semLegenda && !legendaEscrita) { // confirmou na tela: não reaproveita legenda anterior
        fs.rmSync(path.join(pasta, 'palavras.json'), { force: true });
        fs.rmSync(path.join(pasta, 'legenda.srt'), { force: true });
      }
      enfileirar(id, async (log) => {
        if (legendaEscrita) log(`Legenda escrita na tela: ${legendaEscrita.blocos} blocos, ${legendaEscrita.palavras} palavras (tempos distribuídos pela duração).\n`);
        else if (op.semLegenda) log('Sem legenda: o vídeo sai SEM legenda na tela.\n');
        await rodar(['motor/montar.mjs', '--pasta', 'video-' + id,
          ...(op.musica ? ['--musica', String(op.musica)] : ['--sem-musica']),
          ...(op.horizontal ? ['--horizontal'] : ['--vertical']),
          '--encaixe', encaixe, '--refazer'], log);
        {
          const arq = path.join(pasta, 'edicao.json');
          const ed = JSON.parse(fs.readFileSync(arq, 'utf8'));
          if (carimbos.length) ed.carimbos = carimbos;
          const tituloDestaque = String(op.tituloDestaque || '').trim().slice(0, 60);
          if (tituloDestaque) {
            ed.carimbos = [{ t: 0.3, ate: 2.8, txt: tituloDestaque.toUpperCase(),
              cor: 'ouro', som: 'ding', zoom: 0.12 },
              ...(Array.isArray(ed.carimbos) ? ed.carimbos : [])];
          }
          if (op.filtro) ed.filtro = String(op.filtro); else delete ed.filtro;
          if (op.musica) {
            // volume da tela (%) sobre o nível padrão do motor; ducking usa o "narrando"
            ed.musicaVolume = { normal: +(0.32 * musicaOp.volumePct / 100).toFixed(4),
              narrando: +(0.11 * musicaOp.volumePct / 100).toFixed(4) };
            ed.musicaFadeIn = musicaOp.fadeIn; ed.musicaFadeOut = musicaOp.fadeOut;
            ed.musicaInicio = musicaOp.inicio; ed.musicaRepetir = musicaOp.repetir;
            ed.musicaAbaixarNaFala = musicaOp.abaixarNaFala;
          }
          fs.writeFileSync(arq, JSON.stringify(ed, null, 1));
        }
        await rodar(['motor/editar.mjs', '--pasta', 'video-' + id], log);
        await rodar(['motor/thumbnail.mjs', '--pasta', 'video-' + id, '--texto', String(op.titulo || id).slice(0, 80)], log)
          .catch((e) => log('\nAviso: thumbnail não saiu (' + e.message + '), o vídeo está pronto.'));
      });
      return json(res, 202, { ok: true, id, estado: 'na fila' });
    }
    if ((m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/carrossel$/)) && req.method === 'POST') {
      const id = idSeguro(m[1]);
      const op = await corpoJson(req);
      const titulo = String(op.titulo || '').trim(), slides = String(op.slides || '').trim();
      if (!titulo) return json(res, 400, { erro: 'dê um título (capa) para o carrossel' });
      if (!slides) return json(res, 400, { erro: 'escreva pelo menos um slide, separados por |' });
      fs.mkdirSync(pastaDe(id), { recursive: true });
      enfileirar(id + '-carrossel', (log) => rodar(['motor/carrossel.mjs', '--pasta', 'video-' + id,
        '--titulo', titulo.slice(0, 120), '--slides', slides.slice(0, 2000)], log));
      return json(res, 202, { ok: true, id });
    }
    if ((m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/arquivo\/(.+)$/)) && req.method === 'GET') {
      const rel = decodeURIComponent(m[2]);
      if (!BAIXAVEIS.test(rel)) return json(res, 404, { erro: 'arquivo não disponível para baixar' });
      const arq = path.join(pastaDe(m[1]), rel);
      if (!fs.existsSync(arq)) return json(res, 404, { erro: 'não achei esse arquivo (ele já foi gerado?)' });
      const tipos = { '.mp4': 'video/mp4', '.srt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
      res.writeHead(200, { 'content-type': tipos[path.extname(arq)] || 'application/octet-stream',
        'content-length': fs.statSync(arq).size, 'x-content-type-options': 'nosniff',
        'content-disposition': `attachment; filename="${path.basename(arq)}"` });
      return fs.createReadStream(arq).pipe(res);
    }
    return json(res, 404, { erro: 'rota não existe' });
  } catch (e) { return json(res, e.status || 500, { erro: e.message }); }
});
const abrirNavegador = () => {
  if (process.env.VOLKXITI_SEM_NAVEGADOR) return;
  const url = `http://localhost:${PORTA}`;
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const p = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
  p.on('error', () => console.log(`Abra no navegador: ${url}`));
  p.unref();
};
const comoAbrirOutraPorta = process.platform === 'win32'
  ? 'set PORTA=4611 e abra de novo pelo abrir-volkXiTi.bat'
  : 'PORTA=4611 ./abrir-volkXiTi.sh';
servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    // já tem um volkXiTi aberto? então só abre o navegador nele
    http.get({ host: '127.0.0.1', port: PORTA, path: '/api/info', timeout: 1500 }, (r) => {
      let dados = ''; r.on('data', (c) => { dados += c; });
      r.on('end', () => {
        if (dados.includes('"volkXiTi"')) {
          let info = {};
          try { info = JSON.parse(dados); } catch { /* segue com o básico */ }
          if (MODO_CELULAR && !info.modoCelular) {
            console.error(`O volkXiTi já está aberto em http://localhost:${PORTA}, mas SEM o modo celular.`);
            console.error('Feche aquela janela com Ctrl+C e abra de novo com --celular (ou pelo lançador celular).');
            process.exit(1);
          }
          console.log(`O volkXiTi já está aberto em http://localhost:${PORTA} — abrindo no navegador.`);
          if (info.modoCelular) {
            http.get({ host: '127.0.0.1', port: PORTA, path: '/api/celular', timeout: 1500 }, (r2) => {
              let d2 = ''; r2.on('data', (c) => { d2 += c; });
              r2.on('end', () => {
                try {
                  const cel = JSON.parse(d2);
                  for (const e of cel.enderecos || []) console.log(`  Celular (${e.tipo}): ${e.url}`);
                  if (cel.codigo) console.log(`  Código de pareamento: ${cel.codigo} (válido por ${Math.ceil(cel.codigoExpiraEmSeg / 60)} min)`);
                  else console.log('  Sem código válido agora: gere um novo na tela do PC, em "Usar pelo celular".');
                } catch { /* o navegador já abriu; a tela do PC mostra o código */ }
                abrirNavegador(); process.exit(0);
              });
            }).on('error', () => { abrirNavegador(); process.exit(0); });
            return;
          }
          abrirNavegador(); process.exit(0);
        }
        console.error(`A porta ${PORTA} já está em uso por outro programa. Feche esse programa ou abra com outra porta:  ${comoAbrirOutraPorta}`);
        process.exit(1);
      });
    }).on('error', () => {
      console.error(`A porta ${PORTA} já está em uso por outro programa. Feche esse programa ou abra com outra porta:  ${comoAbrirOutraPorta}`);
      process.exit(1);
    });
    return;
  }
  console.error('Não consegui abrir a interface: ' + e.message);
  process.exit(1);
});
for (const sinal of ['SIGINT', 'SIGTERM']) process.on(sinal, () => {
  if (filhoAtual) { console.log('\nParando a renderização atual e desligando…'); filhoAtual.kill('SIGTERM'); }
  servidor.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
});
servidor.listen(PORTA, MODO_CELULAR ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`volkXiTi ${VERSAO} rodando em http://localhost:${PORTA}  (Ctrl+C para desligar)`);
  if (MODO_CELULAR) {
    console.log('');
    console.log('Modo celular LIGADO — o telefone controla, este PC renderiza.');
    if (!ENDERECOS.length)
      console.log('  Não achei endereço de rede local. Confira o Wi-Fi/cabo e abra de novo.');
    for (const e of ENDERECOS) console.log(`  No celular (${e.tipo}): http://${e.ip}:${PORTA}`);
    console.log('  Um toque: aponte a câmera do celular para o QR code na tela do PC');
    console.log('  (painel "Usar pelo celular"), ou abra o link de pareamento:');
    for (const e of ENDERECOS)
      console.log(`    http://${e.ip}:${PORTA}/parear?c=${codigoAtual.link}`);
    console.log(`  Alternativa: código de pareamento ${codigoAtual.codigo}  (uso único, válido por 10 minutos)`);
    console.log('  Depois de parear, o celular fica conectado por 30 dias,');
    console.log('  até você clicar em "Desconectar celulares" na tela do PC.');
    console.log('  Segurança: use só na sua rede ou pelo Tailscale. NUNCA abra esta porta');
    console.log('  no roteador para a internet.');
    console.log('');
  }
  abrirNavegador();
});
