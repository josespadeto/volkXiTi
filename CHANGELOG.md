# Changelog — volkXiTi

Formato inspirado em [Keep a Changelog](https://keepachangelog.com/pt-BR/).
Versões seguem [SemVer](https://semver.org/lang/pt-BR/) enquanto o projeto
está em 0.x: mudanças de comportamento podem vir em qualquer versão menor.

## [0.6.1] — 2026-12-21 (linha do PC)

### Corrigido
- **Botões de música mortos ao abrir a página**: o código da biblioteca,
  prévia e envio de música tinha ficado dentro do clique de "Gerar
  QR/código novo" do painel do celular; no modo normal os botões não
  respondiam. Agora ligam ao abrir, com teste de regressão.

## [0.6.0] — 2026-12-21 (linha do PC)

Escolha de música de fundo na tela. A numeração é a do PC; o aplicativo
Android segue linha própria (0.6.3+) — por isso a interface e o rodapé
dizem "volkXiTi PC 0.6.0", para não confundir as duas.

### Adicionado
- **Seletor de música completo**: as 6 geradas pelo programa e as suas
  da biblioteca `sons/musicas`, com botão **Ouvir prévia** (14 s das
  geradas, arquivo inteiro das suas, com avanço no player).
- **Enviar música própria** (MP3, WAV, M4A, OGG, FLAC, AAC, até
  100 MB) direto da tela — inclusive pelo celular pareado. Entra na
  biblioteca local com volume igualado ao das geradas e campo para
  anotar licença/atribuição. Arquivo posto direto em `sons/musicas/`
  continua valendo e aparece no seletor.
- **Controles da música**: volume (0–200%), começar em X segundos
  (música sua), fade in/out configuráveis, repetir ou tocar uma vez
  só, e abaixar a música quando há fala (ducking pelos tempos da
  legenda, ligável/desligável). No `edicao.json`: `musicaVolume`,
  `musicaInicio`, `musicaFadeIn`, `musicaFadeOut`, `musicaRepetir`,
  `musicaAbaixarNaFala`.
- **Seção "Músicas gratuitas"** com links para a YouTube Audio Library
  (músicas gratuitas do Google/YouTube) e Pixabay Music, explicando o
  fluxo: baixar lá com a própria conta, conferir a licença/atribuição
  de cada faixa e enviar o arquivo aqui. O programa não baixa raspando
  nem embute música de terceiros no repositório.

## [0.5.0] — 2026-12-19

Legenda sem depender de `.srt` e conexão do celular em um toque.

### Adicionado
- **Editor de legenda escrita na interface**: escreva ou cole a fala, o
  volkXiTi divide em blocos curtos e distribui os tempos pela duração
  real do vídeo, com prévia e ajuste manual de início/fim/texto de cada
  bloco. Gera `legenda.srt` + `palavras.json` e a legenda palavra a
  palavra queima igual à do `.srt` importado (que continua funcionando).
  Sem texto e sem `.srt`, o aviso antes de renderizar continua.
  Também pelo terminal: `motor/legenda-texto.mjs`.
- **Pareamento em um toque**: no modo celular, a tela do PC mostra QR
  code (gerado localmente, sem dependência nova) e link de pareamento.
  Token de uso único com a mesma validade de 10 minutos do código de
  6 dígitos — usar um invalida os outros, nada de token permanente.
  Código manual, limite de tentativas e sessão revogável continuam.
- **Título de destaque** pulando no começo do vídeo e **filtro de cor**
  escolhível na tela (vivo, quente, frio, suave, preto e branco),
  embutidos no motor, sem kit pago.
- Testes: legenda escrita (unidade + renderização com quadro conferido),
  filtro aplicado e QR local nos testes rápido e de renderização.

## [0.4.1] — 2026-12-19

Correção dos problemas relatados no primeiro vídeo real: saída 9:16
“deitada” e legendas ausentes.

### Corrigido
- Enquadramento padrão agora é **preencher a tela** (`encaixe: cortar`):
  vídeo horizontal em saída vertical 9:16 vira vertical de verdade,
  cortando o excesso, em vez de ficar como faixa deitada no meio com
  fundo borrado. O fundo borrado continua disponível como opção
  explícita no novo seletor “Enquadramento” da interface.
- Sem legenda `.srt`, a interface agora avisa antes de renderizar que
  o vídeo sai **sem legenda** e pede confirmação; confirmando, a
  legenda de edição anterior não é reaproveitada. O motor também
  avisa em destaque no registro.
- Clone sem as fontes `.ttf` (GitHub não recebe os binários) não
  quebra mais: usa fonte do sistema (DejaVu/Liberation/Arial) e a
  legenda continua aparecendo.
- Metadado de rotação removido da saída, para o player não deitar
  o vídeo pronto.
- Teste de regressão de renderização (`npm run test:render`):
  dimensões 9:16/16:9 e legenda queimada no quadro.

## [0.4.0] — 2026-12-19

Modo celular protegido: o telefone controla, o PC renderiza.

### Adicionado
- Modo celular opt-in (`--celular`, `abrir-volkXiTi-celular.sh`/`.bat`):
  escuta na rede local e mostra endereço + código de pareamento de
  6 dígitos (uso único, 10 min, máx. 5 tentativas por aparelho com
  bloqueio temporário). Sem a opção, continua só `127.0.0.1`, sem
  autenticação local, como antes.
- Sessão de celular revogável: cookie `HttpOnly`/`SameSite=Strict`,
  token guardado só como hash, validade de 30 dias, “Desconectar
  celulares” e “Gerar código novo” na tela do PC, desparear no celular.
  Sem pareamento, nenhuma API de upload/edição/download responde para
  aparelho remoto; Host/Origin aceitam só localhost e o endereço
  local/Tailscale detectado (anti DNS-rebinding mantido).
- PWA leve: manifesto, ícones gerados por código (SVG + PNG 192/512,
  sem binário no repositório) e service worker só para a casca
  estática — nunca guarda API, vídeo ou projeto. “Adicionar à tela
  inicial” vira ícone de aplicativo, sem loja.
- Painel “Usar pelo celular” na interface e passo a passo de Wi-Fi e
  Tailscale no README/LEIA-ME, com o aviso de nunca abrir a porta no
  roteador para a internet.

## [0.3.1] — 2026-12-19

O volkXiTi abre também no Windows, com dois cliques.

### Adicionado
- Lançadores Windows equivalentes aos `.sh`: `instalar-volkXiTi.bat`
  (confere Node 20+ e ffmpeg/ffprobe, filtros e codec, cria
  `projetos\` e `sons\`, orienta `winget install OpenJS.NodeJS.LTS` e
  `winget install Gyan.FFmpeg` sem instalar nada sozinho),
  `abrir-volkXiTi.bat` (sobe a interface e abre o navegador padrão em
  http://localhost:4610) e `atualizar-volkXiTi.bat` (git pull sem mexer
  em projetos/sons, com aviso de alterações locais). CRLF, caminho com
  espaços/acentos e `pause` para uso com dois cliques.
- `.gitattributes`: `.bat` sempre CRLF, `.sh` sempre LF.

### Corrigido (Windows, sem regredir o Linux)
- Abertura do navegador: `xdg-open` só no Linux; no Windows usa
  `start`, no macOS `open`.
- Detecção de ffmpeg/ffprobe/Whisper sem `sh -c` (não existe no
  Windows): execução direta com `windowsHide`.
- Fonte de reserva do Windows (Arial/Segoe UI/Calibri em
  `C:\Windows\Fonts`) quando o `.ttf` do programa não veio no clone;
  mensagens de instalação por plataforma (apt x winget).
- Caminho de fonte/texto no filtro `drawtext` do ffmpeg com barras e
  `:` escapados (`C:\...`), em carrossel e thumbnail.

## [0.3.0] — 2026-12-19

Aparência e apresentação em padrão profissional, sem perder a leveza.

### Adicionado
- Interface redesenhada: identidade própria (marca e favicon em SVG),
  tema claro/escuro com preferência salva e respeito ao sistema,
  caixas de envio com nome/tamanho do arquivo, progresso com tempo
  decorrido, registro detalhado recolhível, downloads como botões,
  lista de projetos com estado, telas vazias desenhadas.
- Acessibilidade: contraste AA nos dois temas, foco visível, navegação
  por teclado, `aria-label`/`role` nos estados, `prefers-reduced-motion`.
- Erros de validação na própria tela (sem `alert`), em português claro.
- `CHANGELOG.md`, `CONTRIBUTING.md`, README completo com instalação em
  3 comandos, arquitetura, segurança e limites honestos.
- `npm test` (teste rápido de sanidade), `npm start`, `npm run exemplo`;
  `--help`/`--version` na interface; versão exposta em `/api/info`.

### Alterado
- `package.json` com metadados completos (descrição, licença, engines,
  scripts). Nenhuma dependência npm foi adicionada — continua zero.

### Corrigido
- Em pasta com espaços/acentos no caminho, `motor/srt.mjs` e
  `motor/montar.mjs` não executavam (comparação frágil de
  `import.meta.url`): `.srt` malformado era aceito em silêncio e a edição
  falhava. Guard corrigido para o mesmo padrão dos demais módulos e
  coberto pelo re-teste completo em pasta com espaços.

## [0.2.0] — 2026-12-19

Auditoria QA completa, com correção direta de tudo que foi encontrado.

### Corrigido
- Upload do vídeo ia inteiro para a RAM: agora grava em fluxo no disco,
  com limite de 2 GB e erro claro, e o servidor segue vivo.
- Editar sem vídeo travava a tela: agora responde pedindo o vídeo.
- Nome de projeto com acento/espaço quebrava o acompanhamento:
  normalização unificada entre tela e servidor.
- Vídeo inválido, `edicao.json` quebrado e pasta inexistente derrubavam
  o motor com erro críptico: mensagens em português, sem stack trace.
- Porta ocupada/abrir duas vezes: detecta o volkXiTi já aberto e só abre
  o navegador; outro programa na porta é explicado com alternativa.
- `.srt` malformado era aceito em silêncio e o vídeo saía sem legenda:
  recusa preservando a legenda boa; trata milissegundo curto, bloco
  invertido e tags de posição.
- Asterisco da marcação aparecia na legenda; voltar para vertical ou
  tirar a música não pegava; volume fora do padrão (agora ~−14 LUFS).
- Segurança local: só localhost com Host/Origin conferidos, sem expor
  caminho absoluto, download restrito aos arquivos gerados, pasta
  `premium/` não carrega mais código.
- Carrossel sem erro/download visível e lendo estado da edição anterior.
- Cor inválida, injeção de comando via texto, legenda comprida
  estourando a tela, `.srt` gerado com sobreposição, vídeo acima de
  30 min recusado com explicação, fonte ausente com fallback do sistema,
  instalador conferindo filtros/codec do ffmpeg, `.gitignore` criado.

## [0.1.0] — 2026-12-19

Primeira versão do volkXiTi: fork leve do VolktraEditor para Linux.

### Adicionado
- Motor de edição em ffmpeg reaproveitado: legenda palavra a palavra,
  textos que pulam, zoom, exportação 9:16 e 16:9.
- Zero dependências npm (original: ~419 MB): só Node 20+ e ffmpeg.
- Sem Claude Code: montagem automática por regras + edição manual na tela.
- Legenda por `.srt` importado; Whisper `tiny` opcional e sob demanda.
- 6 receitas de música e 6 efeitos próprios gerados por código.
- Carrossel e thumbnail em ffmpeg puro (sem Playwright).
- Interface local enxuta (porta 4610) e scripts Linux de
  instalar/abrir/atualizar; fonte livre Montserrat 900 (OFL).
- Renderização sequencial, x264 `veryfast`, CRF 20, 3 threads —
  pensada para máquina com ~7,6 GiB de RAM e GPU antiga sem NVENC.

[0.4.0]: https://github.com/josespadeto/volkXiTi
[0.3.1]: https://github.com/josespadeto/volkXiTi
[0.3.0]: https://github.com/o-dev-oculto/volktra-editor
[0.2.0]: https://github.com/o-dev-oculto/volktra-editor
[0.1.0]: https://github.com/o-dev-oculto/volktra-editor
