# Usar o Codex no AB Gestão

O Codex lê o `AGENTS.md` da raiz do projeto: lá estão as regras do sistema, como
preparar o ambiente e como testar. Este arquivo explica como ligar o Codex e traz
pedidos prontos para colar.

## Ligar o Codex

**Na nuvem (chatgpt.com/codex):**

1. Conecte o GitHub e escolha o repositório `IgorAucar/ab-gestao`.
2. Ao criar o ambiente, no campo de script de preparação (setup script), coloque:
   `bash scripts/codex-preparar.sh`
3. Deixe o Node na versão 22. Não precisa de nenhuma senha: o script cria um
   banco local só para testes.

**No computador (Codex CLI):** abra o terminal na pasta `ab-gestao` e rode
`codex`. No Windows, os scripts `.sh` rodam pelo Git Bash; o banco é o PostgreSQL
que você já tem, com o `.env` atual. Antes do teste pelas telas, desligue o
sistema que estiver aberto na porta 3000.

Cada pedido abaixo deve virar uma branch e um pull request. Revise o pull request
antes de juntar na `main`: o CI do GitHub roda todos os testes de novo.

## Pedidos prontos

Use um de cada vez. Cole o texto inteiro.

### 1. Análise geral (sem mudar nada)

```
Leia AGENTS.md, docs/PLANO.md e DESIGN.md. Rode bash scripts/testar-tudo.sh.
Depois analise o projeto inteiro e me entregue uma lista, do mais grave para o
menos grave, de: erros de regra de negócio, falhas de permissão (alguém vendo
preço final, lucro, saldo, medições ou contas sem ser ADMIN), problemas de
segurança, telas quebradas ou difíceis no celular, testes que faltam e código
repetido. Para cada item diga o arquivo, o que acontece e como corrigir.
Não mude nenhum arquivo nesta tarefa. Escreva em português simples.
```

### 2. Testes que faltam no back-end

```
Leia AGENTS.md. Procure regras em src/dominio e src/nucleo que não têm teste,
principalmente: permissões de cada perfil, saldo que só cai na medição fechada,
limite do contrato, serviço cobrado duas vezes, custo alterado depois de
aprovado, 5º dia útil e dia 20, e lembretes. Escreva os testes que faltam
(unitários em src/dominio, de banco em tests/integration). Se um teste novo
mostrar um erro, corrija o erro e explique. Termine com bash
scripts/testar-tudo.sh passando inteiro. Branch própria, commits em português.
```

### 3. Teste pelas telas de cada perfil

```
Leia AGENTS.md e e2e/fluxo-dnit.spec.ts. Acrescente testes de ponta a ponta
(Playwright) que entrem com cada perfil (Neto, Bruno, Carol, Josy) e confiram
o que cada um pode e não pode ver e fazer, inclusive tentar abrir pelo endereço
uma tela que não é do perfil. Teste também na largura de celular (375px).
Guarde capturas das telas em test-results/telas/. Termine com bash
scripts/testar-tudo.sh passando inteiro. Branch própria, commits em português.
```

### 4. Melhorias de tela

```
Leia AGENTS.md e DESIGN.md. Rode o sistema com dados de exemplo e veja todas as
telas no computador e no celular (375px). Corrija o que estiver quebrado,
desalinhado, cortado ou difícil de tocar, sem mudar regras de negócio e
seguindo os tokens do DESIGN.md (sem estilo inline, controles de 44px).
Mostre capturas antes e depois. Termine com bash scripts/testar-tudo.sh
passando inteiro. Branch própria, commits em português.
```

## O que o Codex não deve fazer

- Mudar regra de negócio sem perguntar (ele deve só apontar).
- Apagar ou afrouxar teste para fazer passar.
- Commitar `.env`, senhas ou arquivos enviados.
- Juntar na `main` sozinho.
