// volkXiTi — interface local leve (Node puro, zero dependências)
// Uso: node interface/servidor.mjs  → http://localhost:4610
// Fila sequencial: 1 renderização por vez (máquina com ~7,6 GiB de RAM).
// Segurança: só escuta em 127.0.0.1, confere Host/Origin (anti DNS-rebinding/CSRF),
// upload gravado em fluxo no disco (nunca inteiro na RAM) e com limite de tamanho.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const VERSAO = '0.3.1';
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

A interface escuta só em http://localhost:4610 (Ctrl+C desliga).
Requer Node 20+ e ffmpeg do sistema. Sem conta, sem IA paga, offline.`);
  process.exit(0);
}

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROJETOS = path.join(RAIZ, 'projetos');
const PORTA = Number(process.env.PORTA || 4610);
const LIMITE_VIDEO = Number(process.env.VOLKXITI_LIMITE_VIDEO_MB || 2048) * 1024 * 1024;
const LIMITE_SRT = 5 * 1024 * 1024;
const LIMITE_JSON = 64 * 1024;
if (!Number.isInteger(PORTA) || PORTA < 1 || PORTA > 65535) {
  console.error(`PORTA inválida: "${process.env.PORTA}". Use um número entre 1 e 65535 (padrão 4610).`);
  process.exit(1);
}
fs.mkdirSync(PROJETOS, { recursive: true });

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
const MUSICAS_OK = ['', 'suave', 'alegre', 'lofi', 'epica', 'divertida', 'relax'];
const BAIXAVEIS = /^(video_editado\.mp4|legenda\.srt|thumb\.jpg|capa\.jpg|carrossel\/(slide-\d{2}\.png|legenda\.txt))$/;

const servidor = http.createServer(async (req, res) => {
  // só aceita pedidos para localhost (bloqueia DNS rebinding e site externo chamando a API)
  const host = String(req.headers.host || '').toLowerCase();
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return json(res, 403, { erro: 'host não permitido' });
  const origem = req.headers.origin;
  if (origem && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem)) return json(res, 403, { erro: 'origem não permitida' });
  const url = new URL(req.url, 'http://localhost');
  const rota = url.pathname;
  try {
    if (rota === '/' || rota === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' data:" });
      return res.end(fs.readFileSync(path.join(RAIZ, 'interface', 'publico', 'index.html')));
    }
    if (rota === '/api/info') return json(res, 200, { nome: 'volkXiTi', versao: VERSAO, porta: PORTA });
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
      if (op.musica !== undefined && !MUSICAS_OK.includes(String(op.musica)))
        return json(res, 400, { erro: 'música desconhecida: ' + op.musica });
      // editor de linha do tempo: carimbos editados na tela (tempo|texto|cor por linha)
      const CORES_OK = ['verde', 'vermelho', 'branco', 'ouro'];
      const carimbos = String(op.carimbos || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
        const [t, txt, cor] = l.split('|').map((x) => (x || '').trim());
        const tempo = Math.max(0, +String(t).replace(',', '.') || 0);
        return { t: tempo, ate: tempo + 1.7, txt: (txt || '').toUpperCase().slice(0, 60),
          cor: CORES_OK.includes(String(cor || '').toLowerCase()) ? String(cor).toLowerCase() : 'verde', som: 'ding', zoom: 0.1 };
      }).filter((c) => c.txt);
      enfileirar(id, async (log) => {
        await rodar(['motor/montar.mjs', '--pasta', 'video-' + id,
          ...(op.musica ? ['--musica', String(op.musica)] : ['--sem-musica']),
          ...(op.horizontal ? ['--horizontal'] : ['--vertical']), '--refazer'], log);
        if (carimbos.length) {
          const arq = path.join(pasta, 'edicao.json');
          const ed = JSON.parse(fs.readFileSync(arq, 'utf8')); ed.carimbos = carimbos;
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
          console.log(`O volkXiTi já está aberto em http://localhost:${PORTA} — abrindo no navegador.`);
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
servidor.listen(PORTA, '127.0.0.1', () => {
  console.log(`volkXiTi rodando em http://localhost:${PORTA}  (Ctrl+C para desligar)`);
  abrirNavegador();
});
