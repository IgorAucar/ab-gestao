"use server";

import { revalidatePath } from "next/cache";
import { arquivos, dinheiro, executar, texto, type EstadoForm } from "@/lib/acoes";
import { apagarArquivo, validarArquivo } from "@/lib/armazenamento";
import { exigirUsuario } from "@/lib/sessao-next";
import { anexarFinanceiro } from "@/nucleo/anexos";
import {
  criarDespesa,
  desfazerPagamento,
  editarDespesa,
  excluirDespesa,
  gerarContaDoCusto,
  pagarDespesa,
  type DadosDespesa,
} from "@/nucleo/despesas";

function atualizar() {
  revalidatePath("/contratos/[id]/contas", "page");
  revalidatePath("/servicos/[id]", "page");
  revalidatePath("/equipe");
  revalidatePath("/lembretes");
  revalidatePath("/", "layout");
}

function lerConta(form: FormData): DadosDespesa {
  const servicoId = texto(form, "servicoId");
  return {
    categoria: texto(form, "categoria"),
    descricao: texto(form, "descricao"),
    favorecido: texto(form, "favorecido"),
    valorCentavos: dinheiro(form, "valor", "o valor da conta"),
    vencimento: texto(form, "vencimento"),
    observacao: texto(form, "observacao"),
    servicoId: servicoId || undefined,
    itemCustoId: (servicoId && texto(form, "itemCustoId")) || undefined,
  };
}

async function arquivosValidados(form: FormData, campo: string) {
  const lista = await arquivos(form, campo);
  for (const a of lista) validarArquivo(a.mime, a.conteudo.length);
  return lista;
}

export async function novaConta(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    const boletos = await arquivosValidados(form, "boleto");
    const conta = await criarDespesa(ator, texto(form, "contratoId"), lerConta(form));
    for (const b of boletos) await anexarFinanceiro(ator, { despesaId: conta.id }, "BOLETO", b);
    atualizar();
    return "Conta lançada.";
  });
}

export async function salvarConta(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await editarDespesa(ator, texto(form, "despesaId"), lerConta(form));
    atualizar();
    return "Conta atualizada.";
  });
}

export async function pagarConta(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    const id = texto(form, "despesaId");
    const comprovantes = await arquivosValidados(form, "comprovante");
    await pagarDespesa(ator, id, {
      pagoEm: texto(form, "pagoEm"),
      valorPagoCentavos: dinheiro(form, "valorPago", "o valor pago"),
    });
    for (const c of comprovantes) await anexarFinanceiro(ator, { despesaId: id }, "COMPROVANTE", c);
    atualizar();
    return "Pagamento registrado.";
  });
}

export async function desfazerPagamentoConta(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await desfazerPagamento(ator, texto(form, "despesaId"));
    atualizar();
  });
}

export async function excluirConta(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    const chaves = await excluirDespesa(ator, texto(form, "despesaId"));
    for (const chave of chaves) await apagarArquivo(chave);
    atualizar();
  });
}

export async function anexarNaConta(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    const lista = await arquivosValidados(form, "arquivos");
    if (lista.length === 0) return "Escolha um arquivo.";
    for (const a of lista) await anexarFinanceiro(ator, { despesaId: texto(form, "despesaId") }, texto(form, "tipo"), a);
    atualizar();
    return lista.length === 1 ? "Anexo enviado." : `${lista.length} anexos enviados.`;
  });
}

/** Ficha do serviço: transforma o custo aprovado em conta a pagar. */
export async function gerarConta(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await gerarContaDoCusto(ator, texto(form, "itemId"), texto(form, "vencimento") || undefined);
    atualizar();
    return "Conta a pagar criada.";
  });
}
