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

## Etapa 0 — Fundação ✅ (na `main`)

- Projeto Next.js + TypeScript, PostgreSQL via docker-compose, Prisma.
- Migração inicial: `Usuario` (papéis ADMIN, OPERACIONAL, ORCAMENTO, RH) e `Contrato`.
- Utilitários de dinheiro em centavos (sem erro de arredondamento).
- Rota `/api/health` (aplicação + banco).
- Testes unitários e de integração; CI no GitHub Actions.

## Etapa 1 — Serviços e contratos ✅ (branch `etapa-1`)

Cobre os passos 1 a 5 do caminho do serviço da proposta.

- **1.1 Acesso:** login com e-mail e senha (scrypt), sessão em cookie httpOnly,
  configuração inicial do primeiro ADMIN, cadastro de usuários pelo ADMIN
  (perfil, desativar, redefinir senha), permissões em `src/dominio/permissoes.ts`.
- **1.2 Núcleo:** contratos com saldo; ficha do serviço (registro → orçamento →
  aprovação e valor final → autorização da fiscal); custos com aprovação (mudança
  de custo aprovado passa por nova aprovação); anexos; histórico; medição com
  prévia, saldo só no fechamento, bloqueio acima do limite e de cobrança dupla.
- **1.3 Telas:** início com "precisa de atenção" por perfil, contrato, novo
  serviço (com fotos, pensado para o celular), ficha do serviço, medição,
  usuários; atalho na tela do celular (manifesto).
- **Testes:** unitários, integração com PostgreSQL e teste de ponta a ponta
  com navegador percorrendo o caminho completo (DNIT 900 mil → 820 mil).

Regras de visibilidade: preço final, lucro, saldo, medições → só ADMIN.
Bruno e Carol veem orçamento e custos. RH ainda não acessa serviços.

Fica para depois (anotado): limite de tentativas de login; armazenamento
externo de anexos se a hospedagem não tiver disco permanente.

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
