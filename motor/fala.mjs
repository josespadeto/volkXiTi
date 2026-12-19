// =====================================================================================
// VolktraEditor — limpeza da fala reconhecida pelo Whisper (usada pelo transcrever.mjs e pelo cortes.mjs)
//  - marcações de som que o Whisper escreve no lugar da fala: [Música], [Risos], (aplausos), ♪, e as que vêm
//    quebradas em várias palavras ("[Som" "de" "porta]")
//  - laços de alucinação: o Whisper repete a mesma palavra/frase sem parar em trecho com música/som de jogo
//    ("e aí e aí e aí e aí…"): fica só a 1ª vez
// descartar(palavras) devolve o conjunto de ÍNDICES a tirar (quem usa decide: o transcrever apaga; o cortes.mjs filtra
// mantendo os índices, para as "correcoes" do edicao.json continuarem apontando para a palavra certa).
// =====================================================================================
const norm = (w) => String(w || '').toLocaleLowerCase('pt-BR').replace(/[.,!?;:…"“”'´`-]+/g, '').trim();

export function descartar(palavras) {
  const fora = new Set();
  // marcações entre [ ] ( ) e notas musicais (inclusive as que atravessam várias palavras)
  // (uma marcação tem no máximo 8 palavras: um "[" sem fechar não engole o resto da fala)
  let dentro = null, desde = 0;
  palavras.forEach((p, i) => {
    const w = String(p.w || '').trim();
    if (!w) { fora.add(i); return; }
    if (dentro && i - desde > 8) dentro = null;
    if (dentro) { fora.add(i); if (w.includes(dentro)) dentro = null; return; }
    if (/^[♪♫*]+$/.test(w)) { fora.add(i); return; }
    const abre = w[0] === '[' ? ']' : w[0] === '(' ? ')' : null;
    if (abre) { fora.add(i); if (!w.slice(1).includes(abre)) { dentro = abre; desde = i; } }
  });
  // laços: a mesma sequência de 1 a 4 palavras repetida em seguida (1 palavra: 7+ vezes; 2 a 4 palavras: 5+ vezes).
  // Os laços do Whisper são longos; empolgação de verdade ("vai vai vai vai") fica.
  const ws = palavras.map((p) => norm(p.w));
  for (let n = 4; n >= 1; n--) {
    const minimo = n === 1 ? 7 : 5;
    for (let i = 0; i + n <= ws.length; i++) {
      if (fora.has(i) || !ws[i]) continue;
      let rep = 1, j = i + n;
      while (j + n <= ws.length && ws.slice(j, j + n).join(' ') === ws.slice(i, i + n).join(' ')) { rep++; j += n; }
      if (rep >= minimo) { for (let k = i + n; k < j; k++) fora.add(k); i = j - 1; }
    }
  }
  return fora;
}

/** palavras sem as marcações e laços (índices novos) */
export const limpar = (palavras) => { const f = descartar(palavras); return palavras.filter((_, i) => !f.has(i)); };
