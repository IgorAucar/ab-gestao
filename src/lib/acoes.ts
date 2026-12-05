// Padrão das server actions de formulário: devolvem { erro } ou { ok }.
import { paraCentavos } from "./dinheiro";
import { ErroRegra, mensagemDeErro } from "./erros";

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

/** Lê um valor em reais digitado ("1.234,56") e devolve centavos. */
export function dinheiro(form: FormData, campo: string, oQue = "o valor"): number {
  const valor = texto(form, campo);
  if (!valor) throw new ErroRegra(`Informe ${oQue}.`);
  try {
    return paraCentavos(valor);
  } catch {
    throw new ErroRegra(`Valor inválido em ${oQue}. Use o formato 1.234,56.`);
  }
}

export function inteiro(form: FormData, campo: string, oQue: string): number {
  const n = Number(texto(form, campo));
  if (!Number.isInteger(n)) throw new ErroRegra(`Informe ${oQue} (número inteiro).`);
  return n;
}

/** Arquivos enviados num campo (ignora campos vazios). */
export async function arquivos(form: FormData, campo: string) {
  const lista = form.getAll(campo).filter((f): f is File => f instanceof File && f.size > 0);
  return Promise.all(
    lista.map(async (f) => ({ nome: f.name, mime: f.type, conteudo: Buffer.from(await f.arrayBuffer()) })),
  );
}
