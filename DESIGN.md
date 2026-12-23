# AB Gestão — sistema visual

Guia único do visual do AB Gestão (web e PWA). Toda tela nova ou ajustada segue
este arquivo. Ele trata **só da aparência**: não muda rotas, permissões,
cálculos, regras de negócio nem textos de negócio.

Status: **em uso**. Formato (menu solto, cartões bem arredondados, títulos
leves, medidor em cápsula) inspirado no estilo de **Matheus Mongarde**
(ZapFlow OS, licença MIT: `docs/licencas/ZapFlow-MIT.txt`), com as cores, a
logo e os status da AB.

---

## 1. Princípios

1. **Um número principal por tela.** Ele fica no bloco azul-marinho (hero):
   saldo do contrato no Início, lucro no caixa no Painel. O resto apoia.
2. **Tudo que importa fica num card branco** sobre o fundo cinza-azulado.
   Fora de card ficam só o cabeçalho da tela e os filtros.
3. **Cor tem significado.** Verde é pago, amarelo é vencendo, vermelho é
   atrasado/erro e azul é em andamento/ação. Nenhuma cor é usada para enfeite.
4. **Celular primeiro.** A tela é desenhada em 390 px e depois cresce. Nada
   pode sair da tela nem ficar escondido sem aviso.
5. **Nada de valor solto no CSS.** Cor, tamanho, espaço, raio e sombra vêm dos
   tokens deste arquivo (variáveis CSS em `src/app/globals.css`).

---

## 1.1 Marca (logo da AB)

A logo da AB é um **capacete de obra** com a linha e o nome
"A B MANUTENÇÃO E REFORMA" embaixo. O original recebido é uma imagem
preta sobre branco (1000 × 1000 px).

Versões usadas no sistema (fundo transparente, geradas a partir do original):

| Arquivo (em `public/marca/`) | Conteúdo | Onde |
|---|---|---|
| `capacete-branco.png` | só o capacete, branco | menu lateral, barra do celular, ícone do app e da aba (sobre o azul-marinho) |
| `capacete-marinho.png` | só o capacete, `--cor-primaria` | lugares claros pequenos (cabeçalho do PDF, aviso) |
| `logo-completa-marinho.png` | capacete + linha + nome, `--cor-primaria` | tela de entrada (login), primeira configuração, PDF do painel |
| `logo-completa-branca.png` | capacete + linha + nome, branco | lado azul-marinho da tela de entrada |

Regras:
- **Cores da logo:** só azul-marinho (`--cor-primaria`) sobre fundo claro ou
  branco sobre o azul-marinho. Nunca outra cor, degradê ou sombra.
- **No menu e na barra do celular:** o capacete branco (26 px no computador,
  21 px no celular) dentro de um quadrado arredondado (44/36 px, raio 12)
  azul-marinho, seguido de "AB Gestão" (17/700) e, no computador,
  "Manutenções e Reformas" (12 px). Ele substitui o selo de texto "AB".
- **Ícone do app (PWA) e da aba do navegador:** capacete branco ocupando
  ~58% de um quadrado azul-marinho com raio de ~22%. Tamanhos: 32, 180, 192
  e 512 px.
- **Logo completa:** largura mínima 160 px (para o nome ficar legível);
  espaço livre em volta igual à altura da linha sob o capacete × 4.
- Não esticar, girar, recortar o capacete pela metade nem trocar a fonte do
  nome.
- O nome na logo ("A B MANUTENÇÃO E REFORMA") é parte da imagem e não muda
  os textos do sistema ("AB Manutenções e Reformas").
- **Pendente com o cliente:** pedir a logo original em vetor (SVG, PDF ou
  AI). A imagem atual serve na tela, mas em vetor fica nítida em qualquer
  tamanho e no PDF impresso.

---

## 2. Tipografia

**Fonte única: Plus Jakarta Sans** (`@fontsource-variable/plus-jakarta-sans`), com reserva
`"Segoe UI", system-ui, sans-serif`.

Pesos permitidos: **400, 500, 600, 700**. Títulos e números grandes são
**leves** (400/500): o tamanho dá o destaque, não o peso.

| Token | Uso | Tamanho | Peso | Altura de linha | Letter-spacing |
|---|---|---|---|---|---|
| `--tipo-saudacao` | "Olá, …" do Início | 46 px (36 px no celular) | 400 | 1.1 | -0.035em |
| `--tipo-titulo-tela` | `h1` de cada tela | 28 px | 500 | 1.2 | -0.02em |
| `--tipo-kpi` | número de KPI e valor do hero | 28 px | 500 | 1.1 | -0.02em |
| `--tipo-kpi-compacto` | número de KPI no celular (lista compacta) | 22 px | 500 | 1.1 | -0.02em |
| `--tipo-hero` | número principal no bloco azul-marinho | 40 px (32 px no celular) | 500 | 1.05 | -0.02em |
| `--tipo-titulo-card` | `h2` do card | 17 px | 500 | 1.3 | -0.02em |
| `--tipo-subtitulo` | `h3`, título de grupo dentro do card | 15 px | 600 | 1.35 | -0.01em |
| `--tipo-corpo` | texto, campos, botões | 15 px | 400 (botão 600) | 1.5 | 0 |
| `--tipo-tabela` | células de tabela e linhas de lista | 14 px | 400 (valor 600) | 1.45 | 0 |
| `--tipo-legenda` | datas, notas, cabeçalho de tabela, selo, eixo do gráfico | 12.5 px | 500 (cabeçalho de tabela 600) | 1.4 | 0 |

Regras:
- **Números:** `font-variant-numeric: tabular-nums` em todo valor em dinheiro,
  data, quantidade e em todas as tabelas (classe `.cifra` e `.tabela`).
- Valores em dinheiro não quebram linha (`white-space: nowrap`).
- **Sem caixa alta** em rótulos; usar a frase normal ("Contas atrasadas").
- **Trilha (migalhas):** legenda 12.5 px, peso 500, texto secundário.
- No celular só o hero diminui (40 → 32 px). Os demais tamanhos são fixos.

---

## 3. Cores (tokens semânticos)

Nunca usar hex direto nas regras; sempre o token.

### Base

| Token | Valor | Uso |
|---|---|---|
| `--cor-fundo` | `#EEF2F7` | fundo da página |
| `--cor-superficie` | `#FFFFFF` | cards, campos, tabelas |
| `--cor-superficie-suave` | `#F8FAFC` | área aberta dentro do card (formulário expandido, linha em foco) |
| `--cor-borda` | `#E2E8F0` | borda de card, divisórias, linhas de tabela |
| `--cor-borda-forte` | `#CBD5E1` | borda de campo e de botão secundário |
| `--cor-texto` | `#0F172A` | texto principal |
| `--cor-texto-secundario` | `#64748B` | legendas e notas **sobre superfície branca** |
| `--cor-texto-secundario-fundo` | `#556274` | legendas **sobre o fundo cinza** (o `#64748B` dá só 4,2:1 nesse fundo, abaixo do mínimo de 4,5:1) |

### Marca e ação

| Token | Valor | Uso |
|---|---|---|
| `--cor-primaria` | `#0F2A5C` | azul-marinho da AB: botão principal, item ativo do menu e das abas, ícones, bloco hero |
| `--cor-primaria-2` | `#173F86` | segunda cor do degradê do hero |
| `--cor-primaria-texto` | `#DBE5F7` | texto sobre o azul-marinho |
| `--cor-primaria-texto-suave` | `#B9C8E6` | legenda sobre o azul-marinho |
| `--cor-acao` | `#2563EB` | link, foco, etapa atual, barra "Recebido" do gráfico |
| `--cor-acao-forte` | `#1D4ED8` | hover/pressionado da ação |
| `--cor-acao-fundo` | `#EFF4FF` | fundo de ícone, item selecionado, selo "em andamento" |
| `--cor-acento` | `#DD6B20` | **somente** a barra "Pago" do gráfico mês a mês |

### Status (combinado com o cliente)

| Token | Texto/ícone | Fundo | Uso |
|---|---|---|---|
| `--cor-sucesso` / `--cor-sucesso-fundo` | `#15803D` | `#DCFCE7` | pago, aprovado, lucro positivo |
| `--cor-alerta` / `--cor-alerta-fundo` | `#B45309` | `#FEF3C7` | vencendo, aguardando |
| `--cor-alerta-forte` | `#D97706` | — | ponto/contador de alerta |
| `--cor-erro` / `--cor-erro-fundo` | `#B91C1C` | `#FEE2E2` | atrasado, prejuízo, erro de formulário, ação perigosa |
| `--cor-info` / `--cor-info-fundo` | `#2563EB` | `#EFF4FF` | em andamento, informação |
| `--cor-neutro` / `--cor-neutro-fundo` | `#475569` | `#F1F5F9` | encerrado, cancelado |

Contraste conferido (mínimo 4,5:1 para texto): texto/superfície 17,8;
secundário/superfície 4,8; ação/superfície 5,2; branco/ação 5,2; cada cor de
status sobre o próprio fundo ≥ 4,5. O laranja do gráfico (3,4:1) só é usado em
barras, nunca em texto.

### Régua do contrato

| Token | Valor |
|---|---|
| `--cor-regua-cobrado` | `--cor-primaria` (no hero: branco) |
| `--cor-regua-montagem` | `#6F95F0` com listras (no hero: `#8FB0FF`) |
| `--cor-regua-saldo` | `#E2E8F0` (no hero: branco 14%) |

---

## 4. Espaçamento, raio e sombra

### Grade de 4/8 px

| Token | Valor | Uso típico |
|---|---|---|
| `--esp-1` | 4 px | ícone ↔ texto pequeno |
| `--esp-2` | 8 px | dentro de selos, entre chips |
| `--esp-3` | 12 px | entre campo e rótulo, entre linhas compactas |
| `--esp-4` | 16 px | entre cards no celular, entre campos |
| `--esp-5` | 20 px | **padding do card no celular**, entre cards no computador |
| `--esp-6` | 24 px | **padding do card no computador**, entre seções |
| `--esp-8` | 32 px | margem lateral do conteúdo no computador |
| `--esp-10` | 40 px | espaço antes do rodapé da página |

Nenhum espaçamento fora dessa lista (nada de 0.35rem, 0.9rem, 1.15rem…).

### Raio

| Token | Valor | Uso |
|---|---|---|
| `--raio-painel` | 28 px | menu lateral e painel "Mais" do celular |
| `--raio-card` | 22 px | cards, hero, KPI, linhas de alerta |
| `--raio-controle` | 12 px | campos, itens do menu |
| `--raio-selo` | 6 px | contagens pequenas |
| `--raio-pilula` | 999 px | botões, abas, filtros, selos de status, contadores |

### Sombra (uma só para cards)

| Token | Valor | Uso |
|---|---|---|
| `--sombra-card` | `0 1px 2px rgb(15 42 92 / 0.03), 0 12px 32px rgb(15 42 92 / 0.05)` | todos os cards e KPIs |
| `--sombra-flutuante` | `0 12px 32px rgb(15 23 42 / 0.16)` | só o que flutua: aviso fixo, painel "Mais" |

Card não muda de sombra no hover. Cards clicáveis mudam só a cor da borda
(`--cor-borda-forte`). Sem sombra colorida em botões e sem sombra no hero.

---

## 5. Componentes

### 5.1 Card (`.cartao`, `<Secao>`)
- Fundo `--cor-superficie`, borda 1 px `--cor-borda`, raio 22, `--sombra-card`.
- Padding 20 px no celular e 24 px no computador.
- Topo do card: ícone 18 px num círculo de 36 px (`--cor-fundo`, ícone
  `--cor-primaria`) + título 17/500, sem divisória. Ação secundária (link "Ver todos") à
  direita do título.
- Distância entre cards: 16 px no celular, 20 px no computador.
- Nunca um card dentro de outro.

### 5.2 KPI (`<Indicadores>`, números do Início)
- Card branco **sem borda superior colorida**.
- Linha 1: ícone num círculo de 36 px (fundo `--cor-fundo`, ícone
  `--cor-primaria`) + rótulo 15/500.
- Linha 2: número 28/500 tabular. Linha 3 (opcional): nota 12.5 secundária.
- O status aparece **só pela cor do número e do ícone**: atrasado em vermelho,
  vencendo em amarelo, tudo em dia em verde. O fundo continua branco.
- No máximo 4 KPIs por linha no computador; no celular, lista compacta. O rótulo cabe em
  no máximo 2 linhas; o número não é cortado (no celular o valor em dinheiro
  pode cair para 22 px, nunca com reticências).
- KPI clicável: o card inteiro é o link, com foco visível.

### 5.3 Hero (bloco azul-marinho)
- Um por tela, no máximo. Degradê `--cor-primaria` → `--cor-primaria-2`,
  raio 22, padding 24 (20 no celular).
- Rótulo 12.5/500 `--cor-primaria-texto-suave`; número `--tipo-hero` branco;
  selo de sinal (positivo/negativo) com fundo branco 14%.
- Usado em: contrato no Início (saldo), Painel (lucro no caixa).
- **Medidor em cápsula** (`<MedidorContrato>`): no Início, a volta da cápsula é o
  limite do contrato; branco é o já cobrado, azul-claro é o que está em
  montagem, e o saldo fica no centro.

### 5.4 Botões e controles
- **Altura mínima 44 px** em tudo que se toca: botão, campo, select, aba,
  chip de filtro, item de menu, "Abrir/Alterar" de detalhes. Botão pequeno
  também tem 44 px de área de toque (pode ter 36 px de altura visual com
  margem de toque).
- Botão em pílula, texto 15/600, ícone 18 px à esquerda, 8 px de espaço.
- Variantes: **principal** (fundo `--cor-primaria`, texto branco), **secundário**
  (fundo branco, borda `--cor-borda-forte`), **texto** (só link), **perigo**
  (fundo `--cor-erro`, texto branco).
- Estados:
  | Estado | Regra |
  |---|---|
  | hover | principal → `--cor-primaria-2`; secundário → fundo `--cor-superficie-suave` |
  | active (pressionado) | mesma cor do hover + `transform: translateY(1px)` |
  | foco | `outline: 2px solid var(--cor-acao); outline-offset: 2px` (só `:focus-visible`) |
  | disabled | opacidade 0.5, `cursor: not-allowed`, sem hover |
  | carregando | texto troca para o verbo em andamento ("Salvando…"), ícone de giro 16 px, `aria-busy="true"`, botão desabilitado. Já existe no `Formulario`; só ganha o ícone |
- Campo: altura 44 px, borda `--cor-borda-forte`, raio 12, padding 12 px;
  foco com borda `--cor-acao` + anel 3 px `--cor-acao-fundo`; erro com borda
  `--cor-erro` e mensagem 12.5 px vermelha abaixo do campo.

- **Fotos e arquivos** (`<CampoArquivos>`): usar sempre esta peça, nunca
  `<input type="file">` direto. Aceita vários, soma a cada escolha, mostra
  miniatura, nome e tamanho, e deixa tirar um por um antes de enviar.
- **Fotos já enviadas** (`AnexosServico`): um bloco por assunto (local, cotações,
  cálculo, autorização, outros), com quem enviou e quando. Miniaturas quadradas
  lado a lado, sem nome de arquivo; tocar abre a foto grande, e "Apagar" fica só
  ali. PDF, Word, Excel e HEIC aparecem em linha, com nome e tamanho.

### 5.5 Abas do contrato e filtros
- **Abas** (Serviços / Contas / Painel): grupo branco em pílula; item ativo
  com fundo `--cor-primaria` e texto branco. No celular as três dividem a largura
  (ícone em cima do nome), sem rolagem lateral.
- **Chips de filtro** (situação, categoria, período): pílula de 44 px, borda
  `--cor-borda`; ativo com fundo `--cor-primaria` e texto branco. Quando a
  linha rola de lado no celular, a borda direita ganha um esmaecimento para
  mostrar que há mais opções.

### 5.6 Selo de status (`.etiqueta`)
- Altura 24 px, padding 0 10 px, pílula, texto 12.5/600, ponto de 6 px na cor
  do texto antes da palavra.
- Cores só das combinações da seção 3 (sucesso, alerta, erro, info, neutro).
- Nunca quebra linha. Sempre traz palavra, não só cor ("Atrasada", "Paga").

### 5.7 Listas (serviços, contas, lembretes)
- Linha com padding vertical 12 px, divisória `--cor-borda`, sem divisória na
  última.
- Esquerda: título 14/600 e linha de apoio 12.5 secundária. Direita: valor
  14/600 tabular e data 12.5.
- Linha clicável termina em seta (chevron 18 px) e muda o fundo para
  `--cor-superficie-suave` no hover.
- Marca de situação: barra de 3 px à esquerda (verde/amarelo/vermelho/azul).
- Ações da linha (pagar, editar, anexar) ficam numa fileira de botões
  secundários de 44 px, não em links soltos.

- **Serviços do contrato:** número | nome e local | situação e próximo passo |
  valor (só ADMIN) | seta. O próximo passo vem de `proximoPasso` (domínio) e
  fica em `--cor-acao` 600 só quando é a vez de quem está lendo.

### 5.8 Tabelas (`.tabela`)
- Texto 14 px; cabeçalho 12.5/600 secundário, sem caixa alta, com divisória
  `--cor-borda-forte` abaixo.
- Linha com altura mínima 44 px, padding 12 px horizontal, divisória
  `--cor-borda`; sem divisória na última linha dentro do card.
- Colunas de dinheiro e data: alinhadas à direita, tabulares, sem quebra.
- Linha de total: 600, divisória superior `--cor-borda-forte`.
- Valor negativo em `--cor-erro`; lucro positivo pode usar `--cor-sucesso`.
- **Celular (< 600 px):** a tabela vira **lista empilhada**. Cada linha vira
  um bloco com o primeiro campo como título e os demais como pares
  "rótulo → valor" (o rótulo vem do cabeçalho, via `data-rotulo`). Nada de
  coluna cortada ou rolagem lateral escondida.

### 5.9 Gráfico mês a mês
- "Recebido" em `--cor-acao`; "Pago" em `--cor-acento` (único uso do laranja).
- Barras com cantos superiores de 4 px, largura máxima 28 px, 4 px entre o par.
- Grade horizontal 1 px `--cor-borda`; sem grade vertical; eixo base
  `--cor-borda-forte`.
- **Textos do gráfico em tamanho real**: eixo e meses em 12.5 px no
  computador e no celular. O SVG não pode aumentar a letra junto com a largura
  (hoje os rótulos chegam a ~18 px no computador).
- Eixo em valores abreviados ("R$ 50 mil"), no máximo 5 linhas de grade.
- Legenda acima, à esquerda, com quadrado de 10 px e raio 2.
- Ao passar o mouse ou tocar num mês: destaque leve e valores do mês.
  A tabela mês a mês continua disponível como alternativa acessível.
- No celular mostra os últimos 6 meses visíveis; meses anteriores com
  rolagem lateral indicada.

### 5.10 Estado vazio (`<Vazio>`)
- Centralizado no card: ícone 24 px num círculo de 44 px, título 15/600 e
  uma frase 14 px secundária dizendo **o que fazer**, mais o botão da ação
  quando houver.
- Ícone verde quando "vazio" é bom ("Tudo em dia"); azul nos demais.

### 5.11 Skeleton (carregando)
- **Não usar `loading.tsx`** (nesta versão do Next ele travou formulários em
  "Salvando…"). Skeleton só como `fallback` de `<Suspense>` em blocos lentos
  dentro da página (ex.: gráfico do Painel).
- Forma: retângulos `--cor-borda` com raio 6 (linhas de texto) ou 16 (card),
  nas mesmas medidas do conteúdo final para a tela não pular.
- Brilho suave de 1,2 s; desligado com `prefers-reduced-motion`.
- `aria-busy="true"` no bloco e texto oculto "Carregando…" para leitor de tela.

### 5.12 Avisos
- Aviso fixo (salvo, pago): fundo `--cor-texto`, texto branco, raio 10,
  `--sombra-flutuante`; no celular fica acima da barra de abas.
- Aviso na página: fundo do status (`--cor-*-fundo`), ícone 18 px e texto
  14 px na cor do status.

### 5.13 Moldura (menu)
- **Computador (≥ 900 px):** menu lateral claro (`--cor-superficie-suave`),
  solto 12 px da borda, raio 28, itens de 44 px com ícone 18 px; item ativo com
  fundo `--cor-primaria` e texto branco; pessoa e "Sair" num card no rodapé.
- **Celular (< 900 px):** barra superior na cor do fundo (marca + sair) e
  barra de abas inferior branca, colada nas bordas da tela (nada da página aparece
  embaixo ou ao lado dela), com até 4 atalhos + "Mais", 56 px de altura +
  área segura do iPhone. O conteúdo reserva esse espaço no fim da página.

### 5.14 Início no celular (< 600 px)
- Ordem: saudação, saldo do contrato (ADMIN), "Precisa de você", vencimentos.
- Os números do dia não aparecem: cada grupo já é uma linha com quantidade,
  nome e valor (`GrupoRecolhivel`), que abre a lista ao tocar. Com até 3 itens no
  total, a lista já vem aberta. No computador os grupos ficam sempre abertos.
- O nome do contrato só aparece nas linhas quando há mais de um contrato ativo.

---

## 6. Layout e pontos de quebra

| Faixa | Largura | Regras |
|---|---|---|
| Celular | < 600 px | uma coluna; margem lateral 16 px; KPIs em 2 colunas; tabelas empilhadas |
| Tablet | 600–899 px | uma coluna; KPIs em 2 colunas; tabelas normais |
| Computador | 900–1199 px | menu lateral; colunas principal + lateral empilham |
| Computador largo | ≥ 1200 px | colunas principal (1fr) + lateral (336 px); conteúdo até 1216 px |

- Cabeçalho da tela: trilha, título 28/500, linha de apoio 15 px secundária;
  ações à direita no computador e em largura total abaixo do título no celular.
- Espaço entre cabeçalho e primeiro bloco: 24 px.
- Estilos inline (`style={{…}}`) nas telas são substituídos por classes.

---

## 7. Acessibilidade e movimento

- Foco visível em todo elemento clicável (`:focus-visible`, seção 5.4).
- Área de toque mínima 44 × 44 px.
- Contraste mínimo 4,5:1 para texto e 3:1 para ícones e bordas de controle.
- Status nunca só por cor: sempre com palavra ou ícone.
- Movimento só em resposta a uma ação (abrir, salvar, destacar a conta
  escolhida); tudo desligado em `prefers-reduced-motion`.

---

## 8. Como aplicar (ordem sugerida)

1. Trocar os tokens em `globals.css` pelos desta página (nomes semânticos),
   mantendo os antigos como apelidos até a troca terminar.
2. Ajustar as peças comuns: card, KPI, botão, campo, selo, tabela, vazio.
3. Ajustar tela por tela, conferindo no computador (1366 px) e no celular
   (390 px), com foto de antes e depois.
4. Rodar typecheck, testes, build e o teste pelas telas a cada etapa.

---

## Textos

- Um nome só para cada coisa: o que está parado é sempre **"Falta …"** (Falta
  orçamento, Falta aprovação, Falta a nota); nunca "aguardando" ou "esperando".
- Selo com no máximo 2 ou 3 palavras. Quem faz e o que fazer vai ao lado, no
  próximo passo.
- Falar com quem lê: "Faça o orçamento" para quem faz, "Com a equipe de
  orçamento" para os outros.
- Botão diz o que acontece, com o mesmo nome em todas as telas ("Novo serviço").
- Não citar um contrato específico (DNIT) em texto que vale para todos.
