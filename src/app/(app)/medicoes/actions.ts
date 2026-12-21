"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { nomeReferencia } from "@/dominio/medicao";
import { arquivos, dinheiro, executar, texto, type EstadoForm } from "@/lib/acoes";
import { validarArquivo } from "@/lib/armazenamento";
import { formatarCentavos } from "@/lib/dinheiro";
import { mensagemDeErro } from "@/lib/erros";
import { exigirUsuario } from "@/lib/sessao-next";
import { anexarFinanceiro } from "@/nucleo/anexos";
import { desfazerRecebimento, registrarEnvioDoValor, registrarNota, registrarRecebimento } from "@/nucleo/cobranca";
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
  revalidatePath(`/contratos/${contratoId}/painel`);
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

// ---------- depois do fechamento: envio do valor, nota e recebimento ----------

export async function enviarValor(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await registrarEnvioDoValor(ator, texto(form, "medicaoId"), texto(form, "data"));
    atualizar(texto(form, "medicaoId"), texto(form, "contratoId"));
    return "Envio registrado.";
  });
}

export async function guardarNota(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    const medicaoId = texto(form, "medicaoId");
    const notas = await arquivos(form, "arquivo");
    for (const n of notas) validarArquivo(n.mime, n.conteudo.length);
    await registrarNota(ator, medicaoId, { numero: texto(form, "numero"), data: texto(form, "data") });
    for (const n of notas) await anexarFinanceiro(ator, { medicaoId }, "NOTA_FISCAL", n);
    atualizar(medicaoId, texto(form, "contratoId"));
    return "Nota guardada.";
  });
}

export async function receber(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await registrarRecebimento(ator, texto(form, "medicaoId"), {
      valorCentavos: dinheiro(form, "valor", "o valor recebido"),
      data: texto(form, "data"),
    });
    atualizar(texto(form, "medicaoId"), texto(form, "contratoId"));
    return "Recebimento registrado.";
  });
}

export async function desfazerReceber(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await desfazerRecebimento(ator, texto(form, "medicaoId"));
    atualizar(texto(form, "medicaoId"), texto(form, "contratoId"));
  });
}

/**
 * Atalho da ficha do serviço autorizado: inclui na medição aberta ou, se não
 * houver, abre a medição do mês escolhido já com o serviço dentro.
 */
export async function incluirPelaFicha(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const servicoId = texto(form, "servicoId");
  const contratoId = texto(form, "contratoId");
  const medicaoAberta = texto(form, "medicaoId");
  if (medicaoAberta) {
    return executar(async () => {
      await incluirNaMedicao(ator, medicaoAberta, servicoId);
      atualizar(medicaoAberta, contratoId);
      revalidatePath(`/servicos/${servicoId}`);
      return "Incluído na medição.";
    });
  }
  let id: string;
  try {
    id = (await abrirMedicao(ator, contratoId, texto(form, "referencia"))).id;
  } catch (erro) {
    return { erro: mensagemDeErro(erro) };
  }
  try {
    await incluirNaMedicao(ator, id, servicoId);
  } catch (erro) {
    // Não deixa uma medição vazia aberta por causa do atalho.
    await excluirMedicaoAberta(ator, id).catch(() => undefined);
    return { erro: mensagemDeErro(erro) };
  }
  atualizar(id, contratoId);
  revalidatePath(`/servicos/${servicoId}`);
  redirect(`/medicoes/${id}`);
}
