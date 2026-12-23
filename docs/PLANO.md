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

Login com limite de erros em uma janela de 15 minutos: 5 na mesma conta a partir
do mesmo lugar, 30 do mesmo lugar em qualquer conta e 50 na conta somando todos os
lugares. Assim, quem erra de fora não tranca o dono da conta. O lugar só é
conhecido na publicação com Caddy; sem ele, vale o limite de 5 por conta.
Fica para depois o armazenamento externo de anexos se a hospedagem não tiver disco permanente.

## Etapa 2 — Financeiro ✅ (branch `etapa-2`)

Cobre os passos 6 a 8 do caminho do serviço (nota, recebimento, pagamentos).

- **2.1 Contas a pagar** (só ADMIN): lista única com as categorias da proposta
  (lojas/material, mão de obra, terceirizados, equipe, gasolina, alimentação,
  boletos), vencimento, pagamento com data, valor pago e comprovante, boleto
  anexado. Conta pode ser ligada a um serviço e ao custo aprovado que paga
  ("Gerar conta a pagar" na ficha). Custo do serviço = contas ligadas (pelo
  valor pago, se paga) + custos aprovados que ainda não viraram conta.
- **Lembretes no sistema:** 7 dias antes, 1 dia antes, no dia e atrasadas;
  param quando a conta é paga. ADMIN vê tudo; RH vê a equipe; cada pessoa vê
  o próprio pagamento. Contador no topo (vermelho se houver atrasada).
- **2.2 Pagamentos da equipe:** pagamento fixo por pessoa e regra; a conta de
  cada mês é criada sozinha. 5º dia útil pela CLT (sábado conta; se cair no
  sábado, paga na sexta); dia 20 vai para o próximo dia útil. Feriados
  nacionais, do Amazonas (5/9) e de Manaus (24/10, 8/12, Corpus Christi);
  Carnaval tratado como dia sem banco. Ajuste só de um mês; mudança de valor
  vale daqui para frente.
- **2.3 Nota e recebimento:** depois de fechar a medição — enviar valor à
  empresa da nota → guardar a nota → registrar o valor recebido (com retenção).
- **Painel financeiro** por período, com destaque para o **lucro no caixa**
  (recebido − pago), lucro previsto, a receber por etapa, gastos por tipo,
  gráfico mês a mês, serviços com mais lucro e com prejuízo, alertas, e
  **Exportar PDF**.

A confirmar com o cliente: regra do 5º dia útil (contando o sábado, como na
CLT) e se o Carnaval deve contar como dia sem pagamento.

## Etapa 3 — WhatsApp ✅ (branch `etapa-3`) — falta só a conta do cliente

- Aviso no WhatsApp 7 dias antes e 1 dia antes de cada conta em aberto, para
  os administradores que cadastraram o WhatsApp e marcaram "receber avisos"
  (hoje: Neto). Conta paga para de avisar. Nunca repete um aviso; envio
  recusado é tentado de novo até 3 vezes. Sem conexão, tenta até a internet voltar.
  Envio em dúvida não é repetido e vira um alerta no Início do ADMIN.
- API oficial do WhatsApp (Cloud API da Meta), com mensagem de modelo
  aprovado. Sem as credenciais, **modo de teste**: os avisos aparecem na tela
  WhatsApp como "simulados", sem envio.
- Tela WhatsApp (ADMIN): situação, quem recebe, mensagem de teste, "verificar
  agora", histórico dos avisos e o texto do modelo para cadastrar na Meta.
- Disparo: agendador interno (`AGENDADOR_INTERNO=true`) ou agendador externo
  chamando `/api/tarefas/avisos-whatsapp` com a chave `TAREFAS_CHAVE`.
- Passo a passo para ligar a conta: [`docs/WHATSAPP.md`](WHATSAPP.md).

## Revisão geral ✅ (branch `revisao-geral`)

Revisão de todo o sistema (regras, telas e coerência entre os dois):

- **Custo contado em dobro:** quando um custo que já virou conta a pagar era
  alterado, o serviço somava a conta antiga e o custo novo. Agora a conta passa
  para o custo novo (e, se ainda não foi paga, acompanha o valor novo).
- **Pagamento fixo reativado** não cria mais contas "atrasadas" dos meses em
  que ficou desativado: volta a valer do mês atual em diante.
- **Pendências repetidas:** o serviço que espera aprovação não aparece também
  em "Custos esperando aprovação" (tela inicial e painel).
- **Datas da cobrança em ordem:** a nota não pode ser antes do envio do valor, e
  o recebimento não pode ser antes da nota.
- **Painel:** "A pagar (hoje)" virou "Total a pagar (todas em aberto)", porque
  inclui contas dos próximos meses (igual à tela Contas a pagar). PDF idem.
- **ABRIR-SISTEMA.bat:** a senha do PostgreSQL é pedida escondida e aceita
  qualquer símbolo (`scripts/configurar-banco.ps1`); se a senha mudar, o .bat
  pede a nova em vez de só dar erro.
- Aviso do Next sobre "workspace root" resolvido (`outputFileTracingRoot`).

## Reformulação visual ✅ (branch `reformulacao-visual`)

- Menu lateral fixo no computador (contratos, contas a pagar e painel sempre à mão) e menu "gaveta" no celular.
- Menos caixas: números em linha, listas com marca de cor da situação, régua do contrato (cobrado → em montagem → saldo).
- Painel na ordem de importância: lucro no caixa (com a conta recebido − pago), alertas, números de apoio, detalhes.
- Ficha do serviço com as etapas do caminho e o "próximo passo" em destaque; valores e histórico ao lado.
- Botões mostram "Salvando…" com indicador; listas vazias dizem o que fazer; telas de erro e "não encontrado".
- Atenção: não usar `loading.tsx` — nesta versão do Next ele deixava formulários presos em "Salvando…".

## Melhorias de fluxo ✅ (branch `melhorias-fluxos`)

- **Dados:** autorização da fiscal não aceita data de amanhã; conta não é paga
  duas vezes (dois cliques/abas); alteração repetida de custo não duplica; nota
  não fica com data depois do recebimento; medição excluída fica no histórico
  dos serviços.
- **Serviço autorizado:** o Neto inclui na medição direto da ficha (ou abre a
  medição do mês já com o serviço), sem passar pelo contrato.
- **Lembrete → conta:** tocar no lembrete leva à conta certa, destacada e com
  "Marcar como paga" aberto.
- **Aviso de "salvo" fixo** no canto da tela depois de cada ação (aparece mesmo
  quando o item some da lista).
- **Celular:** etapas do serviço com "Etapa X de 5"; seta de abrir nas listas;
  botão Sair maior; Bruno/Carol veem "Seu pagamento" em vez de "conta atrasada".

## Publicação ✅ (pacote pronto)

- Imagem Docker + `compose.producao.yml`: banco, migrações automáticas,
  aplicação, HTTPS automático (Caddy) e backup diário (14 dias).
- O CI sobe esse pacote a cada push e confere o HTTPS e o backup.
- Passo a passo: [`docs/PUBLICAR.md`](PUBLICAR.md). Falta escolher o servidor.

## Pendências do cliente

- Logotipo da AB.
- Valores dos pagamentos fixos (podem ser lançados depois no sistema).
- Confirmar acesso da Josy.
- Número e conta comercial do WhatsApp (Etapa 3) — ver docs/WHATSAPP.md.
