// Caminho completo pelas telas, como o cliente vai usar:
// Neto configura → cria usuários e o DNIT → Bruno registra (com foto) e lança custo
// → Carol orça → Neto aprova → Bruno registra a autorização → Neto fecha a medição.
import { expect, test, type Page } from "@playwright/test";
import { conferirCelular } from "./celular";

// PNG 1x1 válido para simular a foto do local.
const FOTO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const SENHAS = { neto: "senha-do-neto", bruno: "senha-do-bruno", carol: "senha-da-carol", josy: "senha-da-josy" };

async function entrar(page: Page, email: string, senha: string, nome: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: `Olá, ${nome}` })).toBeVisible();
}

async function sair(page: Page) {
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/login/);
}

function mesPassadoManaus(): string {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Manaus" });
  const [ano, mes] = hoje.split("-").map(Number);
  const total = ano * 12 + (mes - 1) - 1;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

const cabecalho = (page: Page) => page.locator(".cabecalho-servico");
const passo = (page: Page) => page.locator("section.passo");

test("caminho do serviço no DNIT até o fechamento da medição", async ({ page }) => {
  let urlServico = "";
  let urlContrato = "";
  let urlMedicao = "";

  await test.step("configuração inicial cria o Neto (administrador)", async () => {
    await page.goto("/");
    await expect(page).toHaveURL(/configuracao-inicial/);
    await conferirCelular(page, "configuracao");
    await page.getByLabel("Nome").fill("Neto");
    await page.getByLabel("E-mail").fill("neto@ab.com");
    await page.getByLabel(/^Senha \(mínimo/).fill(SENHAS.neto);
    await page.getByLabel("Repita a senha").fill(SENHAS.neto);
    await page.getByRole("button", { name: "Criar administrador" }).click();
    await expect(page.getByRole("heading", { name: "Olá, Neto" })).toBeVisible();
  });

  await test.step("Neto cadastra Bruno, Carol e Josy", async () => {
    await page.getByRole("link", { name: "Usuários" }).click();
    const novo = page.locator("section", { has: page.getByRole("heading", { name: "Novo usuário" }) });
    for (const [nome, email, perfil, senha] of [
      ["Bruno", "bruno@ab.com", "OPERACIONAL", SENHAS.bruno],
      ["Carol", "carol@ab.com", "ORCAMENTO", SENHAS.carol],
      ["Josy", "josy@ab.com", "RH", SENHAS.josy],
    ]) {
      await novo.getByLabel("Nome").fill(nome);
      await novo.getByLabel("E-mail").fill(email);
      await novo.getByLabel("Perfil").selectOption(perfil);
      await novo.getByLabel(/^Senha inicial/).fill(senha);
      await novo.getByRole("button", { name: "Criar usuário" }).click();
      await expect(page.getByRole("heading", { name: new RegExp(nome) })).toBeVisible();
    }
  });

  await test.step("Neto cria o contrato DNIT de R$ 900.000 em 20 meses", async () => {
    await page.goto("/");
    await page.getByRole("link", { name: "Novo contrato" }).click();
    await page.getByLabel("Nome do contrato").fill("DNIT");
    await page.getByLabel("Órgão / cliente").fill("DNIT");
    await page.getByLabel("Limite do contrato (R$)").fill("900.000,00");
    await page.getByLabel("Prazo (meses)").fill("20");
    await page.getByRole("button", { name: "Criar contrato" }).click();
    await expect(page).toHaveURL(/\/contratos\/(?!novo)[^/]+$/);
    await expect(page.locator(".regua-saldo")).toContainText("R$ 900.000,00");
    urlContrato = page.url();
    await sair(page);
    await conferirCelular(page, "login");
  });

  await test.step("Bruno registra o serviço com foto e lança a cotação", async () => {
    await entrar(page, "bruno@ab.com", SENHAS.bruno, "Bruno");
    await page.getByRole("link", { name: /DNIT/ }).first().click();
    await expect(page.locator(".regua-saldo")).toHaveCount(0); // Bruno não vê saldo
    await page.getByRole("link", { name: "Novo serviço" }).first().click();
    await page.getByLabel("O que é o serviço").fill("Troca de telhado");
    await page.getByLabel("Local", { exact: true }).fill("Posto PRF km 12");
    // Várias fotos: a segunda escolha soma à primeira, e dá para tirar uma antes de enviar.
    const fotos = page.getByLabel("Fotos do local (opcional)");
    const foto = (name: string) => ({ name, mimeType: "image/png", buffer: FOTO });
    const longo = "Orcamento_reforma_bloco_A_versao_01.png";
    await fotos.setInputFiles(foto(longo));
    await expect(page.getByText(longo, { exact: true })).toBeVisible();
    await conferirCelular(page, "novo-servico");
    await page.getByRole("button", { name: "Tirar " + longo }).click();
    await fotos.setInputFiles(foto("local.png"));
    await fotos.setInputFiles([foto("telhado.png"), foto("engano.png")]);
    await expect(page.getByText("3 arquivos escolhidos")).toBeVisible();
    await page.getByRole("button", { name: "Tirar engano.png" }).click();
    await expect(page.getByText("2 arquivos escolhidos")).toBeVisible();
    await page.screenshot({ path: "test-results/telas/varias-fotos.png", fullPage: true });
    await page.getByRole("button", { name: "Registrar serviço" }).click();
    await expect(page.getByText("Serviço registrado.")).toBeVisible();
    urlServico = page.url().split("?")[0];

    const custo = page.locator("details", { has: page.locator("summary", { hasText: "Lançar custo" }) });
    await custo.getByLabel("Descrição", { exact: true }).fill("Telhas fibrocimento");
    await custo.getByLabel("Fornecedor / quem executa").fill("Loja A");
    await custo.getByLabel("Valor (R$)").fill("3.000,00");
    await custo.locator("button[type=submit]").click();
    await expect(page.locator(".lista-custos")).toContainText("Telhas fibrocimento");
    await expect(page.locator(".lista-custos")).toContainText("Falta aprovação");

    // As fotos ficam no assunto certo, com quem enviou, e abrem para quem está logado.
    const doLocal = page.locator(".assunto", { has: page.getByRole("heading", { name: "Fotos do local" }) });
    await expect(doLocal.locator(".envio-autoria")).toHaveText(/^Bruno, hoje às \d{2}:\d{2}$/);
    await expect(doLocal.locator(".fotos a")).toHaveCount(2);
    const link = doLocal.getByRole("link", { name: /local\.png/ });
    await expect(link).toBeVisible();
    const resposta = await page.request.get((await link.getAttribute("href"))!);
    expect(resposta.status()).toBe(200);
    expect(resposta.headers()["content-type"]).toBe("image/png");

    // Tocar abre a foto na própria tela, passa para a outra e apaga só depois de confirmar.
    await doLocal.locator(".fotos a").first().click();
    const visor = page.locator("dialog.visor[open]");
    await expect(visor).toContainText("1 de 2");
    await conferirCelular(page, "foto-aberta");
    await visor.getByRole("button", { name: "Próxima foto" }).click();
    await expect(visor).toContainText("2 de 2");
    page.once("dialog", (d) => d.accept());
    await visor.getByRole("button", { name: "Apagar foto" }).click();
    await expect(visor).toHaveCount(0);
    await expect(doLocal.locator(".fotos a")).toHaveCount(1);

    // O que é enviado como cotação aparece em outro assunto.
    const envio = page.locator("details", { has: page.locator("summary", { hasText: "Enviar fotos ou documentos" }) });
    await envio.locator("summary").click();
    await envio.locator("select[name=tipo]").selectOption("COTACAO");
    await envio.locator("input[type=file]").setInputFiles({ name: "loja-a.png", mimeType: "image/png", buffer: FOTO });
    await envio.getByRole("button", { name: "Enviar arquivos" }).click();
    const cotacoes = page.locator(".assunto", { has: page.getByRole("heading", { name: "Cotações e propostas" }) });
    await expect(cotacoes.locator(".fotos a")).toHaveCount(1);
    await expect(doLocal.locator(".fotos a")).toHaveCount(1);

    await expect(page.getByText("Lucro")).toHaveCount(0);
    await sair(page);
  });

  await test.step("anexo não abre sem login", async () => {
    const resposta = await page.request.get(urlServico.replace(/\/servicos\/.*/, "/api/anexos/qualquer"));
    expect(resposta.status()).toBe(401);
  });

  await test.step("Carol vê o serviço em 'Aguardando orçamento' e informa o orçamento", async () => {
    await entrar(page, "carol@ab.com", SENHAS.carol, "Carol");
    await page.setViewportSize({ width: 375, height: 667 });
    await page.getByRole("link", { name: /nº 1\s*Troca de telhado/ }).click();
    await conferirCelular(page, "orcamento-carol");
    await passo(page).getByLabel("Valor total do orçamento (R$)").fill("7.000,00");
    await passo(page).getByRole("button", { name: "Registrar orçamento" }).click();
    await expect(cabecalho(page)).toContainText("Falta aprovação");
    await sair(page);
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  await test.step("Neto aprova com valor final de R$ 80.000 e vê o lucro", async () => {
    await entrar(page, "neto@ab.com", SENHAS.neto, "Neto");
    await page.goto(urlServico);
    await passo(page).getByLabel("Valor final a cobrar (R$)").fill("80.000,00");
    await passo(page).getByRole("button", { name: "Aprovar serviço" }).click();
    await expect(cabecalho(page)).toContainText("Falta autorização");
    await expect(page.locator("[data-valor=lucro]")).toContainText("R$ 77.000,00");
    await expect(page.locator(".lista-custos")).toContainText("Aprovado");
    await sair(page);
  });

  await test.step("Bruno registra a autorização da fiscal", async () => {
    await entrar(page, "bruno@ab.com", SENHAS.bruno, "Bruno");
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(urlServico);
    await conferirCelular(page, "autorizacao-bruno");
    await passo(page).getByLabel(/^Referência/).fill("Ofício 12/2026");
    await passo(page).getByRole("button", { name: "Registrar autorização" }).click();
    await expect(cabecalho(page)).toContainText("Autorizado");
    await sair(page);
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  await test.step("Neto monta e fecha a medição: saldo vai para R$ 820.000", async () => {
    await entrar(page, "neto@ab.com", SENHAS.neto, "Neto");
    await page.goto(urlContrato);
    await page.getByRole("button", { name: "Abrir medição" }).click();
    await expect(page).toHaveURL(/\/medicoes\//);
    urlMedicao = page.url();

    await page.getByRole("button", { name: "Incluir" }).click();
    const incluidos = page.locator("section", { has: page.getByRole("heading", { name: "Serviços nesta medição" }) });
    await expect(incluidos).toContainText("Troca de telhado");
    await expect(page.locator(".indicador", { hasText: "Saldo depois de fechar" })).toContainText("R$ 820.000,00");

    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Fechar medição" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Fechada");

    await page.goto(urlContrato);
    await expect(page.locator(".regua-saldo")).toContainText("R$ 820.000,00");
    await expect(page.locator(".regua-legenda div", { hasText: "Já cobrado" })).toContainText("R$ 80.000,00");
  });

  await test.step("Etapa 2: Neto gera a conta do custo e paga com o valor real", async () => {
    await page.goto(urlServico);
    const telhas = page.locator(".lista-custos li", { hasText: "Telhas fibrocimento" });
    await telhas.getByRole("button", { name: "Gerar conta a pagar" }).click();
    await expect(telhas.getByText("Em contas a pagar")).toBeVisible();

    await page.goto(urlContrato);
    await page.locator(".abas").getByRole("link", { name: "Contas a pagar", exact: true }).click();
    const conta = page.locator("li.conta", { hasText: "Telhas fibrocimento" });
    await expect(conta).toContainText("R$ 3.000,00");
    await conta.locator("summary", { hasText: "Marcar como paga" }).click();
    await conta.getByLabel("Valor pago (R$)").fill("3.200,00");
    await conta.getByLabel("Comprovante (opcional)").setInputFiles([
      { name: "comprovante-1.png", mimeType: "image/png", buffer: FOTO },
      { name: "comprovante-2.png", mimeType: "image/png", buffer: FOTO },
    ]);
    await conta.getByRole("button", { name: "Confirmar pagamento" }).click();

    await page.getByRole("link", { name: "Pagas", exact: true }).click();
    await expect(page.locator("li.conta", { hasText: "Telhas fibrocimento" })).toContainText("R$ 3.200,00");
    await expect(page.locator("li.conta", { hasText: "Telhas fibrocimento" })).toContainText("Paga");
    await expect(page.locator("li.conta a[href^='/api/anexos/']")).toHaveCount(2);
    await page.screenshot({ path: "test-results/telas/contas-a-pagar.png", fullPage: true });
  });

  await test.step("Etapa 2: Neto registra envio, nota e recebimento da medição", async () => {
    await page.goto(urlMedicao);
    const cobranca = page.locator("section", { has: page.getByRole("heading", { name: /Nota e recebimento/ }) });
    await cobranca.getByRole("button", { name: "Marcar como enviado" }).click();
    await expect(cobranca).toContainText("enviado em");
    await cobranca.getByLabel("Número da nota").fill("2026/001");
    await cobranca.getByLabel("Arquivos da nota (PDF ou foto)").setInputFiles([
      { name: "nota-1.png", mimeType: "image/png", buffer: FOTO },
      { name: "nota-2.png", mimeType: "image/png", buffer: FOTO },
    ]);
    await cobranca.getByRole("button", { name: "Guardar nota" }).click();
    await expect(cobranca).toContainText("nota nº 2026/001");
    await expect(cobranca.locator("a[href^='/api/anexos/']")).toHaveCount(2);
    await cobranca.getByLabel("Valor que entrou na conta (R$)").fill("80.000,00");
    await cobranca.getByRole("button", { name: "Registrar recebimento" }).click();
    await expect(cobranca.getByRole("heading")).toContainText("Recebida");
    await page.screenshot({ path: "test-results/telas/medicao-recebida.png", fullPage: true });
  });

  await test.step("Etapa 2: painel mostra o lucro no caixa e exporta o PDF", async () => {
    await page.goto(urlContrato);
    await page.locator(".abas").getByRole("link", { name: "Painel financeiro", exact: true }).click();
    await page.getByRole("link", { name: "Este mês", exact: true }).click();
    // espera a troca de período terminar antes de conferir e exportar
    await expect(page.getByRole("link", { name: "Este mês", exact: true })).toHaveAttribute("aria-current", "page");
    // Recebido R$ 80.000 − pago R$ 3.200 (telhas) = R$ 76.800
    await expect(page.locator(".lucro-caixa")).toContainText("R$ 76.800,00");
    await expect(page.getByRole("img", { name: /Recebido e pago por mês/ })).toBeVisible();
    await page.screenshot({ path: "test-results/telas/painel-financeiro.png", fullPage: true });

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Exportar PDF" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^painel-DNIT-mes-.*\.pdf$/);
    const caminho = await download.path();
    const { readFileSync } = await import("node:fs");
    expect(readFileSync(caminho!).subarray(0, 5).toString()).toBe("%PDF-");
  });

  await test.step("Etapa 2: Neto cadastra o pagamento fixo do Bruno (5º dia útil)", async () => {
    await page.getByRole("link", { name: "Equipe", exact: true }).click();
    const novo = page.locator("details", { has: page.locator("summary", { hasText: "Novo pagamento fixo" }) });
    await novo.getByLabel("Quem recebe").fill("Bruno");
    await novo.getByLabel(/^Usuário do sistema/).selectOption({ label: "Bruno" });
    await novo.getByLabel("Quando").selectOption("QUINTO_DIA_UTIL");
    await novo.getByLabel("Valor (R$)").fill("1.500,00");
    await novo.getByLabel("A partir de").fill(mesPassadoManaus());
    await novo.getByRole("button", { name: "Criar pagamento fixo" }).click();
    const bruno = page.locator(".lista-custos li", { hasText: "Bruno" });
    await expect(bruno).toContainText("5º dia útil");
    await expect(bruno).toContainText("Atrasada"); // o do mês passado ainda não foi pago
    await page.screenshot({ path: "test-results/telas/equipe.png", fullPage: true });
    await sair(page);
  });

  await test.step("Etapa 2: Bruno vê o aviso do próprio pagamento, sem ver as contas do contrato", async () => {
    await entrar(page, "bruno@ab.com", SENHAS.bruno, "Bruno");
    await expect(page.locator(".lateral .contador")).toBeVisible();
    await page.getByRole("link", { name: /Lembretes/ }).click();
    await expect(page.getByText(/Bruno – 5º dia útil/).first()).toBeVisible();
    await expect(page.getByText("Telhas fibrocimento")).toHaveCount(0);
    // Painel e PDF não abrem para o Bruno.
    const pdf = await page.request.get(urlContrato.replace("/contratos/", "/api/contratos/") + "/painel-pdf");
    expect(pdf.status()).toBe(404);
    await sair(page);
  });

  await test.step("Josy consulta os pagamentos pelo celular sem controles de edição", async () => {
    await page.setViewportSize({ width: 375, height: 667 });
    await entrar(page, "josy@ab.com", SENHAS.josy, "Josy");
    await page.getByRole("link", { name: "Ver pagamentos da equipe" }).click();
    await expect(page.locator(".lista-custos")).toContainText("Bruno");
    await expect(page.locator("main form, main a[href*='/contas']")).toHaveCount(0);
    await conferirCelular(page, "equipe-josy");
    await sair(page);
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  await test.step("Etapa 3: Neto cadastra o WhatsApp e testa os avisos (modo de teste)", async () => {
    await entrar(page, "neto@ab.com", SENHAS.neto, "Neto");
    await page.getByRole("link", { name: "Usuários", exact: true }).click();
    const netoCartao = page.locator("section.usuario", { has: page.getByRole("heading", { name: /^Neto/ }) });
    await netoCartao.locator("summary", { hasText: "Alterar perfil" }).click();
    await netoCartao.getByLabel("WhatsApp (opcional)").fill("(92) 99123-4567");
    await netoCartao.getByLabel(/Receber avisos de vencimento/).check();
    await netoCartao.getByRole("button", { name: "Salvar" }).click();
    await expect(page.locator(".aviso-fixo", { hasText: "Alterações salvas." })).toBeVisible();

    await page.getByRole("link", { name: "WhatsApp", exact: true }).click();
    await expect(page.getByText("Modo de teste").first()).toBeVisible();
    await expect(page.getByText("Neto · (92) 99123-4567")).toBeVisible();

    await page.getByRole("button", { name: "Enviar teste" }).click();
    await expect(page.getByText(/Simulado: o WhatsApp ainda não está configurado/)).toBeVisible();

    await page.getByRole("button", { name: "Verificar e mandar avisos agora" }).click();
    await expect(page.getByText(/Verificado|simulado/).first()).toBeVisible();
    await page.screenshot({ path: "test-results/telas/whatsapp.png", fullPage: true });
  });

  await test.step("Telas com dados em 375 px", async () => {
    const telas = {
      inicio: "/", usuarios: "/usuarios", equipe: "/equipe", lembretes: "/lembretes",
      whatsapp: "/whatsapp", "novo-contrato": "/contratos/novo", contrato: urlContrato,
      editar: urlContrato + "/editar", painel: urlContrato + "/painel",
      contas: urlContrato + "/contas", servico: urlServico, medicao: urlMedicao,
    };
    for (const [nome, url] of Object.entries(telas)) {
      await page.goto(url);
      expect(new URL(page.url()).pathname).toBe(new URL(url, page.url()).pathname);
      await conferirCelular(page, nome);
      const formularios = page.locator("main details:not([open])");
      if (await formularios.count()) {
        await formularios.evaluateAll((itens) => itens.forEach((item) => item.setAttribute("open", "")));
        await conferirCelular(page, nome + "-aberto");
      }
    }
    // Início no celular: saldo antes das listas, grupos que abrem e fecham, menu colado embaixo.
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");
    await expect(page.locator(".inicio-numeros")).toBeHidden();
    const topo = async (seletor: string) => (await page.locator(seletor).boundingBox())!.y;
    expect(await topo(".cartao-contrato")).toBeLessThan(await topo("#precisa-de-voce"));
    const grupo = page.locator(".grupo-recolhivel").first();
    const abrir = grupo.locator(".grupo-abrir");
    const estava = (await abrir.getAttribute("aria-expanded")) === "true";
    await expect(grupo.locator(".lista")).toBeVisible({ visible: estava });
    await abrir.click();
    await expect(grupo.locator(".lista")).toBeVisible({ visible: !estava });
    await page.reload();
    await expect(grupo.locator(".lista")).toBeVisible({ visible: !estava }); // continua como a pessoa deixou
    const menu = (await page.locator(".abas-movel").boundingBox())!;
    expect([menu.x, menu.width, menu.y + menu.height]).toEqual([0, 375, 667]);
    // No computador as listas ficam sempre abertas, mesmo recolhidas no celular.
    await grupo.locator(".grupo-abrir").evaluate((b) => b.getAttribute("aria-expanded") === "true" && (b as HTMLElement).click());
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(grupo.locator(".lista")).toBeVisible();
    await expect(abrir).toBeHidden();
    await expect(page.locator(".inicio-numeros")).toBeVisible();

    await page.setViewportSize({ width: 375, height: 667 });
    await page.locator(".abas-mais > summary").click();
    await conferirCelular(page, "menu");
  });

  await test.step("Nomes compridos, milhões e espaço reduzido pelo teclado", async () => {
    await page.goto("/contratos/novo");
    const nome = "Reforma-" + "A".repeat(72);
    await page.getByLabel("Nome do contrato").fill(nome);
    await page.getByLabel("Órgão / cliente").fill("Prefeitura");
    await page.getByLabel("Limite do contrato (R$)").fill("987.654.321,00");
    await page.getByLabel("Prazo (meses)").fill("20");
    await page.getByRole("button", { name: "Criar contrato" }).click();
    await expect(page.locator(".regua-saldo")).toContainText("987.654.321,00");
    await conferirCelular(page, "contrato-longo");
    await page.getByRole("link", { name: "Novo serviço" }).first().click();
    await page.getByLabel("O que é o serviço").fill("Instalação-" + "B".repeat(70));
    const local = page.getByLabel("Local", { exact: true });
    await local.fill("Prédio central");
    await page.setViewportSize({ width: 375, height: 340 });
    await local.focus();
    await local.scrollIntoViewIfNeeded();
    await expect.poll(() => local.evaluate((campo) => {
      const r = campo.getBoundingClientRect();
      const barra = document.querySelector(".abas-movel")!.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= barra.top;
    }), { timeout: 2000 }).toBe(true);
    await page.getByRole("button", { name: "Registrar serviço" }).click();
    await expect(page.getByText("Serviço registrado.")).toBeVisible();
    await conferirCelular(page, "servico-longo");
    await page.goto("/");
    await conferirCelular(page, "inicio-milhoes");
  });

  await test.step("Erro no registro mantém o que foi digitado; foto ruim não impede o serviço", async () => {
    await page.goto(urlContrato + "/servicos/novo");
    const titulo = page.getByLabel("O que é o serviço");
    const local = page.getByLabel("Local", { exact: true });
    await titulo.fill("Troca de porta");
    await local.fill("   "); // passa pelo navegador, mas o servidor recusa
    await page.getByLabel("Fotos do local (opcional)").setInputFiles([
      { name: "boa.png", mimeType: "image/png", buffer: FOTO },
      { name: "ruim.jpg", mimeType: "image/jpeg", buffer: FOTO },
    ]);
    await page.getByRole("button", { name: "Registrar serviço" }).click();
    await expect(page.locator("main .aviso-erro")).toBeVisible();
    await expect(titulo).toHaveValue("Troca de porta");
    await expect(page.getByText("2 arquivos escolhidos")).toBeVisible();

    await local.fill("Bloco B");
    await page.getByRole("button", { name: "Registrar serviço" }).click();
    await expect(page.getByText("Serviço registrado.")).toBeVisible();
    await expect(page.locator(".avisos-topo .aviso-erro")).toContainText("ruim.jpg");
    await expect(page.locator(".fotos a")).toHaveCount(1);
    await expect(page.locator(".fotos a")).toHaveAccessibleName(/boa\.png/);
    await conferirCelular(page, "servico-foto-recusada");
  });
});
