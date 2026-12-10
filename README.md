# AB Gestão

Sistema de gestão financeira por contratos da **AB Manutenções e Reformas**.
O plano completo das etapas está em [`docs/PLANO.md`](docs/PLANO.md).

## Requisitos

- Node.js 20.9 ou mais novo (recomendado 22)
- Docker Desktop (para o PostgreSQL local) — ou um PostgreSQL 16 instalado

## Publicar (produção)

Pacote completo em Docker (aplicação, banco, HTTPS e backup): veja
[`docs/PUBLICAR.md`](docs/PUBLICAR.md).

## Rodando na sua máquina

```bash
npm install                 # instala e gera o cliente do Prisma
cp .env.example .env        # no Windows (PowerShell): copy .env.example .env
npm run db:up               # sobe o PostgreSQL no Docker
npm run db:deploy           # aplica as migrações
npm run dev                 # abre em http://localhost:3000
```

No primeiro acesso o sistema abre a **configuração inicial** para criar o
administrador (Neto). Os demais usuários são criados por ele em **Usuários**.

Para testar pelo celular na mesma rede (`http://IP-do-computador:3000`) com
`npm run build && npm start`, defina `COOKIE_SECURE=false` no `.env`
(em produção, com HTTPS, deixe sem).

Saúde da aplicação e do banco: http://localhost:3000/api/health

## Testes

```bash
npm run db:teste  # (uma vez) cria/zera o banco de TESTE definido em TEST_DATABASE_URL
npm test          # unitários + integração (a integração só roda com TEST_DATABASE_URL)
npm run typecheck
npm run build
```

Os testes de integração **apagam tudo** no banco de teste, por isso ele é
separado (`ab_gestao_teste`). O script recusa usar o mesmo banco do `DATABASE_URL`.

Teste de ponta a ponta (navegador), com um banco vazio só para ele:

```bash
npx playwright install chromium   # uma vez
npm run build
npm run test:e2e                  # usa o DATABASE_URL do ambiente: aponte para um banco vazio
```

O GitHub Actions roda tudo a cada push: migrações, build, tipos, testes
unitários e de integração com PostgreSQL e o teste de ponta a ponta.

## Capturas das telas

A cada push, o teste de ponta a ponta salva capturas do painel financeiro,
contas a pagar, equipe e medição. Elas ficam no GitHub em **Actions → (rodada)
→ Artifacts → telas**.

## Avisos no WhatsApp

Sem configuração, o sistema fica em modo de teste (avisos "simulados" na tela
WhatsApp). Para ligar a conta comercial do WhatsApp, siga
[`docs/WHATSAPP.md`](docs/WHATSAPP.md).

## Anexos

Fotos, cotações e PDFs ficam na pasta `UPLOAD_DIR` (padrão `uploads/`, fora
do Git), até 15 MB cada. Na hospedagem, essa pasta precisa ser permanente
(ou troque `src/lib/armazenamento.ts` por um armazenamento externo).

## Banco de dados

- Alterou `prisma/schema.prisma`? Gere a migração com `npm run db:migrate -- --name descricao`.
- Valores de dinheiro: `DECIMAL(14,2)` no banco e **centavos inteiros** no código (`src/lib/dinheiro.ts`).

## Rodar no Windows com dois cliques

Com Node.js 22 e PostgreSQL instalados, dê dois cliques em **`ABRIR-SISTEMA.bat`**.
Na primeira vez ele pede a senha do usuário `postgres`, cria o banco `ab_gestao`,
instala tudo, oferece carregar **dados de exemplo** e abre `http://localhost:3000`.
Nas próximas vezes só liga o sistema (e refaz o preparo se o código mudou).
