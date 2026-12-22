# AB Gestão — contexto do projeto

Sistema web de **gestão financeira por contratos** feito para a **AB Manutenções e
Reformas** (Manaus/AM). Substitui as planilhas: cada contrato tem sua área, com
serviços, cobranças mensais (medições), contas a pagar, pagamentos da equipe,
lembretes e painel financeiro. Primeiro contrato: **DNIT — limite R$ 900.000 em
20 meses**. Outros contratos (ex.: SEMED) podem entrar depois.

O desenvolvedor (Igor) vende o sistema para o cliente; o **Neto** é o
administrador do lado do cliente. Proposta original: `docs/` e o PDF na pasta
`AB-servicos`. Plano por etapas e status: **`docs/PLANO.md`** (leia primeiro).
O Codex usa o **`AGENTS.md`** (mesmo contexto; se mudar uma regra aqui, mude lá
também) e os pedidos prontos de `docs/CODEX.md`. Conferir tudo de uma vez:
`bash scripts/testar-tudo.sh`.

## Quem usa (perfis em `src/dominio/permissoes.ts`)

| Pessoa | Perfil | O que faz |
|---|---|---|
| Neto | ADMIN | tudo: contratos, aprova custos, define o preço final, fecha medição, nota, recebimentos, contas, equipe, painel |
| Bruno | OPERACIONAL | registra serviços (pelo celular, com fotos), cotações e mão de obra, autorização da fiscal do DNIT |
| Carol (às vezes escrita "Karol") | ORCAMENTO | orçamento inicial do serviço e o cálculo anexado |
| Josy | RH | vê os pagamentos da equipe (acesso ainda a confirmar com o cliente) |

## Regras de negócio que NÃO podem quebrar

- **Preço final, lucro, saldo, medições e contas a pagar: só o ADMIN vê.** O
  filtro é feito na camada de dados (`src/nucleo/*`), não só na tela.
- **O ADMIN define o preço final manualmente** (não é percentual sobre custo).
- **O saldo do contrato só cai quando a medição é FECHADA.** Medição em montagem
  não mexe no saldo. Não deixa cobrar acima do limite nem o mesmo serviço duas vezes.
- Caminho do serviço: registro (Bruno) → orçamento (Carol) → aprovação + valor
  final (Neto) → autorização da fiscal (Bruno) → medição fechada → nota → recebimento.
- Custo que muda depois de aprovado vira pendência e só vale após aprovação do Neto.
- A nota fiscal é emitida **fora do sistema** por uma empresa acima do Neto: ele
  envia o valor, recebe a nota, guarda no sistema e registra o recebimento.
- Custo do serviço = contas a pagar ligadas a ele (pelo valor **pago**, se paga) +
  custos aprovados que ainda não viraram conta (estimativa).
- Painel financeiro: **lucro no caixa** (recebido − pago) em destaque; botão de PDF.
- Pagamentos fixos da equipe (salários são do contrato DNIT): Bruno no 5º dia útil
  e no dia 20; Carol e Josy no 5º dia útil. 5º dia útil pela CLT (sábado conta; se
  cair no sábado, paga na sexta). Dia 20 em fim de semana/feriado → próximo dia útil.
  Feriados nacionais, do Amazonas e de Manaus em `src/dominio/calendario.ts`.
  *(Regra do sábado e Carnaval como dia sem banco: a confirmar com o cliente.)*
- Lembretes: 7 dias antes, 1 dia antes, no dia e atrasadas; param quando a conta é
  paga. No WhatsApp (só ADMIN que pediu), via Cloud API oficial; sem credenciais o
  sistema fica em "modo de teste" (`docs/WHATSAPP.md`).
- Começa sem os dados das planilhas antigas: o cliente alimenta depois.

## Tecnologia

Next.js 15 (App Router, server actions, TypeScript) · PostgreSQL · Prisma 6 ·
Vitest · Playwright · pdf-lib. Sem biblioteca de UI: CSS próprio em
`src/app/globals.css`, tons de azul, regras em `DESIGN.md`; status: verde pago, amarelo vencendo,
vermelho atrasado, azul em andamento. Pensado para funcionar bem no celular.

Organização:
- `src/dominio/` regras puras (sem banco), com testes ao lado
- `src/nucleo/` casos de uso com banco; **toda função confere permissão**
- `src/app/(app)/` telas e server actions; `src/lib/` utilitários
- `prisma/schema.prisma` + `prisma/migrations/`
- `tests/integration/` testes com PostgreSQL real; `e2e/` teste pelas telas

Convenções:
- **Dinheiro em centavos inteiros** no código (`src/lib/dinheiro.ts`); `DECIMAL(14,2)` no banco.
- Datas no fuso de Manaus (`src/lib/datas.ts`); campos só-data em UTC meia-noite.
- Erros para o usuário: `ErroRegra` / `ErroPermissao` (`src/lib/erros.ts`).
- Textos da interface e mensagens de commit em português.

## Como rodar

- Windows: dois cliques em `ABRIR-SISTEMA.bat` (cria o banco, instala, abre
  http://localhost:3000). A senha do PostgreSQL é pedida por
  `scripts/configurar-banco.ps1` (escondida, aceita qualquer símbolo). Dados de exemplo: `npm run dados:exemplo` (banco vazio).
  Logins de exemplo: neto@ab.com / senha-do-neto (e bruno, carol, josy).
- Desenvolvimento: `npm run dev`. Mudou o schema? `npx prisma migrate dev --name descricao`.
- Produção: Docker em VPS — `docs/PUBLICAR.md` (`compose.producao.yml`: app,
  banco, HTTPS automático, backup diário).

## Regra de trabalho (combinada com o Igor)

1. Trabalhar por etapas, em branch própria; commit a cada parte com mensagem clara.
2. Toda regra nova vem com teste. Antes de commitar: `npm run typecheck`,
   `npm test` (com `TEST_DATABASE_URL` apontando para um banco **só de teste**:
   `npm run db:teste`) e, quando mexer em tela, `npm run build` + `npm run test:e2e`.
3. CI no GitHub (`.github/workflows/ci.yml`) roda tudo e sobe o pacote de produção.
4. Ao mexer em telas, abrir no navegador e conferir (computador e celular).
5. Explicar as mudanças ao Igor em português simples, sem jargão.

Repositório: https://github.com/IgorAucar/ab-gestao (branch `main` = versão atual).
