@echo off
chcp 65001 >nul
setlocal EnableExtensions EnableDelayedExpansion
rem volkXiTi - atualizacao simples: se for clone git, puxa; senao orienta baixar o zip novo.
rem Nunca mexe em projetos\ nem em sons\ (seus arquivos ficam).
cd /d "%~dp0"

if exist ".git" (
  where git >nul 2>nul
  if errorlevel 1 (
    echo [FALTA] git nao encontrado no PATH.
    echo Instale com:  winget install Git.Git
    echo ou baixe em https://git-scm.com - depois rode este arquivo de novo.
    pause
    exit /b 1
  )
  set "SUJO="
  for /f "tokens=*" %%l in ('git status --porcelain -- . ":(exclude)projetos" ":(exclude)sons" 2^>nul') do set "SUJO=1"
  if defined SUJO (
    echo Ha alteracoes locais no codigo; nao vou atualizar por cima.
    echo Guarde suas alteracoes ^(git stash^) ou baixe o zip novo numa pasta separada.
    pause
    exit /b 1
  )
  git pull --ff-only
  if errorlevel 1 (
    echo.
    echo A atualizacao nao entrou ^(veja o erro do git acima^).
    echo Seus projetos\ e sons\ nao foram mexidos.
    pause
    exit /b 1
  )
) else (
  echo Esta copia veio de zip. Baixe o volkXiTi novo em
  echo https://github.com/josespadeto/volkXiTi e extraia por cima,
  echo sem apagar as pastas projetos\ e sons\.
)

call "%~dp0instalar-volkXiTi.bat"
exit /b %ERRORLEVEL%
