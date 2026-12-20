# volkXiTi para Android (APK)

Dois modos no mesmo app:

1. **Editar neste celular** — renderiza no próprio Android, sem PC,
   com as opções do editor do PC: formato 9:16/16:9/1:1 e
   enquadramento com foco do corte, corte por segundos, velocidade,
   legenda palavra a palavra (`.srt` ou texto digitado, com estilo,
   cor, tamanho e posição), título fixo, textos que pulam
   (`segundo|TEXTO|cor`), música gerada por código nas 6 receitas
   (suave, alegre, lo-fi, épica, divertida, relax), filtros de cor,
   zoom de impacto e capa (thumbnail) com o título. O MP4 pronto
   fica na galeria, em Filmes/volkXiTi, com botões para abrir e
   compartilhar.
2. **Conectar ao PC** — o celular controla e o PC renderiza, na mesma
   rede Wi-Fi ou via Tailscale, com o volkXiTi aberto no PC pelo
   lançador celular. Digite o endereço que o terminal do PC mostra
   (o endereço da tela do app é só um exemplo) e o código de
   pareamento de 6 dígitos.

## Instalar

Baixe o `volkXiTi-0.6.3.apk`, abra no Android e permita a instalação
de fora da Play Store só para este arquivo. Atualiza por cima das
versões anteriores (mesma chave de assinatura), sem desinstalar.

Requer Android 8.0 ou mais novo. A renderização usa o codificador do
aparelho (H.264/AAC); vídeos muito longos ou em formatos exóticos
podem falhar em aparelhos fracos — nesse caso o modo PC continua
sendo o caminho completo (música, textos, zoom, thumbnail etc.).

## Compilar

Com Gradle (Android Studio ou linha de comando):

```sh
cd android
gradle assembleDebug   # ou assembleRelease
```

Sem Gradle, com o SDK e um JDK 17:

```sh
cd android
JAVA_HOME=/caminho/do/jdk ANDROID_SDK=/caminho/do/android-sdk ./build-manual.sh
```

O script baixa as dependências oficiais (Media3 1.5.1 e afins) para
`.deps/` e gera `volkXiTi-0.6.3.apk` assinado com
`volkXiTi-debug.keystore`. **Guarde essa chave**: sem ela, uma versão
nova não instala por cima da anterior. Ela nunca deve ir para o Git
(já está no `.gitignore`).
