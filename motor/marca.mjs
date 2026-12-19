// =====================================================================================
// VolktraEditor — MINHA MARCA (Brand Kit): cores, fontes, logo, vinhetas, legenda, chamada, @ e hashtags do cliente,
// salvos uma vez e usados em todo vídeo, corte, vídeo animado, carrossel e thumbnail.
// Pasta: projetos\marcas\<id>\  (marca.json + logo.png + intro.mp4 / outro.mp4). Várias marcas (agência); uma é a padrão.
// marca.json:
//   nome, padrao (true = vem marcada nos formulários)
//   cores { primaria, secundaria, texto, fundo }      → paleta do vídeo animado e do carrossel (acento, acento2, texto, fundo)
//   fontes { titulo, texto }                           → arquivos de fontes\ (animado, carrossel, thumbnail)
//   legenda { fonte, tema, cor, destaque, contorno }   → padrão da legenda (quando o pedido veio com a legenda padrão)
//   logo "logo.png" + logoPos sup-dir|sup-esq|inf-dir|inf-esq, logoTam (% da largura, 8–30), logoOpac (0,3–1), marcaDagua (true/false)
//   intro "intro.mp4", outro "outro.mp4", vinhetasNosCortes (padrão false: vinheta no começo de Short derruba a retenção)
//   chamadaFinal, perfil (@), hashtags [..]
// No edicao.json: "marca": "<id>". Os motores chamam aplicarMarca(CFG) (cores/fontes/@) e o editar.mjs põe a logo e as vinhetas.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PASTA_MARCAS = path.join(RAIZ, 'projetos', 'marcas');
export const POSICOES = ['sup-dir', 'sup-esq', 'inf-dir', 'inf-esq'];
const slug = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const cor = (c, padrao) => (/^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c).toUpperCase() : padrao);
const pastaDe = (id) => path.join(PASTA_MARCAS, slug(id));

/** marca com os campos conferidos e os caminhos absolutos dos arquivos (logo/intro/outro só se existirem) */
export function lerMarca(id) {
  if (!id) return null;
  const dir = pastaDe(id);
  let m; try { m = JSON.parse(fs.readFileSync(path.join(dir, 'marca.json'), 'utf8')); } catch { return null; }
  const arq = (n) => (n && fs.existsSync(path.join(dir, path.basename(n))) ? path.join(dir, path.basename(n)) : null);
  return {
    id: slug(id), nome: m.nome || id, padrao: !!m.padrao,
    cores: { primaria: cor(m.cores?.primaria, '#22F23C'), secundaria: cor(m.cores?.secundaria, '#FFE500'), texto: cor(m.cores?.texto, '#FFFFFF'), fundo: cor(m.cores?.fundo, '#050605') },
    fontes: { titulo: m.fontes?.titulo || null, texto: m.fontes?.texto || null },
    legenda: m.legenda || null,
    logo: arq(m.logo), logoPos: POSICOES.includes(m.logoPos) ? m.logoPos : 'sup-dir',
    logoTam: Math.min(30, Math.max(8, +m.logoTam || 14)), logoOpac: Math.min(1, Math.max(0.3, +m.logoOpac || 0.9)), marcaDagua: m.marcaDagua !== false,
    intro: arq(m.intro), outro: arq(m.outro), vinhetasNosCortes: !!m.vinhetasNosCortes,
    chamadaFinal: String(m.chamadaFinal || ''), perfil: String(m.perfil || '').trim(), hashtags: Array.isArray(m.hashtags) ? m.hashtags : [],
    arquivos: { logo: m.logo || null, intro: m.intro || null, outro: m.outro || null },
  };
}
export function listarMarcas() {
  if (!fs.existsSync(PASTA_MARCAS)) return [];
  return fs.readdirSync(PASTA_MARCAS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => lerMarca(d.name)).filter(Boolean)
    .sort((a, b) => (b.padrao - a.padrao) || a.nome.localeCompare(b.nome));
}
export const marcaPadrao = () => listarMarcas().find((m) => m.padrao) || null;

/** grava (cria ou atualiza). Só os campos conhecidos; arquivos são gravados à parte (salvarArquivo) */
export function salvarMarca(dados) {
  const id = slug(dados.id || dados.nome);
  if (!id) throw new Error('Dê um nome para a marca.');
  const dir = pastaDe(id);
  fs.mkdirSync(dir, { recursive: true });
  const antes = lerMarca(id);
  const m = {
    nome: String(dados.nome || id).slice(0, 60), padrao: !!dados.padrao,
    cores: { primaria: cor(dados.cores?.primaria, '#22F23C'), secundaria: cor(dados.cores?.secundaria, '#FFE500'), texto: cor(dados.cores?.texto, '#FFFFFF'), fundo: cor(dados.cores?.fundo, '#050605') },
    fontes: { titulo: dados.fontes?.titulo ? path.basename(dados.fontes.titulo) : null, texto: dados.fontes?.texto ? path.basename(dados.fontes.texto) : null },
    legenda: dados.legenda && typeof dados.legenda === 'object' ? dados.legenda : null,
    logo: antes?.arquivos.logo || null, logoPos: POSICOES.includes(dados.logoPos) ? dados.logoPos : 'sup-dir',
    logoTam: Math.min(30, Math.max(8, +dados.logoTam || 14)), logoOpac: Math.min(1, Math.max(0.3, +dados.logoOpac || 0.9)), marcaDagua: dados.marcaDagua !== false,
    intro: antes?.arquivos.intro || null, outro: antes?.arquivos.outro || null, vinhetasNosCortes: !!dados.vinhetasNosCortes,
    chamadaFinal: String(dados.chamadaFinal || '').slice(0, 60), perfil: String(dados.perfil || '').trim().slice(0, 40),
    hashtags: (Array.isArray(dados.hashtags) ? dados.hashtags : String(dados.hashtags || '').split(/[\s,]+/)).map((h) => String(h).replace(/^#/, '').trim()).filter(Boolean).slice(0, 15),
  };
  // só uma marca é a padrão
  if (m.padrao) for (const o of listarMarcas()) if (o.id !== id && o.padrao) { const f = path.join(pastaDe(o.id), 'marca.json'); const j = JSON.parse(fs.readFileSync(f, 'utf8')); j.padrao = false; fs.writeFileSync(f, JSON.stringify(j, null, 1)); }
  fs.writeFileSync(path.join(dir, 'marca.json'), JSON.stringify(m, null, 1));
  return lerMarca(id);
}
/** grava logo / intro / outro (papel) a partir de um arquivo temporário; null = tira */
export function salvarArquivo(id, papel, origem, ext) {
  if (!['logo', 'intro', 'outro'].includes(papel)) throw new Error('Arquivo inválido.');
  const dir = pastaDe(id), f = path.join(dir, 'marca.json');
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (j[papel]) fs.rmSync(path.join(dir, path.basename(j[papel])), { force: true });
  if (origem) {
    const nome = papel + ext, destino = path.join(dir, nome);
    // rename não atravessa discos (temporário no C:, programa no E:): copia e apaga
    try { fs.renameSync(origem, destino); } catch { fs.copyFileSync(origem, destino); fs.rmSync(origem, { force: true }); }
    j[papel] = nome;
  } else j[papel] = null;
  fs.writeFileSync(f, JSON.stringify(j, null, 1));
  return lerMarca(id);
}
export function apagarMarca(id) { fs.rmSync(pastaDe(id), { recursive: true, force: true }); return true; }

/**
 * aplica a marca do edicao.json ("marca": "<id>") num CFG: cores e fontes viram padrão (o que o CFG já tiver vence),
 * @ do perfil. Devolve a marca (ou null).
 */
export function aplicarMarca(CFG) {
  const m = lerMarca(CFG?.marca);
  if (!m) return null;
  CFG.cores = { acento: m.cores.primaria, acento2: m.cores.secundaria, texto: m.cores.texto, fundo: [m.cores.fundo, m.cores.fundo], ...(CFG.cores || {}) };
  if (!CFG.fonteTitulo && m.fontes.titulo) CFG.fonteTitulo = m.fontes.titulo;
  if (!CFG.fonteTexto && m.fontes.texto) CFG.fonteTexto = m.fontes.texto;
  if (!CFG.perfil && m.perfil) CFG.perfil = m.perfil;
  return m;
}

/** filtro do ffmpeg para a logo (marca d'água) sobre um vídeo W x H. entrada = índice da imagem no ffmpeg */
export function filtroLogo(m, W, H, entrada, de = 'vb', para = 'v') {
  const larg = Math.round(W * m.logoTam / 100 / 2) * 2;
  const mx = Math.round(W * 0.045), vertical = H > W;
  // longe das áreas que o app cobre: em pé, em cima ~9% (abaixo do "Reels"/câmera) e embaixo ~21% (acima da legenda/botões)
  const y = m.logoPos.startsWith('sup') ? Math.round(H * (vertical ? 0.09 : 0.05)) : `H-h-${Math.round(H * (vertical ? 0.21 : 0.06))}`;
  const x = m.logoPos.endsWith('dir') ? `W-w-${mx}` : String(mx);
  return `[${entrada}:v]scale=${larg}:-1:flags=lanczos,format=rgba,colorchannelmixer=aa=${m.logoOpac}[logo];[${de}][logo]overlay=x=${x}:y=${y}:eof_action=repeat[${para}]`;
}
