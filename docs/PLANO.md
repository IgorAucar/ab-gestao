# Plano de etapas — AB Gestão

Sistema web de gestão financeira por contratos da AB Manutenções e Reformas.
Primeiro contrato: DNIT (limite R$ 900.000 em 20 meses).

**Stack:** Next.js (App Router, TypeScript) · PostgreSQL · Prisma · Vitest.

## Regra de cada etapa

1. Trabalhar em uma branch `etapa-N` (ou subetapas `etapa-N-x`).
2. Toda regra de negócio nova vem com teste automatizado.
3. Antes de commitar: `npm run build`, `npm run typecheck` e `npm test` passando.
4. Commit com mensagem clara (`etapa N: ...`) e push; o CI do GitHub roda
   migrações + build + tipos + testes contra um PostgreSQL real.
5. Só passa para a próxima etapa com o CI verde e o teste manual combinado.

## Etapa 0 — Fundação ✅

- Projeto Next.js + TypeScript, PostgreSQL via docker-compose, Prisma.
- Migração inicial: `Usuario` (papéis ADMIN, OPERACIONAL, ORCAMENTO, RH) e `Contrato`.
- Utilitários de dinheiro em centavos (sem erro de arredondamento).
- Rota `/api/health` (aplicação + banco).
- Testes unitários e de integração; CI no GitHub Actions.

## Etapa 1 — Serviços e contratos

- Login com usuário e senha; permissões por papel (preço final e lucro só para ADMIN).
- Cadastro de contratos; saldo do contrato em destaque.
- Ficha do serviço: registro (Bruno), orçamento + cálculo anexado (Carol),
  cotações das lojas e mão de obra, autorização da fiscal, aprovação de custos (Neto),
  preço final definido manualmente pelo ADM.
- Anexos (fotos, propostas, orçamentos).
- Medição mensal: junta serviços autorizados, mostra o total antes de confirmar;
  saldo só cai no **fechamento**; bloqueia cobrar acima do limite e cobrar o mesmo serviço duas vezes.
- Mudança de custo durante a obra passa por nova aprovação do ADM.

## Etapa 2 — Financeiro

- Contas a pagar (boletos, lojas, terceirizados, equipe, gasolina, alimentação), com comprovante.
- Despesa ligada a serviço → custo e lucro por serviço.
- Pagamentos fixos da equipe gerados todo mês: Bruno (5º dia útil e dia 20),
  Carol e Josy (5º dia útil); feriados do Amazonas e de Manaus; ajuste por mês.
- Lembretes no sistema 7 dias e 1 dia antes; param quando paga.
- Nota fiscal recebida (emitida fora do sistema), recebimentos, cobranças esperando nota.
- Painel do contrato: entrou, falta receber, gasto.

## Etapa 3 — WhatsApp

- Lembretes de vencimento no WhatsApp do Neto (conta comercial do WhatsApp do cliente).

## Pendências do cliente

- Logotipo da AB.
- Valores dos pagamentos fixos (podem ser lançados depois no sistema).
- Confirmar acesso da Josy.
- Número e conta comercial do WhatsApp (Etapa 3).
