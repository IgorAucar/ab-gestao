@echo off
setlocal EnableExtensions EnableDelayedExpansion
title AB Gestao - sistema local
cd /d "%~dp0"
echo.
echo ==============================================
echo   AB Gestao - abrindo o sistema no computador
echo ==============================================
echo.

where node >nul 2>nul || (echo [ERRO] Node.js nao encontrado. Instale em https://nodejs.org & pause & exit /b 1)
for /f "tokens=1 delims=v." %%a in ('node -v') do set NODEV=%%a
if !NODEV! LSS 20 (echo [ERRO] Node.js muito antigo. Instale a versao 22 em https://nodejs.org & pause & exit /b 1)

rem ---------- primeira vez: banco e configuracao ----------
if not exist ".env" (
  set "PSQL="
  for /f "delims=" %%p in ('where psql 2^>nul') do if not defined PSQL set "PSQL=%%p"
  if not defined PSQL for /d %%d in ("%ProgramFiles%\PostgreSQL\*") do if exist "%%d\bin\psql.exe" set "PSQL=%%d\bin\psql.exe"
  if not defined PSQL (echo [ERRO] PostgreSQL nao encontrado. & pause & exit /b 1)
  echo PostgreSQL encontrado: !PSQL!
  echo.
  set /p "PGSENHA=Digite a senha do usuario 'postgres' do seu PostgreSQL e tecle Enter: "
  set "PGPASSWORD=!PGSENHA!"
  "!PSQL!" -h localhost -U postgres -d postgres -tAc "SELECT 1" >nul 2>nul || (echo [ERRO] Nao consegui entrar no PostgreSQL com essa senha. Rode de novo. & pause & exit /b 1)
  "!PSQL!" -h localhost -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='ab_gestao'" | findstr 1 >nul || "!PSQL!" -h localhost -U postgres -d postgres -c "CREATE DATABASE ab_gestao" >nul
  for /f "delims=" %%s in ('node -e "process.stdout.write(encodeURIComponent(process.argv[1]))" "!PGSENHA!"') do set "SENHAURL=%%s"
  (
    echo DATABASE_URL="postgresql://postgres:!SENHAURL!@localhost:5432/ab_gestao?schema=public"
    echo UPLOAD_DIR="uploads"
    echo COOKIE_SECURE="false"
    echo AGENDADOR_INTERNO="false"
  ) > .env
  echo Configuracao criada.
  set "PRIMEIRA=1"
)

rem ---------- dependencias ----------
if not exist "node_modules\.bin\next.cmd" (
  echo.
  echo Instalando o sistema (so na primeira vez, alguns minutos^)...
  call npm ci --no-audit --no-fund || (echo [ERRO] Falha ao instalar. & pause & exit /b 1)
)

echo.
echo Atualizando o banco...
call npx prisma migrate deploy || (echo [ERRO] Falha no banco. Confira se o PostgreSQL esta ligado. & pause & exit /b 1)

if defined PRIMEIRA (
  echo.
  choice /c SN /m "Carregar DADOS DE EXEMPLO (contrato DNIT, servicos, contas)"
  if !errorlevel! EQU 1 call npm run dados:exemplo
)

rem ---------- build (refaz se o codigo mudou) ----------
for /f "delims=" %%h in ('git rev-parse HEAD 2^>nul') do set "VERSAO=%%h"
if not defined VERSAO set "VERSAO=sem-git"
set "VERSAO_BUILD="
if exist ".next\versao.txt" set /p VERSAO_BUILD=<".next\versao.txt"
if not exist ".next\BUILD_ID" set "VERSAO_BUILD="
if not "!VERSAO_BUILD!"=="!VERSAO!" (
  echo.
  echo Preparando o sistema (alguns minutos^)...
  call npm run build || (echo [ERRO] Falha ao preparar. & pause & exit /b 1)
  >".next\versao.txt" echo !VERSAO!
)

echo.
echo ==============================================
echo   Sistema no ar: http://localhost:3000
echo   Para desligar, feche esta janela.
echo ==============================================
start "" http://localhost:3000
call npm run start
pause
