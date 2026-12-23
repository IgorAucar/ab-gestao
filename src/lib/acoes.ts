// Padrão das server actions de formulário: devolvem { erro } ou { ok }.
import { paraCentavos } from "./dinheiro";
import { TOTAL_POR_ENVIO } from "@/dominio/arquivos";
import { validarArquivo, validarConteudo } from "./armazenamento";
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

type ArquivoRecebido = { nome: string; mime: string; conteudo: Buffer };

function enviados(itens: Iterable<FormDataEntryValue>): File[] {
  return [...itens].filter((f): f is File => f instanceof File && f.size > 0);
}

// Soma antes de ler qualquer arquivo: o conteúdo todo vai para a memória.
function conferirTotal(form: FormData) {
  const total = enviados(form.values()).reduce((s, f) => s + f.size, 0);
  if (total > TOTAL_POR_ENVIO) throw new ErroRegra("Cada envio aceita até 45 MB no total.");
}

/** Faz a conferência dizendo de qual arquivo é o problema. */
async function comNome<T>(f: File, conferir: () => T | Promise<T>): Promise<T> {
  try {
    return await conferir();
  } catch (erro) {
    throw erro instanceof ErroRegra ? new ErroRegra(`"${f.name}": ${erro.message}`) : erro;
  }
}

function ler(f: File): Promise<ArquivoRecebido> {
  return comNome(f, async () => {
    validarArquivo(f.type, f.size);
    const conteudo = Buffer.from(await f.arrayBuffer());
    await validarConteudo(conteudo, f.type);
    return { nome: f.name, mime: f.type, conteudo };
  });
}

/** Arquivos enviados num campo (ignora campos vazios). Um arquivo ruim recusa todos. */
export async function arquivos(form: FormData, campo: string): Promise<ArquivoRecebido[]> {
  conferirTotal(form);
  for (const f of enviados(form.values())) await comNome(f, () => validarArquivo(f.type, f.size));
  const recebidos: ArquivoRecebido[] = [];
  for (const f of enviados(form.getAll(campo))) recebidos.push(await ler(f));
  return recebidos;
}

/** Como `arquivos`, mas um arquivo ruim não impede os outros: volta o nome dos recusados. */
export async function separarArquivos(form: FormData, campo: string) {
  conferirTotal(form);
  const aceitos: ArquivoRecebido[] = [];
  const recusados: string[] = [];
  for (const f of enviados(form.getAll(campo))) {
    try {
      aceitos.push(await ler(f));
    } catch (erro) {
      if (!(erro instanceof ErroRegra)) throw erro;
      recusados.push(f.name);
    }
  }
  return { aceitos, recusados };
}
