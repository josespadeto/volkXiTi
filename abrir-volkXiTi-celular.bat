@echo off
chcp 65001 >nul
setlocal EnableExtensions
rem volkXiTi - modo celular: o telefone controla, este PC renderiza.
rem Mostra o endereco da rede local e o codigo de pareamento nesta janela.
rem Ctrl+C desliga. Use so na sua rede Wi-Fi ou pelo Tailscale;
rem nunca abra esta porta no roteador para a internet.
cd /d "%~dp0"
if not defined PORTA set "PORTA=4610"

where node >nul 2>nul
if errorlevel 1 goto :falta
where ffmpeg >nul 2>nul
if errorlevel 1 goto :falta

echo volkXiTi em modo celular abrindo em http://localhost:%PORTA%
echo O endereco para o celular e o codigo de pareamento aparecem abaixo.
echo Para desligar, aperte Ctrl+C nesta janela.
node "interface\servidor.mjs" --celular %*
set "CODIGO=%ERRORLEVEL%"
if not "%CODIGO%"=="0" (
  echo.
  echo O volkXiTi fechou com erro ^(codigo %CODIGO%^). Veja a mensagem acima.
  echo Ja havia um volkXiTi aberto sem modo celular? Feche aquela janela
  echo com Ctrl+C e abra este arquivo de novo.
  pause
)
exit /b %CODIGO%

:falta
echo Falta Node ou ffmpeg. Rode primeiro:  instalar-volkXiTi.bat
echo Ele diz o comando exato para instalar o que falta.
pause
exit /b 1
