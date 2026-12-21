# Configura o banco do AB Gestao no arquivo .env (usado pelo ABRIR-SISTEMA.bat).
# A senha do PostgreSQL e digitada escondida e guardada codificada, entao funciona
# com qualquer simbolo (inclusive ! % & ^).
$ErrorActionPreference = 'Stop'
$pasta = Split-Path -Parent $PSScriptRoot
$envArq = Join-Path $pasta '.env'

$psql = Get-Command psql -ErrorAction SilentlyContinue | ForEach-Object { Get-Item $_.Source }
if (-not $psql) {
  # Pasta padrao do instalador; a versao mais nova primeiro (18 antes de 9).
  $psql = Get-ChildItem "$env:ProgramFiles\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending | Select-Object -First 1
}
if (-not $psql) { Write-Host 'PostgreSQL nao encontrado.' -ForegroundColor Red; exit 1 }

$seg = Read-Host "Digite a senha do usuario 'postgres' e tecle Enter" -AsSecureString
$senha = [Runtime.InteropServices.Marshal]::PtrToStringBSTR(
  [Runtime.InteropServices.Marshal]::SecureStringToBSTR($seg))

$env:PGPASSWORD = $senha
& $psql.FullName -h localhost -U postgres -d postgres -tAc 'SELECT 1' *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Senha errada: o PostgreSQL nao aceitou. Rode de novo.' -ForegroundColor Red
  Remove-Item Env:PGPASSWORD; exit 1
}
$existe = & $psql.FullName -h localhost -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='ab_gestao'"
if ("$existe".Trim() -ne '1') {
  & $psql.FullName -h localhost -U postgres -d postgres -c 'CREATE DATABASE ab_gestao' *> $null
  Write-Host 'Banco ab_gestao criado.'
}
Remove-Item Env:PGPASSWORD

$url = 'DATABASE_URL="postgresql://postgres:' + [Uri]::EscapeDataString($senha) +
  '@localhost:5432/ab_gestao?schema=public"'
$linhas = @()
if (Test-Path $envArq) { $linhas = Get-Content $envArq | Where-Object { $_ -notmatch '^DATABASE_URL=' } }
else { $linhas = @('UPLOAD_DIR="uploads"', 'COOKIE_SECURE="false"', 'AGENDADOR_INTERNO="false"') }
$conteudo = (@($url) + $linhas) -join "`r`n"
[IO.File]::WriteAllText($envArq, $conteudo + "`r`n", (New-Object Text.UTF8Encoding $false))
$senha = $null
Write-Host 'Pronto! Senha conferida e guardada. Pode continuar.' -ForegroundColor Green
