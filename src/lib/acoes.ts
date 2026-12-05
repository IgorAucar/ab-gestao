// Padrão das server actions de formulário: devolvem { erro } ou { ok }.
import { mensagemDeErro } from "./erros";

export type EstadoForm = { erro?: string; ok?: string } | null;

/** Executa a ação e transforma erros de regra em mensagem para o formulário. */
export async function executar(fn: () => Promise<string | void>): Promise<EstadoForm> {
  try {
    const ok = await fn();
    return { ok: ok ?? "Salvo." };
  } catch (erro) {
    return { erro: mensagemDeErro(erro) };
  }
}

export function texto(form: FormData, campo: string): string {
  const valor = form.get(campo);
  return typeof valor === "string" ? valor.trim() : "";
}
