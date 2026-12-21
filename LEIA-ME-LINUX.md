# volkXiTi PC 0.6.1 no AnduinOS — passo a passo

## 1. Instalar o que falta (uma vez)
```bash
sudo apt update
sudo apt install -y nodejs ffmpeg unzip
node --version    # precisa ser v20 ou maior (ideal v22)
ffmpeg -version
```
O navegador é o que você já usa (Firefox serve). Não precisa de Chrome,
não precisa de conta em nada, não baixa modelo nenhum.

## 2. Extrair e conferir
```bash
cd ~/Downloads            # ou onde baixou o zip
unzip volkXiTi-linux.zip
cd volkXiTi
chmod +x *.sh
./instalar-volkXiTi.sh
```

## 3. Testar com o exemplo (6 segundos, sintético)
```bash
node motor/gerar-exemplo.mjs
```
Sai `projetos/video-exemplo/video_editado.mp4` (1080×1920, legenda, música).
Numa máquina como a sua, esse exemplo leva em torno de 15–30 s para renderizar.
Vídeo real de 60 s: estime alguns minutos — é sequencial de propósito, para
não travar a máquina. Feche o navegador pesado enquanto renderiza, se precisar.

## 4. Abrir a interface
```bash
./abrir-volkXiTi.sh
```
Abre http://localhost:4610 no navegador padrão. Ctrl+C no terminal desliga.
Se já houver um volkXiTi aberto, abrir de novo só mostra a janela dele.
A tela tem tema claro/escuro (botão no topo, a escolha fica salva no
navegador), progresso com tempo decorrido e registro detalhado recolhível.
Conferir a versão: `node interface/servidor.mjs --version` (0.6.1) e
`npm test` para o teste rápido de sanidade.
Na tela: nome do projeto (pode ter acento e espaço) → vídeo MP4/MOV/WebM
(até 2 GB) → legenda escrita/colada na tela (botão “Distribuir tempos
e ajustar” para conferir bloco a bloco) ou arquivo `.srt` → título de
destaque e filtro de cor (opcionais) → música → textos que pulam
(cores: verde, vermelho, branco, ouro; ou deixe vazio para a montagem
automática) → **Editar agora**. Quando ficar pronto, baixe o vídeo, a
legenda e a thumbnail pelos links. O carrossel também mostra os links
de download de cada slide quando termina.


## 5. Usar pelo celular (o telefone controla, o PC renderiza)
```bash
./abrir-volkXiTi-celular.sh
```
A tela do PC, em “Usar pelo celular”, mostra um QR code e um link de
pareamento em um toque, além do código de 6 dígitos como alternativa —
todos de uso único, válidos por 10 minutos. No celular, na mesma rede
Wi-Fi, aponte a câmera para o QR (ou abra o link/digite o código) e use
normalmente — enviar vídeo/legenda, acompanhar e baixar o
pronto. O PC precisa ficar ligado renderizando. Opcional: “Adicionar à
tela inicial” no navegador do celular vira ícone de aplicativo (PWA).
Fora de casa: Tailscale no PC e no celular, usando o endereço `100.x.x.x`
mostrado como “Tailscale”. **Nunca abra a porta 4610 no roteador.**
Para revogar o acesso, “Desconectar celulares” na tela do PC.

## 6. Pelo terminal (se preferir)
```bash
mkdir -p projetos/video-meu-video
cp ~/Videos/original.mp4 projetos/video-meu-video/original.mp4
node motor/srt.mjs    --pasta video-meu-video --srt legenda.srt   # se tiver .srt
node motor/legenda-texto.mjs --pasta video-meu-video --duracao 42 --texto "fala aqui"  # ou legenda escrita
node motor/montar.mjs --pasta video-meu-video --musica suave      # monta edicao.json
node motor/editar.mjs --pasta video-meu-video                     # renderiza
node motor/thumbnail.mjs --pasta video-meu-video --texto "TÍTULO"
node motor/carrossel.mjs --pasta video-meu-video --titulo "Capa" --slides "Um|Dois|Três"
```

Dica de marcação: na legenda, palavra entre `*asteriscos*` vira texto que pula.

## Limites honestos nesta máquina
- Sem placa NVIDIA: renderização é CPU (x264). Funciona, só não é instantânea.
- ~7,6 GiB de RAM: 1 vídeo por vez (a fila já faz isso). Evite renderizar
  com muita coisa aberta.
- Sem transcrição automática embutida: ou `.srt` importado, ou Whisper
  `tiny` opcional (`pip install --user openai-whisper`, baixa ~75 MB 1x).
- Música/efeitos são gerados por código: cumprem o papel, não são biblioteca premium.
- Vídeo com mais de 30 min: renderize em trechos (música e efeitos ocupam
  memória proporcional à duração). Upload pela tela: até 2 GB.
- Emoji na legenda pode sair como quadradinho se a fonte não tiver o desenho;
  a fala com acentos do português sai normal.

## Atualizar
```bash
./atualizar-volkXiTi.sh
```
Seus projetos e sons (`projetos/`, `sons/`) nunca são apagados.

## No Windows?
Desde a 0.3.1 o mesmo projeto abre no Windows: instale Node 22 LTS e
ffmpeg (`winget install OpenJS.NodeJS.LTS` e `winget install Gyan.FFmpeg`),
clone o repositório e dê dois cliques em `instalar-volkXiTi.bat` e depois
em `abrir-volkXiTi.bat`. Para o modo celular no Windows, dois cliques em
`abrir-volkXiTi-celular.bat`. Detalhes no README.md.
