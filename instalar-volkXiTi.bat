@echo off
chcp 65001 >nul
setlocal EnableExtensions EnableDelayedExpansion
rem volkXiTi - instalador leve para Windows (idempotente, sem downloads de modelos)
rem Equivalente ao instalar-volkXiTi.sh do Linux. Zero dependencias npm.
cd /d "%~dp0"
echo == volkXiTi: conferindo a maquina ==
set "FALTANDO="

where node >nul 2>nul
if errorlevel 1 (
  echo [FALTA] Node.js nao encontrado no PATH.
  set "FALTANDO=1"
) else (
  for /f "tokens=*" %%v in ('node --version') do echo Node %%v
  for /f %%v in ('node -p "process.versions.node.split('.')[0]"') do set "NODE_MAIOR=%%v"
  if defined NODE_MAIOR if !NODE_MAIOR! LSS 20 (
    echo [ANTIGO] Seu Node e antigo; o volkXiTi pede Node 20+ ^(ideal 22 LTS^).
    set "FALTANDO=1"
  )
)

where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo [FALTA] ffmpeg nao encontrado no PATH.
  set "FALTANDO=1"
) else (
  for /f "tokens=*" %%v in ('ffmpeg -version 2^>nul ^| findstr /b /c:"ffmpeg version"') do echo %%v
)
where ffprobe >nul 2>nul
if errorlevel 1 (
  echo [FALTA] ffprobe nao encontrado ^(vem junto com o ffmpeg^).
  set "FALTANDO=1"
)

if defined FALTANDO (
  echo.
  echo Instale o que falta e rode este arquivo de novo:
  echo   Node.js 22 LTS:  winget install OpenJS.NodeJS.LTS
  echo                    ou baixe em https://nodejs.org
  echo   ffmpeg:          winget install Gyan.FFmpeg
  echo Depois de instalar, feche e reabra o terminal ^(para o PATH atualizar^)
  echo e de dois cliques neste arquivo outra vez.
  echo Nada foi instalado automaticamente por este script.
  goto :fim_erro
)

rem o motor precisa destes filtros/codec no ffmpeg (o build do Gyan ja traz)
for %%f in (ass drawtext loudnorm) do (
  ffmpeg -hide_banner -filters 2>nul | findstr /r /c:" %%f " >nul
  if errorlevel 1 (
    echo [FALTA] Seu ffmpeg nao tem o filtro "%%f" ^(necessario para legenda/volume^).
    echo Instale o ffmpeg completo:  winget install Gyan.FFmpeg
    goto :fim_erro
  )
)
ffmpeg -hide_banner -encoders 2>nul | findstr /c:"libx264" >nul
if errorlevel 1 (
  echo [FALTA] Seu ffmpeg nao tem o codec libx264 ^(necessario para exportar MP4^).
  echo Instale o ffmpeg completo:  winget install Gyan.FFmpeg
  goto :fim_erro
)

if not exist "fontes\montserrat-900.ttf" (
  echo Aviso: fontes\montserrat-900.ttf nao esta aqui ^(o clone do GitHub nao traz os .ttf^).
  echo Sem ela o volkXiTi usa uma fonte do Windows ^(Arial/Segoe UI^).
  echo Para a legenda original, baixe pelo proprio programa:
  echo   node motor\fontes.mjs --baixar "Montserrat" --peso 900
)

if not exist "projetos" mkdir "projetos"
if not exist "sons" mkdir "sons"
if not exist "projetos" (
  echo [ERRO] Nao consegui criar a pasta projetos\. Extraia o volkXiTi numa pasta sua,
  echo por exemplo Documentos\volkXiTi, nao numa pasta do sistema.
  goto :fim_erro
)

rem zero dependencias npm: nada para baixar aqui; so confere a sintaxe dos modulos
for %%f in ("interface\servidor.mjs") do node --check "%%~f" >nul 2>nul || goto :sintaxe
for %%f in ("motor\*.mjs") do node --check "%%~f" >nul 2>nul || goto :sintaxe

echo.
echo Pronto. Abra com dois cliques em:  abrir-volkXiTi.bat
echo Teste rapido no terminal:         node motor\gerar-exemplo.mjs
pause
exit /b 0

:sintaxe
echo [ERRO] Um modulo do volkXiTi nao passou na conferencia de sintaxe.
echo Baixe/clone de novo o projeto; se persistir, abra uma issue no GitHub.
goto :fim_erro

:fim_erro
echo.
pause
exit /b 1
