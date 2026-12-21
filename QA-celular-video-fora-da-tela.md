# QA 11 personas — volkXiTi: vídeo desloca/sai da tela no celular, só legenda e som

Data: 2026-12-21 · Escopo: PC 0.5.0 (`~/workspace/volkXiTi`), PWA modo celular e Android 0.6.3 (`~/workspace/user/files/*.java`, Media3 1.5.1). Nada publicado no GitHub.

## Causa raiz mais provável

O sintoma relatado ("alguma configuração faz o vídeo se deslocar e sair da tela, ficando apenas legenda e som") é **idêntico ao bug já corrigido na 0.6.1 do Android**: o zoom de impacto escalava em torno de um pivô em pixels, jogando o quadro para fora (tela preta, só som; a legenda fica porque o overlay entra depois do zoom). O QA de 2026-12-19 registra a correção e que o **teste da 0.6.3 no aparelho estava pendente**.

- No código 0.6.3 auditado, o zoom já escala em torno da origem NDC (`Efeitos.java:56-60`, `m.setScale(escala, escala)` sem pivô) e nenhuma transformação atual (Crop de foco, Presentation, Zoom) consegue transladar o vídeo inteiro para fora da tela.
- **Assinatura para confirmar:** Zoom = "Pulsar" → vídeo sai e volta a cada 4 s; "Aproximar devagar" → desliza progressivamente. Se for isso, o APK instalado é ≤ 0.6.0: confirmar versão (0.6.3 / versionCode 8) e reinstalar por cima. Nenhum código novo resolve versão antiga instalada.
- Se a 0.6.3 estiver confirmada e ainda deslocar, o suspeito seguinte (corrigido nesta rodada) era o **Crop de foco calculado com aspecto errado + duplo corte**: dimensões do vídeo anterior nunca eram zeradas ao trocar de vídeo (thread assíncrona), SAR era ignorado, e depois do Crop manual a `Presentation` cortava de novo pelo centro (`LAYOUT_SCALE_TO_FIT_WITH_CROP`), multiplicando o erro — zoom extra de até ~3,2× e sujeito fora do quadro, com a tela preenchida (não preta).

## Correções implementadas

### Android (`~/workspace/user/files/EditorActivity.java`)
1. Ao escolher vídeo novo, `videoLargura/videoAltura/videoDuracao` são zerados antes de `descreverVideo`; exportar antes dos metadados cai no corte central da Presentation, nunca em geometria do vídeo anterior.
2. Fim do duplo corte: quando o Crop manual de foco já deixou o quadro no aspecto de saída, a Presentation usa `LAYOUT_SCALE_TO_FIT` (só redimensiona); `LAYOUT_SCALE_TO_FIT_WITH_CROP` só quando não houve Crop manual. Frações do Crop limitadas a 0,05–1.

### PC (`motor/editar.mjs`)
3. Zoom com teto: `zooms` do `edicao.json` limitado a 0–0,5 (como os carimbos) e fator total `Z` travado em `clip(...,1,1.6)` — carimbo final com crescimento `0.035*(t-T)` sem teto não desloca mais o quadro até sobrar só legenda.
4. Crop do zoom central explícito: `crop=W:H:(iw-W)/2:(ih-H)/2`.
5. Compatibilidade ffmpeg ≥ 8: `-filter_complex_script` foi removido; agora tenta a forma antiga e cai para `-/filter_complex` se a opção não existir (sem isso, neste ambiente a renderização falhava inteira).

### Teste de regressão (`motor/teste-render.mjs`)
6. Novos cenários de **ocupação da tela**: extrai quadro, mede cor média e exige vídeo presente (não só legenda) em vertical, quadrado, fundo borrado, zoom extremo (zoom 5 + carimbo final), rotação 90, rotação 270 e dimensões quase ímpares (718×1278).

## Matriz das 11 personas

| # | Persona/cenário | Configuração | Risco encontrado | Verificação |
|---|---|---|---|---|
| 1 | Criadora Reels, vídeo vertical do celular | 9:16, preencher, centro, legenda .srt | Baixo | Ocupação OK no teste PC |
| 2 | Show horizontal → Reel | 16:9→9:16, preencher | Médio: foco | Crop NDC correto; duplo corte removido |
| 3 | Foco no artista à direita | Preencher + foco direita | Médio: aspecto errado | Contas certas; dimensões zeradas |
| 4 | Vídeo gravado deitado (rotação 90) | Metadado rotate=90 | Médio | Teste PC rotação 90 OK (cor média 36,63,93) |
| 5 | Vídeo deitado outro lado (270) | Metadado rotate=270 | Médio | Teste PC rotação 270 OK |
| 6 | Zoom pulsar no refrão | Android Zoom=Pulsar | **Alto se APK ≤0.6.0** | Assinatura sai/volta 4 s; confirmar versão |
| 7 | Zoom aproximar + título | Android Zoom=Aproximar, título | **Alto se APK ≤0.6.0** | Deslize progressivo = versão antiga |
| 8 | Fundo borrado (vídeo inteiro) | Encaixe fundo-borrado | Baixo | Ocupação OK (cor média 8,42,75) |
| 9 | Quadrado para feed | 1:1, preencher | Médio: duplo corte | Corrigido; ocupação quadrado OK |
| 10 | Saída horizontal YouTube | Vertical→16:9 | Baixo | 1920×1080 OK |
| 11 | Celular fraco / troca de vídeo e exporta rápido | Android, metadados assíncronos | **Alto (corrigido)** | Dimensões zeradas; sem Crop com aspecto velho |

Filtro de cor, título/carimbos e legenda (overlay transparente do tamanho da saída, âncoras padrão) foram inocentados: não transladam o vídeo. Overlay só explicaria sumiço total sem deslize em fonte HDR/aparelho específico — testar exportar sem legenda se persistir.

## Testes executados

- `node --check motor/editar.mjs` e `motor/teste-render.mjs`: sintaxe OK.
- `npm run test:render`: **aprovado** — 14 verificações, incluindo ocupação da tela em vertical/quadrado/fundo borrado/zoom extremo/rotação 90/rotação 270/dimensões 718×1278 (cor média azulada do fundo sintético, não preto).
- `npm test` (teste rápido, 23 módulos): aprovado.
- Android: sem compilação neste ambiente (sem SDK); correção é cirúrgica e revisada contra a semântica Media3 (Crop em NDC −1..1; Presentation corta pelo centro).

## O que precisa de teste no telefone físico

1. Confirmar a versão instalada do volkXiTi Android (esperado 0.6.3 ou superior com estas correções recompiladas) — se for ≤0.6.0, o bug do zoom já estava corrigido e basta atualizar.
2. Mesmo vídeo, 4 exportações: (a) zoom nenhum, preencher, centro; (b) zoom pulsar; (c) zoom nenhum, foco direita, quadrado; (d) sem legenda/título. Anotar qual desloca.
3. Trocar de vídeo (horizontal → vertical) e exportar imediatamente, com foco esquerda/direita.
4. Se ainda falhar: mandar versão do app, dimensões que o app mostra do vídeo, formato/foco/zoom usados e um trecho do vídeo exportado.

## Achados adicionais das frentes PC/PWA (incorporados)

- **Zoom empilhado pela interface:** cada carimbo manual entra com zoom 0,1 e o título com 0,12; os zooms somavam sem teto (10 carimbos no mesmo segundo ≈ Z 2,0), com legenda ASS desenhada depois do scale/crop e áudio à parte — sintoma idêntico. Tempos inválidos (`abc`, vazio, `1e999`) viram 0 e empilham no início. Corrigido pelo teto total `clip(...,1,1.6)`.
- **Carimbo `final` sem teto:** termo `0.035*(t-T)` crescia para sempre ignorando `ate`; reprodução mostrou assunto em x=0,75 sumindo aos 42 s (Z 2,40). Corrigido com `min(0.035*(t-T),0.15)`.
- **Zoom sempre central ignorando foco:** punch-in recortava do centro e empurrava assunto fora do centro para fora. Corrigido: `zoomEtc(FOCO_X, FOCO_Y)` no ramo cortar, centro no fundo-borrado.
- **`focoX/focoY` NaN** e **regex de rotação incompleta** (`-270`, `rotation of ±270`): corrigidos com validação de finito e regex ampliada.
- **Geometria herdada de projeto reaproveitado:** nome vazio vira `meu-video`, upload sobrescreve e `montar.mjs` preserva chaves antigas (`foco/recorte/zooms/webcam`) sem a tela mostrar. Não corrigido nesta rodada (muda comportamento de projeto); diagnóstico: A/B com nome de projeto novo, sem título/carimbos, fundo-borrado. Se o novo sai certo, é herança.
- **Player do celular em preencher tela** pode imitar o bug: conferir quadro extraído no PC e desfazer pinch/zoom-to-fill na galeria.
