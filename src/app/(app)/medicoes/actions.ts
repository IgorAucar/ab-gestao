"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { nomeReferencia } from "@/dominio/medicao";
import { executar, texto, type EstadoForm } from "@/lib/acoes";
import { formatarCentavos } from "@/lib/dinheiro";
import { mensagemDeErro } from "@/lib/erros";
import { exigirUsuario } from "@/lib/sessao-next";
import {
  abrirMedicao,
  excluirMedicaoAberta,
  fecharMedicao,
  incluirNaMedicao,
  retirarDaMedicao,
} from "@/nucleo/medicoes";

export async function novaMedicao(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  let id: string;
  try {
    const medicao = await abrirMedicao(ator, texto(form, "contratoId"), texto(form, "referencia"));
    id = medicao.id;
  } catch (erro) {
    return { erro: mensagemDeErro(erro) };
  }
  redirect(`/medicoes/${id}`);
}

function atualizar(medicaoId: string, contratoId: string) {
  revalidatePath(`/medicoes/${medicaoId}`);
  revalidatePath(`/contratos/${contratoId}`);
  revalidatePath("/");
}

export async function incluir(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await incluirNaMedicao(ator, texto(form, "medicaoId"), texto(form, "servicoId"));
    atualizar(texto(form, "medicaoId"), texto(form, "contratoId"));
  });
}

export async function retirar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await retirarDaMedicao(ator, texto(form, "medicaoId"), texto(form, "servicoId"));
    atualizar(texto(form, "medicaoId"), texto(form, "contratoId"));
  });
}

export async function fechar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    const total = await fecharMedicao(ator, texto(form, "medicaoId"));
    atualizar(texto(form, "medicaoId"), texto(form, "contratoId"));
    return `Medição de ${nomeReferencia(texto(form, "referencia"))} fechada: ${formatarCentavos(total)}.`;
  });
}

export async function excluir(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const contratoId = texto(form, "contratoId");
  try {
    await excluirMedicaoAberta(ator, texto(form, "medicaoId"));
  } catch (erro) {
    return { erro: mensagemDeErro(erro) };
  }
  revalidatePath(`/contratos/${contratoId}`);
  redirect(`/contratos/${contratoId}`);
}
