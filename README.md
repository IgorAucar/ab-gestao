# AB Gestão

Sistema de gestão financeira por contratos da **AB Manutenções e Reformas**.
O plano completo das etapas está em [`docs/PLANO.md`](docs/PLANO.md).

## Requisitos

- Node.js 20.9 ou mais novo (recomendado 22)
- Docker Desktop (para o PostgreSQL local) — ou um PostgreSQL 16 instalado

## Rodando na sua máquina

```bash
npm install                 # instala e gera o cliente do Prisma
cp .env.example .env        # no Windows (PowerShell): copy .env.example .env
npm run db:up               # sobe o PostgreSQL no Docker
npm run db:deploy           # aplica as migrações
npm run dev                 # abre em http://localhost:3000
```

Saúde da aplicação e do banco: http://localhost:3000/api/health

## Testes

```bash
npm test          # unitários; os de integração rodam se DATABASE_URL estiver definida
npm run typecheck
npm run build
```

No PowerShell, para incluir os testes de integração com o banco local:

```powershell
$env:DATABASE_URL="postgresql://ab:ab@localhost:5432/ab_gestao?schema=public"; npm test
```

O GitHub Actions roda tudo (migrações, build, tipos e testes com PostgreSQL) a cada push.

## Banco de dados

- Alterou `prisma/schema.prisma`? Gere a migração com `npm run db:migrate -- --name descricao`.
- Valores de dinheiro: `DECIMAL(14,2)` no banco e **centavos inteiros** no código (`src/lib/dinheiro.ts`).
