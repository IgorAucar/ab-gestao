# AB Gestão: instruções para agentes de código (Codex e outros)

Este arquivo é lido pelo Codex. O `CLAUDE.md` tem o mesmo contexto para o Claude
Code; **se mudar uma regra aqui, mude lá também.** Leia antes de qualquer coisa:
`docs/PLANO.md` (etapas e o que falta), `DESIGN.md` (regras visuais) e este arquivo.

## O que é o sistema

Sistema web de **gestão financeira por contratos** da **AB Manutenções e
Reformas** (Manaus/AM). Substitui planilhas: cada contrato tem serviços,
cobranças mensais (medições), contas a pagar, pagamentos da equipe, lembretes e
painel financeiro. Primeiro contrato: **DNIT, limite R$ 900.000 em 20 meses**.
O sistema ainda não está em uso real: todos os dados do banco são de exemplo.

## Quem usa (perfis em `src/dominio/permissoes.ts`)

| Pessoa | Perfil | O que faz |
|---|---|---|
| Neto | ADMIN | tudo: contratos, aprova custos, define o preço final, fecha medição, nota, recebimentos, contas, equipe, painel |
| Bruno | OPERACIONAL | registra serviços (pelo celular, com fotos), cotações e mão de obra, autorização da fiscal |
| Carol | ORCAMENTO | orçamento inicial do serviço e o cálculo anexado |
| Josy | RH | vê os pagamentos da equipe |

Logins de exemplo (só dados de teste, criados por `npm run dados:exemplo`):
`neto@ab.com / senha-do-neto`, `bruno@ab.com / senha-do-bruno`,
`carol@ab.com / senha-da-carol`, `josy@ab.com / senha-da-josy`.

## Regras de negócio que NÃO podem quebrar

- **Preço final, lucro, saldo, medições e contas a pagar: só o ADMIN vê.** O
  filtro é feito na camada de dados (`src/nucleo/*`), não só na tela. Esconder um
  campo só no HTML não basta: a função do núcleo não pode devolver o dado.
- **O ADMIN define o preço final manualmente** (não é percentual sobre custo).
- **O saldo do contrato só cai quando a medição é FECHADA.** Medição em montagem
  não mexe no saldo. Não deixa cobrar acima do limite nem o mesmo serviço duas vezes.
- Caminho do serviço: registro (Bruno) → orçamento (Carol) → aprovação + valor
  final (Neto) → autorização da fiscal (Bruno) → medição fechada → nota → recebimento.
- Custo que muda depois de aprovado vira pendência e só vale após aprovação do Neto.
- A nota fiscal é emitida **fora do sistema**: o Neto envia o valor, recebe a
  nota, guarda no sistema e registra o recebimento.
- Custo do serviço = contas a pagar ligadas a ele (pelo valor **pago**, se paga) +
  custos aprovados que ainda não viraram conta (estimativa).
- Painel financeiro: **lucro no caixa** (recebido − pago) em destaque; botão de PDF.
- Pagamentos fixos da equipe: Bruno no 5º dia útil e no dia 20; Carol e Josy no
  5º dia útil. 5º dia útil pela CLT (sábado conta; se cair no sábado, paga na
  sexta). Dia 20 em fim de semana/feriado → próximo dia útil. Feriados em
  `src/dominio/calendario.ts`.
- Lembretes: 7 dias antes, 1 dia antes, no dia e atrasadas; param quando a conta
  é paga. WhatsApp só para ADMIN; sem credenciais fica em "modo de teste".
- Envio de arquivos: vários arquivos por campo (`src/componentes/CampoArquivos.tsx`),
  15 MB por arquivo e 45 MB por envio (`src/dominio/arquivos.ts`).

## Tecnologia e organização

Next.js 15 (App Router, server actions, TypeScript) · PostgreSQL · Prisma 6 ·
Vitest · Playwright · pdf-lib · lucide-react. Sem biblioteca de UI: CSS próprio
em `src/app/globals.css` com os tokens do `DESIGN.md` (`--cor-*`, `--esp-*`,
`--raio-*`, `--tipo-*`). Pensado para celular.

- `src/dominio/` regras puras (sem banco), com testes `*.test.ts` ao lado
- `src/nucleo/` casos de uso com banco; **toda função confere permissão**
- `src/app/(app)/` telas e server actions; `src/lib/` utilitários
- `prisma/schema.prisma` + `prisma/migrations/`
- `tests/integration/` testes com PostgreSQL real; `e2e/` teste pelas telas

Convenções:
- **Dinheiro em centavos inteiros** no código (`src/lib/dinheiro.ts`); `DECIMAL(14,2)` no banco.
- Datas no fuso de Manaus (`src/lib/datas.ts`); campos só-data em UTC meia-noite.
- Erros para o usuário: `ErroRegra` / `ErroPermissao` (`src/lib/erros.ts`).
- Textos da interface, comentários e mensagens de commit **em português**, com
  palavras simples (veja a seção "Textos" do `DESIGN.md`).
- Sem estilo inline; controles com pelo menos 44px de altura; não criar `loading.tsx`.
- Mudou o schema? Crie a migração com `npx prisma migrate dev --name descricao`.

## Como preparar e testar

Ambiente Linux (Codex na nuvem): rode uma vez **`bash scripts/codex-preparar.sh`**.
Ele instala o PostgreSQL se faltar, cria o usuário `ab` e três bancos
(`ab_gestao`, `ab_gestao_teste`, `ab_gestao_e2e`), escreve um `.env` local,
instala as dependências, aplica as migrações, coloca os dados de exemplo e
instala o Chromium do Playwright.

Para conferir tudo de uma vez: **`bash scripts/testar-tudo.sh`**. Ele roda, em ordem:

1. `npm run typecheck`
2. `npm test` (unitários + integração no banco `ab_gestao_teste`)
3. `npm run build`
4. `npx playwright test` (telas, no banco `ab_gestao_e2e`, zerado antes)

Passos soltos:
- Back-end: `npm run typecheck` e `npm test`. Um arquivo: `npx vitest run src/dominio/servico.test.ts`.
- Front-end: `npm run build` e depois `npx playwright test`. O teste sobe o
  sistema sozinho na porta 3000; a porta precisa estar livre.
- Ver as telas: `npm run dados:exemplo` (só com o banco vazio) e `npm run start`.

**Segurança dos bancos:** os testes apagam tudo do banco que usam. Nunca aponte
`TEST_DATABASE_URL` nem o banco do teste de telas para o banco com dados
(`DATABASE_URL`). O `testar-tudo.sh` recusa se forem iguais.

## Regra de trabalho

1. Cada melhoria em **branch própria**, com commits pequenos e mensagem clara em português.
2. **Toda regra nova vem com teste.** Correção de erro vem com um teste que
   falhava antes. Não apague nem afrouxe teste para fazer passar.
3. Só termine com `bash scripts/testar-tudo.sh` passando inteiro.
4. Não mude regras de negócio por conta própria. Se achar que uma regra está
   errada, descreva no resumo final em vez de mudar.
5. Não commite `.env`, senhas, `uploads/` nem `test-results/`.
6. No fim, resuma em português simples, sem jargão: o que mudou, por quê e como testar.
