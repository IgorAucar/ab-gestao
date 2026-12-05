"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dinheiro, executar, inteiro, texto, type EstadoForm } from "@/lib/acoes";
import { mensagemDeErro } from "@/lib/erros";
import { exigirUsuario } from "@/lib/sessao-next";
import { criarContrato, editarContrato, type DadosContrato } from "@/nucleo/contratos";

function lerContrato(form: FormData): DadosContrato {
  return {
    nome: texto(form, "nome"),
    orgao: texto(form, "orgao"),
    limiteCentavos: dinheiro(form, "limite", "o limite do contrato"),
    prazoMeses: inteiro(form, "prazoMeses", "o prazo em meses"),
    dataInicio: texto(form, "dataInicio") || undefined,
  };
}

export async function novoContrato(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  let id: string;
  try {
    const contrato = await criarContrato(ator, lerContrato(form));
    id = contrato.id;
  } catch (erro) {
    return { erro: mensagemDeErro(erro) };
  }
  revalidatePath("/");
  redirect(`/contratos/${id}`);
}

export async function salvarContrato(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const id = texto(form, "id");
  return executar(async () => {
    await editarContrato(ator, id, { ...lerContrato(form), ativo: form.get("ativo") === "on" });
    revalidatePath("/");
    revalidatePath(`/contratos/${id}`);
    return "Contrato salvo.";
  });
}
