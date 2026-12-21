<div align="center">

# volkXiTi

**Editor leve de vídeos verticais para Linux e Windows — legenda palavra a palavra,
textos que pulam, música gerada por código e exportação local.**

Sem IA paga · sem mensalidade · sem conta · funciona offline ·
zero dependências npm · feito para computador modesto

![versão](https://img.shields.io/badge/vers%C3%A3o-PC%200.6.1-e4572e)
![licença](https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-2e6b53)
![Node](https://img.shields.io/badge/Node-20%2B-3d7a63)
![dependências npm](https://img.shields.io/badge/depend%C3%AAncias%20npm-0-e8b34b)

</div>

---

O **volkXiTi** pega o seu vídeo (ou a gravação da tela) e devolve pronto para
Reels, TikTok, Shorts e Kwai: legenda animada palavra a palavra, textos de
impacto nos momentos certos, zoom, música e efeitos sonoros gerados por
código, thumbnail e carrossel para o feed. Tudo renderizado **na sua
máquina**, com o ffmpeg do sistema, numa fila sequencial que respeita quem
tem pouca memória RAM.

É uma versão enxuta e adaptada para Linux (e Windows, desde a 0.3.1) do
[VolktraEditor](https://github.com/o-dev-oculto/volktra-editor), de
o-dev-oculto, sob a mesma licença **AGPL-3.0** (veja `LICENSE` e
`CREDITOS.md`). O que era peso ou dependência de serviço pago saiu; o motor
de edição em ffmpeg, que é o coração do projeto, ficou.

## Instalação em 3 comandos

Requisitos: **Node.js 20+** e **ffmpeg** do sistema. Nada além disso —
nenhum `npm install`, nenhum modelo para baixar, nenhuma conta.

```bash
sudo apt update && sudo apt install -y nodejs ffmpeg git   # AnduinOS/Ubuntu
git clone https://github.com/josespadeto/volkXiTi.git
cd volkXiTi && chmod +x *.sh
./instalar-volkXiTi.sh && ./abrir-volkXiTi.sh
```

Para atualizar depois: `./atualizar-volkXiTi.sh` (faz `git pull` sem mexer
nos seus `projetos/` e `sons/`). Também dá para baixar o
`volkXiTi-linux.zip` e extrair numa pasta sua.

### No Windows (dois cliques)

Requisitos: **Node.js 22 LTS** e **ffmpeg** no PATH. Instale uma vez pelo
PowerShell/terminal (ou pelos sites oficiais):

```bat
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
git clone https://github.com/josespadeto/volkXiTi.git
```

Depois, na pasta `volkXiTi`, dê dois cliques em **`instalar-volkXiTi.bat`**
(confere Node/ffmpeg e cria `projetos\` e `sons\`) e em
**`abrir-volkXiTi.bat`** — a interface abre em <http://localhost:4610> no
navegador padrão; Ctrl+C na janela preta desliga. Para atualizar:
**`atualizar-volkXiTi.bat`** (git pull sem mexer nos seus projetos e sons).
Sem git, baixe o `volkXiTi-windows.zip` das releases/arquivos do projeto,
extraia numa pasta sua (ex.: Documentos) e use os mesmos `.bat`.
Porta ocupada? No terminal: `set PORTA=4611` e abra o `.bat` de novo.

> **Fontes:** os arquivos `.ttf` das fontes livres não são versionados neste
> repositório. Sem eles, o volkXiTi usa uma fonte do sistema (o instalador
> avisa; `sudo apt install -y fonts-dejavu` no Linux, fonte do Windows
> no Windows). Para a legenda com a
> Montserrat 900 original, baixe pelo próprio programa:
> `node motor/fontes.mjs --baixar "Montserrat" --peso 900` — ou copie os `.ttf` do
> zip para a pasta `fontes/`.

A interface abre em <http://localhost:4610> no seu navegador (Firefox serve).
Passo a passo completo, inclusive pelo terminal: [`LEIA-ME-LINUX.md`](LEIA-ME-LINUX.md).

Teste rápido, sem precisar de vídeo seu:

```bash
node motor/gerar-exemplo.mjs   # gera e edita um exemplo sintético de 6 s
npm test                       # sanidade: sintaxe + legenda .srt
```

## O que ele faz

| Recurso | Como funciona |
|---|---|
| **Legenda palavra a palavra** | Escreva/cole a fala na tela (os tempos são distribuídos pela duração, com ajuste bloco a bloco) ou importe um `.srt`; cada palavra acende no seu tempo e sai também o `legenda.srt` final. Sem texto e sem `.srt`, o vídeo sai sem legenda e a tela avisa antes |
| **Título e filtro de cor** | Título de destaque pulando no começo e filtro escolhível (vivo, quente, frio, suave, preto e branco), sem kit pago |
| **Textos que pulam** | Marque `segundo\|TEXTO\|cor` na tela, ou deixe a montagem automática por regras; palavra entre `*asteriscos*` na legenda também vira destaque |
| **Zoom de impacto** | Punch-in nos textos de destaque e no começo do vídeo |
| **Música e efeitos** | 6 receitas de música e 6 efeitos gerados por código (suave, alegre, lo-fi, épica, divertida, relax) — sem baixar nada, sem direito autoral de terceiros |
| **Sua música de fundo** | Envie MP3/WAV/M4A/OGG (ex.: baixada da [YouTube Audio Library](https://www.youtube.com/audiolibrary/music) ou do [Pixabay Music](https://pixabay.com/music/)), ouça a prévia, ajuste volume, início, fade in/out, repetir ou não, e abaixar na fala. Fica na biblioteca local `sons/musicas`, com a licença anotada por você — confira a atribuição que cada faixa pede |
| **Enquadramento** | Padrão: preencher a tela cortando o excesso (horizontal vira 9:16 de verdade); opção de vídeo inteiro com fundo borrado |
| **Exportação** | MP4 H.264 + AAC, vertical 1080×1920 (9:16) ou horizontal 1920×1080 (16:9), áudio normalizado em −14 LUFS |
| **Thumbnail e capa** | 1280×720 para YouTube, capa vertical para Reels/TikTok |
| **Carrossel** | Slides 1080×1350 com capa e legenda do post pronta |
| **Interface local** | Tema claro/escuro, acessível por teclado, progresso e registro da renderização, downloads ao terminar |
| **Modo celular** | O telefone controla pela rede local ou Tailscale (pareamento em um toque por QR/link, código como alternativa, PWA) e o PC renderiza — veja “Usar pelo celular” |
| **Fila sequencial** | Uma renderização por vez, x264 `veryfast` — pensado para ~8 GB de RAM e CPU sem placa NVIDIA |

## Usar pelo celular (o telefone controla, o PC renderiza)

Sem instalar nada no telefone e sem nuvem: o celular abre a interface no
navegador, envia vídeo e legenda, acompanha o progresso e baixa o pronto.
Quem renderiza continua sendo o seu PC — ele precisa ficar ligado e com o
volkXiTi aberto.

1. No PC, abra pelo lançador celular:
   `./abrir-volkXiTi-celular.sh` (Linux) ou dois cliques em
   **`abrir-volkXiTi-celular.bat`** (Windows). Equivalente:
   `./abrir-volkXiTi.sh --celular`. Sem essa opção, nada muda: continua
   só `localhost`, como sempre.
2. A tela do PC, em “Usar pelo celular”, mostra um **QR code e um link de
   pareamento em um toque**, além do código de 6 dígitos como alternativa.
   QR, link e código são de uso único, válidos por 10 minutos; usar um
   invalida os outros. O QR é gerado localmente, sem dependência nova.
3. No celular, na **mesma rede Wi-Fi**, aponte a câmera para o QR (ou abra
   o link, ou digite o código). O aparelho fica pareado por 30 dias; para
   revogar, clique em “Desconectar celulares” na tela do PC.
4. Opcional: no menu do navegador do celular, **“Adicionar à tela
   inicial”** — vira ícone como aplicativo (PWA), sem loja e sem instalar
   programa.
5. **Fora de casa:** instale o [Tailscale](https://tailscale.com) (grátis
   para uso pessoal) no PC e no celular, entre com a mesma conta nos dois
   e use o endereço `100.x.x.x` que o terminal mostra como “Tailscale”.
   O tráfego vai criptografado pela rede privada, sem abrir porta alguma.

> **Segurança:** o modo celular é opt-in e protegido por pareamento
> (máx. 5 tentativas por aparelho, depois bloqueia) e sessão revogável.
> Na rede de casa o tráfego é HTTP local. **Nunca abra a porta 4610 no
> roteador para a internet** — fora de casa, só pelo Tailscale.

## O que foi cortado — e por quê

O projeto original é feito para Windows e usa o Claude Code (IA paga) como
editor-chefe, além de ~419 MB de dependências (Playwright, Whisper
embutido, three.js). Para rodar leve, sem custo recorrente, o
volkXiTi removeu:

- Claude Code e qualquer IA paga no fluxo principal — a montagem é por
  regras locais + seus ajustes na tela;
- Playwright/navegador dentro do motor — carrossel e thumbnail são ffmpeg puro;
- Whisper embutido — legenda vem do texto escrito/colado na tela ou do seu `.srt` (transcrição continua
  possível, opcional e leve, veja abaixo);
- área YouTube com credenciais, banco de mídia com chaves, cenas 3D, live,
  importação de biblioteca por IA, Kit Premium;
- fontes copiadas do Windows — fontes livres (OFL) acompanham o projeto
  (os lançadores `.bat` próprios voltaram na 0.3.1, leves e sem downloads).

## Segurança e privacidade

- Por padrão o servidor escuta **só em `127.0.0.1`**. No modo celular
  (opt-in, `--celular`), escuta também na rede local, mas aparelho remoto
  só entra com QR/link/código de pareamento de uso único (10 min, sem
  token permanente no link) e sessão revogável
  (cookie `HttpOnly`, token guardado só como hash). Host/Origin são
  conferidos em todos os modos (bloqueia site externo chamando a API e
  DNS rebinding).
- Upload é gravado **em fluxo no disco**, com limite de tamanho — o vídeo
  nunca é carregado inteiro na RAM. Arquivo que não é vídeo é recusado com
  explicação, e `.srt` inválido não apaga a legenda boa anterior.
- Nenhum dado sai da máquina, nenhuma conta, nenhuma chave. A única chamada
  externa possível é opcional e explícita: baixar uma fonte do Google Fonts
  pelo terminal (`motor/fontes.mjs --baixar`), se você pedir.

## Transcrição opcional

Sem `.srt`? Escreva/cole a fala no editor de legenda da tela — os tempos são distribuídos pela duração do vídeo, com ajuste bloco a bloco. Para transcrever a fala sozinho, dá para usar com o Whisper modelo `tiny`, se você já
tiver instalado — é opcional e o fluxo principal não depende disso:

```bash
pip install --user openai-whisper        # baixa ~75 MB, uma vez
node motor/transcrever-opcional.mjs --pasta video-meu-video
```

## Arquitetura resumida

```
interface/   servidor local em Node puro (zero dependências) + tela única + PWA/pareamento
motor/       edição em ffmpeg: legenda, textos, zoom, música, efeitos,
             thumbnail, carrossel, montagem por regras, importação .srt
fontes/      fontes livres (OFL) da legenda e dos textos
exemplos/    modelos de edicao.json
projetos/    seus projetos (nunca versionados)
sons/        seus sons importados (nunca versionados)
```

Cada projeto vive em `projetos/video-<nome>/` com o original, a
`edicao.json`, o vídeo pronto e os arquivos para baixar. Pelo terminal, o
fluxo é `srt.mjs` → `montar.mjs` → `editar.mjs` → `thumbnail.mjs` /
`carrossel.mjs` (detalhes no `LEIA-ME-LINUX.md`).

## Limites honestos

- Renderização é **CPU** (x264): num computador modesto, vídeo de 60 s leva
  alguns minutos. É sequencial de propósito, para não travar a máquina.
- Vídeo com mais de **30 min** é recusado com explicação — renderize em
  trechos (música e efeitos ocupam memória proporcional à duração).
- Upload pela tela: até **2 GB**. Emoji na legenda pode sair como
  quadradinho se a fonte não tiver o desenho; acentos do português saem normais.
- Música e efeitos gerados por código cumprem o papel; não são uma
  biblioteca premium.

## Contribuindo

Veja [`CONTRIBUTING.md`](CONTRIBUTING.md). Histórico de versões em
[`CHANGELOG.md`](CHANGELOG.md).

## Licença e créditos

**GNU Affero General Public License v3.0 (AGPL-3.0)** — texto completo em
[`LICENSE`](LICENSE). Baseado no
[VolktraEditor](https://github.com/o-dev-oculto/volktra-editor), de
o-dev-oculto; o que veio do original e o que é novo está detalhado em
[`CREDITOS.md`](CREDITOS.md). Quem distribuir versões modificadas deve
manter a mesma licença e disponibilizar o código-fonte.
