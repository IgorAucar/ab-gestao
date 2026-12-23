import { describe, expect, it, vi } from "vitest";
import { canalCloudApi, configuracaoWhatsapp, corpoMensagem } from "./whatsapp";

const ENV = { WHATSAPP_TOKEN: "tok", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_API_VERSAO: "v99.0" };

describe("configuração do WhatsApp", () => {
  it("sem token e número fica em modo de teste e diz o que falta", () => {
    expect(configuracaoWhatsapp({})).toMatchObject({
      configurado: false,
      faltando: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
      modelo: "lembrete_vencimento",
      idioma: "pt_BR",
    });
    expect(configuracaoWhatsapp(ENV).configurado).toBe(true);
  });
});

describe("envio pela Cloud API", () => {
  it("manda o modelo com as variáveis para o endpoint do número", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 }));
    const r = await canalCloudApi(ENV, fetchFn as unknown as typeof fetch).enviar({ para: "5592991234567", parametros: ["a", "b"] });
    expect(r).toEqual({ ok: true, simulado: false, mensagemId: "wamid.1" });

    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v99.0/123/messages");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toEqual(corpoMensagem({ para: "5592991234567", parametros: ["a", "b"] }, "lembrete_vencimento", "pt_BR"));
  });

  it("devolve o erro da Meta com o código", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ error: { message: "Template name does not exist", code: 132001 } }), { status: 404 }));
    const r = await canalCloudApi(ENV, fetchFn as unknown as typeof fetch).enviar({ para: "55", parametros: [] });
    expect(r).toEqual({ ok: false, erro: "Template name does not exist (código 132001)" });
  });

  it("falha de rede vira erro, sem derrubar a rotina", async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    const r = await canalCloudApi(ENV, fetchFn as unknown as typeof fetch).enviar({ para: "55", parametros: [] });
    expect(r.ok).toBe(false);
    expect(r).toMatchObject({ semConfirmacao: true });
  });

  it("sem conexão, diz que a mensagem nem saiu", async () => {
    // Porta fechada de verdade: confere o erro que o Node devolve.
    const semInternet: typeof fetch = (_, init) => fetch("http://127.0.0.1:59999/", init);
    const r = await canalCloudApi(ENV, semInternet).enviar({ para: "55", parametros: [] });
    expect(r).toMatchObject({ ok: false, naoSaiu: true });
    expect(r).not.toHaveProperty("semConfirmacao");
  });

  it("endereço não encontrado não saiu; conexão que cai no meio fica em dúvida", async () => {
    const falha = (cause: object) => canalCloudApi(ENV, async () => {
      throw new TypeError("fetch failed", { cause });
    }).enviar({ para: "55", parametros: [] });
    expect(await falha({ code: "ENOTFOUND", syscall: "getaddrinfo" })).toMatchObject({ naoSaiu: true });
    expect(await falha({ code: "UND_ERR_CONNECT_TIMEOUT" })).toMatchObject({ naoSaiu: true });
    expect(await falha({ code: "ECONNRESET", syscall: "read" })).toMatchObject({ semConfirmacao: true });
    expect(await falha({ code: "ETIMEDOUT", syscall: "read" })).toMatchObject({ semConfirmacao: true });
  });

  it.each([200, 503])("resposta %i sem confirmação precisa de conferência", async (status) => {
    const canal = canalCloudApi(ENV, async () => new Response("{}", { status }));
    expect(await canal.enviar({ para: "55", parametros: [] })).toMatchObject({ ok: false, semConfirmacao: true });
  });
});
