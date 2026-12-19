// volkXiTi — montagem automática local por regras (substitui o "Editar agora" com Claude)
// Uso: node motor/montar.mjs --pasta video-NOME [--musica suave|--sem-musica] [--horizontal|--vertical] [--refazer]
// Lê palavras.json (do .srt importado ou do Whisper opcional) e gera/atualiza edicao.json:
//  - textos que pulam nas palavras marcadas com *asterisco* na transcrição, ou
//  - se não houver marcação, nos números e palavras de impacto (grátis, novo, atenção...),
//    no máximo 1 a cada 4 s; zoom de impacto junto; som ding/whoosh alternado.
// Depois é só rodar: node motor/editar.mjs --pasta video-NOME
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolverPasta } from './dependencias.mjs';

const IMPACTO = /^(grátis|gratis|novo|nova|atenção|atencao|importante|erro|bug|passou|pronto|agora|nunca|sempre|melhor|primeiro|segredo|dica|rápido|rapido|fácil|facil)$/i;

export function montarEdicao(palavras, op = {}) {
  const carimbos = [];
  let ultimo = -10;
  palavras.forEach((p, i) => {
    const marcada = /^\*.+\*$/.test(p.w);
    const limpa = p.w.replace(/[*.,!?]/g, '');
    const impacto = IMPACTO.test(limpa) || /^\d+([.,]\d+)?%?$/.test(limpa);
    if ((marcada || impacto) && p.t0 - ultimo >= 4) {
      ultimo = p.t0;
      carimbos.push({
        t: +p.t0.toFixed(2), ate: +(p.t0 + 1.7).toFixed(2),
        txt: limpa.toUpperCase(), cor: carimbos.length % 3 === 2 ? 'ouro' : 'verde',
        som: carimbos.length % 2 ? 'whoosh' : 'ding', zoom: 0.1,
      });
    }
    void i;
  });
  return {
    video: op.video || 'original.mp4', saida: 'video_editado.mp4',
    orientacao: op.horizontal ? 'horizontal' : 'vertical',
    encaixe: op.encaixe === 'fundo-borrado' ? 'fundo-borrado' : 'cortar',
    musica: op.musica || false,
    preset: 'veryfast', crf: 20, threads: 3,
    carimbos,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : null; };
  const pasta = resolverPasta(arg('pasta') || '.');
  const arqPal = path.join(pasta, 'palavras.json');
  const palavras = fs.existsSync(arqPal) ? JSON.parse(fs.readFileSync(arqPal, 'utf8')).palavras || [] : [];
  const arqEd = path.join(pasta, 'edicao.json');
  const atual = fs.existsSync(arqEd) ? JSON.parse(fs.readFileSync(arqEd, 'utf8')) : {};
  // --sem-musica/--vertical são explícitos (a interface sempre manda um dos dois);
  // sem nenhuma das flags, preserva o que já estava no edicao.json
  const musica = process.argv.includes('--sem-musica') ? null : (arg('musica') || atual.musica || null);
  const horizontal = process.argv.includes('--vertical') ? false
    : process.argv.includes('--horizontal') ? true : atual.orientacao === 'horizontal';
  const encaixe = arg('encaixe') || atual.encaixe || 'cortar';
  const nova = montarEdicao(palavras, { video: atual.video, musica, horizontal, encaixe });
  // não apaga carimbos que o usuário já ajustou à mão
  if (Array.isArray(atual.carimbos) && atual.carimbos.length && !process.argv.includes('--refazer')) nova.carimbos = atual.carimbos;
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(arqEd, JSON.stringify({ ...atual, ...nova }, null, 1));
  console.log(`edicao.json pronto: ${nova.carimbos.length} textos que pulam, ${palavras.length} palavras de legenda.`);
  if (!palavras.length) console.log('AVISO: nenhuma legenda importada — o vídeo sai SEM legenda. Importe um arquivo .srt na interface (ou rode motor/srt.mjs) antes de editar.');
  console.log('Agora: node motor/editar.mjs --pasta ' + path.basename(pasta));
}
