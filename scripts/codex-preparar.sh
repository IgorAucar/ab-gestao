#!/usr/bin/env bash
# Prepara um ambiente Linux (ex.: Codex na nuvem) para rodar e testar o AB Gestão.
# Uso: bash scripts/codex-preparar.sh
#
# O que faz:
#   1. instala o PostgreSQL se não houver e liga o serviço
#   2. cria o usuário "ab" (senha "ab", só local) e os bancos
#      ab_gestao (dados de exemplo), ab_gestao_teste e ab_gestao_e2e (testes)
#   3. cria um .env local se não existir
#   4. instala as dependências, aplica as migrações e coloca os dados de exemplo
#   5. instala o Chromium do Playwright (teste pelas telas)
set -euo pipefail
cd "$(dirname "$0")/.."

SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then SUDO="sudo"; fi

echo "==> Node: $(node --version)"

if ! command -v psql >/dev/null 2>&1; then
  echo "==> Instalando PostgreSQL"
  $SUDO apt-get update -y
  DEBIAN_FRONTEND=noninteractive $SUDO apt-get install -y postgresql postgresql-contrib
fi

echo "==> Ligando PostgreSQL"
if ! pg_isready -q -h localhost 2>/dev/null; then
  $SUDO service postgresql start || $SUDO pg_ctlcluster "$(ls /usr/lib/postgresql | sort -V | tail -1)" main start
fi
for _ in $(seq 1 30); do pg_isready -q -h localhost && break; sleep 1; done
pg_isready -h localhost

# Roda o psql como o usuário "postgres" (com ou sem sudo, conforme a máquina).
como_postgres() {
  if [ "$(id -u)" -eq 0 ]; then runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q "$@"
  else sudo -u postgres psql -v ON_ERROR_STOP=1 -q "$@"; fi
}

echo "==> Criando usuário e bancos"
como_postgres -c "DO \$\$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ab') THEN
    CREATE ROLE ab LOGIN PASSWORD 'ab' CREATEDB;
  END IF;
END \$\$;"
for BANCO in ab_gestao ab_gestao_teste ab_gestao_e2e; do
  if ! como_postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$BANCO'" | grep -q 1; then
    como_postgres -c "CREATE DATABASE $BANCO OWNER ab;"
  fi
done

if [ ! -f .env ]; then
  echo "==> Criando .env local"
  cat > .env <<'EOF'
DATABASE_URL=postgresql://ab:ab@localhost:5432/ab_gestao?schema=public
TEST_DATABASE_URL=postgresql://ab:ab@localhost:5432/ab_gestao_teste?schema=public
E2E_DATABASE_URL=postgresql://ab:ab@localhost:5432/ab_gestao_e2e?schema=public
UPLOAD_DIR=./uploads
EOF
fi

echo "==> Instalando dependências"
npm ci --no-audit --no-fund

set -a; . ./.env; set +a
E2E_DATABASE_URL="${E2E_DATABASE_URL:-postgresql://ab:ab@localhost:5432/ab_gestao_e2e?schema=public}"

echo "==> Aplicando migrações nos três bancos"
npx prisma migrate deploy
DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate deploy
DATABASE_URL="$E2E_DATABASE_URL" npx prisma migrate deploy

echo "==> Dados de exemplo (só se o banco estiver vazio)"
npm run dados:exemplo || echo "   (pulado: o banco já tinha dados)"

echo "==> Instalando o Chromium do Playwright"
npx playwright install --with-deps chromium || npx playwright install chromium

echo
echo "Pronto. Para conferir tudo: bash scripts/testar-tudo.sh"
