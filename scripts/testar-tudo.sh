#!/usr/bin/env bash
# Confere o sistema inteiro: tipos, testes de regra e de banco, build e o teste pelas telas.
# Uso: bash scripts/testar-tudo.sh
# Só termine uma mudança com este script passando inteiro.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then set -a; . ./.env; set +a; fi

: "${DATABASE_URL:?Defina DATABASE_URL no .env}"
: "${TEST_DATABASE_URL:?Defina TEST_DATABASE_URL no .env (banco só de teste)}"
# Banco do teste pelas telas: E2E_DATABASE_URL, ou o de teste com o nome trocado para ab_gestao_e2e.
E2E_DATABASE_URL="${E2E_DATABASE_URL:-${TEST_DATABASE_URL/\/ab_gestao_teste/\/ab_gestao_e2e}}"

# Os testes apagam os bancos que usam: nunca podem ser o banco com dados.
if [ "$TEST_DATABASE_URL" = "$DATABASE_URL" ] || [ "$E2E_DATABASE_URL" = "$DATABASE_URL" ] \
   || [ "$E2E_DATABASE_URL" = "$TEST_DATABASE_URL" ]; then
  echo "ERRO: DATABASE_URL, TEST_DATABASE_URL e E2E_DATABASE_URL precisam ser bancos diferentes." >&2
  exit 1
fi
case "$E2E_DATABASE_URL" in
  *e2e*) ;;
  *) echo "ERRO: o banco do teste pelas telas precisa ter 'e2e' no nome." >&2; exit 1 ;;
esac

etapa() { echo; echo "==> $1"; }

etapa "1/4 Checagem de tipos"
npm run typecheck

etapa "2/4 Testes de regra e de banco"
npm test

etapa "3/4 Build"
npm run build

etapa "4/4 Teste pelas telas"
# O teste começa pela configuração inicial: o banco e2e precisa estar atualizado e vazio.
DATABASE_URL="$E2E_DATABASE_URL" npx prisma migrate deploy >/dev/null
npx prisma db execute --url "$E2E_DATABASE_URL" --stdin <<'SQL'
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT tablename FROM pg_tables
           WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations' LOOP
    EXECUTE format('TRUNCATE TABLE %I CASCADE', t);
  END LOOP;
END $$;
SQL
UPLOADS_TESTE="$(mktemp -d)"
# CI=1: falha se a porta 3000 estiver ocupada, em vez de usar um sistema já ligado
# (que poderia estar no banco com dados).
CI=1 DATABASE_URL="$E2E_DATABASE_URL" UPLOAD_DIR="$UPLOADS_TESTE" npx playwright test
rm -rf "$UPLOADS_TESTE"

echo
echo "Tudo passou."
