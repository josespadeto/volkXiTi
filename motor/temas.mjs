// =====================================================================================
// VolktraEditor — TEMAS DA LEGENDA (servem para todos os vídeos)
// Usado pelo editar.mjs (vídeo) e pela interface (prévia), para os dois ficarem iguais.
//
// No edicao.json (ou pedido.json), dentro de "legenda":
//   tema        nome de um tema abaixo (padrão "classico" = branco + palavra falada em amarelo, aprovado em 08/11/2026)
//   estilo      como a palavra falada aparece:
//                 "cor"     muda a cor da palavra falada (padrão)
//                 "caixa"   a palavra falada ganha uma caixa colorida atrás
//                 "revelar" as palavras vão aparecendo conforme são faladas (karaokê)
//                 "simples" sem destaque (todas da mesma cor)
//   cor         cor do texto (ex.: "#FFFFFF")
//   destaque    cor da palavra falada ("caixa": cor da caixa)
//   contorno    cor do contorno das letras
//   caixaTexto  cor da letra da palavra dentro da caixa (só no estilo "caixa")
//   maiusculas  true (padrão) = TUDO EM MAIÚSCULAS · false = como foi falado
// Qualquer campo escrito no edicao.json passa por cima do que o tema define.
// =====================================================================================
import { carregarPremium } from './premium.mjs';

export const TEMAS = {
  classico:        { nome: 'Clássico',         estilo: 'cor',     cor: '#FFFFFF', destaque: '#FFE500', contorno: '#000000' },
};
// os outros temas prontos vêm do KIT PREMIUM (premium\temas.mjs); na tela, o usuário também escolhe as cores à mão
const KIT = await carregarPremium('temas.mjs');
if (KIT) for (const [id, t] of Object.entries(KIT.TEMAS || {})) if (!TEMAS[id]) TEMAS[id] = t;
export const TEMA_PADRAO = 'classico';
export const ESTILOS = ['cor', 'caixa', 'revelar', 'simples'];
// jeitos extras do Kit Premium (premium\legenda.mjs): gigante, emoji, colorida, tremer
const KIT_LEG = await carregarPremium('legenda.mjs');
if (KIT_LEG) ESTILOS.push(...Object.keys(KIT_LEG.ESTILOS_LEGENDA || {}));

const corValida = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c.trim());

// junta tema + ajustes do vídeo → { tema, estilo, cor, destaque, contorno, caixaTexto, maiusculas }
export function resolverTema(leg = {}) {
  const nomeTema = TEMAS[leg?.tema] ? leg.tema : TEMA_PADRAO;
  const t = TEMAS[nomeTema];
  const pega = (k, d) => (corValida(leg?.[k]) ? leg[k].trim().toUpperCase() : d);
  const destaque = pega('destaque', t.destaque);
  return {
    tema: nomeTema,
    estilo: ESTILOS.includes(leg?.estilo) ? leg.estilo : t.estilo,
    cor: pega('cor', t.cor),
    destaque,
    contorno: pega('contorno', t.contorno),
    caixaTexto: pega('caixaTexto', caixaTextoPadrao(leg, t, destaque)),
    maiusculas: leg?.maiusculas !== false,
  };
}

// letra dentro da caixa: a do tema; se a cor da caixa foi trocada, preto ou branco pelo contraste (igual à prévia da tela)
const caixaTextoPadrao = (leg, t, destaque) => (corValida(leg?.destaque) || !t.caixaTexto ? textoQueContrasta(destaque) : t.caixaTexto);

// preto ou branco, o que aparecer mais em cima da cor dada
export function textoQueContrasta(hex) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#000000' : '#FFFFFF';
}

// "#RRGGBB" → cor do .ass (&H00BBGGRR&)
export function corAss(hex) { const h = hex.replace('#', ''); return `&H00${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}&`.toUpperCase(); }

// só os campos que valem a pena guardar no pedido.json (cores que o usuário mudou em relação ao tema)
export function limparTema(leg = {}) {
  const r = resolverTema(leg), t = TEMAS[r.tema], out = { tema: r.tema };
  if (r.estilo !== t.estilo) out.estilo = r.estilo;
  for (const k of ['cor', 'destaque', 'contorno']) if (r[k] !== t[k]) out[k] = r[k];
  if (r.estilo === 'caixa' && r.caixaTexto !== caixaTextoPadrao(leg, t, r.destaque)) out.caixaTexto = r.caixaTexto;
  if (!r.maiusculas) out.maiusculas = false;
  return out;
}
