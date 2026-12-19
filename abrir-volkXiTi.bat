@echo off
chcp 65001 >nul
setlocal EnableExtensions
rem volkXiTi - abre a interface local (http://localhost:4610)
rem Equivalente ao abrir-volkXiTi.sh do Linux. Ctrl+C nesta janela desliga.
cd /d "%~dp0"
if not defined PORTA set "PORTA=4610"

where node >nul 2>nul
if errorlevel 1 goto :falta
where ffmpeg >nul 2>nul
if errorlevel 1 goto :falta

echo volkXiTi abrindo em http://localhost:%PORTA%
echo O navegador abre sozinho. Para desligar, aperte Ctrl+C nesta janela.
echo Se ja houver um volkXiTi aberto, abrir de novo so mostra a janela dele.
node "interface\servidor.mjs" %*
set "CODIGO=%ERRORLEVEL%"
if not "%CODIGO%"=="0" (
  echo.
  echo O volkXiTi fechou com erro ^(codigo %CODIGO%^). Veja a mensagem acima.
  echo Porta ocupada? Feche o outro programa ou rode:  set PORTA=4611
  echo e abra este arquivo de novo.
  pause
)
exit /b %CODIGO%

:falta
echo Falta Node ou ffmpeg. Rode primeiro:  instalar-volkXiTi.bat
echo Ele diz o comando exato para instalar o que falta.
pause
exit /b 1
