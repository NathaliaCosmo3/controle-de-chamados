@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Giacometi 3D - Conectar impressoras

echo.
echo GIACOMETI 3D - MONITORAMENTO DAS IMPRESSORAS
echo.
echo O app e os seus dados ficam online.
echo Esta janela faz a ponte entre as impressoras e o seu painel.
echo.
if not exist "giacometi_config.json" (
  echo Falta o arquivo giacometi_config.json.
  echo No app, abra Impressoras, Configurar conexao automatica,
  echo e clique em Gerar configuracao privada.
  echo Coloque o arquivo baixado nesta mesma pasta e abra CONECTAR novamente.
  echo.
  pause
  exit /b 1
)

set "GIACOMETI_PYTHON="
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
  if not errorlevel 1 set "GIACOMETI_PYTHON=py -3"
)
if not defined GIACOMETI_PYTHON (
  where python >nul 2>nul
  if not errorlevel 1 (
    python -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
    if not errorlevel 1 set "GIACOMETI_PYTHON=python"
  )
)
if not defined GIACOMETI_PYTHON (
  echo Este computador precisa de Python 3.10 ou superior.
  echo Instale pelo site oficial: https://www.python.org/downloads/windows/
  echo Depois abra este arquivo novamente.
  pause
  exit /b 1
)
if not exist "ambiente_giacometi\Scripts\python.exe" (
  echo Preparando ambiente do conector nesta pasta...
  %GIACOMETI_PYTHON% -m venv "ambiente_giacometi"
  if errorlevel 1 goto falha
)
"ambiente_giacometi\Scripts\python.exe" -c "import paho.mqtt.client" >nul 2>nul
if errorlevel 1 (
  echo Instalando o cliente de leitura MQTT...
  "ambiente_giacometi\Scripts\python.exe" -m pip install --disable-pip-version-check "paho-mqtt>=2,<3"
  if errorlevel 1 goto falha
)

echo.
echo 1 - Configurar os IPs e os codigos das impressoras
echo 2 - Testar e iniciar o monitoramento ja configurado
echo 3 - Sair
choice /c 123 /n /m "Escolha uma opcao: "
if errorlevel 3 exit /b 0
if errorlevel 2 goto testar
"ambiente_giacometi\Scripts\python.exe" giacometi_connector.py --setup
if errorlevel 1 goto falha
:testar
echo.
echo Testando as impressoras e o acesso ao painel...
"ambiente_giacometi\Scripts\python.exe" giacometi_connector.py --test
if errorlevel 1 (
  echo.
  echo Alguma conexao ainda precisa de ajuste. Confira o resultado acima.
  echo Abra CONECTAR novamente e escolha 1 para revisar os dados.
  pause
  exit /b 1
)
echo.
"ambiente_giacometi\Scripts\python.exe" giacometi_connector.py
pause
exit /b 0
:falha
echo.
echo Nao foi possivel concluir. Confira a mensagem acima.
echo Os seus dados no aplicativo continuam salvos online.
pause
exit /b 1
