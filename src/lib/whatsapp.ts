// Envio pela API oficial do WhatsApp (Cloud API da Meta).
// Sem as variáveis de ambiente configuradas, funciona em MODO DE TESTE: não
// envia nada, só registra o aviso como "simulado" para conferir na tela.

export type Envio = { para: string; parametros: string[] };

export type ResultadoEnvio =
  | { ok: true; simulado: boolean; mensagemId: string | null }
  | { ok: false; erro: string; semConfirmacao?: boolean; naoSaiu?: boolean };

export interface CanalWhatsapp {
  readonly simulado: boolean;
  enviar(envio: Envio): Promise<ResultadoEnvio>;
}

export type ConfiguracaoWhatsapp = {
  configurado: boolean;
  phoneNumberId: string | null;
  modelo: string;
  idioma: string;
  versao: string;
  faltando: string[];
};

export function configuracaoWhatsapp(env: Record<string, string | undefined> = process.env): ConfiguracaoWhatsapp {
  const token = env.WHATSAPP_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim() || null;
  const faltando = [!token && "WHATSAPP_TOKEN", !phoneNumberId && "WHATSAPP_PHONE_NUMBER_ID"].filter(
    (x): x is string => Boolean(x),
  );
  return {
    configurado: faltando.length === 0,
    phoneNumberId,
    modelo: env.WHATSAPP_MODELO?.trim() || "lembrete_vencimento",
    idioma: env.WHATSAPP_IDIOMA?.trim() || "pt_BR",
    versao: env.WHATSAPP_API_VERSAO?.trim() || "v25.0",
    faltando,
  };
}

/**
 * A falha foi antes de abrir a conexão? Então a mensagem com certeza não saiu e
 * pode ser repetida. Queda depois disso fica em dúvida (pode ter chegado).
 */
function falhouAoConectar(erro: unknown): boolean {
  const causa = (erro as { cause?: { code?: string; syscall?: string; errors?: unknown[] } } | null)?.cause;
  if (!causa) return false;
  // Endereço com IPv4 e IPv6: o Node junta uma falha de cada tentativa.
  if (causa.errors?.length) return causa.errors.every((cause) => falhouAoConectar({ cause }));
  return causa.syscall === "connect" || causa.syscall === "getaddrinfo" || causa.code === "UND_ERR_CONNECT_TIMEOUT";
}

/** Corpo da requisição de mensagem com modelo (template). */
export function corpoMensagem(envio: Envio, modelo: string, idioma: string) {
  return {
    messaging_product: "whatsapp",
    to: envio.para,
    type: "template",
    template: {
      name: modelo,
      language: { code: idioma },
      components: [{ type: "body", parameters: envio.parametros.map((text) => ({ type: "text", text })) }],
    },
  };
}

export function canalCloudApi(
  env: Record<string, string | undefined> = process.env,
  fetchFn: typeof fetch = fetch,
): CanalWhatsapp {
  const cfg = configuracaoWhatsapp(env);
  const token = env.WHATSAPP_TOKEN?.trim() ?? "";
  return {
    simulado: false,
    async enviar(envio) {
      const url = `https://graph.facebook.com/${cfg.versao}/${cfg.phoneNumberId}/messages`;
      try {
        const resposta = await fetchFn(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify(corpoMensagem(envio, cfg.modelo, cfg.idioma)),
          signal: AbortSignal.timeout(15_000),
        });
        const json = (await resposta.json().catch(() => ({}))) as {
          messages?: { id?: string }[];
          error?: { message?: string; code?: number };
        };
        if (resposta.status >= 500 || resposta.status === 408) {
          return { ok: false, semConfirmacao: true, erro: "O WhatsApp não confirmou o envio." };
        }
        if (!resposta.ok || json.error) {
          const codigo = json.error?.code ? ` (código ${json.error.code})` : "";
          return { ok: false, erro: `${json.error?.message ?? `HTTP ${resposta.status}`}${codigo}`.slice(0, 500) };
        }
        const mensagemId = json.messages?.[0]?.id;
        if (!mensagemId) return { ok: false, semConfirmacao: true, erro: "Resposta sem confirmação de envio." };
        return { ok: true, simulado: false, mensagemId };
      } catch (erro) {
        if (falhouAoConectar(erro)) {
          return { ok: false, naoSaiu: true, erro: "Sem conexão com o WhatsApp. A mensagem não saiu." };
        }
        return { ok: false, semConfirmacao: true, erro: "Conexão interrompida sem confirmação de envio." };
      }
    },
  };
}

export const canalSimulado: CanalWhatsapp = {
  simulado: true,
  async enviar() {
    return { ok: true, simulado: true, mensagemId: null };
  },
};

/** Canal real se configurado; senão, modo de teste. */
export function canalPadrao(): CanalWhatsapp {
  return configuracaoWhatsapp().configurado ? canalCloudApi() : canalSimulado;
}
