# Contribuindo com o volkXiTi

Obrigado pelo interesse. O volkXiTi é uma versão leve para Linux do
[VolktraEditor](https://github.com/o-dev-oculto/volktra-editor), sob
**AGPL-3.0**: ao contribuir, você concorda que sua contribuição seja
distribuída sob a mesma licença, com o código-fonte disponível.

## Princípios do projeto (não negociáveis)

1. **Leve de verdade.** Zero dependências npm. Só Node 20+ e ffmpeg do
   sistema. Nada de framework, nada de baixar modelo na instalação.
2. **Local e privado.** O servidor escuta só em `127.0.0.1`, confere
   Host/Origin, e nenhum dado sai da máquina. Chamada externa só opcional,
   explícita e documentada.
3. **Máquina modesta primeiro.** Fila sequencial, upload em fluxo (nunca o
   arquivo inteiro na RAM), limites com erro claro em português.
4. **Sem IA paga no fluxo principal.** Regras locais e edição manual.
   Integração com IA, se um dia existir, é plugável e desligada por padrão.
5. **Erro é mensagem, não stack trace.** Quem usa não é programador:
   explique o que houve e o que fazer, em pt-BR.

## Antes de enviar

```bash
npm test                    # sintaxe de todos os módulos + legenda .srt
node motor/gerar-exemplo.mjs  # fluxo completo com exemplo sintético de 6 s
./abrir-volkXiTi.sh         # interface em http://localhost:4610
```

Confira também: abrir duas vezes (porta ocupada), enviar arquivo que não é
vídeo, `.srt` malformado, nome de projeto com acento e espaço, e a tela no
celular e só pelo teclado.

## Estilo

- JavaScript em módulos `.mjs`, sem build, comentários curtos em pt-BR
  explicando o *porquê* das decisões não óbvias.
- Interface em um único HTML, CSS próprio, SVG inline (sem emoji como
  ícone), tema claro/escuro e `prefers-reduced-motion` respeitados.
- Mensagens e documentação em português brasileiro.
- Nunca versione `projetos/`, `sons/`, vídeos gerados nem segredos —
  o `.gitignore` já cobre isso; não o enfraqueça.

## Relatando problema

Descreva: sistema e versão do Node/ffmpeg (`node --version`,
`ffmpeg -version`), o que você fez, o que esperava, o que aconteceu e o
registro detalhado da tela (ou a saída do terminal). Sem vídeo pessoal
anexado, por favor — um exemplo curto e sintético reproduz quase tudo.
